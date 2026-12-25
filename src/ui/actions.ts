// Things that take a while: bringing photos in, and taking boards in and out.
import { signal } from '@preact/signals';
import { t } from '../i18n/index.ts';
import { OpenError, pack, unpack } from '../model/file.ts';
import type { Point } from '../model/geometry.ts';
import { addPieces, layOut, makeNote, makePhoto, makeVoice, updatePieces } from '../model/ops.ts';
import { safeLink, type Board, type Piece, type SoundMeta } from '../model/types.ts';
import { bestScale, paint, toBlob } from '../stage/paint.ts';
import type { Stage } from '../stage/stage.ts';
import { board, boards, commit, hush, importBoard, loadBoards, markExported, savedVersion, say, select, titleOf } from '../store/app.ts';
import { db, isFull } from '../store/db.ts';
import { decode, redraw, takeIn, takeInAll, thumbOf } from '../store/images.ts';
import { looksLikeSound, takeSound } from '../store/sounds.ts';

/** The stage of the open board, for whoever needs to place something on it. */
export const stage: { current: Stage | null } = { current: null };
/** A piece whose window is open: its crop, or the photos seen large. */
export const cropping = signal<string | null>(null);
export const viewing = signal<string | null>(null);

const looksLikeImage = (f: File) => f.type.startsWith('image/') || /\.(jpe?g|png|webp|gif|avif|heic|heif|svg|bmp)$/i.test(f.name);
const isBoardFile = (f: File) => /\.tabula$/i.test(f.name);

/** Everything dropped, folders opened. */
export async function filesIn(data: DataTransfer): Promise<{ files: File[]; folder: boolean }> {
  // The entries must be asked for before anything is awaited: afterwards the list is empty.
  const entries = [...data.items].filter((i) => i.kind === 'file').map((i) => i.webkitGetAsEntry());
  const loose = [...data.files];
  if (!entries.some((e) => e?.isDirectory)) return { files: loose, folder: false };
  const files: File[] = [];
  const open = async (entry: FileSystemEntry): Promise<void> => {
    if (entry.isFile) {
      files.push(await new Promise<File>((ok, no) => (entry as FileSystemFileEntry).file(ok, no)));
      return;
    }
    const reader = (entry as FileSystemDirectoryEntry).createReader();
    // It hands them over in batches, and an empty one at the end.
    for (;;) {
      const batch = await new Promise<FileSystemEntry[]>((ok, no) => reader.readEntries(ok, no));
      if (!batch.length) return;
      for (const e of batch) await open(e);
    }
  };
  for (const e of entries) if (e) await open(e);
  return { files, folder: true };
}

export async function placePhotos(all: File[], at?: Point, folder = false) {
  const b = board.value;
  if (!b) return;
  const files = all.filter(looksLikeImage);
  if (!files.length) return say(t('noImages'));
  void navigator.storage?.persist?.();
  if (files.length > 3) say(t('takingIn', { i: 0, n: files.length }), { stays: true });
  const { metas, failed, full } = await takeInAll(files, (i) => {
    if (files.length > 3) say(t('takingIn', { i, n: files.length }), { stays: true });
  });
  const now = board.value;
  if (now?.id !== b.id) return hush();
  if (metas.length) {
    if (folder || metas.length > 3) {
      const { board: next, ids } = layOut(now, metas);
      commit(next);
      select(ids);
      requestAnimationFrame(() => stage.current?.fit());
    } else {
      const spot = at ?? stage.current?.spot() ?? { x: now.w / 2, y: now.h / 3 };
      const pieces: Piece[] = [];
      for (const m of metas) {
        const p = makePhoto(now, { x: spot.x + pieces.length * 60, y: spot.y + pieces.length * 40 }, m, m.w > m.h ? 320 : 240);
        pieces.push({ ...p, z: p.z + pieces.length });
      }
      commit(addPieces(now, pieces));
      select(pieces.map((p) => p.id));
    }
  }
  if (full) say(t('fullPhotos', { n: metas.length }), { stays: true });
  else if (failed.length) say(t('notRead', { n: failed.length, names: failed.slice(0, 3).join(', ') + (failed.length > 3 ? '…' : '') }), { stays: true });
  else say(t('placed', { n: metas.length }));
}

/** Hangs recordings, one beside another. */
export function hangSounds(metas: readonly SoundMeta[], at?: Point) {
  const b = board.value;
  if (!b || !metas.length) return;
  const spot = at ?? stage.current?.spot() ?? { x: b.w / 2, y: b.h / 3 };
  const pieces = metas.map((m, i) => {
    const p = makeVoice(b, { x: spot.x + i * 60, y: spot.y + i * 40 }, m, m.name.replace(/\.[^.]+$/, ''));
    return { ...p, z: p.z + i };
  });
  commit(addPieces(b, pieces));
  select(pieces.map((p) => p.id));
}

export async function placeSounds(files: File[], at?: Point) {
  const b = board.value;
  if (!b) return;
  void navigator.storage?.persist?.();
  const metas: SoundMeta[] = [];
  const failed: string[] = [];
  let full = false;
  for (const file of files) {
    try {
      metas.push(await takeSound(file));
    } catch (e) {
      if (isFull(e)) { full = true; break; }
      failed.push(file.name);
    }
  }
  if (board.value?.id !== b.id) return;
  hangSounds(metas, at);
  if (full) say(t('fullSounds'), { stays: true });
  else if (failed.length) say(t('notPlayable', { n: failed.length, names: failed.slice(0, 3).join(', ') + (failed.length > 3 ? '…' : '') }), { stays: true });
}

/** Photos and recordings that arrive together, each to its place. */
export async function placeFiles(files: File[], at?: Point, folder = false) {
  const sounds = files.filter(looksLikeSound);
  if (sounds.length) await placeSounds(sounds, at);
  const rest = files.filter((f) => !looksLikeSound(f));
  if (rest.length || !sounds.length) await placePhotos(rest, at, folder);
}

/** Puts a photo on the card of a person. */
export async function putFace(id: string, file: File) {
  try {
    const meta = await takeIn(file);
    const b = board.value;
    if (b?.pieces.some((p) => p.id === id)) commit(updatePieces(b, new Set([id]), (p) => (p.type === 'person' ? { ...p, image: meta.id } : p)));
  } catch (e) {
    say(isFull(e) ? t('fullPhotos', { n: 0 }) : t('notRead', { n: 1, names: file.name }), { stays: true });
  }
}

/** Text that arrives from elsewhere becomes a note, and an address a note with a link. */
export function placeText(text: string, at?: Point) {
  const b = board.value;
  const clean = text.trim().slice(0, 20000);
  if (!b || !clean) return;
  const link = /^(https?:\/\/|mailto:)\S+$/i.test(clean) ? safeLink(clean) : null;
  const note = makeNote(b, at ?? stage.current?.spot() ?? { x: b.w / 2, y: b.h / 3 }, link ? clean.replace(/^(https?:\/\/(www\.)?|mailto:)/, '').replace(/\/$/, '').slice(0, 80) : clean);
  commit(addPieces(b, [link && link.length <= 4000 ? { ...note, link } : note]));
  select([note.id]);
}

/** Opens Tabula files; gives back the last board opened. */
export async function openFiles(files: File[]): Promise<string | null> {
  let last: string | null = null;
  for (const file of files.filter(isBoardFile)) {
    try {
      const { board: b, images, sounds } = await unpack(file);
      void navigator.storage?.persist?.();
      const d = await db();
      for (const { meta, blob } of images) {
        const { img, done } = await decode(blob);
        const thumb = await thumbOf(img, meta.type).finally(done);
        await d.put('images', { id: meta.id, meta: { ...meta, w: img.naturalWidth, h: img.naturalHeight }, blob, ...(thumb && { thumb }) });
      }
      for (const { meta, blob } of sounds) await d.put('sounds', { id: meta.id, meta, blob });
      last = await importBoard(b);
    } catch (e) {
      say(isFull(e) ? t('fullPhotos', { n: 0 }) : t(e instanceof OpenError && e.reason === 'newer' ? 'fileNewer' : 'fileBroken'), { stays: true });
      return last;
    }
  }
  if (!last && files.length) say(t('fileBroken'));
  return last;
}

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

// Characters some systems do not allow in a name.
const fileName = (b: Board, ext: string) => `${titleOf(b).replace(/[\\/:*?"<>|\p{Cc}\s]+/gu, ' ').trim().slice(0, 100) || 'tabula'}.${ext}`;

async function out(b: Board, ext: string, make: () => Promise<Blob>) {
  say(t('working'), { stays: true });
  try {
    const name = fileName(b, ext);
    download(await make(), name);
    say(t('exported', { name }));
    return true;
  } catch {
    say(t('exportFailed'), { stays: true });
    return false;
  }
}

export async function exportFile(b: Board, keepMetadata: boolean) {
  const version = await savedVersion(b.id);
  const done = await out(b, 'tabula', () => pack(b, { keepMetadata, redraw, get: async (id) => (await db()).get('images', id), getSound: async (id) => (await db()).get('sounds', id) }));
  if (!done) return;
  await markExported(b.id, version);
  if (boards.value) await loadBoards();
}

export const exportImage = (b: Board) => out(b, 'png', async () => toBlob(await paint(b, bestScale(b)), 'image/png'));
