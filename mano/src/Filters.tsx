import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ArrowCounterClockwiseIcon, CaretDownIcon, CheckIcon } from '@phosphor-icons/react';
import { favoritesTotal, filterChanged, initialFilter, setSummary, LEVELS, type Asset, type Filter, type Order, type RecordState, type SetSummary, type Smart } from './domain';
import { haptic } from './haptics';
import { LevelStar, levelStars, sealRest, Stamp, withStars } from './Stamp';
import { formatNumber, locale, t, tn } from './i18n';
import { onAndroid } from './locales/android';
import { reviewThumbnail, type Thumb } from './library';
import { formatBytes } from './meta';
import { thumbPixels } from './preview';
import { ReviewLoader } from './review';

const pad = (n: number) => String(n).padStart(2, '0');
const lastDay = (year: number, month: number) => new Date(year, month + 1, 0).getDate();
/** A whole year or month as a custom range, and its short name back from one. */
const wholeYear = (year: number) => ({ from: `${year}-01-01`, to: `${year}-12-31` });
const wholeMonth = (year: number, month: number) => ({ from: `${year}-${pad(month + 1)}-01`, to: `${year}-${pad(month + 1)}-${pad(lastDay(year, month))}` });
function rangeName(from?: string, to?: string) {
 if (!from || !to) return t('A medida');
 const [year, month] = from.split('-').map(Number);
 const same = (range: { from: string; to: string }) => range.from === from && range.to === to;
 if (same(wholeYear(year))) return String(year);
 if (same(wholeMonth(year, month - 1))) return new Date(year, month - 1, 1).toLocaleDateString(locale, { month: 'short', year: 'numeric' });
 return t('A medida');
}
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
export type IndexProgress = { sized: number; total: number; analyzed: number; photos: number; measuring: boolean; analyzing: boolean; grouping: boolean };

/** The quick filters (user, 2026-12-22): small versions of the pile's own paper cards, one
 * paper colour per kind, with one of the person's photos. The line says what goes in it; it shows for the chosen one. */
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

const covers = new ReviewLoader<Thumb>(2, 40);
/** The photo on a card. Local and small: nothing is downloaded from iCloud. Without a local
 * picture the next candidate is tried; with none, the empty space. */
function Picture({ candidates }: { candidates: Asset[] }) {
 const [at, setAt] = useState(0), [thumb, setThumb] = useState<string>();
 const asset = candidates[at], size = thumbPixels(170);
 useEffect(() => {
  setThumb(undefined); if (!asset) return;
  const controller = new AbortController();
  void covers.request(`${asset.id}:${asset.modified ?? 0}:${size}`, signal => reviewThumbnail(asset, size, signal), controller.signal)
   .then(value => { if (!controller.signal.aborted) setThumb(value.src); })
   .catch(() => { if (!controller.signal.aborted) setAt(n => n + 1); });
  return () => controller.abort();
 }, [asset?.id, asset?.modified, size]);
 // Papers and chats may be private: anyone near the screen sees a cover, so it stays blurred.
 const shy = !!asset && ((asset.text ?? 0) > 0 || !!asset.screenshot);
 return <span className={`note-photo${shy ? ' is-shy' : ''}`}>{thumb && <img src={thumb} alt="" draggable={false} decoding="async" onError={() => setAt(n => n + 1)}/>}</span>;
}
/** How many cards lie shuffled in «Un poco de todo». */
const SHUFFLED = 5;
/** Which photo goes on each card. The rarer sets choose first, so the same moment does not
 * repeat across cards while there is another one to show. */
const PICK_ORDER: Smart[] = ['similar', 'favorites', 'heavy', 'text', 'screenshots', 'later', 'lowQuality', 'all'];
function pickCovers(summaries: Partial<Record<Smart, SetSummary>>, held: Partial<Record<Smart, Asset[]>>) {
 const used = new Set<string>(), moment = (a: Asset) => a.group ?? a.id;
 for (const value of PICK_ORDER) {
  if (!held[value]?.length) { const all = summaries[value]?.covers ?? [], seen = new Set(used);
   const fresh = all.filter(a => !seen.has(moment(a)) && !!seen.add(moment(a))); held[value] = [...fresh, ...all.filter(a => !fresh.includes(a))]; }
  for (const a of held[value]!.slice(0, value === 'all' ? SHUFFLED : 1)) used.add(moment(a));
 }
 return held;
}
/** What the set weighs: exact, «al menos» when some originals are not measured, or why not yet.
 * Duplicates say what can be freed, not what they take: one of each group stays. */
function weightLabel({ count, bytes, freeable, unknown }: SetSummary, measuring: boolean, duplicates = false) {
 if (!count) return '';
 if (duplicates && !unknown) return t('hasta {size}', { size: formatBytes(freeable, locale) ?? '' });
 const size = formatBytes(bytes, locale);
 if (!size) return measuring ? t('Midiendo el peso…') : t('Peso sin medir');
 return unknown ? t('Al menos {size}', { size }) : size;
}
function Note({ set, summary, photos, chosen, pending, measuring, choose }: { set: typeof SETS[number]; summary: SetSummary; photos: Asset[]; chosen: boolean; pending: boolean; measuring: boolean; choose: () => void }) {
 const all = set.value === 'all', cards = Math.min(SHUFFLED, photos.length);
 const amount = set.value === 'similar' ? tn('groups', summary.groups) : tn(!summary.videos ? 'photos' : summary.videos === summary.count ? 'videos' : 'files', summary.count);
 return <button type="button" className={`note${summary.count || pending || all ? '' : ' is-empty'}`} data-set={set.value} aria-pressed={chosen} onClick={choose}>
  {all ? <span className="note-shuffle" aria-hidden="true">{Array.from({ length: cards }, (_, i) => <span key={photos[i].id} className="note-mini"><Picture candidates={photos.filter((_, j) => j % cards === i)}/></span>)}</span>
   : <span className="note-window" aria-hidden="true"><Picture key={photos[0]?.id ?? 'none'} candidates={photos}/></span>}
  <span className="note-label"><strong>{set.title()}</strong>
   <span className="note-facts">{summary.count ? <><span>{amount}</span><span>{weightLabel(summary, measuring, set.value === 'similar')}</span></> : <span>{pending ? t('Buscando…') : t('Vacío')}</span>}</span></span>
  {chosen && <span className="note-check" aria-hidden="true"><CheckIcon size={15} weight="bold"/></span>}
 </button>;
}
type Part = 'media' | 'date' | 'order' | 'seal';
/** What enters the pile (user, 2026-12-22). First a thin bar with type, date, order and
 * seals, each with its current value; a tap opens its choices right below. Then the
 * cards. Changes are a draft until «Aplicar filtros». */
export function Filters({filter,assets,state,apply,index,preview}: {filter:Filter;assets:Asset[];state:RecordState;apply:(f:Filter)=>void;index:IndexProgress;preview?:(draft:Filter)=>void}) {
 const [draft,setDraft]=useState<Filter>({...initialFilter,...filter});
 const [open,setOpen]=useState<Part|null>(null);
 const draftKey=JSON.stringify(draft);
 // «Un poco de todo» shows other photos each time the sheet opens.
 const [shuffle]=useState(()=>1+Math.floor(Math.random()*1e6));
 // While choosing, the first cards of the draft warm up in the background, so
 // «Aplicar» opens on ready previews.
 useEffect(()=>{if(!preview)return;const timer=setTimeout(()=>preview(draft),350);return()=>clearTimeout(timer);},[draftKey]);
 const update=(change:Partial<Filter>)=>{haptic('selection');setDraft(d=>({...d,...change}));};
 const invalid=draft.dateRange==='custom'&&(!draft.from||!draft.to||draft.from>draft.to);
 const smart=draft.smart??'all';
 // Every card answers to the bar above and counts exactly what its button opens.
 const coverKey=JSON.stringify({...draft,smart:undefined,order:undefined});
 const summaries=useMemo(()=>{const now=Date.now();return Object.fromEntries(sets().map(({value})=>[value,setSummary(assets,state,{...draft,smart:value},now,12,value==='all'?shuffle:undefined)])) as Record<Smart,SetSummary>;},[assets,state,coverKey]);
 // A cover stays while the sheet is open: results keep arriving in the background and one that
 // changes by itself is distracting. A new date or type picks again.
 const held=useRef<{key:string;covers:Partial<Record<Smart,Asset[]>>}>({key:'',covers:{}});
 if(held.current.key!==coverKey)held.current={key:coverKey,covers:{}};
 const photos=pickCovers(summaries,held.current.covers);
 const {count,videos,freeable,unknown}=summaries[smart];
 const since=useMemo(()=>{let first=Infinity;for(const a of assets)if(a.date>0&&a.date<first)first=a.date;return new Date(Number.isFinite(first)?first:Date.now()).getFullYear();},[assets]);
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
 const pick=SETS.find(s=>s.value===smart)!;
 const pendingOf=(value:Smart)=>value==='similar'?index.grouping:value==='heavy'?sizePending:(value==='lowQuality'||value==='text')&&visionPending;
 // Empty sets go last. Settled on opening and when the bar changes, so no card moves under the
 // finger while results keep arriving.
 const placed=useRef<{key:string;list:typeof SETS}>({key:'',list:[]});
 if(placed.current.key!==coverKey){const live=(value:Smart)=>value==='all'||summaries[value].count>0||pendingOf(value);
  placed.current={key:coverKey,list:[...sets().filter(set=>live(set.value)),...sets().filter(set=>!live(set.value))]};}
 const favorites=smart==='favorites'?favoritesTotal(assets,state,draft):0,free=smart==='similar'&&count&&!unknown?formatBytes(freeable,locale):undefined;
 const note=invalid?(!draft.from||!draft.to?t('Elige desde y hasta para aplicar'):t('La fecha inicial debe ir antes de la final'))
  :smart==='similar'&&index.grouping?t('Buscando parecidas…')
  :smart==='heavy'&&sizePending?t('Midiendo el peso: {done} de {total}.',{done:index.sized,total:index.total})
  :pendingOf(smart)?t('Revisando tu fototeca en el iPhone: {done} de {total}. Irán apareciendo más.',{done:index.analyzed,total:index.photos})
  :free?t('Libera hasta {size} si te quedas una de cada grupo.',{size:free})
  :favorites>count?t('Tienes {n} favoritas; aquí salen las que faltan por revisar.',{n:favorites}):pick.line();
 // Says what happens next; with nothing left to review (the grid may still show some) it only applies.
 const go=invalid||!count?t('Aplicar filtros'):tn(videos===count?'seeVideos':videos?'seeFiles':'seePhotos',count);
 return <div className="filters-panel">
  <section className="tune-bar" aria-label={t('Afinar')}>
   <div className="tune-cells">{bar.map(({id,label,value,on})=><button key={id} type="button" className={`tune-cell${on?' is-on':''}`} aria-label={`${label}: ${value}`} aria-expanded={open===id} aria-controls="tune-panel" onClick={()=>{haptic('selection');setOpen(current=>current===id?null:id);}}>
    <span className="tune-name">{label}</span><CaretDownIcon size={11} weight="bold" className="tune-caret" aria-hidden="true"/><span className="tune-now">{value}</span>
   </button>)}</div>
   {open&&<div className="tune-panel" id="tune-panel">{panels[open]()}</div>}
  </section>
  <div className="notes" role="group" aria-label={t('Filtros rápidos')}>{placed.current.list.map(set=><Note key={set.value} set={set} summary={summaries[set.value]} photos={photos[set.value]??[]} chosen={smart===set.value} measuring={sizePending} pending={pendingOf(set.value)} choose={()=>update({smart:set.value})}/>)}</div>
  {/* The reset sits next to «Aplicar» (1.2, user 2026-11-25: it has to be obvious) and only
      when there is something to reset. */}
  <div className="filter-apply"><p role="status">{note}</p>
   <div className="filter-actions">{filterChanged(draft)&&<button type="button" className="filter-reset" onClick={()=>{haptic('selection');setDraft({...initialFilter});setOpen(null);}}><ArrowCounterClockwiseIcon size={17} weight="bold" aria-hidden="true"/>{t('Resetear filtros')}</button>}
   <button className="sheet-action" data-testid="apply-filters" aria-label={go===t('Aplicar filtros')?go:`${go}. ${t('Aplicar filtros')}`} disabled={invalid} onClick={()=>apply({...draft,v:2})}>{go}</button></div></div>
 </div>;
}
