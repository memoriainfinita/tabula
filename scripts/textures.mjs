// Draws the textures of the boards, and the dust of the chalk, into src/assets/materials. Run once: `node scripts/textures.mjs`.
import { writeFileSync } from 'node:fs';
import { firefox } from '@playwright/test';

const draw = () => {
  let seed = 7;
  const rand = (a = 1, b) => {
    seed = (seed * 16807) % 2147483647;
    const r = seed / 2147483647;
    return b === undefined ? r * a : a + r * (b - a);
  };
  const S = 768;
  const tile = (paint, amount) => {
    const c = document.createElement('canvas');
    c.width = c.height = S;
    const x = c.getContext('2d');
    // What crosses an edge is drawn again on the other side, so the texture repeats without a seam.
    const wrap = (px, py, r, f) => {
      for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) {
        if (px + ox + r < 0 || px + ox - r > S || py + oy + r < 0 || py + oy - r > S) continue;
        x.save(); x.translate(px + ox, py + oy); f(x); x.restore();
      }
    };
    paint(x, wrap);
    const d = x.getImageData(0, 0, S, S);
    for (let i = 0; i < d.data.length; i += 4) {
      const n = rand(-amount, amount);
      d.data[i] += n; d.data[i + 1] += n; d.data[i + 2] += n;
    }
    x.putImageData(d, 0, 0);
    return c.toDataURL('image/jpeg', 0.82);
  };
  const oval = (c, r, k, color) => { c.fillStyle = color; c.beginPath(); c.ellipse(0, 0, r, r * k, 0, 0, 7); c.fill(); };
  return {
    cork: tile((x, wrap) => {
      x.fillStyle = '#b98a58'; x.fillRect(0, 0, S, S);
      for (let i = 0; i < 9500; i++) {
        const r = rand(2, 11), a = rand(3), k = rand(0.5, 1), color = `hsl(${rand(26, 35)} ${rand(32, 50)}% ${rand(38, 64)}% / .6)`;
        wrap(rand(S), rand(S), r, (c) => { c.rotate(a); oval(c, r, k, color); });
      }
      for (let i = 0; i < 260; i++) {
        const r = rand(1.5, 5.5), a = rand(3), color = `hsl(22 45% ${rand(20, 32)}% / .6)`;
        wrap(rand(S), rand(S), r * 2, (c) => { c.rotate(a); oval(c, r * 1.7, 0.36, color); });
      }
    }, 9),
    wall: tile((x, wrap) => {
      x.fillStyle = '#b9bdb7'; x.fillRect(0, 0, S, S);
      for (let i = 0; i < 1500; i++) {
        const r = rand(9, 50), a = rand(3), color = rand() > 0.5 ? 'rgb(255 255 255 / .04)' : 'rgb(50 60 58 / .03)';
        wrap(rand(S), rand(S), r, (c) => { c.rotate(a); oval(c, r, 0.3, color); });
      }
    }, 6),
    paper: tile((x, wrap) => {
      x.fillStyle = '#ddd9cf'; x.fillRect(0, 0, S, S);
      for (let i = 0; i < 2400; i++) {
        const r = rand(6, 22), a = rand(6), dark = rand() > 0.5;
        wrap(rand(S), rand(S), r, (c) => {
          c.rotate(a); c.strokeStyle = dark ? 'rgb(110 98 76 / .15)' : 'rgb(255 255 255 / .4)'; c.lineWidth = 1.1;
          c.beginPath(); c.moveTo(-r, 0); c.quadraticCurveTo(0, r * 0.4, r, 0); c.stroke();
        });
      }
    }, 5),
    slate: tile((x, wrap) => {
      x.fillStyle = '#2d473e'; x.fillRect(0, 0, S, S);
      // What the duster left behind
      for (let i = 0; i < 230; i++) {
        const r = rand(70, 220), a = rand(-0.5, 0.3), v = rand(0.006, 0.026);
        wrap(rand(S), rand(S), r, (c) => { c.rotate(a); oval(c, r, 0.16, `rgb(235 240 228 / ${v})`); });
      }
    }, 5),
    dust: (() => {
      const c = document.createElement('canvas');
      c.width = c.height = 160;
      const x = c.getContext('2d');
      for (let i = 0; i < 9000; i++) { x.globalAlpha = rand(0.25, 0.9); x.fillRect(rand(160), rand(160), rand(1, 3.4), rand(0.8, 2)); }
      return c.toDataURL('image/png');
    })(),
  };
};

const browser = await firefox.launch();
const page = await browser.newPage();
for (const [name, url] of Object.entries(await page.evaluate(draw))) {
  const data = Buffer.from(url.split(',')[1], 'base64');
  writeFileSync(new URL(`../src/assets/materials/${name}.${url.startsWith('data:image/png') ? 'png' : 'jpg'}`, import.meta.url), data);
  console.log(name, data.length);
}
await browser.close();
