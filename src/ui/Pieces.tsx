import { useComputed } from '@preact/signals';
import { memo } from 'preact/compat';
import { useLayoutEffect, useRef } from 'preact/hooks';
import { fixingOf } from '../stage/fixings.ts';
import { formatDate, t } from '../i18n/index.ts';
import { inkOn } from '../model/color.ts';
import { chalkOn, zoneChalk } from '../model/look.ts';
import { originOf, transformOf } from '../model/geometry.ts';
import { updatePieces } from '../model/ops.ts';
import type { Photo, Piece } from '../model/types.ts';
import { board, byId, commit, createBoard, editing, linking, select, selectedIds, tiedIds } from '../store/app.ts';
import { sharp, shown } from '../store/images.ts';
import { stage } from './actions.ts';

const KIND = { photo: 'photo', note: 'note', clip: 'clip', swatch: 'swatch', zone: 'zone' } as const;

/** What a piece is called in lists and by screen readers. */
export function nameOf(p: Piece): string {
  const text = (p.type === 'clip' && p.title) || p.text || (p.type === 'photo' && (p.alt || shown.value.get(p.image)?.meta.name)) || (p.type === 'swatch' && p.color) || '';
  const short = text.length > 80 ? `${text.slice(0, 80)}…` : text;
  return short ? `${t(KIND[p.type])}: ${short}` : t(KIND[p.type]);
}

export function threadsOf(id: string) {
  return (board.value?.threads ?? []).flatMap((thread) => {
    const other = byId.value.get(thread.a === id ? thread.b : thread.b === id ? thread.a : '');
    return other ? [{ thread, other }] : [];
  });
}

function describe(p: Piece): string | undefined {
  const joined = threadsOf(p.id).map(({ other, thread }) => (thread.label ? `${nameOf(other)} (${thread.label})` : nameOf(other)));
  const parts = [p.date && formatDate(p.date, true), p.type === 'photo' && p.text && p.alt, joined.length && t('joinedToList', { list: joined.join('; ') })].filter(Boolean);
  return parts.length ? parts.join('. ') : undefined;
}

/** The box being written in. The text goes to the board as it is typed, so closing the page loses nothing. */
function EditBox({ value, label, first, line, onWrite }: { value: string; label: string; first: boolean; line: boolean; onWrite: (text: string) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current!;
    el.textContent = value;
    if (first) {
      el.focus({ preventScroll: true });
      getSelection()?.selectAllChildren(el);
      if (value) getSelection()?.collapseToEnd();
    }
  }, []);
  const read = () => {
    // A box left empty may keep a line break of its own.
    const text = ref.current!.innerText.replace(/\r/g, '').replace(/\n$/, '');
    onWrite(line ? text.replace(/\s*\n\s*/g, ' ') : text);
  };
  return (
    <div
      ref={ref}
      class="write"
      role="textbox"
      aria-label={label}
      aria-multiline={!line}
      data-empty={label}
      contentEditable={'plaintext-only' as unknown as boolean}
      spellcheck
      onInput={read}
      onKeyDown={(e) => {
        if (e.key === 'Escape' || (e.key === 'Enter' && (line || e.ctrlKey || e.metaKey) && !e.isComposing)) {
          e.preventDefault();
          const piece = ref.current?.closest<HTMLElement>('[data-piece]');
          editing.value = null;
          piece?.focus({ preventScroll: true });
        }
        e.stopPropagation();
      }}
    />
  );
}

function Words({ piece, field, label, on, first = true, line = false }: { piece: Piece; field: 'text' | 'title'; label: string; on: boolean; first?: boolean; line?: boolean }) {
  const value = field === 'title' ? (piece.type === 'clip' ? piece.title : '') : piece.text;
  if (!on) return <div class="words">{value}</div>;
  return (
    <EditBox
      value={value}
      label={label}
      first={first}
      line={line}
      onWrite={(text) => {
        const b = board.value;
        const limit = field === 'title' || line || piece.type === 'photo' ? 1000 : 20000;
        if (b && text !== value) commit(updatePieces(b, new Set([piece.id]), (p) => ({ ...p, [field]: text.slice(0, limit) })), `write-${piece.id}`);
      }}
    />
  );
}

function Picture({ p }: { p: Photo }) {
  const s = shown.value.get(p.image);
  const c = p.crop ?? { x: 0, y: 0, w: 1, h: 1 };
  const url = s && (sharp.value.has(p.image) && s.full ? s.full : s.thumb);
  return (
    <div class="picture" style={{ aspectRatio: String((c.w * p.ratio) / c.h) }}>
      {url && (
        <img
          src={url}
          alt=""
          draggable={false}
          decoding="async"
          style={{ width: `${100 / c.w}%`, height: `${100 / c.h}%`, left: `${(-100 * c.x) / c.w}%`, top: `${(-100 * c.y) / c.h}%` }}
        />
      )}
    </div>
  );
}

function Content({ p, on }: { p: Piece; on: boolean }) {
  switch (p.type) {
    case 'photo':
      return (
        <>
          <Picture p={p} />
          {p.frame && <div class="caption"><Words piece={p} field="text" label={t('writeCaption')} on={on} line /></div>}
        </>
      );
    case 'note':
      return (
        <>
          <Words piece={p} field="text" label={t('writeNote')} on={on} />
          {p.start && <button type="button" class="start" onClick={() => void createBoard().then((id) => { location.hash = `#/${id}`; })}>{t('hangBoard')}</button>}
        </>
      );
    case 'clip':
      return (
        <div class="cut">
          <div class="headline"><Words piece={p} field="title" label={t('writeHeadline')} on={on} line /></div>
          <div class={`body${p.w >= 340 ? ' two' : ''}`}><Words piece={p} field="text" label={t('writeClip')} on={on} first={false} /></div>
        </div>
      );
    case 'swatch':
      return (
        <>
          <i class="ink" style={{ background: p.color }} />
          <div class="name"><Words piece={p} field="text" label={t('writeSwatch')} on={on} line /></div>
          <span class="code">{p.color}</span>
        </>
      );
    case 'zone':
      return <Words piece={p} field="text" label={t('writeZone')} on={on} line />;
  }
}

export function Pin({ p }: { p: Pick<Piece, 'type' | 'fix'> }) {
  const f = fixingOf(p);
  // An image, not a gradient: scripts/pins.mjs says why.
  return f && <i class="pin" style={{ backgroundImage: `url("${f.src}")`, left: `${f.x}px`, top: `${f.y}px`, width: `${f.w}px`, height: `${f.h}px` }} />;
}

const PieceView = memo(function PieceView({ p }: { p: Piece }) {
  const on = useComputed(() => editing.value === p.id).value;
  const chosen = useComputed(() => selectedIds.value.has(p.id)).value;
  const from = useComputed(() => linking.value?.from === p.id).value;
  // Asked of the board, not of `p`: a computed value only looks again when a signal changes.
  const about = useComputed(() => describe(byId.value.get(p.id) ?? p)).value;
  const name = useComputed(() => nameOf(byId.value.get(p.id) ?? p)).value;
  // Wool goes from pin to pin: a tied pin hangs over it instead. See Over.
  const tied = useComputed(() => tiedIds.value.has(p.id) && board.value?.line !== 'chalk').value;
  // On a slate a zone is drawn with chalk.
  const ground = useComputed(() => (p.type === 'zone' && board.value?.material.kind === 'slate' ? board.value.material : null)).value;
  const tinted = p.type === 'note' || p.type === 'zone';
  return (
    <div
      ref={(el) => stage.current?.piece(p.id, el)}
      data-piece={p.id}
      class={`piece ${p.type}${p.type === 'photo' && p.frame ? ' framed' : ''}${p.type === 'note' && p.big ? ' big' : ''}${ground ? ' chalked' : ''}${chosen ? ' chosen' : ''}${from ? ' from' : ''}${on ? ' on' : ''}`}
      tabIndex={0}
      role="group"
      aria-label={name}
      aria-description={about}
      style={{
        transform: transformOf(p), transformOrigin: originOf(p), width: `${p.w}px`, zIndex: p.z, '--at': `${p.at * 100}%`,
        ...(p.type === 'zone' && { height: `${p.h}px` }),
        ...(tinted && (ground ? { '--c': zoneChalk(p.color, ground), color: chalkOn(ground) } : { '--c': p.color, color: inkOn(p.color) })),
      }}
      onFocus={(e) => {
        // Arriving with the keyboard, not with the hand.
        if (e.target !== e.currentTarget || !e.currentTarget.matches(':focus-visible') || linking.value) return;
        if (!selectedIds.value.has(p.id)) select([p.id]);
        stage.current?.reveal(p.id);
      }}
      onFocusOut={(e) => {
        if (editing.value === p.id && !e.currentTarget.contains(e.relatedTarget as Node | null)) editing.value = null;
      }}
    >
      <Content p={p} on={on} />
      {p.date && <time class="date" dateTime={p.date}>{formatDate(p.date)}</time>}
      {p.link && (
        <a class="link" href={p.link} target="_blank" rel="noopener noreferrer" title={p.link} aria-label={t('openLink', { link: p.link })}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 14a4 4 0 0 0 6 .5l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6-.5l-3 3a4 4 0 0 0 6 6l1-1" /></svg>
        </a>
      )}
      {p.fix !== 'none' && !(p.fix !== 'tape' && tied) && <span class="fix" aria-hidden="true">{p.fix === 'tape' ? <i class="tape" /> : <Pin p={p} />}</span>}
    </div>
  );
});

/** Zones first, then the rest, in the order they were put up: the order a screen reader follows. */
export const Zones = () => <>{board.value?.pieces.map((p) => p.type === 'zone' && <PieceView key={p.id} p={p} />)}</>;
export const Pieces = () => <>{board.value?.pieces.map((p) => p.type !== 'zone' && <PieceView key={p.id} p={p} />)}</>;

/** What goes over the threads: the pins they are tied to, and their labels. */
export function Over() {
  const b = board.value;
  if (!b) return null;
  const tied = b.line === 'chalk' ? new Set() : tiedIds.value;
  return (
    <>
      {b.pieces.map((p) => (p.fix === 'pin' || p.fix === 'magnet') && tied.has(p.id) && (
        <div key={p.id} class="knot" ref={(el) => stage.current?.pin(p.id, el)} style={{ transform: `translate(${p.x}px,${p.y}px)` }}><Pin p={p} /></div>
      ))}
      {b.threads.map((x) => x.label && <div key={x.id} class="tag" ref={(el) => stage.current?.tag(x.id, el)}><span>{x.label}</span></div>)}
    </>
  );
}
