import { crc32 } from 'node:zlib';
import { expect, type Locator, type Page } from '@playwright/test';

export interface Picture { name: string; mimeType: string; buffer: Buffer }

/** A real JPEG or PNG, drawn by the browser itself. With `taken`, a JPEG also carries that date and a place. */
export async function picture(page: Page, name: string, w = 640, h = 480, color = '#357', taken?: string): Promise<Picture> {
  const mimeType = name.endsWith('.png') ? 'image/png' : 'image/jpeg';
  const base64 = await page.evaluate(([w, h, color, type]) => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const x = c.getContext('2d')!;
    x.fillStyle = color;
    x.fillRect(0, 0, w, h);
    x.fillStyle = '#fff';
    x.fillRect(w * 0.1, h * 0.1, w * 0.2, h * 0.2);
    return c.toDataURL(type, 0.9).split(',')[1];
  }, [w, h, color, mimeType] as const);
  const data = Buffer.from(base64, 'base64');
  return { name, mimeType, buffer: taken ? withExif(data, taken) : data };
}

/** Puts an EXIF block with a date and a GPS mark after the start of the JPEG. */
function withExif(jpeg: Buffer, taken: string): Buffer {
  const tiff = Buffer.alloc(94);
  tiff.write('II*\0', 0, 'latin1');
  tiff.writeUInt32LE(8, 4);
  const entry = (at: number, tag: number, type: number, n: number, value: number) => {
    tiff.writeUInt16LE(tag, at);
    tiff.writeUInt16LE(type, at + 2);
    tiff.writeUInt32LE(n, at + 4);
    tiff.writeUInt32LE(value, at + 8);
  };
  tiff.writeUInt16LE(2, 8);
  entry(10, 0x8769, 4, 1, 38);
  entry(22, 0x8825, 4, 1, 76);
  tiff.writeUInt16LE(1, 38);
  entry(40, 0x9003, 2, 20, 56);
  tiff.write(`${taken.replace(/-/g, ':')} 10:00:00\0`, 56, 'latin1');
  tiff.writeUInt16LE(1, 76);
  entry(78, 1, 2, 2, 0x4e); // "N", the reference of the latitude
  const body = Buffer.concat([Buffer.from('Exif\0\0', 'latin1'), tiff]);
  const head = Buffer.from([0xff, 0xe1, 0, 0]);
  head.writeUInt16BE(body.length + 2, 2);
  return Buffer.concat([jpeg.subarray(0, 2), head, body, jpeg.subarray(2)]);
}

/** The same JPEG with loose bytes between two parts of its head. Browsers skip them. */
export function stray(p: Picture): Picture {
  const after = 4 + p.buffer.readUInt16BE(4);
  return { ...p, buffer: Buffer.concat([p.buffer.subarray(0, after), Buffer.from([0, 0, 0, 0]), p.buffer.subarray(after)]) };
}

/** A PNG of 300 by 200, and a mark in its metadata that says it goes on its side. */
export async function turned(page: Page): Promise<Picture> {
  const plain = await picture(page, 'girada.png', 300, 200);
  const tiff = Buffer.from([0x4d, 0x4d, 0, 42, 0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, 6, 0, 0, 0, 0, 0, 0]);
  const chunk = Buffer.concat([Buffer.alloc(4), Buffer.from('eXIf'), tiff, Buffer.alloc(4)]);
  chunk.writeUInt32BE(tiff.length, 0);
  chunk.writeUInt32BE(crc32(chunk.subarray(4, -4)), chunk.length - 4);
  // After the header, which is always 33 bytes with the signature.
  return { ...plain, buffer: Buffer.concat([plain.buffer.subarray(0, 33), chunk, plain.buffer.subarray(33)]) };
}

export async function newBoard(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Tablero nuevo' }).click();
  await expect(page.locator('.board')).toBeVisible();
}

export const press = (page: Page, name: string) => page.locator('#tray').getByRole('button', { name, exact: true }).click();
export const tool = (page: Page, name: string) => page.locator('.tools').getByRole('button', { name, exact: true });

/** A note with its text, its middle moved to that place on screen. */
export async function note(page: Page, text: string, x: number, y: number): Promise<Locator> {
  await press(page, 'Nota');
  for (const [i, line] of text.split('\n').entries()) {
    if (i) await page.keyboard.press('Enter');
    await page.keyboard.type(line);
  }
  await page.keyboard.press('Escape');
  const el = page.locator('.piece.note', { hasText: text.split('\n')[0] });
  await drag(page, el, x, y);
  return el;
}

export const center = async (el: Locator) => {
  const b = (await el.boundingBox())!;
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
};

/** Drags the middle of a piece to a place on screen. */
export async function drag(page: Page, el: Locator, x: number, y: number) {
  const from = await center(el);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move((from.x + x) / 2, (from.y + y) / 2, { steps: 4 });
  await page.mouse.move(x, y, { steps: 4 });
  await page.mouse.up();
}

interface Saved { title: string; w: number; h: number; material: { kind: string }; pieces: Record<string, unknown>[]; threads: Record<string, unknown>[] }

/** The board as it is on disk, once saved. */
export const saved = (page: Page): Promise<Saved> => page.evaluate(async () => {
  await new Promise((ok) => setTimeout(ok, 700));
  const d = await new Promise<IDBDatabase>((ok, no) => {
    const r = indexedDB.open('tabula');
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  });
  const all = await new Promise<{ id: string; board: Saved }[]>((ok) => {
    const r = d.transaction('boards').objectStore('boards').getAll();
    r.onsuccess = () => ok(r.result);
  });
  d.close();
  return (all.find((r) => location.hash.includes(r.id)) ?? all[0]).board;
});
