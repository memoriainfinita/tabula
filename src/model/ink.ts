// What is drawn by hand. A stroke belongs to whatever was under the pen: the part over a photo goes with the photo,
// and the part over the board stays on the board, as ink does.
import { distanceToSegment, estimateHeight, pictureAt, toPiece, type Box, type Point } from './geometry.ts';
import type { Board, Piece, Stroke } from './types.ts';

export const INKS = ['#c4242c', '#26231f', '#1d4f9e', '#2f7a46', '#f1ede2'] as const;
export const HIGHLIGHTS = ['#ffe14d', '#9be27f', '#ff9ecb', '#8fd3ff'] as const;
export const NIBS = { pen: 3, marker: 8, highlighter: 26 } as const;
export type Nib = keyof typeof NIBS;
/** Numbers in one stroke. */
export const MOST = 4000;

const round = (n: number) => Math.round(n * 10) / 10 + 0;

/** Leaves out the points that a straight line would pass by anyway. */
export function simplify(points: readonly Point[], slack = 0.7): Point[] {
  if (points.length < 3) return [...points];
  const keep = new Uint8Array(points.length);
  keep[0] = keep[points.length - 1] = 1;
  const work: [number, number][] = [[0, points.length - 1]];
  for (let now = work.pop(); now; now = work.pop()) {
    const [from, to] = now;
    let far = 0;
    let at = -1;
    for (let i = from + 1; i < to; i++) {
      const d = distanceToSegment(points[i], points[from], points[to]);
      if (d > far) { far = d; at = i; }
    }
    if (far <= slack) continue;
    keep[at] = 1;
    work.push([from, at], [at, to]);
  }
  return points.filter((_, i) => keep[i]);
}

/** A soft line through the points, for the page and for the canvas alike. */
export function strokePath({ p }: Pick<Stroke, 'p'>): string {
  // A dot: a line with next to no length still shows its round ends.
  if (p.length < 4) return `M${p[0]} ${p[1]}l.01 0`;
  let d = `M${p[0]} ${p[1]}`;
  for (let i = 2; i < p.length - 2; i += 2) d += `Q${p[i]} ${p[i + 1]} ${round((p[i] + p[i + 2]) / 2)} ${round((p[i + 1] + p[i + 3]) / 2)}`;
  return `${d}L${p[p.length - 2]} ${p[p.length - 1]}`;
}

type Tall = (p: Piece) => number;

const fromTop = (pieces: readonly Piece[]) => [...pieces].sort((p, q) => Number(p.type === 'zone') - Number(q.type === 'zone') || q.z - p.z);

/** The first of the pieces that is at that point of the board. */
function pieceAt(sorted: readonly Piece[], at: Point, tall: Tall): Piece | null {
  for (const p of sorted) {
    const q = toPiece(p, at);
    if (q.x >= 0 && q.y >= 0 && q.x <= p.w && q.y <= tall(p)) return p;
  }
  return null;
}

/** Puts a stroke on the board, each part on what it passed over. */
export function drawOn(b: Board, points: readonly Point[], look: Omit<Stroke, 'p'>, tall: Tall = estimateHeight): Board {
  const sorted = fromTop(b.pieces);
  const heights = new Map<string, number>();
  const known = (p: Piece) => {
    const h = heights.get(p.id) ?? tall(p);
    heights.set(p.id, h);
    return h;
  };
  const runs: { on: Piece | null; points: Point[] }[] = [];
  let last: Point | null = null;
  for (const at of points) {
    const on = pieceAt(sorted, at, known);
    const run = runs.at(-1);
    if (run && run.on === on) run.points.push(at);
    else {
      // Each part reaches a little past the edge, where it is cut off or covered: no gap shows between them.
      run?.points.push(at);
      runs.push({ on, points: last ? [last, at] : [at] });
    }
    last = at;
  }
  const own = new Map<string, Stroke[]>();
  const ground: Stroke[] = [];
  for (const { on, points: part } of runs) {
    const p = simplify(on ? part.map((q) => toPiece(on, q)) : part).flatMap((q) => [round(q.x), round(q.y)]);
    // Long ones are cut, so that a file with them can always be opened again.
    for (let i = 0; i === 0 || i < p.length - 2; i += MOST - 2) {
      const stroke: Stroke = { ...look, p: p.slice(i, i + MOST) };
      if (on) own.set(on.id, [...(own.get(on.id) ?? []), stroke]);
      else ground.push(stroke);
    }
  }
  return {
    ...b,
    ...(ground.length && { ink: [...(b.ink ?? []), ...ground] }),
    pieces: own.size ? b.pieces.map((p) => (own.has(p.id) ? { ...p, ink: [...(p.ink ?? []), ...own.get(p.id)!] } : p)) : b.pieces,
  };
}

function touches(s: Stroke, at: Point, reach: number): boolean {
  const near = reach + s.w / 2;
  if (s.p.length < 4) return Math.hypot(at.x - s.p[0], at.y - s.p[1]) < near;
  for (let i = 0; i + 3 < s.p.length; i += 2) {
    if (distanceToSegment(at, { x: s.p[i], y: s.p[i + 1] }, { x: s.p[i + 2], y: s.p[i + 3] }) < near) return true;
  }
  return false;
}

export function withInk<T extends Piece>(p: T, ink: Stroke[] | undefined): T {
  const { ink: _, ...rest } = p;
  return (ink?.length ? { ...rest, ink } : rest) as T;
}

/** Rubs out the strokes at a point, of whatever is on top there. */
export function rubAt(b: Board, at: Point, reach: number, tall: Tall = estimateHeight): Board {
  const on = pieceAt(fromTop(b.pieces), at, tall);
  const from = on ? on.ink : b.ink;
  if (!from?.length) return b;
  const local = on ? toPiece(on, at) : at;
  const left = from.filter((s) => !touches(s, local, reach));
  if (left.length === from.length) return b;
  if (on) return { ...b, pieces: b.pieces.map((p) => (p === on ? withInk(p, left) : p)) };
  const { ink: _, ...rest } = b;
  return left.length ? { ...rest, ink: left } : rest;
}

export const shiftInk = (ink: readonly Stroke[], dx: number, dy: number): Stroke[] =>
  ink.map((s) => ({ ...s, p: s.p.map((n, i) => round(n + (i % 2 ? dy : dx))) }));

/** What a drawing keeps to when the piece changes size: the picture, or the whole of what grows as one. Paper only shows more or less of itself. */
function grown(p: Piece): Box | null {
  if (p.type === 'photo') return pictureAt(p);
  return p.type === 'swatch' || p.type === 'voice' || p.type === 'sticker' || p.type === 'stamp' ? { x: 0, y: 0, w: p.w, h: p.w } : null;
}

/** What is circled on a photo goes on circling the same thing when the photo changes size, crop or border. */
export function follow<T extends Piece>(old: T, next: T): T {
  const a = grown(old);
  const b = grown(next);
  if (!old.ink || next.ink !== old.ink || !a || !b) return next;
  const k = b.w / a.w;
  if (k === 1 && a.x === b.x && a.y === b.y && a.h === b.h) return next;
  // One decimal is not enough here: pulling a corner back and forth would wear the drawing away.
  const fine = (n: number) => Math.min(100000, Math.max(-100000, Math.round(n * 1000) / 1000 + 0));
  return {
    ...next,
    ink: old.ink.map((s) => ({
      ...s, w: Math.min(200, Math.max(0.5, fine(s.w * k))),
      p: s.p.map((n, i) => (i % 2 ? fine(b.y + ((n - a.y) / a.h) * b.h) : fine(b.x + ((n - a.x) / a.w) * b.w))),
    })),
  };
}

export function inkBox(ink: readonly Stroke[] | undefined): { left: number; top: number; right: number; bottom: number } | null {
  if (!ink?.length) return null;
  const box = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity };
  for (const { p } of ink) {
    for (let i = 0; i < p.length; i += 2) {
      box.left = Math.min(box.left, p[i]);
      box.right = Math.max(box.right, p[i]);
      box.top = Math.min(box.top, p[i + 1]);
      box.bottom = Math.max(box.bottom, p[i + 1]);
    }
  }
  return box;
}
