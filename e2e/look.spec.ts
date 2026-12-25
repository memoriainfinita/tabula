import { expect, test, type Page } from '@playwright/test';
import { center, newBoard, note, press, saved, tool } from './helpers.ts';

const theme = async (page: Page, name: string) => {
  await page.getByRole('button', { name: 'Tema', exact: true }).click();
  await page.getByRole('button', { name, exact: true }).click();
  await page.keyboard.press('Escape');
};
const tie = async (page: Page, name: string) => {
  const a = await note(page, 'uno', 350, 250);
  const b = await note(page, 'dos', 900, 250);
  await press(page, name);
  await a.click();
  await b.click();
  await page.keyboard.press('Escape');
};
/** The colour of the exported picture at a place of the board. */
const exported = async (page: Page, x: number, y: number) => {
  await page.getByRole('button', { name: 'Exportar' }).click();
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /^Imagen/ }).click()]);
  const chunks: Buffer[] = [];
  for await (const c of await file.createReadStream()) chunks.push(c as Buffer);
  return page.evaluate(async ([data, x, y]) => {
    const bytes = Uint8Array.from(atob(data as string), (c) => c.charCodeAt(0));
    const img = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
    const k = img.width / (1800 + 52);
    const c = document.createElement('canvas');
    c.width = c.height = 1;
    const g = c.getContext('2d')!;
    g.imageSmoothingQuality = 'high';
    // The mean of a patch, so that the grain does not count
    g.drawImage(img, (Number(x) + 26) * k, (Number(y) + 26) * k, 80 * k, 80 * k, 0, 0, 1, 1);
    return [...g.getImageData(0, 0, 1, 1).data.slice(0, 3)];
  }, [Buffer.concat(chunks).toString('base64'), x, y] as const);
};

test('a theme changes what holds and what joins, and undoes in one step', async ({ page }) => {
  await newBoard(page);
  await tie(page, 'Hilo');
  await theme(page, 'Pizarra de tiza');
  let b = await saved(page) as Awaited<ReturnType<typeof saved>> & Record<string, unknown>;
  expect(b).toMatchObject({ theme: 'chalk', material: { kind: 'slate' }, line: 'chalk', fix: 'magnet' });
  expect(b.pieces.map((p) => p.fix)).toEqual(['magnet', 'magnet']);
  expect(b.threads[0].color).toBe('#f1eee2');
  await expect(page.locator('#tray').getByRole('button', { name: 'Tiza' })).toBeVisible();
  await page.keyboard.press('Control+z');
  b = await saved(page) as typeof b;
  expect(b.pieces.map((p) => p.fix)).toEqual(['pin', 'pin']);
  expect(b).toMatchObject({ theme: 'detective', material: { kind: 'cork' } });
  expect(b.threads[0].color).toBe('#c4242c');
});

test('wool goes over the papers and chalk under them', async ({ page }) => {
  await newBoard(page);
  const layers = () => page.evaluate(() => ['.papers', '.threads'].map((s) => Number(getComputedStyle(document.querySelector(s)!).zIndex)));
  const [paper, wool] = await layers();
  expect(wool).toBeGreaterThan(paper);
  await theme(page, 'Pizarra de tiza');
  const [over, chalk] = await layers();
  expect(over).toBeGreaterThan(chalk);
});

test('a black slate, on screen, in the picture, and on the next board', async ({ page }) => {
  await newBoard(page);
  await theme(page, 'Pizarra de tiza');
  const green = await exported(page, 900, 700);
  await page.getByRole('button', { name: 'Tema', exact: true }).click();
  await page.getByRole('button', { name: 'Color #232527' }).click();
  await expect.poll(() => page.locator('.stuff').evaluate((e) => getComputedStyle(e).backgroundImage)).toContain('blob:');
  await page.keyboard.press('Escape');
  expect((await saved(page)).material).toEqual({ kind: 'slate', color: '#232527' });
  const black = await exported(page, 900, 700);
  expect(green[1] - green[0]).toBeGreaterThan(15);
  expect(Math.max(...black) - Math.min(...black)).toBeLessThan(8);
  expect(Math.max(...black)).toBeLessThan(60);
  await page.getByRole('link', { name: 'Tableros' }).click();
  await page.getByRole('button', { name: 'Tablero nuevo' }).click();
  await expect(page.locator('.board')).toBeVisible();
  expect(await saved(page)).toMatchObject({ theme: 'chalk', material: { kind: 'slate', color: '#232527' } });
});

test('any colour, for any material', async ({ page }) => {
  await newBoard(page);
  await page.getByRole('button', { name: 'Tema', exact: true }).click();
  await page.getByLabel('Otro color').fill('#3355aa');
  await page.keyboard.press('Escape');
  expect((await saved(page)).material).toEqual({ kind: 'cork', color: '#3355aa' });
  const [r, g, b] = await exported(page, 900, 700);
  expect(b).toBeGreaterThan(g);
  expect(g).toBeGreaterThan(r);
});

test('the lamp moves by hand and with the keyboard, and the light with it', async ({ page }) => {
  await newBoard(page);
  await theme(page, 'Noche');
  const dark = await exported(page, 100, 120);
  const lamp = page.getByRole('slider', { name: 'Lámpara' });
  const at = await center(page.locator('.lamp i'));
  await page.mouse.move(at.x, at.y);
  await page.mouse.down();
  await page.mouse.move(at.x - 300, at.y, { steps: 5 });
  await page.mouse.up();
  expect(Math.abs((await center(page.locator('.lamp i'))).x - at.x + 300)).toBeLessThan(3);
  const lit = await exported(page, 100, 120);
  expect(lit[0]).toBeGreaterThan(dark[0] + 8);
  const before = Number(await lamp.getAttribute('aria-valuenow'));
  await lamp.press('ArrowRight');
  await expect(lamp).toHaveAttribute('aria-valuenow', String(before + 4));
});

test('the example shows the way to a board of your own', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Empieza por aquí' }).click();
  await expect(page.locator('.piece')).toHaveCount(12);
  await page.locator('.piece').getByRole('button', { name: 'Colgar un tablero' }).click();
  await expect(page.getByText('Suelta aquí unas fotos')).toBeVisible();
  await expect(page.locator('.piece')).toHaveCount(0);
  await note(page, 'mía', 500, 300);
  await expect(page.getByText('Suelta aquí unas fotos')).toHaveCount(0);
});

test('the example speaks the language of the app until it is touched, and once taken down stays down', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('link', { name: 'Empieza por aquí' })).toBeVisible();
  await page.getByLabel('Idioma').selectOption('en');
  await page.getByRole('link', { name: 'Start here' }).click();
  await page.getByLabel('Board name').fill('Mine now');
  await saved(page);
  await page.getByRole('link', { name: 'Boards' }).click();
  await page.getByLabel('Language').selectOption('es');
  await expect(page.getByRole('link', { name: 'Mine now' })).toBeVisible();
  await page.getByRole('button', { name: 'Opciones de Mine now' }).click();
  await page.getByRole('button', { name: 'Borrar' }).click();
  await expect(page.locator('.card')).toHaveCount(1);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Tablero nuevo' })).toBeVisible();
  await expect(page.locator('.card')).toHaveCount(1);
});

test('large letters, and a magnet for one piece alone', async ({ page }) => {
  await newBoard(page);
  const n = await note(page, 'grande', 500, 300);
  await n.click();
  await tool(page, 'Más').click();
  await page.getByLabel('Letra grande').check();
  await page.getByRole('button', { name: 'Imán' }).click();
  expect((await saved(page)).pieces[0]).toMatchObject({ big: true, fix: 'magnet' });
  await expect(n).toHaveCSS('font-size', '34px');
});

test('a release the browser never tells of still lets go of the piece', async ({ page }) => {
  await newBoard(page);
  const n = await note(page, 'suelta', 500, 300);
  await page.evaluate(() => addEventListener('pointerdown', (e) => { document.body.dataset.pointer = String(e.pointerId); }, { capture: true, once: true }));
  const from = await center(n);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + 120, from.y + 60, { steps: 5 });
  await expect(page.locator('.view')).toHaveClass(/moving/);
  // Firefox, with many photos on the board, sends this instead of the release
  await page.locator('.view').evaluate((view, at) => view.dispatchEvent(new PointerEvent('pointermove', { pointerId: Number(document.body.dataset.pointer), pointerType: 'mouse', buttons: 0, clientX: at.x, clientY: at.y, bubbles: true })), { x: from.x + 120, y: from.y + 60 });
  await expect(page.locator('.view')).not.toHaveClass(/moving/);
  const there = await center(n);
  await page.mouse.move(from.x + 300, from.y + 200, { steps: 3 });
  expect(Math.abs((await center(n)).x - there.x)).toBeLessThan(2);
  await page.mouse.up();
});

/** Pulls from the middle of a side or a corner of the frame. */
const pull = async (page: Page, sides: string, dx: number, dy: number) => {
  const at = await center(page.locator(`[data-frame="${sides}"]`));
  // The lamp and the buttons are not over this point
  const x = sides === 'top' || sides === 'bottom' ? at.x + 200 : at.x;
  await page.mouse.move(x, at.y);
  await page.mouse.down();
  await page.mouse.move(x + dx, at.y + dy, { steps: 6 });
  const during = await page.locator('.stuff').boundingBox();
  await page.mouse.up();
  return during!;
};

test('the frame is pulled from any side, and the papers stay where they are', async ({ page }) => {
  await newBoard(page);
  const n = await note(page, 'quieta', 700, 350);
  await theme(page, 'Noche');
  const still = await center(n);
  const box = async () => (await page.locator('.stuff').boundingBox())!;
  const first = await box();
  for (const [sides, dx, dy] of [['right', 50, 0], ['left', -50, 0], ['bottom', 0, -90], ['top', 0, 60], ['bottom right', -120, -40]] as const) {
    const before = await box();
    const during = await pull(page, sides, dx, dy);
    const after = await box();
    for (const k of ['x', 'y', 'width', 'height'] as const) expect(Math.abs(after[k] - during[k]), `${sides} ${k}`).toBeLessThan(1.5);
    expect(Math.abs(after.width - before.width - (sides.includes('left') ? -dx : dx)), sides).toBeLessThan(2);
    expect(Math.abs(after.height - before.height - (sides.includes('top') ? -dy : dy)), sides).toBeLessThan(2);
    const at = await center(n);
    expect(Math.hypot(at.x - still.x, at.y - still.y), sides).toBeLessThan(1.5);
  }
  for (let i = 0; i < 5; i++) await page.keyboard.press('Control+z');
  expect(await saved(page)).toMatchObject({ w: 1800, h: 1050 });
  await page.getByRole('button', { name: 'Ver todo el tablero' }).click();
  expect(Math.abs((await box()).width - first.width)).toBeLessThan(1);
});

test('held by the edge of the window, the frame goes on growing', async ({ page }) => {
  await newBoard(page);
  const at = await center(page.locator('[data-frame="right"]'));
  await page.mouse.move(at.x, at.y);
  await page.mouse.down();
  await page.mouse.move(page.viewportSize()!.width - 3, at.y, { steps: 6 });
  await page.waitForTimeout(1200);
  await page.mouse.up();
  const { w, h } = await saved(page);
  expect(w).toBeGreaterThan(2300);
  expect(h).toBe(1050);
});

test('the frame does not go past what hangs', async ({ page }) => {
  await newBoard(page);
  const n = await note(page, 'tope', 900, 350);
  await pull(page, 'right', -900, 0);
  const edge = (await page.locator('.stuff').boundingBox())!;
  const paper = (await n.boundingBox())!;
  expect(edge.x + edge.width).toBeGreaterThan(paper.x + paper.width - 3);
  expect(edge.x + edge.width).toBeLessThan(paper.x + paper.width + 12);
});
