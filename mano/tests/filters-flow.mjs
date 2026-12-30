// Filtros (user, 2026-12-22): the thin bar first, then one small box per kind with its drawing, how many and how heavy; duplicates open grouped. Seven languages, narrow phones.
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
 assert.match(await facts(page,'similar'),/2 grupos\s+≈3\sMB/);
 assert.match(await facts(page,'all'),/12 fotos\s+12\sMB/);
 assert.match(await facts(page,'later'),/Vacío/);
 assert.equal(await page.getByTestId('filter-count').innerText(),'12 fotos','the foot says how many there are');
 // Kept favourites rest: the card and the button agree, and the line explains the difference.
 assert.ok((await page.locator('.sheet-tabs button').first().boundingBox()).height>=44);
 // Always the drawings, never one of the person's photos, in a fixed order and all in view.
 assert.equal(await page.locator('.note img[src^="/assets/filters/"]').count(),8);assert.equal(await page.locator('.note img').count(),8);
 assert.ok(await page.locator('.note img').evaluateAll(all=>all.every(i=>i.complete&&i.naturalWidth>0)),'every drawing loads');
 assert.ok((await page.locator('.note').last().boundingBox()).y+(await page.locator('.note').last().boundingBox()).height<=(await page.locator('.filter-foot').boundingBox()).y,'the eight fit without scrolling at 390×844');
 assert.equal(await page.locator('.filter-reset.is-on').count(),0,'nothing to reset with the defaults');
 results.push('bar, counts, weights and drawings');
 // 2019 whole, without paging month by month.
 await page.getByRole('button',{name:/^Fecha:/}).click();await page.getByRole('button',{name:'Elegir fechas'}).click();
 await page.getByLabel('Año',{exact:true}).selectOption('2019');await page.getByRole('button',{name:'Todo el año'}).click();
 assert.equal(await page.getByRole('button',{name:'Fecha: 2019'}).count(),1);
 assert.match(await facts(page,'all'),/3 fotos/);assert.match(await facts(page,'similar'),/1 grupo\s+≈1\sMB/);
 await page.locator('.filter-reset').click();await page.locator('.tune-panel').waitFor({state:'detached'});
 results.push('a whole year in one tap; every card follows the bar');
 // Duplicates: a pile of groups only.
 await page.locator('[data-set=similar]').click();assert.equal(await page.locator('[data-set=similar]').getAttribute('aria-pressed'),'true');
 if(shots){await page.waitForTimeout(400);await page.screenshot({path:`${shots}/filters-390.png`});}
 assert.equal(await page.getByTestId('filter-count').innerText(),'5 fotos');
 // Nothing to confirm (user, 2026-12-29): closing right after the touch leaves it on.
 await page.locator('.native-sheet>header button').click();await page.waitForFunction(()=>!document.querySelector('.native-sheet'));
 await page.waitForFunction(()=>document.querySelectorAll('.photo-card').length>=2);
 // Saved a moment later (the app batches its writes).
 await page.waitForFunction(()=>JSON.parse(localStorage.getItem('cocowash-library-session-v1')??'{}').filter?.kinds?.join()==='similar');
 results.push('duplicates open as groups, without confirming');
 // Several at once: any of them; one tap, all of them; «Un poco de todo» takes them off; and the pile follows each touch.
 const count=()=>page.getByTestId('filter-count').innerText(),pressed=()=>page.locator('.note[aria-pressed=true]').evaluateAll(all=>all.map(n=>n.dataset.set).join());
 await sheet(page);await page.locator('[data-set=screenshots]').click();assert.equal(await pressed(),'similar,screenshots');assert.equal(await count(),'6 fotos');
 const join=page.locator('.filter-join');assert.equal((await join.innerText()).trim(),'Duplicadas o Capturas');assert.match(await facts(page,'screenshots'),/1 foto/,'each card still says what it holds');
 await page.waitForFunction(()=>/\/6$/.test(document.querySelector('.pile-count')?.textContent.trim()??''));
 await join.click();assert.equal((await join.innerText()).trim(),'Duplicadas y Capturas');assert.equal(await count(),'0 fotos');assert.match(await page.locator('.filter-foot').innerText(),/No hay ninguna así/);
 // Air between the way back, what is on and what is said about it (user, 2026-12-29: they were touching).
 const air=await page.evaluate(()=>{const box=e=>e.getBoundingClientRect(),tags=[...document.querySelectorAll('.filter-said li')].map(box),reset=box(document.querySelector('.filter-reset')),note=box(document.querySelector('.filter-foot p'));return [Math.min(...tags.map(t=>t.top))-reset.bottom,note.top+parseFloat(getComputedStyle(document.querySelector('.filter-foot p')).paddingTop)-Math.max(...tags.map(t=>t.bottom))];});assert.ok(air.every(gap=>gap>=8),`nothing touches in the foot: ${air}`);
 await join.click();await page.locator('[data-set=similar]').click();assert.equal(await count(),'1 foto');assert.equal(await join.count(),0);
 await page.locator('[data-set=all]').click();assert.equal(await pressed(),'all');assert.equal(await count(),'12 fotos');assert.equal(await page.locator('.filter-reset.is-on').count(),0);
 await page.waitForFunction(()=>!JSON.parse(localStorage.getItem('cocowash-library-session-v1')??'{}').filter?.kinds);
 // With a date half chosen: from that day on, and «Elegir fechas» alone filters nothing.
 await page.getByRole('button',{name:/^Fecha:/}).click();await page.getByRole('button',{name:'Elegir fechas'}).click();assert.equal(await count(),'12 fotos');assert.equal(await page.locator('.filter-reset.is-on').count(),0);
 await page.getByLabel('Año',{exact:true}).selectOption('2021');await page.getByLabel('Mes',{exact:true}).selectOption('0');await page.getByRole('button',{name:/^1 de enero de 2021$/}).click();
 assert.equal(await count(),'6 fotos');assert.match(await page.locator('.filter-said').innerText(),/Desde el 1 de enero de 2021/);
 await page.waitForFunction(()=>JSON.parse(localStorage.getItem('cocowash-library-session-v1')??'{}').filter?.from==='2021-01-01');
 results.push('several at once, any or all, each touch already on');
 await context.close();
 // Nothing on the phone: no picture, never a download; the weight is not invented.
 [context,page]=await open({nativeMedia:true,cloudOffline:true},undefined,()=>{for(const a of window.appleFixture.assets)delete a.bytes;});
 await sheet(page);await page.waitForTimeout(600);
 assert.match(await facts(page,'all'),/3 fotos\s+Sin medir/);
 results.push('iCloud-only library: «Sin medir»');
 await context.close();
 // Four pages at a time: each check is independent.
 const cases=['es','en','fr','de','it','ar','ja'].flatMap(language=>[320,375].map(width=>({language,width})));
 const check=async({language,width})=>{
  const [context,page]=await open({measured:true,language},{width,height:667},library);await sheet(page);
  // With something chosen, so «Resetear» is on screen and is measured too.
  for(const i of [1,2,5])await page.locator('.note').nth(i).click();await page.waitForTimeout(450);
  const bad=await page.evaluate(()=>{const out=[],b=document.querySelector('.filters-panel').getBoundingClientRect();
   for(const e of document.querySelectorAll('.tune-cell,.tune-name,.tune-now,.note,.note-text strong,.note-facts,.note-facts b,.filter-now,.filter-foot button:not([inert]),.sheet-tabs button')){const r=e.getBoundingClientRect();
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
