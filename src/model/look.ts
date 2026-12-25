// How a board looks: its theme, what it is made of, and what its threads and fixings are.
// A board without these fields was made before they existed, and looks as it did.
import * as v from 'valibot';
import { isDark, luminance, mix } from './color.ts';
import { isDrawn } from './geometry.ts';
import { BUILTIN, colorSchema, FIXES, LINES, THEMES, type Board, type Builtin, type Fix, type Line, type Material, type Theme } from './types.ts';

export interface Look { theme: Theme; material: Material; line: Line; fix: Fix }

/** What each theme starts from. Every part can be changed afterwards. */
export const THEME_LOOK: Record<Theme, Look> = {
  detective: { theme: 'detective', material: { kind: 'cork' }, line: 'wool', fix: 'pin' },
  chalk: { theme: 'chalk', material: { kind: 'slate' }, line: 'chalk', fix: 'magnet' },
  night: { theme: 'night', material: { kind: 'cork' }, line: 'wool', fix: 'pin' },
  white: { theme: 'white', material: { kind: 'white' }, line: 'marker', fix: 'magnet' },
  studio: { theme: 'studio', material: { kind: 'wall', color: '#e4e1d8' }, line: 'fine', fix: 'tape' },
  travel: { theme: 'travel', material: { kind: 'map' }, line: 'twine', fix: 'peg' },
};

/** Colours ready to pick for each material. The first is the one it comes in. */
export const GROUND_COLORS: Record<Builtin, readonly [string, ...string[]]> = {
  cork: ['#b98a58', '#d8b98c', '#8a5f3c', '#54402f', '#7d8a63'],
  slate: ['#2d473e', '#232527', '#26374d', '#4a4e52', '#4b2f35'],
  white: ['#f1f3f3', '#fbf6e6', '#dfeaf0', '#e3eee2', '#f4e3e4'],
  wood: ['#a9794c', '#d3ab78', '#6d4a30', '#8d8578', '#3d3029'],
  map: ['#dccba4', '#cfd6cb', '#e9e0cc', '#b9c7cf', '#c9a27c'],
  wall: ['#b9bdb7', '#e4e1d8', '#c08a72', '#8fa08a', '#4b5b6d'],
  paper: ['#ddd9cf', '#bd9c70', '#f4f2ec', '#b7c9cf', '#2e2d2c'],
  plain: ['#3d5650', '#232527', '#2c4666', '#7a2f36', '#cdbf9f'],
};

const lookSchema = v.object({
  theme: v.picklist(THEMES),
  material: v.object({ kind: v.picklist(BUILTIN), color: v.optional(colorSchema) }),
  line: v.picklist(LINES),
  fix: v.picklist(FIXES),
});
/** Reads a look kept as text; null if it is not one. */
export function readLook(text: string | null): Look | null {
  try {
    const found = v.safeParse(lookSchema, JSON.parse(text ?? ''));
    return found.success ? found.output : null;
  } catch {
    return null;
  }
}

export const lookOf = (b: Board): Look => ({
  theme: b.theme ?? 'detective', material: b.material, line: b.line ?? 'wool', fix: b.fix ?? 'pin',
});

/** The colour the ground of a board mostly is. Of a picture nothing is known: it counts as light. */
export const groundColor = (m: Material): string => (m.kind === 'own' ? '#b9bdb7' : (m.color ?? GROUND_COLORS[m.kind][0]));

const WHITE_CHALK = '#f1eee2';
const DARK_CHALK = '#4a2a20';
/** White chalk does not show on cork or paper: there it is dark. */
export const chalkOn = (m: Material): string => (isDark(groundColor(m)) ? WHITE_CHALK : m.kind === 'white' ? '#26231f' : DARK_CHALK);
/** Made to be written on: zones, and what is said about a line, are drawn on it instead of being papers. */
export const isWritable = (m: Material): boolean => m.kind === 'slate' || m.kind === 'white';

export function lineColor({ theme, material, line }: Look): string {
  switch (line) {
    case 'chalk': return chalkOn(material);
    case 'marker': return isDark(groundColor(material)) ? WHITE_CHALK : '#1d4f9e';
    case 'twine': return '#a87c48';
    case 'fine': return isDark(groundColor(material)) ? '#e9e6dc' : '#4a4540';
    case 'cable': return isDark(groundColor(material)) ? '#d5d8d8' : '#2a2d30';
    case 'wool': return theme === 'night' ? '#d8323a' : '#c4242c';
  }
}

const WOOLS = ['#2f6690', '#e0a526', '#3f7d4e', '#f1ede2', '#26231f'];
const LIGHT_CHALKS = ['#f2d675', '#f0a3ac', '#9cc4dd', '#a9cf95', '#e9b07a'];
const DARK_CHALKS = ['#a02026', '#24527a', '#2f6340', '#7a4a12', '#26231f'];
export function lineColors(look: Look): string[] {
  const first = lineColor(look);
  if (look.line === 'wool') return [first, ...WOOLS];
  return [first, ...(!isDrawn(look.line) ? ['#c4242c', ...WOOLS] : first === WHITE_CHALK ? LIGHT_CHALKS : DARK_CHALKS)];
}

/** On a slate a zone is not a sheet of card: it is a box of chalk with a little of its colour. On a whiteboard, one of marker. */
export const zoneChalk = (color: string, m: Material): string => mix(color, chalkOn(m), m.kind === 'white' ? 0.2 : 0.6);

/** What is drawn on a slate comes out in chalk: dark colours turn white, and the rest pale. */
export const inkOnGround = (color: string, m: Material): string =>
  m.kind !== 'slate' ? color : luminance(color) < 0.03 ? chalkOn(m) : mix(color, chalkOn(m), 0.4);

/**
 * Changes the look. What was hung or tied in the old way follows; what someone had chosen apart stays:
 * a thread of another colour, or a piece held by something else.
 */
export function dress(b: Board, change: Partial<Look>): Board {
  const old = lookOf(b);
  const next = { ...old, ...change };
  const from = lineColor(old);
  const to = lineColor(next);
  return {
    ...b, ...next,
    pieces: next.fix === old.fix ? b.pieces : b.pieces.map((p) => (p.type !== 'zone' && p.fix === old.fix ? { ...p, fix: next.fix } : p)),
    threads: from === to ? b.threads : b.threads.map((x) => (x.color === from ? { ...x, color: to } : x)),
  };
}

export interface Frame { edge: number; sides: readonly [string, string, string, string] }
const WOOD: Record<Theme, Frame> = {
  detective: { edge: 26, sides: ['#7c5534', '#694628', '#5a3b20', '#724d2e'] },
  chalk: { edge: 26, sides: ['#c99f68', '#b48a55', '#a17845', '#bd935d'] },
  night: { edge: 26, sides: ['#46342a', '#392a22', '#2d211b', '#402f26'] },
  white: { edge: 26, sides: ['#d8b98a', '#c5a472', '#b39162', '#cdae7d'] },
  studio: { edge: 26, sides: ['#e9e6df', '#d8d4cb', '#c8c3b8', '#e0dcd4'] },
  travel: { edge: 26, sides: ['#6b4a30', '#5a3d27', '#4c3320', '#63452c'] },
};
/** The frame around the board: top, right, bottom and left. */
export function frameOf({ theme, material: { kind } }: Look): Frame {
  if (kind === 'cork' || kind === 'slate' || kind === 'wood' || kind === 'map') return WOOD[theme];
  if (kind === 'wall') return { edge: 0, sides: ['#000', '#000', '#000', '#000'] };
  if (kind === 'paper') return { edge: 8, sides: ['#30302e', '#30302e', '#30302e', '#30302e'] };
  if (kind === 'plain' || kind === 'white') return { edge: 14, sides: ['#c3c8c9', '#a5abad', '#90979a', '#b3b9bb'] };
  return { edge: 14, sides: ['#3b3b39', '#30302e', '#262624', '#343432'] };
}

/** How much of a texture's grain is kept when it is dyed: on a dark colour the same grain would look like gravel. */
export const grainOn = (color: string, natural: string): number =>
  Math.min(1.2, Math.max(0.4, ((luminance(color) + 0.03) / (luminance(natural) + 0.03)) ** 0.8));
