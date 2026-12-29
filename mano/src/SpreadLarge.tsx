import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { animate, motion, useReducedMotion } from 'motion/react';
import { BookmarkSimpleIcon, CaretLeftIcon, CaretRightIcon, CheckIcon, SparkleIcon, XIcon } from '@phosphor-icons/react';
import { useAndroidBack } from './androidBack';
import type { Asset } from './domain';
import { haptic } from './haptics';
import { dir, formatNumber, t } from './i18n';
import { loadZoomPreview, localZoomPreview } from './media';
import { MOVE } from './Motion';
import { WHOLE, fitted, lookAt, panOf, zoomAt, type Look } from './spread';
import { guardPhotoTextInteraction } from './textInteraction';
import { useVeilVersion } from './veil';

/** One photo of «Ver juntas», large. Going to another keeps the zoom and the point looked at, so
 * the same face or the same detail is compared shot by shot: zoomed in, the next photo takes the
 * place of this one without moving anything; whole, it slides in. The ones beside it are already
 * there (three photos at most are held). */
const BESIDE = 24, CLOSE = .82;
/** The larger preview of a photo: the one looked at may come from iCloud, the ones beside it not. */
function useSharp(asset: Asset, looked: boolean) {
  const [sharp, setSharp] = useState<{ src: string; veil: number }>(), veil = useVeilVersion(asset.id);
  useEffect(() => {
    const controller = new AbortController();
    // First the photo in front, then its neighbours.
    const timer = window.setTimeout(() => { (looked ? loadZoomPreview(asset, controller.signal) : localZoomPreview(asset, controller.signal)).then(value => { if (value && !controller.signal.aborted) setSharp({ src: value, veil }); }).catch(() => { /* the matrix's own size stays */ }); }, looked ? 0 : 260);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [asset.id, asset.modified, looked, veil]);
  return sharp?.veil === veil ? sharp.src : undefined;
}
function Plate({ asset, looked, register, children }: { asset: Asset; looked: boolean; register: (el: HTMLDivElement | null) => void; children: ReactNode }) {
  const sharp = useSharp(asset, looked);
  return <div ref={register} className="spread-plate" data-plate={asset.id} aria-hidden={!looked}>{children}{sharp && <img className="spread-sharp" src={sharp} alt="" draggable={false}/>}</div>;
}

type Point = { x: number; y: number };
type Hold = { mode: 'wait' | 'slide' | 'drop' | 'pan' | 'pinch'; at: Point; look: Look; distance: number; t: number; pan: Point; moved: boolean };
export function SpreadLarge({ assets, first, from, best, marked, toggle, photo, tile, close }: {
  assets: Asset[]; first: string; from?: DOMRect; best?: string; marked: ReadonlySet<string>; toggle: (id: string) => void;
  photo: (asset: Asset, index: number) => ReactNode;
  /** Where that photo is in the matrix, to go back into it. */
  tile: (id: string) => DOMRect | undefined; close: (id: string) => void;
}) {
  const reduced = !!useReducedMotion(), rtl = dir === 'rtl' ? -1 : 1;
  const [index, setIndex] = useState(() => Math.max(0, assets.findIndex(a => a.id === first)));
  const [leaving, setLeaving] = useState(false);
  const stage = useRef<HTMLDivElement>(null), title = useRef<HTMLParagraphElement>(null), plates = useRef(new Map<number, HTMLDivElement>());
  // Everything that follows the fingers is written straight to the plates; React only hears which photo it is.
  const now = useRef(index), look = useRef<Look>(WHOLE), slide = useRef(0), drop = useRef({ x: 0, y: 0, scale: 1 }), size = useRef({ width: 1, height: 1 }), run = useRef<{ stop: () => void } | null>(null);
  const [zoomed, setZoomed] = useState(false);
  const paint = () => {
    const screen = size.current;
    for (const [i, el] of plates.current) {
      const asset = assets[i]; if (!asset) continue;
      const fit = fitted(asset, screen), pan = panOf(look.current, fit, screen), here = i === now.current, zoom = look.current.zoom;
      el.style.width = `${fit.width}px`; el.style.height = `${fit.height}px`;
      el.style.left = `${(screen.width - fit.width) / 2}px`; el.style.top = `${(screen.height - fit.height) / 2}px`;
      const beside = zoom > 1 ? 0 : (i - now.current) * rtl * (screen.width + BESIDE) + slide.current, d = here ? drop.current : { x: 0, y: 0, scale: 1 };
      el.style.transform = `translate(${pan.x + beside + d.x}px,${pan.y + d.y}px) scale(${zoom * d.scale})`;
      // Zoomed in, the others wait in the same place, unseen: changing is a change of picture.
      el.style.visibility = here || zoom === 1 ? 'visible' : 'hidden';
      el.style.zIndex = here ? '1' : '0';
    }
    setZoomed(look.current.zoom > 1);
  };
  useLayoutEffect(() => {
    const el = stage.current; if (!el) return;
    const read = () => { size.current = { width: el.offsetWidth || 1, height: el.offsetHeight || 1 }; paint(); };
    read(); const observer = new ResizeObserver(read); observer.observe(el);
    const unguard = guardPhotoTextInteraction(el);
    return () => { observer.disconnect(); unguard(); run.current?.stop(); };
  }, []);
  useLayoutEffect(paint, [index]);

  /** One movement for everything that settles; a finger or another tap takes over at once. */
  const glide = (step: (p: number) => void, done?: () => void) => {
    run.current?.stop();
    if (reduced) { step(1); paint(); done?.(); return; }
    run.current = animate(0, 1, { ...MOVE, onUpdate: p => { step(p); paint(); }, onComplete: () => { run.current = null; done?.(); } });
  };
  const settle = () => { const s = slide.current, d = drop.current; glide(p => { slide.current = s * (1 - p); drop.current = { x: d.x * (1 - p), y: d.y * (1 - p), scale: d.scale + (1 - d.scale) * p }; }); };
  const show = (to: number) => { now.current = to; slide.current = 0; paint(); setIndex(to); };
  const go = (step: 1 | -1) => {
    // Half way to a photo is already that photo: a second tap goes on from it.
    if (arriving.current !== null) { run.current?.stop(); show(arriving.current); arriving.current = null; }
    const to = now.current + step; if (to < 0 || to >= assets.length) { settle(); return; }
    haptic('selection');
    if (look.current.zoom > 1 || reduced) { show(to); return; }
    const start = slide.current, end = -step * rtl * (size.current.width + BESIDE); arriving.current = to;
    glide(p => { slide.current = start + (end - start) * p; }, () => { arriving.current = null; show(to); });
  };
  const arriving = useRef<number | null>(null);
  const zoomTo = (next: Look) => { const a = look.current, screen = size.current, fit = fitted(assets[now.current], screen), p0 = panOf(a, fit, screen), p1 = panOf(next, fit, screen);
    glide(p => { const zoom = a.zoom + (next.zoom - a.zoom) * p; look.current = p === 1 ? next : lookAt({ x: p0.x + (p1.x - p0.x) * p, y: p0.y + (p1.y - p0.y) * p }, zoom, fit); }); };

  const leave = () => { if (leaving) return; run.current?.stop(); if (arriving.current !== null) { show(arriving.current); arriving.current = null; } haptic('soft'); setLeaving(true); };
  useAndroidBack(!leaving, leave);
  useEffect(() => { title.current?.focus({ preventScroll: true }); }, []);
  // The photo goes back to its place in the matrix; the paper of this view fades meanwhile.
  useLayoutEffect(() => {
    if (!leaving) return; const id = assets[now.current].id, to = reduced ? undefined : tile(id), box = stage.current?.getBoundingClientRect();
    const done = () => close(id);
    if (!to || !box) { const timer = window.setTimeout(done, reduced ? 130 : MOVE.duration * 1000); return () => window.clearTimeout(timer); }
    const k = box.width / (stage.current!.offsetWidth || 1) || 1, screen = size.current, fit = fitted(assets[now.current], screen), pan = panOf(look.current, fit, screen), a = { ...drop.current, x: drop.current.x + pan.x, y: drop.current.y + pan.y, scale: drop.current.scale * look.current.zoom };
    look.current = WHOLE; slide.current = 0;
    const b = { x: (to.left + to.width / 2 - box.left - box.width / 2) / k, y: (to.top + to.height / 2 - box.top - box.height / 2) / k, scale: to.width / k / fit.width };
    glide(p => { drop.current = { x: a.x + (b.x - a.x) * p, y: a.y + (b.y - a.y) * p, scale: a.scale + (b.scale - a.scale) * p }; }, done);
  }, [leaving]);
  // And it came from there.
  useLayoutEffect(() => {
    const box = stage.current?.getBoundingClientRect(); if (reduced || !from || !box) return;
    const k = box.width / (stage.current!.offsetWidth || 1) || 1, fit = fitted(assets[now.current], size.current), a = { x: (from.left + from.width / 2 - box.left - box.width / 2) / k, y: (from.top + from.height / 2 - box.top - box.height / 2) / k, scale: from.width / k / fit.width };
    drop.current = a; paint(); glide(p => { drop.current = { x: a.x * (1 - p), y: a.y * (1 - p), scale: a.scale + (1 - a.scale) * p }; });
  }, []);

  /* Fingers: whole, sideways goes to the next photo and up or down closes; zoomed in, they move
     the photo; two of them zoom around the point between them. A double tap zooms there. */
  const points = useRef(new Map<number, Point>()), hold = useRef<Hold | null>(null), tap = useRef<(Point & { t: number }) | null>(null);
  const local = (e: PointerEvent): Point => { const b = stage.current!.getBoundingClientRect(), k = b.width / (stage.current!.offsetWidth || 1) || 1; return { x: (e.clientX - b.left - b.width / 2) / k, y: (e.clientY - b.top - b.height / 2) / k }; };
  const grip = (t: number) => {
    const p = [...points.current.values()], two = p.length > 1, at = two ? { x: (p[0].x + p[1].x) / 2, y: (p[0].y + p[1].y) / 2 } : p[0], screen = size.current;
    hold.current = at ? { mode: two ? 'pinch' : look.current.zoom > 1 ? 'pan' : 'wait', at, look: look.current, distance: two ? Math.hypot(p[1].x - p[0].x, p[1].y - p[0].y) : 0, t, pan: panOf(look.current, fitted(assets[now.current], screen), screen), moved: hold.current?.moved ?? false } : null;
  };
  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (leaving) return;
    if (e.isPrimary) { points.current.clear(); hold.current = null; }
    if (points.current.size > 1) return;
    if (arriving.current !== null) { run.current?.stop(); show(arriving.current); arriving.current = null; } else run.current?.stop();
    points.current.set(e.pointerId, local(e)); try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* already lifted */ }
    if (points.current.size > 1) { slide.current = 0; drop.current = { x: 0, y: 0, scale: 1 }; }
    grip(e.timeStamp); if (points.current.size > 1 && hold.current) hold.current.moved = true;
  };
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const h = hold.current; if (!h || !points.current.has(e.pointerId)) return;
    points.current.set(e.pointerId, local(e)); const p = [...points.current.values()], screen = size.current, fit = fitted(assets[now.current], screen);
    if (h.mode === 'pinch' && p.length > 1) {
      const mid = { x: (p[0].x + p[1].x) / 2, y: (p[0].y + p[1].y) / 2 }, zoom = h.look.zoom * Math.hypot(p[1].x - p[0].x, p[1].y - p[0].y) / Math.max(1, h.distance);
      if (zoom < 1) { look.current = WHOLE; drop.current = { x: 0, y: 0, scale: Math.max(.45, zoom) }; paint(); return; }
      drop.current = { x: 0, y: 0, scale: 1 };
      const next = zoomAt(h.look, zoom, h.at, fit, screen), pan = panOf(next, fit, screen);
      look.current = lookAt({ x: pan.x + mid.x - h.at.x, y: pan.y + mid.y - h.at.y }, next.zoom, fit); look.current = lookAt(panOf(look.current, fit, screen), next.zoom, fit); paint(); return;
    }
    const dx = p[0].x - h.at.x, dy = p[0].y - h.at.y;
    if (Math.hypot(dx, dy) > 9) h.moved = true;
    if (h.mode === 'pan') { look.current = lookAt(panOf(lookAt({ x: h.pan.x + dx, y: h.pan.y + dy }, h.look.zoom, fit), fit, screen), h.look.zoom, fit); paint(); return; }
    if (h.mode === 'wait' && h.moved) h.mode = Math.abs(dx) > Math.abs(dy) ? 'slide' : 'drop';
    if (h.mode === 'slide') { const end = dx * rtl > 0 ? now.current === 0 : now.current === assets.length - 1; slide.current = end ? dx * .3 : dx; paint(); }
    if (h.mode === 'drop') { drop.current = { x: dx * .4, y: dy, scale: 1 - Math.min(.3, Math.abs(dy) / 900) }; paint(); }
  };
  const up = (e: PointerEvent<HTMLDivElement>) => {
    const h = hold.current; if (!points.current.delete(e.pointerId) || !h) return;
    if (points.current.size) { if (drop.current.scale < 1) { points.current.clear(); hold.current = null; if (drop.current.scale < CLOSE) leave(); else settle(); return; } grip(e.timeStamp); return; }
    hold.current = null; const at = local(e), dx = at.x - h.at.x, dy = at.y - h.at.y, quick = Math.max(1, e.timeStamp - h.t);
    if (e.type === 'pointercancel') { settle(); return; }
    if (h.mode === 'slide') { if (Math.abs(dx) > size.current.width * .3 || (Math.abs(dx) > 30 && Math.abs(dx) / quick > .45)) go(dx * rtl < 0 ? 1 : -1); else settle(); return; }
    if (h.mode === 'drop') { if (Math.abs(dy) > 110 || (Math.abs(dy) > 40 && Math.abs(dy) / quick > .6)) leave(); else settle(); return; }
    if (h.moved) return;
    const before = tap.current; tap.current = { ...at, t: e.timeStamp };
    if (before && e.timeStamp - before.t < 320 && Math.hypot(at.x - before.x, at.y - before.y) < 30) {
      tap.current = null; const screen = size.current, fit = fitted(assets[now.current], screen);
      zoomTo(look.current.zoom > 1 ? WHOLE : zoomAt(WHOLE, 2.5, at, fit, screen));
    }
  };
  // On the document: a photo tapped or a button gone leaves the focus nowhere.
  const key = (e: KeyboardEvent) => {
    const step = e.key === 'ArrowRight' ? rtl : e.key === 'ArrowLeft' ? -rtl : 0;
    if (e.key === 'Escape') leave();
    else if (step) { e.preventDefault(); go(step as 1 | -1); }
    else if (e.key === '+' || e.key === '-') { const screen = size.current; zoomTo(zoomAt(look.current, look.current.zoom * (e.key === '+' ? 1.5 : 1 / 1.5), { x: 0, y: 0 }, fitted(assets[now.current], screen), screen)); }
  };
  const keys = useRef(key); keys.current = key;
  useEffect(() => { const listen = (e: KeyboardEvent) => keys.current(e); document.addEventListener('keydown', listen); return () => document.removeEventListener('keydown', listen); }, []);
  const asset = assets[index], on = marked.has(asset.id), place = t('{n} de {total}', { n: formatNumber(index + 1), total: formatNumber(assets.length) });
  const chrome = { initial: { opacity: 0 }, animate: { opacity: leaving ? 0 : 1 }, transition: reduced ? { duration: .12 } : MOVE };
  return <div className={`spread-large ${zoomed ? 'is-zoomed' : ''}`} data-testid="spread-large" role="dialog" aria-modal="true" aria-label={t('Foto en grande')}>
    <motion.div className="spread-shade" {...chrome}/>
    <motion.div className="spread-large-head" {...chrome}><p ref={title} tabIndex={-1} aria-live="polite">{place}{asset.id === best && <span className="sr-only">. {t('Mejor toma')}</span>}</p>{asset.id === best && <span className="best-chip spread-best is-inline"><SparkleIcon size={13} weight="fill"/><span>{t('Mejor toma')}</span></span>}
      <button type="button" className="spread-close" onClick={leave} aria-label={t('Cerrar')}><XIcon size={20} weight="bold"/></button></motion.div>
    <div ref={stage} className="spread-stage" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
      {assets.map((a, i) => Math.abs(i - index) <= 1 && <Plate key={a.id} asset={a} looked={i === index} register={el => { if (el) { plates.current.set(i, el); } else plates.current.delete(i); }}>{photo(a, i)}</Plate>)}
    </div>
    <motion.div className="spread-large-foot" {...chrome}>
      <button type="button" className="spread-step" aria-disabled={index === 0} onClick={() => go(-1)} aria-label={t('Foto anterior')}><CaretLeftIcon size={22} weight="bold" className="flip-rtl"/></button>
      <button type="button" className={`spread-keep ${on ? 'is-on' : ''}`} aria-pressed={on} onClick={() => toggle(asset.id)}>{on ? <CheckIcon size={20} weight="bold"/> : <BookmarkSimpleIcon size={20} weight="bold"/>}{t('Conservar')}</button>
      <button type="button" className="spread-step" aria-disabled={index === assets.length - 1} onClick={() => go(1)} aria-label={t('Foto siguiente')}><CaretRightIcon size={22} weight="bold" className="flip-rtl"/></button>
    </motion.div>
  </div>;
}
