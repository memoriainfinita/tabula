// The board drawn on a canvas, for exported pictures and for the thumbnails on the wall.
import { inkOn, isDark } from '../model/color.ts';
import { arrowAt, bend, BORDER, CASSETTE, curveAt, isDrawn, isUpright, pictureHeight, PIN_Y, stampSize, toBoard } from '../model/geometry.ts';
import { strokePath } from '../model/ink.ts';
import { chalkOn, frameOf, groundColor, inkOnGround, isWritable, lookOf, zoneChalk } from '../model/look.ts';
import type { Board, Clip, List, Material, Person, Photo, Piece, Sheet, Stroke } from '../model/types.ts';
import { formatDate, formatLength, t } from '../i18n/index.ts';
import { decode } from '../store/images.ts';
import { db } from '../store/db.ts';
import { fixingOf } from './fixings.ts';
import { texture, tileOf } from './materials.ts';
import { CASSETTE_PARTS, HOLES, NOBODY, REEL, REELS, RULE, SHEET, STICKER_EDGE, STICKER_MARK, STICKERS } from './shapes.ts';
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

function paper(ctx: Ctx, w: number, h: number, color: string, shape?: Path2D) {
  ctx.save();
  ctx.shadowColor = 'rgb(0 0 0 / .42)';
  const k = Math.abs(ctx.getTransform().a) || 1;
  ctx.shadowBlur = 14 * k;
  ctx.shadowOffsetY = 7 * k;
  ctx.fillStyle = color;
  if (shape) ctx.fill(shape, 'evenodd');
  else ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

async function picture(ctx: Ctx, p: Pick<Photo, 'image' | 'crop'>, x: number, y: number, w: number, h: number) {
  const r = await (await db()).get('images', p.image);
  if (!r) return;
  // The thumbnail is enough unless the photo comes out larger than it.
  const large = (w * ctx.getTransform().a) / (p.crop?.w ?? 1) > 800;
  const seen = await decode(large ? r.blob : (r.thumb ?? r.blob)).catch(() => null);
  // One that cannot be read leaves its place empty.
  if (!seen) return;
  const { img, done } = seen;
  try {
    const c = p.crop ?? middle(img.naturalWidth / img.naturalHeight, w / h);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, c.x * img.naturalWidth, c.y * img.naturalHeight, c.w * img.naturalWidth, c.h * img.naturalHeight, x, y, w, h);
  } finally {
    done();
  }
}

/** The part that shows of a picture that covers a box of another shape: all of it when it is the same. */
function middle(ratio: number, box: number) {
  const w = Math.min(1, box / ratio);
  const h = Math.min(1, ratio / box);
  return { x: (1 - w) / 2, y: (1 - h) / 2, w, h };
}

/** What is drawn by hand on a piece or on the board, cut at its edges. `dark`: a highlighter does not darken there, it lights. */
function drawInk(ctx: Ctx, ink: readonly Stroke[] | undefined, w: number, h: number, dark: boolean, paint: (color: string) => string | CanvasPattern = (c) => c) {
  if (!ink) return;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, w, h);
  ctx.clip();
  ctx.lineCap = ctx.lineJoin = 'round';
  // Highlighters first, as on screen.
  for (const s of [...ink].sort((p, q) => Number(q.soft ?? false) - Number(p.soft ?? false))) {
    ctx.globalCompositeOperation = s.soft && !dark ? 'multiply' : 'source-over';
    ctx.globalAlpha = s.soft && dark ? 0.45 : 1;
    ctx.lineWidth = s.w;
    ctx.strokeStyle = paint(s.c);
    ctx.stroke(new Path2D(strokePath(s)));
  }
  ctx.restore();
}

const SHEET_TEXT = { font: HAND, size: 23, line: 33 };
const LIST_TEXT = { font: HAND, size: 22, line: 33 };
const LIST_TITLE = { font: `700 ${HAND}`, size: 26, line: 34 };
const PERSON_TITLE = { font: `700 ${HAND}`, size: 25, line: 34 };
const PERSON_TEXT = { font: HAND, size: 18, line: 27 };
const HEADLINE = { font: `700 ${PRESS}`, size: 34, line: 36 };
const PRINT = { font: PRESS, size: 16, line: 22 };

const rows = (ctx: Ctx, text: string, width: number, f: Text): string[] => {
  ctx.font = `${f.font.startsWith('700') ? '700 ' : ''}${f.size}px ${f.font.replace(/^700 /, '')}`;
  return wrap(ctx, text, width);
};
const wordsOfNote = (p: Extract<Piece, { type: 'note' }>) => (p.big ? { font: HAND, size: 34, line: 44 } : { font: HAND, size: 23, line: 33 });

function clipParts(ctx: Ctx, p: Clip) {
  const inner = p.w - 40;
  const columns = inner >= 300 ? 2 : 1;
  const width = (inner - (columns - 1) * 16) / columns;
  const head = p.title ? rows(ctx, p.title, inner, HEADLINE).length * HEADLINE.line + 10 : 0;
  const lines = p.text ? rows(ctx, p.text, width, PRINT) : [];
  const tall = Math.ceil(lines.length / columns);
  return { inner, columns, width, head, lines, tall, h: Math.max(70, 26 + head + tall * PRINT.line + 18) };
}

/** How tall a piece comes out, with its text broken as it will be drawn. */
function heightIn(ctx: Ctx, p: Piece): number {
  switch (p.type) {
    case 'zone': return p.h;
    case 'photo': return p.frame ? BORDER + pictureHeight(p) + 13 + Math.max(1, rows(ctx, p.text, p.w - BORDER * 2 - 4, { font: HAND, size: 19, line: 28 }).length) * 28 : pictureHeight(p);
    case 'note': {
      const f = wordsOfNote(p);
      return Math.max(130, 54 + rows(ctx, p.text, p.w - 36, f).length * f.line + (p.start ? 68 : 0));
    }
    case 'swatch': return p.w * 0.95 + 58;
    case 'clip': return clipParts(ctx, p).h;
    case 'sheet': {
      const { top, left } = SHEET[p.paper];
      return Math.max(p.h, top + 20 + rows(ctx, p.text, p.w - left - (p.paper === 'lines' ? 20 : 28), SHEET_TEXT).length * SHEET_TEXT.line);
    }
    case 'list': {
      const items = p.text.split('\n').reduce((n, line) => n + rows(ctx, line, p.w - 70, LIST_TEXT).length, 0);
      return 54 + (p.title ? rows(ctx, p.title, p.w - 36, LIST_TITLE).length * LIST_TITLE.line + 8 : 0) + items * LIST_TEXT.line;
    }
    case 'person': return Math.max(184, 54 + (p.title ? rows(ctx, p.title, p.w - 164, PERSON_TITLE).length * PERSON_TITLE.line : 0) + rows(ctx, p.text, p.w - 164, PERSON_TEXT).length * PERSON_TEXT.line);
    case 'stamp': return stampSize(p) * 1.2 + 24;
    case 'sticker': return p.w;
    case 'voice': return p.w * CASSETTE;
  }
}

const INK = '#26231f';

function drawSheet(ctx: Ctx, p: Sheet, h: number) {
  const { color, top, left, rule, grid, ink, margin } = SHEET[p.paper];
  const shape = new Path2D();
  shape.rect(0, 0, p.w, h);
  if (p.paper === 'torn') {
    for (let x = HOLES.step / 2; x < p.w; x += HOLES.step) {
      shape.moveTo(x + HOLES.rx, HOLES.y);
      shape.ellipse(x, HOLES.y, HOLES.rx, HOLES.ry, 0, 0, Math.PI * 2);
    }
  }
  paper(ctx, p.w, h, color, shape);
  ctx.fillStyle = ink;
  if (rule) {
    for (let y = grid ? rule : top + RULE; y < h; y += rule) ctx.fillRect(0, y, p.w, 1);
    if (grid) for (let x = rule; x < p.w; x += rule) ctx.fillRect(x, 0, 1, h);
  }
  if (margin) {
    ctx.fillStyle = '#e0a3a0';
    ctx.fillRect(margin, 0, 1.5, h);
  }
  if (p.paper === 'napkin') {
    ctx.fillRect(p.w / 2, 0, 1, h);
    ctx.fillRect(0, h / 2, p.w, 1);
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1;
    ctx.strokeRect(20.5, 20.5, p.w - 41, h - 41);
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.setLineDash([0, 6]);
    ctx.strokeRect(13.5, 13.5, p.w - 27, h - 27);
    ctx.setLineDash([]);
  }
  ctx.fillStyle = INK;
  write(ctx, p.text, left, top, p.w - left - (p.paper === 'lines' ? 20 : 28), SHEET_TEXT);
}

function drawList(ctx: Ctx, p: List, h: number) {
  paper(ctx, p.w, h, '#fdfcf6');
  ctx.fillStyle = '#b5532f';
  ctx.fillRect(0, 0, p.w, 9);
  ctx.fillStyle = INK;
  let y = 36;
  if (p.title) y += write(ctx, p.title, 18, y, p.w - 36, LIST_TITLE) + 8;
  p.text.split('\n').forEach((line, i) => {
    const done = p.done[i];
    const parts = rows(ctx, line, p.w - 70, LIST_TEXT);
    if (line.trim()) {
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(20, y + 7, 18, 18, 4);
      ctx.stroke();
      ctx.globalAlpha = done ? 0.62 : 1;
      write(ctx, line, 52, y, p.w - 70, LIST_TEXT);
      if (done) {
        parts.forEach((part, n) => ctx.fillRect(52, y + n * LIST_TEXT.line + 16, ctx.measureText(part).width, 2));
        ctx.globalAlpha = 1;
        ctx.strokeStyle = '#c4242c';
        ctx.lineWidth = 4;
        ctx.lineCap = ctx.lineJoin = 'round';
        ctx.stroke(new Path2D(`M22 ${y + 15}l6 7l13-18`));
      }
      ctx.globalAlpha = 1;
    }
    y += parts.length * LIST_TEXT.line;
  });
}

async function drawPerson(ctx: Ctx, p: Person, h: number) {
  paper(ctx, p.w, h, '#f7f4ea');
  ctx.fillStyle = '#d3d0c6';
  ctx.fillRect(18, 34, 112, 132);
  if (p.image) await picture(ctx, { image: p.image }, 18, 34, 112, 132);
  else {
    ctx.save();
    ctx.beginPath();
    ctx.rect(18, 34, 112, 132);
    ctx.clip();
    ctx.translate(18, 40);
    ctx.scale(1.12, 1.12);
    ctx.fillStyle = '#a9a598';
    ctx.fill(new Path2D(NOBODY));
    ctx.restore();
  }
  let y = 34;
  ctx.fillStyle = INK;
  if (p.title) y += write(ctx, p.title, 146, y, p.w - 164, PERSON_TITLE);
  ctx.fillStyle = '#c9d6dc';
  for (let line = y + 26; line < h - 6; line += PERSON_TEXT.line) ctx.fillRect(146, line, p.w - 164, 1);
  ctx.fillStyle = INK;
  write(ctx, p.text, 146, y, p.w - 164, PERSON_TEXT);
}

function drawVoice(ctx: Ctx, p: Extract<Piece, { type: 'voice' }>) {
  const shape = new Path2D();
  shape.roundRect(0, 0, p.w, p.w * CASSETTE, (12 * p.w) / 300);
  paper(ctx, p.w, p.w * CASSETTE, '#2f3235', shape);
  ctx.save();
  ctx.scale(p.w / 300, p.w / 300);
  for (const [d, fill] of CASSETTE_PARTS) {
    ctx.fillStyle = fill;
    ctx.fill(new Path2D(d));
  }
  ctx.fillStyle = '#e9e6dc';
  for (const [x, y] of REELS) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fill(new Path2D(REEL));
    ctx.restore();
  }
  ctx.fillStyle = '#efe8d6';
  ctx.fill(new Path2D('M144 160l16 9l-16 9z'));
  ctx.fillStyle = INK;
  const f = { font: HAND, size: 21, line: 28 };
  let [text] = rows(ctx, p.text.split('\n')[0], 1e6, f);
  if (ctx.measureText(text).width > 240) {
    while (text && ctx.measureText(`${text}…`).width > 240) text = text.slice(0, -1);
    text += '…';
  }
  write(ctx, text, 30, 30, 1e6, f);
  write(ctx, formatLength(p.seconds), 230, 88, 1000, { font: TYPE, size: 14, line: 20 });
  ctx.restore();
}

/** Draws one piece from its own top left corner and says how tall it came out. */
async function drawPiece(ctx: Ctx, p: Piece, ground: Material): Promise<number> {
  const h = heightIn(ctx, p);
  await drawBody(ctx, p, h, ground);
  const color = p.type === 'zone' && isWritable(ground) ? groundColor(ground) : 'color' in p && (p.type === 'zone' || p.type === 'note') ? p.color : '#ffffff';
  drawInk(ctx, p.ink, p.w, h, isDark(color), p.type === 'zone' ? (c) => inkOnGround(c, ground) : undefined);
  return h;
}

async function drawBody(ctx: Ctx, p: Piece, h: number, ground: Material): Promise<void> {
  if (p.type === 'zone') {
    if (isWritable(ground)) {
      ctx.fillStyle = ground.kind === 'slate' ? 'rgb(255 255 255 / .05)' : 'rgb(0 0 0 / .03)';
      ctx.fillRect(0, 0, p.w, p.h);
      const line = zoneChalk(p.color, ground);
      ctx.strokeStyle = ground.kind === 'slate' ? chalk(ctx, line) : line;
      ctx.lineWidth = 6;
      ctx.strokeRect(3, 3, p.w - 6, p.h - 6);
      ctx.fillStyle = chalkOn(ground);
    } else {
      paper(ctx, p.w, p.h, p.color);
      ctx.fillStyle = inkOn(p.color);
    }
    write(ctx, p.text, 20, 14, p.w - 40, { font: `700 ${HAND}`, size: 28, line: 38 });
    return;
  }
  if (p.type === 'photo') {
    const inner = p.frame ? p.w - BORDER * 2 : p.w;
    const tall = pictureHeight(p);
    if (!p.frame) {
      paper(ctx, p.w, tall, '#fff');
      await picture(ctx, p, 0, 0, inner, tall);
      return;
    }
    paper(ctx, p.w, h, '#faf9f5');
    await picture(ctx, p, BORDER, BORDER, inner, tall);
    ctx.fillStyle = INK;
    write(ctx, p.text, BORDER + 2, BORDER + tall + 7, inner - 4, { font: HAND, size: 19, line: 28 }, 'center');
    return;
  }
  if (p.type === 'note') {
    const f = wordsOfNote(p);
    const words = 34 + rows(ctx, p.text, p.w - 36, f).length * f.line;
    paper(ctx, p.w, h, p.color);
    const g = ctx.createLinearGradient(0, 0, 0, 32);
    g.addColorStop(0, 'rgb(0 0 0 / .07)');
    g.addColorStop(1, 'transparent');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, p.w, 32);
    ctx.fillStyle = inkOn(p.color);
    write(ctx, p.text, 18, 34, p.w - 36, f);
    if (p.start) {
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.roundRect(18, words + 16, p.w - 36, 52, 6);
      ctx.fill();
      ctx.fillStyle = '#fbeedb';
      write(ctx, t('hangBoard'), 18, words + 26, p.w - 36, { font: `700 ${HAND}`, size: 23, line: 36 }, 'center');
    }
    return;
  }
  if (p.type === 'swatch') {
    const top = p.w * 0.95;
    paper(ctx, p.w, top + 58, '#fbfbf9');
    ctx.fillStyle = p.color;
    ctx.fillRect(0, 0, p.w, top);
    ctx.fillStyle = INK;
    write(ctx, p.text.split('\n')[0], 10, top + 8, p.w * 4, { font: '700 system-ui, sans-serif', size: 17, line: 21 });
    write(ctx, p.color, 10, top + 29, p.w * 4, { font: TYPE, size: 15, line: 20 });
    return;
  }
  if (p.type === 'sheet') return drawSheet(ctx, p, h);
  if (p.type === 'list') return drawList(ctx, p, h);
  if (p.type === 'person') return drawPerson(ctx, p, h);
  if (p.type === 'voice') return drawVoice(ctx, p);
  if (p.type === 'stamp') {
    const size = stampSize(p);
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.roundRect(2.5, 2.5, p.w - 5, h - 5, 8);
    ctx.letterSpacing = `${size * 0.06}px`;
    // Dry in places, but what it says is still read.
    const full = ctx.globalAlpha;
    for (const [paint, alpha] of [[p.color, 0.6], [chalk(ctx, p.color), 1]] as const) {
      ctx.strokeStyle = ctx.fillStyle = paint;
      ctx.globalAlpha = full * alpha;
      ctx.stroke();
      write(ctx, p.text.toUpperCase(), size * 0.03, 12, p.w, { font: `700 ${TYPE}`, size, line: size * 1.2 }, 'center');
    }
    ctx.globalAlpha = full;
    ctx.letterSpacing = '0px';
    return;
  }
  if (p.type === 'sticker') {
    const { body, mark } = STICKERS[p.shape];
    ctx.save();
    const k = Math.abs(ctx.getTransform().a) || 1;
    ctx.scale(p.w / 100, p.w / 100);
    ctx.lineCap = ctx.lineJoin = 'round';
    ctx.save();
    ctx.shadowColor = 'rgb(0 0 0 / .4)';
    ctx.shadowBlur = 4 * k;
    ctx.shadowOffsetY = 2 * k;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = STICKER_EDGE * 2;
    ctx.stroke(new Path2D(body));
    ctx.restore();
    ctx.fillStyle = p.color;
    ctx.fill(new Path2D(body));
    ctx.strokeStyle = isDark(p.color) ? '#ffffff' : INK;
    ctx.lineWidth = STICKER_MARK;
    if (mark) ctx.stroke(new Path2D(mark));
    ctx.restore();
    return;
  }
  const { inner, columns, width, head, lines, tall } = clipParts(ctx, p);
  paper(ctx, p.w, h, '#e9e5da');
  ctx.fillStyle = INK;
  if (p.title) write(ctx, p.title, 20, 26, inner, HEADLINE);
  for (let c = 0; c < columns; c++) {
    const part = lines.slice(c * tall, (c + 1) * tall);
    if (part.length) part.forEach((l, i) => write(ctx, l, 20 + c * (width + 16), 26 + head + i * PRINT.line, width * 2, PRINT));
  }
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
  const slate = look.material.kind === 'slate';
  drawInk(ctx, b.ink, b.w, b.h, isDark(groundColor(look.material)), (c) => (slate ? chalk(ctx, inkOnGround(c, look.material)) : c));

  const byDepth = [...b.pieces].sort((p, q) => p.z - q.z);
  const zones = byDepth.filter((p) => p.type === 'zone');
  const rest = byDepth.filter((p) => p.type !== 'zone');
  const at = new Map(b.pieces.map((p) => [p.id, p]));
  const chalked = isDrawn(look.line);
  const tied = new Set(chalked ? [] : b.threads.flatMap((t) => [t.a, t.b]));
  const lines = b.threads.map((t) => {
    const from = at.get(t.a)!;
    const to = at.get(t.b)!;
    const c = bend(from, to, look.line, t.tight);
    const arrows = t.arrow && [
      ...(t.arrow !== 'a' ? [arrowAt(from, c, to, to, heightIn(ctx, to))] : []),
      ...(t.arrow !== 'b' ? [arrowAt(to, c, from, from, heightIn(ctx, from))] : []),
    ];
    return { a: from, b: to, c, color: t.color, dashed: t.dashed, arrows };
  });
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
  // A line is drawn on the board, so the papers lie over it; a thread goes from pin to pin, over them.
  if (chalked) drawThreads(ctx, lines, scale, look.line);
  for (const p of rest) await hang(p);
  if (!chalked) drawThreads(ctx, lines, scale, look.line);
  for (const p of rest) if (tied.has(p.id)) await drawFixing(ctx, p);
  const written = chalked && isWritable(look.material) ? { ink: chalkOn(look.material), ground: groundColor(look.material) } : undefined;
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
  } else if (theme === 'white') {
    const a = (118 * Math.PI) / 180;
    const [x, y] = [Math.sin(a), -Math.cos(a)];
    const half = (Math.abs(b.w * x) + Math.abs(b.h * y)) / 2;
    cover(ctx.createLinearGradient(b.w / 2 - x * half, b.h / 2 - y * half, b.w / 2 + x * half, b.h / 2 + y * half), [[0, 'rgb(255 255 255 / .3)'], [0.36, 'rgb(255 255 255 / 0)'], [0.36, 'rgb(40 60 80 / 0)'], [1, 'rgb(40 60 80 / .09)']]);
    ctx.fillRect(0, 0, b.w, b.h);
  } else if (theme === 'studio') oval(b.w * 0.2, 0, b.w * 0.95, b.h * 1.15, [[0, 'rgb(255 250 240 / .22)'], [0.55, 'rgb(255 250 240 / 0)'], [0.55, 'rgb(60 50 40 / 0)'], [1, 'rgb(60 50 40 / .14)']]);
  else if (theme === 'travel') oval(b.w * 0.5, b.h * 0.4, b.w * 0.8, b.h * 0.9, [[0, 'rgb(255 236 190 / .16)'], [0.55, 'rgb(255 236 190 / 0)'], [0.55, 'rgb(40 20 0 / 0)'], [1, 'rgb(40 20 0 / .26)']]);
  else {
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
  let size: number;
  if (material.kind === 'own') {
    const r = await (await db()).get('images', material.image);
    if (!r) return;
    const seen = await decode(material.fit === 'cover' ? r.blob : (r.thumb ?? r.blob)).catch(() => null);
    if (!seen) return;
    ({ img, done } = seen);
    if (material.fit === 'cover') {
      const k = Math.max(b.w / img.naturalWidth, b.h / img.naturalHeight);
      const w = img.naturalWidth * k;
      const h = img.naturalHeight * k;
      ctx.drawImage(img, (b.w - w) / 2, (b.h - h) / 2, w, h);
      return done();
    }
    size = Math.min(600, r.meta.w);
  } else {
    size = tileOf(material.kind);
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
