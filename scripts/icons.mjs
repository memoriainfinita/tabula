// Draws the PNG icons from public/favicon.svg. Run after changing it: `node scripts/icons.mjs`.
import { readFileSync } from 'node:fs';
import { firefox } from '@playwright/test';

const svg = readFileSync(new URL('../public/favicon.svg', import.meta.url), 'utf8');
const browser = await firefox.launch();
for (const size of [192, 512]) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(`<style>body{margin:0}svg{display:block;width:100vw}</style>${svg}`);
  await page.screenshot({ path: `public/icons/icon-${size}.png` });
}
await browser.close();
