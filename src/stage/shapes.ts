// Shapes drawn the same on the page and in exported pictures, as paths in a square of 100.
import type { Paper, Shape } from '../model/types.ts';

export interface StickerShape {
  /** The cut-out, in the colour of the sticker with a white edge. */
  body: string;
  /** What goes on it, in lines of white. */
  mark?: string;
}

const ROUND = 'M50 8a42 42 0 1 1 0 84a42 42 0 1 1 0-84z';

export const STICKERS: Record<Shape, StickerShape> = {
  question: { body: ROUND, mark: 'M37 38c0-20 28-19 28-2c0 13-15 12-15 24M50 73v.1' },
  alert: { body: 'M50 10L93 86H7z', mark: 'M50 38v22M50 73v.1' },
  check: { body: ROUND, mark: 'M31 52l14 14l25-31' },
  cross: { body: ROUND, mark: 'M34 34l32 32M66 34l-32 32' },
  star: { body: 'M50 7l12.9 27.3l29.8 3.9l-21.9 20.6l5.5 29.6L50 74l-26.3 14.4l5.5-29.6L7.3 38.2l29.8-3.9z' },
  heart: { body: 'M50 89C22 68 8 54 8 34C8 10 40 6 50 28C60 6 92 10 92 34C92 54 78 68 50 89z' },
  arrow: { body: 'M8 36h44V14l41 36l-41 36V64H8z' },
  eye: { body: ROUND, mark: 'M24 50c14-22 38-22 52 0c-14 22-38 22-52 0zM50 46v8' },
};
export const STICKER_EDGE = 7;
export const STICKER_MARK = 9;

/** The person of a card without a photo. */
export const NOBODY = 'M50 26a17 19 0 1 1 0 38a17 19 0 1 1 0-38zM14 108c0-40 72-40 72 0z';

/** How the paper of a sheet is printed, measured on the board. The words begin at `top`, `left` from the edge. */
export const SHEET: Record<Paper, { color: string; top: number; left: number; rule?: number; grid?: boolean; ink: string; margin?: number }> = {
  lines: { color: '#fbfaf4', top: 26, left: 64, rule: 33, ink: '#a9c3d6', margin: 52 },
  grid: { color: '#fbfaf4', top: 26, left: 28, rule: 16.5, grid: true, ink: '#bfd0db' },
  torn: { color: '#f8f3df', top: 36, left: 28, rule: 33, ink: '#b9c4c6' },
  plain: { color: '#fbfaf6', top: 26, left: 28, ink: '#fbfaf6' },
  napkin: { color: '#fbfaf7', top: 26, left: 28, ink: '#dcd8ce' },
};
/** From the top of a line of writing to the rule it stands on. */
export const RULE = 27;
/** The holes a spiral leaves along the top of a sheet torn from it. */
export const HOLES = { step: 19, rx: 4, ry: 5.5, y: 3 };

/** A cassette, in a box of 300 by 192. */
export const CASSETTE_PARTS: readonly (readonly [string, string])[] = [
  ['M12 0H288a12 12 0 0 1 12 12V180a12 12 0 0 1-12 12H12a12 12 0 0 1-12-12V12a12 12 0 0 1 12-12z', '#2f3235'],
  ['M22 14H278a6 6 0 0 1 6 6V130a6 6 0 0 1-6 6H22a6 6 0 0 1-6-6V20a6 6 0 0 1 6-6z', '#efe8d6'],
  ['M16 112H284V124H16z', '#c4562f'],
  ['M30 58H270V59.5H30z', '#b9b19c'],
  ['M96 66H204a20 20 0 0 1 0 40H96a20 20 0 0 1 0-40z', '#1a1c1e'],
  ['M128 72H172V100H128z', '#4a3a2e'],
  ['M66 146H234L244 192H56z', '#25282b'],
  ['M14 176a4 4 0 1 1 0 8a4 4 0 1 1 0-8zM286 176a4 4 0 1 1 0 8a4 4 0 1 1 0-8z', '#6b7074'],
];
export const REELS: readonly [number, number][] = [[99, 86], [201, 86]];
/** One reel, around its own middle: a ring with six teeth. */
export const REEL = 'M0-14a14 14 0 1 1 0 28a14 14 0 1 1 0-28zM0-9a9 9 0 1 0 0 18a9 9 0 1 0 0-18z' + [0, 60, 120, 180, 240, 300].map((a) => {
  const r = (a * Math.PI) / 180;
  const at = (d: number, side: number) => `${(Math.sin(r) * d + Math.cos(r) * side).toFixed(2)} ${(-Math.cos(r) * d + Math.sin(r) * side).toFixed(2)}`;
  return `M${at(10, -1.5)}L${at(10, 1.5)}L${at(5.5, 1.5)}L${at(5.5, -1.5)}z`;
}).join('');
