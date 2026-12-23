// Cuts the sheets of filter drawings into their panels (public/assets/filters/*.webp).
// The sheets are made with Gemini (Nano Banana 3) from Coqui's model sheet and the pastel
// palette; prompts and choices in brand/README.md. Panels are found by their white gutters.
// The same look for every tile: a square window around the object, which fills 88 % of it.
// Run from mano/ (needs Edge):  node brand/filters/slice.mjs <sheet.webp> all similar heavy …
// with one name per panel, in reading order; «-» skips a panel.
import { chromium } from '@playwright/test';
import fs from 'node:fs';
const [sheet, ...NAMES] = process.argv.slice(2);
const browser = await chromium.launch({ channel: 'msedge' }), page = await browser.newPage();
const parts = await page.evaluate(async src => {
  const img = new Image(); img.src = src; await img.decode();
  const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const g = c.getContext('2d'); g.drawImage(img, 0, 0);
  const { data: d } = g.getImageData(0, 0, c.width, c.height), white = (x, y) => { const i = (y * c.width + x) * 4; return d[i] > 243 && d[i + 1] > 243 && d[i + 2] > 243; };
  // A column (or row) belongs to a panel when hardly any of its sampled pixels are white.
  const runs = (n, m, at) => { const out = []; let start = -1; for (let a = 0; a <= n; a++) { let w = 0, t = 0; if (a < n) for (let b = m * .04 | 0; b < m * .96; b += 3) { t++; if (at(a, b)) w++; } const inside = a < n && w / t < .5; if (inside && start < 0) start = a; if (!inside && start >= 0) { if (a - start > n * .08) out.push([start, a]); start = -1; } } return out; };
  const cols = runs(c.width, c.height, (x, y) => white(x, y)), rows = runs(c.height, c.width * .7 | 0, (y, x) => white(x + (c.width * .15 | 0), y));
  // The tile is 79×118 pt: W×H below keeps that shape. The object is what differs from the
  // panel's flat colour; the window is centred on it, never leaving the panel (the rest is its colour).
  const out = [], W = 360, H = 540;
  for (const [y0, y1] of rows) for (const [x0, x1] of cols) {
    const i0 = ((y0 + 14) * c.width + x0 + 14) * 4, flat = [d[i0], d[i0 + 1], d[i0 + 2]];
    let l = x1, r = x0, t = y1, u = y0;
    for (let y = y0 + 12; y < y1 - 12; y += 2) for (let x = x0 + 12; x < x1 - 12; x += 2) { const i = (y * c.width + x) * 4; if (Math.abs(d[i] - flat[0]) + Math.abs(d[i + 1] - flat[1]) + Math.abs(d[i + 2] - flat[2]) > 90) { l = Math.min(l, x); r = Math.max(r, x); t = Math.min(t, y); u = Math.max(u, y); } }
    const w = Math.max((r - l) / .88, (u - t) / .88 * W / H), h = w * H / W, x = (l + r) / 2 - w / 2, y = (t + u) / 2 - h / 2;
    const p = document.createElement('canvas'); p.width = W; p.height = H; const q = p.getContext('2d'), k = W / w; q.fillStyle = `rgb(${flat})`; q.fillRect(0, 0, W, H); q.imageSmoothingQuality = 'high';
    const sx = Math.max(x, x0 + 8), sy = Math.max(y, y0 + 8), ex = Math.min(x + w, x1 - 8), ey = Math.min(y + h, y1 - 8);
    q.drawImage(img, sx, sy, ex - sx, ey - sy, (sx - x) * k, (sy - y) * k, (ex - sx) * k, (ey - sy) * k); out.push(p.toDataURL('image/webp', .9));
  }
  return { out, cols, rows };
}, 'data:image/webp;base64,' + fs.readFileSync(sheet).toString('base64'));
await browser.close();
if (parts.out.length !== NAMES.length) throw new Error(`expected ${NAMES.length} panels, found ${parts.out.length}: ${JSON.stringify([parts.cols, parts.rows])}`);
fs.mkdirSync('public/assets/filters', { recursive: true });
NAMES.forEach((name, i) => { if (name === '-') return; fs.writeFileSync(`public/assets/filters/${name}.webp`, Buffer.from(parts.out[i].split(',')[1], 'base64')); });
console.log('panels', JSON.stringify([parts.cols, parts.rows]));
