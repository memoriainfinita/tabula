// The board drawn on a canvas, for exported pictures and for the thumbnails on the wall.
import { inkOn } from '../model/color.ts';
import { bend, BORDER, curveAt, isUpright, pictureHeight, PIN_Y, toBoard } from '../model/geometry.ts';
import { chalkOn, frameOf, groundColor, lookOf, zoneChalk } from '../model/look.ts';
import type { Board, Material, Photo, Piece } from '../model/types.ts';
import { formatDate, t } from '../i18n/index.ts';
import { decode } from '../store/images.ts';
import { db } from '../store/db.ts';
import { fixingOf } from './fixings.ts';
import { texture, TILE } from './materials.ts';
import { chalk, drawThreads } from './threads.ts';

type Ctx = CanvasRenderingContext2D;
const HAND = 'Kalam, cursive';
const PRESS = "Georgia, 'Times New Roman', serif";
const TYPE = "'Courier New', Courier, monospace";

function wrap(ctx: Ctx, text: string, width: number): string[] {
  const out: string[] = [];
  for (const line of text.split('\n')) {
    let now = '';
    for (const word of line.split(/(?<=\s)/)) {
      if (now && ctx.measureText((now + word).trimEnd()).width > width) {
        out.push(now.trimEnd());
        now = '';
      }
      now += word;
      // A word wider than the piece breaks where it must.
      while (ctx.measureText(now.trimEnd()).width > width && now.length > 1) {
        let n = now.length - 1;
        while (n > 1 && ctx.measureText(now.slice(0, n)).width > width) n--;
        out.push(now.slice(0, n));
        now = now.slice(n);
      }
    }
    out.push(now.trimEnd());
  }
  return out;
}

interface Text { font: string; size: number; line: number }
function write(ctx: Ctx, text: string, x: number, y: number, width: number, f: Text, align: CanvasTextAlign = 'left'): number {
  ctx.font = `${f.font.startsWith('700') ? '700 ' : ''}${f.size}px ${f.font.replace(/^700 /, '')}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  const lines = wrap(ctx, text, width);
  lines.forEach((l, i) => ctx.fillText(l, align === 'center' ? x + width / 2 : x, y + f.line * (i + 0.5)));
  return lines.length * f.line;
}

function paper(ctx: Ctx, w: number, h: number, color: string) {
  ctx.save();
  ctx.shadowColor = 'rgb(0 0 0 / .42)';
  const k = Math.abs(ctx.getTransform().a) || 1;
  ctx.shadowBlur = 14 * k;
  ctx.shadowOffsetY = 7 * k;
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

async function picture(ctx: Ctx, p: Photo, x: number, y: number, w: number, h: number) {
  const r = await (await db()).get('images', p.image);
  if (!r) return;
  // The thumbnail is enough unless the photo comes out larger than it.
  const large = (w * ctx.getTransform().a) / (p.crop?.w ?? 1) > 800;
  const { img, done } = await decode(large ? r.blob : (r.thumb ?? r.blob));
  try {
    const c = p.crop ?? { x: 0, y: 0, w: 1, h: 1 };
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, c.x * img.naturalWidth, c.y * img.naturalHeight, c.w * img.naturalWidth, c.h * img.naturalHeight, x, y, w, h);
  } finally {
    done();
  }
}

/** Draws one piece from its own top left corner and says how tall it came out. */
async function drawPiece(ctx: Ctx, p: Piece, ground: Material): Promise<number> {
  const ink = '#26231f';
  if (p.type === 'zone') {
    if (ground.kind === 'slate') {
      ctx.fillStyle = 'rgb(255 255 255 / .05)';
      ctx.fillRect(0, 0, p.w, p.h);
      ctx.strokeStyle = chalk(ctx, zoneChalk(p.color, ground));
      ctx.lineWidth = 6;
      ctx.strokeRect(3, 3, p.w - 6, p.h - 6);
      ctx.fillStyle = chalkOn(ground);
    } else {
      paper(ctx, p.w, p.h, p.color);
      ctx.fillStyle = inkOn(p.color);
    }
    write(ctx, p.text, 20, 14, p.w - 40, { font: `700 ${HAND}`, size: 28, line: 38 });
    return p.h;
  }
  if (p.type === 'photo') {
    const inner = p.frame ? p.w - BORDER * 2 : p.w;
    const tall = pictureHeight(p);
    if (!p.frame) {
      paper(ctx, p.w, tall, '#fff');
      await picture(ctx, p, 0, 0, inner, tall);
      return tall;
    }
    ctx.font = `19px ${HAND}`;
    const h = BORDER + tall + 13 + Math.max(1, wrap(ctx, p.text, inner - 4).length) * 28;
    paper(ctx, p.w, h, '#faf9f5');
    await picture(ctx, p, BORDER, BORDER, inner, tall);
    ctx.fillStyle = ink;
    write(ctx, p.text, BORDER + 2, BORDER + tall + 7, inner - 4, { font: HAND, size: 19, line: 28 }, 'center');
    return h;
  }
  if (p.type === 'note') {
    const f = p.big ? { font: HAND, size: 34, line: 44 } : { font: HAND, size: 23, line: 33 };
    ctx.font = `${f.size}px ${HAND}`;
    const words = 34 + wrap(ctx, p.text, p.w - 36).length * f.line;
    const h = Math.max(130, words + 20 + (p.start ? 68 : 0));
    paper(ctx, p.w, h, p.color);
    const g = ctx.createLinearGradient(0, 0, 0, 32);
    g.addColorStop(0, 'rgb(0 0 0 / .07)');
    g.addColorStop(1, 'transparent');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, p.w, 32);
    ctx.fillStyle = inkOn(p.color);
    write(ctx, p.text, 18, 34, p.w - 36, f);
    if (p.start) {
      ctx.fillStyle = ink;
      ctx.beginPath();
      ctx.roundRect(18, words + 16, p.w - 36, 52, 6);
      ctx.fill();
      ctx.fillStyle = '#fbeedb';
      write(ctx, t('hangBoard'), 18, words + 26, p.w - 36, { font: `700 ${HAND}`, size: 23, line: 36 }, 'center');
    }
    return h;
  }
  if (p.type === 'swatch') {
    const top = p.w * 0.95;
    paper(ctx, p.w, top + 58, '#fbfbf9');
    ctx.fillStyle = p.color;
    ctx.fillRect(0, 0, p.w, top);
    ctx.fillStyle = ink;
    write(ctx, p.text.split('\n')[0], 10, top + 8, p.w * 4, { font: '700 system-ui, sans-serif', size: 17, line: 21 });
    write(ctx, p.color, 10, top + 29, p.w * 4, { font: TYPE, size: 15, line: 20 });
    return top + 58;
  }
  const inner = p.w - 40;
  const title = { font: `700 ${PRESS}`, size: 34, line: 36 };
  const body = { font: PRESS, size: 16, line: 22 };
  const columns = inner >= 300 ? 2 : 1;
  const width = (inner - (columns - 1) * 16) / columns;
  ctx.font = `700 34px ${PRESS}`;
  const head = p.title ? wrap(ctx, p.title, inner).length * title.line + 10 : 0;
  ctx.font = `16px ${PRESS}`;
  const lines = p.text ? wrap(ctx, p.text, width) : [];
  const rows = Math.ceil(lines.length / columns);
  const h = Math.max(70, 26 + head + rows * body.line + 18);
  paper(ctx, p.w, h, '#e9e5da');
  ctx.fillStyle = ink;
  if (p.title) write(ctx, p.title, 20, 26, inner, title);
  for (let c = 0; c < columns; c++) {
    const part = lines.slice(c * rows, (c + 1) * rows);
    if (part.length) part.forEach((l, i) => write(ctx, l, 20 + c * (width + 16), 26 + head + i * body.line, width * 2, body));
  }
  return h;
}

const pictures = new Map<string, Promise<HTMLImageElement>>();
function load(src: string): Promise<HTMLImageElement> {
  let found = pictures.get(src);
  if (!found) {
    const img = new Image();
    img.src = src;
    found = img.decode().then(() => img);
    found.catch(() => pictures.delete(src));
    pictures.set(src, found);
  }
  return found;
}

async function drawFixing(ctx: Ctx, p: Piece) {
  const f = fixingOf(p);
  if (f) ctx.drawImage(await load(f.src), p.x + f.x, p.y + f.y, f.w, f.h);
}

/** `chalked`: written on the board itself, over the line or beside it, instead of on a paper tag. */
function drawTag(ctx: Ctx, text: string, x: number, y: number, chalked?: { ink: string; ground: string; beside: boolean }) {
  if (chalked) {
    ctx.fillStyle = chalked.ink;
    ctx.save();
    ctx.shadowColor = chalked.ground;
    ctx.shadowBlur = 5 * (Math.abs(ctx.getTransform().a) || 1);
    const { beside } = chalked;
    write(ctx, text, beside ? x + 14 : x - 1000, beside ? y - 15 : y - 39, 2000, { font: HAND, size: 24, line: 34 }, beside ? 'left' : 'center');
    ctx.restore();
    return;
  }
  ctx.font = `18px ${HAND}`;
  const w = Math.min(400, ctx.measureText(text).width) + 24;
  ctx.save();
  ctx.translate(x - w / 2, y + 2);
  paper(ctx, w, 31, '#f3ead2');
  ctx.fillStyle = '#26231f';
  write(ctx, text, 12, 2, 5000, { font: HAND, size: 18, line: 28 });
  ctx.restore();
}

/** What is written on a corner of the piece: its date, as a stamp. */
function drawDate(ctx: Ctx, p: Piece, h: number) {
  if (!p.date) return;
  const text = formatDate(p.date);
  ctx.font = `15px ${TYPE}`;
  const w = ctx.measureText(text).width + 12;
  ctx.fillStyle = '#fbfaf6';
  ctx.fillRect(p.w - w - 6, h - 12, w, 22);
  ctx.fillStyle = '#a02026';
  write(ctx, text, p.w - w, h - 12, 1000, { font: TYPE, size: 15, line: 22 });
}

/** The whole board, frame included, at `scale` pixels per unit. */
export async function paint(b: Board, scale: number): Promise<HTMLCanvasElement> {
  await Promise.all([document.fonts.load(`23px ${HAND}`), document.fonts.load(`700 28px ${HAND}`)]);
  const look = lookOf(b);
  const { edge, sides } = frameOf(look);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round((b.w + edge * 2) * scale);
  canvas.height = Math.round((b.h + edge * 2) * scale);
  const ctx = canvas.getContext('2d')!;
  ctx.scale(scale, scale);
  ctx.translate(edge, edge);
  if (edge) drawFrame(ctx, b, edge, sides);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, b.w, b.h);
  ctx.clip();
  await background(ctx, b);

  const byDepth = [...b.pieces].sort((p, q) => p.z - q.z);
  const zones = byDepth.filter((p) => p.type === 'zone');
  const rest = byDepth.filter((p) => p.type !== 'zone');
  const at = new Map(b.pieces.map((p) => [p.id, p]));
  const chalked = look.line === 'chalk';
  const tied = new Set(chalked ? [] : b.threads.flatMap((t) => [t.a, t.b]));
  const lines = b.threads.map((t) => ({ a: at.get(t.a)!, b: at.get(t.b)!, c: bend(at.get(t.a)!, at.get(t.b)!, look.line), color: t.color }));
  const hang = async (p: Piece) => {
    ctx.save();
    const corner = toBoard(p, { x: 0, y: 0 });
    ctx.translate(corner.x, corner.y);
    ctx.rotate((p.r * Math.PI) / 180);
    const h = await drawPiece(ctx, p, look.material);
    drawDate(ctx, p, h);
    if (p.fix === 'tape' && p.type !== 'zone') {
      ctx.translate(p.at * p.w, PIN_Y);
      ctx.rotate((-2 * Math.PI) / 180);
      ctx.fillStyle = 'rgb(238 226 184 / .78)';
      ctx.fillRect(-52, -18, 104, 32);
    }
    ctx.restore();
    if (!tied.has(p.id)) await drawFixing(ctx, p);
  };
  for (const p of zones) await hang(p);
  // Chalk is drawn on the board, so the papers lie over it; wool goes from pin to pin, over them.
  if (chalked) drawThreads(ctx, lines, scale, 'chalk');
  for (const p of rest) await hang(p);
  if (!chalked) drawThreads(ctx, lines, scale);
  for (const p of rest) if (tied.has(p.id)) await drawFixing(ctx, p);
  const written = chalked && look.material.kind === 'slate' ? { ink: chalkOn(look.material), ground: groundColor(look.material) } : undefined;
  b.threads.forEach((t, i) => {
    if (!t.label) return;
    const l = lines[i];
    const m = curveAt(l.a, l.c, l.b, 0.5);
    drawTag(ctx, t.label, m.x, m.y, written && { ...written, beside: isUpright(l.a, l.b) });
  });
  light(ctx, b);
  ctx.restore();
  return canvas;
}

function drawFrame(ctx: Ctx, b: Board, e: number, sides: readonly string[]) {
  const [w, h] = [b.w, b.h];
  const shapes = [
    [[-e, -e], [w + e, -e], [w, 0], [0, 0]], [[w + e, -e], [w + e, h + e], [w, h], [w, 0]],
    [[w + e, h + e], [-e, h + e], [0, h], [w, h]], [[-e, h + e], [-e, -e], [0, 0], [0, h]],
  ];
  ctx.fillStyle = sides[1];
  ctx.fillRect(-e, -e, w + e * 2, h + e * 2);
  shapes.forEach((points, i) => {
    ctx.fillStyle = sides[i];
    ctx.beginPath();
    for (const [x, y] of points) ctx.lineTo(x, y);
    ctx.fill();
  });
}

/** The light of each theme, as the style sheet has it. */
function light(ctx: Ctx, b: Board) {
  const { theme } = lookOf(b);
  const cover = (g: CanvasGradient, stops: [number, string][]) => {
    for (const [at, color] of stops) g.addColorStop(at, color);
    ctx.fillStyle = g;
  };
  const oval = (x: number, y: number, rx: number, ry: number, stops: [number, string][]) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(rx, ry);
    cover(ctx.createRadialGradient(0, 0, 0, 0, 0, 1), stops);
    ctx.fillRect(-x / rx, -y / ry, b.w / rx, b.h / ry);
    ctx.restore();
  };
  if (theme === 'detective') oval(b.w * 0.45, b.h * 0.25, b.w * 0.75, b.h * 0.85, [[0, 'rgb(255 246 220 / .2)'], [0.6, 'rgb(255 246 220 / 0)'], [0.6, 'rgb(0 0 0 / 0)'], [1, 'rgb(0 0 0 / .22)']]);
  else if (theme === 'chalk') {
    const a = (115 * Math.PI) / 180;
    const [x, y] = [Math.sin(a), -Math.cos(a)];
    const half = (Math.abs(b.w * x) + Math.abs(b.h * y)) / 2;
    cover(ctx.createLinearGradient(b.w / 2 - x * half, b.h / 2 - y * half, b.w / 2 + x * half, b.h / 2 + y * half), [[0, 'rgb(255 255 255 / .13)'], [0.45, 'rgb(255 255 255 / 0)'], [0.45, 'rgb(0 0 0 / 0)'], [1, 'rgb(0 0 0 / .12)']]);
    ctx.fillRect(0, 0, b.w, b.h);
  } else {
    ctx.globalCompositeOperation = 'multiply';
    oval(b.w * (b.lamp ?? 0.5), b.h * 0.06, b.w * 0.5, b.h * 0.78, [[0, '#fff2d6'], [0.38, '#f2cf9f'], [0.74, '#9a94a6'], [1, '#7f87a6']]);
    ctx.globalCompositeOperation = 'source-over';
  }
}

async function background(ctx: Ctx, b: Board) {
  await ground(ctx, b);
  // At night the board darkens more than the paper, so that what is written stays legible.
  if (b.theme !== 'night') return;
  ctx.fillStyle = 'rgb(9 12 24 / .42)';
  ctx.fillRect(0, 0, b.w, b.h);
}

async function ground(ctx: Ctx, b: Board) {
  const { material } = b;
  ctx.fillStyle = groundColor(material);
  ctx.fillRect(0, 0, b.w, b.h);
  if (material.kind === 'plain') return;
  let img: HTMLImageElement;
  let done = () => {};
  let size = TILE;
  if (material.kind === 'own') {
    const r = await (await db()).get('images', material.image);
    if (!r) return;
    ({ img, done } = await decode(material.fit === 'cover' ? r.blob : (r.thumb ?? r.blob)));
    if (material.fit === 'cover') {
      const k = Math.max(b.w / img.naturalWidth, b.h / img.naturalHeight);
      const w = img.naturalWidth * k;
      const h = img.naturalHeight * k;
      ctx.drawImage(img, (b.w - w) / 2, (b.h - h) / 2, w, h);
      return done();
    }
    size = Math.min(600, r.meta.w);
  } else {
    img = new Image();
    img.src = await texture(material.kind, material.color);
    await img.decode();
  }
  const h = (size * img.naturalHeight) / img.naturalWidth;
  for (let y = 0; y < b.h; y += h) for (let x = 0; x < b.w; x += size) ctx.drawImage(img, x, y, size + 0.5, h + 0.5);
  done();
}

/** As large as it can be without passing what browsers can hold: phones stop at 16 million pixels. */
export const bestScale = (b: Board): number => Math.min(2, Math.sqrt(16_000_000 / ((b.w + 52) * (b.h + 52))), 16000 / Math.max(b.w + 52, b.h + 52));

export const toBlob = (c: HTMLCanvasElement, type: string, quality?: number): Promise<Blob> =>
  new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('could not draw'))), type, quality));
