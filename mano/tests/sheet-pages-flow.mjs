// Moving between the pages of the sheet: the page that left is never painted again in its place
// (one frame of it was a visible flash, 2026-12-23), and a sideways finger carries the pages.
import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';
import { installAppleFixture } from './apple-fixture.mjs';
const url = process.env.APPLE_AUDIT_URL || 'http://127.0.0.1:4186/native.html', results = [];
const browser = await chromium.launch({ channel: process.env.APPLE_BROWSER_CHANNEL || 'msedge', headless: true });
try {
  for (const language of ['es', 'ar']) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true }), side = language === 'ar' ? -1 : 1;
    await context.addInitScript(installAppleFixture, { language });
    const page = await context.newPage(), errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.goto(url); await page.locator('.photo-card.front').waitFor(); await page.waitForFunction(() => !document.querySelector('.splash-lockup'));
    await page.locator('#filter-trigger').click(); await page.locator('.notes').waitFor(); await page.waitForTimeout(700);
    const flashes = (selector, index) => page.evaluate(async ([selector, index]) => {
      const old = [...document.querySelectorAll('.page:not(.is-away)')], gone = new Set(); let count = 0;
      const look = () => { for (const el of old) { if (!el.isConnected || !el.classList.contains('is-away')) continue; const style = getComputedStyle(el), box = el.getBoundingClientRect(); if (style.display === 'none' || +style.opacity < .05 || !box.width) continue; if (Math.abs(box.left - el.parentElement.getBoundingClientRect().left) > 4) gone.add(el); else if (gone.has(el)) count++; } };
      document.querySelectorAll(selector)[index].click();
      for (const start = performance.now(); performance.now() - start < 620;) { await new Promise(requestAnimationFrame); look(); await new Promise(done => { const m = new MessageChannel(); m.port1.onmessage = done; m.port2.postMessage(0); }); look(); }
      return count;
    }, [selector, index]);
    for (const [name, selector, index] of [['to Ajustes', '.sheet-tabs button', 1], ['to a detail', '.nav-row', 1], ['back', '.sheet-back button', 0], ['to Filtros', '.sheet-tabs button', 0]]) { assert.equal(await flashes(selector, index), 0, `${language} ${name}: the page that left was painted again`); await page.waitForTimeout(150); }
    results.push(`${language}: no flash`);
    const cdp = await context.newCDPSession(page), touch = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
    const swipe = async (dx, { dy = 0, ms = 14, steps = 9 } = {}) => { const x = dx * side < 0 ? 330 : 60; await touch('touchStart', [{ x, y: 560, id: 1 }]); for (let k = 1; k <= steps; k++) { await touch('touchMove', [{ x: x + dx * side * k / steps, y: 560 + dy * k / steps, id: 1 }]); await page.waitForTimeout(ms); } await touch('touchEnd', []); await page.waitForTimeout(560); };
    const tab = () => page.locator('.sheet-tabs button').evaluateAll(all => all.findIndex(b => b.getAttribute('aria-current') === 'page')), deep = () => page.locator('.sheet-bar.is-deep').count();
    const chosen = () => page.locator('.note[aria-pressed=true]').getAttribute('data-set');
    await swipe(230); assert.equal(await tab(), 0, 'nothing before Filtros');
    await swipe(-60, { ms: 45 }); assert.equal(await tab(), 0, 'a short slow drag comes back');
    await swipe(-50, { dy: -240 }); assert.equal(await tab(), 0, 'scrolling never changes page');
    await swipe(-230); assert.equal(await tab(), 1); assert.equal(await chosen(), 'all', 'the card under the finger was not pressed');
    await page.locator('.nav-row').nth(1).click(); await page.waitForTimeout(500);
    await swipe(-200); assert.equal(await deep(), 1, 'inside a detail there is nothing beside'); await swipe(220); assert.equal(await deep(), 0, 'and to the other side it goes back'); assert.equal(await tab(), 1);
    await swipe(230); assert.equal(await tab(), 0);
    assert.equal(await page.locator('.page').evaluateAll(all => all.filter(e => getComputedStyle(e).display !== 'none').length), 1, 'one page left on screen');
    assert.deepEqual(errors, []); results.push(`${language}: swipes`); await context.close();
  }
  console.log('PASS sheet pages', results.join('; '));
} catch (e) { console.log('FAIL sheet pages', e.message, '| passed:', results.join('; ')); process.exitCode = 1; } finally { await browser.close(); }
