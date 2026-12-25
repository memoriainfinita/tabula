// Builds a sample board with invented content through the app itself, and takes its pictures:
// docs/board.png for the README and public/social.png. Needs `pnpm build` and `pnpm preview` running.
// `node scripts/demo.mjs [firefox|chrome] [folder for extra screenshots]`
import { mkdirSync } from 'node:fs';
import { chromium, firefox } from '@playwright/test';

const [which = 'firefox', extra] = process.argv.slice(2);
const URL_ = 'http://127.0.0.1:4180/';
const browser = which === 'chrome'
  ? await chromium.launch({ channel: 'chrome', args: ['--mute-audio'] })
  : await firefox.launch({ firefoxUserPrefs: { 'media.volume_scale': '0.0' } });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'en-GB', reducedMotion: 'reduce' });
const page = await context.newPage();
page.on('pageerror', (e) => console.log('ERROR', e.message));
page.on('console', (m) => m.type() === 'error' && console.log('CONSOLE', m.text()));
await page.goto(URL_);
await page.getByRole('button', { name: 'New board' }).click();
await page.locator('.board').waitFor();

// Landscapes drawn here, so no one's photo is needed.
const scenes = await page.evaluate(() => [['#d8a27a', '#5b4a57', 11], ['#9fb7c4', '#2f454d', 5], ['#e2c58e', '#6a5a3c', 23], ['#7f93a8', '#1f2c3a', 31]].map(([sky, land, seed]) => {
  let s = seed;
  const rand = (a, b) => { s = (s * 16807) % 2147483647; return a + (s / 2147483647) * (b - a); };
  const c = document.createElement('canvas');
  c.width = 1200; c.height = 900;
  const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, 900);
  g.addColorStop(0, sky); g.addColorStop(0.7, '#f1e6d2'); g.addColorStop(1, land);
  x.fillStyle = g; x.fillRect(0, 0, 1200, 900);
  x.fillStyle = 'rgb(255 250 230 / .8)'; x.beginPath(); x.arc(rand(200, 1000), rand(150, 350), 55, 0, 7); x.fill();
  for (let layer = 0; layer < 4; layer++) {
    x.globalAlpha = 0.4 + layer * 0.2; x.fillStyle = land;
    x.beginPath(); x.moveTo(0, 900);
    const phase = rand(0, 9), tall = rand(40, 110);
    for (let i = 0; i <= 1200; i += 12) x.lineTo(i, 480 + layer * 100 - Math.sin(i / 170 + phase) * tall - Math.sin(i / 47 + phase * 2) * 16);
    x.lineTo(1200, 900); x.fill();
  }
  return c.toDataURL('image/jpeg', 0.9).split(',')[1];
}));
const at = async (x, y) => page.evaluate(([x, y]) => {
  const r = document.querySelector('.board').getBoundingClientRect();
  return [r.left + (x / 1800) * r.width, r.top + (y / 1050) * r.height];
}, [x, y]);
/** Holds the newest piece beside its pin and hangs it at that place of the board. */
const hang = async (x, y) => {
  await page.keyboard.press('Escape');
  const box = await page.evaluate(() => {
    const all = [...document.querySelectorAll('.piece')].sort((a, b) => a.style.zIndex - b.style.zIndex);
    const r = all.at(-1).getBoundingClientRect();
    return [r.left + r.width / 2, r.top + 14, r.width * 0.3, r.height * 0.3];
  });
  const to = await at(x, y);
  const [x0, y0, dx, dy] = box;
  await page.mouse.move(x0 - dx, y0 + dy); await page.mouse.down();
  await page.mouse.move(to[0] - dx, to[1] + dy, { steps: 6 }); await page.mouse.up();
  await page.keyboard.press('Escape');
};
const shelf = (name) => page.locator('#tray').getByRole('button', { name, exact: true }).click();

await page.getByLabel('Board name').fill('The lighthouse keeper');
await shelf('Zone'); await page.keyboard.type('Before the storm'); await page.keyboard.press('Escape');
const zone = await page.locator('.piece.zone').boundingBox();
const corner = await at(70, 560);
await page.mouse.move(zone.x + 8, zone.y + 8); await page.mouse.down();
await page.mouse.move(corner[0] + 8, corner[1] + 8, { steps: 5 }); await page.mouse.up();
await page.keyboard.press('Escape');

const captions = ['The bay at dusk', 'North road', 'Hill farm, 1931', 'Last seen here'];
for (const [i, [x, y]] of [[260, 90], [700, 70], [230, 650], [1200, 120]].entries()) {
  await page.locator('[data-pick=photos]').setInputFiles({ name: `${i}.jpg`, mimeType: 'image/jpeg', buffer: Buffer.from(scenes[i], 'base64') });
  await page.locator('.piece.photo').nth(i).waitFor();
  await page.locator('.tools').getByRole('button', { name: 'Write' }).click();
  await page.keyboard.type(captions[i]);
  await hang(x, y);
}
for (const [text, x, y] of [['Who lit the lamp on the 14th?', 960, 330], ['Ask at the harbour:\n– boat log\n– tide table', 540, 650], ['He never learned to swim', 1560, 170]]) {
  await shelf('Note'); await page.keyboard.type(text); await hang(x, y);
}
await shelf('Paper'); await page.locator('#tray .kinds').getByRole('button', { name: 'Clipping' }).click();
await page.keyboard.type('Light seen burning in empty tower');
await page.keyboard.press('Tab');
await page.keyboard.type('Fishermen returning on Thursday night say the lamp was lit from nine until dawn, although the station has had no keeper since October. The harbour master could offer no explanation.');
await hang(1000, 610);
await shelf('Colour'); await hang(1500, 640);
await page.locator('.piece.swatch').click();
await page.locator('.tools').getByRole('button', { name: 'Write' }).click();
await page.keyboard.type('Boat paint'); await page.keyboard.press('Escape'); await page.keyboard.press('Escape');

const piece = (text) => page.locator('.piece', { hasText: text });
const tie = async (a, b, label = '') => {
  await shelf('Thread');
  for (const p of [a, b]) { const r = await piece(p).boundingBox(); await page.mouse.click(r.x + r.width / 2, r.y + r.height * 0.75); }
  if (label) await page.getByPlaceholder('Label').fill(label);
  await page.keyboard.press('Escape');
  await page.mouse.click(4, 500);
};
await tie('The bay', 'North road');
await tie('North road', 'Who lit', 'same night');
await tie('Who lit', 'Last seen');
await tie('Who lit', 'Light seen');
await tie('Last seen', 'He never');
await tie('Hill farm', 'Ask at', 'his brother');
await tie('Light seen', 'Boat paint');
await page.waitForTimeout(6000);
await page.mouse.click(4, 500);

if (extra) {
  mkdirSync(extra, { recursive: true });
  const shot = (name) => page.screenshot({ path: `${extra}/${which}-${name}.png` });
  await shot('board');
  await piece('Who lit').click({ position: { x: 18, y: 70 } }); await shot('chosen');
  await page.locator('.tools').getByRole('button', { name: 'More' }).click(); await shot('more');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Theme', exact: true }).click(); await shot('theme');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Find' }).click(); await shot('list');
  await page.keyboard.press('Escape');
  await piece('Last seen').click({ position: { x: 20, y: 120 } });
  await page.locator('.tools').getByRole('button', { name: 'View' }).click();
  await page.waitForTimeout(400); await shot('viewer');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Export' }).click();
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /^Picture/ }).click()]);
  await file.saveAs(`${extra}/${which}-export.png`);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: 'See the whole board' }).click();
  await page.waitForTimeout(400);
  await page.locator('.toast button').click().catch(() => {});
  await shot('phone');
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByRole('link', { name: 'Boards' }).click();
  await page.locator('.card img').first().waitFor(); await page.waitForTimeout(300);
  await shot('wall');
} else {
  mkdirSync('docs', { recursive: true });
  await page.screenshot({ path: 'docs/board.png' });
  await page.setViewportSize({ width: 1200, height: 630 });
  await page.getByRole('button', { name: 'See the whole board' }).click();
  await page.waitForTimeout(500);
  await page.screenshot({ path: 'public/social.png' });
}
await browser.close();
