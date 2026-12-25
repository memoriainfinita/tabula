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

export interface Toast { text: string; action?: { label: string; run(): void }; stays?: boolean }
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
export const selectThread = (id: string) => { selection.value = { kind: 'thread', id }; };

export function removeSelected() {
  const b = board.value;
  const s = selection.value;
  if (!b || !s) return;
  editing.value = null;
  if (s.kind === 'thread') commit(cutThread(b, s.id));
  else commit(removePieces(b, withStuck(b, s.ids)));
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
let saving: Promise<void> = Promise.resolve();
const others = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('tabula');

export function flush(): Promise<void> {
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
      await tx.store.put(fresh);
      await tx.done;
      if (board.value === now) unsaved.value = false;
      others?.postMessage({ saved: next.id });
    } catch (e) {
      if (record === next) record = { ...next, board: { ...now } };
      say(isFull(e) ? t('fullBoard') : t('saveFailed'), { stays: true, action: { label: t('retry'), run: () => void flush() } });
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

export async function openBoard(id: string): Promise<boolean> {
  await flush();
  const found = await (await db()).get('boards', id);
  if (!found || found.trashed) return false;
  record = found;
  past.value = [];
  future.value = [];
  lastKey = '';
  selection.value = editing.value = linking.value = drawing.value = null;
  unsaved.value = false;
  await show(imagesOf(found.board));
  board.value = found.board;
  return true;
}

export async function closeBoard() {
  if (!board.value) return;
  await flush();
  board.value = record = null;
  selection.value = editing.value = linking.value = drawing.value = null;
  past.value = [];
  future.value = [];
  forgetAll();
  hushSound();
}

// Another tab saved the board that is open here: show its version, unless there are changes here too.
others?.addEventListener('message', (e: MessageEvent<{ saved?: string }>) => {
  if (!board.value || e.data.saved !== board.value.id) return;
  if (unsaved.value || editing.value) say(t('otherTab'), { stays: true });
  else void openBoard(board.value.id);
});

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

export async function duplicateBoard(r: BoardRecord) {
  await add(copyBoard(r.board, t('copyOf', { name: titleOf(r.board) })));
}

async function patch(id: string, change: Partial<BoardRecord>) {
  const d = await db();
  const tx = d.transaction('boards', 'readwrite');
  const r = await tx.store.get(id);
  if (r) await tx.store.put({ ...r, ...change });
  await tx.done;
}

export async function renameBoard(r: BoardRecord, title: string) {
  await patch(r.id, { board: { ...r.board, title }, modified: Date.now() });
  await loadBoards();
}

export async function trashBoard(r: BoardRecord) {
  await patch(r.id, { trashed: Date.now() });
  await loadBoards();
  say(t('boardDeleted', { name: titleOf(r.board) }), {
    action: { label: t('undo'), run: () => void patch(r.id, { trashed: undefined }).then(loadBoards) },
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
