import blue from '../assets/pins/blue.png';
import brick from '../assets/pins/brick.png';
import coal from '../assets/pins/coal.png';
import gold from '../assets/pins/gold.png';
import red from '../assets/pins/red.png';
import sea from '../assets/pins/sea.png';
import type { Piece } from '../model/types.ts';

export interface Fixing { src: string; x: number; y: number; w: number; h: number }
const pin = (src: string): Fixing => ({ src, x: -18, y: -19, w: 40, h: 44 });
const magnet = (src: string): Fixing => ({ src, x: -24, y: -23, w: 48, h: 52 });
const PINS = { photo: pin(red), note: pin(blue), clip: pin(red), swatch: pin(gold), zone: pin(red) };
const MAGNETS = { photo: magnet(coal), note: magnet(brick), clip: magnet(coal), swatch: magnet(sea), zone: magnet(coal) };

/** The picture of what holds a piece, placed from the point where it holds it. */
export const fixingOf = (p: Pick<Piece, 'type' | 'fix'>): Fixing | null => (p.type === 'zone' ? null : p.fix === 'pin' ? PINS[p.type] : p.fix === 'magnet' ? MAGNETS[p.type] : null);
