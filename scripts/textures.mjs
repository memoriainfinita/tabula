// Draws the textures of the boards, and the dust of the chalk, into src/assets/materials. Run once: `node scripts/textures.mjs [name…]`.
import { writeFileSync } from 'node:fs';
import { firefox } from '@playwright/test';

const draw = () => {
  let seed = 7;
  const rand = (a = 1, b) => {
    seed = (seed * 16807) % 2147483647;
    const r = seed / 2147483647;
    return b === undefined ? r * a : a + r * (b - a);
  };
  const tile = (paint, amount, S = 768) => {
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
  const S = 768;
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
    white: tile((x, wrap) => {
      x.fillStyle = '#f1f3f3'; x.fillRect(0, 0, S, S);
      // What wiping it left behind
      for (let i = 0; i < 150; i++) {
        const r = rand(60, 210), a = rand(-0.5, 0.2), v = rand(0.004, 0.016), hue = rand() > 0.5 ? '70 90 120' : '255 255 255';
        wrap(rand(S), rand(S), r, (c) => { c.rotate(a); oval(c, r, 0.1, `rgb(${hue} / ${v})`); });
      }
    }, 1.5),
    wood: tile((x) => {
      const planks = 4, tall = S / planks;
      for (let i = 0; i < planks; i++) {
        const y = i * tall;
        x.fillStyle = `hsl(${rand(27, 31)} ${rand(36, 42)}% ${rand(45, 51)}%)`; x.fillRect(0, y, S, tall);
        x.save(); x.beginPath(); x.rect(0, y, S, tall); x.clip();
        // The grain bends around a knot, and comes back to where it started
        const kx = rand(0.25, 0.75) * S, ky = y + rand(0.3, 0.7) * tall, push = rand(9, 20), wave = rand(7);
        for (let g = -20; g < tall + 20; g += rand(2, 5.5)) {
          x.strokeStyle = rand() > 0.4 ? `rgb(74 42 18 / ${rand(0.05, 0.24)})` : `rgb(255 226 180 / ${rand(0.04, 0.14)})`;
          x.lineWidth = rand(0.6, 2.2);
          x.beginPath();
          for (let px = 0; px <= S; px += 8) {
            const base = y + g + Math.sin((px / S) * Math.PI * 2 + wave) * 4;
            const d = base - ky, near = Math.exp(-(((px - kx) / 74) ** 2)) * Math.exp(-((d / 42) ** 2));
            x.lineTo(px, base + Math.sign(d || 1) * near * push);
          }
          x.stroke();
        }
        x.translate(kx, ky);
        for (let r = 9; r > 1; r -= 2) oval(x, r * 1.5, 0.62, `rgb(66 36 15 / ${0.16 + (9 - r) * 0.03})`);
        x.restore();
        x.fillStyle = 'rgb(30 16 6 / .55)'; x.fillRect(0, y, S, 2.5);
        x.fillStyle = 'rgb(255 226 180 / .18)'; x.fillRect(0, y + 2.5, S, 1.5);
      }
    }, 6),
    map: tile((x, wrap) => {
      const S = 1200;
      // Heights that repeat: waves with a whole number of turns in the tile
      const waves = Array.from({ length: 26 }, () => {
        const u = Math.round(rand(-5, 5)), v = Math.round(rand(-5, 5));
        return [u, v, rand(7), 1 / (1 + Math.hypot(u, v) ** 1.35)];
      }).filter(([u, v]) => u || v);
      for (let i = 0; i < 44; i++) { const u = Math.round(rand(-17, 17)), v = Math.round(rand(-17, 17)); if (Math.hypot(u, v) > 6) waves.push([u, v, rand(7), 0.62 / Math.hypot(u, v) ** 1.25]); }
      const at = (px, py) => waves.reduce((h, [u, v, p, k]) => h + k * Math.sin(((u * px + v * py) / S) * Math.PI * 2 + p), 0);
      const step = 6, n = S / step;
      const grid = Array.from({ length: n + 1 }, (_, j) => Array.from({ length: n + 1 }, (_, i) => at(i * step, j * step)));
      const sorted = grid.flat().sort((a, b) => a - b);
      const coast = sorted[Math.floor(sorted.length * 0.58)];
      x.fillStyle = '#dccba4'; x.fillRect(0, 0, S, S);
      const d = x.getImageData(0, 0, S, S);
      for (let py = 0; py < S; py++) for (let px = 0; px < S; px++) {
        const i = Math.floor(px / step), j = Math.floor(py / step), fx = px / step - i, fy = py / step - j;
        const h = (grid[j][i] * (1 - fx) + grid[j][i + 1] * fx) * (1 - fy) + (grid[j + 1][i] * (1 - fx) + grid[j + 1][i + 1] * fx) * fy;
        const o = (py * S + px) * 4;
        if (h < coast) { const deep = Math.min(1, (coast - h) * 0.9); d.data[o] -= 17 + deep * 16; d.data[o + 1] -= 3 + deep * 9; d.data[o + 2] += 10 - deep * 4; }
        else { const up = Math.min(1, (h - coast) * 0.7); d.data[o] += 6 - up * 12; d.data[o + 1] += 2 - up * 20; d.data[o + 2] -= 8 + up * 22; }
      }
      x.putImageData(d, 0, 0);
      const contour = (level, color, width, dash = []) => {
        x.strokeStyle = color; x.lineWidth = width; x.setLineDash(dash); x.beginPath();
        for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
          const c = [grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]].map((h) => h - level);
          const cut = [];
          const corners = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]];
          for (let e = 0; e < 4; e++) {
            const p = c[e], q = c[(e + 1) % 4];
            if ((p < 0) === (q < 0)) continue;
            const t = p / (p - q), [ax, ay] = corners[e], [bx, by] = corners[(e + 1) % 4];
            cut.push([(ax + (bx - ax) * t) * step, (ay + (by - ay) * t) * step]);
          }
          for (let k = 0; k + 1 < cut.length; k += 2) { x.moveTo(...cut[k]); x.lineTo(...cut[k + 1]); }
        }
        x.stroke(); x.setLineDash([]);
      };
      x.lineCap = 'round';
      for (let k = 1; k <= 7; k++) contour(coast + k * 0.27, 'rgb(122 84 42 / .34)', k % 4 ? 1 : 1.8);
      for (let k = 1; k <= 3; k++) contour(coast - k * 0.1, `rgb(70 92 92 / ${0.36 - k * 0.09})`, 1.1);
      contour(coast, 'rgb(78 56 32 / .8)', 2.6);
      // Meridians, parallels, and the bearings of a chart
      x.strokeStyle = 'rgb(92 70 44 / .3)'; x.lineWidth = 1.2;
      for (let i = 0; i < 4; i++) { x.beginPath(); x.moveTo(i * 300 + 150, 0); x.lineTo(i * 300 + 150, S); x.moveTo(0, i * 300 + 150); x.lineTo(S, i * 300 + 150); x.stroke(); }
      x.strokeStyle = 'rgb(150 50 40 / .16)'; x.lineWidth = 1;
      for (const [u, v] of [[1, 1], [1, -1], [1, 2], [2, 1], [1, -2], [2, -1]]) for (let k = -3; k <= 3; k++) {
        x.beginPath(); x.moveTo(450 - u * 3000 + k * S, 750 - v * 3000); x.lineTo(450 + u * 3000 + k * S, 750 + v * 3000); x.stroke();
        x.beginPath(); x.moveTo(450 - u * 3000, 750 - v * 3000 + k * S); x.lineTo(450 + u * 3000, 750 + v * 3000 + k * S); x.stroke();
      }
      wrap(450, 750, 90, (c) => {
        for (let i = 0; i < 16; i++) {
          const r = i % 4 === 0 ? 78 : i % 2 === 0 ? 52 : 32;
          c.save(); c.rotate((i * Math.PI) / 8);
          for (const side of [-1, 1]) { c.fillStyle = side > 0 ? 'rgb(92 48 30 / .72)' : 'rgb(244 232 200 / .9)'; c.beginPath(); c.moveTo(0, -r); c.lineTo(side * r * 0.13, -r * 0.2); c.lineTo(0, 0); c.fill(); }
          c.strokeStyle = 'rgb(82 44 28 / .6)'; c.lineWidth = 0.9; c.beginPath(); c.moveTo(0, -r); c.lineTo(r * 0.13, -r * 0.2); c.lineTo(0, 0); c.lineTo(-r * 0.13, -r * 0.2); c.closePath(); c.stroke();
          c.restore();
        }
        c.strokeStyle = 'rgb(82 44 28 / .55)'; c.lineWidth = 1.4; c.beginPath(); c.arc(0, 0, 42, 0, 7); c.stroke();
      });
      // Stains and folds
      for (let i = 0; i < 90; i++) { const r = rand(20, 150), a = rand(3), v = rand(0.008, 0.028); wrap(rand(S), rand(S), r, (c) => { c.rotate(a); oval(c, r, rand(0.5, 1), `rgb(112 74 32 / ${v})`); }); }
      for (const [w, h, px, py] of [[2, S, 0, 0], [2, S, 600, 0], [S, 2, 0, 0], [S, 2, 0, 600]]) { x.fillStyle = 'rgb(90 62 30 / .2)'; x.fillRect(px, py, w, h); x.fillStyle = 'rgb(255 246 218 / .3)'; x.fillRect(px + (w === 2 ? 2 : 0), py + (h === 2 ? 2 : 0), w, h); }
    }, 7, 1200),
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
const wanted = process.argv.slice(2);
for (const [name, url] of Object.entries(await page.evaluate(draw))) {
  if (wanted.length && !wanted.includes(name)) continue;
  const data = Buffer.from(url.split(',')[1], 'base64');
  writeFileSync(new URL(`../src/assets/materials/${name}.${url.startsWith('data:image/png') ? 'png' : 'jpg'}`, import.meta.url), data);
  console.log(name, data.length);
}
await browser.close();
