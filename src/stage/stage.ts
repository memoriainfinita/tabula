// The board in motion: camera, hands and threads. It moves the elements itself, frame by frame,
// and writes to the board only when the hand lets go.
import { arrowAt, bend, boundsOf, curveAt, distanceToCurve, estimateHeight, isDrawn, isUpright, movePin, originOf, pictureHeight, resize, rotate, stampSize, toPiece, transformOf, type Box, type Point } from '../model/geometry.ts';
import { drawOn, NIBS, rubAt, strokePath } from '../model/ink.ts';
import { inkOnGround } from '../model/look.ts';
import { clampToBoard, goAlong, NO_PULL, raise, stretch, takePull, together, updatePieces, withStuck, type Pull } from '../model/ops.ts';
import type { Board, Piece, Stroke, Thread } from '../model/types.ts';
import { drawThreads } from './threads.ts';
import { board, byId, choosing, commit, drawing, editing, inks, linking, pickForThread, select, selectedIds, selectedPiece, selection, selectThread, toggle } from '../store/app.ts';
import { fullUrl, sharp, shown } from '../store/images.ts';

interface Swing { x: number; y: number; vx: number; vy: number }

type Gesture =
  | { kind: 'pan' }
  | { kind: 'pinch'; gap: number; middle: Point }
  | { kind: 'mark'; from: Point; before: ReadonlySet<string> }
  | { kind: 'drag'; from: Point; pieces: Piece[]; moved: boolean }
  | { kind: 'corner'; corner: 'left' | 'right'; piece: Piece; off: Point }
  | { kind: 'turn'; piece: Piece; angle: number; stuck: Piece[] }
  | { kind: 'draw'; points: Point[]; look: Omit<Stroke, 'p'> }
  | { kind: 'rub'; last: Point; key: string }
  | { kind: 'pin'; piece: Piece }
  | { kind: 'frame'; sides: string; from: Point };

export interface StageParts {
  view: HTMLElement;
  /** The ground and the zones; the rest of the pieces; pins and labels; the light. One over another, and the threads among them. */
  board: HTMLElement;
  /** The sides and corners of the frame, to pull from. */
  edges: HTMLElement;
  pieces: HTMLElement;
  over: HTMLElement;
  light: HTMLElement;
  /** Handles and the selection area, over the light. */
  grips: HTMLElement;
  canvas: HTMLCanvasElement;
  handles: HTMLElement;
  mark: HTMLElement;
  /** The stroke being drawn, before the board has it. */
  stroke: SVGPathElement;
}

const MARGIN = 40;
/** How long a finger rests on a piece to begin choosing several. */
const REST = 450;
/** What stands on the shelf rises this far over the view: seeing it all leaves it room. */
const THINGS = 58;
const MIN_ZOOM = 0.04;
const MAX_ZOOM = 4;

export class Stage {
  readonly cam = { x: 0, y: 0, z: 1 };
  /** Placed beside the selected piece or thread on every frame. */
  tools: HTMLElement | null = null;
  /** The lamp of the night. It moves with the board, but hangs outside the view. */
  lamp: HTMLElement | null = null;
  onEdit: (p: Piece) => void = () => {};

  private readonly els = new Map<string, HTMLElement>();
  private readonly pins = new Map<string, HTMLElement>();
  private readonly tags = new Map<string, HTMLElement>();
  private readonly live = new Map<string, Piece>();
  private readonly swings = new Map<string, Swing>();
  /** The frame as it is being pulled, before the board knows. */
  private pull: Pull = NO_PULL;
  private readonly pointers = new Map<number, Point>();
  private readonly calm = matchMedia('(prefers-reduced-motion: reduce)');
  private ctx!: CanvasRenderingContext2D;
  private readonly undoers: (() => void)[] = [];
  private gesture: Gesture | null = null;
  private down: { at: Point; piece: Piece | null; shift: boolean; touch: boolean; moved: boolean; rested?: boolean } | null = null;
  private resting: ReturnType<typeof setTimeout> | undefined;
  private lastTap = { id: '', time: 0 };
  private dirty = true;
  private frame = 0;
  private last = 0;
  private settle: ReturnType<typeof setTimeout> | undefined;
  /** With a pen in hand, fingers move the board and only the pen draws. */
  private pen = false;
  /** Follows the whole board until someone moves the camera. */
  private whole = true;
  private p: StageParts = undefined!;

  /** The pieces may hand over their elements before this: they are drawn first. */
  start(parts: StageParts) {
    this.p = parts;
    this.ctx = parts.canvas.getContext('2d')!;
    const on = <K extends keyof HTMLElementEventMap>(type: K, fn: (e: HTMLElementEventMap[K]) => void, options?: AddEventListenerOptions) => {
      parts.view.addEventListener(type, fn, options);
      this.undoers.push(() => parts.view.removeEventListener(type, fn, options));
    };
    on('pointerdown', (e) => this.onDown(e));
    on('pointermove', (e) => this.onMove(e));
    on('pointerup', (e) => this.onUp(e));
    on('pointercancel', (e) => this.onCancel(e));
    on('wheel', (e) => this.onWheel(e), { passive: false });
    // The browser's own dragging, of a link or a selection, would cut ours short.
    on('dragstart', (e) => { if (!(e.target as Node).parentElement?.closest('[contenteditable]')) e.preventDefault(); });
    // Focus must not scroll the board: the camera takes care of that.
    on('scroll', () => { parts.view.scrollLeft = parts.view.scrollTop = 0; });
    const watch = new ResizeObserver(() => { if (this.whole) this.fit(); this.dirty = true; });
    watch.observe(parts.view);
    this.undoers.push(() => watch.disconnect(), board.subscribe(() => { this.dirty = true; }), selection.subscribe(() => { this.dirty = true; }));
    this.frame = requestAnimationFrame((now) => this.loop(now));
  }

  destroy() {
    cancelAnimationFrame(this.frame);
    clearTimeout(this.resting);
    clearTimeout(this.settle);
    this.undoers.forEach((f) => f());
  }

  // ---- Elements, handed over by the components that draw them

  private hold(map: Map<string, HTMLElement>, id: string, el: HTMLElement | null) {
    if (el) map.set(id, el);
    else map.delete(id);
    this.dirty = true;
  }
  piece = (id: string, el: HTMLElement | null) => this.hold(this.els, id, el);
  pin = (id: string, el: HTMLElement | null) => this.hold(this.pins, id, el);
  tag = (id: string, el: HTMLElement | null) => this.hold(this.tags, id, el);

  /** The piece as it is on screen now, mid-gesture included. */
  private now(id: string): Piece | undefined {
    return this.live.get(id) ?? byId.value.get(id);
  }

  heightOf(id: string): number | undefined {
    return this.els.get(id)?.offsetHeight;
  }

  /** How tall a piece is on the page, or close to it if it is not there yet. */
  readonly tall = (p: Piece): number => this.heightOf(p.id) ?? estimateHeight(p);

  private place(p: Piece) {
    this.live.set(p.id, p);
    const el = this.els.get(p.id);
    if (el) {
      el.style.transform = transformOf(p);
      el.style.transformOrigin = originOf(p);
      el.style.width = `${p.w}px`;
      // What is drawn on it grows with it.
      if (p.ink) el.style.setProperty('--k', String(p.w / (byId.value.get(p.id)?.w ?? p.w)));
      if (p.type === 'stamp') el.style.fontSize = `${stampSize(p)}px`;
      if (p.type === 'zone') el.style.height = `${p.h}px`;
      if (p.type === 'sheet') el.style.minHeight = `${p.h}px`;
      if (p.type !== 'zone') el.style.setProperty('--at', `${p.at * 100}%`);
    }
    const pin = this.pins.get(p.id);
    if (pin) pin.style.transform = `translate(${p.x}px,${p.y}px)`;
    this.dirty = true;
  }

  private setPull(pull: Pull) {
    this.pull = pull;
    for (const el of [this.p.board, this.p.light]) for (const side of ['left', 'top', 'right', 'bottom'] as const) {
      if (pull[side]) el.style.setProperty(`--pull-${side}`, `${pull[side]}px`);
      else el.style.removeProperty(`--pull-${side}`);
    }
    this.dirty = true;
  }

  // ---- Camera

  private get size() {
    return { w: this.p.view.clientWidth, h: Math.max(80, this.p.view.clientHeight - THINGS) };
  }

  toWorld(at: Point): Point {
    return { x: this.cam.x + at.x / this.cam.z, y: this.cam.y + at.y / this.cam.z };
  }

  private local(e: { clientX: number; clientY: number }): Point {
    const r = this.p.view.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  /** Where something dropped or added from the shelf goes. */
  spot(e?: { clientX: number; clientY: number }): Point {
    const { w, h } = this.size;
    return this.toWorld(e ? this.local(e) : { x: w / 2, y: h * 0.35 });
  }

  private moved() {
    const b = board.value;
    if (b) {
      // Part of the board always stays in view.
      const { w, h } = this.size;
      const { left, top, right, bottom } = this.pull;
      const mx = Math.min(b.w + left + right, w / this.cam.z) * 0.3;
      const my = Math.min(b.h + top + bottom, h / this.cam.z) * 0.3;
      this.cam.x = Math.min(b.w + right - mx, Math.max(mx - left - w / this.cam.z, this.cam.x));
      this.cam.y = Math.min(b.h + bottom - my, Math.max(my - top - h / this.cam.z, this.cam.y));
    }
    this.dirty = true;
    this.p.view.classList.add('gliding');
    clearTimeout(this.settle);
    this.settle = setTimeout(() => {
      this.p.view.classList.remove('gliding');
      this.sharpen();
    }, 220);
  }

  private frameBox(box: Box, margin: number, most: number) {
    const { w, h } = this.size;
    if (!w || !h) return;
    this.cam.z = Math.max(MIN_ZOOM, Math.min(most, w / (box.w + margin * 2), h / (box.h + margin * 2)));
    this.cam.x = box.x + box.w / 2 - w / 2 / this.cam.z;
    this.cam.y = box.y + box.h / 2 - h / 2 / this.cam.z;
    this.moved();
  }

  fit() {
    const b = board.value;
    if (!b) return;
    this.whole = true;
    this.frameBox({ x: 0, y: 0, w: b.w, h: b.h }, MARGIN, MAX_ZOOM);
  }

  zoom(k: number, at?: Point) {
    const { w, h } = this.size;
    const p = at ?? { x: w / 2, y: h / 2 };
    const before = this.toWorld(p);
    this.cam.z = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, this.cam.z * k));
    this.cam.x = before.x - p.x / this.cam.z;
    this.cam.y = before.y - p.y / this.cam.z;
    this.whole = false;
    this.moved();
  }

  /** Brings a piece into view: with `close`, also near enough to read. */
  reveal(id: string, close = false) {
    const p = this.now(id);
    if (!p) return;
    const box = boundsOf(p, this.heightOf(id));
    const { w, h } = this.size;
    const a = this.toWorld({ x: 0, y: 0 });
    const b = this.toWorld({ x: w, y: h });
    const inside = box.x >= a.x && box.y >= a.y && box.x + box.w <= b.x && box.y + box.h <= b.y;
    const small = close && box.w * this.cam.z < Math.min(220, w * 0.5);
    if (inside && !small) return;
    this.whole = false;
    this.frameBox(box, small ? box.w * 0.6 : 60, small ? 1 : this.cam.z);
  }

  /** Near enough to a piece to draw on it: it fills most of the view. */
  approach(id: string) {
    const p = this.now(id);
    if (!p) return;
    this.whole = false;
    this.frameBox(boundsOf(p, this.heightOf(id)), 50, 2);
  }

  /** Large photos in view get their original instead of the thumbnail. */
  private sharpen() {
    const b = board.value;
    if (!b) return;
    const { w, h } = this.size;
    const from = this.toWorld({ x: 0, y: 0 });
    const to = this.toWorld({ x: w, y: h });
    const next = new Set<string>();
    for (const p of b.pieces) {
      if (p.type !== 'photo' || next.size >= 24) continue;
      const box = boundsOf(p);
      if (box.x > to.x || box.y > to.y || box.x + box.w < from.x || box.y + box.h < from.y) continue;
      const meta = shown.value.get(p.image)?.meta;
      const wide = (Math.max(p.w, pictureHeight(p)) / (p.crop?.w ?? 1)) * this.cam.z * devicePixelRatio;
      if (meta && Math.max(meta.w, meta.h) > 800 && wide > 900) next.add(p.image);
    }
    const old = sharp.value;
    if (next.size === old.size && [...next].every((id) => old.has(id))) return;
    void Promise.all([...next].map(fullUrl)).then(() => { sharp.value = next; });
  }

  // ---- Hands

  private threadAt(at: Point, reach: number): Thread | null {
    let best: Thread | null = null;
    let near = reach / this.cam.z;
    for (const t of board.value?.threads ?? []) {
      const a = this.now(t.a);
      const b = this.now(t.b);
      const s = this.swings.get(t.id);
      if (!a || !b || !s) continue;
      const d = distanceToCurve(at, a, s, b);
      if (d < near) { near = d; best = t; }
    }
    return best;
  }

  private onDown(e: PointerEvent) {
    if (e.button > 1) return;
    const target = e.target as Element;
    const el = target.closest<HTMLElement>('[data-piece]');
    const id = el?.dataset.piece;
    // Text being written and links keep their own clicks.
    if ((!drawing.value && target.closest('a, button, input')) || (editing.value && target.closest('[contenteditable]'))) return;
    editing.value = null;
    const at = this.local(e);
    this.p.view.setPointerCapture(e.pointerId);
    this.pointers.set(e.pointerId, at);
    clearTimeout(this.resting);
    if (this.pointers.size === 2) {
      this.release(false);
      const [a, b] = [...this.pointers.values()];
      this.down = null;
      this.gesture = { kind: 'pinch', gap: Math.hypot(a.x - b.x, a.y - b.y), middle: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } };
      return;
    }
    if (this.pointers.size > 2) return;
    const world = this.toWorld(at);
    if (e.pointerType === 'pen') this.pen = true;
    if (drawing.value) {
      this.down = { at, piece: null, shift: false, touch: e.pointerType === 'touch', moved: false };
      if (e.button === 1) e.preventDefault();
      this.gesture = e.button === 1 || (this.pen && e.pointerType === 'touch') ? { kind: 'pan' } : this.startStroke(board.value!, world, !el);
      return;
    }
    const handle = target.closest<HTMLElement>('[data-handle]')?.dataset.handle;
    const sides = target.closest<HTMLElement>('[data-frame]')?.dataset.frame;
    const chosen = selectedPiece.value;
    const piece = id ? (byId.value.get(id) ?? null) : null;
    this.down = { at, piece, shift: e.shiftKey, touch: e.pointerType === 'touch', moved: false };
    if (handle && chosen) {
      if (handle === 'pin') this.gesture = { kind: 'pin', piece: chosen };
      else if (handle === 'turn') this.gesture = { kind: 'turn', piece: chosen, angle: Math.atan2(world.y - chosen.y, world.x - chosen.x), stuck: this.stuckOn(chosen) };
      else {
        const corner = handle as 'left' | 'right';
        const local = toPiece(chosen, world);
        const h = chosen.type === 'zone' ? chosen.h : chosen.type === 'sheet' ? (this.heightOf(chosen.id) ?? chosen.h) : local.y;
        this.gesture = { kind: 'corner', corner, piece: chosen, off: { x: local.x - (corner === 'right' ? chosen.w : 0), y: local.y - h } };
      }
      // A handle touched but not moved counts as touching the piece: on a small one they are too close to tell.
      this.down.piece = chosen;
    } else if (sides && e.button === 0 && !linking.value && !choosing.value) {
      this.gesture = { kind: 'frame', sides, from: world };
    } else if (e.button === 1 || !piece || linking.value) {
      this.gesture = (e.shiftKey || choosing.value) && e.button === 0 && !linking.value ? { kind: 'mark', from: world, before: selectedIds.value } : { kind: 'pan' };
    } else {
      this.gesture = { kind: 'drag', from: world, pieces: [], moved: false };
      if (this.down.touch && !choosing.value) this.resting = setTimeout(() => this.rest(), REST);
    }
    if (e.button === 1) e.preventDefault();
  }

  /** A finger that stays still on a piece begins to choose several, with that one. */
  private rest() {
    const d = this.down;
    if (!d?.piece || d.moved) return;
    d.rested = true;
    choosing.value = true;
    if (!selectedIds.value.has(d.piece.id)) select([d.piece.id]);
  }

  private onMove(e: PointerEvent) {
    const before = this.pointers.get(e.pointerId);
    if (!before) return;
    // Under load Firefox may lose the release and send a move with no button instead: the hand has let go.
    if (e.pointerType === 'mouse' && !e.buttons) {
      if (this.p.view.hasPointerCapture(e.pointerId)) this.p.view.releasePointerCapture(e.pointerId);
      this.onUp(e);
      return;
    }
    const at = this.local(e);
    this.pointers.set(e.pointerId, at);
    const g = this.gesture;
    if (g?.kind === 'draw' || g?.kind === 'rub') {
      // Every point the hand went through, not one per frame.
      const all = e.getCoalescedEvents?.() ?? [];
      for (const one of all.length ? all : [e]) this.trace(g, this.toWorld(this.local(one)));
      return;
    }
    if (this.down && !this.down.moved) {
      if (Math.hypot(at.x - this.down.at.x, at.y - this.down.at.y) < (this.down.touch ? 9 : 4)) return;
      this.down.moved = true;
      this.p.view.classList.add('moving');
      if (g?.kind === 'pan') { before.x = this.down.at.x; before.y = this.down.at.y; }
    }
    if (g?.kind === 'pan') {
      this.cam.x -= (at.x - before.x) / this.cam.z;
      this.cam.y -= (at.y - before.y) / this.cam.z;
      this.whole = false;
      this.moved();
    } else if (g?.kind === 'pinch' && this.pointers.size >= 2) {
      const [a, b] = [...this.pointers.values()];
      const gap = Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
      const middle = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      this.cam.x -= (middle.x - g.middle.x) / this.cam.z;
      this.cam.y -= (middle.y - g.middle.y) / this.cam.z;
      this.zoom(gap / Math.max(1, g.gap), middle);
      g.gap = gap;
      g.middle = middle;
    } else this.follow(at, e.shiftKey);
  }

  /** The gesture in progress, with the hand at `at`. */
  private follow(at: Point, shift = false) {
    const g = this.gesture;
    const b = board.value;
    if (!g || !b) return;
    const world = this.toWorld(at);
    if (g.kind === 'drag') {
      if (!g.moved) {
        g.moved = true;
        const piece = this.down?.piece;
        if (piece && !selectedIds.value.has(piece.id)) select(choosing.value ? [...selectedIds.value, piece.id] : [piece.id]);
        const ids = this.held(b);
        g.pieces = b.pieces.filter((p) => ids.has(p.id));
        for (const p of g.pieces) this.els.get(p.id)?.classList.add('held');
      }
      for (const p of g.pieces) this.place(clampToBoard(b, { ...p, x: p.x + world.x - g.from.x, y: p.y + world.y - g.from.y }));
    } else if (g.kind === 'corner') {
      const off = rotate(g.off, g.piece.r);
      this.place(clampToBoard(b, resize(g.piece, g.corner, { x: world.x - off.x, y: world.y - off.y })));
    } else if (g.kind === 'turn') {
      const turn = ((Math.atan2(world.y - g.piece.y, world.x - g.piece.x) - g.angle) * 180) / Math.PI;
      let r = ((((g.piece.r + turn + 180) % 360) + 360) % 360) - 180;
      if (shift) r = Math.round(r / 15) * 15;
      else if (Math.abs(r) < 1) r = 0;
      const turned = { ...g.piece, r: Math.round(r * 10) / 10 };
      this.place(turned);
      for (const p of g.stuck) this.place(goAlong(p, g.piece, turned));
    } else if (g.kind === 'pin') {
      this.place(movePin(g.piece, Math.min(0.97, Math.max(0.03, toPiece(g.piece, world).x / g.piece.w))));
    } else if (g.kind === 'frame') {
      const dx = world.x - g.from.x;
      const dy = world.y - g.from.y;
      this.setPull(takePull(b, {
        left: g.sides.includes('left') ? -dx : 0, right: g.sides.includes('right') ? dx : 0,
        top: g.sides.includes('top') ? -dy : 0, bottom: g.sides.includes('bottom') ? dy : 0,
      }));
    } else if (g.kind === 'mark') {
      const x = Math.min(g.from.x, world.x);
      const y = Math.min(g.from.y, world.y);
      const w = Math.abs(world.x - g.from.x);
      const h = Math.abs(world.y - g.from.y);
      const s = this.p.mark.style;
      this.p.mark.hidden = false;
      s.transform = `translate(${x}px,${y}px)`;
      s.width = `${w}px`;
      s.height = `${h}px`;
      const hit = b.pieces.filter((p) => {
        const box = boundsOf(p, this.heightOf(p.id));
        if (p.type === 'zone') return box.x >= x && box.y >= y && box.x + box.w <= x + w && box.y + box.h <= y + h;
        return box.x < x + w && box.x + box.w > x && box.y < y + h && box.y + box.h > y;
      });
      select([...g.before, ...hit.map((p) => p.id)]);
    }
  }

  /** Ends the gesture, writing it to the board or putting everything back. */
  private release(keep: boolean) {
    const g = this.gesture;
    const b = board.value;
    this.gesture = null;
    this.p.mark.hidden = true;
    this.p.view.classList.remove('moving');
    if (g?.kind === 'draw') {
      this.p.stroke.removeAttribute('d');
      if (b && keep) commit(drawOn(b, g.points, g.look, this.tall));
    }
    if (g?.kind === 'mark' && !keep) select(g.before);
    if (g?.kind === 'drag') for (const p of g.pieces) this.els.get(p.id)?.classList.remove('held');
    if (g?.kind === 'frame') {
      const { pull } = this;
      this.setPull(NO_PULL);
      if (b && keep) {
        commit(stretch(b, pull));
        // Places count from the top left corner: the eye and the threads go with it, and nothing moves on screen.
        this.cam.x += pull.left;
        this.cam.y += pull.top;
        for (const s of this.swings.values()) { s.x += pull.left; s.y += pull.top; }
      }
      this.moved();
    }
    const changed = [...this.live.values()];
    if (b && changed.length) {
      if (keep) {
        const next = updatePieces(b, new Set(changed.map((p) => p.id)), (p) => this.live.get(p.id) ?? p);
        const ids = new Set(changed.filter((p) => p.type !== 'zone').map((p) => p.id));
        commit(g?.kind === 'drag' ? raise(next, ids) : next);
      } else for (const p of changed) this.place(byId.value.get(p.id) ?? p);
    }
    for (const p of changed) this.els.get(p.id)?.style.removeProperty('--k');
    this.live.clear();
    this.dirty = true;
  }

  private startStroke(b: Board, at: Point, onBoard: boolean): Gesture {
    const pencil = drawing.value!;
    if (pencil === 'rubber') {
      const g: Gesture = { kind: 'rub', last: at, key: `rub-${performance.now()}` };
      this.trace(g, at);
      return g;
    }
    // Seen from afar the line is wider, so that it shows as it is drawn.
    const wide = Math.min(4, Math.max(1, 0.6 / this.cam.z));
    const look = { c: inks.value[pencil], w: Math.round(NIBS[pencil] * wide * 10) / 10, ...(pencil === 'highlighter' && { soft: true }) };
    const g: Gesture = { kind: 'draw', points: [], look };
    const { stroke } = this.p;
    stroke.setAttribute('stroke', onBoard ? inkOnGround(look.c, b.material) : look.c);
    stroke.setAttribute('stroke-width', String(look.w));
    stroke.setAttribute('stroke-opacity', look.soft ? '0.5' : '1');
    this.trace(g, at);
    return g;
  }

  private trace(g: Extract<Gesture, { kind: 'draw' | 'rub' }>, at: Point) {
    const b = board.value;
    if (!b) return;
    if (g.kind === 'draw') {
      const last = g.points.at(-1);
      if (last && Math.hypot(at.x - last.x, at.y - last.y) < 1.2 / this.cam.z) return;
      // What is drawn stays inside the frame, as on a real board.
      g.points.push({ x: Math.min(b.w, Math.max(0, at.x)), y: Math.min(b.h, Math.max(0, at.y)) });
      this.p.stroke.setAttribute('d', strokePath({ p: g.points.flatMap((q) => [q.x, q.y]) }));
      return;
    }
    // A quick hand jumps: what is between two places is rubbed out too.
    const reach = 11 / this.cam.z;
    const steps = Math.max(1, Math.ceil(Math.hypot(at.x - g.last.x, at.y - g.last.y) / reach));
    let next = b;
    for (let i = 1; i <= steps; i++) {
      next = rubAt(next, { x: g.last.x + ((at.x - g.last.x) * i) / steps, y: g.last.y + ((at.y - g.last.y) * i) / steps }, reach, this.tall);
    }
    g.last = at;
    commit(next, g.key);
  }

  /** Stamps and stickers on a piece. */
  private stuckOn(p: Piece): Piece[] {
    const b = board.value!;
    const ids = withStuck(b, new Set([p.id]), this.tall);
    return b.pieces.filter((q) => q.id !== p.id && ids.has(q.id));
  }

  private onUp(e: PointerEvent) {
    if (!this.pointers.delete(e.pointerId)) return;
    clearTimeout(this.resting);
    if (this.gesture?.kind === 'pinch') {
      // The finger that stays goes on moving the board.
      this.gesture = this.pointers.size === 1 ? { kind: 'pan' } : this.pointers.size ? this.gesture : null;
      return;
    }
    if (this.pointers.size) return;
    const d = this.down;
    this.down = null;
    this.release(true);
    if (d && !d.moved && !d.rested && e.button === 0) this.tap(d);
    // Two taps with something dragged in between are not a double one.
    else this.lastTap.id = '';
  }

  private onCancel(e: PointerEvent) {
    if (!this.pointers.delete(e.pointerId)) return;
    clearTimeout(this.resting);
    this.down = null;
    this.release(false);
  }

  private tap({ at, piece, shift, touch }: NonNullable<Stage['down']>) {
    if (drawing.value) return;
    if (linking.value) {
      if (piece) pickForThread(piece.id);
      return;
    }
    if (choosing.value) {
      if (piece) toggle(piece.id);
      return;
    }
    const thread = this.threadAt(this.toWorld(at), piece ? (touch ? 9 : 6) : touch ? 18 : 10);
    const twice = piece && this.lastTap.id === piece.id && performance.now() - this.lastTap.time < 400;
    this.lastTap = { id: piece?.id ?? '', time: performance.now() };
    if (twice && !shift) {
      this.lastTap.id = '';
      this.onEdit(piece);
    } else if (thread && !shift) selectThread(thread.id);
    else if (!piece) { if (!shift) selection.value = null; }
    else if (shift) toggle(piece.id);
    else {
      select([piece.id]);
      this.els.get(piece.id)?.focus({ preventScroll: true });
    }
  }

  private onWheel(e: WheelEvent) {
    e.preventDefault();
    const at = this.local(e);
    // A trackpad slides in small steps or sideways; a mouse wheel turns in large ones.
    const slide = !e.ctrlKey && !e.metaKey && e.deltaMode === 0 && (e.deltaX !== 0 || Math.abs(e.deltaY) < 40);
    if (slide) {
      this.cam.x += e.deltaX / this.cam.z;
      this.cam.y += e.deltaY / this.cam.z;
      this.whole = false;
      this.moved();
    } else {
      const speed = e.ctrlKey && Math.abs(e.deltaY) < 40 ? 0.01 : e.deltaMode ? 0.05 : 0.0015;
      this.zoom(Math.exp(-e.deltaY * speed), at);
    }
  }

  /** Near an edge with something in hand, the board slides by itself. */
  private slide(dt: number) {
    const g = this.gesture;
    if (!g || g.kind === 'pan' || g.kind === 'pinch' || g.kind === 'draw' || g.kind === 'rub' || (this.down && !this.down.moved)) return;
    const at = [...this.pointers.values()][0];
    if (!at) return;
    const { w, h } = this.size;
    const push = (v: number, size: number) => (v < 36 ? v - 36 : v > size - 36 ? Math.min(36, v - size + 36) : 0);
    let dx = push(at.x, w);
    let dy = push(at.y, h);
    if (g.kind === 'frame' && this.down) {
      // The frame may already be by the edge when it is taken: the board waits until the hand goes further that way.
      if (!/left|right/.test(g.sides) || (at.x - this.down.at.x) * dx <= 0) dx = 0;
      if (!/top|bottom/.test(g.sides) || (at.y - this.down.at.y) * dy <= 0) dy = 0;
    }
    if (!dx && !dy) return;
    const b = board.value!;
    const from = this.toWorld({ x: 0, y: 0 });
    const to = this.toWorld({ x: w, y: h });
    // Not past the frame: there is nothing there.
    const k = (Math.min(dt, 32) * 0.012) / this.cam.z;
    const { left, top, right, bottom } = this.pull;
    if ((dx < 0 && from.x > -left - MARGIN) || (dx > 0 && to.x < b.w + right + MARGIN)) this.cam.x += dx * k;
    if ((dy < 0 && from.y > -top - MARGIN) || (dy > 0 && to.y < b.h + bottom + MARGIN)) this.cam.y += dy * k;
    this.whole = false;
    this.moved();
    this.follow(at);
  }

  /** Moves what is selected, and what goes with it. */
  carry(dx: number, dy: number) {
    const b = board.value;
    if (!b) return;
    const ids = this.held(b);
    commit(updatePieces(b, ids, (p) => clampToBoard(b, { ...p, x: p.x + dx, y: p.y + dy })), 'carry');
  }

  private held(b: Board): Set<string> {
    return together(b, selectedIds.value, this.tall);
  }

  // ---- Every frame

  private loop(now: number) {
    const dt = now - this.last;
    this.last = now;
    this.slide(dt);
    this.swing(dt);
    if (this.dirty) this.draw();
    this.frame = requestAnimationFrame((n) => this.loop(n));
  }

  /** Threads hang from their pins and swing until they settle. */
  private swing(dt: number) {
    const b = board.value;
    if (!b) return;
    const k = Math.min(dt, 32) / 1000;
    if (this.swings.size > b.threads.length) {
      const ids = new Set(b.threads.map((t) => t.id));
      for (const id of this.swings.keys()) if (!ids.has(id)) this.swings.delete(id);
    }
    for (const t of b.threads) {
      const p = this.now(t.a);
      const q = this.now(t.b);
      if (!p || !q) continue;
      const line = b.line ?? 'wool';
      const rest = bend(p, q, line, t.tight);
      const s = this.swings.get(t.id);
      if (!s) {
        this.swings.set(t.id, { ...rest, vx: 0, vy: 0 });
        this.dirty = true;
        continue;
      }
      const dx = rest.x - s.x;
      const dy = rest.y - s.y;
      if (Math.abs(dx) + Math.abs(dy) + Math.abs(s.vx) + Math.abs(s.vy) < 0.4) continue;
      if (this.calm.matches || isDrawn(line) || t.tight || Math.abs(dx) + Math.abs(dy) > 4000) Object.assign(s, rest, { vx: 0, vy: 0 });
      else {
        s.vx += (dx * 130 - s.vx * 8) * k;
        s.vy += (dy * 130 - s.vy * 8) * k;
        s.x += s.vx * k;
        s.y += s.vy * k;
      }
      this.dirty = true;
    }
  }

  private draw() {
    this.dirty = false;
    const b = board.value;
    if (!b) return;
    const { cam } = this;
    const { canvas, view } = this.p;
    const move = `translate(${-cam.x * cam.z}px,${-cam.y * cam.z}px) scale(${cam.z})`;
    for (const layer of [this.p.board, this.p.pieces, this.p.over, this.p.light, this.p.grips]) layer.style.transform = move;
    for (const el of [this.p.grips, this.p.edges]) el.style.setProperty('--inv', String(1 / cam.z));
    // On those chosen and no more: on all of them, each step of the zoom would restyle the whole board.
    for (const id of selectedIds.value) this.els.get(id)?.style.setProperty('--inv', String(1 / cam.z));
    if (this.lamp) {
      const { left, top, right, bottom } = this.pull;
      const wide = b.w + left + right;
      this.lamp.style.transform = `${move} translate(${(b.lamp ?? 0.5) * wide - left}px,${-top}px) scale(${Math.max(1, Math.min(wide / 1800, (b.h + top + bottom) / 1050))})`;
    }
    const dpr = Math.min(devicePixelRatio, 2);
    const w = Math.round(view.clientWidth * dpr);
    const h = Math.round(view.clientHeight * dpr);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const { ctx } = this;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const s = cam.z * dpr;
    ctx.setTransform(s, 0, 0, s, -cam.x * s, -cam.y * s);
    const lines = b.threads.flatMap((t) => {
      const from = this.now(t.a);
      const to = this.now(t.b);
      const c = this.swings.get(t.id);
      if (!from || !to || !c) return [];
      const tag = this.tags.get(t.id);
      if (tag) {
        const m = curveAt(from, c, to, 0.5);
        tag.style.transform = `translate(${m.x}px,${m.y}px)`;
        tag.classList.toggle('beside', isUpright(from, to));
      }
      // Out of view, shadow and all: nothing to draw.
      const edge = 30;
      if (Math.max(from.x, c.x, to.x) < cam.x - edge || Math.min(from.x, c.x, to.x) > cam.x + view.clientWidth / cam.z + edge) return [];
      if (Math.max(from.y, c.y, to.y) < cam.y - edge || Math.min(from.y, c.y, to.y) > cam.y + view.clientHeight / cam.z + edge) return [];
      const arrows = t.arrow && [
        ...(t.arrow !== 'a' ? [arrowAt(from, c, to, to, this.heightOf(t.b) ?? 0)] : []),
        ...(t.arrow !== 'b' ? [arrowAt(to, c, from, from, this.heightOf(t.a) ?? 0)] : []),
      ];
      return [{ a: from, c, b: to, color: t.color, chosen: selection.value?.kind === 'thread' && selection.value.id === t.id, dashed: t.dashed, arrows }];
    });
    drawThreads(ctx, lines, s, b.line);
    this.dress(b);
  }

  /** Handles around the selected piece, and its actions beside it. */
  private dress(b: Board) {
    const { handles, view } = this.p;
    const chosen = selectedPiece.value;
    const p = chosen && this.now(chosen.id);
    const h = p && (this.heightOf(p.id) ?? 0);
    if (p && h) {
      handles.hidden = editing.value === p.id;
      handles.style.transform = transformOf(p);
      handles.style.transformOrigin = originOf(p);
      handles.style.width = `${p.w}px`;
      handles.style.height = `${h}px`;
      handles.style.setProperty('--at', `${p.at * 100}%`);
      handles.classList.toggle('small', Math.min(p.w, h) * this.cam.z < 90);
    } else handles.hidden = true;

    const { tools } = this;
    if (!tools) return;
    tools.classList.toggle('away', this.gesture !== null && this.gesture.kind !== 'pan' && this.gesture.kind !== 'pinch' && this.down?.moved !== false);
    // On a narrow screen the style sheet keeps them above the shelf.
    if (matchMedia('(max-width: 720px)').matches) { tools.style.left = tools.style.top = ''; return; }
    let box: Box | null = null;
    const s = selection.value;
    if (s?.kind === 'pieces') {
      for (const id of s.ids) {
        const q = this.now(id);
        if (!q) continue;
        const o = boundsOf(q, this.heightOf(id));
        const x: number = Math.min(box?.x ?? Infinity, o.x);
        const y: number = Math.min(box?.y ?? Infinity, o.y);
        box = { x, y, w: Math.max(box ? box.x + box.w : -Infinity, o.x + o.w) - x, h: Math.max(box ? box.y + box.h : -Infinity, o.y + o.h) - y };
      }
    } else if (s) {
      const t = b.threads.find((o) => o.id === s.id);
      const from = t && this.now(t.a);
      const to = t && this.now(t.b);
      const c = t && this.swings.get(t.id);
      if (from && to && c) box = { ...curveAt(from, c, to, 0.5), w: 0, h: 34 };
    }
    if (!box) { tools.classList.add('away'); return; }
    const r = view.getBoundingClientRect();
    const { cam } = this;
    const left = r.left + (box.x - cam.x) * cam.z;
    const top = r.top + (box.y - cam.y) * cam.z;
    // Above, where it covers neither the handles nor what hangs below; past the handle that turns the piece if there is no room; inside if there is none either.
    const tall = tools.offsetHeight;
    const above = top - tall - 16;
    const below = top + box.h * cam.z + (p ? 46 : 14);
    const low = r.bottom - THINGS;
    const y = above > r.top ? Math.min(above, low - tall - 8) : below + tall < low ? below : Math.max(r.top + 8, low - tall - 8);
    const x = Math.min(innerWidth - tools.offsetWidth - 8, Math.max(8, left + (box.w * cam.z) / 2 - tools.offsetWidth / 2));
    tools.style.left = `${Math.round(x)}px`;
    tools.style.top = `${Math.round(y)}px`;
  }

  /** Puts everything in place now instead of on the next frame. */
  refresh() {
    if (this.p) this.draw();
  }
}
