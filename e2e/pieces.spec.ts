import { writeFileSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { center, drag, newBoard, note, picture, press, saved, tool } from './helpers.ts';

let errors: string[];
test.beforeEach(({ page }) => {
  errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('2152398850')) errors.push(m.text()); });
});
test.afterEach(() => expect(errors).toEqual([]));

interface Stroke { c: string; w: number; soft?: boolean; p: number[] }
type Full = Awaited<ReturnType<typeof saved>> & { ink?: Stroke[] };
const now = (page: Page) => saved(page) as Promise<Full>;
const inkOf = (p: Record<string, unknown>) => (p.ink ?? []) as Stroke[];

const from = async (page: Page, menu: string, name: string) => {
  await press(page, menu);
  await page.locator('#tray').getByRole('button', { name, exact: true }).last().click();
};
const scribble = async (page: Page, points: readonly (readonly [number, number])[]) => {
  await page.mouse.move(...points[0]);
  await page.mouse.down();
  for (const p of points.slice(1)) await page.mouse.move(...p, { steps: 6 });
  await page.mouse.up();
};
const pencil = (page: Page, name: string) => page.locator('.pencils').getByRole('button', { name, exact: true }).click();
const wav = (seconds: number): Buffer => {
  const b = Buffer.alloc(44 + 8000 * seconds, 128);
  b.write('RIFF', 0, 'latin1');
  b.writeUInt32LE(b.length - 8, 4);
  b.write('WAVEfmt ', 8, 'latin1');
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(8000, 24);
  b.writeUInt32LE(8000, 28);
  b.writeUInt16LE(1, 32);
  b.writeUInt16LE(8, 34);
  b.write('data', 36, 'latin1');
  b.writeUInt32LE(b.length - 44, 40);
  return b;
};
const photoOn = async (page: Page): Promise<Locator> => {
  await page.locator('[data-pick=photos]').setInputFiles([await picture(page, 'a.jpg')]);
  await expect(page.locator('.piece.photo img')).toBeVisible();
  return page.locator('.piece.photo');
};

test('drawing: each stroke stays on what it went over, goes with it, and is rubbed out', async ({ page }) => {
  await newBoard(page);
  const n = await note(page, 'papel', 500, 350);
  const box = (await n.boundingBox())!;
  const y = box.y + box.height / 2;
  await page.keyboard.press('Escape');
  await page.keyboard.press('d');
  await expect(page.locator('.pencils')).toBeVisible();
  await scribble(page, [[box.x - 60, y], [box.x + box.width + 60, y]]);
  let b = await now(page);
  expect(b.pieces).toHaveLength(1);
  expect(b.ink).toHaveLength(2);
  expect(inkOf(b.pieces[0])).toHaveLength(1);
  // It was not dragged
  expect(Math.abs((await n.boundingBox())!.x - box.x)).toBeLessThan(1);

  await pencil(page, 'Goma');
  await scribble(page, [[box.x + box.width / 2, y - 3], [box.x + box.width / 2, y + 3]]);
  b = await now(page);
  expect(inkOf(b.pieces[0])).toHaveLength(0);
  expect(b.ink).toHaveLength(2);
  await page.keyboard.press('Control+z');
  expect(inkOf((await now(page)).pieces[0])).toHaveLength(1);

  await page.keyboard.press('Escape');
  await expect(page.locator('.pencils')).toHaveCount(0);
  const before = (await n.locator('.drawn').boundingBox())!;
  await drag(page, n, 800, 450);
  expect((await n.locator('.drawn').boundingBox())!.x - before.x).toBeGreaterThan(200);
});

test('the highlighter lets the writing through, and each pencil keeps its colour', async ({ page }) => {
  await newBoard(page);
  const n = await note(page, 'subrayado', 500, 350);
  await page.keyboard.press('Escape');
  await press(page, 'Dibujar');
  await pencil(page, 'Subrayador');
  const c = await center(n);
  await scribble(page, [[c.x - 40, c.y], [c.x + 40, c.y]]);
  const [s] = inkOf((await now(page)).pieces[0]);
  expect(s).toMatchObject({ soft: true, c: '#ffe14d' });
  expect(s.w).toBeGreaterThanOrEqual(26);
  expect(await n.locator('.drawn').evaluate((e) => getComputedStyle(e).mixBlendMode)).toBe('multiply');
});

test('a circle on a photo grows with the photo', async ({ page }) => {
  await newBoard(page);
  const p = await photoOn(page);
  await page.keyboard.press('Escape');
  await press(page, 'Dibujar');
  const c = await center(p);
  await scribble(page, [[c.x - 30, c.y], [c.x, c.y - 30], [c.x + 30, c.y], [c.x, c.y + 30], [c.x - 30, c.y]]);
  await page.keyboard.press('Escape');
  const share = async () => {
    const [ring, whole] = await Promise.all([p.locator('.drawn path').boundingBox(), p.boundingBox()]);
    return ring!.width / whole!.width;
  };
  const was = await share();
  await p.click();
  const grip = await center(page.locator('[data-handle=right]'));
  await page.mouse.move(grip.x, grip.y);
  await page.mouse.down();
  await page.mouse.move(grip.x + 90, grip.y + 70, { steps: 6 });
  // Still pulling: it already grows
  await expect.poll(async () => Math.abs((await share()) - was)).toBeLessThan(0.02);
  await page.mouse.up();
  await expect.poll(async () => Math.abs((await share()) - was)).toBeLessThan(0.02);
});

test('a napkin is there to be drawn on, and lined paper to be written on', async ({ page }) => {
  await newBoard(page);
  await from(page, 'Papel', 'Servilleta');
  await expect(page.locator('.pencils')).toBeVisible();
  await expect(page.locator('.piece.sheet.napkin')).toBeVisible();
  await page.keyboard.press('Escape');
  await from(page, 'Papel', 'Rayado');
  await page.keyboard.type('Querida Inés:');
  await page.keyboard.press('Escape');
  await expect(page.locator('.piece.sheet.lines .words')).toHaveText('Querida Inés:');
  expect((await now(page)).pieces.map((p) => p.paper)).toEqual(['napkin', 'lines']);
});

test('a list is written, ticked, and keeps its ticks when it changes', async ({ page }) => {
  await newBoard(page);
  await from(page, 'Papel', 'Lista');
  await page.keyboard.type('Por hacer');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Llamar');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Revelar');
  await page.keyboard.press('Escape');
  await page.getByRole('checkbox', { name: 'Revelar' }).click();
  await expect(page.getByRole('checkbox', { name: 'Revelar' })).toBeChecked();
  expect((await now(page)).pieces[0]).toMatchObject({ title: 'Por hacer', text: 'Llamar\nRevelar', done: [false, true] });
  await page.locator('.piece.list').dblclick({ position: { x: 100, y: 12 } });
  const lines = page.locator('.piece.list .write').last();
  await lines.click({ position: { x: 60, y: 12 } });
  await page.keyboard.press('Home');
  await page.keyboard.type('Antes');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Escape');
  expect((await now(page)).pieces[0]).toMatchObject({ text: 'Antes\nLlamar\nRevelar', done: [false, false, true] });
  await page.getByRole('checkbox', { name: 'Revelar' }).focus();
  await page.keyboard.press('Space');
  await expect(page.getByRole('checkbox', { name: 'Revelar' })).not.toBeChecked();
});

test('a person has a face, a name and something about them', async ({ page }) => {
  await newBoard(page);
  await from(page, 'Papel', 'Persona');
  await page.keyboard.type('Inés Robledo');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Farera');
  await page.keyboard.press('Escape');
  const p = page.locator('.piece.person');
  await expect(p.locator('.face svg')).toBeVisible();
  await page.locator('.pick-face input').setInputFiles([await picture(page, 'ines.jpg')]);
  await expect(p.locator('.face img')).toBeVisible();
  expect((await now(page)).pieces[0]).toMatchObject({ title: 'Inés Robledo', text: 'Farera' });
  await page.reload();
  await expect(p.locator('.face img')).toBeVisible();
});

test('a stamp falls on what is chosen, and goes with it', async ({ page }) => {
  await newBoard(page);
  const p = await photoOn(page);
  await p.click();
  await from(page, 'Sello', 'Resuelto');
  const stamp = page.locator('.piece.stamp');
  await expect(stamp).toHaveText('Resuelto');
  const [a, b] = [await center(stamp), (await p.boundingBox())!];
  expect(a.x > b.x && a.x < b.x + b.width && a.y > b.y && a.y < b.y + b.height).toBe(true);
  await page.keyboard.press('Escape');
  // By a corner of the photo: the stamp is in its middle.
  await page.mouse.move(b.x + 14, b.y + 40);
  await page.mouse.down();
  await page.mouse.move(b.x - 136, b.y + 40, { steps: 6 });
  await page.mouse.up();
  expect(Math.abs((await center(stamp)).x - a.x + 150)).toBeLessThan(4);
  await from(page, 'Sello', 'Interrogación');
  await expect(page.locator('.piece.sticker')).toBeVisible();
  // Taking the photo off takes what is stuck on it; putting it back, too.
  await p.click({ position: { x: 14, y: 40 } });
  await page.keyboard.press('Delete');
  await expect(stamp).toHaveCount(0);
  await page.keyboard.press('Control+z');
  await expect(stamp).toHaveCount(1);
});

test('a voice is recorded, heard, and goes in the file', async ({ page }, info) => {
  await newBoard(page);
  await from(page, 'Voz', 'Grabar');
  await expect(page.locator('.recording')).toBeVisible();
  await page.waitForTimeout(1300);
  await page.getByRole('button', { name: 'Terminar' }).click();
  const v = page.locator('.piece.voice');
  await expect(v).toBeVisible();
  await expect(v.locator('.length')).toHaveText('0:01');
  await v.getByRole('button', { name: 'Escuchar' }).click();
  await expect(v.getByRole('button', { name: 'Parar' })).toBeVisible();
  await expect(v.getByRole('button', { name: 'Escuchar' })).toBeVisible({ timeout: 10000 });

  await page.getByRole('button', { name: 'Exportar' }).click();
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /^Archivo|^Tablero/ }).click()]);
  const path = info.outputPath('voz.tabula');
  await file.saveAs(path);
  await page.goto('/#/');
  await page.locator('input[type=file][accept*=tabula]').setInputFiles(path);
  await expect(v).toBeVisible();
  await v.getByRole('button', { name: 'Escuchar' }).click();
  await expect(v.getByRole('button', { name: 'Parar' })).toBeVisible();
});

test('a recording thrown away leaves nothing', async ({ page }) => {
  await newBoard(page);
  await from(page, 'Voz', 'Grabar');
  await expect(page.locator('.recording')).toBeVisible();
  await page.locator('.recording').getByRole('button', { name: 'Cancelar' }).click();
  await expect(page.locator('.recording')).toHaveCount(0);
  await expect(page.locator('.piece')).toHaveCount(0);
});

test('a sound file becomes a tape, and one that is not is reported', async ({ page }, info) => {
  await newBoard(page);
  const path = info.outputPath('Entrevista.wav');
  writeFileSync(path, wav(3));
  await page.locator('[data-pick=sounds]').setInputFiles(path);
  await expect(page.locator('.piece.voice .words')).toHaveText('Entrevista');
  await expect(page.locator('.piece.voice .length')).toHaveText('0:03');
  await page.locator('[data-pick=sounds]').setInputFiles({ name: 'roto.mp3', mimeType: 'audio/mpeg', buffer: Buffer.from('nada') });
  await expect(page.getByText('no puede abrir roto.mp3')).toBeVisible();
  await expect(page.locator('.piece')).toHaveCount(1);
});

test('a thread is dashed, pulled tight and given an arrow', async ({ page }) => {
  await newBoard(page);
  const a = await note(page, 'uno', 300, 250);
  const b = await note(page, 'dos', 900, 250);
  await page.keyboard.press('Escape');
  await press(page, 'Hilo');
  await a.click();
  await b.click();
  await tool(page, 'Trazo').click();
  await page.getByLabel('A trazos: sin confirmar').check();
  await page.getByLabel('Tenso').check();
  await page.getByRole('button', { name: 'Hacia Nota: dos' }).click();
  const [t] = (await now(page)).threads;
  const [, second] = (await now(page)).pieces;
  expect(t).toMatchObject({ dashed: true, tight: true, arrow: t.b === second.id ? 'b' : 'a' });
  await page.getByRole('button', { name: 'Sin flecha' }).click();
  expect((await now(page)).threads[0].arrow).toBeUndefined();
});

for (const [name, look] of [
  ['Pizarra blanca', { theme: 'white', material: { kind: 'white' }, line: 'marker', fix: 'magnet' }],
  ['Estudio', { theme: 'studio', material: { kind: 'wall' }, line: 'fine', fix: 'tape' }],
  ['Viaje', { theme: 'travel', material: { kind: 'map' }, line: 'twine', fix: 'peg' }],
] as const) {
  test(`theme: ${name}`, async ({ page }) => {
    await newBoard(page);
    await note(page, 'algo', 500, 300);
    await page.getByRole('button', { name: 'Tema', exact: true }).click();
    await page.getByRole('button', { name, exact: true }).click();
    expect(await now(page)).toMatchObject({ ...look, pieces: [{ fix: look.fix }] });
    const seen = await new AxeBuilder({ page }).analyze();
    expect(seen.violations.map((v) => [v.id, v.nodes.map((n) => n.target)])).toEqual([]);
    await page.keyboard.press('Escape');
    await from(page, 'Papel', 'Lista');
    await page.keyboard.type('Lista');
    await page.keyboard.press('Enter');
    await page.keyboard.type('una cosa');
    await page.keyboard.press('Escape');
    await from(page, 'Papel', 'Persona');
    await page.keyboard.type('Inés');
    await page.keyboard.press('Escape');
    await from(page, 'Sello', 'Urgente');
    await press(page, 'Dibujar');
    const all = await new AxeBuilder({ page }).analyze();
    expect(all.violations.map((v) => [v.id, v.nodes.map((n) => n.target)])).toEqual([]);
  });
}

test('the menus of the shelf have no accessibility faults', async ({ page }) => {
  await newBoard(page);
  for (const menu of ['Papel', 'Sello', 'Voz']) {
    await press(page, menu);
    const seen = await new AxeBuilder({ page }).analyze();
    expect(seen.violations.map((v) => [v.id, v.nodes.map((n) => n.target)])).toEqual([]);
    await page.keyboard.press('Escape');
  }
});

test('the boards of the version before are still there, once its tabs are closed', async ({ page, context }) => {
  // Something of the same site that is not the app, to make the database as that version left it.
  const old = await context.newPage();
  await context.route('**/before', (route) => route.fulfill({ contentType: 'text/html', body: '<title>before</title>' }));
  await old.goto('/before');
  await old.evaluate(() => new Promise<void>((ok) => {
    const r = indexedDB.open('tabula', 1);
    r.onupgradeneeded = () => { for (const name of ['boards', 'images', 'materials']) r.result.createObjectStore(name, { keyPath: 'id' }); };
    r.onsuccess = () => {
      const board = {
        id: 'old', title: 'De antes', w: 1800, h: 1050, theme: 'chalk', material: { kind: 'slate' }, line: 'chalk', fix: 'magnet', threads: [],
        pieces: [{ id: 'n', type: 'note', text: 'sigo aquí', color: '#f5d65b', x: 500, y: 300, w: 220, r: 0, at: 0.5, z: 1, fix: 'magnet' }],
      };
      const tx = r.result.transaction('boards', 'readwrite');
      tx.objectStore('boards').put({ id: 'old', board, created: 1, modified: 1 });
      // It stays open, as in a tab that nobody closed.
      tx.oncomplete = () => ok();
    };
  }));
  await page.goto('/');
  await expect(page.getByText('Cierra las otras pestañas de Tabula')).toBeVisible();
  await old.close();
  await page.getByText('De antes').first().click();
  await expect(page.locator('.piece.note')).toHaveText('sigo aquí');
  await page.keyboard.press('d');
  await scribble(page, [[500, 600], [700, 600]]);
  expect((await now(page)).ink).toHaveLength(1);
});
