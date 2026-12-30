// «Tapar su cara» on every screen (user, 2026-12-29). The photos are drawn (facesDemo.ts) and each picture
// says inside whose face can be seen in it, so a watcher in the page reads every image that is put on the
// screen, frame by frame, and writes down any where somebody covered can be seen. How well a cover hides a
// real face is measured apart (docs/ai-handoff/PERSONAS_MEDIDAS.md); this is not evidence of a phone.
import assert from 'node:assert/strict';import {chromium} from '@playwright/test';
import {installAppleFixture} from './apple-fixture.mjs';import {peopleFixture} from './people-fixture.mjs';
const url=process.env.APPLE_AUDIT_URL||'http://127.0.0.1:4186/native.html',code=await peopleFixture();
const browser=await chromium.launch({channel:process.env.APPLE_BROWSER_CHANNEL||'msedge',headless:true});let failed=false;
/** Ana is in 0, 1, 2, 3, 5, 7, 8, 10, 12, 14, 16 and 19; `loose`: which one opens the pile. */
const photos=({video=5,live=7,order})=>{window.peopleScenes=true;history.replaceState(null,'','?personas=lista');
 const now=Date.now(),kind=i=>i===video?'video':i===live?'live':'photo',list=Array.from({length:24},(_,i)=>({id:`fixture-${i}`,kind:kind(i),date:now-i*3600000-60000,width:1000,height:1500,duration:kind(i)==='video'?3:0,hasLocation:false,bytes:1000000+i*20000}));
 const f=window.appleFixture;f.assets=list;
 // The first four look alike: one group for «Ver juntas».
 const group=order?[]:['fixture-0','fixture-1','fixture-2','fixture-3'];f.analysisResult={groups:group.length?[{ids:group}]:[],skipped:0,cancelled:false};
 localStorage.setItem('coco-faces-asked','1');localStorage.setItem('mano-similarity-v1',JSON.stringify(Object.fromEntries(group.map(id=>[id,'vision-0']))));
 localStorage.setItem('cocowash-library-session-v1',JSON.stringify({version:1,active:false,seed:1,filter:{seal:'all',order:order??'newest',media:'all',includeWaiting:false,v:2},context:{},updatedAt:1}));};
/** Every picture on the screen, on every frame. Where it is right to see her: uncovered on purpose, and to be told who it is. */
const watcher=()=>{const watch=window.veilWatch={on:false,open:[],seen:{},place:''},BARE='.inspection-bare,.photo-bare,.ask-photo,.ask-who,.group-face,.shot-wrong,.veil-look';
 const read=src=>{const m=/open:([\d-]*);covered:([\d-]*);/.exec(decodeURIComponent(src));return m&&{open:m[1].split('-').includes('0'),covered:m[2].split('-').includes('0')};};
 const look=()=>{requestAnimationFrame(look);for(const node of document.querySelectorAll('img,video,[style*="data:image"]')){
  const src=node.tagName==='IMG'?node.currentSrc||node.src:node.tagName==='VIDEO'?node.poster:node.getAttribute('style');if(!src?.includes('data:image/svg'))continue;const is=read(src);if(!is)continue;
  if(is.covered)watch.seen[watch.place]=(watch.seen[watch.place]??0)+1;
  if(is.open&&watch.on&&!node.closest(BARE))watch.open.push(`${watch.place}: ${node.closest('[class]')?.className||node.tagName}`);}};look();};
const drive=page=>({
 at:place=>page.evaluate(p=>{window.veilWatch.place=p;},place),
 calls:(method,plugin='CocoFaces')=>page.evaluate(([m,p])=>window.appleFixture.calls.filter(c=>c.plugin===p&&c.method===m).map(c=>c.args??{}),[method,plugin]),
 faces:(method,args)=>page.evaluate(([m,a])=>window.Capacitor.nativePromise('CocoFaces',m,a),[method,args]),
 frames:(n=3)=>page.evaluate(n=>new Promise(done=>{const next=()=>n--?requestAnimationFrame(next):done();next();}),n),
 async person(){await page.locator('#filter-trigger').click();await page.locator('.sheet-tabs').getByRole('button',{name:'Personas',exact:true}).click();await page.locator('[data-person]').click();await page.locator('.veil-looks').waitFor();},
 async close(){await page.locator('.native-sheet>header button').click();await page.locator('.mano-sheet-body').waitFor({state:'detached'});},
 /** Covered from now on: from here nobody may see her. */
 async watch(){await this.frames(4);await page.evaluate(()=>{window.veilWatch.on=true;});},
 async clean(...places){await this.frames(3);const {open,seen}=await page.evaluate(()=>window.veilWatch);assert.deepEqual([...new Set(open)],[],'somebody covered was seen');for(const place of places)assert.ok(seen[place]>0,`she comes out, covered, in: ${place} (${Object.keys(seen)})`);},
 front:()=>page.locator('.photo-card.front').getAttribute('data-testid').catch(()=>null),
});
async function run(name,body,{motion='reduce',language='es',...set}={}){
 const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,reducedMotion:motion});
 try{
  await context.addInitScript(installAppleFixture,{measured:true,language});await context.addInitScript(photos,set);await context.addInitScript({content:code});await context.addInitScript(watcher);
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(8000);await page.goto(url);
  await page.locator('.photo-card.front').waitFor();await page.waitForFunction(()=>!document.querySelector('.splash-lockup'));
  await body(page,drive(page));assert.deepEqual(errors,[]);console.log('PASS',name);
 }catch(e){failed=true;console.log('FAIL',name,e.message);if(process.env.VEIL_SHOTS)await context.pages()[0]?.screenshot({path:`${process.env.VEIL_SHOTS}/${name.slice(0,24).replace(/\W+/g,'-')}.png`}).catch(()=>{});}finally{await context.close();}
}
/** No notice over the photo held large (user, 2026-12-29), nor out of the screen. */
const apart=async page=>{await page.locator('.inspection .card-note').waitFor();await page.waitForTimeout(260);const over=await page.evaluate(()=>{const p=document.querySelector('.inspection-photo').getBoundingClientRect(),n=document.querySelector('.inspection .card-note').getBoundingClientRect();return {in:Math.min(n.bottom,p.bottom)-Math.max(n.top,p.top),out:Math.max(-n.left,n.right-innerWidth,-n.top)};});assert.ok(over.in<=.5&&over.out<=.5,`a notice over the photo: ${JSON.stringify(over)}`);};
const cover=async(page,on,veil='emoji:😎')=>{await on.faces('point',{person:'p0',id:'fixture-2',box:[.33,.3,.2,.14]});await on.faces('veil',{person:'p0',veil});await on.watch();};
const pinchIn=async page=>{const cdp=await page.context().newCDPSession(page),b=await page.locator('.photo-card.front').boundingBox(),x=b.x+b.width/2,y=b.y+b.height/2,touch=(type,d)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:x-d,y,id:1},{x:x+d,y,id:2}]});
 await touch('touchStart',110);for(let k=1;k<=8;k++)await touch('touchMove',110-70*k/8);await touch('touchEnd',40);await page.locator('.library-grid').waitFor();};
const jobs=[
 ['the watcher sees her when she is not covered',async(page,on)=>{await page.locator('.photo-card.front img').first().waitFor();await on.watch();await page.waitForFunction(()=>window.veilWatch.open.length>0);}],
 ['covered from her page, with one touch; pile, cards behind and strip, at once',async(page,on)=>{
  await page.locator('.photo-card.front img').first().waitFor();await on.faces('point',{person:'p0',id:'fixture-2',box:[.33,.3,.2,.14]});await on.person();await on.at('perfil');
  await page.locator('.veil-look').nth(1).click();assert.deepEqual((await on.calls('veil')).at(-1),{person:'p0',veil:'emoji:😎'});await on.watch();
  await page.locator('.veil-look[aria-pressed=true]').getByText('Emoji').waitFor();await page.locator('.is-large .veil-mark').waitFor();await page.getByText(/^Se tapa en 12 fotos/).waitFor();await on.clean('perfil');
  await page.locator('.sheet-back button').click();await on.at('personas');await page.locator('[data-person] .veil-mark').waitFor();await on.clean('personas');
  await page.locator('.sheet-tabs').getByRole('button',{name:'Filtros',exact:true}).click();await on.at('filtros');await page.locator('.strip-person').waitFor();await page.waitForTimeout(300);await on.clean('filtros');
  await on.at('pila');await on.close();await page.waitForTimeout(300);await on.clean('pila');
  // Decided one by one, with those behind coming forward.
  for(let i=0;i<8;i++){await page.getByRole('button',{name:'Eliminar',exact:true}).click();await page.waitForTimeout(160);}await on.clean('pila');
  await on.at('revisión');await page.getByRole('button',{name:/^Terminar/}).click();await page.locator('.review-grid img,.review-item img').first().waitFor();await page.waitForTimeout(300);await on.clean('revisión');
  assert.equal((await on.calls('deleteAssets','PhotoLibrary')).length,0);
 }],
 ['«Ver juntas» and its large view, photo by photo',async(page,on)=>{
  await cover(page,on);await page.locator('#together-trigger').click();await on.at('juntas');await page.locator('.spread-photo img').first().waitFor();await page.waitForTimeout(250);await on.clean('juntas');
  await on.at('juntas grande');await page.locator('.spread-look').first().click();await page.getByTestId('spread-large').waitFor();for(let i=0;i<3;i++){await page.waitForTimeout(200);await page.keyboard.press('ArrowRight');}await page.waitForTimeout(200);await on.clean('juntas grande');
  // Uncovered and covered another way with it open: what is on the screen is the new one.
  await on.faces('veil',{person:'p0',veil:'emoji:🐸'});await page.waitForFunction(()=>[...document.querySelectorAll('.spread-large img')].some(i=>decodeURIComponent(i.src).includes('🐸')));await on.clean();
 }],
 ['the grid, its flight, holding one, and several anchored',async(page,on)=>{
  await cover(page,on);await on.at('vuelo');await pinchIn(page);await page.waitForTimeout(300);await on.at('cuadrícula');await page.locator('.grid-tile img').first().waitFor();await page.waitForTimeout(400);await on.clean('cuadrícula');
  const hold=await page.locator('[data-id="fixture-1"]').boundingBox();await on.at('mantener');await page.mouse.move(hold.x+hold.width/2,hold.y+hold.height/2);await page.mouse.down();await page.waitForTimeout(600);await page.mouse.up();
  await page.locator('.inspection.is-pinned').waitFor();await page.waitForTimeout(500);await on.clean('mantener');await page.keyboard.press('Escape');await page.locator('.inspection').waitFor({state:'detached'});
  for(const i of [0,1,3])await page.locator(`[data-id="fixture-${i}"]`).click();await on.at('ancladas');await page.locator('.grid-selection').getByRole('button',{name:'Anclar'}).click();await page.locator('.inspection.is-pinned').waitFor();
  for(let i=0;i<3;i++){await page.waitForTimeout(350);await page.keyboard.press('ArrowRight');}await page.waitForTimeout(400);await on.clean('ancladas');await page.keyboard.press('Escape');await page.locator('.inspection').waitFor({state:'detached'});
  await on.at('vuelta');await page.getByTestId('grid-exit').click();await page.locator('.library-grid').waitFor({state:'detached'});await page.locator('.photo-card.front').waitFor();await page.waitForTimeout(300);await on.clean('vuelta');
 },{motion:'no-preference'}],
 ['a video and a Live Photo where she comes out are not played, and say why',async(page,on)=>{
  await cover(page,on);await on.at('vídeo');await page.locator('.photo-card.front').getByText('Sale alguien con la cara tapada.').waitFor();assert.equal(await page.locator('.photo-card.front video[src]').count(),0);await page.waitForTimeout(300);await on.clean('vídeo');
  assert.equal(await page.getByRole('button',{name:'Reintentar'}).count(),0,'nothing to try again');
  await on.faces('veil',{person:'p0'});await page.evaluate(()=>{window.veilWatch.on=false;});await page.locator('.photo-card.front video').waitFor();await page.waitForFunction(()=>!/cara tapada/.test(document.querySelector('.photo-card.front').textContent));
  // On, with the video already there.
  await cover(page,on);await page.waitForFunction(()=>!document.querySelector('.photo-card.front video[src]'));await page.locator('.photo-card.front').getByText('Sale alguien con la cara tapada.').waitFor();
 },{video:0,live:1,order:'newest'}],
 ['the photo held large: its censorship off and on, corrected, and a missing face covered',async(page,on)=>{
  await on.person();await page.locator('.veil-look').nth(2).click();await page.locator('.is-large .veil-mark').waitFor();await on.close();await on.watch();await on.at('visor');await page.locator('.photo-card.front .zoom-access').dispatchEvent('click');await page.locator('.inspection.is-pinned').waitFor();await page.waitForTimeout(400);
  const mask=page.locator('.dock-mask'),bare=page.locator('.inspection-bare'),ended=async()=>assert.equal('id' in (await on.calls('glimpse')).at(-1),false,'the phone is told it is over');
  await mask.waitFor();await on.clean('visor');await mask.click();await bare.waitFor();await page.waitForTimeout(300);assert.equal(await mask.getAttribute('aria-label'),'Volver a tapar');
  await mask.click();await bare.waitFor({state:'detached'});await ended();assert.equal(await mask.getAttribute('aria-label'),'Ver sin tapar');
  // The app goes to the background with it uncovered.
  await mask.click();await bare.waitFor();await page.evaluate(()=>window.appleFixture.emit('glimpseOver',{}));await bare.waitFor({state:'detached'});await ended();
  // And one that cannot be opened stays covered and says so, off the photo.
  await page.evaluate(()=>{window.appleFixture.facesError={glimpse:true};});await mask.click();await page.getByText('No se pudo abrir esta foto.').waitFor();await apart(page);assert.equal(await bare.count(),0);await page.evaluate(()=>{window.appleFixture.facesError={};});await page.locator('.inspection .card-note').waitFor({state:'detached'});
  await on.clean();
  await page.getByRole('button',{name:'¿Quién sale?'}).click();await page.locator('.face-spot.is-known').click();await page.getByRole('button',{name:'No es Ana'}).click();
  await page.evaluate(()=>{window.veilWatch.on=false;});await page.waitForFunction(()=>!document.querySelector('.face-spot.is-known'));const said=(await on.calls('answer')).at(-1);assert.deepEqual([said.person,said.yes,said.faces.length],['p0',false,1]);
  await page.waitForFunction(()=>/open:[\d-]*0/.test(decodeURIComponent(document.querySelector('.inspection-photo img').src)));
  // It was her: pointed at with the oval.
  await page.getByRole('button',{name:'Falta una cara'}).click();const layer=page.locator('.point-layer');await layer.waitFor();await apart(page);const box=await layer.boundingBox();
  await page.mouse.move(box.x+box.width*.43,box.y+box.height*.37);await page.mouse.down();await page.mouse.move(box.x+box.width*.44,box.y+box.height*.38,{steps:3});await page.mouse.up();
  const oval=await page.locator('.point-oval').boundingBox();const grip=await page.locator('.point-size').boundingBox();await page.mouse.move(grip.x+22,grip.y+22);await page.mouse.down();await page.mouse.move(grip.x+4,grip.y-2,{steps:4});await page.mouse.up();const small=await page.locator('.point-oval').boundingBox();assert.ok(small.width<oval.width*.9,'its handle makes it smaller');
  await layer.focus();const before=await page.locator('.point-oval').boundingBox();await page.keyboard.press('ArrowRight');assert.ok((await page.locator('.point-oval').boundingBox()).x>before.x,'and the keyboard moves it');
  await page.getByRole('button',{name:'Tapar',exact:true}).click();await page.waitForFunction(()=>/covered:[\d-]*0/.test(decodeURIComponent(document.querySelector('.inspection-photo img').src)));
  const sent=(await on.calls('point')).at(-1);assert.equal(sent.person,'p0');assert.ok(sent.box.every(n=>n>=0&&n<=1)&&Math.abs(sent.box[3]*1500/(sent.box[2]*1000)-1.3)<.01,'a face, taller than wide');
 },{order:'newest',video:-1,live:-1}],
 ['two people covered, each in their own way, and the missing face is of whoever is said',async(page,on)=>{
  await on.person();await page.locator('.veil-look').nth(1).click();await page.locator('.is-large .veil-mark').waitFor();await page.locator('.sheet-back button').click();
  await page.locator('.is-unknown .person').first().click();await page.locator('.people-name input').fill('Luis');await page.getByRole('button',{name:'Buscar en mis fotos'}).click();await page.locator('.person-page').getByText('Luis',{exact:true}).waitFor();
  await page.locator('.veil-look').nth(2).click();await page.waitForFunction(()=>window.appleFixture.calls.filter(c=>c.method==='veil').length===2);const [ana,luis]=await on.calls('veil');assert.equal(ana.veil,'emoji:😎');assert.equal(luis.veil,'pixels');assert.notEqual(luis.person,'p0');
  await page.locator('.is-large .veil-mark').waitFor();await on.close();await page.locator('.photo-card.front .zoom-access').dispatchEvent('click');await page.locator('.inspection.is-pinned').waitFor();
  await page.getByRole('button',{name:'¿Quién sale?'}).click();await page.getByRole('button',{name:'Falta una cara'}).click();await page.getByRole('button',{name:'Tapar',exact:true}).click();
  await apart(page);await page.locator('.dock-names').getByRole('button',{name:'Luis'}).click();await page.locator('.point-layer').waitFor({state:'detached'});assert.equal((await on.calls('point')).at(-1).person,luis.person);
 },{order:'newest',video:-1,live:-1}],
 ['sharing asks which one goes: covered, the original or neither',async(page,on)=>{
  await cover(page,on);const share=()=>page.locator('.photo-card.front').getByRole('button',{name:/^Compartir/}).click(),card=page.locator('.share-ask'),sent=()=>on.calls('share','PhotoLibrary');
  await share();await card.getByRole('button',{name:'Cancelar'}).click();await card.waitFor({state:'detached'});assert.equal((await sent()).length,0);
  await share();await card.getByRole('button',{name:'Compartir tapada'}).click();await card.waitFor({state:'detached'});await page.waitForFunction(()=>window.appleFixture.calls.some(c=>c.method==='share'));assert.deepEqual((await sent())[0],{id:'fixture-0',veiled:true});
  await page.waitForFunction(()=>!document.querySelector('.photo-card.front [aria-busy=true]'));await share();await card.getByRole('button',{name:'Compartir sin tapar'}).click();await page.waitForFunction(()=>window.appleFixture.calls.filter(c=>c.method==='share').length===2);assert.deepEqual((await sent())[1],{id:'fixture-0'});
  await on.faces('veil',{person:'p0'});await page.evaluate(()=>{window.veilWatch.on=false;});await share();await page.waitForFunction(()=>window.appleFixture.calls.filter(c=>c.method==='share').length===3);assert.equal(await card.count(),0,'nobody covered, nothing asked');
 },{order:'newest',video:-1,live:-1}],
 ['a video can only go as it is, and from several it stays out',async(page,on)=>{
  await cover(page,on);await page.locator('.photo-card.front').getByRole('button',{name:/^Compartir/}).click();const card=page.locator('.share-ask');await card.getByText('Un vídeo no se puede tapar',{exact:false}).waitFor();assert.equal(await card.getByRole('button',{name:'Compartir tapada'}).count(),0);
  await card.getByRole('button',{name:'Compartir sin tapar'}).click();await page.waitForFunction(()=>window.appleFixture.calls.some(c=>c.method==='share'&&!c.args.veiled));
  await pinchIn(page);await page.locator('.grid-tile img').first().waitFor();for(const i of [0,1,4])await page.locator(`[data-id="fixture-${i}"]`).click();await page.locator('.grid-selection').getByRole('button',{name:/^Compartir/}).click();
  await card.getByText('Los vídeos donde sale no se pueden tapar',{exact:false}).waitFor();await card.getByRole('button',{name:'Compartir tapada'}).click();await page.waitForFunction(()=>window.appleFixture.calls.some(c=>c.method==='shareMany'));assert.equal((await on.calls('shareMany','PhotoLibrary'))[0].veiled,true);
 },{order:'newest',video:0,live:-1}],
 ['every way of covering, on the face itself; any emoji there is; one that is not saved is taken back',async(page,on)=>{
  await on.person();const look=page.locator('.veil-look'),veils=async()=>(await on.calls('veil')).at(-1),emoji=one=>page.locator('.veil-emojis').getByRole('button',{name:one,exact:true});assert.equal(await look.count(),4);
  assert.equal(await page.getByText('Corazón').count(),0);await look.nth(1).click();await page.locator('.veil-emojis').waitFor();assert.equal((await veils()).veil,'emoji:😎');await emoji('🦊').click();assert.equal((await veils()).veil,'emoji:🦊');
  // Without the iPhone's keyboard of emojis, written here: what is not one does nothing.
  const seek=page.getByRole('button',{name:'Buscar cualquier emoji'}),field=page.locator('.veil-write input');await seek.click();await field.pressSequentially('hola 1');assert.equal((await veils()).veil,'emoji:🦊');await field.fill('👩🏻‍🚀');await field.waitFor({state:'detached'});
  assert.equal((await veils()).veil,'emoji:👩🏻‍🚀');assert.equal(await emoji('👩🏻‍🚀').getAttribute('aria-pressed'),'true');
  // With it, the one that was touched; and nothing if it was closed.
  await page.evaluate(()=>{const cap=window.Capacitor,send=cap.nativePromise;window.typed=[{emoji:'🇪🇨'},{}];cap.nativePromise=(plugin,method,args)=>method==='emoji'?(window.askedEmoji=args,Promise.resolve(window.typed.shift())):send(plugin,method,args);});
  await seek.click();await emoji('🇪🇨').waitFor();assert.equal((await veils()).veil,'emoji:🇪🇨');assert.deepEqual(await page.evaluate(()=>window.askedEmoji),{title:'Elige un emoji',cancel:'Cancelar'});const said=(await on.calls('veil')).length;await seek.click();await page.waitForTimeout(150);assert.equal((await on.calls('veil')).length,said);assert.equal(await field.count(),0);
  assert.deepEqual(await page.locator('.veil-emojis button:not(.veil-any)').evaluateAll(all=>all.slice(0,3).map(b=>b.textContent)),['🇪🇨','👩🏻‍🚀','😎']);
  await page.getByRole('button',{name:'Uno distinto en cada foto'}).click();assert.equal((await veils()).veil,'emoji:*');
  await look.nth(3).click();assert.equal((await veils()).veil,'band');await page.getByText('Con la banda se la reconoce casi siempre',{exact:false}).waitFor();assert.equal(await page.locator('.veil-more .filter-chips').count(),0,'always the face, nothing to choose');
  await page.evaluate(()=>{window.appleFixture.facesError={veil:true};});await look.nth(2).click();await page.getByText('No se pudo guardar',{exact:false}).waitFor();await page.waitForFunction(()=>document.querySelectorAll('.veil-look')[3].getAttribute('aria-pressed')==='true');
  await page.evaluate(()=>{window.appleFixture.facesError={};});await page.getByRole('button',{name:'Olvidar a esta persona'}).click();await page.getByText('Su cara dejará de estar tapada.',{exact:false}).waitFor();await page.getByRole('button',{name:'Cancelar'}).last().click();
  await look.first().click();assert.deepEqual(await veils(),{person:'p0'});await page.waitForFunction(()=>!document.querySelector('.veil-more')&&!document.querySelector('.veil-mark'));
 }],
 ['on the card, beside «Compartir»: its censorship off and on, and on again by itself',async(page,on)=>{
  const front=page.locator('.photo-card.front'),mask=front.locator('.card-mask'),bare=front.locator('.photo-bare'),other=()=>page.locator('.photo-card:not(.front) .card-mask');
  await front.locator('img').first().waitFor();assert.equal(await mask.count(),0,'nobody covered, nothing to turn off');await cover(page,on);await on.at('pila');await mask.waitFor();assert.equal(await other().count(),0);
  const a=await mask.boundingBox(),b=await front.locator('.card-share:not(.card-mask)').boundingBox();assert.ok(Math.abs(a.y-b.y)<1&&b.x-a.x-a.width>=6&&b.x-a.x-a.width<=12,'beside it, on the same line');
  await mask.click();await bare.waitFor();assert.equal(await mask.getAttribute('aria-label'),'Volver a tapar');await page.waitForTimeout(200);await mask.click();await bare.waitFor({state:'detached'});await on.clean('pila');
  // Held large it is still off; closed, too; the next one is not.
  await mask.click();await bare.waitFor();await front.locator('.zoom-access').dispatchEvent('click');await page.locator('.inspection-bare').waitFor();await page.keyboard.press('Escape');await page.locator('.inspection').waitFor({state:'detached'});await bare.waitFor();
  await page.getByRole('button',{name:'Eliminar',exact:true}).click();await page.waitForFunction(()=>document.querySelector('.photo-card.front')?.dataset.testid==='card-fixture-1');await mask.waitFor();assert.equal(await mask.getAttribute('aria-label'),'Ver sin tapar');assert.equal(await bare.count(),0);assert.equal('id' in (await on.calls('glimpse')).at(-1),false);
  // A sheet over it, and it is covered under it.
  await mask.click();await bare.waitFor();await page.locator('#filter-trigger').click();await bare.waitFor({state:'detached'});await on.close();await on.clean('pila');
  // Somebody else's photo has nothing to turn off (4: she is not in it).
  for(let i=0;i<3;i++){await page.getByRole('button',{name:'Eliminar',exact:true}).click();await page.waitForTimeout(200);}await page.waitForFunction(()=>document.querySelector('.photo-card.front')?.dataset.testid==='card-fixture-4');await page.waitForTimeout(200);assert.equal(await mask.count(),0);
 },{order:'newest',video:-1,live:-1}],
 ['a video with its censorship off is played, and on again it stops at once',async(page,on)=>{
  await cover(page,on);await on.at('vídeo');const front=page.locator('.photo-card.front'),mask=front.locator('.card-mask'),video=front.locator('video[src]');await front.getByText('Sale alguien con la cara tapada.').waitFor();await mask.waitFor();
  await mask.click();await video.waitFor({state:'attached'});assert.equal(await front.getByText('Sale alguien con la cara tapada.').count(),0);await mask.click();await video.waitFor({state:'detached'});await front.getByText('Sale alguien con la cara tapada.').waitFor();
  const order=await page.evaluate(()=>window.appleFixture.calls.filter(c=>c.method==='glimpse'||c.method==='prepareVideo').map(c=>c.method==='glimpse'?c.args.id?'off':'on':'ask').join(' '));assert.match(order,/off ask.* on ask/,'the phone knows before it is asked again');await on.clean();
 },{video:0,live:-1,order:'newest'}],
];
const only=process.env.VEIL_ONLY,queue=jobs.filter(([name])=>!only||name.includes(only));await Promise.all(Array.from({length:3},async()=>{for(let job;job=queue.shift();)await run(...job);}));
await browser.close();if(failed)process.exit(1);
