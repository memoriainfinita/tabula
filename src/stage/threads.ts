// How a thread looks. Used on screen and in exported pictures.
import { shade } from '../model/color.ts';
import { isDrawn, type Arrow, type Point } from '../model/geometry.ts';
import type { Line } from '../model/types.ts';

export interface Drawn { a: Point; c: Point; b: Point; color: string; chosen?: boolean; dashed?: boolean; arrows?: Arrow[] }
type Ctx = CanvasRenderingContext2D;

const dust = new Map<string, HTMLCanvasElement>();
/** Paint for a line of chalk: specks with the board showing between them. */
export function chalk(ctx: Ctx, color: string): CanvasPattern {
  let c = dust.get(color);
  if (!c) {
    c = document.createElement('canvas');
    c.width = c.height = 160;
    const x = c.getContext('2d')!;
    x.fillStyle = color;
    // Always the same specks: the exported picture is the one on screen.
    let seed = 7;
    const rand = (from: number, to: number) => { seed = (seed * 16807) % 2147483647; return from + (seed / 2147483647) * (to - from); };
    for (let i = 0; i < 9000; i++) {
      x.globalAlpha = rand(0.25, 0.9);
      x.fillRect(rand(0, 160), rand(0, 160), rand(1, 3.4), rand(0.8, 2));
    }
    if (dust.size > 40) dust.clear();
    dust.set(color, c);
  }
  return ctx.createPattern(c, 'repeat')!;
}

/** What each thread is made of: how thick it is, how dark its edge, and the strands or the shine on top. */
const THREAD: Record<Exclude<Line, 'chalk' | 'marker'>, { w: number; edge: number; top: number; strands?: number[]; shine: string; shadow: number }> = {
  wool: { w: 5, edge: 0.55, top: 1.6, strands: [2, 6], shine: 'rgb(255 255 255 / .3)', shadow: 1 },
  twine: { w: 6.5, edge: 0.5, top: 3, strands: [3.5, 4], shine: 'rgb(255 236 196 / .42)', shadow: 1.1 },
  fine: { w: 2.4, edge: 0.7, top: 0.6, shine: 'rgb(255 255 255 / .25)', shadow: 0.5 },
  cable: { w: 7.5, edge: 0.45, top: 1.8, shine: 'rgb(255 255 255 / .5)', shadow: 1.2 },
};
const DASH = [24, 17];

/** Fills the points of the arrows, for a thread; for a line, draws them with the same hand. */
function drawArrows(ctx: Ctx, lines: readonly Drawn[], paint: (color: string) => string | CanvasPattern, open: boolean) {
  ctx.setLineDash([]);
  for (const { arrows, color } of lines) {
    for (const { x, y, angle } of arrows ?? []) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.beginPath();
      if (open) {
        ctx.moveTo(-25, -14);
        ctx.lineTo(0, 0);
        ctx.lineTo(-25, 14);
        ctx.lineWidth = 6;
        ctx.strokeStyle = paint(color);
        ctx.stroke();
      } else {
        ctx.moveTo(-28, -13);
        ctx.lineTo(0, 0);
        ctx.lineTo(-28, 13);
        ctx.lineTo(-21, 0);
        ctx.closePath();
        ctx.lineJoin = 'round';
        ctx.lineWidth = 3;
        ctx.strokeStyle = shade(color, 0.55);
        ctx.stroke();
        ctx.fillStyle = paint(color);
        ctx.fill();
      }
      ctx.restore();
    }
  }
}

export function drawThreads(ctx: Ctx, lines: readonly Drawn[], scale: number, kind: Line = 'wool') {
  const stroke = (which: readonly Drawn[], dx: number, dy: number, width: number, style: string | CanvasPattern, dash?: number[]) => {
    if (!which.length) return;
    ctx.lineWidth = width;
    ctx.strokeStyle = style;
    for (const dashed of [false, true]) {
      const same = which.filter((l) => !!l.dashed === dashed);
      if (!same.length) continue;
      ctx.setLineDash(dash ?? (dashed ? DASH : []));
      ctx.beginPath();
      for (const { a, c, b } of same) {
        ctx.moveTo(a.x + dx, a.y + dy);
        ctx.quadraticCurveTo(c.x + dx, c.y + dy * 1.8, b.x + dx, b.y + dy);
      }
      ctx.stroke();
    }
  };
  ctx.lineCap = 'round';
  // One path per colour: many threads cost little more than one.
  const colors = [...new Set(lines.map((l) => l.color))];
  const chosen = lines.filter((l) => l.chosen);
  if (isDrawn(kind)) {
    stroke(chosen, 0, 0, 15, 'rgb(255 211 77 / .55)', []);
    for (const color of colors) {
      const same = lines.filter((l) => l.color === color);
      if (kind === 'marker') stroke(same, 0, 0, 6, color);
      else {
        const paint = chalk(ctx, color);
        stroke(same, 0, 0, 9, `${color}1a`);
        stroke(same, 0, 0, 6, paint);
        stroke(same, 1, 1, 3, paint);
      }
    }
    drawArrows(ctx, lines, (color) => (kind === 'marker' ? color : chalk(ctx, color)), true);
    ctx.setLineDash([]);
    return;
  }
  const { w, edge, top, strands, shine, shadow } = THREAD[kind as keyof typeof THREAD];
  stroke(lines, 4, 9, w * 1.4, `rgb(0 0 0 / ${0.1 * shadow})`);
  stroke(lines, 4, 9, w * 0.8, `rgb(0 0 0 / ${0.2 * shadow})`);
  stroke(chosen, 0, 0, w + 8, '#ffd34d', []);
  for (const color of colors) {
    const same = lines.filter((l) => l.color === color);
    stroke(same, 0, 0, w, shade(color, edge));
    stroke(same, 0, -0.4, w * 0.72, color);
  }
  // The strands. From afar they are finer than a pixel, and dashing long lines is what costs most. A broken thread has none: it has dashes of its own.
  if (!strands) stroke(lines, 0, -w * 0.18, top, shine);
  else if (scale >= 0.45) stroke(lines.filter((l) => !l.dashed), 0, -0.8, top, shine, strands);
  else stroke(lines, 0, -0.8, top, 'rgb(255 255 255 / .1)');
  drawArrows(ctx, lines, (color) => color, false);
  ctx.setLineDash([]);
}
