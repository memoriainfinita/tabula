// The `.tabula` file: a ZIP with the board as readable text and its pictures beside it.
import { downloadZip } from 'client-zip';
import * as v from 'valibot';
import { stripMetadata } from './metadata.ts';
import { copyBoard } from './ops.ts';
import { boardSchema, isDay, newId, type Board, type ImageMeta, type SoundMeta } from './types.ts';
import { unzip } from './unzip.ts';

/**
 * An older app would refuse a newer file as damaged; the number lets it say why. 2 added themes, slate, chalk and magnets;
 * 3, drawings, sheets, lists, people, stamps, recordings, and more kinds of thread and ground; 4, pictures and recordings
 * that were already lost when the copy was made. A file that lacks none says 3, and older apps open it.
 */
export const VERSION = 4;
const EXT = {
  'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'image/avif': 'avif', 'image/svg+xml': 'svg', 'image/bmp': 'bmp',
} as const;
type ImageType = keyof typeof EXT;
export const isImageType = (type: string): type is ImageType => type in EXT;

const SOUND_EXT = {
  'audio/webm': 'webm', 'audio/mp4': 'm4a', 'audio/ogg': 'ogg', 'audio/mpeg': 'mp3', 'audio/wav': 'wav', 'audio/flac': 'flac', 'audio/aac': 'aac',
} as const;
type SoundType = keyof typeof SOUND_EXT;
export const isSoundType = (type: string): type is SoundType => type in SOUND_EXT;

const side = v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(100000));
const fileSchema = v.object({
  format: v.literal('tabula'),
  version: v.number(),
  board: boardSchema,
  images: v.pipe(v.array(v.object({
    id: v.pipe(v.string(), v.regex(/^[\w-]{1,64}$/)),
    name: v.pipe(v.string(), v.maxLength(1000)),
    type: v.picklist(Object.keys(EXT) as ImageType[]),
    w: side,
    h: side,
    taken: v.fallback(v.optional(v.pipe(v.string(), v.regex(/T\d{2}:\d{2}:\d{2}$/), v.check((s) => isDay(s.slice(0, -9))))), undefined),
    file: v.pipe(v.string(), v.regex(/^images\/[\w-][\w.-]*$/)),
  })), v.maxLength(20000)),
  sounds: v.optional(v.pipe(v.array(v.object({
    id: v.pipe(v.string(), v.regex(/^[\w-]{1,64}$/)),
    name: v.pipe(v.string(), v.maxLength(1000)),
    type: v.picklist(Object.keys(SOUND_EXT) as SoundType[]),
    seconds: v.pipe(v.number(), v.finite(), v.minValue(0), v.maxValue(1e6)),
    file: v.pipe(v.string(), v.regex(/^sounds\/[\w-][\w.-]*$/)),
  })), v.maxLength(20000))),
  /** On the board, but not in the file. */
  missing: v.optional(v.array(v.string())),
});

export function imagesOf(b: Board): Set<string> {
  const ids = new Set(b.pieces.flatMap((p) => ('image' in p && p.image ? [p.image] : [])));
  if (b.material.kind === 'own') ids.add(b.material.image);
  return ids;
}

export const soundsOf = (b: Board): Set<string> => new Set(b.pieces.flatMap((p) => (p.type === 'voice' ? [p.sound] : [])));

export interface StoredSound { meta: SoundMeta; blob: Blob }
export interface StoredImage { meta: ImageMeta; blob: Blob }
export interface PackOptions {
  get(id: string): Promise<StoredImage | undefined>;
  getSound(id: string): Promise<StoredSound | undefined>;
  keepMetadata: boolean;
  /** Draws the picture again, for formats that cannot be cleaned in place. */
  redraw(blob: Blob): Promise<Blob>;
}

/** What goes in the file with whatever it says about itself. Recordings do too, all of them. */
export const isKeptWhole = (type: string): boolean => ['image/svg+xml', 'image/gif', 'image/bmp'].includes(type);

async function clean(image: StoredImage, redraw: PackOptions['redraw']): Promise<StoredImage | undefined> {
  const { meta, blob } = image;
  if (isKeptWhole(meta.type)) return image;
  const bytes = stripMetadata(new Uint8Array(await blob.arrayBuffer()));
  if (bytes) return { meta, blob: new Blob([bytes], { type: meta.type }) };
  const again = await redraw(blob).catch(() => null);
  // It can be neither cleaned nor seen.
  if (!again) return undefined;
  return { meta: { ...meta, type: again.type }, blob: again };
}

/** `missing`: how many pictures and recordings of the board are not in the file, because there was nothing left of them. */
export async function pack(board: Board, options: PackOptions): Promise<{ file: Blob; missing: number }> {
  const missing: string[] = [];
  // One picture at a time: a trip can weigh more than the memory of a phone.
  async function* entries() {
    const images: unknown[] = [];
    for (const id of imagesOf(board)) {
      const stored = await options.get(id);
      const found = stored && !options.keepMetadata ? await clean(stored, options.redraw) : stored;
      if (!found) { missing.push(id); continue; }
      const { meta, blob } = found;
      const file = `images/${id}.${EXT[meta.type as ImageType]}`;
      images.push({ ...meta, id, file });
      yield { name: file, input: blob, lastModified: new Date(0) };
    }
    const sounds: unknown[] = [];
    for (const id of soundsOf(board)) {
      const found = await options.getSound(id);
      if (!found) { missing.push(id); continue; }
      const file = `sounds/${id}.${SOUND_EXT[found.meta.type as SoundType]}`;
      sounds.push({ ...found.meta, id, file });
      yield { name: file, input: found.blob, lastModified: new Date(0) };
    }
    const data = { format: 'tabula', version: missing.length ? VERSION : 3, board, images, sounds, ...(missing.length && { missing }) };
    // Better no copy than one that will not open.
    v.parse(fileSchema, data);
    yield { name: 'tabula.json', input: JSON.stringify(data) };
  }
  const zip = await downloadZip(entries()).blob();
  return { file: zip.slice(0, zip.size, 'application/x-tabula'), missing: missing.length };
}

export class OpenError extends Error {
  readonly reason: 'broken' | 'newer';
  constructor(reason: 'broken' | 'newer') {
    super(reason);
    this.reason = reason;
  }
}

/** Opens a file as a new board with its own ids, so it never writes over one already here. */
export async function unpack(file: Blob): Promise<{ board: Board; images: StoredImage[]; sounds: StoredSound[]; missing: number }> {
  try {
    const entries = await unzip(file);
    const json = await entries.get('tabula.json')?.();
    if (!json || json.size > 100_000_000) throw new OpenError('broken');
    const raw: unknown = JSON.parse(await json.text());
    if (typeof raw === 'object' && raw && 'version' in raw && typeof raw.version === 'number' && raw.version > VERSION) throw new OpenError('newer');
    const data = v.parse(fileSchema, raw);
    const names = new Map<string, string>();
    const images: StoredImage[] = [];
    for (const { file: path, ...meta } of data.images) {
      const blob = await entries.get(path)?.();
      if (!blob) throw new OpenError('broken');
      const id = newId();
      names.set(meta.id, id);
      images.push({ meta: { ...meta, id }, blob: blob.slice(0, blob.size, meta.type) });
    }
    const sounds: StoredSound[] = [];
    for (const { file: path, ...meta } of data.sounds ?? []) {
      const blob = await entries.get(path)?.();
      if (!blob) throw new OpenError('broken');
      const id = newId();
      names.set(meta.id, id);
      sounds.push({ meta: { ...meta, id }, blob: blob.slice(0, blob.size, meta.type) });
    }
    for (const id of data.missing ?? []) names.set(id, newId());
    if ([...imagesOf(data.board), ...soundsOf(data.board)].some((id) => !names.has(id))) throw new OpenError('broken');
    const copy = copyBoard(data.board, data.board.title);
    const { material } = copy;
    return {
      board: {
        ...copy,
        material: material.kind === 'own' ? { ...material, image: names.get(material.image)! } : material,
        pieces: copy.pieces.map((p) => {
          if (p.type === 'voice') return { ...p, sound: names.get(p.sound)! };
          return 'image' in p && p.image ? { ...p, image: names.get(p.image)! } : p;
        }),
      },
      images,
      sounds,
      missing: data.missing?.length ?? 0,
    };
  } catch (e) {
    throw e instanceof OpenError ? e : new OpenError('broken');
  }
}
