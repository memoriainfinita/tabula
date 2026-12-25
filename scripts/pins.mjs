// Draws the pins, the magnets and the peg, shadow included, into src/assets. A gradient drawn anew for each of hundreds of pins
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
// A peg seen from the front: two legs of wood and the wire of its spring.
await page.setViewportSize({ width: 36, height: 84 });
await page.setContent(`<style>body{margin:0;background:transparent}b{position:absolute;left:6px;top:4px;width:17px;height:70px;border-radius:3px 3px 2px 2px;
  background:linear-gradient(transparent 0 92%,rgb(0 0 0/.18)),linear-gradient(90deg,#b98a4e,#e2bd85 22%,#d3a86b 47%,#6e4b25 49% 52%,#dcb67c 54%,#c79a5c 84%,#96693a);box-shadow:4px 8px 6px -2px rgb(0 0 0/.45)}
  i{position:absolute;left:3px;top:32px;width:23px;height:6px;border-radius:3px;background:linear-gradient(#f0f2f2,#8d9496 55%,#555b5d);box-shadow:0 1px 1px rgb(0 0 0/.4)}
  i+i{top:39px;left:5px;width:19px;height:3px}</style><b></b><i></i><i></i>`);
await page.screenshot({ path: 'src/assets/pins/peg.png', omitBackground: true });
await browser.close();
