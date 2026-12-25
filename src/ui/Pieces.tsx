import { useComputed } from '@preact/signals';
import { memo } from 'preact/compat';
import { useLayoutEffect, useRef } from 'preact/hooks';
import { CASSETTE_PARTS, NOBODY, REEL, REELS, STICKER_EDGE, STICKER_MARK, STICKERS } from '../stage/shapes.ts';
import { fixingOf } from '../stage/fixings.ts';
import { formatDate, formatLength, t, type Key } from '../i18n/index.ts';
import { inkOn, isDark } from '../model/color.ts';
import { strokePath } from '../model/ink.ts';
import { chalkOn, groundColor, inkOnGround, isWritable, zoneChalk } from '../model/look.ts';
import { isDrawn, originOf, stampSize, transformOf } from '../model/geometry.ts';
import { relist, updatePieces } from '../model/ops.ts';
import type { List, Person, Photo, Piece, Shape, Stroke, Voice } from '../model/types.ts';
import { board, byId, commit, createBoard, editing, linking, say, select, selectedIds, tiedIds } from '../store/app.ts';
import { sharp, shown } from '../store/images.ts';
import { play, playing } from '../store/sounds.ts';
import { stage } from './actions.ts';

const KIND = {
  photo: 'photo', note: 'note', clip: 'clip', swatch: 'swatch', zone: 'zone', sheet: 'sheet', list: 'list', person: 'person', stamp: 'stamp', sticker: 'sticker', voice: 'voice',
} as const;
export const SHAPE_NAME = {
  question: 'shQuestion', alert: 'shAlert', check: 'shCheck', cross: 'shCross', star: 'shStar', heart: 'shHeart', arrow: 'shArrow', eye: 'shEye',
} as const satisfies Record<Shape, Key>;

/** What a piece is called in lists and by screen readers. */
export function nameOf(p: Piece): string {
  const text = ('title' in p && p.title) || (p.type === 'sticker' && t(SHAPE_NAME[p.shape])) || p.text || (p.type === 'photo' && (p.alt || shown.value.get(p.image)?.meta.name)) || (p.type === 'swatch' && p.color) || '';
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
  const things = p.type === 'list' ? p.text.split('\n').flatMap((line, i) => (line.trim() ? [p.done[i] ?? false] : [])) : [];
  const parts = [things.length && t('doneOf', { i: things.filter(Boolean).length, n: things.length }), p.type === 'voice' && formatLength(p.seconds), p.ink && t('drawnOn'), p.date && formatDate(p.date, true), p.type === 'photo' && p.text && p.alt, joined.length && t('joinedToList', { list: joined.join('; ') })].filter(Boolean);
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
          // After the title comes the text.
          const next = e.key === 'Enter' && line ? [...(piece?.querySelectorAll<HTMLElement>('.write') ?? [])] : [];
          const after = next[next.indexOf(ref.current!) + 1];
          if (after) return after.focus({ preventScroll: true });
          editing.value = null;
          piece?.focus({ preventScroll: true });
        }
        e.stopPropagation();
      }}
    />
  );
}

function Words({ piece, field, label, on, first = true, line = false }: { piece: Piece; field: 'text' | 'title'; label: string; on: boolean; first?: boolean; line?: boolean }) {
  const value = field === 'title' ? ('title' in piece ? piece.title : '') : piece.text;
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
        if (b && text !== value) commit(updatePieces(b, new Set([piece.id]), (p) => ({ ...p, [field]: text.slice(0, limit), ...(p.type === 'list' && field === 'text' && { done: relist(p.text, p.done, text.slice(0, limit)) }) })), `write-${piece.id}`);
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

/** What is drawn by hand on something, over it and cut at its edges. */
export function Ink({ ink, dark, paint = (c) => c, class: cls = '' }: { ink: readonly Stroke[] | undefined; dark: boolean; paint?: (color: string) => string; class?: string }) {
  if (!ink) return null;
  const layer = (soft: boolean) => {
    const some = ink.filter((s) => !!s.soft === soft);
    return some.length > 0 && (
      <svg class={`drawn ${cls}${soft ? (dark ? ' lit' : ' soft') : ''}`} aria-hidden="true">
        <g>{some.map((s, i) => <path key={i} d={strokePath(s)} stroke={paint(s.c)} stroke-width={s.w} />)}</g>
      </svg>
    );
  };
  return <>{layer(true)}{layer(false)}</>;
}

/** What is drawn on the board itself. */
export function GroundInk() {
  const b = board.value;
  if (!b?.ink) return null;
  const slate = b.material.kind === 'slate';
  return <Ink ink={b.ink} dark={isDark(groundColor(b.material))} paint={(c) => inkOnGround(c, b.material)} class={slate ? 'dusty' : ''} />;
}

function Things({ p }: { p: List }) {
  const lines = p.text.split('\n');
  const mark = (i: number, done: boolean) => {
    const b = board.value;
    if (b) commit(updatePieces(b, new Set([p.id]), (q) => (q.type === 'list' ? { ...q, done: lines.map((_, n) => (n === i ? done : (q.done[n] ?? false))) } : q)));
  };
  return (
    <ul class="things-to-do">
      {lines.map((line, i) => (
        <li key={i} class={p.done[i] ? 'done' : ''}>
          {line.trim() !== '' && <input type="checkbox" aria-label={line} checked={p.done[i] ?? false} onChange={(e) => mark(i, e.currentTarget.checked)} />}
          <span aria-hidden={line.trim() !== ''}>{line}</span>
        </li>
      ))}
    </ul>
  );
}

function Face({ p }: { p: Person }) {
  const s = p.image && shown.value.get(p.image);
  return (
    <div class="face">
      {s ? <img src={s.thumb} alt="" draggable={false} decoding="async" /> : <svg viewBox="0 0 100 112" aria-hidden="true"><path d={NOBODY} /></svg>}
    </div>
  );
}

export const StickerView = ({ shape, color }: { shape: Shape; color: string }) => (
  <svg class="cutout" viewBox="0 0 100 100" aria-hidden="true">
    <path d={STICKERS[shape].body} fill={color} stroke="#fff" stroke-width={STICKER_EDGE * 2} stroke-linejoin="round" paint-order="stroke" />
    {STICKERS[shape].mark && <path d={STICKERS[shape].mark} fill="none" stroke={isDark(color) ? '#fff' : '#26231f'} stroke-width={STICKER_MARK} stroke-linecap="round" stroke-linejoin="round" />}
  </svg>
);

function Cassette({ p, on }: { p: Voice; on: boolean }) {
  const now = playing.value?.id === p.sound ? playing.value : null;
  return (
    <>
      <svg class={`tape-body${now ? ' turning' : ''}`} viewBox="0 0 300 192" aria-hidden="true">
        {CASSETTE_PARTS.map(([d, fill]) => <path key={d} d={d} fill={fill} />)}
        {REELS.map(([x, y]) => <g key={x} transform={`translate(${x} ${y})`}><path class="reel" d={REEL} fill="#e9e6dc" /></g>)}
      </svg>
      <div class="said"><Words piece={p} field="text" label={t('writeVoice')} on={on} line /></div>
      <span class="length">{formatLength(now ? now.at : p.seconds)}</span>
      <button type="button" class="play" aria-label={t(now ? 'stop' : 'play')} onClick={() => void play(p.sound).catch(() => say(t('cannotPlay'), { stays: true }))}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d={now ? 'M7 7h10v10H7z' : 'M8 5l12 7l-12 7z'} /></svg>
      </button>
    </>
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
    case 'sheet':
      return (
        <>
          <div class="leaf" />
          <Words piece={p} field="text" label={t('writeNote')} on={on} />
        </>
      );
    case 'list':
      return (
        <>
          <div class="heading"><Words piece={p} field="title" label={t('writeList')} on={on} line /></div>
          {on ? <div class="lines"><Words piece={p} field="text" label={t('writeThings')} on first={false} /></div> : <Things p={p} />}
        </>
      );
    case 'person':
      return (
        <>
          <Face p={p} />
          <div class="heading"><Words piece={p} field="title" label={t('writeName')} on={on} line /></div>
          <div class="lines"><Words piece={p} field="text" label={t('writeAbout')} on={on} first={false} /></div>
        </>
      );
    case 'stamp':
      return <Words piece={p} field="text" label={t('writeStamp')} on={on} line />;
    case 'sticker':
      return <StickerView shape={p.shape} color={p.color} />;
    case 'voice':
      return <Cassette p={p} on={on} />;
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
  const tied = useComputed(() => tiedIds.value.has(p.id) && !isDrawn(board.value?.line)).value;
  // On a slate or a whiteboard a zone is drawn.
  const ground = useComputed(() => (p.type === 'zone' && board.value && isWritable(board.value.material) ? board.value.material : null)).value;
  const tinted = p.type === 'note' || p.type === 'zone';
  return (
    <div
      ref={(el) => stage.current?.piece(p.id, el)}
      data-piece={p.id}
      class={`piece ${p.type}${p.type === 'photo' && p.frame ? ' framed' : ''}${p.type === 'note' && p.big ? ' big' : ''}${p.type === 'sheet' ? ` ${p.paper}` : ''}${ground ? ' chalked' : ''}${chosen ? ' chosen' : ''}${from ? ' from' : ''}${on ? ' on' : ''}`}
      tabIndex={0}
      role="group"
      aria-label={name}
      aria-description={about}
      style={{
        transform: transformOf(p), transformOrigin: originOf(p), width: `${p.w}px`, zIndex: p.z, '--at': `${p.at * 100}%`,
        ...(p.type === 'zone' && { height: `${p.h}px` }),
        ...(p.type === 'sheet' && { minHeight: `${p.h}px` }),
        ...(p.type === 'stamp' && { '--c': p.color, fontSize: `${stampSize(p)}px` }),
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
      <Ink ink={p.ink} dark={isDark(ground ? groundColor(ground) : tinted ? p.color : '#ffffff')} paint={ground ? (c) => inkOnGround(c, ground) : undefined} />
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
  const tied = isDrawn(b.line) ? new Set() : tiedIds.value;
  return (
    <>
      {b.pieces.map((p) => p.fix !== 'tape' && p.fix !== 'none' && tied.has(p.id) && (
        <div key={p.id} class="knot" ref={(el) => stage.current?.pin(p.id, el)} style={{ transform: `translate(${p.x}px,${p.y}px)` }}><Pin p={p} /></div>
      ))}
      {b.threads.map((x) => x.label && <div key={x.id} class="tag" ref={(el) => stage.current?.tag(x.id, el)}><span>{x.label}</span></div>)}
    </>
  );
}
