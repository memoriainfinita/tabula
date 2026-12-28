// The state of the app: the open board, what is selected, undo, and saving.
import { computed, effect, signal } from '@preact/signals';
import { t } from '../i18n/index.ts';
import { imagesOf, soundsOf } from '../model/file.ts';
import { copyBoard, cutThread, duplicate, emptyBoard, removePieces, tie, withStuck } from '../model/ops.ts';
import { dress, lookOf, readLook, type Look } from '../model/look.ts';
import { HIGHLIGHTS, INKS, NIBS, type Nib } from '../model/ink.ts';
import type { Board, Piece } from '../model/types.ts';
import { db, isFull, type BoardRecord, type MaterialRecord } from './db.ts';
import { forgetAll, show } from './images.ts';
import { hushSound } from './sounds.ts';

// ---- Messages

interface ToastAction { label: string; run(): void }
export interface Toast { text: string; action?: ToastAction; other?: ToastAction; stays?: boolean }
export const toast = signal<Toast | null>(null);
let toastTimer: ReturnType<typeof setTimeout> | undefined;
export function say(text: string, more: Omit<Toast, 'text'> = {}) {
  clearTimeout(toastTimer);
  toast.value = { text, ...more };
  if (!more.stays) toastTimer = setTimeout(() => { toast.value = null; }, more.action ? 10000 : 5000);
}
export const hush = () => { clearTimeout(toastTimer); toast.value = null; };

// ---- The open board

export type Selection = { kind: 'pieces'; ids: ReadonlySet<string> } | { kind: 'thread'; id: string } | null;

export const board = signal<Board | null>(null);
export const selection = signal<Selection>(null);
export const editing = signal<string | null>(null);
/** Joining two pieces: `from` is the first one, once chosen. */
export const linking = signal<{ from: string | null } | null>(null);
/** Choosing several pieces: each touch adds one or takes it out. */
export const choosing = signal(false);
/** Drawing by hand: what is in it, or none. Each pencil remembers its colour. */
export type Pencil = Nib | 'rubber';
export const drawing = signal<Pencil | null>(null);
export const inks = signal<Record<Nib, string>>({ pen: INKS[1], marker: INKS[0], highlighter: HIGHLIGHTS[0] });
let lastPencil: Nib = 'marker';
export function draw(pencil: Pencil | null = lastPencil) {
  drawing.value = pencil;
  if (!pencil) return;
  if (pencil in NIBS) lastPencil = pencil as Nib;
  selection.value = editing.value = linking.value = null;
}
/** Starts joining, from one piece or from none yet. */
export function startLink(from: string | null) {
  drawing.value = null;
  linking.value = { from };
}
// Any other thing to do puts an end to choosing.
effect(() => { if (!board.value || drawing.value || linking.value || editing.value !== null || selection.value?.kind === 'thread') choosing.value = false; });
const past = signal<Board[]>([]);
const future = signal<Board[]>([]);
export const canUndo = computed(() => past.value.length > 0);
export const canRedo = computed(() => future.value.length > 0);
export const byId = computed<ReadonlyMap<string, Piece>>(() => new Map(board.value?.pieces.map((p) => [p.id, p])));
export const tiedIds = computed<ReadonlySet<string>>(() => new Set(board.value?.threads.flatMap((x) => [x.a, x.b])));
export const selectedIds = computed<ReadonlySet<string>>(() => (selection.value?.kind === 'pieces' ? selection.value.ids : new Set()));
export const selectedPiece = computed<Piece | null>(() => {
  const ids = selectedIds.value;
  return ids.size === 1 ? (byId.value.get([...ids][0]) ?? null) : null;
});
export const selectedThread = computed(() => {
  const s = selection.value;
  return s?.kind === 'thread' ? (board.value?.threads.find((x) => x.id === s.id) ?? null) : null;
});

let lastKey = '';
let lastAt = 0;

/** Every change to the board goes through here. Changes with the same key undo together: in quick succession, or while the same piece is being written. */
export function commit(next: Board, key = '') {
  const now = board.value;
  if (!now || next === now) return;
  const together = key !== '' && key === lastKey && (editing.value !== null || Date.now() - lastAt < 1200);
  if (!together) past.value = [...past.value.slice(-199), now];
  lastKey = key;
  lastAt = Date.now();
  future.value = [];
  board.value = next;
}

// Writing again on the same piece is a step of its own.
effect(() => { if (editing.value !== null) lastKey = ''; });

function step(from: typeof past, to: typeof future, message: string) {
  const now = board.value;
  const next = from.value.at(-1);
  if (!now || !next) return;
  editing.value = null;
  from.value = from.value.slice(0, -1);
  to.value = [...to.value, now];
  lastKey = '';
  board.value = next;
  const s = selection.value;
  if (s?.kind === 'pieces') {
    const kept = new Set([...s.ids].filter((id) => byId.value.has(id)));
    selection.value = kept.size ? { kind: 'pieces', ids: kept } : null;
  } else if (s && !selectedThread.value) selection.value = null;
  announce(message);
}
export const undo = () => step(past, future, t('undone'));
export const redo = () => step(future, past, t('redone'));

/** For screen readers only: what just happened on the board. */
export const announcement = signal('');
export const announce = (text: string) => { announcement.value = text; };

// ---- Actions used from more than one place

export const select = (ids: Iterable<string>) => {
  const set = new Set(ids);
  selection.value = set.size ? { kind: 'pieces', ids: set } : null;
};
/** Adds a piece to those chosen, or takes it out. */
export function toggle(id: string) {
  const ids = new Set(selectedIds.value);
  if (!ids.delete(id)) ids.add(id);
  select(ids);
}
export const selectThread = (id: string) => { selection.value = { kind: 'thread', id }; };

export function removeSelected() {
  const b = board.value;
  const s = selection.value;
  if (!b || !s) return;
  editing.value = null;
  if (s.kind === 'thread') commit(cutThread(b, s.id));
  else commit(removePieces(b, withStuck(b, s.ids)));
  choosing.value = false;
  announce(s.kind === 'thread' ? t('threadCut') : t('removed', { n: s.ids.size }));
  selection.value = null;
}

export function duplicateSelected() {
  const b = board.value;
  if (!b || !selectedIds.value.size) return;
  const d = duplicate(b, withStuck(b, selectedIds.value));
  commit(d.board);
  select(d.ids);
}

/** Chooses a piece while joining: the first, or the second, which ties the thread. */
export function pickForThread(id: string) {
  const b = board.value;
  const l = linking.value;
  if (!b || !l) return;
  if (!l.from) {
    linking.value = { from: id };
    selection.value = null;
    return;
  }
  linking.value = null;
  const tied = tie(b, l.from, id);
  if (!tied) return;
  commit(tied.board);
  selectThread(tied.id);
  announce(t('tied'));
}

// ---- Saving

/** Changes not yet on disk. */
export const unsaved = signal(false);
let record: BoardRecord | null = null;
let saveTimer: ReturnType<typeof setTimeout> | undefined;
let saving: Promise<boolean> = Promise.resolve(true);
let failed = false;
/** The last changes were refused by the disk, and are only here. */
export const onlyHere = () => failed && unsaved.value;
type News = { saved: string } | { trashed: string };
const others = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('tabula');
const tell = (news: News) => others?.postMessage(news);

let line: Promise<unknown> = Promise.resolve();
/** One at a time: opening, closing and changing a board that is not open would step on each other. */
export function inLine<T>(job: () => Promise<T>): Promise<T> {
  const mine = line.then(job);
  line = mine.catch(() => {});
  return mine;
}

/** Saves the open board. Says whether all of it is on disk. */
export function flush(): Promise<boolean> {
  clearTimeout(saveTimer);
  const now = board.value;
  if (!record || !now || record.board === now) return saving;
  const next: BoardRecord = { ...record, board: now, modified: Date.now() };
  record = next;
  saving = saving.then(async () => {
    try {
      const d = await db();
      const tx = d.transaction('boards', 'readwrite');
      // The thumbnail and the date of the last copy may have been written meanwhile.
      const old = await tx.store.get(next.id);
      const fresh = { ...old, ...next };
      if (old?.exported) fresh.exported = old.exported;
      // Deleted in another tab, and worked on here since: it is wanted.
      delete fresh.trashed;
      await tx.store.put(fresh);
      await tx.done;
      failed = false;
      if (board.value === now) unsaved.value = false;
      tell({ saved: next.id });
      return true;
    } catch (e) {
      failed = true;
      if (record === next) record = { ...next, board: { ...now } };
      say(isFull(e) ? t('fullBoard') : t('saveFailed'), { stays: true, action: { label: t('retry'), run: () => void flush() } });
      return false;
    }
  });
  return saving;
}

effect(() => {
  const now = board.value;
  if (!now || !record || record.board === now) return;
  unsaved.value = true;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => void flush(), 400);
});

function put(found: BoardRecord) {
  record = found;
  past.value = [];
  future.value = [];
  lastKey = '';
  selection.value = editing.value = linking.value = drawing.value = null;
  unsaved.value = failed = false;
  board.value = found.board;
}

/** Opens a board, with none open. `wanted`: whether it still is, once its pictures are ready. */
export async function openBoard(id: string, wanted: () => boolean): Promise<boolean> {
  const found = await (await db()).get('boards', id);
  if (!found || found.trashed) return false;
  await show(imagesOf(found.board));
  if (!wanted()) {
    forgetAll();
    return false;
  }
  put(found);
  return true;
}

/** Saves and closes. If it cannot be saved it stays open, unless told to let the changes go. */
export async function closeBoard(letGo = false): Promise<boolean> {
  if (!board.value) return true;
  let kept: boolean;
  // Again if something changed while it was being saved.
  do {
    kept = await flush();
    if (!kept && !letGo) return false;
  } while (kept && record?.board !== board.value);
  // What it says about trying again is no longer true.
  if (!kept) hush();
  board.value = record = null;
  unsaved.value = failed = false;
  selection.value = editing.value = linking.value = drawing.value = null;
  past.value = [];
  future.value = [];
  forgetAll();
  hushSound();
  return true;
}

/** Another tab saved the board that is open here: show its version, unless there are changes here too. */
async function catchUp(id: string) {
  const busy = () => unsaved.value || editing.value !== null;
  const found = busy() ? undefined : await (await db()).get('boards', id);
  if (found) await show(imagesOf(found.board));
  if (board.value?.id !== id) return;
  if (busy()) say(t('otherTab'), { stays: true });
  else if (found && !found.trashed) put(found);
}

let gone: Toast | null = null;
let stale = false;
/** The wall is drawn again when another tab changes a board, but not while nobody sees it. */
function catchUpWall() {
  stale = document.hidden;
  if (!stale && !board.value && boards.value) void loadBoards();
}
others?.addEventListener('message', ({ data }: MessageEvent<News>) => {
  const id = board.value?.id;
  if ('trashed' in data) {
    if (data.trashed === id) {
      say(t('goneElsewhere'), { stays: true });
      gone = toast.value;
    }
  } else if (data.saved === id) {
    if (gone && toast.value === gone) hush();
    void catchUp(id);
  }
  catchUpWall();
});
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (stale) catchUpWall(); });

// ---- All boards

export const boards = signal<BoardRecord[] | null>(null);
export const materials = signal<MaterialRecord[]>([]);

export async function loadBoards() {
  const all = await (await db()).getAll('boards');
  boards.value = all.filter((r) => !r.trashed).sort((p, q) => q.modified - p.modified);
}
export async function loadMaterials() {
  materials.value = (await (await db()).getAll('materials')).sort((p, q) => p.added - q.added);
}

async function add(b: Board): Promise<string> {
  const now = Date.now();
  await (await db()).put('boards', { id: b.id, board: b, created: now, modified: now });
  tell({ saved: b.id });
  await loadBoards();
  return b.id;
}

const LOOK = 'tabula-look';
/** The look someone chose last: the next board starts with it. */
export function lastLook(): Look | undefined {
  try {
    return readLook(localStorage.getItem(LOOK)) ?? undefined;
  } catch {
    return undefined;
  }
}
/** Changes how the open board looks. */
export function dressBoard(change: Partial<Look>, key = '') {
  const b = board.value;
  if (!b) return;
  const next = dress(b, change);
  commit(next, key);
  try {
    // A picture of one's own belongs to that board.
    if (next.material.kind !== 'own') localStorage.setItem(LOOK, JSON.stringify(lookOf(next)));
  } catch {
    // Without it a new board starts as the first one did.
  }
}

export const createBoard = () => add(emptyBoard('', lastLook()));
export const importBoard = (b: Board) => add(b);

export const titleOf = (b: Board): string => b.title.trim() || t('untitled');

const noNew = (e: unknown) => say(t(isFull(e) ? 'fullNew' : 'newFailed'), { stays: true });
/** Makes a board and goes to it, or says why not. */
export async function hangNew(make: () => Promise<string>) {
  try {
    location.hash = `#/${await make()}`;
  } catch (e) {
    noNew(e);
  }
}

export async function duplicateBoard(id: string) {
  try {
    // As it is now: another tab may have changed it since the wall was drawn.
    const r = await (await db()).get('boards', id);
    if (r) await add(copyBoard(r.board, t('copyOf', { name: titleOf(r.board) })));
  } catch (e) {
    noNew(e);
  }
}

type Change = Partial<BoardRecord> | ((now: BoardRecord) => Partial<BoardRecord>);
/** Changes what is on disk, from what is there now. Gives it back as it is left, or nothing if there is no such board. */
async function patch(id: string, change: Change): Promise<BoardRecord | undefined> {
  const d = await db();
  const tx = d.transaction('boards', 'readwrite');
  const r = await tx.store.get(id);
  const next = r && { ...r, ...(typeof change === 'function' ? change(r) : change) };
  if (next) await tx.store.put(next);
  await tx.done;
  return next;
}

/** Changes a board from the wall. */
async function patchFromWall(id: string, change: Change, news: News = { saved: id }): Promise<boolean> {
  try {
    await patch(id, change);
  } catch (e) {
    say(t(isFull(e) ? 'fullBoard' : 'saveFailed'), { stays: true });
    return false;
  }
  tell(news);
  await loadBoards();
  return true;
}

export const renameBoard = (id: string, title: string) => patchFromWall(id, (r) => ({ board: { ...r.board, title }, modified: Date.now() }));

/** Those that the message on screen can bring back. */
let bin: { ids: string[]; toast: Toast | null } = { ids: [], toast: null };
export async function trashBoard(r: BoardRecord) {
  if (!(await patchFromWall(r.id, { trashed: Date.now() }, { trashed: r.id }))) return;
  const ids = [...(toast.value && toast.value === bin.toast ? bin.ids : []), r.id];
  say(ids.length > 1 ? t('boardsDeleted', { n: ids.length }) : t('boardDeleted', { name: titleOf(r.board) }), {
    action: { label: t('undo'), run: () => void Promise.all(ids.map((id) => patchFromWall(id, { trashed: undefined }))) },
  });
  bin = { ids, toast: toast.value };
}

/** Changes a board that may have been closed meanwhile. Gives it back as it is left, or nothing if it is no longer there. */
export async function changeBoard(id: string, change: (b: Board) => Board): Promise<Board | null> {
  const here = () => {
    if (board.value?.id !== id) return null;
    commit(change(board.value));
    return board.value;
  };
  return here() ?? inLine(async () => {
    const open = here();
    if (open) return open;
    let left: Board | null = null;
    await patch(id, (now) => {
      if (now.trashed) return {};
      left = change(now.board);
      return { board: left, modified: Date.now() };
    });
    if (!left) return null;
    tell({ saved: id });
    if (boards.value) await loadBoards();
    return left;
  });
}

/** Saves what is pending and tells which version of the board is on disk. */
export async function savedVersion(id: string): Promise<number> {
  await flush();
  return (await (await db()).get('boards', id))?.modified ?? 0;
}
/** `version`: the one the copy holds. A change made while the file was being written is not in it. */
export const markExported = (id: string, version: number) => patch(id, { exported: version });
export const saveThumb = (id: string, thumb: Blob, thumbOf: number) => patch(id, { thumb, thumbOf });

export async function addMaterial(id: string, name: string) {
  await (await db()).put('materials', { id, name, added: Date.now() });
  await loadMaterials();
}
export async function dropMaterial(id: string) {
  await (await db()).delete('materials', id);
  await loadMaterials();
}

/**
 * Throws away deleted boards, and the pictures and recordings no board uses. Only when this is the only tab:
 * another one may still undo, or have pictures it has not saved a board for yet.
 */
export async function tidy() {
  const clean = async () => {
    const d = await db();
    const used = new Set((await d.getAllKeys('materials')).map(String));
    for (const r of await d.getAll('boards')) {
      if (r.trashed) await d.delete('boards', r.id);
      else for (const id of [...imagesOf(r.board), ...soundsOf(r.board)]) used.add(id);
    }
    for (const store of ['images', 'sounds'] as const) for (const id of await d.getAllKeys(store)) if (!used.has(id)) await d.delete(store, id);
  };
  if (!navigator.locks) return;
  await navigator.locks.request('tabula-open', { ifAvailable: true }, async (lock) => { if (lock) await clean(); });
  void navigator.locks.request('tabula-open', { mode: 'shared' }, () => new Promise(() => {}));
}
