import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { CaretLeftIcon, CheckIcon, EyeIcon, EyeSlashIcon, PlusCircleIcon, UserFocusIcon, XIcon } from '@phosphor-icons/react';
import { CardNote } from './CardNote';
import type { Asset } from './domain';
import { Faces, type FaceHere, type Spot } from './faces';
import { haptic } from './haptics';
import { t } from './i18n';
import { zoomPixels } from './preview';
import { useVeilVersion } from './veil';

/** «¿Quién sale?» on the photo held large. `name` of somebody known; `open` their page, or the one to say
 * who it is; `covered`: those whose face is covered in the app; `say` whether a face is theirs; `point`: at
 * one of theirs that nobody saw. */
export type WhoIsHere = { name: (id: string) => string; open: (face: FaceHere) => void; covered: { id: string; name: string }[];
  say: (face: FaceHere, yes: boolean) => Promise<void>; point: (person: string, asset: string, box: Spot) => Promise<void> };
/** Its middle and its width, in fractions of the photo. */
type Oval = { x: number; y: number; w: number };
/** How much taller than wide a face is (FaceVeil.swift). */
const TALL = 1.3, LEAST = .03, MOST = .9, LONGEST_MS = 6000, HINT_MS = 2600;
const START: Oval = { x: .5, y: .4, w: .24 };
type Mode = 'plain' | 'face' | 'place' | 'whose';

/** Everything the faces of one photo need, for Inspector.tsx to put in its places. */
export function usePhotoFaces(asset: Asset, who: WhoIsHere | undefined, active: boolean, wholeView: () => void) {
  const veil = useVeilVersion(asset.id), able = !!who && active && asset.kind !== 'video', veils = able && who.covered.length > 0;
  const [here, setHere] = useState<FaceHere[] | null>(null), [seeking, setSeeking] = useState(false), [chosen, setChosen] = useState<number>();
  const [mode, setMode] = useState<Mode>('plain'), [oval, setOval] = useState(START), [busy, setBusy] = useState(false);
  const [covered, setCovered] = useState(false), [bare, setBare] = useState(''), [hint, setHint] = useState<'hold' | 'failed'>();
  const face = here?.find(one => one.face === chosen);

  // Whether there is something under a cover here.
  useEffect(() => { if (!veils) { setCovered(false); return; } let on = true; Faces.hidden({ ids: [asset.id] }).then(({ photos }) => { if (on) setCovered(photos.length > 0); }).catch(() => {}); return () => { on = false; }; }, [veils, asset.id, veil]);
  const look = async () => { try { setHere((await Faces.here({ id: asset.id })).faces); } catch { setHere([]); } };
  useEffect(() => { if (here) void look(); }, [veil]);
  useEffect(() => { if (!hint) return; const timer = window.setTimeout(() => setHint(undefined), HINT_MS); return () => window.clearTimeout(timer); }, [hint]);
  const seek = () => { haptic('selection'); if (here) { setHere(null); setChosen(undefined); return; } if (seeking) return; setSeeking(true); wholeView(); void look().finally(() => setSeeking(false)); };

  // The photo as it is, while a finger is down and never for long.
  const held = useRef({ since: 0, timer: 0 });
  const cover = () => { const h = held.current; if (!h.since) return; window.clearTimeout(h.timer); h.since = 0; setBare(''); void Faces.glimpse({}).catch(() => {}); };
  const uncover = () => { const since = performance.now(), h = held.current; if (h.since) return; h.since = since; haptic('soft'); setHint(undefined); h.timer = window.setTimeout(cover, LONGEST_MS);
    Faces.glimpse({ id: asset.id, size: zoomPixels(asset) }).then(({ src }) => { if (src && held.current.since === since) setBare(src); }).catch(() => cover()); };
  const letGo = () => { const h = held.current; if (h.since && performance.now() - h.since < 320) setHint('hold'); cover(); };
  useEffect(() => {
    if (!covered) return; const away = () => { if (document.hidden) cover(); }, over = Faces.addListener('glimpseOver', cover); over.catch(() => {});
    document.addEventListener('visibilitychange', away);
    return () => { cover(); document.removeEventListener('visibilitychange', away); void over.then(one => one.remove()).catch(() => {}); };
  }, [covered, asset.id]);

  const press = (one: FaceHere) => { haptic('selection'); if (one.person) { const next = chosen === one.face && mode === 'face' ? undefined : one.face; setChosen(next); setMode(next === undefined ? 'plain' : 'face'); } else who?.open(one); };
  const attempt = async (work: () => Promise<void>) => { if (busy) return; setBusy(true); try { await work(); haptic('success'); setMode('plain'); setChosen(undefined); } catch { haptic('error'); setHint('failed'); } finally { setBusy(false); } };
  const say = (yes: boolean) => void attempt(async () => { if (face) { await who!.say(face, yes); await look(); } });
  const theirs = (person: string) => void attempt(async () => { const h = oval.w * TALL * asset.width / Math.max(1, asset.height); await who!.point(person, asset.id, [oval.x - oval.w / 2, oval.y - h / 2, oval.w, h]); setHere(null); });
  const back = () => { haptic('selection'); setChosen(undefined); setMode('plain'); };

  const reduced = useReducedMotion();
  /** Over the photo, inside what zooms with it. */
  const over = <>
    {bare && <img className="inspection-bare" src={bare} alt="" draggable={false}/>}
    {mode === 'place' || mode === 'whose' ? <PointAt asset={asset} oval={oval} change={setOval}/>
      : here && here.length > 0 && !bare && <motion.div className="inspection-faces" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: reduced ? 0 : .2 }}>{here.map(f => { const [x, y, w, h] = f.box, r = Math.max(w * asset.width, h * asset.height) * 1.25, name = f.person && who ? who.name(f.person) : '';
        return <button key={f.face} type="button" className={`face-spot${name ? ' is-known' : ''}${f.face === chosen ? ' is-chosen' : ''}`} aria-pressed={name ? f.face === chosen : undefined} style={{ left: `${(x + w / 2) * 100}%`, top: `${(y + h / 2) * 100}%`, width: `${100 * r / asset.width}%` }} aria-label={name ? f.sure ? name : t('¿Es {name}?', { name }) : t('¿Quién es?')} onClick={e => { e.stopPropagation(); press(f); }}><span>{name ? f.sure ? name : `${name}?` : '?'}</span></button>; })}</motion.div>}
  </>;
  /** Outside it, above the photo. */
  const note = (at: HTMLElement | null) => mode === 'place' ? <CardNote at={at}><span role="status">{t('Pon el óvalo sobre la cara')}</span></CardNote>
    : mode === 'whose' ? <CardNote at={at}><span role="status">{t('¿Quién es?')}</span></CardNote>
    : here && !here.length && veils ? <CardNote at={at}><span role="status">{t('No veo caras aquí')}</span></CardNote>
    : hint ? <CardNote at={at}><span role={hint === 'failed' ? 'alert' : 'status'}>{hint === 'failed' ? t('No se pudo guardar. Prueba otra vez.') : t('Mantén pulsado para ver la cara')}</span></CardNote> : null;
  /** The buttons of the dock. */
  const dock = (close: () => void): ReactNode => {
    const shut = (small: boolean) => <button className="inspection-close" onClick={close} aria-label={small ? t('Cerrar') : undefined}><XIcon size={18} weight="bold"/>{!small && t('Cerrar')}</button>;
    if (!able) return shut(false);
    const name = face?.person ? who.name(face.person) : '';
    return <motion.div key={mode} className="dock-set" initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: .16 }}>
      {mode === 'face' && face ? <>
        {!face.sure && <button className="inspection-close dock-name" disabled={busy} onClick={() => say(true)}><CheckIcon size={17} weight="bold"/><span>{t('Es {name}', { name })}</span></button>}
        <button className="inspection-close dock-name" disabled={busy} onClick={() => say(false)}><XIcon size={17} weight="bold"/><span>{t('No es {name}', { name })}</span></button>
        {face.sure && <button className="inspection-close" onClick={() => { haptic('selection'); who.open(face); }}>{t('Su perfil')}</button>}
        <button className="inspection-close" onClick={back} aria-label={t('Volver')}><CaretLeftIcon size={18} weight="bold" className="flip-rtl"/></button></>
      : mode === 'place' ? <>
        <button className="inspection-close" onClick={back}>{t('Cancelar')}</button>
        <button className="inspection-close is-go" disabled={busy} onClick={() => { if (who.covered.length === 1) theirs(who.covered[0].id); else { haptic('selection'); setMode('whose'); } }}><EyeSlashIcon size={18} weight="bold"/>{t('Tapar')}</button></>
      : mode === 'whose' ? <>
        <button className="inspection-close" onClick={() => setMode('place')} aria-label={t('Volver')}><CaretLeftIcon size={18} weight="bold" className="flip-rtl"/></button>
        <div className="dock-names">{who.covered.map(one => <button key={one.id} className="inspection-close dock-name" disabled={busy} onClick={() => theirs(one.id)}><span>{one.name}</span></button>)}</div></>
      : <>
        {covered && !here && <button className="inspection-close dock-eye" aria-label={t('Mantén pulsado para ver la cara')} aria-pressed={!!bare} onPointerDown={e => { if (!e.isPrimary) return; e.currentTarget.setPointerCapture(e.pointerId); uncover(); }} onPointerUp={letGo} onPointerCancel={cover} onContextMenu={e => e.preventDefault()}
          onKeyDown={e => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); uncover(); } }} onKeyUp={e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); cover(); } }} onBlur={cover}><EyeIcon size={20} weight="bold"/></button>}
        <button className="inspection-close inspection-who" aria-pressed={!!here?.length} aria-busy={seeking} aria-label={here && veils ? t('¿Quién sale?') : undefined} onClick={seek}><UserFocusIcon size={19} weight="bold"/>{!(here && veils) && <span aria-live="polite">{here && !here.length ? t('No veo caras aquí') : t('¿Quién sale?')}</span>}</button>
        {here && veils && <button className="inspection-close" onClick={() => { haptic('selection'); setOval(START); setMode('place'); }}><PlusCircleIcon size={18} weight="bold"/>{t('Falta una cara')}</button>}
        {shut(covered || (!!here && veils))}</>}
    </motion.div>;
  };
  return { over, note, dock, veil };
}

/** An oval to put on a face the app did not see: one finger carries it, two or its handle change its size. */
function PointAt({ asset, oval, change }: { asset: Asset; oval: Oval; change: (next: Oval) => void }) {
  const layer = useRef<HTMLDivElement>(null), fingers = useRef(new Map<number, { x: number; y: number }>()), from = useRef<{ oval: Oval; x: number; y: number; reach: number; size: boolean } | null>(null);
  const shape = asset.width / Math.max(1, asset.height), high = oval.w * TALL * shape;
  const put = (next: Oval) => change({ x: Math.min(1, Math.max(0, next.x)), y: Math.min(1, Math.max(0, next.y)), w: Math.min(MOST, Math.max(LEAST, next.w)) });
  const at = (e: PointerEvent) => { const r = layer.current!.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height }; };
  const middle = () => { const all = [...fingers.current.values()], x = all.reduce((n, p) => n + p.x, 0) / all.length, y = all.reduce((n, p) => n + p.y, 0) / all.length; return { x, y, reach: all.length > 1 ? Math.hypot(all[0].x - all[1].x, (all[0].y - all[1].y) / shape) : 0 }; };
  const begin = (size: boolean, start = oval) => { from.current = { oval: start, ...middle(), size }; };
  const down = (e: PointerEvent, size = false) => { e.stopPropagation(); const p = at(e); layer.current!.setPointerCapture(e.pointerId); fingers.current.set(e.pointerId, p);
    // Away from it, it comes to the finger.
    const near = Math.hypot((p.x - oval.x) / oval.w, (p.y - oval.y) / high) < .75;
    if (size || near || fingers.current.size > 1) begin(size); else { const next = { ...oval, x: p.x, y: p.y }; put(next); begin(false, next); } };
  const move = (e: PointerEvent) => { if (!fingers.current.has(e.pointerId) || !from.current) return; e.stopPropagation(); fingers.current.set(e.pointerId, at(e)); const now = middle(), f = from.current;
    if (f.size) { put({ ...f.oval, w: f.oval.w * Math.max(.1, Math.hypot(now.x - f.oval.x, (now.y - f.oval.y) / shape) / Math.max(.01, Math.hypot(f.x - f.oval.x, (f.y - f.oval.y) / shape))) }); return; }
    put({ x: f.oval.x + now.x - f.x, y: f.oval.y + now.y - f.y, w: f.reach && now.reach ? f.oval.w * now.reach / f.reach : f.oval.w }); };
  const up = (e: PointerEvent) => { e.stopPropagation(); fingers.current.delete(e.pointerId); if (fingers.current.size) begin(false); else from.current = null; };
  const key = (e: KeyboardEvent) => { const step = .02, by = { ArrowLeft: { x: -step }, ArrowRight: { x: step }, ArrowUp: { y: -step }, ArrowDown: { y: step } }[e.key] as { x?: number; y?: number } | undefined;
    if (by) { e.preventDefault(); put({ ...oval, x: oval.x + (by.x ?? 0), y: oval.y + (by.y ?? 0) }); } else if (e.key === '+' || e.key === '-') { e.preventDefault(); put({ ...oval, w: oval.w * (e.key === '+' ? 1.12 : 1 / 1.12) }); } };
  return <div ref={layer} className="point-layer" tabIndex={0} role="group" aria-label={t('Pon el óvalo sobre la cara')} onKeyDown={key} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onClick={e => e.stopPropagation()}>
    <span className="point-oval" style={{ left: `${oval.x * 100}%`, top: `${oval.y * 100}%`, width: `${oval.w * 100}%`, height: `${high * 100}%` }}/>
    <span className="point-size" style={{ left: `${(oval.x + oval.w * .354) * 100}%`, top: `${(oval.y + high * .354) * 100}%` }} aria-hidden="true" onPointerDown={e => down(e, true)}/>
  </div>;
}
