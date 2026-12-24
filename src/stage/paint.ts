// The board drawn on a canvas, for exported pictures and for the thumbnails on the wall.
import { inkOn, shade } from '../model/color.ts';
import { BORDER, curveAt, pictureHeight, PIN_Y, sag, toBoard } from '../model/geometry.ts';
import type { Board, Photo, Piece } from '../model/types.ts';
import { formatDate } from '../i18n/index.ts';
import { decode } from '../store/images.ts';
import { db } from '../store/db.ts';
import { TEXTURES, TILE } from './materials.ts';
import { drawThreads } from './threads.ts';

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
async function drawPiece(ctx: Ctx, p: Piece): Promise<number> {
  const ink = '#26231f';
  if (p.type === 'zone') {
    paper(ctx, p.w, p.h, p.color);
    ctx.fillStyle = inkOn(p.color);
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
    const f = { font: HAND, size: 23, line: 33 };
    ctx.font = `23px ${HAND}`;
    const h = Math.max(130, 54 + wrap(ctx, p.text, p.w - 36).length * f.line);
    paper(ctx, p.w, h, p.color);
    const g = ctx.createLinearGradient(0, 0, 0, 32);
    g.addColorStop(0, 'rgb(0 0 0 / .07)');
    g.addColorStop(1, 'transparent');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, p.w, 32);
    ctx.fillStyle = inkOn(p.color);
    write(ctx, p.text, 18, 34, p.w - 36, f);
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

const pinColor = (p: Piece) => (p.type === 'note' ? '#2f6690' : p.type === 'swatch' ? '#d9a62e' : '#c4242c');

function drawPin(ctx: Ctx, p: Piece) {
  const color = pinColor(p);
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.fillStyle = 'rgb(0 0 0 / .3)';
  ctx.beginPath();
  ctx.ellipse(4, 8, 11, 9, 0, 0, 7);
  ctx.fill();
  const g = ctx.createRadialGradient(-4, -6, 0, 0, -1, 13);
  g.addColorStop(0, '#fff');
  g.addColorStop(0.35, color);
  g.addColorStop(1, shade(color, 0.5));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, -1, 12, 0, 7);
  ctx.fill();
  ctx.restore();
}

function drawTag(ctx: Ctx, text: string, x: number, y: number) {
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

const FRAME: Partial<Record<Board['material']['kind'], [number, string]>> = {
  cork: [26, '#694628'], paper: [8, '#30302e'], plain: [14, '#a5abad'], own: [14, '#30302e'],
};

/** The whole board, frame included, at `scale` pixels per unit. */
export async function paint(b: Board, scale: number): Promise<HTMLCanvasElement> {
  await Promise.all([document.fonts.load(`23px ${HAND}`), document.fonts.load(`700 28px ${HAND}`)]);
  const [edge, frame] = FRAME[b.material.kind] ?? [0, ''];
  const canvas = document.createElement('canvas');
  canvas.width = Math.round((b.w + edge * 2) * scale);
  canvas.height = Math.round((b.h + edge * 2) * scale);
  const ctx = canvas.getContext('2d')!;
  ctx.scale(scale, scale);
  if (edge) {
    ctx.fillStyle = frame;
    ctx.fillRect(0, 0, b.w + edge * 2, b.h + edge * 2);
  }
  ctx.translate(edge, edge);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, b.w, b.h);
  ctx.clip();
  await background(ctx, b);

  const order = [...b.pieces].sort((p, q) => Number(p.type !== 'zone') - Number(q.type !== 'zone') || p.z - q.z);
  const tied = new Set(b.threads.flatMap((t) => [t.a, t.b]));
  for (const p of order) {
    ctx.save();
    const corner = toBoard(p, { x: 0, y: 0 });
    ctx.translate(corner.x, corner.y);
    ctx.rotate((p.r * Math.PI) / 180);
    const h = await drawPiece(ctx, p);
    drawDate(ctx, p, h);
    if (p.fix === 'tape') {
      ctx.translate(p.at * p.w, PIN_Y);
      ctx.rotate((-2 * Math.PI) / 180);
      ctx.fillStyle = 'rgb(238 226 184 / .78)';
      ctx.fillRect(-52, -18, 104, 32);
    }
    ctx.restore();
    if (p.fix === 'pin' && !tied.has(p.id)) drawPin(ctx, p);
  }
  const at = new Map(b.pieces.map((p) => [p.id, p]));
  const lines = b.threads.map((t) => ({ a: at.get(t.a)!, b: at.get(t.b)!, c: sag(at.get(t.a)!, at.get(t.b)!), color: t.color }));
  drawThreads(ctx, lines, scale);
  for (const p of order) if (tied.has(p.id)) drawPin(ctx, p);
  b.threads.forEach((t, i) => {
    if (!t.label) return;
    const m = curveAt(lines[i].a, lines[i].c, lines[i].b, 0.5);
    drawTag(ctx, t.label, m.x, m.y);
  });
  ctx.restore();
  return canvas;
}

async function background(ctx: Ctx, b: Board) {
  const { material } = b;
  if (material.kind === 'plain') {
    ctx.fillStyle = '#3d5650';
    ctx.fillRect(0, 0, b.w, b.h);
    return;
  }
  ctx.fillStyle = '#b9bdb7';
  ctx.fillRect(0, 0, b.w, b.h);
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
    img.src = TEXTURES[material.kind];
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
