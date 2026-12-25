// How a thread looks. Used on screen and in exported pictures.
import { shade } from '../model/color.ts';
import type { Point } from '../model/geometry.ts';
import type { Line } from '../model/types.ts';

export interface Drawn { a: Point; c: Point; b: Point; color: string; chosen?: boolean }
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

export function drawThreads(ctx: Ctx, lines: readonly Drawn[], scale: number, kind: Line = 'wool') {
  const stroke = (which: readonly Drawn[], dx: number, dy: number, width: number, style: string | CanvasPattern, dash: number[] = []) => {
    if (!which.length) return;
    ctx.setLineDash(dash);
    ctx.lineWidth = width;
    ctx.strokeStyle = style;
    ctx.beginPath();
    for (const { a, c, b } of which) {
      ctx.moveTo(a.x + dx, a.y + dy);
      ctx.quadraticCurveTo(c.x + dx, c.y + dy * 1.8, b.x + dx, b.y + dy);
    }
    ctx.stroke();
  };
  ctx.lineCap = 'round';
  // One path per colour: many threads cost little more than one.
  const colors = [...new Set(lines.map((l) => l.color))];
  if (kind === 'chalk') {
    stroke(lines.filter((l) => l.chosen), 0, 0, 15, 'rgb(255 211 77 / .55)');
    for (const color of colors) {
      const same = lines.filter((l) => l.color === color);
      const paint = chalk(ctx, color);
      stroke(same, 0, 0, 9, `${color}1a`);
      stroke(same, 0, 0, 6, paint);
      stroke(same, 1, 1, 3, paint);
    }
    return;
  }
  stroke(lines, 4, 9, 7, 'rgb(0 0 0 / .1)');
  stroke(lines, 4, 9, 4, 'rgb(0 0 0 / .2)');
  stroke(lines.filter((l) => l.chosen), 0, 0, 13, '#ffd34d');
  for (const color of colors) {
    const same = lines.filter((l) => l.color === color);
    stroke(same, 0, 0, 5, shade(color, 0.55));
    stroke(same, 0, -0.4, 3.6, color);
  }
  // The strands. From afar they are finer than a pixel, and dashing long lines is what costs most.
  if (scale >= 0.45) stroke(lines, 0, -0.8, 1.6, 'rgb(255 255 255 / .3)', [2, 6]);
  else stroke(lines, 0, -0.8, 1.6, 'rgb(255 255 255 / .1)');
  ctx.setLineDash([]);
}
