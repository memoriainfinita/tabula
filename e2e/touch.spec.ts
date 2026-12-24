import { expect, test, type CDPSession } from '@playwright/test';
import { center, newBoard, press, saved } from './helpers.ts';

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
  await press(page, 'Color');
  await expect(page.locator('.tools')).toBeVisible();
  const out = await page.evaluate(() =>
    [...document.querySelectorAll('.top *, .tray button, .tools, .tools *')]
      .filter((e) => {
        const r = e.getBoundingClientRect();
        return r.width && (r.right > innerWidth + 1 || r.left < -1);
      })
      .map((e) => e.className || e.textContent));
  expect(out).toEqual([]);
});
