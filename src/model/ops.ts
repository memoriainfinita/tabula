// Changes to a board. Each returns a new board and leaves the old one as it was: undo keeps the old ones.
import { boundsOf, estimateHeight, insideZone, PIN_Y, toBoard, toPiece, type Point } from './geometry.ts';
import { follow, inkBox, shiftInk } from './ink.ts';
import { lineColor, lookOf, THEME_LOOK, type Look } from './look.ts';
import { isStuck, MAX_SIDE, MIN_BOARD, newId, type Board, type ImageMeta, type Paper, type Photo, type Piece, type Shape, type SoundMeta, type Thread } from './types.ts';

export const NOTE_COLORS = ['#f5d65b', '#f0a3ac', '#9fd0cf', '#bcd58a', '#f3efe4', '#e9b07a'] as const;
export const ZONE_COLORS = ['#6f8f8a', '#b88f6a', '#8c7f9e', '#7f9a68', '#d8d2c2', '#4a5557'] as const;

type Ids = ReadonlySet<string>;

export const emptyBoard = (title: string, look: Look = THEME_LOOK.detective): Board => ({
  id: newId(), title, w: 1800, h: 1050, ...look, pieces: [], threads: [],
});

export const topZ = (b: Board): number => b.pieces.reduce((z, p) => Math.max(z, p.z), 0) + 1;

const jitter = (n: number) => (Math.random() - 0.5) * 2 * n;
// Adding 0 turns -0 into 0: a file cannot keep the sign, and the piece would come back different.
const tilt = () => Math.round(jitter(2.5) * 10) / 10 + 0;

const hang = (b: Board, at: Point, w: number) => ({
  id: newId(), x: at.x, y: at.y, w, r: tilt(), z: topZ(b), at: 0.5, fix: lookOf(b).fix,
});

export const makeNote = (b: Board, at: Point, text = ''): Piece => ({ ...hang(b, at, 220), type: 'note', text, color: NOTE_COLORS[0] });
export const makeClip = (b: Board, at: Point): Piece => ({ ...hang(b, at, 400), type: 'clip', title: '', text: '' });
export const makeSwatch = (b: Board, at: Point): Piece => ({ ...hang(b, at, 136), type: 'swatch', text: '', color: '#b5532f' });
export const makeZone = (b: Board, at: Point): Piece => ({
  ...hang(b, { x: at.x - 260, y: at.y - 60 }, 520), r: 0, at: 0, fix: 'none', type: 'zone', text: '', color: ZONE_COLORS[0], h: 380,
});
export const makePhoto = (b: Board, at: Point, image: ImageMeta, w = 300): Piece => ({
  ...hang(b, at, w), type: 'photo', image: image.id, ratio: image.w / image.h, frame: true, text: '', alt: '',
});

const PAPER_SIZE: Record<Paper, readonly [number, number]> = { lines: [380, 500], grid: [380, 500], torn: [380, 500], plain: [480, 360], napkin: [380, 380] };
export const makeSheet = (paper: Paper) => (b: Board, at: Point): Piece => ({ ...hang(b, at, PAPER_SIZE[paper][0]), type: 'sheet', paper, text: '', h: PAPER_SIZE[paper][1] });
export const makeList = (b: Board, at: Point): Piece => ({ ...hang(b, at, 300), type: 'list', title: '', text: '', done: [] });
export const makePerson = (b: Board, at: Point): Piece => ({ ...hang(b, at, 380), type: 'person', title: '', text: '' });
export const makeVoice = (b: Board, at: Point, sound: SoundMeta, text = ''): Piece => ({ ...hang(b, at, 300), type: 'voice', text, sound: sound.id, seconds: sound.seconds });
/** Nothing holds these: one is ink, and the other sticks by itself. */
export const makeStamp = (text: string, color: string) => (b: Board, at: Point): Piece => ({ ...hang(b, at, 220), r: -8, fix: 'none', type: 'stamp', text, color });
export const makeSticker = (shape: Shape, color: string) => (b: Board, at: Point): Piece => ({ ...hang(b, at, 84), r: 4, fix: 'none', type: 'sticker', text: '', shape, color });

/**
 * Which lines of a list are done after writing in it: those before and after the change keep their mark,
 * and so do those rewritten one for one.
 */
export function relist(before: string, done: readonly boolean[], after: string): boolean[] {
  const a = before.split('\n');
  const b = after.split('\n');
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start++;
  let end = 0;
  while (end < a.length - start && end < b.length - start && a[a.length - 1 - end] === b[b.length - 1 - end]) end++;
  return b.map((_, i) => {
    if (i < start || a.length === b.length) return done[i] ?? false;
    if (i >= b.length - end) return done[i - b.length + a.length] ?? false;
    // A line cut in two: the first half is still the one it was.
    return i === start && start < a.length - end && (done[i] ?? false);
  });
}

type Tall = (p: Piece) => number;
/** Stamps and stickers on a piece: those whose middle is over it. */
function stuckOn(p: Piece, pieces: readonly Piece[], tall: Tall): Piece[] {
  if (isStuck(p) || p.type === 'zone') return [];
  const h = tall(p);
  return pieces.filter((q) => {
    if (!isStuck(q) || q.z < p.z) return false;
    const at = toPiece(p, toBoard(q, { x: q.w / 2, y: tall(q) / 2 }));
    return at.x >= 0 && at.y >= 0 && at.x <= p.w && at.y <= h;
  });
}
/** These pieces and the stamps and stickers on them: what happens to a paper happens to them. */
export function withStuck(b: Board, ids: Ids, tall: Tall = estimateHeight): Set<string> {
  const all = new Set(ids);
  if (b.pieces.some(isStuck)) for (const p of b.pieces) if (ids.has(p.id)) for (const q of stuckOn(p, b.pieces, tall)) all.add(q.id);
  return all;
}
/** What moves when these do: also what lies on the zones. */
export function together(b: Board, ids: Ids, tall: Tall = estimateHeight): Set<string> {
  const all = new Set(ids);
  for (const p of b.pieces) if (ids.has(p.id)) for (const q of insideZone(p, b.pieces)) all.add(q.id);
  return withStuck(b, all, tall);
}
/** Where something stuck ends up when the piece under it turns. */
export function goAlong<T extends Piece>(stuck: T, from: Piece, to: Piece): T {
  const r = ((((stuck.r + to.r - from.r + 180) % 360) + 360) % 360) - 180;
  return { ...stuck, ...toBoard(to, toPiece(from, stuck)), r: Math.round(r * 10) / 10 };
}

export function clampToBoard<T extends Piece>(b: Board, p: T): T {
  const low = p.type === 'zone' ? { x: 20 - p.w, y: 20 - p.h } : { x: 20, y: 20 };
  const x = Math.min(b.w - 20, Math.max(low.x, p.x));
  const y = Math.min(b.h - 20, Math.max(low.y, p.y));
  return x === p.x && y === p.y ? p : { ...p, x, y };
}

export const addPieces = (b: Board, pieces: Piece[]): Board => ({ ...b, pieces: [...b.pieces, ...pieces.map((p) => clampToBoard(b, p))] });

export const updatePieces = (b: Board, ids: Ids, change: (p: Piece) => Piece): Board => ({
  ...b, pieces: b.pieces.map((p) => (ids.has(p.id) ? clampToBoard(b, follow(p, change(p))) : p)),
});

/** Takes pieces off the board, and the threads tied to them. */
export const removePieces = (b: Board, ids: Ids): Board => ({
  ...b, pieces: b.pieces.filter((p) => !ids.has(p.id)), threads: b.threads.filter((t) => !ids.has(t.a) && !ids.has(t.b)),
});

export function raise(b: Board, ids: Ids): Board {
  let z = topZ(b);
  const next = new Map(b.pieces.filter((p) => ids.has(p.id)).sort((p, q) => p.z - q.z).map((p) => [p.id, z++]));
  return next.size ? { ...b, pieces: b.pieces.map((p) => (next.has(p.id) ? { ...p, z: next.get(p.id)! } : p)) } : b;
}

export function lower(b: Board, ids: Ids): Board {
  const sorted = [...b.pieces].sort((p, q) => p.z - q.z);
  const next = new Map([...sorted.filter((p) => ids.has(p.id)), ...sorted.filter((p) => !ids.has(p.id))].map((p, i) => [p.id, i]));
  return { ...b, pieces: b.pieces.map((p) => ({ ...p, z: next.get(p.id)! })) };
}

/** Joins two pieces. Two pieces share one thread at most. */
export function tie(b: Board, a: string, c: string, color = lineColor(lookOf(b))): { board: Board; id: string } | null {
  if (a === c) return null;
  const old = b.threads.find((t) => (t.a === a && t.b === c) || (t.a === c && t.b === a));
  if (old) return { board: b, id: old.id };
  const thread: Thread = { id: newId(), a, b: c, color, label: '' };
  return { board: { ...b, threads: [...b.threads, thread] }, id: thread.id };
}

export const updateThread = (b: Board, id: string, change: Partial<Thread>): Board => ({
  ...b, threads: b.threads.map((t) => (t.id === id ? { ...t, ...change } : t)),
});
export const cutThread = (b: Board, id: string): Board => ({ ...b, threads: b.threads.filter((t) => t.id !== id) });

/** Copies pieces a little to the side, with the threads between them. */
export function duplicate(b: Board, ids: Ids): { board: Board; ids: Set<string> } {
  const names = new Map([...ids].map((id) => [id, newId()]));
  let z = topZ(b);
  const pieces = b.pieces.filter((p) => ids.has(p.id)).map((p) => clampToBoard(b, { ...p, id: names.get(p.id)!, x: p.x + 30, y: p.y + 30, z: z++ }));
  const threads = b.threads.filter((t) => ids.has(t.a) && ids.has(t.b)).map((t) => ({ ...t, id: newId(), a: names.get(t.a)!, b: names.get(t.b)! }));
  return { board: { ...b, pieces: [...b.pieces, ...pieces], threads: [...b.threads, ...threads] }, ids: new Set(names.values()) };
}

export function copyBoard(b: Board, title: string): Board {
  const names = new Map(b.pieces.map((p) => [p.id, newId()]));
  return {
    ...b, id: newId(), title,
    pieces: b.pieces.map((p) => ({ ...p, id: names.get(p.id)! })),
    threads: b.threads.map((t) => ({ ...t, id: newId(), a: names.get(t.a)!, b: names.get(t.b)! })),
  };
}

/** The smallest board that still holds everything on it. */
export function smallestSize(b: Board): { w: number; h: number } {
  let { w, h } = MIN_BOARD;
  for (const p of b.pieces) {
    const box = boundsOf(p);
    w = Math.max(w, Math.ceil(box.x + box.w));
    h = Math.max(h, Math.ceil(box.y + box.h));
  }
  const ink = inkBox(b.ink);
  if (ink) {
    w = Math.max(w, Math.ceil(ink.right));
    h = Math.max(h, Math.ceil(ink.bottom));
  }
  return { w: Math.min(w, MAX_SIDE), h: Math.min(h, MAX_SIDE) };
}

export function setSize(b: Board, w: number, h: number): Board {
  const min = smallestSize(b);
  const fit = (n: number, low: number) => Math.min(MAX_SIDE, Math.max(low, Math.round(Number.isFinite(n) ? n : low)));
  return { ...b, w: fit(w, min.w), h: fit(h, min.h) };
}

/** How far each side of the frame has been pulled out, or pushed in when negative. */
export interface Pull { left: number; top: number; right: number; bottom: number }
export const NO_PULL: Pull = { left: 0, top: 0, right: 0, bottom: 0 };

/** As much of a pull as the board can take: it goes on holding what it holds, and has a largest and a smallest size. */
export function takePull(b: Board, pull: Pull): Pull {
  let [left, top, right, bottom] = [b.w, b.h, b.w, b.h];
  for (const p of b.pieces) {
    const box = boundsOf(p);
    left = Math.min(left, box.x);
    top = Math.min(top, box.y);
    right = Math.min(right, b.w - box.x - box.w);
    bottom = Math.min(bottom, b.h - box.y - box.h);
    if (p.type === 'zone') continue;
    // A pin keeps its distance to the edge, as in `clampToBoard`.
    left = Math.min(left, p.x - 20);
    top = Math.min(top, p.y - 20);
    right = Math.min(right, b.w - p.x - 20);
    bottom = Math.min(bottom, b.h - p.y - 20);
  }
  const ink = inkBox(b.ink);
  if (ink) {
    left = Math.min(left, ink.left);
    top = Math.min(top, ink.top);
    right = Math.min(right, b.w - ink.right);
    bottom = Math.min(bottom, b.h - ink.bottom);
  }
  // What already hangs over the edge does not push the frame out.
  const fit = (n: number, free: number, size: number, least: number) =>
    Math.round(Math.min(MAX_SIDE - size, Math.max(-Math.max(0, Math.min(Math.floor(free), size - least)), n))) + 0;
  return {
    left: fit(pull.left, left, b.w, MIN_BOARD.w), top: fit(pull.top, top, b.h, MIN_BOARD.h),
    right: fit(pull.right, right, b.w, MIN_BOARD.w), bottom: fit(pull.bottom, bottom, b.h, MIN_BOARD.h),
  };
}

/** Moves the sides of the frame. What hangs stays where it was, so from the left or the top its place is counted anew. */
export function stretch(b: Board, pull: Pull): Board {
  const { left, top, right, bottom } = takePull(b, pull);
  if (!left && !top && !right && !bottom) return b;
  return {
    ...b, w: b.w + left + right, h: b.h + top + bottom,
    pieces: left || top ? b.pieces.map((p) => ({ ...p, x: p.x + left, y: p.y + top })) : b.pieces,
    ...(b.ink && (left || top) && { ink: shiftInk(b.ink, left, top) }),
  };
}

/**
 * A folder of photos: rows by date below what is already there, each a little crooked, as if by hand.
 * The board grows to hold them.
 */
export function layOut(b: Board, images: ImageMeta[]): { board: Board; ids: Set<string> } {
  const sorted = [...images].sort((p, q) => (p.taken ?? '9999').localeCompare(q.taken ?? '9999') || p.name.localeCompare(q.name, undefined, { numeric: true }));
  const width = 260;
  const cell = width + 34;
  const margin = 50;
  const cols = Math.max(Math.floor((b.w - margin * 2) / cell), Math.min(100, Math.ceil(Math.sqrt(sorted.length * 1.5))));
  const w = Math.min(MAX_SIDE, Math.max(b.w, cols * cell + margin * 2));
  const step = (w - margin * 2) / cols;
  const low = b.pieces.map((p) => boundsOf(p)).reduce((y, box) => Math.max(y, box.y + box.h), 0);
  let y = low + 60;
  let z = topZ(b);
  const pieces: Piece[] = [];
  for (let i = 0; i < sorted.length; i += cols) {
    let tallest = 0;
    sorted.slice(i, i + cols).forEach((image, col) => {
      const p = { ...makePhoto(b, { x: margin + step * (col + 0.5) + jitter(9), y: y + PIN_Y + jitter(10) }, image, width), z: z++ };
      pieces.push(p);
      tallest = Math.max(tallest, estimateHeight(p));
    });
    y += tallest + 42;
  }
  const board = { ...b, w, h: Math.min(MAX_SIDE, Math.max(b.h, Math.ceil(y + 20))) };
  return { board: addPieces(board, pieces), ids: new Set(pieces.map((p) => p.id)) };
}

/** Photos in the order they are looked at: by date, and the rest as they hang, row by row. */
export function viewingOrder(b: Board, taken: (image: string) => string | undefined): Photo[] {
  const photos = b.pieces.filter((p) => p.type === 'photo').map((p) => ({ p, when: p.date ?? taken(p.image) }));
  const dated = photos.filter((q) => q.when).sort((q, s) => q.when!.localeCompare(s.when!));
  const rest = photos.filter((q) => !q.when).sort((q, s) => Math.floor(q.p.y / 150) - Math.floor(s.p.y / 150) || q.p.x - s.p.x);
  return [...dated, ...rest].map((q) => q.p);
}

const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

export const wordsOf = (p: Piece): string =>
  [p.text, 'title' in p ? p.title : '', p.type === 'photo' ? p.alt : '', p.type === 'swatch' ? p.color : '', p.date ?? '', p.link ?? ''].join(' ');

/** Every word of the query, in any order, ignoring accents and capitals. */
export function matches(content: string, query: string): boolean {
  const body = plain(content);
  return plain(query).split(/\s+/).every((w) => body.includes(w));
}
