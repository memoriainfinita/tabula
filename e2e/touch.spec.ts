import { expect, test, type CDPSession } from '@playwright/test';
import { center, newBoard, press, saved, tool } from './helpers.ts';

interface Finger { x: number; y: number; id?: number }
const touch = (cdp: CDPSession, type: 'touchStart' | 'touchMove' | 'touchEnd', touchPoints: Finger[]) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });

test('one finger moves, two zoom, two taps write', async ({ page, context }) => {
  const cdp = await context.newCDPSession(page);
  await newBoard(page);
  await press(page, 'Nota');
  await page.keyboard.type('dedo');
  await page.locator('.view').tap({ position: { x: 30, y: 30 } });
  const n = page.locator('.piece.note');
  await expect(n).toHaveText('dedo');

  const from = await center(n);
  await touch(cdp, 'touchStart', [from]);
  for (let i = 1; i <= 5; i++) await touch(cdp, 'touchMove', [{ x: from.x + i * 10, y: from.y + i * 6 }]);
  await touch(cdp, 'touchEnd', []);
  const to = await center(n);
  expect(Math.abs(to.x - from.x - 50)).toBeLessThan(4);
  expect(Math.abs(to.y - from.y - 30)).toBeLessThan(4);

  const width = (await n.boundingBox())!.width;
  const y = to.y + 120;
  await touch(cdp, 'touchStart', [{ x: 160, y, id: 0 }, { x: 240, y, id: 1 }]);
  for (let i = 1; i <= 5; i++) await touch(cdp, 'touchMove', [{ x: 160 - i * 16, y, id: 0 }, { x: 240 + i * 16, y, id: 1 }]);
  await touch(cdp, 'touchEnd', []);
  await expect.poll(async () => (await n.boundingBox())!.width / width).toBeCloseTo(3, 0);
  expect((await saved(page)).pieces).toHaveLength(1);

  await page.getByRole('button', { name: 'Ver todo el tablero' }).tap();
  // The board moves on the next frame: wait for the note to be small again before looking for it.
  await expect.poll(async () => (await n.boundingBox())!.width).toBeLessThan(width * 1.2);
  const c = await center(n);
  await page.touchscreen.tap(c.x, c.y);
  await page.touchscreen.tap(c.x, c.y);
  await expect(n.getByRole('textbox')).toBeFocused();
});

test('nothing spills over the sides, and the tools are at hand', async ({ page }) => {
  await newBoard(page);
  const spilt = () => page.evaluate(() =>
    [...document.querySelectorAll('.top *, .tray button, .tools, .tools *, .pencils *, .panel *')]
      .filter((e) => {
        const r = e.getBoundingClientRect();
        return r.width && (r.right > innerWidth + 1 || r.left < -1);
      })
      .map((e) => e.className || e.textContent));
  await press(page, 'Más');
  expect(await spilt()).toEqual([]);
  await page.locator('.panel').getByRole('button', { name: 'Color', exact: true }).click();
  await expect(page.locator('.tools')).toBeVisible();
  expect(await spilt()).toEqual([]);
  await page.keyboard.press('Escape');
  await press(page, 'Dibujar');
  await expect(page.locator('.pencils')).toBeVisible();
  expect(await spilt()).toEqual([]);
});

test('one finger draws and two move the board', async ({ page, context }) => {
  const cdp = await context.newCDPSession(page);
  await newBoard(page);
  await press(page, 'Papel');
  await page.locator('.panel').getByRole('button', { name: 'Servilleta' }).click();
  await expect(page.locator('.pencils')).toBeVisible();
  await page.waitForTimeout(700);
  const c = await center(page.locator('.piece.sheet'));
  const draw = async () => {
    await touch(cdp, 'touchStart', [c]);
    for (let i = 1; i <= 6; i++) await touch(cdp, 'touchMove', [{ x: c.x + i * 9, y: c.y + i * 5 }]);
    await touch(cdp, 'touchEnd', []);
  };
  await draw();
  const ink = async () => ((await saved(page)).pieces[0].ink as unknown[] | undefined)?.length ?? 0;
  expect(await ink()).toBe(1);
  const before = await center(page.locator('.piece.sheet'));
  // The second finger comes a little later, as it does: what the first one drew until then is not a stroke.
  await touch(cdp, 'touchStart', [{ x: 150, y: 420, id: 0 }]);
  await touch(cdp, 'touchMove', [{ x: 153, y: 420, id: 0 }]);
  await touch(cdp, 'touchStart', [{ x: 153, y: 420, id: 0 }, { x: 250, y: 420, id: 1 }]);
  for (let i = 1; i <= 5; i++) await touch(cdp, 'touchMove', [{ x: 153, y: 420 + i * 12, id: 0 }, { x: 250, y: 420 + i * 12, id: 1 }]);
  await touch(cdp, 'touchEnd', []);
  expect(await ink()).toBe(1);
  await expect.poll(async () => (await center(page.locator('.piece.sheet'))).y - before.y).toBeGreaterThan(30);
});

test('a finger at rest begins to choose several: touches add and take out, a drag goes round them, two fingers move the board', async ({ page, context }) => {
  const cdp = await context.newCDPSession(page);
  await newBoard(page);
  const words = ['uno', 'dos', 'tres'];
  for (const [i, text] of words.entries()) {
    await press(page, 'Nota');
    await page.keyboard.type(text);
    await page.locator('.view').tap({ position: { x: 30, y: 30 } });
    const from = await center(page.locator('.piece.note', { hasText: text }));
    await touch(cdp, 'touchStart', [from]);
    for (let k = 1; k <= 4; k++) await touch(cdp, 'touchMove', [{ x: from.x + ((90 + i * 110 - from.x) * k) / 4, y: from.y + ((330 - from.y) * k) / 4 }]);
    await touch(cdp, 'touchEnd', []);
  }
  const at = (text: string) => center(page.locator('.piece.note', { hasText: text }));
  const chosen = page.locator('.piece.chosen');
  const hint = page.locator('.hint');
  const go = async (from: Finger, to: Finger) => {
    await touch(cdp, 'touchStart', [from]);
    for (let k = 1; k <= 5; k++) await touch(cdp, 'touchMove', [{ x: from.x + ((to.x - from.x) * k) / 5, y: from.y + ((to.y - from.y) * k) / 5 }]);
    // The finger stops before it lifts: after a flick Chrome spends the next touch on stopping it, and makes no click of it
    await page.waitForTimeout(200);
    await touch(cdp, 'touchEnd', []);
  };
  // Nothing chosen to begin with
  await page.locator('.view').tap({ position: { x: 30, y: 30 } });
  await expect(chosen).toHaveCount(0);

  await touch(cdp, 'touchStart', [await at('uno')]);
  await expect(hint).toContainText('Toca o rodea las piezas');
  await touch(cdp, 'touchEnd', []);
  await expect(chosen).toHaveText(['uno']);
  const tres = await at('tres');
  await page.touchscreen.tap(tres.x, tres.y);
  await expect(chosen).toHaveText(['uno', 'tres']);
  await expect(hint).toContainText('2 piezas');
  // Seen from afar, what is chosen still shows
  const edge = () => chosen.first().evaluate((el) => parseFloat(getComputedStyle(el).outlineWidth) * (el.getBoundingClientRect().width / (el as HTMLElement).offsetWidth));
  await expect.poll(edge).toBeGreaterThan(2.5);
  // The background does not undo the choice
  await page.locator('.view').tap({ position: { x: 30, y: 30 } });
  await expect(chosen).toHaveCount(2);
  // Those chosen move together, and the other one stays
  const before = await Promise.all(words.map(at));
  await go(before[0], { x: before[0].x + 20, y: before[0].y + 50 });
  const after = await Promise.all(words.map(at));
  expect(after.map((p, i) => Math.round((p.y - before[i].y) / 10) * 10)).toEqual([50, 0, 50]);
  await page.touchscreen.tap(after[2].x, after[2].y);
  await expect(chosen).toHaveText(['uno']);

  // Two fingers move the board, and what the first one went round until then is not chosen. It starts by the frame, which stays still
  await touch(cdp, 'touchStart', [{ x: 40, y: 260, id: 0 }]);
  await touch(cdp, 'touchMove', [{ x: 380, y: 400, id: 0 }]);
  await expect(chosen).toHaveCount(3);
  await touch(cdp, 'touchStart', [{ x: 380, y: 400, id: 0 }, { x: 300, y: 400, id: 1 }]);
  await expect(chosen).toHaveText(['uno']);
  for (let k = 1; k <= 4; k++) await touch(cdp, 'touchMove', [{ x: 380, y: 400 + k * 10, id: 0 }, { x: 300, y: 400 + k * 10, id: 1 }]);
  await touch(cdp, 'touchEnd', []);
  await expect.poll(async () => Math.round(((await at('dos')).y - after[1].y) / 10) * 10).toBe(40);
  await expect(chosen).toHaveText(['uno']);

  const dos = await at('dos');
  await go({ x: 30, y: dos.y - 60 }, { x: 390, y: dos.y + 120 });
  await expect(chosen).toHaveCount(3);
  await hint.getByRole('button', { name: 'Hecho' }).tap();
  await expect(hint).toHaveCount(0);
  await page.locator('.view').tap({ position: { x: 30, y: 30 } });
  await expect(chosen).toHaveCount(0);
  // Again one finger on the background moves the board
  const still = await at('dos');
  await go({ x: 60, y: 200 }, { x: 60, y: 240 });
  await expect(chosen).toHaveCount(0);
  await expect.poll(async () => Math.round(((await at('dos')).y - still.y) / 10) * 10).toBe(40);

  // From the actions of a piece too, and taking them off ends it
  const one = await at('uno');
  await page.touchscreen.tap(one.x, one.y);
  await tool(page, 'Más').tap();
  await page.getByRole('button', { name: 'Elegir varias' }).tap();
  const two = await at('dos');
  await page.touchscreen.tap(two.x, two.y);
  await expect(hint).toContainText('2 piezas');
  await tool(page, 'Quitar').tap();
  await expect(page.locator('.piece')).toHaveText(['tres']);
  await expect(hint).toHaveCount(0);
});
