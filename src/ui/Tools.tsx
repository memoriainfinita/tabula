// The actions of whatever is selected, beside it.
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { t } from '../i18n/index.ts';
import { isDrawn, movePin } from '../model/geometry.ts';
import { INKS, withInk } from '../model/ink.ts';
import { lineColors, lookOf } from '../model/look.ts';
import { goAlong, lower, NOTE_COLORS, raise, updatePieces, updateThread, withStuck, ZONE_COLORS } from '../model/ops.ts';
import { isStuck, safeLink, type Line, type Piece, type Thread } from '../model/types.ts';
import { board, byId, choosing, commit, draw, drawing, duplicateSelected, editing, linking, removeSelected, selectedIds, selectedThread, selection, startLink } from '../store/app.ts';
import { cropping, putFace, stage, viewing } from './actions.ts';
import { Choice, Menu, Palette } from './common.tsx';
import { nameOf } from './Pieces.tsx';

/** Changes every selected piece. `key` groups what should undo together. */
export function change(fn: (p: Piece) => Piece, key = '') {
  const b = board.value;
  if (b && selectedIds.value.size) commit(updatePieces(b, selectedIds.value, fn), key);
}
export function turn(by: number) {
  const b = board.value;
  const chosen = selectedIds.value;
  if (!b || !chosen.size) return;
  const next = new Map<string, Piece>();
  for (const p of b.pieces) {
    if (!chosen.has(p.id) || p.type === 'zone') continue;
    const turned = { ...p, r: Math.round((((p.r + by + 540) % 360) - 180) * 10) / 10 };
    next.set(p.id, turned);
    // What is stuck on it turns with it.
    const stuck = withStuck(b, new Set([p.id]), (q) => stage.current!.tall(q));
    for (const q of b.pieces) if (q.id !== p.id && stuck.has(q.id) && !chosen.has(q.id)) next.set(q.id, goAlong(q, p, turned));
  }
  commit(updatePieces(b, new Set(next.keys()), (p) => next.get(p.id)!), 'turn');
}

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
  const hung = pieces.filter((p) => p.type !== 'zone' && !isStuck(p));
  const photos = pieces.filter((p) => p.type === 'photo');
  const notes = pieces.filter((p) => p.type === 'note');
  const and = (fn: () => void) => () => { fn(); close(); };
  const order = (fn: typeof raise) => and(() => { const b = board.value; if (b) commit(fn(b, withStuck(b, selectedIds.value))); });
  return (
    <>
      {one?.type === 'photo' && <button type="button" class="row" onClick={and(() => { cropping.value = one.id; })}>{t('crop')}</button>}
      {one?.type === 'person' && one.image && <button type="button" class="row" onClick={and(() => change(({ image: _, ...p }: Piece & { image?: string }) => p as Piece))}>{t('dropFace')}</button>}
      {pieces.some((p) => p.ink) && <button type="button" class="row" onClick={and(() => change((p) => withInk(p, undefined)))}>{t('rubOut')}</button>}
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
          <Choice label={t('fixedWith')} value={hung[0].fix} options={[['pin', t('pin')], ['magnet', t('magnet')], ['tape', t('tape')], ['peg', t('peg')], ['none', t('nothing')]]} onPick={(fix) => change((p) => (p.type === 'zone' || isStuck(p) ? p : { ...p, fix }))} />
          <Choice
            label={t('pinPlace')}
            value={hung[0].at < 0.35 ? 'l' : hung[0].at > 0.65 ? 'r' : 'm'}
            options={[['l', t('left')], ['m', t('middle')], ['r', t('right')]]}
            onPick={(v) => change((p) => (p.type === 'zone' || isStuck(p) ? p : movePin(p, v === 'l' ? 0.08 : v === 'r' ? 0.92 : 0.5)))}
          />
        </>
      )}
      {!choosing.value && <button type="button" class="row" onClick={and(() => { choosing.value = true; })}>{t('chooseSeveral')}</button>}
      <button type="button" class="row" onClick={order(raise)}>{t('toFront')}</button>
      <button type="button" class="row" onClick={order(lower)}>{t('toBack')}</button>
      <button type="button" class="row" onClick={and(duplicateSelected)}>{t('duplicate')}</button>
    </>
  );
}

const LINE_NAME = { wool: 'thread', twine: 'twine', fine: 'thread', cable: 'cable', chalk: 'chalk', marker: 'drawnLine' } as const satisfies Record<Line, string>;
/** What joins the pieces of this board: its name on the buttons. */
export const lineName = () => t(LINE_NAME[board.value?.line ?? 'wool']);

function Strand({ thread }: { thread: Thread }) {
  const b = board.value!;
  const set = (part: 'tight' | 'dashed' | 'arrow', value: true | Thread['arrow']) => {
    const { [part]: _, ...rest } = thread;
    commit({ ...b, threads: b.threads.map((x) => (x.id === thread.id ? { ...rest, ...(value && { [part]: value }) } : x)) });
  };
  const towards = (id: string) => t('towards', { name: nameOf(byId.value.get(id)!) });
  return (
    <>
      <label class="row check"><input type="checkbox" checked={thread.dashed ?? false} onChange={(e) => set('dashed', e.currentTarget.checked || undefined)} />{t('dashed')}</label>
      {!isDrawn(b.line) && <label class="row check"><input type="checkbox" checked={thread.tight ?? false} onChange={(e) => set('tight', e.currentTarget.checked || undefined)} />{t('tight')}</label>}
      <Choice tall label={t('arrow')} value={thread.arrow ?? 'none'} options={[['none', t('noArrow')], ['b', towards(thread.b)], ['a', towards(thread.a)], ['both', t('bothWays')]]} onPick={(v) => set('arrow', v === 'none' ? undefined : v)} />
    </>
  );
}

const colorsFor = (p: Piece) => (p.type === 'zone' ? ZONE_COLORS : p.type === 'stamp' ? INKS.slice(0, 4) : p.type === 'sticker' ? [...INKS.slice(0, 4), '#e0a526', '#5b4a7d'] : NOTE_COLORS);

export function Tools() {
  const ref = useRef<HTMLDivElement>(null);
  const thread = selectedThread.value;
  const pieces = [...selectedIds.value].flatMap((id) => byId.value.get(id) ?? []);
  const on = (thread !== null || pieces.length > 0) && !editing.value && !linking.value && !drawing.value;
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
          <Menu up label={t('stroke')}>{() => <Strand thread={thread} />}</Menu>
        </>
      )}
      {pieces.length > 1 && !choosing.value && <span class="count">{t('pieces', { n: pieces.length })}</span>}
      {colored.length > 0 && (
        <Menu up class="dot" name={t('color')} label={<i style={{ background: colored[0].color }} />}>
          {() => <Palette colors={colorsFor(colored[0])} value={colored[0].color} onPick={recolor} />}
        </Menu>
      )}
      {one && one.type !== 'sticker' && !(one.type === 'photo' && !one.frame) && <button type="button" onClick={() => stage.current?.onEdit(one)}>{t('edit')}</button>}
      {one?.type === 'photo' && <button type="button" onClick={() => { viewing.value = one.id; }}>{t('see')}</button>}
      {one?.type === 'person' && (
        <label class="pick-face">
          <input type="file" accept="image/*" onChange={(e) => { const [file] = e.currentTarget.files ?? []; e.currentTarget.value = ''; if (file) void putFace(one.id, file); }} />
          {t('photo')}
        </label>
      )}
      {one?.type === 'sheet' && <button type="button" onClick={() => { draw(); stage.current?.approach(one.id); }}>{t('draw')}</button>}
      {one && <button type="button" onClick={() => startLink(one.id)}>{lineName()}</button>}
      {pieces.length > 0 && <Menu up label={t('more')}>{(close) => <More pieces={pieces} close={close} />}</Menu>}
      <button type="button" onClick={removeSelected}>{t('remove')}</button>
    </div>
  );
}
