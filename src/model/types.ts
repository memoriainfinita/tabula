// The board and everything on it. The same schemas check the files people open.
import * as v from 'valibot';

const num = (min: number, max: number) => v.pipe(v.number(), v.finite(), v.minValue(min), v.maxValue(max));
const id = v.pipe(v.string(), v.regex(/^[\w-]{1,64}$/));
export const colorSchema = v.pipe(v.string(), v.regex(/^#[0-9a-f]{6}$/i));
const color = colorSchema;
const text = v.pipe(v.string(), v.maxLength(20000));
const short = v.pipe(v.string(), v.maxLength(1000));

/** A day of the calendar, `YYYY-MM-DD`: cameras without a clock write months and days that do not exist. */
export function isDay(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(value);
}

export const MAX_SIDE = 30000;
export const MIN_BOARD = { w: 800, h: 500 };

/** Only addresses that open a page or a message: never `javascript:`. */
export function safeLink(value: string): string | null {
  const raw = value.trim();
  if (!raw) return null;
  try {
    const url = new URL(/^[a-z][a-z\d+.-]*:/i.test(raw) ? raw : `https://${raw}`);
    return ['http:', 'https:', 'mailto:'].includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}

export const THEMES = ['detective', 'chalk', 'night', 'white', 'studio', 'travel'] as const;
/** What joins the pieces: something that goes from one to another, or a line drawn on the board. */
export const LINES = ['wool', 'twine', 'fine', 'cable', 'chalk', 'marker'] as const;
export const FIXES = ['pin', 'magnet', 'tape', 'peg'] as const;
export const PAPERS = ['lines', 'grid', 'torn', 'plain', 'napkin'] as const;
export const SHAPES = ['question', 'alert', 'check', 'cross', 'star', 'heart', 'arrow', 'eye'] as const;

const stroke = v.object({
  c: color,
  /** Width. */
  w: num(0.5, 200),
  /** A highlighter: what is under it shows through. */
  soft: v.optional(v.boolean()),
  /** x, y, x, y… from the top left corner of what it is drawn on. */
  p: v.pipe(v.array(num(-100000, 100000)), v.minLength(2), v.maxLength(4000), v.check((p) => p.length % 2 === 0)),
});
const ink = v.optional(v.pipe(v.array(stroke), v.maxLength(20000)));

const base = {
  id,
  /** Where the pin goes in, in board units. The piece hangs from it and turns around it. */
  x: num(-MAX_SIDE, MAX_SIDE),
  y: num(-MAX_SIDE, MAX_SIDE),
  w: num(20, MAX_SIDE),
  /** Degrees. */
  r: num(-360, 360),
  z: num(0, Number.MAX_SAFE_INTEGER),
  /** How far along the top edge the pin is, from 0 to 1. */
  at: num(0, 1),
  fix: v.picklist([...FIXES, 'none']),
  date: v.fallback(v.optional(v.pipe(v.string(), v.check(isDay))), undefined),
  link: v.optional(v.pipe(v.string(), v.maxLength(4000), v.check((s) => safeLink(s) !== null))),
  ink,
};

const cropSchema = v.pipe(
  v.object({ x: num(0, 1), y: num(0, 1), w: num(0.01, 1), h: num(0.01, 1) }),
  v.check((c) => c.x + c.w <= 1.0001 && c.y + c.h <= 1.0001),
);

const photo = v.object({
  ...base,
  type: v.literal('photo'),
  image: id,
  /** Width over height of the whole picture. */
  ratio: num(0.00001, 100000),
  crop: v.optional(cropSchema),
  /** White border with room for a caption. */
  frame: v.boolean(),
  text: short,
  alt: short,
});
const note = v.object({
  ...base,
  type: v.literal('note'),
  text,
  color,
  /** Written in large letters. */
  big: v.optional(v.boolean()),
  /** Carries a button that hangs a new board: the example ends with it. */
  start: v.optional(v.boolean()),
});
const clip = v.object({ ...base, type: v.literal('clip'), title: short, text });
const swatch = v.object({ ...base, type: v.literal('swatch'), text: short, color });
const zone = v.object({ ...base, type: v.literal('zone'), text: short, color, h: num(20, MAX_SIDE) });
/** A larger paper, for long texts and for drawing. `h` is the least it measures: it grows with what is written. */
const sheet = v.object({ ...base, type: v.literal('sheet'), paper: v.picklist(PAPERS), text, h: num(20, MAX_SIDE) });
/** Each line of the text is something to do; `done` says which are, line by line. */
const list = v.object({ ...base, type: v.literal('list'), title: short, text, done: v.pipe(v.array(v.boolean()), v.maxLength(20001)) });
const person = v.object({ ...base, type: v.literal('person'), title: short, text, image: v.optional(id) });
const stamp = v.object({ ...base, type: v.literal('stamp'), text: short, color });
const sticker = v.object({ ...base, type: v.literal('sticker'), text: short, shape: v.picklist(SHAPES), color });
const voice = v.object({ ...base, type: v.literal('voice'), text: short, sound: id, seconds: num(0, 1e6) });

export const pieceSchema = v.variant('type', [photo, note, clip, swatch, zone, sheet, list, person, stamp, sticker, voice]);
export const threadSchema = v.object({
  id, a: id, b: id, color, label: short,
  /** Pulled straight instead of hanging. */
  tight: v.optional(v.boolean()),
  /** Broken, for what is not certain. */
  dashed: v.optional(v.boolean()),
  /** Which of the two it points to. */
  arrow: v.optional(v.picklist(['a', 'b', 'both'])),
});

export const BUILTIN = ['cork', 'slate', 'white', 'wood', 'map', 'wall', 'paper', 'plain'] as const;
const material = v.variant('kind', [
  v.object({ kind: v.picklist(BUILTIN), color: v.optional(color) }),
  v.object({ kind: v.literal('own'), image: id, fit: v.picklist(['tile', 'cover']) }),
]);

export const boardSchema = v.pipe(
  v.object({
    id,
    title: short,
    w: num(MIN_BOARD.w, MAX_SIDE),
    h: num(MIN_BOARD.h, MAX_SIDE),
    material,
    theme: v.optional(v.picklist(THEMES)),
    line: v.optional(v.picklist(LINES)),
    /** What holds the pieces hung from now on. */
    fix: v.optional(v.picklist(FIXES)),
    /** Where the lamp of the night is, from 0 to 1 across the board. */
    lamp: v.optional(num(0, 1)),
    /** Drawn on the board itself. */
    ink,
    pieces: v.pipe(v.array(pieceSchema), v.maxLength(20000)),
    threads: v.pipe(v.array(threadSchema), v.maxLength(40000)),
  }),
  v.check((b) => {
    const ids = new Set(b.pieces.map((p) => p.id));
    return ids.size === b.pieces.length && b.threads.every((t) => t.a !== t.b && ids.has(t.a) && ids.has(t.b));
  }, 'threads must join two pieces of the board'),
);

export type Piece = v.InferOutput<typeof pieceSchema>;
export type Photo = v.InferOutput<typeof photo>;
export type Zone = v.InferOutput<typeof zone>;
export type Clip = v.InferOutput<typeof clip>;
export type Sheet = v.InferOutput<typeof sheet>;
export type List = v.InferOutput<typeof list>;
export type Person = v.InferOutput<typeof person>;
export type Stamp = v.InferOutput<typeof stamp>;
export type Sticker = v.InferOutput<typeof sticker>;
export type Voice = v.InferOutput<typeof voice>;
export type Stroke = v.InferOutput<typeof stroke>;
export type Paper = (typeof PAPERS)[number];
export type Shape = (typeof SHAPES)[number];
/** Stuck on something: it goes where that goes. */
export const isStuck = (p: Piece): boolean => p.type === 'stamp' || p.type === 'sticker';
export type Thread = v.InferOutput<typeof threadSchema>;
export type Theme = (typeof THEMES)[number];
export type Line = (typeof LINES)[number];
export type Fix = (typeof FIXES)[number];
export type Builtin = (typeof BUILTIN)[number];
export type Material = v.InferOutput<typeof material>;
export type Crop = v.InferOutput<typeof cropSchema>;
export type Board = v.InferOutput<typeof boardSchema>;

export interface ImageMeta {
  id: string;
  name: string;
  type: string;
  w: number;
  h: number;
  /** When the photo was taken, `YYYY-MM-DDTHH:MM:SS`, if it says so. */
  taken?: string;
}

export interface SoundMeta { id: string; name: string; type: string; seconds: number }

export const newId = (): string => crypto.randomUUID();
