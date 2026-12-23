import { useLayoutEffect, useRef, useState, type CSSProperties, type MouseEvent, type PointerEvent, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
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
 * A sideways finger carries them one to one and lets go into the same movement: `swipe` goes to
 * the page beside; with `deep` (a detail over the first page, which only moves a little, as on
 * the iPhone) `back` returns to the first one. */
export type Page = { id: string; keep?: boolean; content: ReactNode };
/** A page travels its width plus this gap. */
const TRAVEL = 1.08;
export function Pages({ pages, active, deep = false, back, swipe, scroller }: { pages: Page[]; active: string; deep?: boolean; back?: () => void; swipe?: (id: string) => void; scroller: () => HTMLElement | null }) {
  const reduced = !!useReducedMotion();
  const nodes = useRef(new Map<string, HTMLDivElement>()), scroll = useRef(new Map<string, number>());
  const shown = useRef(active), run = useRef<Animation[]>([]);
  // The page that leaves stays mounted, out of the flow, while it goes; `peek` is the one the
  // finger is uncovering.
  const [leaving, setLeaving] = useState<string | null>(null), [peek, setPeek] = useState<string | null>(null);
  const from = useRef<string | null>(null);
  if (shown.current !== active) from.current = shown.current;
  const place = (id: string) => pages.findIndex(p => p.id === id);
  const sign = (el: Element) => getComputedStyle(el).direction === 'rtl' ? -1 : 1;
  /** Where both pages are when the one on screen has moved `p` widths (visual, + is right). */
  const pose = (out: string, into: string, p: number, rtl: number): [Keyframe, Keyframe] => {
    const forward = place(into) > place(out), side = (forward ? 1 : -1) * rtl, k = Math.min(1, Math.abs(p) / TRAVEL);
    const at = (x: number, opacity = 1): Keyframe => ({ transform: `translateX(${x * 100}%)`, opacity });
    if (!deep) return [at(p), at(p + side * TRAVEL)];
    return forward ? [at(-side * .3 * k, 1 - k), at(p + side * TRAVEL)] : [at(p), at(side * .3 * (1 - k), k)];
  };
  const put = (el: HTMLElement | undefined, frame: Keyframe) => { if (el) { el.style.transform = String(frame.transform); el.style.opacity = String(frame.opacity); } };
  /** Everything at rest. First React takes the old page off the screen, and only then are its
   * movement and styles removed: the other way round it was painted one frame, whole and in its
   * old place (user, 2026-12-23: «un parpadeo intenso del menú anterior»). */
  const settle = (inEffect = false) => {
    from.current = null;
    const hide = () => { setLeaving(null); setPeek(null); };
    if (inEffect) hide(); else flushSync(hide);
    run.current.forEach(a => a.cancel()); run.current = [];
    for (const el of nodes.current.values()) { el.style.top = ''; el.style.transform = ''; el.style.opacity = ''; }
  };
  const move = (el: HTMLElement, frames: Keyframe[], duration = 380) => { run.current.push(el.animate(frames, { duration: reduced ? 120 : duration, easing: reduced ? 'linear' : CURVE, fill: 'both' })); };
  const settleAfter = () => { const mine = run.current; void Promise.all(mine.map(a => a.finished)).then(() => { if (run.current === mine) settle(); }).catch(() => { /* another change took over */ }); };
  useLayoutEffect(() => {
    const before = shown.current; if (before === active) return;
    shown.current = active;
    const box = scroller(), out = nodes.current.get(before), into = nodes.current.get(active);
    const was = box?.scrollTop ?? 0; scroll.current.set(before, was);
    const forward = place(active) > place(before);
    // Read before anything is cancelled: a finger or a change under way left the page there, and
    // the movement goes on from that point.
    const width = out?.offsetWidth || 1, x = out ? new DOMMatrix(getComputedStyle(out).transform).m41 / width : 0;
    // Coming back finds the page where it was; going forward starts at its top.
    if (box) box.scrollTop = forward ? 0 : scroll.current.get(active) ?? 0;
    if (!out || !into) { settle(true); return; }
    run.current.forEach(a => a.cancel()); run.current = [];
    setLeaving(before); setPeek(null);
    into.style.top = ''; out.style.top = `${(box?.scrollTop ?? 0) - was}px`;
    if (reduced) { move(out, [{ opacity: 1 }, { opacity: 0 }]); move(into, [{ opacity: 0 }, { opacity: 1 }]); }
    else {
      const rtl = sign(into), side = (forward ? 1 : -1) * rtl;
      // Under a detail the first page moves three tenths: the same point, in widths travelled.
      const start = deep && forward ? -side * Math.min(1, Math.abs(x) / .3) * TRAVEL : x;
      const a = pose(before, active, start, rtl), b = pose(before, active, -side * TRAVEL, rtl);
      const time = Math.abs(start) < .02 ? 380 : 190 + 190 * Math.min(1, Math.abs(start + side * TRAVEL) / TRAVEL);
      move(out, [a[0], b[0]], time); move(into, [a[1], b[1]], time);
    }
    settleAfter();
  }, [active]);

  const drag = useRef<{ x: number; y: number; id: number; on: boolean; rtl: number; width: number; dx: number; t: number; v: number; to: string | null } | null>(null), dropped = useRef(-Infinity);
  const down = (e: PointerEvent<HTMLDivElement>) => {
    drag.current = null;
    if (reduced || !e.isPrimary || !(deep ? back && active !== pages[0].id : swipe)) return;
    // Still arriving: past halfway it is taken as arrived, before that the finger waits.
    const moving = run.current[0]; if (moving) { if ((moving.effect?.getComputedTiming().progress ?? 1) < .5) return; settle(); }
    drag.current = { x: e.clientX, y: e.clientY, id: e.pointerId, on: false, rtl: sign(e.currentTarget), width: e.currentTarget.offsetWidth || 1, dx: 0, t: e.timeStamp, v: 0, to: null };
  };
  const beside = (dx: number, rtl: number) => deep ? (dx * rtl > 0 ? pages[0].id : null) : pages[place(active) + (dx * rtl < 0 ? 1 : -1)]?.id ?? null;
  const follow = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current; if (!d || e.pointerId !== d.id) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (!d.on) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 9) return;
      // Clearly sideways, or the list scrolls. From here on it counts from this point: no jump.
      if (Math.abs(dx) < Math.abs(dy) * 1.3 || (deep && !beside(dx, d.rtl))) { drag.current = null; return; }
      d.on = true; d.x = e.clientX; d.t = e.timeStamp;
      try { e.currentTarget.setPointerCapture(d.id); } catch { /* already lifted */ }
      return;
    }
    d.v = .4 * d.v + .6 * (dx - d.dx) / Math.max(1, e.timeStamp - d.t); d.dx = dx; d.t = e.timeStamp;
    const to = dx ? beside(dx, d.rtl) : d.to;
    if (to !== d.to) {
      // Mounted and placed in the same instant, never seen anywhere else.
      d.to = to; flushSync(() => setPeek(to));
      const next = to ? nodes.current.get(to) : undefined, forward = !!to && place(to) > place(active);
      if (next) next.style.top = `${(scroller()?.scrollTop ?? 0) - (forward ? 0 : scroll.current.get(to!) ?? 0)}px`;
    }
    const here = nodes.current.get(active);
    // Nothing on that side: it gives a little, like the end of a list.
    if (!to) { put(here, { transform: `translateX(${18 * dx / d.width}%)`, opacity: 1 }); return; }
    const [a, b] = pose(active, to, dx / d.width, d.rtl); put(here, a); put(nodes.current.get(to), b);
  };
  const drop = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current; if (!d || e.pointerId !== d.id) return; drag.current = null; if (!d.on) return;
    dropped.current = e.timeStamp;
    const speed = e.timeStamp - d.t > 90 ? 0 : d.v, p = d.dx / d.width;
    if (d.to && e.type !== 'pointercancel' && speed * Math.sign(d.dx) > -.2 && (Math.abs(p) > .33 || speed * Math.sign(d.dx) > .35)) { if (deep) back?.(); else swipe?.(d.to); return; }
    const here = nodes.current.get(active), other = d.to ? nodes.current.get(d.to) : undefined; run.current = [];
    if (here) move(here, [{ transform: here.style.transform || 'none', opacity: 1 }, { transform: 'translateX(0%)', opacity: 1 }], 260);
    if (other) move(other, [pose(active, d.to!, p, d.rtl)[1], pose(active, d.to!, 0, d.rtl)[1]], 260);
    settleAfter();
  };
  // The finger that carried a page was not pressing what it started on.
  const click = (e: MouseEvent) => { if (e.timeStamp - dropped.current < 350) { e.preventDefault(); e.stopPropagation(); } };
  return <div className={`pages${deep ? ' is-deep' : ''}`} onPointerDown={down} onPointerMove={follow} onPointerUp={drop} onPointerCancel={drop} onClickCapture={click}>{pages.map(({ id, keep, content }) => {
    const here = id === active, seen = here || id === leaving || id === from.current || id === peek;
    if (!seen && !keep) return null;
    return <div key={id} data-page={id} ref={el => { if (el) nodes.current.set(id, el); else nodes.current.delete(id); }} className={`page${here ? '' : ' is-away'}`} hidden={!seen} inert={!here}>{content}</div>;
  })}</div>;
}

/** A small progress ring: how much of the library is analysed. Without a figure it turns. */
export function Ring({ value, size = 18, className = '' }: { value?: number; size?: number; className?: string }) {
  const share = value === undefined ? .28 : Math.max(.03, Math.min(1, value));
  return <svg className={`ring ${value === undefined ? 'is-turning' : ''} ${className}`} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="10" pathLength={1} strokeDasharray={`${share} 1`}/>
  </svg>;
}
