import { downloadZip } from 'client-zip';
import { describe, expect, it, vi } from 'vitest';
import { inkOn } from './color.ts';
import { pack, unpack, type OpenError, type StoredImage } from './file.ts';
import { arrowAt, boundsOf, distanceToCurve, insideZone, movePin, resize, toBoard, toPiece, type Point } from './geometry.ts';
import { drawOn, follow, rubAt } from './ink.ts';
import { chalkOn, dress, lineColor, lookOf, readLook, THEME_LOOK } from './look.ts';
import { readExif, stripMetadata } from './metadata.ts';
import { addPieces, copyBoard, duplicate, emptyBoard, layOut, lower, makeList, makeNote, makePhoto, makeStamp, makeVoice, makeZone, matches, raise, relist, removePieces, setSize, stretch, tie, updatePieces, viewingOrder, withStuck } from './ops.ts';
import * as v from 'valibot';
import { boardSchema, safeLink, type Board, type ImageMeta, type List, type Photo, type Piece, type Voice, type Zone } from './types.ts';
import { unzip } from './unzip.ts';

const image = (id: string, taken?: string): ImageMeta => ({ id, name: `${id}.jpg`, type: 'image/jpeg', w: 400, h: 300, ...(taken && { taken }) });
const near = (a: Point, b: Point) => {
  expect(a.x).toBeCloseTo(b.x, 6);
  expect(a.y).toBeCloseTo(b.y, 6);
};

describe('geometry', () => {
  const p: Piece = { ...makeNote(emptyBoard('b'), { x: 500, y: 300 }), r: 17, at: 0.8 };
  it('goes to the board and back', () => near(toPiece(p, toBoard(p, { x: 33, y: 71 })), { x: 33, y: 71 }));
  it('keeps the piece still when the pin slides', () => {
    const q = movePin(p, 0.1);
    expect(q.at).toBe(0.1);
    near(toBoard(q, { x: 0, y: 0 }), toBoard(p, { x: 0, y: 0 }));
    near(toBoard(q, { x: q.w, y: 90 }), toBoard(p, { x: p.w, y: 90 }));
  });
  it('keeps the opposite corner when a corner is pulled', () => {
    const right = resize(p, 'right', toBoard(p, { x: 350, y: 100 }));
    expect(right.w).toBeCloseTo(350);
    near(toBoard(right, { x: 0, y: 0 }), toBoard(p, { x: 0, y: 0 }));
    const left = resize(p, 'left', toBoard(p, { x: -40, y: 100 }));
    expect(left.w).toBeCloseTo(p.w + 40);
    near(toBoard(left, { x: left.w, y: 0 }), toBoard(p, { x: p.w, y: 0 }));
  });
  it('resizes a zone both ways', () => {
    const z = makeZone(emptyBoard('b'), { x: 600, y: 400 }) as Zone;
    const q = resize(z, 'left', { x: z.x - 50, y: z.y + 200 });
    expect([q.x, q.y, q.w, q.h]).toEqual([z.x - 50, z.y, z.w + 50, 200]);
  });
  it('measures the distance to a thread', () => {
    expect(distanceToCurve({ x: 50, y: 10 }, { x: 0, y: 0 }, { x: 50, y: 0 }, { x: 100, y: 0 })).toBeCloseTo(10);
  });
});

describe('board', () => {
  const b = emptyBoard('b');
  const [n1, n2, n3] = [100, 400, 900].map((x) => makeNote(b, { x, y: 200 }));
  const full = addPieces(b, [n1, n2, n3]);
  it('ties two pieces once and cuts threads with their piece', () => {
    const one = tie(full, n1.id, n2.id)!;
    expect(tie(one.board, n2.id, n1.id)!.board.threads).toHaveLength(1);
    expect(tie(full, n1.id, n1.id)).toBeNull();
    expect(one.board.threads).toHaveLength(1);
    expect(removePieces(one.board, new Set([n1.id])).threads).toEqual([]);
    expect(full.threads).toEqual([]);
  });
  it('a tilt that rounds to nothing is 0, not -0', () => {
    const random = vi.spyOn(Math, 'random').mockReturnValue(0.495);
    expect(makeNote(b, { x: 0, y: 0 }).r).toBe(0);
    random.mockRestore();
  });
  it('raises and lowers', () => {
    const z = (board: typeof b, id: string) => board.pieces.find((p) => p.id === id)!.z;
    const up = raise(full, new Set([n1.id]));
    expect(z(up, n1.id)).toBeGreaterThan(z(up, n3.id));
    expect(z(lower(up, new Set([n1.id])), n1.id)).toBe(0);
  });
  it('a zone holds what hangs inside it', () => {
    const zone: Piece = { ...makeZone(b, { x: 0, y: 0 }), x: 50, y: 100, w: 500 };
    expect(insideZone(zone, [...full.pieces, zone]).map((p) => p.id)).toEqual([n1.id, n2.id]);
  });
  it('duplicates only the threads between the copies', () => {
    const tied = tie(tie(full, n1.id, n2.id)!.board, n2.id, n3.id)!.board;
    const d = duplicate(tied, new Set([n1.id, n2.id]));
    expect(d.board.pieces).toHaveLength(5);
    expect(d.board.threads).toHaveLength(3);
    expect(d.ids.has(d.board.threads[2].a) && d.ids.has(d.board.threads[2].b)).toBe(true);
    const c = copyBoard(tied, 'c');
    expect(c.pieces.some((p) => p.id === n1.id)).toBe(false);
    expect(c.threads.map((t) => t.a)).toEqual([c.pieces[0].id, c.pieces[1].id]);
  });
  it('does not shrink below what it holds', () => {
    expect(setSize(full, 100, 100).w).toBe(Math.ceil(boundsOf(n3).x + boundsOf(n3).w));
    expect(setSize(full, NaN, 5000).h).toBe(5000);
  });
  // All of it well inside the frame
  const inner = updatePieces(full, new Set(full.pieces.map((p) => p.id)), (p) => ({ ...p, x: p.x + 200, y: p.y + 100 }));
  it('grows by any side, and what hangs stays where it was', () => {
    const pull = { left: 300, top: 0, right: 0, bottom: 200 };
    const c = stretch(inner, pull);
    expect([c.w, c.h]).toEqual([inner.w + 300, inner.h + 200]);
    expect(c.pieces.map((p) => [p.x, p.y])).toEqual(inner.pieces.map((p) => [p.x + 300, p.y]));
    expect(stretch(c, { left: -300, top: 0, right: 0, bottom: -200 })).toEqual(inner);
    expect(stretch(inner, { left: 0, top: 0, right: 1e6, bottom: 0 }).w).toBe(30000);
  });
  it('is pushed in only as far as what hangs, from any side', () => {
    const all = { left: -1e6, top: -1e6, right: 0, bottom: 0 };
    const c = stretch(inner, all);
    for (const p of c.pieces) {
      expect(boundsOf(p).x).toBeGreaterThanOrEqual(0);
      expect(p.y).toBeGreaterThanOrEqual(20);
    }
    const e = stretch(b, { left: 0, top: 0, right: -1e6, bottom: -1e6 });
    expect([e.w, e.h]).toEqual([800, 500]);
    // Something already over the edge neither pushes the frame out nor lets it in
    const over = { ...inner, pieces: [{ ...inner.pieces[0], x: 5 }] };
    expect(stretch(over, all).w).toBe(over.w);
  });
  it('lays out a folder by date, inside a board that grew', () => {
    const shots = Array.from({ length: 80 }, (_, i) => image(`i${i}`, `2026-05-${String(28 - (i % 28)).padStart(2, '0')}T10:00:00`));
    const { board } = layOut(b, [...shots, image('last')]);
    const taken = new Map(shots.map((s) => [s.id, s.taken!]));
    const order = board.pieces.map((p) => taken.get((p as Photo).image) ?? 'z');
    expect(order).toEqual([...order].sort());
    expect(order.at(-1)).toBe('z');
    expect(board.pieces).toHaveLength(81);
    for (const p of board.pieces) {
      const box = boundsOf(p);
      expect(box.x).toBeGreaterThan(0);
      expect(box.x + box.w).toBeLessThan(board.w);
      expect(box.y + box.h).toBeLessThan(board.h);
    }
  });
  it('shows photos by date and then by place', () => {
    const at = (id: string, x: number, y: number) => makePhoto(b, { x, y }, image(id));
    const board = addPieces(b, [at('late', 100, 100), at('right', 800, 110), at('left', 300, 90), at('early', 900, 900)]);
    const taken: Record<string, string> = { late: '2026-02-01T00:00:00', early: '2026-01-01T00:00:00' };
    expect(viewingOrder(board, (id) => taken[id]).map((p) => p.image)).toEqual(['early', 'late', 'left', 'right']);
  });
  it('searches without accents, in any order', () => {
    expect(matches('El último día del Faro', 'faro ultimo')).toBe(true);
    expect(matches('El último día', 'faro')).toBe(false);
  });
  it('only accepts links that open a page or a message', () => {
    expect(safeLink('example.org/a')).toBe('https://example.org/a');
    expect(safeLink('mailto:a@example.org')).toBe('mailto:a@example.org');
    expect(safeLink('javascript:alert(1)')).toBeNull();
    expect(safeLink('data:text/html,x')).toBeNull();
  });
  it('writes in the ink that reads', () => {
    expect(inkOn('#f5d65b')).toBe('#26231f');
    expect(inkOn('#1d454c')).toBe('#fbfaf6');
  });
});

describe('drawing', () => {
  const b = emptyBoard('b');
  const look = { c: '#c4242c', w: 8 };
  const photo = { ...makePhoto(b, { x: 500, y: 300 }, image('pic')), r: 0, frame: false } as Photo;
  const box = boundsOf(photo);
  const across = Array.from({ length: 40 }, (_, i) => ({ x: box.x - 100 + i * 10, y: box.y + 40 }));
  const drawn = drawOn(addPieces(b, [photo]), across, look);
  it('leaves each part on what it went over', () => {
    expect(drawn.ink).toHaveLength(1);
    expect(drawn.pieces[0].ink).toHaveLength(1);
    expect(drawn.ink![0].p[0]).toBe(box.x - 100);
    expect(drawn.pieces[0].ink![0].p[1]).toBeCloseTo(40);
  });
  it('rubs out only what is under the rubber', () => {
    const left = rubAt(drawn, { x: box.x + 60, y: box.y + 40 }, 8);
    expect(left.pieces[0].ink).toBeUndefined();
    expect(left.ink).toHaveLength(1);
    expect(rubAt(drawn, { x: box.x + 60, y: box.y + 140 }, 8)).toBe(drawn);
  });
  it('goes on circling the same thing when the photo changes size', () => {
    const p = { ...photo, ink: [{ ...look, p: [photo.w / 2, 30, photo.w, 60] }] };
    const [s] = follow(p, { ...p, w: p.w * 2 }).ink!;
    expect(s.w).toBeCloseTo(16);
    s.p.forEach((n, i) => expect(n).toBeCloseTo([p.w, 60, p.w * 2, 120][i], 1));
  });
  it('a stroke longer than a file admits is cut into several', () => {
    const wild = Array.from({ length: 5000 }, (_, i) => ({ x: 100 + (i % 2) * 60, y: 700 + i / 50 }));
    const long = drawOn(b, wild, look);
    expect(long.ink!.length).toBeGreaterThan(1);
    expect(v.is(boardSchema, long)).toBe(true);
  });
});

describe('what is on the pieces', () => {
  const b = emptyBoard('b');
  it('ticks stay with their line when lines come and go', () => {
    expect(relist('a\nb\nc', [false, true, false], 'a\nnew\nb\nc')).toEqual([false, false, true, false]);
    expect(relist('a\nb\nc', [false, true, true], 'b\nc')).toEqual([true, true]);
    expect(relist('a\nb', [false, true], 'a\nbcd')).toEqual([false, true]);
  });
  it('a stamp goes with the paper it is on, and stays without it', () => {
    const paper = { ...makeNote(b, { x: 500, y: 300 }), r: 0 };
    const at = boundsOf(paper);
    const on = { ...makeStamp('No', '#c4242c')(b, { x: 500, y: 300 }), id: 'on', x: at.x + at.w / 2, y: at.y + 30, z: 9 };
    const off = { ...on, id: 'off', x: at.x + 700 };
    const under = { ...on, id: 'under', z: -9 };
    expect([...withStuck({ ...b, pieces: [under, paper, on, off] }, new Set([paper.id]))].sort()).toEqual([paper.id, 'on'].sort());
  });
  it('an arrow stops short of the paper it points at', () => {
    const paper = { ...makeNote(b, { x: 600, y: 300 }), r: 0, at: 0.5 };
    const box = boundsOf(paper);
    const y = box.y + 20;
    const arrow = arrowAt({ x: 0, y }, { x: 300, y }, { x: 600, y }, paper, box.h);
    expect(arrow.x).toBeLessThan(box.x);
    expect(arrow.x).toBeGreaterThan(box.x - 30);
    expect(arrow.angle).toBeCloseTo(0);
  });
});

describe('look', () => {
  const b = emptyBoard('b');
  const [n1, n2, n3] = [100, 400, 900].map((x) => makeNote(b, { x, y: 200 }));
  const taped: Piece = { ...n3, fix: 'tape' };
  const full = tie(tie(addPieces(b, [n1, n2, taped]), n1.id, n2.id)!.board, n2.id, n3.id, '#2f6690')!.board;
  it('a theme takes along what was hung and tied by default, and nothing else', () => {
    const c = dress(full, THEME_LOOK.chalk);
    expect(c.pieces.map((p) => p.fix)).toEqual(['magnet', 'magnet', 'tape']);
    expect(c.threads.map((t) => t.color)).toEqual(['#f1eee2', '#2f6690']);
    expect(makeNote(c, { x: 0, y: 0 }).fix).toBe('magnet');
    expect(dress(c, THEME_LOOK.detective)).toEqual(full);
  });
  it('chalk is white on dark ground and dark on light', () => {
    expect(chalkOn({ kind: 'slate' })).toBe('#f1eee2');
    expect(chalkOn({ kind: 'slate', color: '#f0f0f0' })).toBe('#4a2a20');
    const chalk = dress(full, THEME_LOOK.chalk);
    expect(dress(chalk, { material: { kind: 'cork' } }).threads[0].color).toBe('#4a2a20');
  });
  it('opens a board from before there were themes', () => {
    const { theme: _, line: __, fix: ___, ...old } = full as Board;
    const read = v.parse(boardSchema, old);
    expect(read).toEqual(old);
    expect(lookOf(read)).toEqual({ ...THEME_LOOK.detective, material: old.material });
    expect(lineColor(lookOf(read))).toBe('#c4242c');
  });
  it('reads the last look, and nothing that is not one', () => {
    expect(readLook(JSON.stringify(THEME_LOOK.night))).toEqual(THEME_LOOK.night);
    for (const bad of [null, '', '{}', '{"theme":"x"}', JSON.stringify({ ...THEME_LOOK.night, material: { kind: 'cork', color: 'red' } })]) expect(readLook(bad)).toBeNull();
  });
});

// A small JPEG skeleton: enough structure to check what is kept.
const bytes = (...parts: (number[] | string | Uint8Array)[]) =>
  new Uint8Array(parts.flatMap((p) => (typeof p === 'string' ? [...p].map((c) => c.charCodeAt(0)) : [...p])));
const segment = (marker: number, body: Uint8Array) => bytes([0xff, marker, (body.length + 2) >> 8, (body.length + 2) & 255], body);
function tiff() {
  const d = new Uint8Array(90);
  const w = new DataView(d.buffer);
  d.set(bytes('II'), 0);
  w.setUint16(2, 42, true);
  w.setUint32(4, 8, true);
  w.setUint16(8, 2, true);
  const entry = (at: number, tag: number, type: number, count: number, value: number) => {
    w.setUint16(at, tag, true);
    w.setUint16(at + 2, type, true);
    w.setUint32(at + 4, count, true);
    w.setUint32(at + 8, value, true);
  };
  entry(10, 0x0112, 3, 1, 6);
  entry(22, 0x8769, 4, 1, 40);
  w.setUint16(40, 1, true);
  entry(42, 0x9003, 2, 20, 60);
  d.set(bytes('2025:08:03 19:20:21'), 60);
  return d;
}
const scan = bytes([0xff, 0xda, 0, 2, 1, 2, 0xff, 0, 3, 0xff, 0xd0, 4]);
const jpeg = bytes(
  [0xff, 0xd8], segment(0xe0, bytes('JFIF')), segment(0xe1, bytes('Exif', [0, 0], tiff(), 'GPS-SECRET')), segment(0xe1, bytes('http://ns.adobe XMP-SECRET')),
  segment(0xe2, bytes('ICC_PROFILE', [0, 1, 1], 'colour')), segment(0xfe, bytes('COMMENT')), scan, scan, [0xff, 0xd9], 'TRAILER-SECRET',
);
const str = (d: Uint8Array) => String.fromCharCode(...d);

describe('metadata', () => {
  it('reads date and orientation', () => expect(readExif(jpeg)).toEqual({ orientation: 6, taken: '2025-08-03T19:20:21' }));
  it('cleans a JPEG and keeps picture, colour and orientation', () => {
    const out = stripMetadata(jpeg)!;
    expect(str(jpeg)).toContain('SECRET');
    expect(str(out)).not.toMatch(/SECRET|COMMENT|2025/);
    expect(str(out)).toContain('ICC_PROFILE');
    expect(str(out)).toContain(str(bytes(scan, scan, [0xff, 0xd9])));
    expect(readExif(out)).toEqual({ orientation: 6 });
  });
  it('cleans PNG and WebP', () => {
    const be = (n: number) => [n >>> 24, (n >> 16) & 255, (n >> 8) & 255, n & 255];
    const chunk = (name: string, data: string) => bytes(be(data.length), name, data, [0, 0, 0, 0]);
    const head = bytes([0x89], 'PNG\r\n', [0x1a, 0x0a], chunk('IHDR', 'head'));
    const png = bytes(head, chunk('tEXt', 'SECRET'), chunk('IDAT', 'pixels'), chunk('IEND', ''), 'SECRET');
    expect(str(stripMetadata(png)!)).toBe(str(bytes(head, chunk('IDAT', 'pixels'), chunk('IEND', ''))));
    const le = (n: number) => be(n).reverse();
    const riff = (name: string, data: Uint8Array) => bytes(name, le(data.length), data, data.length % 2 ? [0] : []);
    const body = bytes('WEBP', riff('VP8X', new Uint8Array([0b11100, 0, 0, 0, 0, 0, 0, 0, 0, 0])), riff('VP8 ', bytes('pix')), riff('EXIF', bytes('SECRET')));
    const out = stripMetadata(bytes('RIFF', le(body.length), body))!;
    expect(str(out)).not.toContain('SECRET');
    expect(out[20]).toBe(0b10000);
    expect(new DataView(out.buffer).getUint32(4, true)).toBe(out.length - 8);
  });
  it('keeps which way up a PNG and a WebP go, and nothing else', () => {
    const be = (n: number) => [n >>> 24, (n >> 16) & 255, (n >> 8) & 255, n & 255];
    const chunk = (name: string, data: Uint8Array) => bytes(be(data.length), name, data, [0, 0, 0, 0]);
    // The block of the JPEG: its date and its secrets, and a 6.
    const from = str(jpeg).indexOf('Exif\0\0') + 6;
    const tiff = jpeg.subarray(from, from + ((jpeg[from - 8] << 8) | jpeg[from - 7]) - 8);
    expect(readExif(bytes([0x89], 'PNG\r\n', [0x1a, 0x0a], chunk('eXIf', tiff)))).toEqual({ orientation: 6, taken: '2025-08-03T19:20:21' });
    const png = stripMetadata(bytes([0x89], 'PNG\r\n', [0x1a, 0x0a], chunk('IHDR', bytes('head')), chunk('IDAT', bytes('pixels')), chunk('eXIf', tiff), chunk('IEND', bytes())))!;
    expect(readExif(png)).toEqual({ orientation: 6 });
    expect(str(png)).not.toContain('SECRET');
    const riff = (name: string, data: Uint8Array) => bytes(name, be(data.length).reverse(), data, data.length % 2 ? [0] : []);
    const body = bytes('WEBP', riff('VP8X', new Uint8Array([0b1000, 0, 0, 0, 0, 0, 0, 0, 0, 0])), riff('VP8 ', bytes('pix')), riff('EXIF', tiff));
    const webp = stripMetadata(bytes('RIFF', be(body.length).reverse(), body))!;
    expect(readExif(webp)).toEqual({ orientation: 6 });
    expect(webp[20]).toBe(0b1000);
    expect(str(webp)).not.toContain('SECRET');
  });
  it('leaves for drawing again what does not follow in order', () => {
    const at = str(jpeg).indexOf('COMMENT') + 7;
    expect(stripMetadata(bytes(jpeg.subarray(0, at), [0, 0], jpeg.subarray(at)))).toBeNull();
    // Cut short while the picture was being written: it shows as far as it goes.
    const cut = jpeg.subarray(0, str(jpeg).indexOf('TRAILER') - 6);
    expect(str(stripMetadata(cut)!).endsWith('\xff\xd9')).toBe(true);
  });
  it('survives damaged files', () => {
    for (let n = 0; n < jpeg.length; n++) {
      expect(() => {
        readExif(jpeg.subarray(0, n));
        stripMetadata(jpeg.subarray(0, n));
      }).not.toThrow();
    }
  });
});

describe('.tabula file', () => {
  const b = emptyBoard('Viaje a Ávila');
  const photo = makePhoto(b, { x: 200, y: 200 }, image('pic'));
  const note = makeNote(b, { x: 600, y: 200 }, 'niños «y» ¿más?');
  const board = { ...tie(addPieces(b, [photo, note]), photo.id, note.id)!.board, material: { kind: 'own' as const, image: 'mat', fit: 'cover' as const } };
  const stored: Record<string, StoredImage> = {
    pic: { meta: image('pic', '2025-08-03T19:20:21'), blob: new Blob([jpeg], { type: 'image/jpeg' }) },
    mat: { meta: { ...image('mat'), type: 'image/avif' }, blob: new Blob(['raw']) },
  };
  const options = { get: async (id: string) => stored[id], getSound: async () => undefined, redraw: async () => new Blob(['redrawn'], { type: 'image/png' }) };

  it('goes out and back, cleaned, with new ids', async () => {
    const back = await unpack((await pack(board, { ...options, keepMetadata: false })).file);
    expect(back.board.title).toBe('Viaje a Ávila');
    expect(back.board.id).not.toBe(board.id);
    expect(back.board.pieces[1]).toEqual({ ...note, id: back.board.pieces[1].id });
    expect(back.board.threads[0].a).toBe(back.board.pieces[0].id);
    const [pic, mat] = back.images;
    expect((back.board.pieces[0] as Photo).image).toBe(pic.meta.id);
    expect(back.board.material).toEqual({ kind: 'own', image: mat.meta.id, fit: 'cover' });
    expect(await pic.blob.text()).not.toContain('SECRET');
    expect(pic.meta.taken).toBe('2025-08-03T19:20:21');
    expect([mat.meta.type, await mat.blob.text()]).toEqual(['image/png', 'redrawn']);
  });
  it('keeps the photo as it is when asked', async () => {
    const back = await unpack((await pack(board, { ...options, keepMetadata: true })).file);
    expect(new Uint8Array(await back.images[0].blob.arrayBuffer())).toEqual(jpeg);
  });
  it('takes voices, drawings and ticks along', async () => {
    const meta = { id: 'tape', name: 'Inés.webm', type: 'audio/webm', seconds: 4.2 };
    const list = { ...(makeList(b, { x: 300, y: 300 }) as List), text: 'a\nb', done: [true, false], ink: [{ c: '#c4242c', w: 8, p: [1, 2, 3, 4] }] };
    const from = addPieces(b, [makeVoice(b, { x: 600, y: 300 }, meta, 'Inés'), list]);
    const back = await unpack((await pack(from, { ...options, getSound: async () => ({ meta, blob: new Blob(['hiss']) }), keepMetadata: false })).file);
    const [voice, kept] = back.board.pieces as [Voice, List];
    expect(voice.sound).toBe(back.sounds[0].meta.id);
    expect(voice.sound).not.toBe('tape');
    expect(await back.sounds[0].blob.text()).toBe('hiss');
    expect(kept).toEqual({ ...list, id: kept.id });
  });
  it('goes without what was lost, and says so', async () => {
    const { file, missing } = await pack(board, { ...options, get: async (id) => (id === 'pic' ? undefined : stored[id]), keepMetadata: true });
    expect(missing).toBe(1);
    const back = await unpack(file);
    expect(back.missing).toBe(1);
    expect(back.images).toHaveLength(1);
    expect(back.board.pieces).toHaveLength(2);
    expect((back.board.pieces[0] as Photo).image).not.toBe('pic');
    // One that can be neither cleaned nor drawn again
    const redraw = () => Promise.reject(new Error('damaged'));
    expect((await pack(board, { ...options, redraw, keepMetadata: false })).missing).toBe(1);
  });
  it('takes pictures of any shape, and none that would not open again', async () => {
    const of = (w: number, h: number) => {
      const meta = { ...image('pic'), w, h };
      const from = addPieces(b, [makePhoto(b, { x: 200, y: 200 }, meta)]);
      return pack(from, { ...options, get: async () => ({ meta, blob: stored.pic.blob }), keepMetadata: true });
    };
    expect((await unpack((await of(1, 1500)).file)).images[0].meta.h).toBe(1500);
    expect((await unpack((await of(100000, 1)).file)).images[0].meta.w).toBe(100000);
    await expect(of(100001, 1)).rejects.toThrow();
  });
  it('leaves out dates that do not exist', async () => {
    const dated = (date: string, taken: string) => {
      const from = { ...board, pieces: board.pieces.map((p) => ({ ...p, date })) };
      return pack(from, { ...options, get: async (id) => ({ ...stored[id], meta: { ...stored[id].meta, taken } }), keepMetadata: true }).then(({ file }) => unpack(file));
    };
    const good = await dated('2024-02-29', '2024-02-29T10:00:00');
    expect([good.board.pieces[0].date, good.images[0].meta.taken]).toEqual(['2024-02-29', '2024-02-29T10:00:00']);
    const bad = await dated('2023-02-29', '2024-00-00T10:00:00');
    expect([bad.board.pieces[0].date, bad.images[0].meta.taken]).toEqual([undefined, undefined]);
  });
  it('refuses what it cannot read', async () => {
    const { file } = await pack(board, { ...options, keepMetadata: true });
    const swap = async (from: string, to: string) => {
      const entries = await unzip(file);
      const json = await (await entries.get('tabula.json')!()).text();
      expect(json).toContain(from);
      const rest = [...entries].filter(([n]) => n !== 'tabula.json').map(async ([name, get]) => ({ name, input: await get() }));
      return downloadZip([{ name: 'tabula.json', input: json.replace(from, to) }, ...(await Promise.all(rest))]).blob();
    };
    const why = async (f: Blob) => unpack(f).then(() => 'opened', (e: OpenError) => e.reason);
    expect(await why(await swap('"title"', '"title"'))).toBe('opened');
    // From before there were voices
    expect(await why(await swap('"version":3', '"version":2'))).toBe('opened');
    expect(await why(await swap('"version":3', '"version":4'))).toBe('opened');
    expect(await why(await swap('"version":3', '"version":5'))).toBe('newer');
    expect(await why(await swap(photo.id, 'someone-else'))).toBe('broken');
    expect(await why(await swap('images/pic.jpg', '../pic.jpg'))).toBe('broken');
    expect(await why(new Blob(['hello']))).toBe('broken');
    expect(await why(file.slice(0, file.size - 40))).toBe('broken');
  });
});
