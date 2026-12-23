// «Coqui's own photos» for the welcome and the practice: cuts a sheet of three tall scenes into
// 2:3 pictures (public/assets/coqui/*.webp). Sheets made with Gemini (Nano Banana 3) from Coqui's
// model sheet; prompts in brand/README.md. `name:bias` keeps the top (0) … bottom (1) when cropping;
// `name:bias:shake` also smears it, for the photo taken by accident.
// Run from mano/: node brand/coqui-photos/slice.mjs <sheet.webp> beach:.8 flowers:.5 birthday:.4
import { chromium } from '@playwright/test';
import fs from 'node:fs';
const [sheet, ...names] = process.argv.slice(2), want = names.map(n => n.split(':'));
const browser = await chromium.launch({ channel: 'msedge' }), page = await browser.newPage();
const out = await page.evaluate(async ([src, bias, shake]) => {
  const img = new Image(); img.src = src; await img.decode();
  const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const g = c.getContext('2d'); g.drawImage(img, 0, 0);
  const { data: d } = g.getImageData(0, 0, c.width, c.height), white = (x, y) => { const i = (y * c.width + x) * 4; return d[i] > 246 && d[i + 1] > 246 && d[i + 2] > 246; };
  const runs = (n, m, at) => { const r = []; let start = -1; for (let a = 0; a <= n; a++) { let w = 0, t = 0; if (a < n) for (let b = m * .06 | 0; b < m * .94; b += 3) { t++; if (at(a, b)) w++; } const inside = a < n && w / t < .9; if (inside && start < 0) start = a; if (!inside && start >= 0) { if (a - start > n * .1) r.push([start, a]); start = -1; } } return r; };
  const cols = runs(c.width, c.height, (x, y) => white(x, y)), [rows] = [runs(c.height, c.width, (y, x) => white(x, y))];
  const [y0, y1] = rows[0], inset = 14;
  return { cols, rows, pics: cols.map(([x0, x1], k) => { const w = x1 - x0 - inset * 2, full = y1 - y0 - inset * 2, h = Math.min(full, w * 1.5), y = y0 + inset + (full - h) * bias[k], W = 800, H = Math.round(W * h / w), p = document.createElement('canvas'); p.width = W; p.height = H;
    const q = p.getContext('2d'); q.imageSmoothingQuality = 'high'; q.drawImage(img, x0 + inset, y, w, h, 0, 0, W, H);
    if (shake[k]) { const sharp = document.createElement('canvas'); sharp.width = W; sharp.height = H; sharp.getContext('2d').drawImage(p, 0, 0); const n = 24; q.filter = 'blur(2.5px)';
      for (let i = 0; i < n; i++) { const t = i / (n - 1) - .5; q.globalAlpha = 1 / (i + 1); q.drawImage(sharp, t * shake[k] - 30, t * shake[k] * .55 - 45, W + 60, H + 90); } }
    return [p.toDataURL('image/webp', .86), W, H]; }) };
}, ['data:image/webp;base64,' + fs.readFileSync(sheet).toString('base64'), want.map(([, b]) => Number(b ?? .5)), want.map(([, , m]) => Number(m ?? 0))]);
await browser.close();
console.log(JSON.stringify([out.cols, out.rows]));
if (out.pics.length !== want.length) throw new Error(`expected ${want.length} scenes, found ${out.pics.length}`);
out.pics.forEach(([url, W, H], k) => { const f = `public/assets/coqui/${want[k][0]}.webp`; fs.writeFileSync(f, Buffer.from(url.split(',')[1], 'base64')); console.log(f, W, H, fs.statSync(f).size); });
