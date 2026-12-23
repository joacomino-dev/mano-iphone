// «Menta Coqui» (2026-12-22): the decision stamps' flat fields moved to the pastel palette,
// Coqui and the outlines untouched. Colour only, in OKLab, weighted by how much of the old
// field each pixel holds, so the edges keep their antialiasing.
// Run from mano/: node brand/stamps/pastel.mjs <folder with the previous .webp> (needs Edge).
import { chromium } from '@playwright/test';
import fs from 'node:fs';
const from = process.argv[2];
/** Per stamp. `flat`: old field → new one, reach in OKLab. `soften`: every pink and red loses
 * chroma and gains light by the same curve, so the heart keeps its own shading. `fill`: only
 * the field around Coqui (flooded from the seeds), because it shares his browns. */
const MAP = {
  keep: { flat: [['auto', '#7DC5AE', .2]] },
  discard: { flat: [['#4A5B70', '#99B8D6', .13]] },
  favorite: { soften: true },
  later: { fill: { seeds: [[.17, .5], [.8, .28], [.5, .12], [.13, .7], [.36, .84], [.62, .45], [.55, .8], [.88, .6], [.49, .69], [.373, .6]], to: '#F3D48C', reach: .14 } },
};
const browser = await chromium.launch({ channel: 'msedge' }), page = await browser.newPage();
for (const [name, map] of Object.entries(MAP)) {
  const src = 'data:image/webp;base64,' + fs.readFileSync(`${from}/${name}.webp`).toString('base64');
  const out = await page.evaluate(async ([src, map]) => {
    const img = new Image(); img.src = src; await img.decode();
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const g = c.getContext('2d'); g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height), p = d.data;
    const lin = v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4, un = v => Math.round(255 * Math.min(1, Math.max(0, v <= .0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - .055)));
    const lab = (r, g, b) => { r = lin(r); g = lin(g); b = lin(b); const l = Math.cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * b), m = Math.cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b), s = Math.cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * b);
      return [.2104542553 * l + .793617785 * m - .0040720468 * s, 1.9779984951 * l - 2.428592205 * m + .4505937099 * s, .0259040371 * l + .7827717662 * m - .808675766 * s]; };
    const rgb = ([L, a, b]) => { const l = (L + .3963377774 * a + .2158037573 * b) ** 3, m = (L - .1055613458 * a - .0638541728 * b) ** 3, s = (L - .0894841775 * a - 1.291485548 * b) ** 3;
      return [un(4.0767416621 * l - 3.3077115913 * m + .2309699292 * s), un(-1.2684380046 * l + 2.6097574011 * m - .3413193965 * s), un(-.0041960863 * l - .7034186147 * m + 1.707614701 * s)]; };
    const hex = h => lab(...[1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)));
    const W = c.width, H = c.height, px = (x, y) => (y * W + x) * 4, at = i => lab(p[i], p[i + 1], p[i + 2]), put = (i, q) => { const n = rgb(q); p[i] = n[0]; p[i + 1] = n[1]; p[i + 2] = n[2]; };
    const dist = (q, s) => Math.hypot(q[0] - s[0], q[1] - s[1], q[2] - s[2]);
    // The field's exact colour: the most frequent one at mid height, left of Coqui.
    const common = () => { const seen = new Map(); for (let y = H * .3 | 0; y < H * .7; y++) for (let x = W * .18 | 0; x < W * .3; x++) { const i = px(x, y), k = `${p[i] >> 2},${p[i + 1] >> 2},${p[i + 2] >> 2}`; seen.set(k, (seen.get(k) ?? 0) + 1); }
      return lab(...[...seen].sort((a, b) => b[1] - a[1])[0][0].split(',').map(v => v * 4 + 2)); };
    for (const [from, to, r] of map.flat ?? []) {
      const s = from === 'auto' ? common() : hex(from), t = hex(to);
      for (let i = 0; i < p.length; i += 4) if (p[i + 3]) { const q = at(i), w = Math.min(1, 1.6 * (1 - dist(q, s) / r)); if (w > 0) put(i, q.map((v, j) => v + w * (t[j] - s[j]))); }
    }
    if (map.soften) for (let i = 0; i < p.length; i += 4) if (p[i + 3]) {
      const q = at(i), hue = (Math.atan2(q[2], q[1]) * 180 / Math.PI + 360) % 360, h = hue > 180 ? hue - 360 : hue, C = Math.hypot(q[1], q[2]);
      const w = Math.min(1, Math.max(0, (38 - h) / 8)) * Math.min(1, Math.max(0, (C - .05) / .06)) * (h > -30 ? 1 : 0);
      if (w) put(i, [q[0] + w * (.93 - q[0]) * .36, q[1] * (1 - .4 * w), q[2] * (1 - .4 * w)]);
    }
    if (map.fill) {
      const t = hex(map.fill.to), mask = new Uint8Array(W * H), s = lab(...(() => { const v = [0, 0, 0]; let n = 0; for (const [x, y] of map.fill.seeds.slice(0, 4)) for (let a = -4; a < 5; a++) for (let b = -4; b < 5; b++) { const i = px((x * W | 0) + a, (y * H | 0) + b); v[0] += p[i]; v[1] += p[i + 1]; v[2] += p[i + 2]; n++; } return v.map(u => u / n); })());
      const stack = map.fill.seeds.map(([x, y]) => (y * H | 0) * W + (x * W | 0));
      while (stack.length) { const k = stack.pop(); if (mask[k] || dist(at(k * 4), s) > map.fill.reach) continue; mask[k] = 1; const x = k % W; if (x) stack.push(k - 1); if (x < W - 1) stack.push(k + 1); if (k >= W) stack.push(k - W); if (k < W * (H - 1)) stack.push(k + W); }
      const near = (k, r) => { const x = k % W, y = k / W | 0; for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) if (mask[(y + b) * W + x + a]) return true; return false; };
      const old = new Uint8ClampedArray(p);
      for (let k = 0; k < W * H; k++) { const i = k * 4, q = lab(old[i], old[i + 1], old[i + 2]);
        if (mask[k]) put(i, [t[0] + (q[0] - s[0]) * .5, t[1] + (q[1] - s[1]) * .5, t[2] + (q[2] - s[2]) * .5]);
        else if (near(k, 2) && q[0] < s[0]) { const w = Math.max(0, (q[0] - .22) / (s[0] - .22)); put(i, q.map((v, j) => v + w * (t[j] - s[j]))); } }
    }
    g.putImageData(d, 0, 0);
    return c.toDataURL('image/webp', .92);
  }, [src, map]);
  fs.writeFileSync(`public/assets/stamps/${name}.webp`, Buffer.from(out.split(',')[1], 'base64'));
}
await browser.close();
