// Draws the pins and the magnets, shadow included, into src/assets. A gradient drawn anew for each of hundreds of pins
// takes most of a frame; an image does not. Run after changing the colours: `node scripts/pins.mjs`.
import { mkdirSync } from 'node:fs';
import { chromium } from '@playwright/test';

const MAGNETS = { coal: '#2b2d2f', brick: '#a52a30', sea: '#2f6690' };
const PINS = { red: '#c4242c', blue: '#2f6690', gold: '#d9a62e' };
mkdirSync('src/assets/pins', { recursive: true });
// Firefox cannot take a picture with a transparent background.
const browser = await chromium.launch({ channel: 'chrome' });
// Four times the size on the board, so that it stays sharp up close.
const page = await browser.newPage({ viewport: { width: 40, height: 44 }, deviceScaleFactor: 4 });
for (const [name, color] of Object.entries(PINS)) {
  await page.setContent(`<style>body{margin:0;background:transparent}i{position:absolute;left:6px;top:6px;width:24px;height:24px;border-radius:50%;
    background:radial-gradient(circle at 35% 28%,#fff 0 6%,${color} 30%,color-mix(in srgb,${color},#000 48%) 100%);box-shadow:5px 9px 5px -2px rgb(0 0 0/.45)}</style><i></i>`);
  await page.screenshot({ path: `src/assets/pins/${name}.png`, omitBackground: true });
}
await page.setViewportSize({ width: 48, height: 52 });
for (const [name, color] of Object.entries(MAGNETS)) {
  await page.setContent(`<style>body{margin:0;background:transparent}i{position:absolute;left:7px;top:6px;width:34px;height:34px;border-radius:50%;
    background:radial-gradient(circle at 42% 36%,color-mix(in srgb,${color},#fff 32%),${color} 58%);box-shadow:inset 0 0 0 2px rgb(255 255 255/.14),inset 0 -3px 4px rgb(0 0 0/.4),1px 4px 4px rgb(0 0 0/.5)}</style><i></i>`);
  await page.screenshot({ path: `src/assets/pins/${name}.png`, omitBackground: true });
}
await browser.close();
