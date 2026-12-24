// «Ver juntas» (user, 2026-12-24): a whole group of similar photos on one screen. Groups of 2, 3,
// 5, 7 and 20 mixing proportions at 320, 390 and 430 pt; nothing cropped, one tap decides and one
// «Deshacer» brings the matrix back; the large view keeps zoom and place from photo to photo;
// Arabic, seven languages, keyboard and Reduce Motion.
// Browser + synthetic bridge; not iPhone timing.
import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import {installAppleFixture} from './apple-fixture.mjs';
const url=process.env.APPLE_AUDIT_URL||'http://127.0.0.1:4186/native.html';
const browser=await chromium.launch({channel:process.env.APPLE_BROWSER_CHANNEL||'msedge',headless:true});
const results=[],SHAPES=[[3000,4000],[4000,3000],[1179,2556],[1000,1000],[4000,3000],[9000,2200]];
/** `sizes`: one group per entry, oldest first, then four loose photos. */
async function open({sizes=[8],width=390,height=844,language='es',reducedMotion='reduce',best=false,ads=false,favorites=false,shapes=SHAPES}={}){
 const context=await browser.newContext({viewport:{width,height},reducedMotion,hasTouch:true});
 await context.addInitScript(installAppleFixture,{language});
 await context.addInitScript(({sizes,shapes,best,ads,favorites})=>{const f=window.appleFixture,groups=[];let k=0;f.assets=[];
  for(const size of [...sizes,-4]){const ids=[];for(let i=0;i<Math.abs(size);i++,k++){const [width,height]=shapes[k%shapes.length],id=`fixture-${k}`;ids.push(id);f.assets.push({id,kind:'photo',date:1700000000000+k*60000,width,height,duration:0,hasLocation:false,demo:true,bytes:1000000+k,favorite:favorites,...(best&&i===Math.min(6,size-1)?{quality:.9}:{quality:.1})});}if(size>0)groups.push(ids);}
  f.analysisResult={groups,skipped:0,cancelled:false};
  if(ads){f.adFree=false;f.adReady=false;}
  localStorage.setItem('mano-similarity-v1',JSON.stringify(Object.fromEntries(groups.flatMap((ids,g)=>ids.map(id=>[id,`vision-${g}`])))));
  localStorage.setItem('cocowash-library-session-v1',JSON.stringify({version:1,active:false,seed:1,filter:{seal:'all',order:'oldest',media:'all',includeWaiting:false,...(favorites?{smart:'favorites'}:{}),v:2},context:{},updatedAt:1}));
 },{sizes,shapes,best,ads,favorites});
 const page=await context.newPage();page.setDefaultTimeout(12000);const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&!/Failed to load resource/.test(m.text()))errors.push(m.text());});
 await page.goto(url);await page.locator('.photo-card.front').waitFor();await page.waitForFunction(()=>!document.querySelector('.splash-lockup'));
 if(!favorites)await page.locator('#together-trigger').waitFor();
 return {page,context,errors,close:async()=>{assert.deepEqual(errors,[]);await context.close();}};
}
const settled=page=>page.waitForFunction(()=>{const t=document.querySelector('.spread-tile');return !!t&&!document.getAnimations().some(a=>a.effect?.target?.closest?.('.spread')&&a.playState==='running')&&/none|matrix\(1, 0, 0, 1, 0, 0\)/.test(getComputedStyle(t).transform);});
const matrix=async page=>{await page.locator('#together-trigger').click();await page.getByTestId('spread').waitFor();await settled(page);};
const measure=page=>page.evaluate(()=>{const box=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height};};const s=document.querySelector('.spread-scroll');
 return {tiles:[...document.querySelectorAll('.spread-tile')].map(t=>({id:t.dataset.spread,...box(t)})),head:box(document.querySelector('.spread-head')),foot:box(document.querySelector('.spread-foot')),scrolls:s.scrollHeight>s.clientHeight+1,wide:s.scrollWidth>s.clientWidth+1};});
const pending=page=>page.evaluate(()=>{const r=JSON.parse(localStorage.getItem('cocowash-library-session-v1')).record;return {pending:r.pending,kept:Object.keys(r.marks),history:r.history.length};});
// Independent browsers, three at a time.
const todo=[],suite=(name,run)=>todo.push(async()=>{await run();results.push(name);});
try{
 // Every size of group on every phone: whole, in proportion, never overlapping, up to six without scrolling.
 for(const [width,height] of [[320,693],[390,844],[430,932]])suite(`2, 3, 5, 7 and 20 photos at ${width}: whole, in proportion, apart; six at most without scrolling`,async()=>{for(const size of [2,3,5,7,20]){
  const {page,close}=await open({sizes:[size],width,height});
  assert.equal(await page.locator('#together-trigger').innerText(),`Ver las ${size}`,'the real size of the group, not the five of the pile');
  await matrix(page);const m=await measure(page),where=`${size} at ${width}`;
  assert.equal(m.tiles.length,size,where);assert.equal(m.scrolls,size>6,where);assert.equal(m.wide,false,where);
  m.tiles.forEach((b,i)=>{const [w,h]=SHAPES[i%SHAPES.length];assert.ok(Math.abs(b.w/b.h-w/h)<.02*(w/h),`${where}: photo ${i} keeps its proportion`);
   assert.ok(b.x>=0&&b.x+b.w<=width,`${where}: photo ${i} inside the screen`);
   if(size<=6)assert.ok(b.y>=m.head.y+m.head.h-1&&b.y+b.h<=m.foot.y+1,`${where}: photo ${i} between the bars`);
   for(const c of m.tiles.slice(i+1))assert.ok(b.x+b.w<=c.x+1||c.x+c.w<=b.x+1||b.y+b.h<=c.y+1||c.y+c.h<=b.y+1,`${where}: none over another`);});
  assert.equal(await page.locator('.spread-photo img').evaluateAll(list=>list.every(i=>getComputedStyle(i).objectFit==='contain')),true);
  if(size===20){const held=()=>page.locator('.spread-photo img').count(),first=await held();assert.ok(first<20,`only what is near the screen is held (${first})`);
   await page.locator('.spread-scroll').evaluate(e=>e.scrollTo(0,e.scrollHeight));await page.waitForFunction(()=>document.querySelector('.spread-tile:last-child img'));assert.equal(await page.locator('.spread-tile').first().locator('img').count(),0,'and let go when it leaves');}
  await close();}});

 suite('one button says and does it; nothing is deleted; one «Deshacer» brings the matrix back as it was',async()=>{
  const {page,close}=await open({sizes:[8,3],best:true});await matrix(page);
  assert.equal(await page.locator('.spread-pick[aria-pressed=true]').count(),0,'the best shot is labelled, not chosen: the person decides');
  assert.match(await page.locator('.spread-tile').nth(6).locator('.spread-pick').getAttribute('aria-label'),/Foto 7 de 8\. Mejor toma/);
  assert.deepEqual(await page.locator('.spread-way button').allInnerTexts(),['Eliminar todas','Conservar todas']);
  await page.locator('.spread-pick').nth(1).click();await page.locator('.spread-pick').nth(4).click();await page.locator('.spread-pick').nth(5).click();await page.locator('.spread-pick').nth(5).click();
  assert.equal(await page.locator('.spread-pick[aria-pressed=true]').count(),2,'a second tap takes the mark off');
  await page.getByRole('button',{name:'Conservar 2 y eliminar 6'}).click();await page.getByTestId('spread').waitFor({state:'detached'});
  let r=await pending(page);assert.deepEqual(r.kept.sort(),['fixture-1','fixture-4']);assert.equal(r.pending.length,6);
  assert.equal(await page.evaluate(()=>window.appleFixture.calls.filter(c=>c.method==='deleteAssets').length),0,'nothing is deleted from the matrix');
  assert.equal(await page.locator('#together-trigger').innerText(),'Ver las 3','the next group is on the table');
  assert.match(await page.locator('.pile-count').innerText(),/8/);
  await page.getByRole('button',{name:'Deshacer la última decisión'}).click();await page.getByTestId('spread').waitFor();await settled(page);
  assert.deepEqual(await page.locator('.spread-tile.is-kept').evaluateAll(l=>l.map(t=>t.dataset.spread)),['fixture-1','fixture-4'],'the same photos marked');
  r=await pending(page);assert.deepEqual(r,{pending:[],kept:[],history:0});
  await page.getByRole('button',{name:'Volver a las cartas'}).click();await page.getByTestId('spread').waitFor({state:'detached'});
  assert.equal(await page.locator('.photo-card').count(),5);assert.ok(await page.getByRole('button',{name:'Nada que deshacer'}).isDisabled());
  assert.equal(await page.evaluate(()=>document.activeElement?.id),'together-trigger','focus goes back to its button');
  // All of them, one way and the other; and the undo survives closing the app.
  await matrix(page);await page.getByRole('button',{name:'Eliminar todas'}).click();await page.getByTestId('spread').waitFor({state:'detached'});
  r=await pending(page);assert.equal(r.pending.length,8);assert.equal(r.history,1);
  await matrix(page);for(let i=0;i<3;i++)await page.locator('.spread-pick').nth(i).click();
  await page.locator('.spread-way').last().getByRole('button',{name:'Conservar todas'}).click();await page.getByTestId('spread').waitFor({state:'detached'});
  r=await pending(page);assert.equal(r.kept.length,3);assert.equal(r.pending.length,8);
  await page.getByRole('button',{name:'Deshacer la última decisión'}).click();await page.getByTestId('spread').waitFor();r=await pending(page);assert.equal(r.kept.length,0);assert.equal(r.pending.length,8,'one group at a time');
  await close();});

 suite('large: zoom and place stay from photo to photo; holding opens it without marking; three photos held at most',async()=>{
  // The same scene five times: four in one proportion (in other sizes) and one across.
  const {page,context,close}=await open({sizes:[5],shapes:[[3000,4000],[1500,2000],[4000,3000],[3024,4032],[3000,4000]]});
  await matrix(page);await page.locator('.spread-look').first().click();await page.getByTestId('spread-large').waitFor();await page.waitForTimeout(150);
  const at=()=>page.evaluate(()=>{const s=document.querySelector('.spread-stage').getBoundingClientRect(),p=[...document.querySelectorAll('.spread-plate')].find(x=>x.getAttribute('aria-hidden')==='false'),r=p.getBoundingClientRect();
   return {id:p.dataset.plate,zoom:Math.round(r.width/p.offsetWidth*100)/100,u:Math.round((s.x+s.width/2-r.x)/r.width*1000)/1000,v:Math.round((s.y+s.height/2-r.y)/r.height*1000)/1000,plates:document.querySelectorAll('.spread-plate').length,shown:[...document.querySelectorAll('.spread-plate')].filter(x=>getComputedStyle(x).visibility==='visible').length};});
  const stage=await page.locator('.spread-stage').boundingBox(),x=stage.x+stage.width*.7,y=stage.y+stage.height*.35;
  assert.equal((await at()).zoom,1);
  await page.mouse.dblclick(x,y);await page.waitForFunction(()=>document.querySelector('.spread-large.is-zoomed'));const first=await at();
  assert.equal(first.zoom,2.5);assert.ok(first.u>.5&&first.v<.5,JSON.stringify(first));assert.equal(first.shown,1);
  for(let i=1;i<=3;i++){await page.getByRole('button',{name:'Foto siguiente'}).click();const next=await at();assert.equal(next.id,`fixture-${i}`);assert.equal(next.zoom,first.zoom);
   // Same proportion, same point exactly; another proportion may stop at its edge.
   if(i!==2)assert.deepEqual([next.u,next.v],[first.u,first.v],`photo ${i+1}: the same point`);assert.ok(next.plates<=3);}
  for(let i=0;i<3;i++)await page.getByRole('button',{name:'Foto anterior'}).click();const back=await at();
  assert.deepEqual([back.id,back.zoom,back.u,back.v],[first.id,first.zoom,first.u,first.v],'back to the first photo, exactly as it was left');
  // Moving it with a finger, and a pinch around its own point.
  await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x-60,y+40,{steps:4});await page.mouse.up();const moved=await at();assert.ok(moved.u>first.u&&moved.v<first.v&&moved.id===first.id);
  const cdp=await context.newCDPSession(page),touch=(type,d)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:195-d,y:400,id:1},{x:195+d,y:400,id:2}]});
  const under=()=>page.evaluate(()=>{const r=[...document.querySelectorAll('.spread-plate')].find(p=>p.getAttribute('aria-hidden')==='false').getBoundingClientRect();return [(195-r.x)/r.width,(400-r.y)/r.height];}),before=await under();
  await touch('touchStart',50);for(const d of [55,60,70,80])await touch('touchMove',d);await touch('touchEnd');const pinched=await at(),after=await under();
  assert.ok(Math.abs(pinched.zoom-4)<.05,`${pinched.zoom}`);assert.ok(Math.abs(after[0]-before[0])<.01&&Math.abs(after[1]-before[1])<.01,'what is between the fingers stays there');
  await page.keyboard.press('Escape');await page.getByTestId('spread-large').waitFor({state:'detached'});assert.equal(await page.getByTestId('spread').count(),1,'Escape closes one thing at a time');
  // Held: large, not marked. Marked from there: marked in the matrix.
  const tile=await page.locator('.spread-tile').nth(2).boundingBox();await page.mouse.move(tile.x+tile.width/3,tile.y+tile.height/2);await page.mouse.down();await page.getByTestId('spread-large').waitFor();await page.mouse.up();
  assert.match(await page.locator('.spread-large-head').innerText(),/3 de 5/);assert.equal(await page.locator('.spread-tile.is-kept').count(),0);
  await page.locator('.spread-keep').click();assert.equal(await page.locator('.spread-keep').getAttribute('aria-pressed'),'true');
  await page.keyboard.press('ArrowRight');assert.match(await page.locator('.spread-large-head').innerText(),/4 de 5/);
  await page.mouse.move(195,400);await page.mouse.down();await page.mouse.move(60,405,{steps:5});await page.mouse.up();await page.waitForFunction(()=>/5 de 5/.test(document.querySelector('.spread-large-head').innerText));
  assert.ok(await page.getByRole('button',{name:'Foto siguiente'}).isDisabled());
  await page.mouse.move(195,300);await page.mouse.down();await page.mouse.move(200,470,{steps:5});await page.mouse.up();await page.getByTestId('spread-large').waitFor({state:'detached'});
  assert.deepEqual(await page.locator('.spread-tile.is-kept').evaluateAll(l=>l.map(t=>t.dataset.spread)),['fixture-2']);
  await page.keyboard.press('Escape');await page.getByTestId('spread').waitFor({state:'detached'});assert.equal(await page.locator('.spread img,.spread-plate').count(),0,'closed, it holds nothing');
  assert.equal((await pending(page)).history,0,'looking decides nothing');await close();});

 suite('no letter, no invitation and no gesture of the pile over it; not in «Favoritas»',async()=>{
  const {page,close}=await open({sizes:[20,8],ads:true});await matrix(page);
  assert.equal(await page.locator('.session-content').evaluate(e=>e.inert),true);
  await page.getByRole('button',{name:'Eliminar todas'}).click();
  // Twenty photos decided: the letter is due, and it waits for the matrix to be gone.
  assert.equal(await page.locator('.spread .ad-stage').count(),0);await page.locator('.ad-stage').waitFor();assert.equal(await page.getByTestId('spread').count(),0);
  await close();
  const fav=await open({sizes:[4],favorites:true});assert.equal(await fav.page.locator('.photo-card').count(),4);
  await fav.page.locator('.bundle-controls .segmented').waitFor();assert.equal(await fav.page.locator('#together-trigger').count(),0);await fav.close();});

 suite('the cards come out of the pile and go back to it: no jump at either end',async()=>{
  const {page,close}=await open({sizes:[4],reducedMotion:'no-preference'});await page.waitForTimeout(500);
  // Every frame: the front photo's box, wherever it is drawn.
  await page.evaluate(()=>{window.path=[];const tick=()=>{const t=document.querySelector('[data-spread="fixture-0"] .spread-photo'),c=document.querySelector('[data-testid="card-fixture-0"] .photo-window'),r=(t??c).getBoundingClientRect();window.path.push({x:r.x,y:r.y,w:r.width,m:!!t,o:t?Number(getComputedStyle(document.querySelector('.spread-paper')).opacity):0});window.tick=requestAnimationFrame(tick);};tick();});
  await page.locator('#together-trigger').click();await settled(page);await page.locator('.spread-close').click();await page.getByTestId('spread').waitFor({state:'detached'});await page.waitForTimeout(60);
  const path=await page.evaluate(()=>{cancelAnimationFrame(window.tick);return window.path;}),change=path.flatMap((p,i)=>i&&p.m!==path[i-1].m?[i]:[]);
  assert.equal(change.length,2);for(const i of change){const a=path[i-1],b=path[i];assert.ok(Math.abs(a.w-b.w)<b.w*.12&&Math.hypot(a.x-b.x,a.y-b.y)<30,`the same place when it changes hands: ${JSON.stringify([a,b])}`);}
  assert.ok(path[change[1]-1].o<.05,'its paper is gone before it goes');
  await close();});

 suite('Arabic: the first photo on the right; the large view goes the other way',async()=>{
  const {page,close}=await open({sizes:[7],language:'ar'});await matrix(page);const {tiles}=await measure(page);assert.ok(tiles[0].x>tiles[1].x,'reading order');
  await page.locator('.spread-look').first().click();await page.getByTestId('spread-large').waitFor();await page.mouse.move(150,400);await page.mouse.down();await page.mouse.move(300,404,{steps:5});await page.mouse.up();
  await page.waitForFunction(()=>/2/.test(document.querySelector('.spread-large-head p').innerText));await close();});

 for(const language of ['es','en','fr','de','it','ar','ja'])suite(`${language} fits at 320`,async()=>{const {page,close}=await open({sizes:[8],best:true,width:320,height:693,language});
  const fits=selector=>page.locator(selector).evaluateAll(list=>list.filter(e=>e.scrollWidth>e.clientWidth+1||e.getBoundingClientRect().right>innerWidth+.5||e.getBoundingClientRect().left<-.5).map(e=>e.innerText));
  assert.deepEqual(await fits('.bundle-controls button'),[],language);const row=await page.locator('.bundle-controls').evaluate(e=>{const r=[...e.children].map(c=>c.getBoundingClientRect());return {left:Math.min(...r.map(b=>b.left)),right:Math.max(...r.map(b=>b.right))};});assert.ok(row.left>=0&&row.right<=320,`${language}: ${JSON.stringify(row)}`);
  await matrix(page);assert.deepEqual(await fits('.spread-way button,.spread-head h2,.spread-head p,.spread-foot p'),[],language);await page.locator('.spread-pick').first().click();assert.deepEqual(await fits('.spread-way button'),[],language);await close();});
 await Promise.all([0,1,2].map(async()=>{for(let run;run=todo.shift();)await run();}));
 console.log(`PASS ${results.join('; ')}`);
}finally{await browser.close();}
