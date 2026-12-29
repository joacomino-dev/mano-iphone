import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ArrowCounterClockwiseIcon, ArrowsLeftRightIcon, CaretDownIcon, CheckIcon } from '@phosphor-icons/react';
import type { Analysis } from './analysis';
import { favoritesTotal, filterChanged, hasKind, initialFilter, KINDS, mixed, setSummary, LEVELS, type Asset, type Filter, type Kind, type Order, type RecordState, type SetSummary, type Smart } from './domain';
import { haptic } from './haptics';
import { LevelStar, levelStars, sealRest, Stamp, withStars } from './Stamp';
import { formatNumber, locale, t, tn } from './i18n';
import { onAndroid } from './locales/android';
import { formatBytes } from './meta';
import { Marker, Morph, Ring } from './Motion';
import { AskBar } from './AskBar';
import { PeopleStrip } from './PeopleBits';
import type { Person } from './faces';
import { filterSaid, rangeName, wholeMonth, wholeYear } from './filterChips';

/** Week days from Monday, in the app's language (narrow forms: L M X J V S D). */
const weekDays = () => Array.from({ length: 7 }, (_, i) => new Intl.DateTimeFormat(locale, { weekday: 'narrow' }).format(new Date(2024, 0, 1 + i)));
function DateCalendar({from,to,since,change}:{from?:string;to?:string;since:number;change:(value:Partial<Filter>)=>void}) {
 const [month,setMonth]=useState(()=>{const date=from?new Date(`${from}T12:00:00`):new Date();return new Date(date.getFullYear(),date.getMonth(),1);});
 const [target,setTarget]=useState<'from'|'to'>(from?'to':'from');
 const days=new Date(month.getFullYear(),month.getMonth()+1,0).getDate();const offset=(month.getDay()+6)%7;
 const display=(value?:string)=>value?new Date(`${value}T12:00:00`).toLocaleDateString(locale,{day:'numeric',month:'short',year:'numeric'}):t('Elegir fecha');
 // Any year of the library in one tap (user's library may start in 2009: month by month was endless).
 const now=new Date().getFullYear(),first=Math.min(since,month.getFullYear(),now),last=Math.max(now,month.getFullYear());
 const years=Array.from({length:last-first+1},(_,i)=>last-i);
 const year=month.getFullYear(),whole=(range:{from:string;to:string})=>range.from===from&&range.to===to;
 const quick:[string,{from:string;to:string}][]=[[t('Todo el año'),wholeYear(year)],[t('Todo el mes'),wholeMonth(year,month.getMonth())]];
 return <div className="range-calendar"><div className="range-endpoints"><button aria-pressed={target==='from'} onClick={()=>setTarget('from')}>{t('Desde')}<strong>{display(from)}</strong></button><button aria-pressed={target==='to'} onClick={()=>setTarget('to')}>{t('Hasta')}<strong>{display(to)}</strong></button></div><div className="calendar-heading"><button aria-label={t('Mes anterior')} onClick={()=>setMonth(m=>new Date(m.getFullYear(),m.getMonth()-1,1))}><span className="flip-rtl">‹</span></button><span className="calendar-jump"><select aria-label={t('Mes')} value={month.getMonth()} onChange={e=>setMonth(new Date(month.getFullYear(),Number(e.target.value),1))}>{Array.from({length:12},(_,i)=><option key={i} value={i}>{new Date(2024,i,1).toLocaleDateString(locale,{month:'long'})}</option>)}</select><select aria-label={t('Año')} value={month.getFullYear()} onChange={e=>setMonth(new Date(Number(e.target.value),month.getMonth(),1))}>{years.map(year=><option key={year} value={year}>{year}</option>)}</select></span><button aria-label={t('Mes siguiente')} onClick={()=>setMonth(m=>new Date(m.getFullYear(),m.getMonth()+1,1))}><span className="flip-rtl">›</span></button></div><div className="calendar-quick">{quick.map(([label,range])=><button key={label} type="button" className="chip" aria-pressed={whole(range)} onClick={()=>{change(range);setTarget('from');}}>{label}</button>)}</div><div className="calendar-days" role="group" aria-label={t('Calendario')}>{weekDays().map((day,i)=><span key={i} aria-hidden="true">{day}</span>)}{Array.from({length:offset},(_,i)=><span key={`empty-${i}`}/>)}{Array.from({length:days},(_,i)=>{const date=new Date(month.getFullYear(),month.getMonth(),i+1,12);const value=`${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(i+1).padStart(2,'0')}`;return <button key={value} className={from&&to&&value>from&&value<to?'in-range':''} aria-label={date.toLocaleDateString(locale,{day:'numeric',month:'long',year:'numeric'})} aria-pressed={value===from||value===to} onClick={()=>{if(target==='from'){change({from:value,...(to&&to<value?{to:undefined}:{})});setTarget('to');}else if(from&&value<from){change({from:value,to:from});}else change({to:value});}}>{formatNumber(i+1)}</button>;})}</div></div>;
}

/** Background measuring state shown next to the sets that depend on it. */
export type IndexProgress = { sized: number; total: number; analyzed: number; photos: number; measuring: boolean; analyzing: boolean; grouping: boolean; grouped?: number;
  /** The whole analysis, faces included, and what it is doing now (analysis.ts). */
  share?: number; analysis?: Analysis; faces?: { waiting?: 'heat' | 'memory' | 'power'; fetching?: number; missing?: boolean };
  /** Photos and videos whose content is not known yet, and whether it is being looked at now. */
  unseen: number; seeing: boolean };

/** The quick filters (user, 2026-12-22): always the same drawing for each kind, never one of
 * the person's photos: clearer, private and nothing to load. The line says what goes in it; it
 * shows when it is the only thing chosen. */
const SETS: { value: Smart; title: () => string; line: () => string }[] = [
 { value: 'all', title: () => t('Un poco de todo'), line: () => t('Todo lo que te falta por revisar.') },
 { value: 'similar', title: () => t('Duplicadas'), line: () => t('Iguales o casi iguales, para elegir cuál se queda.') },
 { value: 'heavy', title: () => t('Vídeos pesados'), line: () => t('De más de 50 MB, primero los más grandes.') },
 { value: 'lowQuality', title: () => t('Borrosas'), line: () => t('Movidas, muy oscuras o quemadas.') },
 { value: 'text', title: () => t('Documentos'), line: () => t('Facturas, recibos, notas y chats.') },
 { value: 'screenshots', title: () => t('Capturas'), line: () => t('Capturas y grabaciones de pantalla.') },
 { value: 'later', title: () => t('Para luego'), line: () => t('Lo que dejaste para después.') },
 { value: 'favorites', title: () => t('Favoritas'), line: () => t('Aquí el corazón las quita de Favoritas; no se eliminan.') },
];
/** «Al azar» on its own row, then the pairs that read as opposites. */
const ORDER: [Order, () => string][] = [['random', () => t('Al azar')], ['oldest', () => t('Más antiguas')], ['newest', () => t('Más recientes')], ['largest', () => t('Más pesadas')], ['smallest', () => t('Más ligeras')]];
const ORDER_HINT: Partial<Record<Order, () => string>> = {
 oldest: () => t('Cronológico: de tu primera foto a la última. Sabes siempre por dónde vas.'),
 newest: () => t('Cronológico inverso: empieza por lo último que guardaste.'),
 largest: () => t('Primero lo que más espacio ocupa: el camino corto para liberar memoria.'),
 smallest: () => t('Primero lo más ligero.'),
};
const MEDIA = [['all', () => t('Todo')], ['photo', () => t('Fotos')], ['video', () => t('Vídeos')], ['live', () => t('Live Photos')]] as const;
/** Android has no Live Photos, and no on-device text detector yet: those two choices
 * would always be empty there, so they are not offered (ROADMAP_PLAYSTORE, P0). */
const media = () => onAndroid() ? MEDIA.filter(([value]) => value !== 'live') : MEDIA;
const sets = () => onAndroid() ? SETS.filter(({ value }) => value !== 'text') : SETS;
/** Each range: its name among the choices and the short one for the thin bar. */
const RANGES = [['all', () => t('Cualquier fecha'), () => t('Todas')], ['1h', () => t('Última hora'), () => t('1 h')], ['24h', () => t('Últimas 24 h'), () => t('24 h')], ['7d', () => t('Últimos 7 días'), () => t('7 días')], ['30d', () => t('Últimos 30 días'), () => t('30 días')], ['1y', () => t('Último año'), () => t('1 año')], ['custom', () => t('Elegir fechas'), () => t('A medida')]] as const;

/** The legend's level mark: the mini keep stamp and its stars in a row. */
function Level({ level }: { level: number }) {
  return <strong className="seal-level" aria-label={withStars(stars => t('Sello {level}: {rest}', { level: stars, rest: '' }), level).replace(/[:：]\s*$/, '')}>
    <Stamp kind="keep" className="seal-level-stamp"/>{Array.from({ length: levelStars(level) }, (_, k) => <LevelStar key={k}/>)}
  </strong>;
}
/** Quick choices: chips in two columns, one chosen. */
function Chips<T extends string | number>({ label, value, options, change }: { label: string; value: T; options: [T, string][]; change: (value: T) => void }) {
 return <div className="chip-grid" role="group" aria-label={label}>{options.map(([option, text]) => <button key={String(option)} type="button" className="chip" aria-pressed={value === option} onClick={() => change(option)}>{text}</button>)}</div>;
}

/** What the set weighs, large and with no words around it (user, 2026-12-22): exact when every
 * original is measured; «+» when some are only in iCloud, so it weighs more; «≈» for duplicates,
 * the estimate of what is freed when one of each group stays. */
function weightLabel({ count, bytes, freeable, unknown }: SetSummary, measuring: boolean, duplicates = false) {
 if (!count) return '';
 const size = formatBytes(duplicates ? freeable : bytes, locale)?.replace(' ', '\u00a0');
 if (!size) return measuring ? t('Midiendo…') : t('Sin medir');
 return `${duplicates ? '≈' : ''}${size}${unknown ? '+' : ''}`;
}
/** `pending`: this kind is still being looked for; a ring where the weight will be fills with `progress`
 * (turning when there is no figure), so an empty card never reads as «there is nothing». */
function Note({ set, summary, chosen, pending, progress, measuring, choose }: { set: typeof SETS[number]; summary: SetSummary; chosen: boolean; pending: boolean; progress?: number; measuring: boolean; choose: () => void }) {
 const amount = set.value === 'similar' ? tn('groups', summary.groups) : tn(!summary.videos ? 'photos' : summary.videos === summary.count ? 'videos' : 'files', summary.count);
 return <button type="button" className={`note${summary.count || pending ? '' : ' is-empty'}`} data-set={set.value} aria-pressed={chosen} onClick={choose}>
  <img className="note-art" src={`/assets/filters/${set.value}.webp`} alt="" draggable={false}/>
  <span className="note-text"><strong>{set.title()}</strong>
   {summary.count ? <span className="note-facts"><span>{amount}</span><b>{weightLabel(summary, measuring, set.value === 'similar')}</b></span> : <span className="note-facts"><span>{pending ? t('Analizando…') : t('Vacío')}</span>{pending && <Ring value={progress} size={22}/>}</span>}</span>
  <span className="note-check" aria-hidden="true"><CheckIcon size={15} weight="bold"/></span>
 </button>;
}
const NOBODY:Person[]=[];
type Part = 'media' | 'date' | 'order' | 'seal';
const PARTS: Part[] = ['media', 'date', 'order', 'seal'];
/** What enters the pile (user, 2026-12-22). First a thin bar with type, date, order and
 * seals, each with its current value; a tap opens its choices right below. Then the
 * cards, as many as wanted at once. Every touch is already on (user, 2026-12-29: people chose
 * «Borrosas» and left without «Aplicar»): the pile changes behind the sheet and the foot says what is
 * in it. `people`: those of «Personas», once there are any; `left`, photos not looked at for them yet. */
const APPLY_MS = 120;
const same = (a: Filter, b: Filter) => { const key = ({ seal, order, media, includeWaiting, dateRange, from, to, kinds, kindsAll, about, who, whoAny }: Filter) => JSON.stringify([seal, order, media, !!includeWaiting, dateRange ?? 'all', from ?? '', to ?? '', kinds ?? [], !!kindsAll, about ?? [], who ?? [], !!whoAny]); return key(a) === key(b); };
/** What is really on: «Elegir fechas» without any date yet is any date. */
const settled = (draft: Filter): Filter => draft.dateRange === 'custom' && !draft.from && !draft.to ? { ...draft, dateRange: 'all' } : draft;
export function Filters({filter,assets,state,apply,index,suggested,people=NOBODY,left=0}: {people?:Person[];left?:number;filter:Filter;suggested?:Kind;assets:Asset[];state:RecordState;apply:(f:Filter)=>void;index:IndexProgress}) {
 const [draft,setDraft]=useState<Filter>({...initialFilter,...filter,...(suggested?{kinds:[suggested]}:{})});
 const [open,setOpen]=useState<Part|null>(null);
 // Reset, the phrase goes too.
 const [fresh,setFresh]=useState(0);
 // The touch shows at once and the pile follows a moment later, so several in a row are one change.
 // Whatever closes the sheet, nothing chosen is lost.
 const sent=useRef(filter),latest=useRef({draft,apply});latest.current={draft,apply};
 const send=()=>{const {draft,apply}=latest.current,next=settled(draft);if(same(next,sent.current))return;sent.current=next;apply({...next,v:2});};
 useEffect(()=>{const timer=setTimeout(send,APPLY_MS);return()=>clearTimeout(timer);},[draft]);
 useEffect(()=>()=>send(),[]);
 // Changed from somewhere else (the widget, «Ver sus fotos», a person who was forgotten): the sheet says
 // what there is, and closing it at that moment must not put back what was there.
 useEffect(()=>{if(!same(filter,sent.current)){const next={...initialFilter,...filter};sent.current=filter;latest.current.draft=next;setDraft(next);}},[filter]);
 const update=(change:Partial<Filter>)=>{haptic('selection');setDraft(d=>({...d,...change}));};
 const kinds=draft.kinds??[],only=mixed(draft).length===1&&!hasKind(draft,'favorites')?mixed(draft)[0]:undefined;
 const choose=(value:Smart)=>update(value==='all'?{kinds:undefined,kindsAll:undefined}:{kinds:KINDS.filter(kind=>kinds.includes(kind)!==(kind===value))});
 // Every card answers to the bar above. It counts what it holds or, looking for all of them at once,
 // what would be left with it too.
 const barKey=JSON.stringify({...draft,kinds:undefined,order:undefined}),kindsKey=kinds.join(),also:Kind[]=draft.kindsAll?kinds:kinds.filter(kind=>kind==='favorites');
 const cards=useMemo(()=>{const now=Date.now();return Object.fromEntries(sets().filter(({value})=>value!=='favorites').map(({value})=>[value,setSummary(assets,state,{...draft,kinds:value==='all'?[]:[...also.filter(kind=>kind!==value),value]},now)])) as Record<Smart,SetSummary>;},[assets,state,barKey,also.join()]);
 const loved=useMemo(()=>setSummary(assets,state,{...draft,kinds:[...kinds.filter(kind=>kind!=='favorites'),'favorites']},Date.now()),[assets,state,barKey,kindsKey]),summaries={...cards,favorites:loved};
 const now=useMemo(()=>setSummary(assets,state,settled(draft),Date.now()),[assets,state,barKey,kindsKey]);
 const {count,videos,freeable}=now;
 const oldest=useMemo(()=>{let first=Infinity;for(const a of assets)if(a.date>0&&a.date<first)first=a.date;return Number.isFinite(first)?new Date(first):undefined;},[assets]);
 const since=(oldest??new Date()).getFullYear();
 const visionPending=index.analyzing&&index.analyzed<index.photos;
 const sizePending=index.measuring&&index.sized<index.total;
 const byWeight=draft.order==='largest'||draft.order==='smallest';
 const range=draft.dateRange??'all';
 const seal=draft.seal==='all'?t('Todos'):draft.seal==='none'?t('Sin sello'):withStars(stars=>t('Sello {level}',{level:stars}),draft.seal);
 const bar:{id:Part;label:string;value:string;on:boolean}[]=[
  {id:'media',label:t('Tipo'),value:draft.media==='all'?t('Todos'):MEDIA.find(([value])=>value===draft.media)![1](),on:draft.media!=='all'},
  {id:'date',label:t('Fecha'),value:range==='custom'?rangeName(draft.from,draft.to):RANGES.find(([value])=>value===range)![2](),on:range!=='all'},
  {id:'order',label:t('Orden'),value:ORDER.find(([value])=>value===draft.order)![1](),on:draft.order!==initialFilter.order},
  {id:'seal',label:t('Sellos'),value:seal,on:draft.seal!=='all'||draft.includeWaiting},
 ];
 const panels:Record<Part,()=>ReactNode>={
  media:()=><Chips label={t('Tipo')} value={draft.media} options={media().map(([value,label])=>[value,label()] as [Filter['media'],string])} change={value=>update({media:value})}/>,
  date:()=><><Chips label={t('Fecha')} value={range} options={RANGES.map(([value,label])=>[value,label()] as [typeof value,string])} change={dateRange=>update({dateRange})}/>
   {range==='custom'&&<DateCalendar from={draft.from} to={draft.to} since={since} change={update}/>}</>,
  order:()=><><Chips label={t('Orden')} value={draft.order} options={ORDER.map(([value,label])=>[value,label()] as [Order,string])} change={order=>update({order})}/>
   {(ORDER_HINT[draft.order]||byWeight)&&<p className="setting-note" role="status">{ORDER_HINT[draft.order]?.()}{byWeight&&<small>{sizePending?t('Midiendo el peso: {done} de {total}.',{done:index.sized,total:index.total})+' ':''}{t('Se mide lo que está en tu iPhone; lo que solo está en iCloud va al final.')}</small>}</p>}</>,
  seal:()=><><Chips label={t('Mostrar')} value={String(draft.seal)} options={[['all',t('Todos los niveles')],['none',t('Sin sello')],...LEVELS.map((_,i)=>[String(i+1),withStars(stars=>t('Sello {level}',{level:stars}),i+1)] as [string,string])]} change={value=>update({seal:value==='all'||value==='none'?value:Number(value)})}/>
     <label className="switch-field"><span>{t('Incluir las que descansan')}<small>{t('Las conservadas vuelven con menor frecuencia.')}</small></span><input type="checkbox" role="switch" checked={draft.includeWaiting} onChange={e=>update({includeWaiting:e.target.checked})}/></label>
     {/* How seals work: one tap away, so the part itself stays short. */}
     <details className="seal-details"><summary>{t('Cómo funcionan los sellos')}</summary>
     <div className="seal-explainer">
      <span className="seal-sample" aria-hidden="true"><Stamp kind="keep" level={2}/></span>
      <p>{t('Cuando conservas una foto, recibe un sello y descansa: no vuelve a aparecer en un tiempo. Si la conservas otra vez, el sello sube de nivel y descansa más, hasta quedarse para siempre. Así cada ronda trae lo que aún no has decidido.')}</p>
     </div>
     <ul className="seal-levels" aria-label={t('Niveles de sello')}>{LEVELS.map((label, i) => i + 1 === LEVELS.length
       ? <li key={label} className="is-forever"><Level level={i + 1}/><span>{sealRest(i + 1)}</span><small>{withStars(stars => t('Para volver a verlas, elige «Sello {level}» arriba.',{level:stars}), i + 1)}</small></li>
       : <li key={label}><Level level={i + 1}/>{sealRest(i + 1)}</li>)}</ul></details></>,
 };
 // What is still being looked at, and how far: the cards' rings and the line above them.
 const visionDone=index.photos?index.analyzed/index.photos:undefined,sizesDone=index.total?index.sized/index.total:undefined;
 const progressOf=(value:Smart)=>value==='heavy'?sizesDone:value==='similar'?index.grouped:index.grouping?undefined:visionDone;
 const stage=index.analysis?.now,at=stage&&{done:formatNumber(Math.max(0,Math.round(stage.total-stage.left))),total:formatNumber(stage.total)};
 const doing=()=>{switch(stage?.name){
  case 'alike':return t('Buscando parecidas: {done} de {total}.',at);
  case 'weights':return t('Midiendo el peso: {done} de {total}.',at);
  case 'clean':return t('Buscando borrosas y capturas: {done} de {total}.',at);
  case 'contents':return t('Mirando qué hay en ellas: {done} de {total}.',at);
  case 'faces':return index.faces?.waiting==='heat'?t('El iPhone está caliente. Sigo en cuanto se enfríe.'):index.faces?.waiting==='power'?t('Ahorro de batería activado. Sigo cuando lo quites.'):index.faces?.waiting?t('El iPhone necesita memoria. Sigo en un momento.')
   :index.faces?.missing?index.faces.fetching===undefined?t('Falta descargar el buscador de caras. Lo intento otra vez en un rato.'):t('Descargando el buscador de caras: {n} %.',{n:Math.round(index.faces.fetching*100)}):t('Buscando caras: {done} de {total}.',at);
 }return '';};
 const pendingOf=(value:Smart)=>value==='similar'?index.grouping:value==='heavy'?sizePending:(value==='lowQuality'||value==='text')&&visionPending;
 const waits=(...values:Kind[])=>values.some(value=>kinds.includes(value)&&pendingOf(value));
 const favorites=kinds.length===1&&kinds[0]==='favorites'?favoritesTotal(assets,state,draft):0,free=only==='similar'&&count?formatBytes(freeable,locale):undefined;
 const chosenDoubts=draft.who?.length===1?people.find(one=>one.id===draft.who![0])?.questions??0:0;
 // First what is still changing, then what is worth knowing of what is chosen.
 const note=waits('similar')?t('Buscando parecidas…')
  :waits('heavy')?t('Midiendo el peso: {done} de {total}.',{done:index.sized,total:index.total})
  :waits('lowQuality','text')?t('Revisando tu fototeca en el iPhone: {done} de {total}. Irán apareciendo más.',{done:index.analyzed,total:index.photos})
  :draft.who?.length&&left>0?t('Quedan {n} por mirar: pueden salir más.',{n:formatNumber(left)})
  :!count?t('No hay ninguna así. Quita algún filtro.')
  :chosenDoubts?t('En {photos} tengo dudas. Respóndelas en Personas.',{photos:tn('photos',chosenDoubts)})
  :free?t('Libera unos {size} si te quedas una de cada grupo.',{size:free})
  :favorites>count?t('Tienes {n} favoritas; aquí salen las que faltan por revisar.',{n:favorites})
  :!filterChanged(draft)?t('Todo lo que te falta por revisar.'):undefined;
 const changed=filterChanged(settled(draft)),said=filterSaid(settled(draft),new Date(),oldest,people);
 const weight=formatBytes(now.bytes,locale)?.replace(' ','\u00a0');
 const flip=(join:'kinds'|'who')=>update(join==='kinds'?{kindsAll:draft.kindsAll?undefined:true}:{whoAny:draft.whoAny?undefined:true});
 return <div className="filters-panel">
  <AskBar key={fresh} people={people} draft={draft} change={setDraft} first={oldest} unseen={index.unseen} seeing={index.seeing}/>
  {people.length>0&&<PeopleStrip people={people} chosen={draft.who??[]} change={who=>update({who:who.length?who:undefined})}/>}
  <section className="tune-bar" aria-label={t('Afinar')}>
   <div className="tune-cells">{bar.map(({id,label,value,on})=><button key={id} type="button" className={`tune-cell${on?' is-on':''}`} aria-label={`${label}: ${value}`} aria-expanded={open===id} aria-controls="tune-panel" onClick={()=>{haptic('selection');setOpen(current=>current===id?null:id);}}>
    <span className="tune-name">{label}</span><CaretDownIcon size={11} weight="bold" className="tune-caret" aria-hidden="true"/><span className="tune-now">{value}</span>
   </button>)}<Marker index={open?PARTS.indexOf(open):null} className="tune-mark"/></div>
   <Morph id={open} order={open?PARTS.indexOf(open):0} className="tune-fold">{open&&<div className="tune-panel" id="tune-panel">{panels[open]()}</div>}</Morph>
  </section>
  {/* The first days the library is still being looked at (user, 2026-12-23: people opened this,
      saw it empty and left): how far it is, and that they can go on meanwhile. */}
  <Morph id={stage?'analysis':null} className="analysis-fold"><div className="analysis" role="status"><Ring size={26} value={index.share}/><span><strong>{t('Analizando tus fotos: {n} %',{n:Math.floor((index.share??0)*100)})}</strong><small>{doing()} {t('Puedes seguir mientras.')}</small></span></div></Morph>
  <div className="notes" role="group" aria-label={t('Filtros rápidos')}>{sets().map(set=><Note key={set.value} set={set} summary={summaries[set.value]} chosen={set.value==='all'?!kinds.length:kinds.includes(set.value)} measuring={sizePending} pending={pendingOf(set.value)} progress={progressOf(set.value)} choose={()=>choose(set.value)}/>)}</div>
  {/* Nothing to confirm: what is on, how many there are, and the way back to everything. */}
  <div className={`filter-foot${changed?' is-on':''}`} data-testid="filter-foot">
   <div className="filter-now"><span className="filter-tick" aria-hidden="true"><CheckIcon size={13} weight="bold"/></span>
    <strong role="status" data-testid="filter-count">{tn(!videos?'photos':videos===count?'videos':'files',count)}</strong>{!!count&&weight&&<span className="filter-weight">{weight}{now.unknown?'+':''}</span>}</div>
   <button type="button" className={`filter-reset${changed?' is-on':''}`} inert={!changed} onClick={()=>{haptic('selection');setDraft({...initialFilter});setOpen(null);setFresh(n=>n+1);}}><ArrowCounterClockwiseIcon size={17} weight="bold" aria-hidden="true"/><span>{t('Resetear')}</span></button>
   <Morph id={said.length?'said':null} className="filter-fold"><ul className="filter-said" aria-label={t('Filtros aplicados')}>{said.map(({id,label,join})=><li key={id}>{join
     ?<button type="button" className="filter-join" data-join={join} aria-label={join==='kinds'?`${label}. ${draft.kindsAll?t('Tienen que ser todo a la vez. Toca para que baste con una cosa.'):t('Basta con una cosa. Toca para que sean todo a la vez.')}`:`${label}. ${draft.whoAny?t('Basta con que salga una. Toca para que salgan juntas.'):t('Tienen que salir juntas. Toca para que baste con una.')}`} onClick={()=>flip(join)}>{label}<ArrowsLeftRightIcon size={13} weight="bold" aria-hidden="true"/></button>
     :<span>{label}</span>}</li>)}</ul></Morph>
   <Morph id={note??null} className="filter-fold"><p role="status">{note}</p></Morph></div>
 </div>;
}
