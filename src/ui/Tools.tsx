// The actions of whatever is selected, beside it.
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { t } from '../i18n/index.ts';
import { movePin } from '../model/geometry.ts';
import { lineColors, lookOf } from '../model/look.ts';
import { lower, NOTE_COLORS, raise, updatePieces, updateThread, ZONE_COLORS } from '../model/ops.ts';
import { safeLink, type Piece } from '../model/types.ts';
import { board, byId, commit, duplicateSelected, editing, linking, removeSelected, selectedIds, selectedThread, selection } from '../store/app.ts';
import { cropping, stage, viewing } from './actions.ts';
import { Choice, Menu, Palette } from './common.tsx';

/** Changes every selected piece. `key` groups what should undo together. */
export function change(fn: (p: Piece) => Piece, key = '') {
  const b = board.value;
  if (b && selectedIds.value.size) commit(updatePieces(b, selectedIds.value, fn), key);
}
export const turn = (by: number) => change((p) => (p.type === 'zone' ? p : { ...p, r: Math.round((((p.r + by + 540) % 360) - 180) * 10) / 10 }), 'turn');

const recolor = (color: string) => change((p) => ('color' in p ? { ...p, color } : p), 'color');

function LinkField({ piece }: { piece: Piece }) {
  const [text, setText] = useState(piece.link ?? '');
  const bad = text.trim() !== '' && !safeLink(text);
  const save = () => {
    const link = safeLink(text);
    if (bad || (link ?? undefined) === piece.link) return;
    change(({ link: _, ...p }) => (link ? { ...p, link } : p) as Piece);
    setText(link ?? '');
  };
  return (
    <label class="field">
      {t('link')}
      <input type="url" inputMode="url" value={text} maxLength={4000} aria-invalid={bad} aria-describedby={bad ? 'bad-link' : undefined} onInput={(e) => setText(e.currentTarget.value)} onBlur={save} onKeyDown={(e) => { if (e.key === 'Enter') save(); }} />
      {bad && <small id="bad-link" class="bad">{t('badLink')}</small>}
    </label>
  );
}

function More({ pieces, close }: { pieces: Piece[]; close: () => void }) {
  const one = pieces.length === 1 ? pieces[0] : null;
  const hung = pieces.filter((p) => p.type !== 'zone');
  const photos = pieces.filter((p) => p.type === 'photo');
  const notes = pieces.filter((p) => p.type === 'note');
  const and = (fn: () => void) => () => { fn(); close(); };
  const order = (fn: typeof raise) => and(() => { const b = board.value; if (b) commit(fn(b, selectedIds.value)); });
  return (
    <>
      {one?.type === 'photo' && <button type="button" class="row" onClick={and(() => { cropping.value = one.id; })}>{t('crop')}</button>}
      {photos.length > 0 && (
        <label class="row check">
          <input type="checkbox" checked={photos.every((p) => p.frame)} onChange={(e) => { const frame = e.currentTarget.checked; change((p) => (p.type === 'photo' ? { ...p, frame } : p)); }} />
          {t('whiteBorder')}
        </label>
      )}
      {notes.length > 0 && (
        <label class="row check">
          <input type="checkbox" checked={notes.every((p) => p.big)} onChange={(e) => { const big = e.currentTarget.checked; change((p) => (p.type === 'note' ? { ...p, big } : p)); }} />
          {t('bigText')}
        </label>
      )}
      {one?.type === 'photo' && (
        <label class="field">
          {t('description')}
          <input value={one.alt} maxLength={1000} aria-describedby="alt-note" onInput={(e) => { const alt = e.currentTarget.value; change((p) => (p.type === 'photo' ? { ...p, alt } : p), 'alt'); }} />
          <small id="alt-note">{t('descriptionNote')}</small>
        </label>
      )}
      {one && (
        <>
          <label class="field">
            {t('date')}
            <input type="date" value={one.date ?? ''} max="9999-12-31" onChange={(e) => { const date = e.currentTarget.value; change(({ date: _, ...p }) => (date ? { ...p, date } : p) as Piece); }} />
          </label>
          <LinkField key={one.id} piece={one} />
        </>
      )}
      {hung.length > 0 && (
        <>
          <Choice label={t('fixedWith')} value={hung[0].fix} options={[['pin', t('pin')], ['magnet', t('magnet')], ['tape', t('tape')], ['none', t('nothing')]]} onPick={(fix) => change((p) => (p.type === 'zone' ? p : { ...p, fix }))} />
          <Choice
            label={t('pinPlace')}
            value={hung[0].at < 0.35 ? 'l' : hung[0].at > 0.65 ? 'r' : 'm'}
            options={[['l', t('left')], ['m', t('middle')], ['r', t('right')]]}
            onPick={(v) => change((p) => (p.type === 'zone' ? p : movePin(p, v === 'l' ? 0.08 : v === 'r' ? 0.92 : 0.5)))}
          />
        </>
      )}
      <button type="button" class="row" onClick={order(raise)}>{t('toFront')}</button>
      <button type="button" class="row" onClick={order(lower)}>{t('toBack')}</button>
      <button type="button" class="row" onClick={and(duplicateSelected)}>{t('duplicate')}</button>
    </>
  );
}

/** What joins the pieces of this board: its name on the buttons. */
export const lineName = () => t(board.value?.line === 'chalk' ? 'chalk' : 'thread');

export function Tools() {
  const ref = useRef<HTMLDivElement>(null);
  const thread = selectedThread.value;
  const pieces = [...selectedIds.value].flatMap((id) => byId.value.get(id) ?? []);
  const on = (thread !== null || pieces.length > 0) && !editing.value && !linking.value;
  useLayoutEffect(() => {
    if (!stage.current) return;
    stage.current.tools = ref.current;
    stage.current.refresh();
  });
  if (!on) return null;

  const colored = pieces.filter((p) => 'color' in p);
  const one = pieces.length === 1 ? pieces[0] : null;
  return (
    <div
      ref={ref}
      class="tools"
      role="region"
      aria-label={thread ? lineName() : t('pieces', { n: pieces.length })}
      onKeyDown={(e) => {
        if (e.key !== 'Escape') return;
        e.stopPropagation();
        if (one) document.querySelector<HTMLElement>(`[data-piece="${one.id}"]`)?.focus({ preventScroll: true });
        else selection.value = null;
      }}
    >
      {thread && (
        <>
          <Palette colors={lineColors(lookOf(board.value!))} value={thread.color} onPick={(color) => commit(updateThread(board.value!, thread.id, { color }), 'color')} />
          <input class="label" value={thread.label} placeholder={t('label')} aria-label={t('label')} maxLength={1000} onInput={(e) => commit(updateThread(board.value!, thread.id, { label: e.currentTarget.value }), `label-${thread.id}`)} />
        </>
      )}
      {pieces.length > 1 && <span class="count">{t('pieces', { n: pieces.length })}</span>}
      {colored.length > 0 && (
        <Menu up class="dot" name={t('color')} label={<i style={{ background: colored[0].color }} />}>
          {() => <Palette colors={colored[0].type === 'zone' ? ZONE_COLORS : NOTE_COLORS} value={colored[0].color} onPick={recolor} />}
        </Menu>
      )}
      {one && !(one.type === 'photo' && !one.frame) && <button type="button" onClick={() => stage.current?.onEdit(one)}>{t('edit')}</button>}
      {one?.type === 'photo' && <button type="button" onClick={() => { viewing.value = one.id; }}>{t('see')}</button>}
      {one && <button type="button" onClick={() => { linking.value = { from: one.id }; }}>{lineName()}</button>}
      {pieces.length > 0 && <Menu up label={t('more')}>{(close) => <More pieces={pieces} close={close} />}</Menu>}
      <button type="button" onClick={removeSelected}>{t('remove')}</button>
    </div>
  );
}
