// No notice ever covers a photo or a video (user, 2026-12-29): notices, errors, downloads, the group that
// arrives, the best shot, the invitation to the filters. On the pile, in the Fototeca and in the anchored
// view, on a small and a large phone. And a video of any size plays: its size never refuses it.
// Browser + synthetic bridge; not iPhone timing.
import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import {installAppleFixture} from './apple-fixture.mjs';
const url=process.env.APPLE_AUDIT_URL||'http://127.0.0.1:4186/native.html';
const browser=await chromium.launch({channel:process.env.APPLE_BROWSER_CHANNEL||'msedge',headless:true});
const SHAPES={tall:[1000,1500],wide:[1500,1000],story:[1080,1920]};
/** Plays the phone: what each photo or video answers. */
const phone=({kind,shape,answer,count,plain,invite})=>{
 const f=window.appleFixture,[width,height]=shape;
 f.assets=Array.from({length:count},(_,i)=>({id:`fixture-${i}`,kind,demo:false,date:1700000000000+i*86400000,width,height,duration:kind==='video'?734:0,hasLocation:true,screenshot:!!invite,bytes:3_200_000_000}));
 if(plain)localStorage.setItem('cocowash-display-v1',JSON.stringify({photo:{polaroid:false}}));
 if(invite)localStorage.removeItem('cocowash-filter-invite-v1');
 if(answer==='group'){const ids=f.assets.map(a=>a.id);localStorage.setItem('mano-similarity-v1',JSON.stringify(Object.fromEntries(ids.map(id=>[id,'vision-0']))));f.analysisResult={groups:[ids],skipped:0,cancelled:false};}
 window.Capacitor.PluginHeaders[0].methods.push({name:'prepareVideo',rtype:'promise'});
 const send=window.Capacitor.nativePromise,fail=(code,text='Fixture')=>{throw Object.assign(new Error(text),{code});};
 const downloading=args=>new Promise(()=>setTimeout(()=>f.emit('mediaPreparationProgress',{requestId:args.requestId,phase:'download',progress:.5}),60));
 window.Capacitor.nativePromise=async(plugin,method,args)=>{
  if(method==='share'||method==='shareMany')fail('X');
  if(method==='favorite'&&answer==='refused')fail('X','No se pudo cambiar la favorita en Fotos. Comprueba el acceso a la biblioteca e inténtalo de nuevo.');
  if(method==='sizes')return {sizes:Object.fromEntries(args.ids.map(id=>[id,3_200_000_000]))};
  if(method==='place')return {locality:'San Cristóbal de las Casas',country:'México'};
  if(method==='thumbnail'&&/^cloud/.test(answer)){if(!args.network)return {path:'/assets/demo/postcard-1.svg',cloud:true};if(answer==='cloud failed')fail('NETWORK_ERROR');return downloading(args);}
  if(method==='prepareVideo'){f.calls.push({plugin,method,args});
   if(answer==='downloading')return downloading(args);if(answer==='only in iCloud'&&!args.network)fail('IN_CLOUD');if(answer==='no connection')fail('VIDEO_DOWNLOAD_FAILED');if(answer==='no access')fail('X','Permite acceso a Fotos');if(answer==='veiled')fail('VEILED');
   if(answer==='looking')return new Promise(()=>setTimeout(()=>f.emit('mediaPreparationProgress',{requestId:args.requestId,phase:'look',progress:0}),60));
   return {path:'x',url:'/assets/demo-video.mp4',mimeType:'video/mp4',cached:false,bytes:3_200_000_000};}
  return send(plugin,method,args);};
};
/** Every notice on the screen, and by how much it lies over the picture shown (0: not at all). */
const covered=()=>{const seen=e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.width>1&&r.height>1&&s.visibility!=='hidden'&&s.display!=='none';};
 const anchored=[...document.querySelectorAll('.inspection.is-pinned .inspection-photo')],grid=[...document.querySelectorAll('.library-grid')];
 const pictures=(anchored.length?anchored:grid.length?grid:[...document.querySelectorAll('.photo-card.front .photo-window')]).filter(seen).map(e=>e.getBoundingClientRect());
 const notices=[...document.querySelectorAll('.notice-strip>span,.session-alert,.card-note,.cloud-chip,.bundle-arrival,.best-chip,.invite')].filter(seen).filter(e=>!anchored.length||e.closest('.inspection,.notice-layer'));
 return {pictures:pictures.length,notices:notices.map(e=>{const r=e.getBoundingClientRect();return {what:e.className||e.parentElement.className,text:e.innerText,
  over:Math.max(0,...pictures.map(p=>Math.min(Math.min(r.right,p.right)-Math.max(r.left,p.left),Math.min(r.bottom,p.bottom)-Math.max(r.top,p.top)))),out:Math.max(0,-r.left,r.right-innerWidth,-r.top,r.bottom-innerHeight)};})};};
const results=[],failures=[];
async function look(name,{kind='photo',shape='tall',answer='',count=6,plain=false,invite=false,size=[390,844],language='es',cloud='always',act,expect,text}){
 const context=await browser.newContext({viewport:{width:size[0],height:size[1]},hasTouch:true,reducedMotion:'reduce'});
 try{
  await context.addInitScript(installAppleFixture,{language,measured:true});
  if(cloud!=='always')await context.addInitScript(()=>localStorage.setItem('cocowash-display-v1',JSON.stringify({icloud:'save'})));
  await context.addInitScript(phone,{kind,shape:SHAPES[shape],answer,count,plain,invite});
  const page=await context.newPage();page.setDefaultTimeout(9000);const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(url);await page.locator('.photo-card.front').waitFor();await page.waitForFunction(()=>!document.querySelector('.splash-lockup'));
  await act?.(page,context);
  await page.locator(expect).first().waitFor();await page.waitForTimeout(260);
  const {pictures,notices}=await page.evaluate(covered);
  assert.ok(pictures>0,'there is a picture');assert.ok(notices.length>0,'there is a notice');
  for(const n of notices){assert.ok(n.over<=.5,`«${n.text}» (${n.what}) covers ${n.over.toFixed(1)} px of the picture`);assert.ok(n.out<=.5,`«${n.text}» (${n.what}) leaves the screen by ${n.out.toFixed(1)} px`);}
  if(text)assert.ok(notices.some(n=>text.test(n.text)),`${text} in ${JSON.stringify(notices.map(n=>n.text))}`);
  assert.deepEqual(errors,[]);results.push(name);
 }catch(e){failures.push(`${name}: ${e.message.split('\n')[0]}`);}finally{await context.close();}
}
const anchor=async page=>{await page.locator('.front .zoom-access').evaluate(e=>e.click());await page.locator('.inspection.is-pinned .inspection-photo').waitFor();await page.waitForTimeout(300);};
const share=page=>page.evaluate(()=>document.querySelector('.front .card-share').click());
const pinch=async(page,context)=>{const b=await page.locator('.photo-card.front').boundingBox(),x=b.x+b.width/2,y=b.y+b.height/2,cdp=await context.newCDPSession(page);
 const touch=(type,d)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:x-d,y,id:1},{x:x+d,y,id:2}]});
 await touch('touchStart',90);for(let k=1;k<=8;k++)await touch('touchMove',90-60*k/8);await touch('touchEnd',30);await page.locator('.library-grid').waitFor();await page.waitForTimeout(500);};
const cases=[];const add=(name,options)=>cases.push([name,options]);
for(const [phoneName,size] of [['large',[390,844]],['small',[375,667]]]){const on=(name,options)=>add(`${name} · ${phoneName}`,{size,...options});
 for(const language of ['es','de','ar'])on(`a notice, ${language}`,{language,act:share,expect:'.notice-strip>span'});
 on('a notice, anchored',{act:async page=>{await anchor(page);await share(page);},expect:'.notice-strip>span'});
 on('a notice, Fototeca',{count:60,act:async(page,context)=>{await pinch(page,context);await page.locator('.grid-dock').getByRole('button',{name:/^Eliminar/}).click();},expect:'.notice-strip>span'});
 on('an error that stays',{answer:'refused',act:page=>page.locator('.decision-bar button').nth(1).click(),expect:'.session-alert'});
 for(const plain of [false,true]){const frame=plain?', without frame':'';
  on(`a photo from iCloud${frame}`,{plain,answer:'cloud',expect:'.cloud-chip'});on(`a photo that did not come${frame}`,{plain,answer:'cloud failed',expect:'.card-note',text:/Reintentar/});
  on(`a group${frame}`,{plain,answer:'group',expect:'.bundle-arrival'});}
 on('a photo from iCloud, anchored',{answer:'cloud',act:anchor,expect:'.card-note'});
 on('the invitation',{invite:true,count:40,act:async page=>{for(let k=0;k<5;k++){await page.locator('.decision-bar button').nth(2).click();await page.waitForTimeout(260);}},expect:'.invite'});
 for(const shape of ['wide','story']){
  on(`a video of 3.2 GB coming, ${shape}`,{kind:'video',shape,answer:'downloading',expect:'.card-note',text:/Descargando vídeo… \d+ %/});
  on(`a video only in iCloud, ${shape}`,{kind:'video',shape,answer:'only in iCloud',cloud:'save',expect:'.card-note',text:/Descargar y ver \(3,2 GB\)/});
  on(`a video that did not come, ${shape}`,{kind:'video',shape,answer:'no connection',expect:'.card-note',text:/No se pudo descargar\s*Reintentar/});
  on(`a video without access, ${shape}`,{kind:'video',shape,answer:'no access',expect:'.card-note',text:/Abrir Ajustes/});
  on(`a video with somebody covered, ${shape}`,{kind:'video',shape,answer:'veiled',expect:'.card-note',text:/Sale alguien con la cara tapada/});
  on(`a video with somebody covered, anchored, ${shape}`,{kind:'video',shape,answer:'veiled',act:anchor,expect:'.inspection .card-note',text:/Sale alguien con la cara tapada/});
  on(`a video being looked at, ${shape}`,{kind:'video',shape,answer:'looking',expect:'.card-note',text:/Mirando quién sale…/});
  on(`a video coming, anchored, ${shape}`,{kind:'video',shape,answer:'downloading',act:anchor,expect:'.inspection .card-note',text:/Descargando vídeo… \d+ %/});
  on(`a video that did not come, anchored, ${shape}`,{kind:'video',shape,answer:'no connection',act:anchor,expect:'.inspection .card-note',text:/Reintentar/});}
}
/** Any size plays, and nothing is left on it. */
async function plays(){const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true});
 try{await context.addInitScript(installAppleFixture,{measured:true});await context.addInitScript(phone,{kind:'video',shape:SHAPES.wide,answer:'',count:2});
  const page=await context.newPage();page.setDefaultTimeout(9000);await page.goto(url);await page.locator('.front video').waitFor();await page.waitForTimeout(900);
  assert.equal(await page.locator('.card-note').count(),0);assert.ok(await page.evaluate(()=>window.appleFixture.calls.some(c=>c.method==='prepareVideo')),'it is asked for');
  assert.equal(await page.evaluate(()=>document.querySelector('.front video').getAttribute('src')),'/assets/demo-video.mp4');results.push('a video of 3.2 GB opens on its card');}
 catch(e){failures.push(`any size: ${e.message.split('\n')[0]}`);}finally{await context.close();}}
try{const work=async()=>{for(let next;next=cases.shift();)await look(...next);};await Promise.all([work(),work(),work(),work(),plays()]);}
finally{await browser.close();}
if(failures.length){console.error('FAIL\n'+failures.join('\n'));process.exitCode=1;}
else console.log(`PASS: ${results.length} situations, no notice over a picture; a video of any size opens`);
