// Pictures: taking them in, and handing out addresses the page can show.
import { signal } from '@preact/signals';
import { isImageType } from '../model/file.ts';
import { readExif } from '../model/metadata.ts';
import { newId, type ImageMeta } from '../model/types.ts';
import { db, isFull, type ImageRecord } from './db.ts';

export interface Shown { meta: ImageMeta; thumb: string; full?: string }

/** Pictures of the open board, ready to show. */
export const shown = signal<ReadonlyMap<string, Shown>>(new Map());
/** Pictures seen so large that the thumbnail would look soft. */
export const sharp = signal<ReadonlySet<string>>(new Set());

const THUMB = 800;

function put(id: string, value: Shown) {
  const next = new Map(shown.value);
  next.set(id, value);
  shown.value = next;
}

const toShown = (r: ImageRecord): Shown => ({ meta: r.meta, thumb: URL.createObjectURL(r.thumb ?? r.blob) });

/** Loads the pictures a board needs that are not there yet. */
export async function show(ids: Iterable<string>): Promise<void> {
  const d = await db();
  const missing = [...ids].filter((id) => !shown.value.has(id));
  const found = await Promise.all(missing.map((id) => d.get('images', id)));
  const next = new Map(shown.value);
  for (const r of found) if (r && !next.has(r.id)) next.set(r.id, toShown(r));
  shown.value = next;
}

export function forgetAll() {
  for (const s of shown.value.values()) {
    URL.revokeObjectURL(s.thumb);
    if (s.full) URL.revokeObjectURL(s.full);
  }
  shown.value = new Map();
  sharp.value = new Set();
}

export async function fullUrl(id: string): Promise<string | undefined> {
  const now = shown.value.get(id);
  if (now?.full) return now.full;
  const r = await (await db()).get('images', id);
  if (!r) return undefined;
  const again = shown.value.get(id);
  if (again?.full) return again.full;
  const full = URL.createObjectURL(r.blob);
  put(id, { ...(again ?? toShown(r)), full });
  return full;
}

/** Decodes a picture; the address stays valid until `done`. */
export async function decode(blob: Blob): Promise<{ img: HTMLImageElement; done(): void }> {
  const url = URL.createObjectURL(blob);
  const img = new Image();
  img.src = url;
  try {
    await img.decode();
    if (!img.naturalWidth || !img.naturalHeight) throw new Error('no size');
  } catch (e) {
    URL.revokeObjectURL(url);
    throw e;
  }
  return { img, done: () => URL.revokeObjectURL(url) };
}

function draw(img: HTMLImageElement, k: number, type: string, quality: number): Promise<Blob> {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(img.naturalWidth * k));
  c.height = Math.max(1, Math.round(img.naturalHeight * k));
  const x = c.getContext('2d')!;
  x.imageSmoothingQuality = 'high';
  x.drawImage(img, 0, 0, c.width, c.height);
  return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('could not draw'))), type, quality));
}

/** The same picture drawn again, which leaves behind everything the file said about it. */
export async function redraw(blob: Blob): Promise<Blob> {
  const { img, done } = await decode(blob);
  try {
    return await draw(img, 1, 'image/png', 1);
  } finally {
    done();
  }
}

function sniff(d: Uint8Array): string | undefined {
  const s = String.fromCharCode(...d.subarray(0, 12));
  if (s.startsWith('\xff\xd8')) return 'image/jpeg';
  if (s.startsWith('\x89PNG')) return 'image/png';
  if (s.startsWith('GIF8')) return 'image/gif';
  if (s.startsWith('RIFF') && s.endsWith('WEBP')) return 'image/webp';
  return undefined;
}

/** A smaller copy to show; none when the picture is already small or moves. */
async function thumbOf(img: HTMLImageElement, type: string): Promise<Blob | undefined> {
  const side = Math.max(img.naturalWidth, img.naturalHeight);
  // An animation keeps moving only if it is shown as it came.
  if (type === 'image/gif' || side <= THUMB) return undefined;
  return draw(img, THUMB / side, type === 'image/jpeg' ? 'image/jpeg' : 'image/png', 0.85);
}

/** What a file holds: no side is written longer than this. */
const LONGEST = 100000;
function sizeOf(img: HTMLImageElement): { w: number; h: number } {
  const k = Math.min(1, LONGEST / Math.max(img.naturalWidth, img.naturalHeight));
  return { w: Math.max(1, Math.round(img.naturalWidth * k)), h: Math.max(1, Math.round(img.naturalHeight * k)) };
}

/** The size of a picture and its thumbnail. Throws if the browser cannot read it. */
export async function measured(blob: Blob, type: string): Promise<{ size: { w: number; h: number }; thumb?: Blob }> {
  const { img, done } = await decode(blob);
  try {
    return { size: sizeOf(img), thumb: await thumbOf(img, type) };
  } finally {
    done();
  }
}

/** Takes in one picture. Throws if the browser cannot read it or there is no room for it. */
export async function takeIn(file: File): Promise<ImageMeta> {
  // The date is near the start; reading the whole of every photo would take long.
  const head = new Uint8Array(await file.slice(0, 256 * 1024).arrayBuffer());
  const type = sniff(head) ?? file.type;
  let blob: Blob = file.slice(0, file.size, type);
  const { img, done } = await decode(blob);
  try {
    const { taken } = readExif(head);
    if (!isImageType(type)) blob = await draw(img, 1, 'image/jpeg', 0.95);
    const meta: ImageMeta = { id: newId(), name: file.name.slice(0, 1000), type: blob.type, ...sizeOf(img), ...(taken && { taken }) };
    const thumb = await thumbOf(img, blob.type);
    const record: ImageRecord = { id: meta.id, meta, blob, ...(thumb && { thumb }) };
    await (await db()).put('images', record);
    put(meta.id, toShown(record));
    return meta;
  } finally {
    done();
  }
}

export interface TakenIn { metas: ImageMeta[]; failed: string[]; full: boolean }

/** Takes in many, a few at a time. Stops if there is no room left and keeps those that fit. */
export async function takeInAll(files: File[], progress: (done: number) => void): Promise<TakenIn> {
  const out: TakenIn = { metas: [], failed: [], full: false };
  let next = 0;
  let done = 0;
  const work = async () => {
    while (next < files.length && !out.full) {
      const file = files[next++];
      try {
        out.metas.push(await takeIn(file));
      } catch (e) {
        if (isFull(e)) out.full = true;
        else out.failed.push(file.name);
      }
      progress(++done);
    }
  };
  await Promise.all([work(), work(), work()]);
  return out;
}
