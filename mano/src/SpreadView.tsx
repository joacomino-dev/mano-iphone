import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { MagnifyingGlassPlusIcon, SparkleIcon, XIcon } from '@phosphor-icons/react';
import { useAndroidBack } from './androidBack';
import type { Asset } from './domain';
import { haptic } from './haptics';
import { dir, formatNumber, t, tn } from './i18n';
import { MOVE } from './Motion';
import { tilePixels } from './preview';
import { inSight, spread, verdict, type Box } from './spread';
import { SpreadLarge } from './SpreadLarge';
import { Stamp } from './Stamp';

/** «Ver juntas» (user, 2026-12-24: «una matriz cómoda, grande… esta me gusta, esto otro»): the whole
 * group on one screen, uncropped. A tap marks a photo to keep; one button says what will happen to
 * all of them and does it. Nothing is deleted here: what is not kept waits for the review.
 * The cards come out of the pile and go back to it, on the app's one movement (Motion.tsx). */
type Pose = { x: number; y: number; scale: number; rotate: number };
/** The paper around a card's photo, in the card's own pixels, so it can leave with the photo. */
type Frame = { left: number; top: number; right: number; bottom: number };
type Start = { pose: Pose; frame?: Frame; order: number };
type Phase = 'open' | 'closing' | 'decided';
const FADE = { duration: .12 } as const;
const HOLD_MS = 380, GAP = 8;

/** Where a card of the pile is, seen from the place its photo has in the matrix. */
function cardPose(id: string, place: Box, root: HTMLElement): Start | undefined {
  const card = document.querySelector<HTMLElement>(`.photo-card[data-testid="card-${CSS.escape(id)}"]`), photo = card?.querySelector<HTMLElement>('.photo-window');
  if (!card || !photo?.offsetWidth) return undefined;
  const outer = root.getBoundingClientRect(), k = outer.width / (root.offsetWidth || 1) || 1, at = photo.getBoundingClientRect();
  const m = new DOMMatrix(getComputedStyle(card).transform), scale = Math.hypot(m.a, m.b) || 1;
  const paper = card.classList.contains('is-plain') ? undefined : { left: photo.offsetLeft, top: photo.offsetTop, right: card.offsetWidth - photo.offsetLeft - photo.offsetWidth, bottom: card.offsetHeight - photo.offsetTop - photo.offsetHeight };
  return {
    pose: { x: (at.left + at.width / 2 - outer.left) / k - place.x - place.width / 2, y: (at.top + at.height / 2 - outer.top) / k - place.y - place.height / 2,
      scale: photo.offsetWidth * scale / place.width, rotate: Math.atan2(m.b, m.a) * 180 / Math.PI },
    frame: paper, order: Number(card.style.zIndex) || 0,
  };
}

export function SpreadView({ assets, best, marked: before, photo, busy, close, decide }: {
  assets: Asset[]; best?: string; marked: readonly string[];
  /** One photo, at the size asked for (ManoApp's Photo, with what the pile already prepared). */
  photo: (asset: Asset, pixels: number) => ReactNode;
  busy: boolean; close: () => void; decide: (keep: string[], discard: string[]) => Promise<boolean>;
}) {
  const reduced = !!useReducedMotion();
  const root = useRef<HTMLDivElement>(null), scroller = useRef<HTMLDivElement>(null), head = useRef<HTMLElement>(null), foot = useRef<HTMLElement>(null), title = useRef<HTMLHeadingElement>(null);
  const [room, setRoom] = useState<{ width: number; height: number; top: number; bottom: number }>();
  const [phase, setPhase] = useState<Phase>('open');
  const [marked, setMarked] = useState<ReadonlySet<string>>(() => new Set(before.filter(id => assets.some(a => a.id === id))));
  const [large, setLarge] = useState<{ id: string; from?: DOMRect } | null>(null);
  const [top, setTop] = useState(0);
  const ids = useMemo(() => assets.map(a => a.id), [assets]);
  useLayoutEffect(() => {
    const el = root.current; if (!el) return;
    const read = () => { const side = parseFloat(getComputedStyle(el).getPropertyValue('--spread-side')) || 8, top = head.current?.offsetHeight ?? 0, bottom = foot.current?.offsetHeight ?? 0;
      const next = { width: el.offsetWidth - side * 2, height: Math.max(120, el.offsetHeight - top - bottom), top, bottom };
      setRoom(old => old && old.width === next.width && old.height === next.height && old.top === top ? old : next); };
    read();
    const observer = new ResizeObserver(read); observer.observe(el); if (head.current) observer.observe(head.current); if (foot.current) observer.observe(foot.current);
    return () => observer.disconnect();
  }, []);
  const plan = useMemo(() => room && spread(assets, room, GAP), [assets, room]);
  // In Arabic the first photo is the one on the right.
  const place = useCallback((i: number): Box => { const b = plan!.boxes[i]; return { ...b, x: dir === 'rtl' ? room!.width - b.x - b.width : b.x, y: b.y + room!.top }; }, [plan, room]);

  // Out of the pile and back into it. Photos that were not on the table come from under its last card.
  const poses = useRef(new Map<string, Start>());
  const measure = useCallback(() => {
    const el = root.current; if (!el || !plan) return;
    const scrolled = scroller.current?.scrollTop ?? 0, hand = [...document.querySelectorAll<HTMLElement>('.photo-card[data-testid]')].map(c => c.dataset.testid!.slice(5));
    const lowest = hand.length ? hand.reduce((a, b) => (Number(document.querySelector<HTMLElement>(`.photo-card[data-testid="card-${CSS.escape(b)}"]`)?.style.zIndex) || 0) < (Number(document.querySelector<HTMLElement>(`.photo-card[data-testid="card-${CSS.escape(a)}"]`)?.style.zIndex) || 0) ? b : a) : undefined;
    poses.current = new Map(ids.flatMap((id, i) => {
      const at = place(i), here = { ...at, y: at.y - scrolled }, own = cardPose(id, here, el);
      if (own) return [[id, own] as const];
      const under = lowest ? cardPose(lowest, here, el) : undefined;
      // Under the pile, no wider and no taller than its last card.
      return under ? [[id, { pose: { ...under.pose, scale: Math.min(under.pose.scale, under.pose.scale * here.width / here.height) }, order: 0 }] as const] : [];
    }));
  }, [ids, plan, place]);
  const measured = useRef(false);
  if (plan && !measured.current) { measured.current = true; measure(); }

  // The people using it: focus arrives at the title and Escape leaves.
  useEffect(() => { title.current?.focus({ preventScroll: true }); }, []);
  const timer = useRef(0); useEffect(() => () => window.clearTimeout(timer.current), []);
  const leave = () => { if (phase !== 'open' || busy) return; haptic('soft'); measure(); setPhase('closing'); timer.current = window.setTimeout(close, reduced ? 130 : MOVE.duration * 1000 + 20); };
  useAndroidBack(phase === 'open', leave);
  const gone = useRef<ReadonlySet<string>>(new Set());
  const finish = async (keep: string[], discard: string[]) => {
    if (phase !== 'open' || busy || !await decide(keep, discard)) return;
    gone.current = new Set(discard); setPhase('decided'); timer.current = window.setTimeout(close, reduced ? 130 : MOVE.duration * 1000 + 20);
  };
  const toggle = (id: string) => { haptic('selection'); setMarked(old => { const next = new Set(old); if (!next.delete(id)) next.add(id); return next; }); };

  // A held photo opens large; the tap that follows it does not also mark.
  const press = useRef<{ timer: number; x: number; y: number } | null>(null), held = useRef(false);
  const letGo = () => { window.clearTimeout(press.current?.timer); press.current = null; };
  useEffect(() => letGo, []);
  const openLarge = (id: string, tile: Element | null) => { setLarge({ id, from: tile?.getBoundingClientRect() }); };
  const down = (e: PointerEvent<HTMLButtonElement>, id: string) => {
    letGo(); held.current = false; if (!e.isPrimary || e.button) return;
    const tile = e.currentTarget.closest('.spread-tile');
    press.current = { x: e.clientX, y: e.clientY, timer: window.setTimeout(() => { press.current = null; held.current = true; haptic('medium'); openLarge(id, tile); }, HOLD_MS) };
  };
  const moved = (e: PointerEvent) => { const p = press.current; if (p && Math.hypot(e.clientX - p.x, e.clientY - p.y) > 10) letGo(); };

  const frame = useRef(0); useEffect(() => () => cancelAnimationFrame(frame.current), []);
  const scrolled = () => { if (!frame.current) frame.current = requestAnimationFrame(() => { frame.current = 0; setTop(scroller.current?.scrollTop ?? 0); }); };
  const near = useMemo(() => new Set(plan && room ? plan.scrolls ? inSight(plan.boxes, top, room.height + room.bottom, room.height * .6) : plan.boxes.map((_, i) => i) : []), [plan, room, top]);

  const { keep, discard } = verdict(ids, marked), total = assets.length;
  const travel = reduced ? FADE : MOVE;
  const key = useRef<(e: KeyboardEvent) => void>(() => {}); key.current = e => { if (e.key === 'Escape' && !large) leave(); };
  useEffect(() => { const listen = (e: KeyboardEvent) => key.current(e); document.addEventListener('keydown', listen); return () => document.removeEventListener('keydown', listen); }, []);
  // Back from the large view, the matrix is where that photo is.
  const closeLarge = (id: string): DOMRect | undefined => {
    const i = ids.indexOf(id), box = scroller.current;
    if (box && plan?.scrolls && i >= 0 && room) { const b = plan.boxes[i], low = b.y + b.height - room.height; if (box.scrollTop > b.y) box.scrollTop = b.y; else if (box.scrollTop < low) box.scrollTop = low; }
    return root.current?.querySelector(`[data-spread="${CSS.escape(id)}"]`)?.getBoundingClientRect();
  };
  return <div ref={root} className={`spread is-${phase} ${plan?.scrolls ? 'is-long' : ''}`} role="dialog" aria-modal="true" aria-labelledby="spread-title" data-testid="spread">
    <motion.div className="spread-paper" initial={{ opacity: 0 }} animate={{ opacity: phase === 'open' ? 1 : 0 }} transition={travel}/>
    <div ref={scroller} className="spread-scroll" onScroll={scrolled} inert={!!large || phase !== 'open'}>
      <div className="spread-room" style={{ height: plan && room ? plan.scrolls ? plan.height + room.top + room.bottom + GAP : '100%' : undefined }}>
        {plan && assets.map((asset, i) => {
          const at = place(i), start = poses.current.get(asset.id), on = marked.has(asset.id), number = formatNumber(i + 1);
          const from = reduced || !start ? { opacity: 0 } : { ...start.pose, opacity: start.frame || start.order ? 1 : 0 };
          const there = phase === 'open' ? { x: 0, y: 0, scale: 1, rotate: 0, opacity: 1 }
            : phase === 'closing' ? from
            : reduced ? { opacity: 0 } : gone.current.has(asset.id) ? { x: -440, rotate: -8, opacity: 0 } : { x: 440, rotate: 8, opacity: 0 };
          const paper = start?.frame, k = start?.pose.scale || 1;
          return <motion.div key={asset.id} data-spread={asset.id} className={`spread-tile ${on ? 'is-kept' : ''}`} style={{ left: at.x, top: at.y, width: at.width, height: at.height, zIndex: start?.order ?? 0 }}
            initial={from} animate={there} transition={travel}>
            {paper && !reduced && <motion.span className="spread-frame paper" aria-hidden="true" style={{ inset: `${-paper.top / k}px ${-paper.right / k}px ${-paper.bottom / k}px ${-paper.left / k}px` }}
              initial={{ opacity: 1 }} animate={{ opacity: phase === 'closing' ? 1 : 0 }} transition={travel}/>}
            <div className="spread-photo">{(near.has(i) || (phase === 'closing' && start?.frame)) && photo(asset, tilePixels(Math.max(at.width, at.height)))}</div>
            <button type="button" className="spread-pick" aria-pressed={on} aria-label={`${t('Foto {n} de {total}', { n: number, total: formatNumber(total) })}${asset.id === best ? `. ${t('Mejor toma')}` : ''}. ${t('Conservar')}`}
              onPointerDown={e => down(e, asset.id)} onPointerMove={moved} onPointerUp={letGo} onPointerCancel={letGo}
              onClick={() => { if (held.current) { held.current = false; return; } toggle(asset.id); }}/>
            <motion.div className="spread-marks" initial={{ opacity: 0 }} animate={{ opacity: phase === 'open' ? 1 : 0 }} transition={reduced ? FADE : { ...MOVE, duration: phase === 'open' ? .36 : .14 }}>
              {asset.id === best && <span className="best-chip spread-best"><SparkleIcon size={13} weight="fill"/><span>{t('Mejor toma')}</span></span>}
              <button type="button" className="spread-look" aria-label={t('Ver en grande la foto {n}', { n: number })} onClick={e => { haptic('selection'); openLarge(asset.id, e.currentTarget.closest('.spread-tile')); }}><MagnifyingGlassPlusIcon size={18} weight="bold"/></button>
              <AnimatePresence>{on && <motion.span key="kept" className="spread-stamp" initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 1.28, rotate: 5 }} animate={{ opacity: 1, scale: 1, rotate: -8 }}
                exit={reduced ? { opacity: 0, transition: { duration: .1 } } : { opacity: 0, scale: 1.1, transition: { duration: .1, ease: [.2, .8, .2, 1] } }} transition={reduced ? FADE : { type: 'spring', duration: .22, bounce: .28 }}><Stamp kind="keep"/></motion.span>}</AnimatePresence>
            </motion.div>
          </motion.div>;
        })}
      </div>
    </div>
    <motion.header ref={head} className="spread-head" inert={!!large} initial={{ opacity: 0 }} animate={{ opacity: phase === 'open' ? 1 : 0 }} transition={travel}>
      <div><h2 id="spread-title" ref={title} tabIndex={-1}>{tn('similarPhotos', total)}</h2><p>{t('Toca las que te gustan')}</p></div>
      <button type="button" className="spread-close" onClick={leave} aria-label={t('Volver a las cartas')}><XIcon size={20} weight="bold"/></button>
    </motion.header>
    <motion.footer ref={foot} className="spread-foot" inert={!!large || phase !== 'open'} initial={{ opacity: 0 }} animate={{ opacity: phase === 'open' ? 1 : 0 }} transition={travel}>
      {/* The button says what it will do; with nothing marked there are two plain ways out. */}
      <div className="spread-ways"><AnimatePresence initial={false}>
        {keep.length === 0
          ? <motion.div key="all" className="spread-way" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, pointerEvents: 'none' }} transition={FADE}>
              <button type="button" className="sheet-action is-discard" disabled={busy} onClick={() => void finish([], ids)}>{t('Eliminar todas')}</button>
              <button type="button" className="sheet-action" disabled={busy} onClick={() => void finish(ids, [])}>{t('Conservar todas')}</button></motion.div>
          : <motion.div key="some" className="spread-way" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, pointerEvents: 'none' }} transition={FADE}>
              <button type="button" className="sheet-action" disabled={busy} onClick={() => void finish(keep, discard)}>{discard.length ? t('Conservar {keep} y eliminar {discard}', { keep: keep.length, discard: discard.length }) : t('Conservar todas')}</button></motion.div>}
      </AnimatePresence></div>
      <p>{t('Nada se borra hasta que lo confirmes')}</p>
    </motion.footer>
    {large && <SpreadLarge assets={assets} first={large.id} from={large.from} best={best} marked={marked} toggle={toggle} photo={(asset, i) => photo(asset, tilePixels(Math.max(plan?.boxes[i].width ?? 0, plan?.boxes[i].height ?? 0)))}
      tile={closeLarge} close={id => { setLarge(null); requestAnimationFrame(() => root.current?.querySelector<HTMLElement>(`[data-spread="${CSS.escape(id)}"] .spread-look`)?.focus({ preventScroll: true })); }}/>}
  </div>;
}
