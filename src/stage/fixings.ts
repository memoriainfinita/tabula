import blue from '../assets/pins/blue.png';
import brick from '../assets/pins/brick.png';
import coal from '../assets/pins/coal.png';
import gold from '../assets/pins/gold.png';
import wood from '../assets/pins/peg.png';
import red from '../assets/pins/red.png';
import sea from '../assets/pins/sea.png';
import type { Piece } from '../model/types.ts';

export interface Fixing { src: string; x: number; y: number; w: number; h: number }
const pin = (src: string): Fixing => ({ src, x: -18, y: -19, w: 40, h: 44 });
const magnet = (src: string): Fixing => ({ src, x: -24, y: -23, w: 48, h: 52 });
const PEG: Fixing = { src: wood, x: -14, y: -52, w: 36, h: 84 };

const PINS: Partial<Record<Piece['type'], Fixing>> = { note: pin(blue), swatch: pin(gold), list: pin(gold), voice: pin(blue) };
const MAGNETS: Partial<Record<Piece['type'], Fixing>> = { note: magnet(brick), swatch: magnet(sea), list: magnet(sea), voice: magnet(brick) };
const PIN = pin(red);
const MAGNET = magnet(coal);

/** The picture of what holds a piece, placed from the point where it holds it. Tape is drawn, not a picture. */
export function fixingOf(p: Pick<Piece, 'type' | 'fix'>): Fixing | null {
  if (p.type === 'zone') return null;
  if (p.fix === 'pin') return PINS[p.type] ?? PIN;
  if (p.fix === 'magnet') return MAGNETS[p.type] ?? MAGNET;
  return p.fix === 'peg' ? PEG : null;
}
