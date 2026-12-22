// Filtros (user, 2026-12-22): the thin bar first, then small paper cards with the person's own
// photos, how many and how heavy; duplicates open grouped. Seven languages, narrow phones.
// Edge + synthetic bridge. FILTERS_SHOTS=<folder> also saves screenshots.
import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import {installAppleFixture} from './apple-fixture.mjs';
const url=process.env.APPLE_AUDIT_URL||'http://127.0.0.1:4186/native.html',shots=process.env.FILTERS_SHOTS;
const browser=await chromium.launch({channel:process.env.APPLE_BROWSER_CHANNEL||'msedge',headless:true});
const results=[],errors=[];
async function open(options={},viewport={width:390,height:844},change){
 const context=await browser.newContext({viewport,reducedMotion:'reduce',deviceScaleFactor:2});
 await context.addInitScript(installAppleFixture,options);if(change)await context.addInitScript(change);
 const page=await context.newPage();page.setDefaultTimeout(15000);page.on('pageerror',e=>errors.push(e.message));await page.goto(url);
 await page.locator('.photo-card.front').waitFor();await page.waitForFunction(()=>!document.querySelector('.splash-lockup'));
 return [context,page];
}
// Twelve photos: two groups of similar ones (2 + 3), one screenshot; 2019 to 2023.
const library=()=>{const f=window.appleFixture;f.assets=Array.from({length:12},(_,i)=>({id:`p-${i}`,kind:'photo',date:Date.UTC(2019+Math.floor(i/3),5,10+i),width:1000,height:1500,duration:0,hasLocation:false,bytes:1000000,screenshot:i===11}));
 f.analysisResult={groups:[['p-0','p-1'],['p-4','p-5','p-6']],skipped:0,cancelled:false};};
const sheet=async page=>{await page.locator('#filter-trigger').click();await page.locator('.notes').waitFor();await page.waitForTimeout(500);};
const facts=(page,set)=>page.locator(`[data-set=${set}] .note-facts`).innerText();
try{
 let [context,page]=await open({measured:true},undefined,library);
 await page.waitForFunction(()=>window.appleFixture.calls.some(c=>c.method==='analyze'));
 await sheet(page);
 const [bar,notes]=await Promise.all([page.locator('.tune-bar').boundingBox(),page.locator('.notes').boundingBox()]);
 assert.ok(bar.y<notes.y&&bar.height<=52,`thin bar above the cards (${bar.height})`);
 await page.waitForFunction(()=>/2 grupos/.test(document.querySelector('[data-set=similar] .note-facts')?.innerText??''));
 assert.match(await facts(page,'similar'),/2 grupos\s+hasta 3\sMB/);
 assert.match(await facts(page,'all'),/12 fotos\s+12\sMB/);
 assert.match(await facts(page,'later'),/Vacío/);
 const order=await page.locator('.note').evaluateAll(all=>all.map(e=>[e.dataset.set,e.classList.contains('is-empty')]));
 assert.equal(order[0][0],'all');assert.ok(order.findIndex(o=>o[1])>order.findLastIndex(o=>!o[1]),'empty sets go last');
 assert.equal(await page.locator('[data-set=screenshots] .is-shy').count(),1,'a chat or a paper is not readable on the cover');
 assert.equal(await page.getByRole('button',{name:'Ver 12 fotos'}).count(),1,'the button says what it opens');
 // Kept favourites rest: the card and the button agree, and the line explains the difference.
 assert.ok((await page.locator('.sheet-tabs button').first().boundingBox()).height>=44);
 await page.waitForFunction(()=>document.querySelector('[data-set=similar] img')&&document.querySelector('[data-set=screenshots] img'));
 assert.equal(await page.locator('.filter-reset').count(),0,'nothing to reset with the defaults');
 // «Un poco de todo» is a card like the others; an empty set shows its own drawing.
 await page.waitForFunction(()=>document.querySelector('[data-set=all] img:not(.note-art)')&&document.querySelector('[data-set=later] img.note-art')?.naturalWidth>0);
 results.push('bar, counts, weights and own photos');
 // 2019 whole, without paging month by month.
 await page.getByRole('button',{name:/^Fecha:/}).click();await page.getByRole('button',{name:'Elegir fechas'}).click();
 await page.getByLabel('Año',{exact:true}).selectOption('2019');await page.getByRole('button',{name:'Todo el año'}).click();
 assert.equal(await page.getByRole('button',{name:'Fecha: 2019'}).count(),1);
 assert.match(await facts(page,'all'),/3 fotos/);assert.match(await facts(page,'similar'),/1 grupo\s+hasta 1\sMB/);
 await page.locator('.filter-reset').click();assert.equal(await page.locator('.tune-panel').count(),0);
 results.push('a whole year in one tap; every card follows the bar');
 // Duplicates: a pile of groups only.
 await page.locator('[data-set=similar]').click();assert.equal(await page.locator('[data-set=similar]').getAttribute('aria-pressed'),'true');
 if(shots){await page.waitForTimeout(400);await page.screenshot({path:`${shots}/filters-390.png`});}
 await page.getByRole('button',{name:'Ver 5 fotos'}).click();await page.waitForFunction(()=>!document.querySelector('.native-sheet'));
 await page.waitForFunction(()=>document.querySelectorAll('.photo-card').length>=2);
 // Saved a moment later (the app batches its writes).
 await page.waitForFunction(()=>JSON.parse(localStorage.getItem('cocowash-library-session-v1')??'{}').filter?.smart==='similar');
 results.push('duplicates open as groups');
 await context.close();
 // Nothing on the phone: no picture, never a download; the weight is not invented.
 [context,page]=await open({nativeMedia:true,cloudOffline:true},undefined,()=>{for(const a of window.appleFixture.assets)delete a.bytes;});
 await sheet(page);await page.waitForTimeout(600);
 assert.equal(await page.locator('.note img:not(.note-art)').count(),0);assert.equal(await page.locator('.note img.note-art').count(),8);assert.match(await facts(page,'all'),/3 fotos\s+Peso sin medir/);
 results.push('iCloud-only library: drawings and «Peso sin medir»');
 await context.close();
 // Four pages at a time: each check is independent.
 const cases=['es','en','fr','de','it','ar','ja'].flatMap(language=>[320,375].map(width=>({language,width})));
 const check=async({language,width})=>{
  const [context,page]=await open({measured:true,language},{width,height:667},library);await sheet(page);
  const bad=await page.evaluate(()=>{const out=[],b=document.querySelector('.filters-panel').getBoundingClientRect();
   for(const e of document.querySelectorAll('.tune-cell,.tune-name,.tune-now,.note,.note-label strong,.note-facts,.filter-apply button,.sheet-tabs button')){const r=e.getBoundingClientRect();
    if(r.left<b.left-4||r.right>b.right+4||(!e.matches('.note')&&e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).display!=='inline'))out.push(`${e.className||e.tagName}:${e.innerText.slice(0,30)}`);}return out;});
  if(shots)await page.screenshot({path:`${shots}/filters-${language}-${width}.png`});
  await context.close();return bad.length?[`${language} ${width}: ${bad.join(', ')}`]:[];
 };
 const outside=(await Promise.all([0,1,2,3].map(async()=>{const found=[];for(let next;(next=cases.shift());)found.push(...await check(next));return found;}))).flat();
 assert.deepEqual(outside,[],'text or notes out of their box');
 results.push('seven languages at 320 and 375 pt');
 assert.deepEqual(errors,[]);
 console.log('PASS',results.join('; '));
}catch(e){console.log('FAIL filters flow',e.message,'| passed:',results.join('; '));process.exitCode=1;}finally{await browser.close();}
