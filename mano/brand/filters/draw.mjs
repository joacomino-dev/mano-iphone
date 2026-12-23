// The filter cards drawn as SVG, exported at the size of the others (360×540 webp).
// Run from mano/ (needs Edge): node brand/filters/draw.mjs
import { chromium } from '@playwright/test';
import fs from 'node:fs';
const browser = await chromium.launch({ channel: 'msedge' }), page = await browser.newPage();
for (const name of ['screenshots']) {
  const src = 'data:image/svg+xml;base64,' + fs.readFileSync(`brand/filters/${name}.svg`).toString('base64');
  const out = await page.evaluate(async src => { const i = new Image(); i.src = src; await i.decode(); const c = document.createElement('canvas'); c.width = 360; c.height = 540; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(i, 0, 0, 360, 540); return c.toDataURL('image/webp', .92); }, src);
  fs.writeFileSync(`public/assets/filters/${name}.webp`, Buffer.from(out.split(',')[1], 'base64'));
}
await browser.close();
