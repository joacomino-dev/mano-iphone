import { useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';

/** One movement for the whole app (user, 2026-12-23: «todo brinca»). Rules:
 * - whatever travels or changes size uses MOVE, so a menu reads as one object;
 * - new content comes from the side the person is going to, the old one leaves by the other;
 * - what pushes other things (a panel opening) changes height smoothly and carries them;
 * - everything can be interrupted: a second tap retargets, nothing waits or queues;
 * - Reduce Motion: only a short fade. */
export const EASE_MOVE = [.32, .72, 0, 1] as const;
export const MOVE = { duration: .36, ease: EASE_MOVE } as const;
const CURVE = 'cubic-bezier(.32,.72,0,1)', FADE = { duration: .12 } as const;

/** A box as tall as what it holds, always: when its content is replaced (`id`) or grows, the
 * height follows and the rest of the page is carried along instead of jumping. The content
 * crosses over a short way in the direction of `order`. Empty (`id` null) it closes. */
export function Morph({ id, order = 0, className, children }: { id: string | null; order?: number; className?: string; children: ReactNode }) {
  const reduced = !!useReducedMotion();
  const inner = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState<number | 'auto'>(id === null ? 0 : 'auto');
  useLayoutEffect(() => {
    const el = inner.current; if (!el) return;
    const read = () => setHeight(el.offsetHeight);
    read();
    const observer = new ResizeObserver(read); observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const last = useRef({ id, order, side: 0 });
  // Opening or closing has no side: only going from one part to another does.
  if (last.current.id !== id) last.current = { id, order, side: last.current.id === null || id === null ? 0 : Math.sign(order - last.current.order) };
  const side = last.current.side;
  return <motion.div className={className} initial={false} animate={{ height }} transition={reduced ? { duration: 0 } : MOVE} style={{ overflow: 'hidden' }}>
    <div ref={inner} style={{ position: 'relative' }}>
      <AnimatePresence initial={false} mode="popLayout" custom={side}>
        {id !== null && <motion.div key={id} custom={side} variants={reduced ? STILL : ACROSS} initial="from" animate="here" exit="gone">{children}</motion.div>}
      </AnimatePresence>
    </div>
  </motion.div>;
}
const ACROSS = {
  from: (side: number) => ({ opacity: 0, x: side * 28 }),
  here: { opacity: 1, x: 0, transition: MOVE },
  gone: (side: number) => ({ opacity: 0, x: side * -28, transition: { ...MOVE, duration: .2 } }),
};
const STILL = { from: { opacity: 0 }, here: { opacity: 1, transition: FADE }, gone: { opacity: 0, transition: FADE } };

/** The mark of the chosen option in a bar: one object that travels to the new choice. It is
 * the bar's last child (under its buttons, by z-index) and measures the one it marks; the visible shape is drawn inside it
 * by CSS with the bar's own padding, so its corners are concentric and never stick out. */
export function Marker({ index, className }: { index: number | null; className: string }) {
  const node = useRef<HTMLSpanElement>(null), placed = useRef(false);
  const [box, setBox] = useState<{ x: number; w: number } | null>(null);
  useLayoutEffect(() => {
    const bar = node.current?.parentElement; if (!bar) return;
    const read = () => { const at = index === null ? null : bar.querySelectorAll<HTMLElement>(':scope>button')[index]; if (!at) return;
      // Fractions count: whole pixels left the last mark a pixel off the bar's edge.
      const outer = bar.getBoundingClientRect(), inner = at.getBoundingClientRect(), k = outer.width / (bar.offsetWidth || 1) || 1;
      const x = (inner.left - outer.left) / k - bar.clientLeft, w = inner.width / k;
      setBox(old => old && Math.abs(old.x - x) < .1 && Math.abs(old.w - w) < .1 ? old : { x, w }); };
    read();
    const observer = new ResizeObserver(read); observer.observe(bar);
    return () => observer.disconnect();
  }, [index]);
  // Appearing it fades in where it belongs; only from one choice to another does it travel.
  const travels = placed.current && index !== null;
  useLayoutEffect(() => { placed.current = index !== null && !!box; }, [index, box]);
  const style: CSSProperties = box ? { transform: `translateX(${box.x}px)`, width: box.w, opacity: index === null ? 0 : 1, ...(travels ? {} : { transitionProperty: 'opacity' }) } : { opacity: 0 };
  return <span ref={node} className={`marker ${className}`} style={style} aria-hidden="true"/>;
}

/** Pages of one sheet, in order. Changing page slides both in the same movement, each at the
 * scroll position it had; a page keeps its state while hidden (`keep`) or mounts on arrival.
 * `deep`: a page comes over the previous one, which only moves a little (going into a detail,
 * as on the iPhone), and `back` lets a finger from the edge bring the first page back. */
export type Page = { id: string; keep?: boolean; content: ReactNode };
export function Pages({ pages, active, deep = false, back, scroller }: { pages: Page[]; active: string; deep?: boolean; back?: () => void; scroller: () => HTMLElement | null }) {
  const reduced = !!useReducedMotion();
  const nodes = useRef(new Map<string, HTMLDivElement>()), scroll = useRef(new Map<string, number>());
  const shown = useRef(active), run = useRef<Animation[]>([]), byHand = useRef(false);
  // The page that leaves stays mounted, out of the flow, while it goes.
  const [leaving, setLeaving] = useState<string | null>(null), [peek, setPeek] = useState(false);
  const from = useRef<string | null>(null);
  if (shown.current !== active) from.current = shown.current;
  const settle = () => { run.current.forEach(a => a.cancel()); run.current = []; for (const el of nodes.current.values()) { el.style.top = ''; el.style.transform = ''; el.style.opacity = ''; } from.current = null; setLeaving(null); setPeek(false); };
  const sign = (el: Element) => getComputedStyle(el).direction === 'rtl' ? -1 : 1;
  const far = (k: number) => `translateX(${k * 100}%)`;
  const move = (el: HTMLElement, frames: Keyframe[], duration = 380) => { const a = el.animate(frames, { duration: reduced ? 120 : duration, easing: reduced ? 'linear' : CURVE, fill: 'both' }); run.current.push(a); return a; };
  const whenDone = (then: () => void) => { const mine = run.current; void Promise.all(mine.map(a => a.finished)).then(() => { if (run.current === mine) then(); }).catch(() => { /* another change took over */ }); };
  useLayoutEffect(() => {
    const before = shown.current; if (before === active) return;
    shown.current = active;
    const box = scroller(), out = nodes.current.get(before), into = nodes.current.get(active);
    const was = box?.scrollTop ?? 0; scroll.current.set(before, was);
    const returning = pages.findIndex(p => p.id === active) < pages.findIndex(p => p.id === before);
    // Coming back finds the page where it was; going forward starts at its top.
    if (box) box.scrollTop = returning ? scroll.current.get(active) ?? 0 : 0;
    // The finger already brought it: only the scroll was left to put back.
    if (byHand.current || !out || !into) { byHand.current = false; settle(); return; }
    run.current.forEach(a => a.cancel()); run.current = [];
    setLeaving(before);
    out.style.top = `${(box?.scrollTop ?? 0) - was}px`;
    if (reduced) { move(out, [{ opacity: 1 }, { opacity: 0 }]); move(into, [{ opacity: 0 }, { opacity: 1 }]); }
    else {
      const dir = (returning ? -1 : 1) * sign(into), under = !deep ? null : returning ? into : out;
      const edge = (el: HTMLElement, side: number): Keyframe => ({ transform: far(side * (el === under ? .3 : 1.08)), opacity: el === under ? 0 : 1 });
      const still = { transform: 'none', opacity: 1 };
      move(out, [still, edge(out, -dir)]); move(into, [edge(into, dir), still]);
    }
    whenDone(settle);
  }, [active]);

  // A finger from the edge drags the detail away and uncovers the first page underneath.
  const drag = useRef<{ x: number; y: number; id: number; on: boolean; dir: number; width: number; dx: number; t: number; v: number } | null>(null);
  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (!back || reduced || active === pages[0].id || !e.isPrimary || run.current.length) return;
    const box = e.currentTarget.getBoundingClientRect(), dir = sign(e.currentTarget);
    if ((dir > 0 ? e.clientX - box.left : box.right - e.clientX) > 30) return;
    drag.current = { x: e.clientX, y: e.clientY, id: e.pointerId, on: false, dir, width: box.width, dx: 0, t: e.timeStamp, v: 0 };
  };
  const follow = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current; if (!d || e.pointerId !== d.id) return;
    const dx = Math.max(0, (e.clientX - d.x) * d.dir);
    if (!d.on) {
      if (Math.abs(e.clientY - d.y) > 12 && Math.abs(e.clientY - d.y) > dx) { drag.current = null; return; }
      if (dx < 8) return;
      d.on = true; setPeek(true); try { e.currentTarget.setPointerCapture(d.id); } catch { /* already lifted */ }
    }
    d.v = (dx - d.dx) / Math.max(1, e.timeStamp - d.t); d.dx = dx; d.t = e.timeStamp;
    const top = nodes.current.get(active), first = nodes.current.get(pages[0].id), k = dx / d.width;
    if (top) top.style.transform = `translateX(${dx * d.dir}px)`;
    if (first) { first.style.top = `${(scroller()?.scrollTop ?? 0) - (scroll.current.get(pages[0].id) ?? 0)}px`; first.style.transform = far(-.3 * d.dir * (1 - k)); first.style.opacity = String(k); }
  };
  const drop = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current; if (!d || e.pointerId !== d.id) return; drag.current = null; if (!d.on) return;
    const top = nodes.current.get(active), first = nodes.current.get(pages[0].id); if (!top || !first) { settle(); return; }
    const leave = e.type !== 'pointercancel' && (d.dx > d.width * .35 || d.v > .5), k = d.dx / d.width;
    run.current = [];
    const time = 160 + 200 * (leave ? 1 - k : k);
    move(top, [{ transform: `translateX(${d.dx * d.dir}px)` }, { transform: leave ? far(1.08 * d.dir) : 'none' }], time);
    move(first, [{ transform: far(-.3 * d.dir * (1 - k)), opacity: k }, leave ? { transform: 'none', opacity: 1 } : { transform: far(-.3 * d.dir), opacity: 0 }], time);
    whenDone(() => { if (leave) { byHand.current = true; back?.(); } else settle(); });
  };
  return <div className={`pages${deep ? ' is-deep' : ''}`} onPointerDown={down} onPointerMove={follow} onPointerUp={drop} onPointerCancel={drop}>{pages.map(({ id, keep, content }, i) => {
    const here = id === active, going = !here && (id === leaving || id === from.current), under = !here && peek && i === 0;
    if (!here && !going && !under && !keep) return null;
    return <div key={id} data-page={id} ref={el => { if (el) nodes.current.set(id, el); else nodes.current.delete(id); }} className={`page${here ? '' : ' is-away'}`} hidden={!here && !going && !under} inert={!here}>{content}</div>;
  })}</div>;
}

/** A small progress ring: how much of the library is analysed. Without a figure it turns. */
export function Ring({ value, size = 18, className = '' }: { value?: number; size?: number; className?: string }) {
  const share = value === undefined ? .28 : Math.max(.03, Math.min(1, value));
  return <svg className={`ring ${value === undefined ? 'is-turning' : ''} ${className}`} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="10" pathLength={1} strokeDasharray={`${share} 1`}/>
  </svg>;
}
