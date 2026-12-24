// How a thread looks. Used on screen and in exported pictures.
import { shade } from '../model/color.ts';
import type { Point } from '../model/geometry.ts';

export interface Line { a: Point; c: Point; b: Point; color: string; chosen?: boolean }

export function drawThreads(ctx: CanvasRenderingContext2D, lines: readonly Line[], scale: number) {
  const stroke = (which: readonly Line[], dx: number, dy: number, width: number, color: string, dash: number[] = []) => {
    if (!which.length) return;
    ctx.setLineDash(dash);
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    ctx.beginPath();
    for (const { a, c, b } of which) {
      ctx.moveTo(a.x + dx, a.y + dy);
      ctx.quadraticCurveTo(c.x + dx, c.y + dy * 1.8, b.x + dx, b.y + dy);
    }
    ctx.stroke();
  };
  ctx.lineCap = 'round';
  // One path per colour: many threads cost little more than one.
  stroke(lines, 4, 9, 7, 'rgb(0 0 0 / .1)');
  stroke(lines, 4, 9, 4, 'rgb(0 0 0 / .2)');
  stroke(lines.filter((l) => l.chosen), 0, 0, 13, '#ffd34d');
  for (const color of new Set(lines.map((l) => l.color))) {
    const same = lines.filter((l) => l.color === color);
    stroke(same, 0, 0, 5, shade(color, 0.55));
    stroke(same, 0, -0.4, 3.6, color);
  }
  // The strands. From afar they are finer than a pixel, and dashing long lines is what costs most.
  if (scale >= 0.45) stroke(lines, 0, -0.8, 1.6, 'rgb(255 255 255 / .3)', [2, 6]);
  else stroke(lines, 0, -0.8, 1.6, 'rgb(255 255 255 / .1)');
  ctx.setLineDash([]);
}
