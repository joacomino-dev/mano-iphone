// The home-screen widget (user, 2026-12-22): «1 hora / 1 día / 1 semana / 1 mes» open the pile
// with that stretch of time, from a cold start, over an open sheet and after a finished round.
// The native side is played by the fixture; the real links need a phone or emulator.
import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import {installAppleFixture} from './apple-fixture.mjs';
const url=process.env.APPLE_AUDIT_URL||'http://127.0.0.1:4186/native.html';
const browser=await chromium.launch({channel:process.env.APPLE_BROWSER_CHANNEL||'msedge',headless:true});
const results=[],errors=[];
const library=()=>{const f=window.appleFixture,at=[.5,5,30,24*5,24*20,24*200];f.assets=at.map((hours,i)=>({id:`w-${i}`,kind:'photo',date:Date.now()-hours*3600000,width:1000,height:1500,duration:0,demo:true,bytes:1e6}));};
const open=async(extra)=>{const context=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'});await context.addInitScript(installAppleFixture,{});await context.addInitScript(library);if(extra)await context.addInitScript(extra);
 const page=await context.newPage();page.setDefaultTimeout(15000);page.on('pageerror',e=>errors.push(e.message));await page.goto(url);return [context,page];};
const ready=async page=>{await page.waitForFunction(()=>document.querySelectorAll('.photo-card.front').length===1);await page.waitForFunction(()=>!document.querySelector('.splash-lockup'));};
const tap=(page,range)=>page.evaluate(r=>window.appleFixture.emit('openReview',{range:r}),range);
const total=(page,n)=>page.waitForFunction(n=>new RegExp(`de ${n} `).test(document.querySelector('[role=progressbar]')?.getAttribute('aria-label')??''),n);
try{
 let [context,page]=await open();await ready(page);await total(page,6);
 for(const [range,n] of [['1h',1],['24h',2],['7d',4],['30d',5]]){await tap(page,range);await total(page,n);}
 results.push('four ranges');
 await tap(page,'1y; drop');await tap(page,undefined);await page.waitForTimeout(300);await total(page,5);
 results.push('anything else is ignored');
 // Over an open sheet with another filter: the sheet closes and that filter goes.
 await page.locator('#filter-trigger').click();await page.locator('[data-set=screenshots]').click();await page.getByRole('button',{name:'Aplicar filtros'}).click();
 await page.locator('.empty-state').waitFor();await page.locator('#filter-trigger').click();await page.locator('.albums').waitFor();
 await tap(page,'7d');await page.waitForFunction(()=>!document.querySelector('.native-sheet'));await ready(page);await total(page,4);
 results.push('closes what is open and replaces the filter');
 // While Photos is deleting, the request waits; then a new round starts by itself (synthetic library).
 await page.evaluate(()=>{window.appleFixture.deleteMode='all';window.appleFixture.holdDelete=true;});
 await page.getByRole('button',{name:'Eliminar',exact:true}).click();await page.locator('#review-trigger[aria-disabled=false]').click();
 await page.locator('.native-sheet').getByRole('button',{name:/^Eliminar 1/}).click();
 await page.waitForFunction(()=>window.appleFixture.pendingDeletes?.length===1);
 await tap(page,'30d');await page.waitForTimeout(400);
 assert.equal(await page.locator('.native-sheet').count(),1,'nothing moves until Photos answers');
 await page.evaluate(()=>window.appleFixture.pendingDeletes.shift()());
 await page.waitForFunction(()=>!document.querySelector('.native-sheet'));await ready(page);await total(page,4);
 results.push('waits for a deletion in progress');
 results.push('starts a round after a finished one');
 await context.close();
 // Cold start: the native side hands the link over as soon as the app listens.
 [context,page]=await open(()=>{const wait=setInterval(()=>{if(window.appleFixture?.listeners?.openReview){clearInterval(wait);window.appleFixture.emit('openReview',{range:'24h'});}},1);});
 await ready(page);await total(page,2);await context.close();
 results.push('cold start');
 assert.deepEqual(errors,[]);console.log('PASS',results.join('; '));
}catch(e){console.log('FAIL widget flow',e.message,'| passed:',results.join('; '));process.exitCode=1;}finally{await browser.close();}
