// «Pídelo con tus palabras» (user, 2026-12-24): a phrase in Filtros becomes chips over the same draft
// as the bar and the cards; each comes off with a tap, what was not understood is said, and the pile
// opens with exactly that. The index learns what is in photos measured before without measuring them
// again. Browser + synthetic bridge: Vision and Apple's model are played by the fixture.
import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import {installAppleFixture} from './apple-fixture.mjs';
const url=process.env.APPLE_AUDIT_URL||'http://127.0.0.1:4186/native.html';
const browser=await chromium.launch({channel:process.env.APPLE_BROWSER_CHANNEL||'msedge',headless:true});
const results=[],todo=[],suite=(name,run)=>todo.push(async()=>{await run();results.push(name);});
/** 120 photos, one every 8 hours back from now; one in three has a dog, one in four is a beach. */
async function open({width=390,height=844,language='es',model=null,before=false,hold=false,filter=null,voice=null}={}){
 const context=await browser.newContext({viewport:{width,height},hasTouch:true,reducedMotion:'reduce'});
 await context.addInitScript(installAppleFixture,{language,measured:true});
 await context.addInitScript(({model,before,hold,filter,voice})=>{const now=Date.now(),f=window.appleFixture,n=id=>Number(id.split('-')[1]);
  f.assets=Array.from({length:120},(_,i)=>({id:`fixture-${i}`,kind:i%20===7?'video':'photo',date:now-i*8*3600000-60000,width:1000,height:1500,duration:i%20===7?5:0,hasLocation:false,screenshot:i%10===9,demo:true,bytes:1000000}));
  if(filter)localStorage.setItem('cocowash-library-session-v1',JSON.stringify({version:1,active:false,seed:1,filter,context:{},updatedAt:1}));
  for(const name of ['understand','dictation','startDictation','stopDictation'])window.Capacitor.PluginHeaders[0].methods.push({name,rtype:'promise'});
  const send=window.Capacitor.nativePromise,labels=id=>[...(n(id)%3===0?['dog','animal']:[]),...(n(id)%4===0?['beach','ocean']:[])];
  window.Capacitor.nativePromise=async(plugin,method,args)=>{
   if(/dictation/i.test(method)){f.calls.push({plugin,method,args});
    if(method==='dictation')return {available:!!voice};
    if(method==='startDictation'){f.session=args.session;if(voice==='slow'){f.emit('dictation',{session:args.session,state:'downloading'});return new Promise(r=>{f.ready=()=>r({state:'listening'});});}return {state:voice==='denied'?'denied':'listening'};}
    return {};}
   if(method==='understand'){f.calls.push({plugin,method,args});if(!model)return {state:'unsupported'};await new Promise(r=>setTimeout(r,60));return {state:'ready',reading:model};}
   if(method==='classify'){f.calls.push({plugin,method,args});if(args.contents&&hold)await new Promise(r=>{f.release=r;});
    // Measured by 1.3 (`before`): no labels until they are asked for; videos, only then.
    return {results:Object.fromEntries(args.ids.filter(id=>n(id)%20!==7||args.contents).map(id=>[id,{...(n(id)%20===7?{}:{text:0,lines:0,sharp:100,luma:.5}),faces:0,...(before&&!args.contents?{}:{labels:labels(id)})}])),skipped:0,cancelled:false};}
   return send(plugin,method,args);};
 },{model,before,hold,filter,voice});
 const page=await context.newPage();page.setDefaultTimeout(12000);const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&!/Failed to load resource/.test(m.text()))errors.push(m.text());});
 await page.goto(url);await page.locator('.photo-card.front').waitFor();await page.waitForFunction(()=>!document.querySelector('.splash-lockup'));
 const field=page.locator('.ask-field input'),chips=()=>page.locator('.ask-chip').allInnerTexts(),say=async text=>{await field.fill(text);await page.waitForFunction(text=>document.querySelector('.ask').dataset.heard===text,text);await page.waitForTimeout(60);};
 return {page,field,chips,say,go:()=>page.getByTestId('apply-filters').innerText(),notes:()=>page.locator('.ask-notes').innerText().catch(()=>''),sheet:async()=>{await page.locator('#filter-trigger').click();await field.waitFor();},
  close:async()=>{assert.deepEqual(errors,[]);await context.close();}};
}
/** Photos of the fixture taken on local day `back` with a dog (and at the beach). */
const expected=(back,also=()=>true)=>{const now=new Date(),day=new Date(now.getFullYear(),now.getMonth(),now.getDate()-back).toDateString();let n=0;for(let i=0;i<120;i++)if(new Date(now-i*8*3600000-60000).toDateString()===day&&also(i))n++;return n;};
try{
 suite('the user’s phrase: that day, with the dog; the pile opens with exactly those',async()=>{
  const a=await open();await a.sheet();await a.say('quiero revisar las fotos de hace 5 días y que solo sean fotos donde sale mi perrito');
  const date=new Date(Date.now()-5*86400000).toLocaleDateString('es',{day:'numeric',month:'long',...(new Date(Date.now()-5*86400000).getFullYear()===new Date().getFullYear()?{}:{year:'numeric'})}),count=expected(5,i=>i%3===0);
  assert.deepEqual(await a.chips(),[date,'Perros']);assert.equal(await a.go(),count?`Ver ${count} foto${count>1?'s':''}`:'Aplicar filtros');assert.equal(await a.notes(),'');
  // The other reading: from that day on.
  await a.page.getByRole('button',{name:'Desde entonces'}).click();assert.deepEqual(await a.chips(),[`Desde el ${date}`,'Perros']);
  await a.page.getByRole('button',{name:'Solo entonces'}).click();assert.deepEqual(await a.chips(),[date,'Perros']);
  // A chip off: the rest stays, and the counts follow.
  await a.page.getByRole('button',{name:`Quitar: ${date}`}).click();assert.deepEqual(await a.chips(),['Perros']);
  const total=Array.from({length:120},(_,i)=>i).filter(i=>i%3===0).length;assert.match(await a.go(),new RegExp(`Ver ${total} `));
  await a.page.getByTestId('apply-filters').click();await a.page.locator('.ask').waitFor({state:'detached'});await a.page.locator('.photo-card.front').waitFor();
  assert.match(await a.page.locator('.pile-count').innerText(),new RegExp(`${total}`));
  assert.equal(Number((await a.page.locator('.photo-card.front').getAttribute('data-testid')).split('-').at(-1))%3,0,'a dog on the table');
  // Back in Filtros without a phrase: what neither the bar nor the cards can say still shows, and comes off.
  await a.sheet();assert.deepEqual(await a.chips(),['Perros']);await a.page.getByRole('button',{name:'Quitar: Perros'}).click();await a.page.waitForFunction(()=>!document.querySelector('.ask-chip'));assert.match(await a.go(),/Ver 120 /);
  await a.close();});

 suite('what it cannot do is said; the phrase, the bar and the cards are one draft; erasing it brings back what was there',async()=>{
  const a=await open({filter:{seal:'all',order:'oldest',media:'video',includeWaiting:false,dateRange:'all',smart:'all',v:2}});await a.sheet();assert.match(await a.go(),/Ver 6 /);
  await a.say('perros en la playa en Cartagena, sin capturas');assert.deepEqual(await a.chips(),['Perros','Playa']);
  assert.match(await a.notes(),/No entendí: «Cartagena»/);assert.match(await a.notes(),/No tengo un filtro para: «sin capturas»/);
  await a.page.locator('.note[data-set=screenshots]').click();assert.deepEqual(await a.chips(),['Perros','Playa','Capturas'],'a card chosen by hand is one more chip');
  await a.say('vídeos pesados');assert.deepEqual(await a.chips(),['Vídeos pesados']);assert.equal(await a.page.locator('.note[data-set=heavy]').getAttribute('aria-pressed'),'true');
  await a.say('que tal');assert.deepEqual(await a.chips(),['Vídeos','Más antiguas'],'nothing understood: what was on before');
  await a.page.getByRole('button',{name:'Borrar la frase'}).click();await a.page.waitForFunction(()=>!document.querySelector('.ask-chip'));assert.match(await a.go(),/Ver 6 /,'the filter from before the phrase');
  await a.say('gatos');await a.page.getByRole('button',{name:'Resetear filtros'}).click();assert.equal(await a.field.inputValue(),'','reset takes the phrase too');assert.match(await a.go(),/Ver 120 /);await a.close();});

 suite('photos measured by 1.3 keep what they had and learn the rest; meanwhile it says how many are left',async()=>{
  const a=await open({before:true,hold:true});await a.page.waitForFunction(()=>window.appleFixture.calls.some(c=>c.method==='classify'&&c.args.contents));
  await a.sheet();await a.say('perros');assert.match(await a.notes(),/Quedan 120 por mirar/);await a.page.evaluate(()=>window.appleFixture.release());await a.page.waitForFunction(()=>/Ver 40 /.test(document.querySelector('[data-testid=apply-filters]').innerText));assert.equal(await a.notes(),'');
  const calls=await a.page.evaluate(()=>window.appleFixture.calls.filter(c=>c.method==='classify').map(c=>[!!c.args.contents,c.args.ids.length]));
  assert.deepEqual(calls,[[false,114],[true,120]],'photos once, then only what was missing, videos included');await a.close();});

 suite('Apple’s model: asked only for what is left, only adds, never touches a chip taken off',async()=>{
  const model={visible:['snow','cat'],without:[],when:'date',unit:'none',amount:0,day:0,month:5,year:2020,kind:'any',quick:'none',order:'none',leftover:[]};
  const a=await open({model});await a.sheet();const asked=()=>a.page.evaluate(()=>window.appleFixture.calls.filter(c=>c.method==='understand').map(c=>c.args));
  await a.say('perros en la playa');await a.page.waitForTimeout(900);assert.deepEqual(await asked(),[],'the rules understood it all: no model');
  await a.say('nevó en la playa ayer');assert.match(await a.notes(),/«nevó»/);const [day]=await a.chips();
  await a.page.waitForFunction(()=>document.querySelectorAll('.ask-chip').length===3);assert.deepEqual(await a.chips(),[day,'Playa','Nieve'],'one word left, one filter added; the date stays');assert.equal(await a.notes(),'');
  assert.deepEqual(await asked(),[{text:'nevó en la playa ayer',unknown:['nevó'],language:'es'}],'the phrase and nothing else');
  await a.say('granizó en la playa hoy');await a.page.getByRole('button',{name:'Quitar: Playa'}).click();await a.page.waitForTimeout(1000);
  assert.ok(!(await a.chips()).includes('Playa'),'what was taken off is not put back');await a.close();
  const none=await open();await none.sheet();for(const text of ['unicornios','dragones']){await none.say(text);await none.page.waitForTimeout(850);}
  assert.equal(await none.page.evaluate(()=>window.appleFixture.calls.filter(c=>c.method==='understand').length),1,'without a model it is asked once');assert.match(await none.notes(),/dragones/);await none.close();});

 const calls=(a,method)=>a.page.evaluate(m=>window.appleFixture.calls.filter(c=>c.method===m).map(c=>c.args),method),speak=(a,text)=>a.page.evaluate(text=>{const f=window.appleFixture;f.emit('dictation',{session:f.session,state:'text',text});},text);
 const mic=a=>a.page.getByRole('button',{name:'Decirlo en voz alta'}),off=a=>a.page.getByRole('button',{name:'Dejar de escuchar'});
 suite('out loud: the microphone only opens when it is touched, the phrase appears as it is said and closes by itself',async()=>{
  const a=await open({voice:'yes'});await a.sheet();await mic(a).waitFor();assert.deepEqual(await calls(a,'startDictation'),[],'nothing is asked for before touching it');
  await mic(a).click();await off(a).waitFor();assert.equal(await a.field.getAttribute('placeholder'),'Te escucho…');assert.equal((await calls(a,'startDictation'))[0].language,'es');
  await speak(a,'Fotos de');await speak(a,'Fotos de perros');await a.page.waitForFunction(()=>document.querySelectorAll('.ask-chip').length===1);await speak(a,'Fotos de perros en la playa.');
  assert.equal(await a.field.inputValue(),'Fotos de perros en la playa.');await off(a).waitFor({state:'detached'});
  assert.deepEqual(await calls(a,'stopDictation'),[{}]);assert.deepEqual(await a.chips(),['Perros','Playa']);assert.equal(await a.notes(),'');
  await speak(a,'esto llega tarde');await a.page.waitForTimeout(400);assert.equal(await a.field.inputValue(),'Fotos de perros en la playa.','closed is closed');
  // Again: erased, touched, and typing takes over.
  await a.page.getByRole('button',{name:'Borrar la frase'}).click();await mic(a).click();await off(a).waitFor();await speak(a,'gatos');await a.say('vídeos');assert.equal(await off(a).count(),0);assert.deepEqual((await calls(a,'stopDictation')).at(-1),{cancel:true});assert.deepEqual(await a.chips(),['Vídeos']);
  await a.close();});
 suite('no permission, no language yet, nobody speaking: it says so, and typing still works',async()=>{
  const no=await open({voice:'denied'});await no.sheet();await mic(no).click();await no.page.getByText('CocoWash no tiene permiso para usar el micrófono.').waitFor();await no.page.getByRole('button',{name:'Abrir Ajustes'}).click();assert.equal((await calls(no,'openSettings')).length,1);
  await no.say('perros');assert.deepEqual(await no.chips(),['Perros']);assert.equal(await no.notes(),'');await no.close();
  const slow=await open({voice:'slow'});await slow.sheet();await mic(slow).click();await slow.page.getByText(/el iPhone descarga tu idioma de Apple/).waitFor();await off(slow).click();await mic(slow).waitFor();assert.deepEqual(await calls(slow,'stopDictation'),[{cancel:true}]);
  await slow.page.evaluate(()=>window.appleFixture.ready());await speak(slow,'gatos');await slow.page.waitForTimeout(300);assert.equal(await off(slow).count(),0,'never mind means never mind');assert.equal(await slow.field.inputValue(),'');await slow.close();
  const quiet=await open({voice:'yes'});await quiet.sheet();await mic(quiet).click();await quiet.page.getByText('No oí nada.').waitFor({timeout:9000});assert.equal(await off(quiet).count(),0);
  await mic(quiet).click();await off(quiet).waitFor();await quiet.page.evaluate(()=>{const f=window.appleFixture;f.emit('dictation',{session:f.session,state:'ended'});});await mic(quiet).waitFor();await quiet.close();
  const none=await open();await none.sheet();await none.page.waitForTimeout(200);assert.equal(await mic(none).count(),0,'where the iPhone cannot, there is no button');await none.close();});

 suite('the eight cards are in sight at 390 × 844',async()=>{const a=await open();await a.sheet();await a.page.waitForTimeout(200);
  const seen=await a.page.evaluate(()=>{const foot=document.querySelector('.filter-apply').getBoundingClientRect().top;return [...document.querySelectorAll('.note')].filter(n=>n.getBoundingClientRect().bottom<=foot+1).length;});assert.equal(seen,8);await a.close();});

 const PHRASES={es:'mis perros y gatos en la playa hace 2 meses',en:'my dogs and cats at the beach 2 months ago',fr:'mes chiens et chats à la plage il y a 2 mois',de:'Hunde und Katzen am Strand vor 2 Monaten',it:'cani e gatti in spiaggia 2 mesi fa',ar:'كلاب وقطط في الشاطئ قبل شهرين',ja:'2か月前のビーチの犬と猫'};
 for(const [language,phrase] of Object.entries(PHRASES))suite(`${language} at 320`,async()=>{const a=await open({width:320,height:693,language});await a.sheet();await a.say(phrase);assert.equal((await a.chips()).length,4,`${language}: ${await a.chips()}`);
  const out=await a.page.locator('.ask-chip,.ask-reading,.ask-field').evaluateAll(l=>l.filter(e=>{const r=e.getBoundingClientRect(),p=document.querySelector('.filters-panel').getBoundingClientRect();return r.left<p.left-6||r.right>p.right+6||e.scrollWidth>e.clientWidth+1;}).map(e=>e.innerText));assert.deepEqual(out,[],language);await a.close();});
 await Promise.all([0,1,2].map(async()=>{for(let run;run=todo.shift();)await run();}));
 console.log(`PASS ${results.join('; ')}`);
}finally{await browser.close();}
