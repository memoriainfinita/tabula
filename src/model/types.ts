// The board and everything on it. The same schemas check the files people open.
import * as v from 'valibot';

const num = (min: number, max: number) => v.pipe(v.number(), v.finite(), v.minValue(min), v.maxValue(max));
const id = v.pipe(v.string(), v.regex(/^[\w-]{1,64}$/));
export const colorSchema = v.pipe(v.string(), v.regex(/^#[0-9a-f]{6}$/i));
const color = colorSchema;
const text = v.pipe(v.string(), v.maxLength(20000));
const short = v.pipe(v.string(), v.maxLength(1000));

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

export const THEMES = ['detective', 'chalk', 'night'] as const;
/** What joins the pieces: a thread of wool, or a line of chalk drawn on the board. */
export const LINES = ['wool', 'chalk'] as const;
export const FIXES = ['pin', 'magnet', 'tape'] as const;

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
  date: v.optional(v.pipe(v.string(), v.regex(/^\d{4}-\d{2}-\d{2}$/))),
  link: v.optional(v.pipe(v.string(), v.maxLength(4000), v.check((s) => safeLink(s) !== null))),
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
  ratio: num(0.001, 1000),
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

export const pieceSchema = v.variant('type', [photo, note, clip, swatch, zone]);
export const threadSchema = v.object({ id, a: id, b: id, color, label: short });

export const BUILTIN = ['cork', 'slate', 'wall', 'paper', 'plain'] as const;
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

export const newId = (): string => crypto.randomUUID();
