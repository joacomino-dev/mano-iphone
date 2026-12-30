// The App Store screen of the censor mode: the real app (native page, drawn faces of the tests) inside the frame of
// compose-store-frames.mjs, with the card and two more prints of the same couple coming out of the phone.
// The photos are the generated ones, already covered by the app's own code (cover.swift): .github/workflows/store-censor.yml.
// Without STORE_PHOTOS the couple is drawn (scenes.mjs), only to try the layout. docs/apple-readiness/storefront/CENSOR_SCREEN.md.
// Usage, from mano/ with `npx vite --port 4186` running: STORE_PHOTOS=<dir> node scripts/store-censor/compose.mjs <outdir> [emoji] [lang,...]
import { chromium } from 'playwright-core'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { installAppleFixture } from '../../tests/apple-fixture.mjs'; import { manyPhotos, peopleFixture } from '../../tests/people-fixture.mjs'; import { scenes } from './scenes.mjs';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../../..'),[S,EMOJI='🤡',only]=process.argv.slice(2);
if(!S){console.error('usage: compose.mjs <outdir> [emoji] [langs]');process.exit(2);}fs.mkdirSync(S,{recursive:true});
const COPY=JSON.parse(fs.readFileSync(root+'/docs/apple-readiness/storefront/store-frames.json','utf8')),LANGS=only?only.split(','):Object.keys(COPY.words);
const b=await chromium.launch({channel:process.env.STORE_BROWSER_CHANNEL});const code=await peopleFixture();
const png=async(svg)=>{const p=await b.newPage({viewport:{width:750,height:1000},deviceScaleFactor:1.6});await p.setContent(`<style>*{margin:0}svg{display:block}</style>${svg}`);const d='data:image/jpeg;base64,'+(await p.screenshot({type:'jpeg',quality:92})).toString('base64');await p.close();return d;};
const uri=(f,t)=>`data:${t};base64,${fs.readFileSync(f).toString('base64')}`,PHOTOS=process.env.STORE_PHOTOS;
const [beach,cafe,park]=PHOTOS?['x1-couple-beach','x2-couple-cafe','x3-couple-park'].map(n=>uri(`${PHOTOS}/${n}.jpg`,'image/jpeg')):await Promise.all([png(scenes.beach(EMOJI)),png(scenes.cafe(EMOJI)),png(scenes.park(EMOJI))]);
async function screen(LANG){const TEXT=[...COPY.frames['06-censor'][LANG],COPY.words[LANG].censor];
const c=await b.newContext({viewport:{width:440,height:956},hasTouch:true,reducedMotion:'reduce',deviceScaleFactor:3});
await c.addInitScript(()=>{window.peopleScenes=true;history.replaceState(null,'','?personas=lista');localStorage.setItem('coco-faces-asked','1');});
await c.addInitScript(installAppleFixture,{measured:true,language:LANG});await c.addInitScript(manyPhotos);await c.addInitScript(()=>{window.appleFixture.assets.forEach((a,i)=>{a.width=1500;a.height=2000;a.kind='photo';a.duration=0;a.date=Date.UTC(2026,10,22,18)-i*86400000*9;});});await c.addInitScript({content:code});await c.addInitScript(()=>localStorage.setItem('cocowash-library-session-v1',JSON.stringify({version:1,active:false,seed:1,filter:{seal:'all',order:'newest',media:'all',includeWaiting:true,v:2},context:{},updatedAt:1})));
await c.addInitScript(([one,two])=>{const send=window.Capacitor.nativePromise;window.Capacitor.nativePromise=(p,m,a)=>p==='PhotoLibrary'&&m==='thumbnail'?Promise.resolve({path:a.id==='fixture-0'?one:two,cloud:false}):p==='CocoFaces'&&m==='hidden'?Promise.resolve({photos:a.ids,videos:[]}):send(p,m,a);},[beach,cafe]);
const p=await c.newPage();p.setDefaultTimeout(9000);const cdp=await c.newCDPSession(p);await cdp.send('Emulation.setSafeAreaInsetsOverride',{insets:{top:62,bottom:34}});await p.goto('http://127.0.0.1:4186/native.html');
await p.locator('.photo-card.front').waitFor();await p.evaluate(veil=>window.Capacitor.nativePromise('CocoFaces','veil',{person:'p0',veil}),`emoji:${EMOJI}`);await p.locator('.photo-card.front .card-mask').waitFor();await p.waitForFunction(()=>!document.querySelector('.splash-lockup'));await p.waitForTimeout(900);
const box=await p.locator('.photo-card.front').boundingBox();await p.screenshot({path:`${S}/raw-${LANG}.png`});const mask=await p.locator('.card-mask').innerHTML(),at=await p.locator('.card-mask').boundingBox();
await c.close();
// ---- the frame: the compositor's own css
const src=fs.readFileSync(root+'/mano/scripts/compose-store-frames.mjs','utf8');const W=1320,H=2868,SHOT=1000,PT=SHOT/440,SCREEN_X=160,SCREEN_Y=626;
const asset=(r,t='image/webp')=>uri(root+'/mano/public/assets/'+r,t);
const css=new Function('asset','W','H','SHOT','PT','SCREEN_X','SCREEN_Y','process','return '+src.match(/const css = (`[\s\S]*?`);\n/)[1])(asset,W,H,SHOT,PT,SCREEN_X,SCREEN_Y,{env:{STORE_STAND_IN_FINAL:'1'}});
const raw=uri(`${S}/raw-${LANG}.png`,'image/png'),bar=uri(root+'/docs/apple-readiness/storefront/screens/es-02-favorite.jpg','image/jpeg');
const q=await b.newPage({viewport:{width:W,height:H},deviceScaleFactor:1});
const x=SCREEN_X+box.x*PT,w=box.width*PT,h=box.height*PT;
// `zoom`: from the top, keeping whoever is at `at` (a fraction of the width) where they were.
const print=(src,style,zoom=1,at=0.5)=>`<div class="print" style="${style}"><div><img src="${src}" style="width:${zoom*100}%;margin-left:${(1-zoom)*at*100}%"></div></div>`;
await q.setContent(`<!doctype html><html lang="${LANG}" dir="${LANG==='ar'?'rtl':'ltr'}"><head><meta charset="utf-8"><style>${css}
.status{position:absolute;left:${SCREEN_X}px;width:${SHOT}px;height:141px;border-radius:${55*PT}px ${55*PT}px 0 0;z-index:2;background:url(${bar}) -${SCREEN_X}px -${SCREEN_Y}px;mask-image:linear-gradient(#000 84%,transparent)}
h1:lang(ja) em{white-space:nowrap}
.print{position:absolute;background:#FFFDF7;padding:18px 18px 76px;border-radius:6px;box-shadow:0 34px 70px rgba(46,29,21,.34),0 10px 22px rgba(46,29,21,.18);z-index:3}
.print>div{aspect-ratio:3/4;overflow:hidden}.print img{display:block;aspect-ratio:3/4;object-fit:cover}
.front{position:absolute;z-index:4;overflow:hidden;border-radius:7px;box-shadow:0 40px 80px rgba(46,29,21,.42),0 10px 22px rgba(46,29,21,.2)}
.front img{position:absolute}
.badge{position:absolute;z-index:6;width:186px;height:186px;border-radius:50%;background:#2E1D15;border:10px solid #FFFDF7;box-shadow:0 0 0 6px #2E1D15,0 26px 44px rgba(46,29,21,.34);display:grid;place-items:center;color:#FFFDF7}
.badge svg{width:104px;height:104px}
</style></head><body style="--accent:#90481D"><div class="copy"><h1>${TEXT[0]}</h1><p>${TEXT[1]}</p></div><div class="screen"><img src="${raw}"></div><div class="status"></div>
${print(cafe,`width:560px;left:-58px;rotate:-9deg`)}${print(park,`width:560px;left:856px;rotate:8deg`,PHOTOS?1.15:1,.6)}
<div class="front" style="left:${x}px;width:${w}px;height:${h}px;rotate:-1.5deg;scale:1.05"><img src="${raw}" style="width:${SHOT}px;left:${-box.x*PT}px;top:${-box.y*PT}px"></div>
<div class="badge">${mask}</div><div class="pill" style="rotate:-4deg">${TEXT[2]}</div></body></html>`,{waitUntil:'load'});
await q.evaluate(async({y,x,w,h,PT,at,box,rtl})=>{await document.fonts.ready;const h1=document.querySelector('h1');let size=108;while(h1.getBoundingClientRect().height>size*1.02*2+6&&size>76){size-=4;h1.style.fontSize=size+'px';}
 const bottom=document.querySelector('.copy').getBoundingClientRect().bottom,s=document.querySelector('.screen'),top=Math.max(610,bottom+44);s.style.top=top+'px';const sy=top+16;document.querySelector('.status').style.top=sy+'px';
 const f=document.querySelector('.front');f.style.top=sy+y*PT+'px';const [a,c]=document.querySelectorAll('.print');a.style.top=sy+y*PT+330+'px';c.style.top=sy+y*PT-70+'px';
 const g=document.querySelector('.badge');const fr=f.getBoundingClientRect(),cx=x+w/2,cy=sy+y*PT+h/2,ang=-1.5*Math.PI/180,dx=((at.x+at.width/2-box.x)*PT-w/2)*1.05,dy=((at.y+at.height/2-box.y)*PT-h/2)*1.05;g.style.left=cx+dx*Math.cos(ang)-dy*Math.sin(ang)-93-52+'px';g.style.top=cy+dx*Math.sin(ang)+dy*Math.cos(ang)-93+'px';const pill=document.querySelector('.pill');pill.style.left=rtl?x+w-30-pill.offsetWidth+'px':x+30+'px';pill.style.top=sy+y*PT+h-70+'px';},{y:box.y,x,w,h,PT,at,box,rtl:LANG==='ar'});
await q.screenshot({path:`${S}/${LANG}-06-censor.jpg`,type:'jpeg',quality:92});await q.close();console.log('ok',LANG);}
try{for(let i=0;i<LANGS.length;i+=2)await Promise.all(LANGS.slice(i,i+2).map(screen));}finally{await b.close();}
