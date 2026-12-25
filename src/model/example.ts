// The board that comes with the app: it shows what can be done by being it, and ends by asking for one's own.
import { THEME_LOOK } from './look.ts';
import type { Board, ImageMeta, Piece } from './types.ts';

export interface ExampleTexts {
  title: string; zone: string; move: string; photo: string; pin: string; carry: string; rust: string; deep: string;
  headline: string; clip: string; yours: string; tryIt: string; things: string; join: string; follow: string; alt: Record<Scene, string>;
}
export const SCENES = ['faro', 'mapa', 'olas'] as const;
export type Scene = (typeof SCENES)[number];

/** Around the lighthouse, as a hand would do it: it does not end quite where it began. */
const RING = Array.from({ length: 34 }, (_, i) => {
  const turn = -2.2 + i * 0.2;
  return [Math.round(248 + Math.cos(turn) * (70 + i * 0.35)), Math.round(156 + Math.sin(turn) * (108 - i * 0.4))];
}).flat();

export function exampleBoard(id: string, texts: ExampleTexts, images: Record<Scene, ImageMeta>): Board {
  let z = 0;
  const hang = (name: string, x: number, y: number, w: number, r: number, at = 0.5) => ({ id: name, x, y, w, r, at, z: ++z, fix: 'pin' as const });
  const photo = (scene: Scene) => ({ type: 'photo' as const, image: images[scene].id, ratio: images[scene].w / images[scene].h, alt: texts.alt[scene] });
  const pieces: Piece[] = [
    { ...hang('zone', 90, 575, 800, 0, 0), fix: 'none', type: 'zone', text: texts.zone, color: '#6f8f8a', h: 415 },
    { ...hang('move', 405, 84, 350, -1.8, 0.9), type: 'note', big: true, text: texts.move, color: '#f5d65b' },
    { ...hang('photo', 878, 70, 390, 1.6), ...photo('faro'), frame: true, text: texts.photo, ink: [{ c: '#c4242c', w: 8, p: RING }] },
    { ...hang('pin', 1140, 96, 270, 1.2, 0.04), type: 'note', text: texts.pin, color: '#f0a3ac' },
    { ...hang('map', 1600, 60, 310, 2.4), ...photo('mapa'), frame: false, text: '', fix: 'tape' },
    { ...hang('waves', 260, 660, 250, -1.6), ...photo('olas'), frame: false, text: '' },
    { ...hang('rust', 474, 672, 126, 2), type: 'swatch', text: texts.rust, color: '#b5532f' },
    { ...hang('deep', 618, 662, 126, -1.4), type: 'swatch', text: texts.deep, color: '#1d454c' },
    { ...hang('carry', 760, 780, 220, 1.6), type: 'note', text: texts.carry, color: '#9fd0cf' },
    { ...hang('clip', 1490, 490, 430, -1.2), type: 'clip', title: texts.headline, text: texts.clip },
    { ...hang('yours', 1085, 480, 300, 1.8), type: 'note', big: true, start: true, text: texts.yours, color: '#f5d65b' },
    { ...hang('try', 1200, 735, 300, -1.2), type: 'list', title: texts.tryIt, text: texts.things, done: [true, false, false] },
  ];
  const color = '#c4242c';
  return {
    id, title: texts.title, w: 1800, h: 1050, ...THEME_LOOK.detective, pieces,
    threads: [
      { id: 'join', a: 'move', b: 'photo', color, label: texts.join },
      { id: 'then', a: 'photo', b: 'pin', color, label: '' },
      { id: 'follow', a: 'pin', b: 'yours', color, label: texts.follow },
    ],
  };
}
