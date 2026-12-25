// Draws the photos of the example board into src/assets/example, so that they are nobody's.
// The scenes are those of the mock-up. `node scripts/example.mjs`.
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const SCENES = { faro: [740, 533], mapa: [620, 508], olas: [500, 550] };
mkdirSync('src/assets/example', { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage();
await page.addScriptTag({ path: 'maqueta/fotos.js' });
for (const [name, size] of Object.entries(SCENES)) {
  // `picture` comes from the mock-up.
  const url = await page.evaluate(([name, [w, h]]) => globalThis.eval('picture')(name, w, h).toDataURL('image/jpeg', 0.86), [name, size]);
  const data = Buffer.from(url.split(',')[1], 'base64');
  writeFileSync(`src/assets/example/${name}.jpg`, data);
  console.log(name, data.length);
}
await browser.close();
