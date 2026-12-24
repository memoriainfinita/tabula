import { useSignal } from '@preact/signals';
import { useEffect, useLayoutEffect, useRef } from 'preact/hooks';
import { t } from '../i18n/index.ts';
import type { Board, Piece } from '../model/types.ts';
import { TEXTURES, TILE } from '../stage/materials.ts';
import { Stage } from '../stage/stage.ts';
import { announcement, board, duplicateSelected, editing, linking, pickForThread, redo, removeSelected, select, selectedIds, selectedPiece, selection, titleOf, undo } from '../store/app.ts';
import { fullUrl, shown } from '../store/images.ts';
import { cropping, filesIn, openFiles, placePhotos, placeText, stage, viewing } from './actions.ts';
import { CropDialog } from './Crop.tsx';
import { Outline, outlineOpen } from './Outline.tsx';
import { Over, Pieces } from './Pieces.tsx';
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
  editing.value = p.id;
}

function useMaterial(b: Board) {
  const m = b.material;
  const image = m.kind === 'own' ? m.image : null;
  const cover = m.kind === 'own' && m.fit === 'cover';
  useEffect(() => {
    if (image && cover) void fullUrl(image);
  }, [image, cover]);
  if (m.kind === 'plain') return { backgroundColor: '#3d5650' };
  if (m.kind !== 'own') return { backgroundImage: `url("${TEXTURES[m.kind]}")`, backgroundSize: `${TILE}px` };
  const s = shown.value.get(m.image);
  if (!s) return { backgroundColor: '#b9bdb7' };
  return cover
    ? { backgroundImage: `url("${s.full ?? s.thumb}")`, backgroundSize: 'cover', backgroundPosition: 'center' }
    : { backgroundImage: `url("${s.thumb}")`, backgroundSize: `${Math.min(600, s.meta.w)}px` };
}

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
    if (linking.value) linking.value = null;
    else if (selection.value) selection.value = null;
    else outlineOpen.value = false;
    return;
  }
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
    return linking.value ? pickForThread(p.id) : edit(p);
  }
  if (e.key === 'ContextMenu' || (e.key === 'F10' && e.shiftKey) || key === 'm') {
    stop();
    if (!selectedIds.value.has(p.id)) select([p.id]);
    requestAnimationFrame(() => document.querySelector<HTMLElement>('.tools button, .tools input')?.focus());
    return;
  }
  if (e.key === '[' || e.key === ']') { stop(); return turn(e.key === '[' ? -3 : 3); }
  const way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
  if (!way) return;
  stop();
  if (!selectedIds.value.has(p.id)) select([p.id]);
  if (e.altKey) {
    return change((q) => {
      const w = Math.min(20000, Math.max(60, q.w + way[0] * 20));
      return q.type === 'zone' ? { ...q, w, h: Math.min(20000, Math.max(60, q.h + way[1] * 20)) } : { ...q, w };
    }, 'size');
  }
  const n = e.shiftKey ? 50 : 10;
  stage.current?.carry(way[0] * n, way[1] * n);
  stage.current?.reveal(p.id);
}

export function BoardView() {
  const b = board.value!;
  const view = useRef<HTMLDivElement>(null);
  const surface = useRef<HTMLDivElement>(null);
  const over = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const handles = useRef<HTMLDivElement>(null);
  const mark = useRef<HTMLDivElement>(null);
  const dropping = useSignal(false);
  const look = useMaterial(b);

  // Before the pieces: they hand their elements to the stage as they appear.
  if (!stage.current) stage.current = new Stage();
  useLayoutEffect(() => {
    const s = stage.current!;
    s.start({ view: view.current!, board: surface.current!, over: over.current!, canvas: canvas.current!, handles: handles.current!, mark: mark.current! });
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
      if (files.length) void placePhotos(files);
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
    } else if (files.length) await placePhotos(files, at, folder);
    else if (folder) await placePhotos([]);
    else if (text) placeText(text, at);
  };

  const chosen = selectedPiece.value;
  return (
    <div class={`desk material-${b.material.kind}`}>
      <a class="skip" href="#tray" onClick={(e) => { e.preventDefault(); document.querySelector<HTMLElement>('#tray button')?.focus(); }}>{t('skipBoard')}</a>
      <TopBar />
      <main
        ref={view}
        class={`view${linking.value ? ' linking' : ''}`}
        aria-label={t('boardArea', { name: titleOf(b) })}
        tabIndex={-1}
        onDragOver={(e) => { e.preventDefault(); dropping.value = true; }}
        onDragLeave={(e) => { if (e.target === e.currentTarget || !view.current?.contains(e.relatedTarget as Node | null)) dropping.value = false; }}
        onDrop={(e) => void drop(e)}
        onContextMenu={(e) => { if ((e.target as Element).closest('[data-piece]') && !editing.value) e.preventDefault(); }}
      >
        <div ref={surface} class="board" style={{ width: `${b.w}px`, height: `${b.h}px` }}>
          <div class="stuff" style={look} />
          <Pieces />
          <div class="light" />
        </div>
        <canvas ref={canvas} class="threads" aria-hidden="true" />
        <div ref={over} class="over" aria-hidden="true">
          <Over />
          <div ref={handles} class="handles" hidden>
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
      <Tools />
      {linking.value && (
        <div class="hint" role="status">
          {t(linking.value.from ? 'pickSecond' : 'pickFirst')}
          <button type="button" onClick={() => { linking.value = null; }}>{t('cancel')}</button>
        </div>
      )}
      <Tray />
      {outlineOpen.value && <Outline />}
      {viewing.value && <Viewer id={viewing.value} />}
      {cropping.value && <CropDialog id={cropping.value} />}
      <div class="unseen" role="status">{announcement.value}</div>
    </div>
  );
}
