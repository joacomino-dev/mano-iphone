// Cuts the 4×2 sheet of filter drawings into its eight panels (public/assets/filters/*.webp).
// The sheets are made with Gemini (Nano Banana 3) from Coqui's model sheet and the pastel
// palette; prompts and choices in brand/README.md. Panels are found by their white gutters.
// Run from mano/: node brand/filters/slice.mjs <sheet.jpeg> [names…] (needs Edge).
import { chromium } from '@playwright/test';
import fs from 'node:fs';
const [sheet, ...only] = process.argv.slice(2);
const NAMES = ['all', 'similar', 'heavy', 'lowQuality', 'text', 'screenshots', 'later', 'favorites'];
const browser = await chromium.launch({ channel: 'msedge' }), page = await browser.newPage();
const parts = await page.evaluate(async src => {
  const img = new Image(); img.src = src; await img.decode();
  const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const g = c.getContext('2d'); g.drawImage(img, 0, 0);
  const { data: d } = g.getImageData(0, 0, c.width, c.height), white = (x, y) => { const i = (y * c.width + x) * 4; return d[i] > 243 && d[i + 1] > 243 && d[i + 2] > 243; };
  // A column (or row) belongs to a panel when hardly any of its sampled pixels are white.
  const runs = (n, m, at) => { const out = []; let start = -1; for (let a = 0; a <= n; a++) { let w = 0, t = 0; if (a < n) for (let b = m * .04 | 0; b < m * .96; b += 3) { t++; if (at(a, b)) w++; } const inside = a < n && w / t < .5; if (inside && start < 0) start = a; if (!inside && start >= 0) { if (a - start > n * .08) out.push([start, a]); start = -1; } } return out; };
  const cols = runs(c.width, c.height, (x, y) => white(x, y)), rows = runs(c.height, c.width * .7 | 0, (y, x) => white(x + (c.width * .15 | 0), y));
  const out = [];
  for (const [y0, y1] of rows) for (const [x0, x1] of cols) {
    const inset = 5, w = x1 - x0 - inset * 2, h = y1 - y0 - inset * 2, W = 360, H = Math.round(W * h / w), p = document.createElement('canvas'); p.width = W; p.height = H;
    const q = p.getContext('2d'); q.imageSmoothingQuality = 'high'; q.drawImage(img, x0 + inset, y0 + inset, w, h, 0, 0, W, H); out.push(p.toDataURL('image/webp', .9));
  }
  return { out, cols, rows };
}, 'data:image/jpeg;base64,' + fs.readFileSync(sheet).toString('base64'));
await browser.close();
if (parts.out.length !== 8) throw new Error(`expected 8 panels, found ${parts.out.length}: ${JSON.stringify([parts.cols, parts.rows])}`);
fs.mkdirSync('public/assets/filters', { recursive: true });
NAMES.forEach((name, i) => { if (only.length && !only.includes(name)) return; fs.writeFileSync(`public/assets/filters/${name}.webp`, Buffer.from(parts.out[i].split(',')[1], 'base64')); });
console.log('panels', JSON.stringify([parts.cols, parts.rows]));
