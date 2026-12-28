import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { center, drag, newBoard, note, picture, press, saved, tool } from './helpers.ts';

let errors: string[];
test.beforeEach(({ page }) => {
  errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  // 2152398850 is a load that a reload cut short, not a fault.
  page.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('2152398850')) errors.push(m.text()); });
});
test.afterEach(() => expect(errors).toEqual([]));

test('a note is written, moved, undone and kept', async ({ page }) => {
  await newBoard(page);
  const el = await note(page, 'Señal en el muelle\nsegunda línea', 400, 300);
  const at = await center(el);
  expect(Math.abs(at.x - 400)).toBeLessThan(6);
  expect(Math.abs(at.y - 300)).toBeLessThan(6);
  expect((await saved(page)).pieces.map((p) => p.text)).toEqual(['Señal en el muelle\nsegunda línea']);
  await page.keyboard.press('Control+z');
  expect(Math.abs((await center(el)).x - 400)).toBeGreaterThan(50);
  await page.keyboard.press('Control+y');
  expect(Math.abs((await center(el)).x - 400)).toBeLessThan(6);
  await page.reload();
  await expect(el.locator('.words')).toHaveText('Señal en el muelle\nsegunda línea');
  expect((await saved(page)).pieces).toHaveLength(1);
});

test('two pieces are joined, and the thread is chosen by touching it', async ({ page }) => {
  await newBoard(page);
  const a = await note(page, 'uno', 300, 250);
  const b = await note(page, 'dos', 900, 250);
  await page.keyboard.press('Escape');
  await press(page, 'Hilo');
  await a.click();
  await b.click();
  await page.getByPlaceholder('Etiqueta').fill('vio a');
  expect((await saved(page)).threads).toMatchObject([{ label: 'vio a', color: '#c4242c' }]);
  await expect(page.locator('.tag')).toHaveText('vio a');
  await page.waitForTimeout(1500);
  const tag = (await page.locator('.tag span').boundingBox())!;
  await page.mouse.click(1100, 520);
  await expect(page.locator('.tools')).toHaveCount(0);
  await page.mouse.click(tag.x + tag.width / 2 + 40, tag.y - 2);
  await expect(page.getByPlaceholder('Etiqueta')).toHaveValue('vio a');
  await tool(page, 'Quitar').click();
  expect((await saved(page)).threads).toHaveLength(0);
  await page.keyboard.press('Control+z');
  expect((await saved(page)).threads).toHaveLength(1);
  // Taking a piece off takes its threads too.
  await a.click();
  await page.keyboard.press('Delete');
  const now = await saved(page);
  expect(now.pieces).toHaveLength(1);
  expect(now.threads).toHaveLength(0);
});

test('a zone carries what lies on it', async ({ page }) => {
  await newBoard(page);
  await press(page, 'Zona');
  await page.keyboard.type('Muelle');
  await page.keyboard.press('Escape');
  const box = (await page.locator('.piece.zone').boundingBox())!;
  const n = await note(page, 'dentro', box.x + box.width / 2, box.y + box.height * 0.6);
  const before = await center(n);
  await page.mouse.move(box.x + 12, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + 132, box.y + box.height / 2 - 40, { steps: 5 });
  await page.mouse.up();
  const after = await center(n);
  expect(Math.round(after.x - before.x)).toBe(120);
  expect(Math.round(after.y - before.y)).toBe(-40);
});

test('size, turn and pin are changed by their handles', async ({ page }) => {
  await newBoard(page);
  const n = await note(page, 'asas', 600, 300);
  await n.click();
  interface Hung { w: number; r: number; at: number }
  const now = async () => (await saved(page)).pieces[0] as unknown as Hung;
  const before = await now();
  const pull = async (handle: string, dx: number) => {
    const h = await center(page.locator(`[data-handle=${handle}]`));
    await page.mouse.move(h.x, h.y);
    await page.mouse.down();
    await page.mouse.move(h.x + dx, h.y, { steps: 5 });
    await page.mouse.up();
  };
  await pull('right', 60);
  expect((await now()).w).toBeGreaterThan(before.w + 40);
  const place = await center(n);
  await pull('pin', -40);
  const pinned = await now();
  expect(pinned.at).toBeLessThan(0.45);
  // The piece stays where it was: only the pin moves.
  expect(Math.abs((await center(n)).x - place.x)).toBeLessThan(3);
  await pull('turn', -80);
  expect((await now()).r).toBeGreaterThan(pinned.r + 10);
});

test('several are chosen with an area, and duplicated', async ({ page }) => {
  await newBoard(page);
  await note(page, 'uno', 300, 250);
  await note(page, 'dos', 560, 250);
  await page.mouse.click(1050, 560);
  await page.keyboard.down('Shift');
  await page.mouse.move(200, 100);
  await page.mouse.down();
  await page.mouse.move(700, 420, { steps: 5 });
  await page.mouse.up();
  await page.keyboard.up('Shift');
  await expect(page.locator('.piece.chosen')).toHaveCount(2);
  await page.keyboard.press('Control+d');
  await expect(page.locator('.piece')).toHaveCount(4);
  await expect(page.locator('.piece.chosen')).toHaveCount(2);
});

test('photos come in by date and are seen large', async ({ page }) => {
  await newBoard(page);
  await page.locator('[data-pick=photos]').setInputFiles([
    await picture(page, 'b.jpg', 1600, 1200, '#a33', '2024-05-02'), await picture(page, 'a.jpg', 1200, 1600, '#3a3', '2024-05-01'),
    await picture(page, 'c.png', 300, 300, '#33a'), await picture(page, 'd.jpg', 640, 480),
  ]);
  await expect(page.locator('.piece.photo')).toHaveCount(4);
  await expect(page.getByText('4 fotos en el tablón')).toBeVisible();
  await page.locator('.piece.photo').nth(1).click({ modifiers: [] });
  await tool(page, 'Ver').click();
  const view = page.getByRole('dialog');
  await expect(view.getByText('2 de 4')).toBeVisible();
  await expect(view.getByText('2 de mayo de 2024')).toBeVisible();
  await page.keyboard.press('ArrowLeft');
  await expect(view.getByText('1 de mayo de 2024')).toBeVisible();
  await expect.poll(() => view.locator('img').evaluate((i: HTMLImageElement) => i.naturalWidth)).toBe(1200);
  await page.keyboard.press('Escape');
  await expect(view).toHaveCount(0);
});

test('a folder is laid out by date, and the board grows', async ({ page }, info) => {
  await newBoard(page);
  const dir = info.outputPath('viaje');
  mkdirSync(`${dir}/dentro`, { recursive: true });
  // Named against the order of their dates.
  for (let i = 0; i < 24; i++) {
    const p = await picture(page, `${String(99 - i)}.jpg`, 480, 640, '#357', `2024-05-${String(i + 1).padStart(2, '0')}`);
    writeFileSync(`${dir}/${i % 2 ? 'dentro/' : ''}${p.name}`, p.buffer);
  }
  writeFileSync(`${dir}/notas.txt`, 'no es una foto');
  await page.locator('[data-pick=folder]').setInputFiles(dir);
  await expect(page.locator('.piece.photo')).toHaveCount(24);
  const b = await saved(page);
  expect(b.h).toBeGreaterThan(1050);
  const names = await page.evaluate(async () => {
    const d = await new Promise<IDBDatabase>((ok) => { const r = indexedDB.open('tabula'); r.onsuccess = () => ok(r.result); });
    const all = await new Promise<{ id: string; meta: { name: string } }[]>((ok) => { const r = d.transaction('images').objectStore('images').getAll(); r.onsuccess = () => ok(r.result); });
    d.close();
    return Object.fromEntries(all.map((r) => [r.id, r.meta.name]));
  });
  const rows = [...b.pieces].sort((p, q) => (Math.abs(Number(p.y) - Number(q.y)) > 100 ? Number(p.y) - Number(q.y) : Number(p.x) - Number(q.x)));
  expect(rows.map((p) => names[String(p.image)])).toEqual(Array.from({ length: 24 }, (_, i) => `${99 - i}.jpg`));
});

test('a file the browser cannot read is reported', async ({ page }) => {
  await newBoard(page);
  await page.locator('[data-pick=photos]').setInputFiles({ name: 'rota.heic', mimeType: 'image/heic', buffer: Buffer.from('nada') });
  await expect(page.getByText('Este navegador no puede abrir rota.heic')).toBeVisible();
  await expect(page.locator('.piece')).toHaveCount(0);
});

test('a photo is cropped, and whole again', async ({ page }) => {
  await newBoard(page);
  await page.locator('[data-pick=photos]').setInputFiles(await picture(page, 'a.png'));
  await tool(page, 'Más').click();
  await page.getByRole('button', { name: 'Recortar', exact: true }).click();
  const box = (await page.locator('.whole').boundingBox())!;
  const h = await center(page.getByRole('button', { name: 'Esquina inferior derecha' }));
  await page.mouse.move(h.x, h.y);
  await page.mouse.down();
  await page.mouse.move(h.x - box.width / 2, h.y - box.height / 4, { steps: 4 });
  await page.mouse.up();
  await page.getByRole('button', { name: 'Aplicar' }).click();
  const { crop } = (await saved(page)).pieces[0] as unknown as { crop: { w: number; h: number } };
  expect(crop.w).toBeCloseTo(0.5, 2);
  expect(crop.h).toBeCloseTo(0.75, 2);
  await tool(page, 'Más').click();
  await page.getByRole('button', { name: 'Recortar', exact: true }).click();
  await page.getByRole('button', { name: 'Foto entera' }).click();
  await page.getByRole('button', { name: 'Aplicar' }).click();
  expect((await saved(page)).pieces[0].crop).toBeUndefined();
});

test('material, own material and size', async ({ page }) => {
  await newBoard(page);
  await page.getByRole('button', { name: 'Tema', exact: true }).click();
  await page.locator('.panel').getByRole('button', { name: 'Papel' }).click();
  expect((await saved(page)).material.kind).toBe('paper');
  await page.locator('.add input').setInputFiles(await picture(page, 'madera.png', 200, 200, '#642'));
  await page.getByRole('button', { name: 'Se repite' }).click();
  expect((await saved(page)).material).toMatchObject({ kind: 'own', fit: 'tile' });
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Tamaño', exact: true }).click();
  await page.getByLabel('Ancho').fill('2600');
  await page.getByLabel('Alto').focus();
  expect((await saved(page)).w).toBe(2600);
});

test('link, date and list', async ({ page }) => {
  await newBoard(page);
  const n = await note(page, 'Camión rojo', 500, 300);
  await n.click();
  await tool(page, 'Más').click();
  await page.getByLabel('Enlace').fill('javascript:alert(1)');
  await expect(page.getByText('No es una dirección válida')).toBeVisible();
  await page.getByLabel('Enlace').fill('https://example.com/a');
  await page.getByLabel('Enlace').press('Enter');
  await page.getByLabel('Fecha').fill('2024-05-03');
  await page.keyboard.press('Escape');
  expect((await saved(page)).pieces[0]).toMatchObject({ link: 'https://example.com/a', date: '2024-05-03' });
  await expect(n.locator('time')).toHaveText('3 may 2024');
  await page.getByRole('button', { name: 'Buscar' }).click();
  await page.keyboard.type('camion');
  const list = page.getByRole('complementary');
  await expect(list.getByText('1 pieza')).toBeVisible();
  await list.getByRole('button', { name: 'Nota: Camión rojo' }).click();
  await expect(n).toBeFocused();
});

test('everything can be done with the keyboard', async ({ page }) => {
  await newBoard(page);
  await note(page, 'uno', 350, 250);
  await note(page, 'dos', 800, 250);
  const [one, two] = [page.locator('.piece').nth(0), page.locator('.piece').nth(1)];
  await two.focus();
  await page.keyboard.press('Shift+Tab');
  await expect(one).toBeFocused();
  await expect(one).toHaveAttribute('aria-label', 'Nota: uno');
  const x = (await saved(page)).pieces[0].x as number;
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Shift+ArrowRight');
  expect((await saved(page)).pieces[0].x).toBeCloseTo(x + 60, 5);
  await page.keyboard.press('m');
  // The focus goes there on the next frame: pressed sooner, the key would land on another button
  await expect(page.locator('.tools :focus')).toHaveCount(1);
  await page.locator('.tools').getByRole('button', { name: 'Hilo' }).press('Enter');
  await two.focus();
  await page.keyboard.press('Enter');
  expect((await saved(page)).threads).toHaveLength(1);
  await expect(one).toHaveAttribute('aria-description', /Unida a: Nota: dos/);
  await two.focus();
  await page.keyboard.press('Enter');
  await page.keyboard.type('!');
  await page.keyboard.press('Escape');
  await expect(two).toBeFocused();
  expect((await saved(page)).pieces[1].text).toBe('dos!');
  await page.keyboard.press('Delete');
  expect((await saved(page)).pieces).toHaveLength(1);
});

test('several are chosen with the keyboard', async ({ page }) => {
  await newBoard(page);
  await note(page, 'uno', 300, 250);
  await note(page, 'dos', 600, 250);
  await note(page, 'tres', 900, 250);
  const n = page.locator('.piece');
  await n.nth(0).focus();
  await page.keyboard.press('m');
  await expect(page.locator('.tools :focus')).toHaveCount(1);
  await tool(page, 'Más').press('Enter');
  await page.getByRole('button', { name: 'Elegir varias' }).press('Enter');
  await n.nth(1).focus();
  await expect(page.locator('.piece.chosen')).toHaveText(['uno']);
  await n.nth(2).focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('.piece.chosen')).toHaveText(['uno', 'tres']);
  const before = (await saved(page)).pieces.map((p) => p.x as number);
  await page.keyboard.press('ArrowRight');
  expect((await saved(page)).pieces.map((p, i) => Math.round((p.x as number) - before[i]))).toEqual([10, 0, 10]);
  await page.keyboard.press('Escape');
  await expect(page.locator('.hint')).toHaveCount(0);
  await expect(page.locator('.piece.chosen')).toHaveCount(2);
});

test('what is being written is kept if the page goes away, and undoes at once', async ({ page }) => {
  await newBoard(page);
  await press(page, 'Nota');
  await page.keyboard.type('a medias');
  // Longer than changes in quick succession take to become separate steps
  await page.waitForTimeout(1500);
  await page.keyboard.type(' y sigue');
  expect((await saved(page)).pieces[0].text).toBe('a medias y sigue');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Control+z');
  expect((await saved(page)).pieces[0].text).toBe('');
  await page.keyboard.press('Control+Shift+z');
  expect((await saved(page)).pieces[0].text).toBe('a medias y sigue');

  // Written again: a step of its own
  await page.keyboard.press('Enter');
  await page.keyboard.type('!');
  await page.waitForTimeout(800);
  await page.reload();
  await expect(page.locator('.piece')).toHaveText('a medias y sigue!');
});

test('text pasted from elsewhere becomes a note', async ({ page }) => {
  await newBoard(page);
  await page.evaluate(() => {
    const clipboardData = new DataTransfer();
    clipboardData.setData('text/plain', 'https://www.example.com/noticia');
    const e = new ClipboardEvent('paste', { clipboardData, bubbles: true });
    // Firefox gives the event an empty clipboard of its own.
    if (!e.clipboardData?.getData('text/plain')) e.clipboardData?.setData('text/plain', 'https://www.example.com/noticia');
    document.body.dispatchEvent(e);
  });
  expect((await saved(page)).pieces[0]).toMatchObject({ type: 'note', text: 'example.com/noticia', link: 'https://www.example.com/noticia' });
});

test('boards: name, copy, delete and back, file out and in, without the place', async ({ page }, info) => {
  await newBoard(page);
  await page.getByLabel('Nombre del tablero').fill('Caso: Ibáñez');
  await page.locator('[data-pick=photos]').setInputFiles(await picture(page, 'a.jpg', 640, 480, '#357', '2024-05-01'));
  await expect(page.locator('.piece')).toHaveCount(1);
  await note(page, 'pista', 300, 420);
  const out = async (keep: boolean) => {
    await page.getByRole('button', { name: 'Exportar' }).click();
    if (keep) await page.getByLabel(/Incluir la ubicación/).check();
    const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /Archivo de Tabula/ }).click()]);
    const path = info.outputPath(`${keep}.tabula`);
    await file.saveAs(path);
    return { path, name: file.suggestedFilename() };
  };
  const plain = await out(false);
  expect(plain.name).toBe('Caso Ibáñez.tabula');
  expect(readFileSync(plain.path).includes('Exif')).toBe(false);
  expect(readFileSync((await out(true)).path).includes('Exif')).toBe(true);

  await page.getByRole('link', { name: 'Tableros' }).click();
  await expect(page.locator('.card img')).toHaveCount(2);
  await expect(page.getByText('Copia al día')).toBeVisible();
  // Without the example, which hangs there from the start
  const cards = page.locator('.card:not(.new)', { hasText: 'Ibáñez' });
  const options = page.getByRole('button', { name: 'Opciones de Caso: Ibáñez', exact: true });
  await options.click();
  await page.getByRole('button', { name: 'Duplicar' }).click();
  await expect(cards).toHaveCount(2);
  await options.click();
  await page.getByRole('button', { name: 'Borrar' }).click();
  await expect(cards).toHaveCount(1);
  await page.getByRole('button', { name: 'Deshacer' }).click();
  await expect(cards).toHaveCount(2);

  await page.locator('[data-pick=board]').setInputFiles(plain.path);
  await expect(page.locator('.board')).toBeVisible();
  await expect(page.getByLabel('Nombre del tablero')).toHaveValue('Caso: Ibáñez');
  await expect(page.locator('.piece')).toHaveCount(2);
  await expect.poll(() => page.locator('.piece img').evaluate((i: HTMLImageElement) => i.naturalWidth)).toBe(640);
});

test('a copy counts for what it holds, not for when it was made', async ({ page }) => {
  await newBoard(page);
  // Exported at once, before the change is saved
  const exportNow = (title: string, after?: string) => page.evaluate(async ([title, after]) => {
    const button = (text: string) => [...document.querySelectorAll('button')].find((b) => b.textContent!.includes(text) || b.getAttribute('aria-label') === text)!;
    const write = (text: string) => {
      const field = document.querySelector<HTMLInputElement>('input[aria-label="Nombre del tablero"]')!;
      field.value = text;
      field.dispatchEvent(new Event('input', { bubbles: true }));
    };
    write(title!);
    button('Exportar').click();
    while (!button('Archivo de Tabula')) await new Promise(requestAnimationFrame);
    button('Archivo de Tabula').click();
    if (after) write(after);
  }, [title, after]);
  const wall = async () => {
    await expect(page.getByText(/^Exportado: /)).toBeVisible();
    await page.getByRole('link', { name: 'Tableros' }).click();
  };
  await exportNow('uno');
  await wall();
  await expect(page.getByText('Copia al día')).toBeVisible();

  // Changed while the file was being made
  await page.locator('.card:not(.new)', { hasText: 'uno' }).locator('a.hung').click();
  await expect(page.locator('.board')).toBeVisible();
  await exportNow('dos', 'tres');
  await wall();
  await expect(page.getByText(/Cambios sin copia/)).toBeVisible();
});

test('a broken file is refused', async ({ page }) => {
  await page.goto('/');
  await page.locator('[data-pick=board]').setInputFiles({ name: 'x.tabula', mimeType: '', buffer: Buffer.from('no es un zip') });
  await expect(page.getByText('Este archivo no es de Tabula o está dañado')).toBeVisible();
});

test('the exported picture has the size of the board', async ({ page }, info) => {
  await newBoard(page);
  await note(page, 'foto fija', 400, 300);
  await page.getByRole('button', { name: 'Exportar' }).click();
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /^Imagen/ }).click()]);
  const path = info.outputPath('board.png');
  await file.saveAs(path);
  const png = readFileSync(path);
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([(1800 + 52) * 2, (1050 + 52) * 2]);
});

test('zoom keeps the place under the hand, and everything comes back into view', async ({ page }) => {
  await newBoard(page);
  const n = await note(page, 'aquí', 500, 300);
  const before = await center(n);
  const { width } = (await n.boundingBox())!;
  await page.mouse.move(before.x, before.y);
  await page.mouse.wheel(0, -600);
  await expect.poll(async () => (await n.boundingBox())!.width / width).toBeGreaterThan(1.5);
  const after = await center(n);
  expect(Math.abs(after.x - before.x)).toBeLessThan(3);
  await page.getByRole('button', { name: 'Ver todo el tablero' }).click();
  await expect.poll(async () => Math.abs((await n.boundingBox())!.width - width)).toBeLessThan(1);
});

test('a piece dragged off the board stops at its edge', async ({ page }) => {
  await newBoard(page);
  const n = await note(page, 'fuera', 400, 300);
  await drag(page, n, 5, 300);
  expect((await saved(page)).pieces[0].x).toBe(20);
});

test('language', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Idioma').selectOption('en');
  await expect(page.getByRole('button', { name: 'New board' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await page.reload();
  await expect(page.getByRole('button', { name: 'New board' })).toBeVisible();
});

test('two tabs: the change made in one shows in the other', async ({ page, context }) => {
  await newBoard(page);
  await note(page, 'uno', 400, 300);
  await saved(page);
  const other = await context.newPage();
  await other.goto(page.url());
  await expect(other.locator('.piece')).toHaveCount(1);
  await note(page, 'dos', 700, 300);
  await expect(other.locator('.piece')).toHaveCount(2);
});

test('it opens without a connection', async ({ page, context }) => {
  await newBoard(page);
  await note(page, 'sin red', 400, 300);
  await saved(page);
  await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true);
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('.piece.note')).toHaveText('sin red');
  expect(await page.evaluate(() => document.fonts.load('20px Kalam', 'ñ').then((f) => f.length))).toBeGreaterThan(0);
  await context.setOffline(false);
});

const checker = (page: Page) => async (what: string) => {
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect.soft(violations.map((v) => `${what}: ${v.id} ${v.nodes.map((n) => `${String(n.target)} ${n.any[0]?.message ?? ''}`).join(' | ')}`)).toEqual([]);
};

test('no accessibility faults in any theme', async ({ page }) => {
  // Looking the whole page over takes Firefox some seconds each time
  test.slow();
  await newBoard(page);
  const check = checker(page);
  await note(page, 'pista', 400, 300);
  for (const name of ['Detective', 'Pizarra de tiza', 'Noche']) {
    await page.getByRole('button', { name: 'Tema', exact: true }).click();
    await page.getByRole('button', { name, exact: true }).click();
    await check(`theme ${name}`);
    await page.keyboard.press('Escape');
    await check(`board ${name}`);
  }
});

test('no accessibility faults', async ({ page }) => {
  test.slow();
  await newBoard(page);
  const check = checker(page);
  await check('empty');
  const n = await note(page, 'pista', 400, 300);
  await n.click();
  await check('chosen');
  await tool(page, 'Más').click();
  await check('more');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Tamaño', exact: true }).click();
  await check('size');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Buscar' }).click();
  await check('list');
  await page.locator('[data-pick=photos]').setInputFiles(await picture(page, 'a.png'));
  await tool(page, 'Ver').click();
  await check('viewer');
  await page.keyboard.press('Escape');
  await page.getByRole('link', { name: 'Tableros' }).click();
  await expect(page.locator('.card img')).toHaveCount(2);
  await check('wall');
  await page.getByRole('button', { name: 'Acerca de' }).click();
  await check('about');
});
