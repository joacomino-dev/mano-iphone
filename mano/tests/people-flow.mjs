// «Personas» in the browser with drawn people (people-fixture.mjs): consent, a group, the questions,
// corrections, forgetting, the filter and the phrase. What Vision and the model see is not tested here.
import assert from 'node:assert/strict';import {chromium} from '@playwright/test';
import {installAppleFixture} from './apple-fixture.mjs';import {manyPhotos,peopleFixture} from './people-fixture.mjs';
const url=process.env.APPLE_AUDIT_URL||'http://127.0.0.1:4186/native.html',code=await peopleFixture();
const browser=await chromium.launch({channel:process.env.APPLE_BROWSER_CHANNEL||'msedge',headless:true});let failed=false;
const calls=(page,method)=>page.evaluate(m=>window.appleFixture.calls.filter(c=>c.plugin==='CocoFaces'&&(!m||c.method===m)).map(c=>c.args??{}),method);
const tab=(page,name)=>page.locator('.sheet-tabs').getByRole('button',{name,exact:true});
async function run(name,body,{known=false,motion='reduce',before,language='es',ask=false}={}){
 const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,reducedMotion:motion});
 try{
  await context.addInitScript(installAppleFixture,{measured:true,language});await context.addInitScript(manyPhotos);
  if(!ask)await context.addInitScript(()=>localStorage.setItem('coco-faces-asked','1'));
  if(known)await context.addInitScript(()=>history.replaceState(null,'','?personas=lista'));
  await context.addInitScript({content:code});if(before)await context.addInitScript(before);
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(9000);await page.goto(url);
  await page.locator('.photo-card.front').waitFor();await page.waitForFunction(()=>!document.querySelector('.splash-lockup'));
  await body(page);assert.deepEqual(errors,[]);console.log('PASS',name);
 }catch(e){failed=true;console.log('FAIL',name,e.message);}finally{await context.close();}
}
const open=async(page,part='Personas')=>{await page.locator('#filter-trigger').click();if(part!=='Filtros')await tab(page,part).click();};
/** The card carried by a finger, as on the pile. */
const settled=page=>page.waitForFunction(()=>{const b=document.querySelector('.ask-card')?.getBoundingClientRect();return b&&document.querySelector('.ask-photo img')&&Math.abs(b.x+b.width/2-195)<1;});
const swipe=async(page,dx)=>{await settled(page);const box=await page.locator('.ask-card').boundingBox(),x=box.x+box.width/2,y=box.y+box.height/2;await page.mouse.move(x,y);await page.mouse.down();for(let i=1;i<=8;i++){await page.mouse.move(x+dx*i/8,y);await page.waitForTimeout(12);}await page.mouse.up();};
const jobs=[
 ['one card asks, once; a yes and it goes on by itself, with one ring for everything',async page=>{
  const card=page.locator('.faces-ask');await card.waitFor();assert.deepEqual([...new Set((await calls(page)).length?await page.evaluate(()=>window.appleFixture.calls.filter(c=>c.plugin==='CocoFaces'&&c.method!=='removeListener').map(c=>c.method)):[])],['status'],'nothing is looked at before the yes');
  await card.getByRole('button',{name:'Buscar caras'}).click();await card.waitFor({state:'detached'});
  // Nobody opens Personas: it looks for them anyway, and the ring on «Filtros» stands for it.
  await page.waitForFunction(()=>window.appleFixture.calls.some(c=>c.method==='scan'));await page.locator('#filter-trigger .is-analysing').waitFor();
  await open(page,'Filtros');await page.locator('.analysis').getByText(/^Buscando caras: \d+ de 40\. Puedes seguir mientras\.$/).waitFor();assert.match(await page.locator('.analysis strong').innerText(),/^Analizando tus fotos: \d+ %$/);
  await page.waitForFunction(()=>!document.querySelector('.analysis')&&!document.querySelector('#filter-trigger .is-analysing'),undefined,{timeout:20000});
  await tab(page,'Personas').click();await page.locator('.is-unknown .person').first().waitFor();
  await page.reload();await page.locator('.photo-card.front').waitFor();await page.waitForTimeout(1500);assert.equal(await card.count(),0,'never again');
 },{ask:true}],
 ['«Ahora no» is final, and Personas is still there to switch it on',async page=>{
  const card=page.locator('.faces-ask');await card.getByRole('button',{name:'Ahora no'}).click();await card.waitFor({state:'detached'});
  await page.reload();await page.locator('.photo-card.front').waitFor();await page.waitForTimeout(1500);assert.equal(await card.count(),0);assert.equal((await calls(page,'scan')).length+(await calls(page,'enable')).length,0);
  await open(page);await page.getByRole('button',{name:'Activar Personas'}).waitFor();
 },{ask:true}],
 ['said yes and the model is missing: it is fetched without asking anybody',async page=>{
  await page.waitForFunction(()=>window.appleFixture.calls.some(c=>c.method==='scan'));assert.equal((await calls(page,'enable')).length,1);assert.equal(await page.locator('.faces-ask').count(),0);
 },{ask:true,before:()=>{const send=window.Capacitor.nativePromise;let first=true;window.Capacitor.nativePromise=async(plugin,method,args)=>{if(plugin==='CocoFaces'&&method==='status'&&first){first=false;return {state:'missing',download:true};}return send(plugin,method,args);};}}],
 ['nothing is looked at before the yes; then it starts, says how far it is and finds who repeats',async page=>{
  await open(page);await page.locator('.people-welcome').waitFor();
  assert.deepEqual([...new Set((await page.evaluate(()=>window.appleFixture.calls.filter(c=>c.plugin==='CocoFaces'&&c.method!=='removeListener').map(c=>c.method))))],['status'],'only whether it can');
  await page.getByRole('button',{name:'Activar Personas'}).click();await page.getByText('Mirando quién sale en tus fotos').waitFor();
  await page.locator('.is-unknown .person').first().waitFor({timeout:12000});assert.ok((await calls(page,'scan')).every(a=>a.count<=12),'short steps');
 }],
 ['a download that fails says so and can be tried again',async page=>{
  await open(page);await page.getByRole('button',{name:'Activar Personas'}).click();await page.getByText('No se pudo descargar').waitFor();
  await page.evaluate(()=>{window.appleFixture.facesError={};});await page.getByRole('button',{name:'Descargar de nuevo'}).click();await page.getByText('Mirando quién sale').waitFor();
 },{before:()=>{window.appleFixture.facesError={enable:true};}}],
 ['a phone that cannot has no Personas at all',async page=>{await open(page,'Filtros');await tab(page,'Ajustes').waitFor();await page.waitForTimeout(300);assert.equal(await tab(page,'Personas').count(),0);assert.equal(await page.locator('.people-strip').count(),0);},{before:()=>{window.appleFixture.facesError={status:true};}}],
 ['a group: what is not them is taken out, it gets a name, and the photos are theirs',async page=>{
  await open(page);await page.locator('.is-unknown .person').first().click();const faces=page.locator('.group-face');await faces.nth(2).click();
  assert.equal(await faces.nth(2).getAttribute('aria-pressed'),'false');await page.locator('.people-name input').fill('  Luis  ');await page.getByRole('button',{name:'Buscar en mis fotos'}).click();
  await page.locator('.person-page').getByText('Luis',{exact:true}).waitFor();const [sent]=await calls(page,'learn');assert.equal(sent.name,'Luis');assert.equal(sent.no.length,1);assert.ok(sent.yes.length>=3&&!sent.yes.includes(sent.no[0]));
  await page.getByTestId('see-person').click();await page.locator('.mano-sheet-body').waitFor({state:'detached'});
  await page.locator('#filter-trigger').click();await page.locator('.strip-person[aria-pressed=true]').getByText('Luis').waitFor();
 },{known:true}],
 ['somebody who is already known takes the new faces',async page=>{
  await open(page);await page.locator('.is-unknown .person').first().click();await page.locator('.people-same .strip-person').click();await page.locator('.person-page').waitFor();
  assert.equal((await calls(page,'learn')).length,0);const [said]=await calls(page,'answer');assert.equal(said.person,'p0');assert.equal(said.yes,true);
 },{known:true}],
 ['the questions: right is yes, left is no, a short drag nothing, and an answer can be taken back',async page=>{
  await open(page);await page.locator('[data-person]').click();await page.locator('.doubts').click();await page.locator('.ask-photo img').waitFor();
  await swipe(page,30);await page.waitForTimeout(400);assert.equal((await calls(page,'answer')).length,0,'a short drag is not an answer');
  await swipe(page,-150);await page.waitForFunction(()=>document.querySelector('.ask-who small')?.textContent==='La última');assert.equal((await calls(page,'answer'))[0].yes,false);
  await settled(page);
  await page.getByRole('button',{name:'Deshacer'}).click();await page.waitForFunction(()=>/Quedan 2/.test(document.querySelector('.ask-who small').textContent));assert.equal('yes' in (await calls(page,'answer'))[1],false);
  await swipe(page,150);await page.waitForFunction(()=>document.querySelector('.ask-who small')?.textContent==='La última');await page.waitForTimeout(200);await page.locator('.ask-answer.is-yes').click();
  await page.getByText('No me queda ninguna duda').waitFor();
 },{known:true,motion:'no-preference'}],
 ['a photo where they are not is corrected, and that too can be undone',async page=>{
  await open(page);await page.locator('[data-person]').click();const shots=page.locator('.person-shot');await shots.first().waitFor();const before=await shots.count();
  await shots.nth(1).click();await page.getByRole('button',{name:'En esta foto no sale Ana'}).click();await page.waitForFunction(n=>document.querySelectorAll('.person-shot').length===n,before-1);
  await page.locator('.person-fixed').getByRole('button',{name:'Deshacer'}).click();await page.waitForFunction(()=>window.appleFixture.calls.filter(c=>c.method==='answer').length===2);
 },{known:true}],
 ['a name in a phrase is a filter with its chip',async page=>{
  await open(page,'Filtros');await page.locator('.strip-person').waitFor();const button=page.getByTestId('filter-count'),all=await button.innerText();await page.locator('.ask-field input').fill('fotos de ana');
  await page.locator('.ask-chip').getByText('Ana').waitFor();assert.equal(await page.locator('.strip-person').getAttribute('aria-pressed'),'true');assert.notEqual(await button.innerText(),all);
  await page.locator('.ask-chip').click();await page.waitForFunction(()=>document.querySelector('.strip-person').getAttribute('aria-pressed')==='false');assert.equal(await button.innerText(),all);
 },{known:true}],
 ['forgetting asks first, and a filter of somebody forgotten does not stay on',async page=>{
  await open(page,'Filtros');await page.locator('.strip-person').click();await page.locator('.native-sheet>header button').click();await page.locator('.mano-sheet-body').waitFor({state:'detached'});
  await open(page);await page.locator('[data-person]').click();await page.getByRole('button',{name:'Olvidar a esta persona'}).click();assert.equal((await calls(page,'forget')).length,0);
  await page.getByRole('button',{name:'Olvidar',exact:true}).click();await page.waitForFunction(()=>!document.querySelector('[data-person]')&&document.querySelector('.is-unknown'));
  await tab(page,'Filtros').click();await page.waitForFunction(()=>!document.querySelector('.strip-person'));await page.keyboard.press('Escape');await page.locator('.photo-card.front').waitFor();
  await page.waitForFunction(()=>!document.querySelector('#filter-trigger').matches('.is-active')&&/^\d+\/40$/.test(document.querySelector('.session-count,[data-count-total]')?.textContent.trim()??'0/40'));
  await page.waitForTimeout(500);assert.equal(await page.evaluate(()=>JSON.stringify(window.appleFixture.saved??Object.entries(localStorage).filter(([k])=>/filter/.test(k))).includes('who')),false);
 },{known:true}],
 ['erasing everything goes back to the start',async page=>{
  await open(page);await page.getByRole('button',{name:'Borrar todo lo de Personas'}).click();await page.getByRole('button',{name:'Borrar todo',exact:true}).click();
  await page.locator('.people-welcome').waitFor();assert.equal((await calls(page,'erase')).length,1);await tab(page,'Filtros').click();assert.equal(await page.locator('.strip-person').count(),0);
 },{known:true}],
 ['a face touched in the photo held large leads to who it is',async page=>{
  await open(page,'Filtros');await page.locator('.strip-person').click();await page.locator('.native-sheet>header button').click();await page.locator('.mano-sheet-body').waitFor({state:'detached'});
  await page.locator('.photo-card.front').getByRole('button',{name:'Anclar',exact:true}).dispatchEvent('click');await page.getByRole('button',{name:'¿Quién sale?'}).click();
  await page.locator('.face-spot.is-known').click();await page.getByRole('button',{name:'Su perfil'}).click();await page.locator('.person-page').getByText('Ana',{exact:true}).waitFor();assert.equal(await page.locator('.inspection.is-pinned').count(),0);
 },{known:true}],
];
const queue=[...jobs];await Promise.all(Array.from({length:3},async()=>{for(let job;job=queue.shift();)await run(...job);}));
await browser.close();if(failed)process.exit(1);
