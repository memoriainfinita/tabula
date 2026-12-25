import type { Line, Photo, Piece, Stamp } from './types.ts';

export interface Point { x: number; y: number }
export interface Box { x: number; y: number; w: number; h: number }

/** The pin goes in this far below the top edge. */
export const PIN_Y = 14;
export const BORDER = 10;
/** Room for one line of caption under a framed photo. */
export const CAPTION = 41;

export const rotate = (p: Point, deg: number): Point => {
  const a = (deg * Math.PI) / 180;
  const c = Math.cos(a);
  const s = Math.sin(a);
  return { x: p.x * c - p.y * s, y: p.x * s + p.y * c };
};

const pinInPiece = (p: Piece): Point => (p.type === 'zone' ? { x: 0, y: 0 } : { x: p.at * p.w, y: PIN_Y });

/** A point of the piece, measured from its own top left corner, on the board. */
export function toBoard(p: Piece, local: Point): Point {
  const pin = pinInPiece(p);
  const d = rotate({ x: local.x - pin.x, y: local.y - pin.y }, p.r);
  return { x: p.x + d.x, y: p.y + d.y };
}

/** A point of the board, measured from the piece's own top left corner. */
export function toPiece(p: Piece, point: Point): Point {
  const pin = pinInPiece(p);
  const d = rotate({ x: point.x - p.x, y: point.y - p.y }, -p.r);
  return { x: d.x + pin.x, y: d.y + pin.y };
}

export const transformOf = (p: Piece): string => {
  const pin = pinInPiece(p);
  return `translate(${p.x - pin.x}px,${p.y - pin.y}px) rotate(${p.r}deg)`;
};
export const originOf = (p: Piece): string => {
  const pin = pinInPiece(p);
  return `${pin.x}px ${pin.y}px`;
};

/** Slides the pin along the top edge while the piece stays where it is. */
export function movePin<T extends Piece>(p: T, at: number): T {
  const next = Math.min(1, Math.max(0, at));
  return { ...p, ...toBoard(p, { x: next * p.w, y: PIN_Y }), at: next };
}

/** Pulls a lower corner to `point`; the opposite upper corner stays in place. */
export function resize<T extends Piece>(p: T, corner: 'left' | 'right', point: Point, min = 60): T {
  const local = toPiece(p, point);
  const limit = 20000;
  const w = Math.min(limit, Math.max(min, corner === 'right' ? local.x : p.w - local.x));
  const left = corner === 'right' ? 0 : p.w - w;
  const pin = p.type === 'zone' ? { x: left, y: 0 } : { x: left + p.at * w, y: PIN_Y };
  const next = { ...p, ...toBoard(p, pin), w };
  return 'h' in p ? { ...next, h: Math.min(limit, Math.max(min, local.y)) } : next;
}

/** Height of the picture itself inside a photo. */
export function pictureHeight(p: Photo): number {
  const inner = p.frame ? p.w - BORDER * 2 : p.w;
  const crop = p.crop ?? { w: 1, h: 1 };
  return (inner * crop.h) / (crop.w * p.ratio);
}

/** Where the picture would be inside a photo were it not cropped: what is drawn on it is measured from there. */
export function pictureAt(p: Photo): Box {
  const crop = p.crop ?? { x: 0, y: 0, w: 1, h: 1 };
  const edge = p.frame ? BORDER : 0;
  const w = (p.w - edge * 2) / crop.w;
  const h = w / p.ratio;
  return { x: edge - crop.x * w, y: edge - crop.y * h, w, h };
}

/** The letters of a stamp, all as wide, fill it from side to side. */
export const stampSize = (p: Pick<Stamp, 'w' | 'text'>): number => Math.min(p.w * 0.4, (p.w - 40) / (Math.max(3, p.text.length) * 0.66));
/** Height of a cassette for its width. */
export const CASSETTE = 0.64;

/** Height when the page has not measured the piece: right for photos, close for the rest. */
export function estimateHeight(p: Piece): number {
  if (p.type === 'zone') return p.h;
  if (p.type === 'photo') return p.frame ? pictureHeight(p) + BORDER + CAPTION : pictureHeight(p);
  if (p.type === 'swatch') return p.w * 0.95 + 58;
  if (p.type === 'stamp') return stampSize(p) * 1.2 + 24;
  if (p.type === 'sticker') return p.w;
  if (p.type === 'voice') return p.w * CASSETTE;
  const room = p.w - { person: 164, list: 70, sheet: p.type === 'sheet' && p.paper === 'lines' ? 84 : 56, note: 36, clip: 36 }[p.type];
  const chars = Math.max(8, room / (p.type === 'note' && p.big ? 17 : p.type === 'person' ? 9 : 11));
  const lines = p.text.split('\n').reduce((n, l) => n + Math.max(1, Math.ceil(l.length / chars)), 0);
  if (p.type === 'sheet') return Math.max(p.h, (p.paper === 'torn' ? 56 : 46) + lines * 33);
  if (p.type === 'list') return 54 + (p.title ? 42 : 0) + lines * 33;
  if (p.type === 'person') return Math.max(184, 88 + lines * 27);
  return p.type === 'note' ? Math.max(130, 54 + lines * (p.big ? 44 : 33) + (p.start ? 68 : 0)) : 90 + lines * 12;
}

/** The upright box that holds the piece as it hangs. */
export function boundsOf(p: Piece, h = estimateHeight(p)): Box {
  const pts = [{ x: 0, y: 0 }, { x: p.w, y: 0 }, { x: 0, y: h }, { x: p.w, y: h }].map((q) => toBoard(p, q));
  const xs = pts.map((q) => q.x);
  const ys = pts.map((q) => q.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}

/** Everything hanging inside a zone, smaller zones included: what moves with it. */
export function insideZone(zone: Piece, pieces: readonly Piece[]): Piece[] {
  if (zone.type !== 'zone') return [];
  return pieces.filter((p) => {
    if (p.id === zone.id) return false;
    // A zone is inside another only if all of it is.
    const far = p.type === 'zone' ? { x: p.x + p.w, y: p.y + p.h } : p;
    return p.x >= zone.x && p.y >= zone.y && far.x <= zone.x + zone.w && far.y <= zone.y + zone.h;
  });
}

/** Where the middle of a thread hangs when it is still. */
export function sag(a: Point, b: Point, slack = 0.1): Point {
  const d = Math.hypot(a.x - b.x, a.y - b.y);
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 + slack * (180 + d) };
}
const SLACK: Partial<Record<Line, number>> = { wool: 0.1, twine: 0.13, fine: 0.05, cable: 0.2 };
/** Drawn on the board, so it goes under the papers. */
export const isDrawn = (line: Line = 'wool'): boolean => line === 'chalk' || line === 'marker';
/** Nearer to upright than to level: what is written about it goes beside it, not over it. */
export const isUpright = (a: Point, b: Point): boolean => Math.abs(a.y - b.y) > Math.abs(a.x - b.x);
/** The bend of a line at rest: a thread hangs, and what is drawn goes almost straight, as a hand does. */
export const bend = (a: Point, b: Point, line: Line, tight = false): Point =>
  !isDrawn(line) ? sag(a, b, tight ? 0 : SLACK[line]) : { x: (a.x + b.x) / 2 + (b.y - a.y) * 0.03, y: (a.y + b.y) / 2 + (a.x - b.x) * 0.03 };

export const curveAt = (a: Point, c: Point, b: Point, t: number): Point => ({
  x: (1 - t) ** 2 * a.x + 2 * (1 - t) * t * c.x + t * t * b.x,
  y: (1 - t) ** 2 * a.y + 2 * (1 - t) * t * c.y + t * t * b.y,
});

export interface Arrow extends Point { angle: number }
/** Where the point of an arrow goes: by the edge of the piece it arrives at, which would cover it. `end` is where its pin is. */
export function arrowAt(from: Point, c: Point, end: Point, piece: Piece, h: number): Arrow {
  const gap = 8;
  let t = 1;
  for (; t > 0.5; t -= 0.01) {
    const q = toPiece(piece, curveAt(from, c, end, t));
    if (q.x < -gap || q.y < -gap || q.x > piece.w + gap || q.y > h + gap) break;
  }
  const at = curveAt(from, c, end, t);
  const before = curveAt(from, c, end, t - 0.03);
  return { ...at, angle: Math.atan2(at.y - before.y, at.x - before.x) };
}

export function distanceToSegment(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = dx * dx + dy * dy;
  const t = len ? Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len)) : 0;
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
}

export function distanceToCurve(p: Point, a: Point, c: Point, b: Point): number {
  let best = Infinity;
  let from = a;
  for (let i = 1; i <= 24; i++) {
    const to = curveAt(a, c, b, i / 24);
    best = Math.min(best, distanceToSegment(p, from, to));
    from = to;
  }
  return best;
}
