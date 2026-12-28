import { useSignal } from '@preact/signals';
import { useLayoutEffect, useRef } from 'preact/hooks';
import { t } from '../i18n/index.ts';
import { isDrawn } from '../model/geometry.ts';
import { chalkOn, groundColor, isWritable, lineColor, lookOf } from '../model/look.ts';
import type { Piece } from '../model/types.ts';
import { Stage } from '../stage/stage.ts';
import { announcement, board, choosing, commit, draw, drawing, duplicateSelected, editing, linking, pickForThread, redo, removeSelected, select, selectedIds, selectedPiece, selection, titleOf, toggle, undo } from '../store/app.ts';
import { stopRecording } from '../store/sounds.ts';
import { cropping, filesIn, openFiles, placeFiles, placePhotos, placeText, stage, viewing } from './actions.ts';
import { CropDialog } from './Crop.tsx';
import { frameVars, useGround } from './ground.ts';
import { Outline, outlineOpen } from './Outline.tsx';
import { Pencils, Recorder } from './Pencils.tsx';
import { GroundInk, Over, Pieces, Pin, Zones } from './Pieces.tsx';
import { change, Tools, turn } from './Tools.tsx';
import { TopBar } from './TopBar.tsx';
import { Tray } from './Tray.tsx';
import { Viewer } from './Viewer.tsx';

export function edit(p: Piece) {
  if (p.type === 'photo' && !p.frame) {
    viewing.value = p.id;
    return;
  }
  select([p.id]);
  if (p.type !== 'sticker') editing.value = p.id;
}

const EDGES = ['top', 'right', 'bottom', 'left', 'top left', 'top right', 'bottom right', 'bottom left'];

const inField = (e: Event) => (e.target as Element | null)?.closest?.('input, textarea, select, dialog, [contenteditable]') != null;

function onKey(e: KeyboardEvent) {
  if (inField(e) || e.isComposing) return;
  const b = board.value;
  if (!b) return;
  const ctrl = e.ctrlKey || e.metaKey;
  const key = e.key.toLowerCase();
  const stop = () => e.preventDefault();
  if (ctrl && key === 'z') { stop(); return e.shiftKey ? redo() : undo(); }
  if (ctrl && key === 'y') { stop(); return redo(); }
  if (ctrl && key === 'a') { stop(); return select(b.pieces.map((p) => p.id)); }
  if (ctrl && key === 'd' && selectedIds.value.size) { stop(); return duplicateSelected(); }
  if (ctrl && key === 'f') { stop(); outlineOpen.value = true; return; }
  if (e.key === 'Escape') {
    if (drawing.value) draw(null);
    else if (linking.value) linking.value = null;
    else if (choosing.value) choosing.value = false;
    else if (selection.value) selection.value = null;
    else outlineOpen.value = false;
    return;
  }
  if (key === 'd' && !ctrl && !e.altKey) { stop(); return drawing.value ? draw(null) : draw(); }
  const el = document.activeElement as HTMLElement | null;
  const id = el?.dataset.piece;
  // A thread chosen with the hand leaves the focus nowhere in particular.
  if (e.key === 'Delete' || e.key === 'Backspace') {
    if (!selection.value || !(id || el === document.body || el?.closest('.view'))) return;
    stop();
    const next = el?.nextElementSibling ?? el?.previousElementSibling;
    removeSelected();
    if (id) (next instanceof HTMLElement ? next : document.querySelector<HTMLElement>('.view'))?.focus({ preventScroll: true });
    return;
  }
  // The rest acts on the piece that has the focus.
  const p = id ? b.pieces.find((q) => q.id === id) : undefined;
  if (!p || ctrl) return;
  if (e.key === 'Enter' || e.key === ' ') {
    stop();
    return linking.value ? pickForThread(p.id) : choosing.value ? toggle(p.id) : edit(p);
  }
  // While choosing several, the piece joins the others instead of taking their place.
  const take = () => { if (!selectedIds.value.has(p.id)) select(choosing.value ? [...selectedIds.value, p.id] : [p.id]); };
  if (e.key === 'ContextMenu' || (e.key === 'F10' && e.shiftKey) || key === 'm') {
    stop();
    take();
    requestAnimationFrame(() => document.querySelector<HTMLElement>('.tools button, .tools input')?.focus());
    return;
  }
  if (e.key === '[' || e.key === ']') { stop(); return turn(e.key === '[' ? -3 : 3); }
  const way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
  if (!way) return;
  stop();
  take();
  if (e.altKey) {
    return change((q) => {
      const w = Math.min(20000, Math.max(60, q.w + way[0] * 20));
      return 'h' in q ? { ...q, w, h: Math.min(20000, Math.max(60, q.h + way[1] * 20)) } : { ...q, w };
    }, 'size');
  }
  const n = e.shiftKey ? 50 : 10;
  stage.current?.carry(way[0] * n, way[1] * n);
  stage.current?.reveal(p.id);
}

/** The lamp of the night: it slides along the top of the board, and the light goes with it. */
function Lamp() {
  const at = board.value?.lamp ?? 0.5;
  const from = useRef<number | null>(null);
  const move = (lamp: number) => {
    const b = board.value;
    if (b) commit({ ...b, lamp: Math.min(0.94, Math.max(0.06, lamp)) }, 'lamp');
  };
  return (
    <div
      ref={(el) => { if (stage.current) stage.current.lamp = el; }}
      class="lamp"
      role="slider"
      tabIndex={0}
      aria-label={t('lamp')}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(at * 100)}
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); from.current = e.clientX; }}
      onPointerMove={(e) => {
        if (from.current === null) return;
        move((board.value?.lamp ?? 0.5) + (e.clientX - from.current) / stage.current!.cam.z / board.value!.w);
        from.current = e.clientX;
      }}
      onLostPointerCapture={() => { from.current = null; }}
      onKeyDown={(e) => {
        const by = { ArrowLeft: -0.04, ArrowDown: -0.04, ArrowRight: 0.04, ArrowUp: 0.04 }[e.key];
        if (!by) return;
        e.preventDefault();
        e.stopPropagation();
        move(at + by);
      }}
    ><i /></div>
  );
}

export function BoardView() {
  const b = board.value!;
  const view = useRef<HTMLDivElement>(null);
  const surface = useRef<HTMLDivElement>(null);
  const edges = useRef<HTMLDivElement>(null);
  const over = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const handles = useRef<HTMLDivElement>(null);
  const mark = useRef<HTMLDivElement>(null);
  const papers = useRef<HTMLDivElement>(null);
  const light = useRef<HTMLDivElement>(null);
  const stroke = useRef<SVGPathElement>(null);
  const grips = useRef<HTMLDivElement>(null);
  const dropping = useSignal(false);
  const ground = useGround(b.material);
  const look = lookOf(b);

  // Before the pieces: they hand their elements to the stage as they appear.
  if (!stage.current) stage.current = new Stage();
  useLayoutEffect(() => {
    const s = stage.current!;
    s.start({ view: view.current!, board: surface.current!, edges: edges.current!, pieces: papers.current!, over: over.current!, light: light.current!, grips: grips.current!, canvas: canvas.current!, handles: handles.current!, mark: mark.current!, stroke: stroke.current! });
    s.onEdit = edit;
    s.fit();
    return () => {
      s.destroy();
      stage.current = null;
    };
  }, []);

  useLayoutEffect(() => {
    const paste = (e: ClipboardEvent) => {
      if (inField(e) || !e.clipboardData) return;
      const files = [...e.clipboardData.files];
      const text = e.clipboardData.getData('text/plain');
      if (files.length) void placeFiles(files);
      else if (text) placeText(text);
      else return;
      e.preventDefault();
    };
    addEventListener('keydown', onKey);
    addEventListener('paste', paste);
    return () => {
      removeEventListener('keydown', onKey);
      removeEventListener('paste', paste);
      cropping.value = viewing.value = null;
      outlineOpen.value = false;
      void stopRecording(false);
    };
  }, []);

  const drop = async (e: DragEvent) => {
    e.preventDefault();
    dropping.value = false;
    if (!e.dataTransfer) return;
    const at = stage.current?.spot(e);
    const text = e.dataTransfer.getData('text/plain');
    const { files, folder } = await filesIn(e.dataTransfer);
    if (files.some((f) => /\.tabula$/i.test(f.name))) {
      const id = await openFiles(files);
      if (id) location.hash = `#/${id}`;
    } else if (files.length) await placeFiles(files, at, folder);
    else if (folder) await placePhotos([]);
    else if (text) placeText(text, at);
  };

  const chosen = selectedPiece.value;
  const size = { width: `${b.w}px`, height: `${b.h}px` };
  // What is said about a line drawn on a slate or a whiteboard is written there too.
  const drawn = isDrawn(look.line);
  const written = drawn && isWritable(b.material);
  return (
    <div class={`desk material-${b.material.kind} ${drawn ? 'line-drawn' : ''}${written ? ' written' : ''}`} data-theme={look.theme} style={{ ...frameVars(look), '--thread': lineColor(look), '--chalk': chalkOn(b.material), '--ground': groundColor(b.material), '--lamp': `${(b.lamp ?? 0.5) * 100}%` }}>
      <a class="skip" href="#tray" onClick={(e) => { e.preventDefault(); document.querySelector<HTMLElement>('#tray button')?.focus(); }}>{t('skipBoard')}</a>
      <TopBar />
      <main
        ref={view}
        class={`view${linking.value ? ' linking' : ''}${drawing.value ? ' drawing' : ''}`}
        aria-label={t('boardArea', { name: titleOf(b) })}
        tabIndex={-1}
        onDragOver={(e) => { e.preventDefault(); dropping.value = true; }}
        onDragLeave={(e) => { if (e.target === e.currentTarget || !view.current?.contains(e.relatedTarget as Node | null)) dropping.value = false; }}
        onDrop={(e) => void drop(e)}
        onContextMenu={(e) => { if ((e.target as Element).closest('[data-piece]') && !editing.value) e.preventDefault(); }}
      >
        <div ref={surface} class="board" style={size}>
          <div class="stuff" style={ground} />
          <GroundInk />
          <div ref={edges} class="edges" aria-hidden="true">
            {EDGES.map((sides) => <i key={sides} class={sides} data-frame={sides} title={t('dragFrame')} />)}
          </div>
          <Zones />
        </div>
        <div ref={papers} class="papers" style={size}>
          {b.pieces.length === 0 && (
            <div class="invite">
              <p>{t(matchMedia('(pointer: coarse)').matches ? 'emptyHintTouch' : 'emptyHint')}</p>
              <span class="fix" aria-hidden="true">{look.fix === 'tape' ? <i class="tape" /> : <Pin p={{ type: 'note', fix: look.fix }} />}</span>
            </div>
          )}
          <Pieces />
        </div>
        <canvas ref={canvas} class="threads" aria-hidden="true" />
        <div ref={over} class="over" aria-hidden="true">
          <Over />
          <svg class="stroke"><path ref={stroke} /></svg>
        </div>
        <div ref={light} class="light" style={{ '--w': size.width, '--h': size.height }} />
        <div ref={grips} class="grips" aria-hidden="true">
          <div ref={handles} class={`handles${chosen?.fix === 'magnet' || chosen?.fix === 'peg' ? ' wide-ring' : ''}`} hidden>
            {chosen && (
              <>
                <i data-handle="left" title={t('dragCorner')} />
                <i data-handle="right" title={t('dragCorner')} />
                {chosen.type !== 'zone' && <i data-handle="turn" title={t('dragTurn')} />}
                {chosen.type !== 'zone' && chosen.fix !== 'none' && <i data-handle="pin" title={t('dragPin')} />}
              </>
            )}
          </div>
          <div ref={mark} class="mark" hidden />
        </div>
        {dropping.value && <div class="drop">{t('dropHere')}</div>}
      </main>
      {look.theme === 'night' && <section aria-label={t('lamp')}><Lamp /></section>}
      <Tools />
      {linking.value && (
        <div class="hint" role="status">
          {t(linking.value.from ? 'pickSecond' : 'pickFirst')}
          <button type="button" onClick={() => { linking.value = null; }}>{t('cancel')}</button>
        </div>
      )}
      {choosing.value && (
        <div class="hint">
          <span role="status">{selectedIds.value.size > 1 ? t('pieces', { n: selectedIds.value.size }) : t('pickPieces')}</span>
          <button type="button" onClick={() => { choosing.value = false; }}>{t('done')}</button>
        </div>
      )}
      <Pencils />
      <Recorder />
      <Tray />
      {outlineOpen.value && <Outline />}
      {viewing.value && <Viewer id={viewing.value} />}
      {cropping.value && <CropDialog id={cropping.value} />}
      <div class="unseen" role="status">{announcement.value}</div>
    </div>
  );
}
