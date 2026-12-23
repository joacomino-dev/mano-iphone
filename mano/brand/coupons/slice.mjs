// Cuts the two sheets of ticket drawings (three panels each) into public/assets/coupons/.
// Not bought: year, forever, coffee. Bought: the same with «-yours». Prompts in brand/README.md.
// Run from mano/ (needs Edge): node brand/coupons/slice.mjs
import { chromium } from '@playwright/test';
import fs from 'node:fs';
// Square windows on the 2688×1512 sheets, inside each panel's dark border: Coqui with some air around (user, 2026-12-23).
const WINDOWS = { year: [110, 400, 756], forever: [984, 392, 760], coffee: [1842, 440, 716] };
const YOURS = { year: [66, 354, 798], forever: [984, 392, 760], coffee: [1882, 430, 726] };
const browser = await chromium.launch({ channel: 'msedge' }), page = await browser.newPage();
for (const [sheet, windows, suffix] of [['new', WINDOWS, ''], ['yours', YOURS, '-yours']]) {
  const src = 'data:image/webp;base64,' + fs.readFileSync(`brand/coupons/${sheet}.webp`).toString('base64');
  for (const [name, [x, y, side]] of Object.entries(windows)) {
    const out = await page.evaluate(async ([src, x, y, side]) => { const img = new Image(); img.src = src; await img.decode(); const c = document.createElement('canvas'); c.width = c.height = 384; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(img, x, y, side, side, 0, 0, 384, 384); return c.toDataURL('image/webp', .9); }, [src, x, y, side]);
    fs.writeFileSync(`public/assets/coupons/${name}${suffix}.webp`, Buffer.from(out.split(',')[1], 'base64'));
  }
}
await browser.close();
