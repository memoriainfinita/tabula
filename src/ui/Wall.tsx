// The wall where the boards hang.
import { useSignal } from '@preact/signals';
import { useEffect, useMemo, useRef } from 'preact/hooks';
import { formatDate, lang, LANGS, setLang, t, type Lang } from '../i18n/index.ts';
import { THEME_LOOK } from '../model/look.ts';
import { matches, wordsOf } from '../model/ops.ts';
import { paint, toBlob } from '../stage/paint.ts';
import { boards, createBoard, duplicateBoard, hangNew, lastLook, loadBoards, renameBoard, saveThumb, titleOf, trashBoard } from '../store/app.ts';
import type { BoardRecord } from '../store/db.ts';
import { hangExample, isUntouched, translateExample } from '../store/example.ts';
import { filesIn, openFiles } from './actions.ts';
import { Dialog, Menu } from './common.tsx';
import { frameVars, useGround } from './ground.ts';
import { Pin } from './Pieces.tsx';
import { KeyList } from './Outline.tsx';

const REPO = 'https://github.com/memoriainfinita/tabula';
const go = (id: string) => { location.hash = `#/${id}`; };

/** Draws the thumbnails that are missing or show an older board, one at a time. */
async function refreshThumbs(stopped: () => boolean) {
  for (const r of boards.value ?? []) {
    if (stopped()) return;
    if (r.thumbOf === r.modified) continue;
    try {
      const c = await paint(r.board, 640 / Math.max(r.board.w, r.board.h * 1.4));
      const thumb = await toBlob(c, 'image/jpeg', 0.85);
      await saveThumb(r.id, thumb, r.modified);
      if (boards.value) boards.value = boards.value.map((x) => (x.id === r.id && x.modified === r.modified ? { ...x, thumb, thumbOf: r.modified } : x));
    } catch {
      // Without a thumbnail the board still opens.
    }
  }
}

function copyState(r: BoardRecord): string {
  if (!r.exported) return t('noCopy');
  return r.exported >= r.modified ? t('copyDone') : t('copyOld', { date: formatDate(r.exported) });
}

/** The cord it hangs from, and its nail. */
const Cord = () => (
  <svg class="cord" viewBox="0 0 100 64" preserveAspectRatio="none" aria-hidden="true">
    <path d="M14 64 L50 5 L86 64" vector-effect="non-scaling-stroke" />
  </svg>
);

function Card({ r }: { r: BoardRecord }) {
  const naming = useSignal(false);
  const field = useRef<HTMLInputElement>(null);
  const url = useMemo(() => r.thumb && URL.createObjectURL(r.thumb), [r.thumb]);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  useEffect(() => { if (naming.value) field.current?.select(); }, [naming.value]);
  const name = titleOf(r.board);
  const rename = () => {
    if (!naming.value) return;
    naming.value = false;
    const title = field.current?.value.trim() ?? '';
    if (title !== r.board.title) void renameBoard(r.id, title);
  };
  return (
    <li class="card">
      <a href={`#/${r.id}`} class="hung" aria-label={name}><span class="hanging"><Cord />{url ? <img src={url} alt="" /> : <span class="blank" style={{ aspectRatio: `${r.board.w} / ${r.board.h}` }} />}</span></a>
      <div class="plate">
        {naming.value
          ? <input ref={field} defaultValue={r.board.title} aria-label={t('boardTitle')} maxLength={1000} onBlur={rename} onKeyDown={(e) => { if (e.key === 'Enter') rename(); if (e.key === 'Escape') naming.value = false; }} />
          : <a href={`#/${r.id}`} tabIndex={-1} aria-hidden="true">{name}</a>}
        <Menu label="⋯" name={t('optionsFor', { name })}>
          {(close) => (
            <>
              <button type="button" class="row" onClick={() => { close(); naming.value = true; }}>{t('rename')}</button>
              <button type="button" class="row" onClick={() => { close(); void duplicateBoard(r.id); }}>{t('duplicate')}</button>
              <button type="button" class="row" onClick={() => { close(); void trashBoard(r); }}>{t('delete')}</button>
            </>
          )}
        </Menu>
      </div>
      <small>{t('pieces', { n: r.board.pieces.length })} · {isUntouched(r) ? t('example') : copyState(r)}</small>
    </li>
  );
}

function NewCard() {
  const look = lastLook() ?? THEME_LOOK.detective;
  return (
    <li class="card new">
      <button type="button" class="hung" onClick={() => void hangNew(createBoard)}>
        <span class="hanging">
          <Cord />
          <span class="fresh" style={{ ...useGround(look.material, 110), ...frameVars(look) }}>
            <span class="call" aria-hidden="true">{t('hangYours')}<span class="fix"><Pin p={{ type: 'photo', fix: 'pin' }} /></span></span>
          </span>
        </span>
        <span class="plate">{t('newBoard')}</span>
      </button>
    </li>
  );
}

/** Safari on a phone or tablet, not opened from the home screen. */
const inMobileSafari = () => (/iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) && !matchMedia('(display-mode: standalone)').matches;

function About({ onClose }: { onClose: () => void }) {
  return (
    <Dialog label={t('about')} class="about" onClose={onClose}>
      <h2>Tabula</h2>
      <p>{t('aboutText')}</p>
      <h3>{t('whereKept')}</h3>
      <p>{t('whereKeptText', { site: location.host })}</p>
      {inMobileSafari() && <p>{t('iosNote')}</p>}
      <h3>{t('keyboard')}</h3>
      <KeyList />
      <p><a href={REPO} target="_blank" rel="noopener noreferrer">{t('sourceCode')}</a> · {t('version', { v: __APP_VERSION__ })}</p>
      <div class="ends">
        <button type="button" class="main" onClick={onClose}>{t('close')}</button>
        <button type="button" onClick={() => void hangNew(hangExample)}>{t('openExample')}</button>
      </div>
    </Dialog>
  );
}

const NOTICE = 'tabula-notice';
const noticeSeen = () => {
  try {
    return localStorage.getItem(NOTICE) !== null;
  } catch {
    return false;
  }
};

export function Wall() {
  const query = useSignal('');
  const about = useSignal(false);
  const notice = useSignal(!noticeSeen());
  const input = useRef<HTMLInputElement>(null);
  const list = boards.value;
  useEffect(() => {
    void translateExample().catch(() => {}).then(loadBoards);
  }, [lang.value]);
  useEffect(() => {
    let stopped = false;
    void refreshThumbs(() => stopped);
    return () => { stopped = true; };
  }, [list?.map((r) => `${r.id}${r.modified}${r.example ?? ''}`).join()]);

  const open = async (files: File[]) => {
    const id = await openFiles(files);
    if (id) go(id);
  };
  const found = list?.filter((r) => !query.value.trim() || matches([r.board.title, ...r.board.pieces.map(wordsOf), ...r.board.threads.map((x) => x.label)].join(' '), query.value));
  return (
    <div
      class="wall"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        if (e.dataTransfer) void filesIn(e.dataTransfer).then(({ files }) => open(files));
      }}
    >
      <header>
        <h1>Tabula</h1>
        {(list?.length ?? 0) > 1 && <input type="search" value={query.value} placeholder={t('find')} aria-label={t('searchBoards')} onInput={(e) => { query.value = e.currentTarget.value; }} />}
        <span class="space" />
        <button type="button" onClick={() => input.current?.click()}>{t('openFile')}</button>
        <input ref={input} class="hidden-file" type="file" accept=".tabula" tabIndex={-1} aria-hidden="true" data-pick="board" onChange={(e) => { const files = [...(e.currentTarget.files ?? [])]; e.currentTarget.value = ''; void open(files); }} />
        <select aria-label={t('language')} value={lang.value} onChange={(e) => setLang(e.currentTarget.value as Lang)}>
          {LANGS.map((l) => <option key={l.id} value={l.id} lang={l.id}>{l.name}</option>)}
        </select>
        <button type="button" onClick={() => { about.value = true; }}>{t('about')}</button>
      </header>
      <main>
        {notice.value && list?.some((r) => !isUntouched(r)) && (
          <div class="notice">
            <p>{t('whereKeptText', { site: location.host })}{inMobileSafari() && ` ${t('iosNote')}`}</p>
            <button
              type="button"
              onClick={() => {
                notice.value = false;
                try {
                  localStorage.setItem(NOTICE, '1');
                } catch {
                  // It will show again next time.
                }
              }}
            >{t('gotIt')}</button>
          </div>
        )}
        <ul class={`cards${(list?.length ?? 0) < 2 ? ' few' : ''}`}>
          {/* With one board it comes first; with many, a new one must not be at the end of them all. */}
          {(list?.length ?? 0) > 1 && <NewCard />}
          {found?.map((r) => <Card key={r.id} r={r} />)}
          {(list?.length ?? 0) < 2 && <NewCard />}
        </ul>
        {list && list.length > 0 && !found?.length && <p role="status">{t('noMatch')}</p>}
      </main>
      {about.value && <About onClose={() => { about.value = false; }} />}
    </div>
  );
}
