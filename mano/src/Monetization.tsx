import { Capacitor, registerPlugin } from '@capacitor/core';
import { useEffect, useRef, useState } from 'react';
import { ArrowCounterClockwiseIcon, CaretRightIcon, CheckIcon, HandWavingIcon, ShieldCheckIcon, SmileyIcon } from '@phosphor-icons/react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { MOVE } from './Motion';
import { AdCadence, DEFAULT_RULES, TEST_RULES, INTRO_MS } from './adCadence';
import { Character } from './Characters';
import { t, locale } from './i18n';
import './monetization.css';

/** deck: the full letter in the pile (dismissed by swiping). finish / review:
 * the compact letter fixed in the round summary and in «Una última mirada». */
type Placement = 'deck' | 'finish' | 'review' | 'grid';
type Product = { id: string; price: string };
type Status = { adFree: boolean; expires?: number | null; products?: Product[] };
type Outcome = 'purchased' | 'pending' | 'cancelled';
// The native letter and purchases exist on iPhone (CocoMonetization.swift) and Android (CocoMonetizationPlugin.kt).
const native = ['ios', 'android'].includes(Capacitor.getPlatform());
const Store = registerPlugin<{
  status(): Promise<Status>;
  catalog(): Promise<Status>;
  buy(input: { id: string }): Promise<Status & { outcome: Outcome }>;
  restore(): Promise<Status>;
  prepare(): Promise<{ ready: boolean; askTracking?: boolean }>;
  askTracking(): Promise<{ asked: boolean; allowed: boolean }>;
  show(input: { x: number; y: number; width: number; height: number; deck: boolean; style: 'deck' | 'inline'; hidden: boolean; labels: Record<string, string> }): Promise<{ shown: boolean; retry?: boolean }>;
  hide(): Promise<void>;
  privacy(): Promise<void>;
  addListener(event: 'purchaseChanged' | 'adDismissed', cb: () => void): Promise<{ remove(): Promise<void> }>;
}>('CocoMonetization');
const key = 'cocowash-ad-active-ms-v1';
/** The next letter starts loading a few seconds into sorting (not after the
 * one-minute intro), so «Terminar» and the summary find it ready: no pop. */
const PRELOAD_MS = 8_000;
/** How long a fixed letter keeps its room open for an ad still loading (the load itself
 * gives up at 8 s natively). */
const WAIT_MS = 5_000;

/** testing: «Modo de prueba» — same placements, much shorter cadence, separate counters.
 * `cleaning` counts active sorting time; `warm` also lets the next letter load
 * while the round summary or «Una última mirada» is open. */
/** `off`: «Modo developer › Anuncios» switched off — no letter is offered or kept. */
export function useMonetization(enabled: boolean, cleaning: boolean, testing = false, warm = false, off = false) {
  const rules = testing ? TEST_RULES : DEFAULT_RULES;
  const available = native && enabled;
  const [status, setStatus] = useState<Status>();
  const [placement, setPlacement] = useState<Placement>();
  const [cadence] = useState(() => new AdCadence(Math.random, rules));
  const activeMs = useRef(0);
  const ready = useRef(false);
  const loading = useRef(false);
  const nextAttempt = useRef(0);
  const current = useRef<Placement | undefined>(undefined);
  const [loadedTime, setLoadedTime] = useState(false);
  // 1.1: Apple's tracking question waits behind CocoWash's own explainer (TrackingAsk).
  const [askingTracking, setAskingTracking] = useState(false);

  /** A fixed letter asked for before an ad was ready: shown as soon as one is. */
  const wanted = useRef<Placement | undefined>(undefined);
  // Mirrors `wanted` for rendering: the screen keeps the letter's room meanwhile.
  const [awaiting, setAwaiting] = useState<Placement>();
  // The last request came back empty (no fill): a fixed letter then reserves no room —
  // an empty white letter that never fills is worse than none (users, 2026-11-19).
  const lastEmpty = useRef(false);
  const giveUp = useRef<number | undefined>(undefined);
  // 1.2 (user, 2026-11-25): a letter is always there when it is due. Without an ad to
  // show (no fill, still loading after the wait), CocoWash's own letter takes the room:
  // the same rhythm for everyone, and the way to remove letters is one tap away.
  const [house, setHouseState] = useState<Placement>();
  const houseRef = useRef<Placement | undefined>(undefined);
  const setHouse = (where: Placement | undefined) => { houseRef.current = where; setHouseState(where); };
  const stopWaiting = () => { window.clearTimeout(giveUp.current); wanted.current = undefined; setAwaiting(undefined); };
  const fallBack = (where: Placement) => { stopWaiting(); if (!current.current) setHouse(where); };
  const want = (where: Placement) => {
    if (lastEmpty.current && !loading.current) { fallBack(where); return; }
    wanted.current = where; setAwaiting(where);
    // Still nothing after a few seconds: CocoWash's own letter takes the room.
    window.clearTimeout(giveUp.current);
    giveUp.current = window.setTimeout(() => { if (wanted.current === where && !current.current) fallBack(where); }, WAIT_MS);
  };
  const clear = () => {
    wanted.current = undefined;
    setAwaiting(undefined);
    current.current = undefined;
    setPlacement(undefined);
    setHouse(undefined);
  };
  useEffect(() => {
    if (!available) return;
    // 0.9.9.1 (38): a fresh page owns no letter. If iOS reloaded the page while
    // one was on screen, take it away before anything else is drawn.
    void Store.hide().catch(() => {});
    try { activeMs.current = Math.min(INTRO_MS, Math.max(0, Number(localStorage.getItem(key)) || 0)); } catch { /* optional */ }
    setLoadedTime(true);
    let alive = true;
    const update = () => { void Store.status().then(value => {
      if (!alive) return;
      setStatus(previous => ({ ...previous, ...value }));
      if (value.adFree) { ready.current = false; clear(); }
    }).catch(() => {}); };
    const changed = Store.addListener('purchaseChanged', update);
    const dismissed = Store.addListener('adDismissed', clear);
    document.addEventListener('visibilitychange', update);
    update();
    return () => {
      alive = false;
      document.removeEventListener('visibilitychange', update);
      void changed.then(x => x.remove()).catch(() => {});
      void dismissed.then(x => x.remove()).catch(() => {});
    };
  }, [available]);

  useEffect(() => {
    if (!available || !loadedTime || !(cleaning || warm || wanted.current)) return;
    let last = performance.now();
    const timer = window.setInterval(() => {
      const now = performance.now();
      if (cleaning && !document.hidden && !current.current) {
        const previous = activeMs.current;
        activeMs.current += Math.min(now - last, 1500);
        if (previous < INTRO_MS) try { localStorage.setItem(key, String(Math.floor(activeMs.current))); } catch { /* optional */ }
      }
      last = now;
      // 9.8.3: the next letter may load while a fixed one is on screen (the review
      // letter, then the summary one); only the pile letter waits for its turn.
      if (askingTracking || off || document.hidden || !status || status.adFree || (activeMs.current < PRELOAD_MS && !wanted.current) || ready.current || loading.current || current.current === 'deck' || now < nextAttempt.current) return;
      loading.current = true;
      nextAttempt.current = now + 30_000;
      void Store.prepare().then(value => {
        if (value.askTracking) { if (wanted.current) stopWaiting(); nextAttempt.current = 0; setAskingTracking(true); return; }
        ready.current = value.ready;
        lastEmpty.current = !value.ready;
        // No fill: try again soon, so the next letter that is due finds an ad.
        if (value.ready) nextAttempt.current = 0;
        else { nextAttempt.current = performance.now() + 12_000; if (wanted.current) fallBack(wanted.current); }
        const pending = wanted.current;
        if (value.ready && pending && !current.current) { stopWaiting(); offer(pending); }
      }).catch(() => {}).finally(() => { loading.current = false; });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [available, cleaning, warm, loadedTime, status, placement, off, askingTracking]);

  useEffect(() => {
    if (!available || !off) return;
    clear();
    void Store.hide().catch(() => {});
  }, [available, off]);
  const offer = (where: Placement) => {
    if (off || !ready.current || current.current || !status || status.adFree) return false;
    ready.current = false;
    current.current = where;
    setPlacement(where);
    return true;
  };
  return {
    available, placement, awaiting, status, setStatus, clear,
    /** CocoWash's explainer is on screen; «Continuar» opens Apple's alert, then ads prepare again. */
    askingTracking,
    continueTracking: () => Store.askTracking().catch(() => undefined).finally(() => { nextAttempt.current = 0; setAskingTracking(false); }),
    house,
    review(ids: string[]) {
      if (!available || off || status?.adFree) return;
      cadence.review(ids);
      if (!cadence.between(activeMs.current) || offer('deck')) return;
      if (!status || current.current || houseRef.current) { cadence.skipDeck(); return; }
      setHouse('deck');
      cadence.shown(activeMs.current, 'deck');
    },
    /** «Una última mirada»: always a fixed letter under its buttons (9.8.3). */
    reviewing() {
      if (!available || off || !status || status.adFree) return;
      // A pile letter waiting behind the sheet is never seen: the review letter takes its turn.
      if (current.current === 'deck') { current.current = undefined; setPlacement(undefined); }
      if (houseRef.current === 'deck') setHouse(undefined);
      if (current.current || houseRef.current === 'review') return;
      if (!offer('review')) want('review');
    },
    /** «Fototeca» (user-approved 2026-11-12): a letter strip every few rows, only
     * when one is already loaded as the grid opens, so no empty room is ever
     * reserved and nothing jumps while scrolling. True when the grid carries it. */
    grid() {
      if (!available || off || !status || status.adFree) return false;
      if (current.current === 'deck') { current.current = undefined; setPlacement(undefined); }
      return !current.current && offer('grid');
    },
    /** Leaving a screen: drop its letter, shown or still awaited. */
    release(where: Placement) {
      if (current.current === where || wanted.current === where || houseRef.current === where) clear();
    },
    /** The «Espacio liberado» summary: always a fixed letter (9.8.3). */
    finish() {
      clear();
      if (!available || off || !status || status.adFree) return;
      if (!offer('finish')) want('finish');
    },
    shown(where: Placement) {
      if (current.current !== where) return;
      cadence.shown(activeMs.current, where);
    },
  };
}

type Monetization = ReturnType<typeof useMonetization>;
/** Texts of the native letter, in the app's language. */
const letterLabels = () => ({
  direction: locale.startsWith('ar') ? 'rtl' : 'ltr',
  stamp: t('Publicidad'), greeting: t('Esta carta mantiene CocoWash gratis'), hint: t('‹  Desliza para seguir  ›'),
  again: t('Una vez más y seguimos'), againSpoken: t('Desliza otra vez para seguir'), spokenDeck: t('Anuncio. Desliza dos veces para volver a tus fotos.'),
  spokenInline: t('Anuncio'), skip: t('Seguir sin el anuncio'),
});
/** Web placeholder under the native letter. It reserves the exact frame the
 * native view covers and looks like a blank letter while the creative arrives.
 * Every frame it measures itself: while it moves (an entrance, a sheet opening,
 * the page scrolling) or is not fully on screen, the native letter is hidden —
 * never dragged behind late — and it comes back on the same frame once still. */
/** `within`: the scroller the slot lives in; the native letter only shows while the
 * slot is wholly inside it (never over a sticky header or bar). */
export function AdSlot({ where, money, within }: { where: Placement; money: Monetization; within?: { current: HTMLElement | null } }) {
  const node = useRef<HTMLDivElement>(null);
  const latest = useRef(money);
  const [covered, setCovered] = useState(false);
  latest.current = money;
  useEffect(() => {
    let disposed = false, shown = false, inFlight = false, again = false;
    let sent = '', previous = '', stillSince = performance.now(), frame = 0;
    const deck = where === 'deck';
    const labels = letterLabels();
    const started = performance.now();
    const send = (rect: DOMRect, hidden: boolean) => {
      const coords = { x: rect.x, y: rect.y, width: rect.width, height: rect.height, deck, style: deck ? 'deck' as const : 'inline' as const, hidden };
      const key = JSON.stringify(coords);
      if (key === sent) return;
      if (inFlight) { again = true; return; }
      inFlight = true;
      sent = key;
      void Store.show({ ...coords, labels }).then(result => {
        if (disposed) return;
        // Not active yet (coming back from the background): ask again shortly.
        if (!result.shown && result.retry) { window.setTimeout(() => { if (!disposed) { sent = ''; kick(); } }, 300); return; }
        if (!result.shown) { if (!hidden) latest.current.clear(); return; }
        if (!shown) { shown = true; latest.current.shown(where); setCovered(true); }
      }).catch(() => { if (!disposed) latest.current.clear(); }).finally(() => {
        inFlight = false;
        if (again) { again = false; sent = ''; }
      });
    };
    // Measured every frame only while something may be moving (mount, scroll,
    // resize, a sheet settling); idle once still and placed. A slow interval
    // catches anything else (a transition elsewhere on the page).
    let idleSince = 0;
    const tick = () => {
      frame = 0;
      const rect = node.current?.getBoundingClientRect();
      if (!rect) return;
      const now = performance.now();
      const key = `${Math.round(rect.x)},${Math.round(rect.y)},${Math.round(rect.width)},${Math.round(rect.height)}`;
      if (key !== previous) { previous = key; stillSince = now; idleSince = 0; }
      const box = within?.current?.getBoundingClientRect();
      const onScreen = !document.hidden && rect.top >= 0 && rect.bottom <= window.innerHeight && rect.left >= 0 && rect.right <= window.innerWidth
        && (!box || (rect.top >= box.top && rect.bottom <= box.bottom));
      const visible = onScreen && now - stillSince > 120 && now - started > (deck ? 320 : 380);
      if (!shown && !visible) {
        // The deck letter appears right away or not at all; fixed letters wait.
        if (deck && now - started > 1200) { latest.current.clear(); return; }
      } else send(rect, !visible);
      if (visible && !idleSince) idleSince = now;
      if (!idleSince || now - idleSince < 300) frame = requestAnimationFrame(tick);
    };
    const kick = () => { idleSince = 0; if (!frame) frame = requestAnimationFrame(tick); };
    // Back from the background the native letter was taken down (stashCard):
    // send the frame again once the page has settled, even if it did not move.
    const visibility = () => { sent = ''; stillSince = performance.now(); kick(); };
    frame = requestAnimationFrame(tick);
    const observer = new ResizeObserver(kick);
    if (node.current) observer.observe(node.current);
    window.addEventListener('scroll', kick, true);
    window.addEventListener('resize', kick);
    document.addEventListener('visibilitychange', visibility);
    const slow = window.setInterval(kick, 500);
    return () => {
      disposed = true;
      if (frame) cancelAnimationFrame(frame);
      window.clearInterval(slow);
      observer.disconnect();
      window.removeEventListener('scroll', kick, true);
      window.removeEventListener('resize', kick);
      document.removeEventListener('visibilitychange', visibility);
      void Store.hide().catch(() => {});
    };
  }, [where]);
  return <div ref={node} className={'cw-ad-slot cw-ad-' + where + (covered ? ' is-covered' : '')} role="region" aria-label={t('Publicidad')}>
    <span className="cw-ad-blank" aria-hidden="true"/>
  </div>;
}

/** The letter's room while its ad is still on the way (no layout jump when it lands). */
export function AdRoom({ where }: { where: Placement }) {
  return <div className={'cw-ad-slot cw-ad-' + where} aria-hidden="true"><span className="cw-ad-blank"/></div>;
}

/** CocoWash's own letter (1.2, user 2026-11-25): it takes an ad's turn when there is no ad
 * to show, so the rhythm is the same for everyone. It says so plainly and offers the way out.
 * The pile version is dismissed like the native letter (a swipe either way) or with «Seguir». */
export function HouseLetter({ where, onRemove, onDone }: { where: Placement; onRemove: () => void; onDone?: () => void }) {
  const reduced = useReducedMotion();
  const deck = where === 'deck';
  const text = <p>{t('Esta vez te libraste. Si quieres que sea siempre, quítalos con un pago único, sin suscripciones.')}</p>;
  const remove = <button type="button" className="house-remove" onClick={onRemove}><HandWavingIcon size={18} weight="bold" aria-hidden="true"/>{t('Adiós anuncios')}</button>;
  if (!deck) return <aside className="house-letter is-compact" aria-label={t('Carta de CocoWash')}>
    <Character pose="coqui-wave" height={64} motion="still"/>
    <div className="house-copy"><strong>{t('Aquí iría un anuncio')}</strong>{text}{remove}</div>
  </aside>;
  return <motion.aside className="house-letter is-deck" aria-label={t('Carta de CocoWash')} drag={reduced ? false : 'x'} dragSnapToOrigin dragElastic={.6}
    onDragEnd={(_, info) => { if (Math.abs(info.offset.x) > 90 || Math.abs(info.velocity.x) > 600) onDone?.(); }}>
    <span className="house-stamp" aria-hidden="true">CocoWash</span>
    <Character pose="coqui-wave" height={104} motion="still"/>
    <h2>{t('Aquí iría un anuncio')}</h2>
    {text}
    {remove}
    <button type="button" className="house-skip" onClick={onDone}>{t('Seguir revisando')}</button>
  </motion.aside>;
}

const offers = [
  { id: 'work.joaquin.mano.noads.year', name: () => t('Un año sin anuncios'), detail: () => t('Pago único. Dura un año y no se renueva solo.'), tone: 'year' },
  { id: 'work.joaquin.mano.noads.lifetime', name: () => t('Sin anuncios para siempre'), detail: () => t('Pago único, sin vencimiento.'), tone: 'forever' },
  { id: 'work.joaquin.mano.coffee', name: () => t('Invítame un café'), detail: () => t('Un gracias a la única persona que la hace. No quita anuncios.'), tone: 'coffee' },
] as const;
/** «Adiós anuncios»: the purchases as tickets (user, 2026-12-23). For sale, the ticket is whole:
 * Coqui, what it is, and the price on its stub. Bought, the stub is torn off, Coqui is already
 * enjoying it and the ticket says until when; nothing is printed over the words. */
const COFFEE_KEY = 'cocowash-coffee-v1';
export function PurchaseOptions({ money }: { money: Monetization }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [failed, setFailed] = useState(false), reduced = !!useReducedMotion();
  // The thanks for a coffee stays: Coqui keeps the cup, and another one can still be bought.
  const [coffees, setCoffees] = useState(() => { try { return localStorage.getItem(COFFEE_KEY) === '1'; } catch { return false; } });
  const { clear, setStatus } = money;
  const refresh = () => { setFailed(false); setMessage(''); void Store.catalog().then(value => { setStatus(value); if (!value.products?.length) { setFailed(true); setMessage(t('Los precios no están disponibles ahora. Prueba en un momento.')); } }).catch(() => { setFailed(true); setMessage(t('Los precios no están disponibles ahora. Prueba en un momento.')); }); };
  useEffect(refresh, [setStatus]);
  const perform = async (run: () => Promise<(Status & { outcome?: Outcome }) | void>, success: string, coffee = false) => {
    if (busy) return;
    setBusy(true);
    setMessage('');
    try {
      const result = await run();
      if (result) {
        if (result.adFree) clear();
        setStatus(previous => ({ ...previous, ...result }));
      }
      if (coffee && result?.outcome === 'purchased') { setCoffees(true); try { localStorage.setItem(COFFEE_KEY, '1'); } catch { /* only the drawing */ } }
      setMessage(result?.outcome === 'pending' ? t('Compra pendiente de aprobación.') : result?.outcome === 'cancelled' ? '' : success);
    } catch { setMessage(t('No se pudo completar. Inténtalo de nuevo.')); }
    finally { setBusy(false); }
  };
  const status = money.status;
  return <section className="support-panel" aria-labelledby="support-title">
    <header className="support-hero">
      <Character pose="coqui-wave" height={88} motion="still"/>
      <div>
        <h3 id="support-title">{t('CocoWash es gratis')}</h3>
        <p>{status?.adFree
          ? (status.expires ? t('Sin anuncios hasta el {date}. Gracias por apoyarla.', { date: new Date(status.expires).toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' }) }) : t('Sin anuncios para siempre. Gracias por apoyarla.'))
          : t('De vez en cuando aparece un anuncio entre tus fotos. Puedes quitarlos por un año o para siempre.')}</p>
      </div>
    </header>
    {/* A ticket that no longer applies folds away instead of making the rest jump. */}
    <div className="tickets"><AnimatePresence initial={false}>{offers.map(offer => {
      const product = status?.products?.find(item => item.id === offer.id);
      const coffee = offer.tone === 'coffee', forever = !!status?.adFree && !status.expires;
      const owned = !coffee && !!status?.adFree && (offer.tone === 'year') === !!status.expires;
      const loading = !product && !owned && !failed && !status?.products?.length;
      // A missing StoreKit product is unavailable, not a future feature or a price: never offer an
      // unconfigured purchase. With «para siempre» bought, a year has nothing left to add.
      if (!product && !owned && !loading || forever && offer.tone === 'year') return null;
      const name = offer.name(), thanked = coffee && coffees;
      const detail = owned ? (status.expires ? t('Hasta el {date}', { date: new Date(status.expires).toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' }) }) : t('Es tuyo, sin vencimiento.')) : thanked ? t('¡Gracias por el café!') : offer.detail();
      return <motion.div key={offer.id} className="ticket-slot" initial={reduced ? false : { height: 0, opacity: 0, overflow: 'hidden' }} animate={{ height: 'auto', opacity: 1, transitionEnd: { overflow: 'visible' } }} exit={{ height: 0, opacity: 0, overflow: 'hidden' }} transition={reduced ? { duration: .12 } : MOVE}><button type="button" className={`ticket tone-${offer.tone}${owned ? ' is-owned' : ''}${loading ? ' is-loading' : ''}`} disabled={busy || !product || owned}
        aria-label={`${name}. ${detail} ${owned ? t('Activo.') : product ? t('Precio {price}.', { price: product.price }) : t('Precio no disponible.')}`}
        onClick={() => void perform(() => Store.buy({ id: offer.id }), coffee ? t('¡Gracias por el café!') : t('Listo: ya no verás anuncios.'), coffee)}>
        <span className="ticket-paper" aria-hidden="true"><svg className="ticket-tear" viewBox="0 0 30 126" preserveAspectRatio="none"><path vectorEffect="non-scaling-stroke" d="M26 0L23 5L24 11L20 16L21 27L17 31L18 40L14 49L16 54L15 63L10 69L12 81L11 88L7 94L9 106L6 112L8 119L5 126"/></svg></span>
        <span className="ticket-art" aria-hidden="true"><img src={`/assets/coupons/${offer.tone}.webp`} alt="" draggable={false}/><img className="is-yours" data-on={owned || thanked || undefined} src={`/assets/coupons/${offer.tone}-yours.webp`} alt="" draggable={false}/></span>
        <span className="ticket-text"><strong>{name}</strong>{owned && <span className="ticket-active"><CheckIcon size={13} weight="bold"/>{t('Activo')}</span>}<small>{detail}</small></span>
        <span className="ticket-stub">{product?.price ? <b>{product.price}</b> : <i/>}</span>
      </button></motion.div>;
    })}</AnimatePresence></div>
    <div className="support-links">
      {failed && <button type="button" className="text-button" onClick={refresh}><ArrowCounterClockwiseIcon size={16}/>{t('Cargar precios')}</button>}
      <button type="button" className="text-button" disabled={busy} onClick={() => void perform(Store.restore.bind(Store), t('Compras consultadas.'))}><ArrowCounterClockwiseIcon size={16}/>{t('Restaurar compras')}</button>
      <button type="button" className="text-button" disabled={busy} onClick={() => void perform(Store.privacy.bind(Store), '')}><ShieldCheckIcon size={16}/>{t('Privacidad de anuncios')}</button>
    </div>
    <p className="setting-note" aria-live="polite">{message}</p>
  </section>;
}

/** Before Apple's tracking alert (1.1, user 2026-11-20): Coqui says why CocoWash shows ads
 * and that nothing changes either way. App Review rules for a pre-permission screen: one
 * button that always leads to Apple's alert (no close, no backdrop tap, no «Not now»), no
 * reward, no imitation of the system alert and no «Permitir» wording. */
export function TrackingAsk({ open, onContinue }: { open: boolean; onContinue: () => Promise<unknown> }) {
  const reduced = useReducedMotion();
  const button = useRef<HTMLButtonElement>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) { setBusy(false); window.setTimeout(() => button.current?.focus(), 350); } }, [open]);
  if (!open) return null;
  const go = () => { if (busy) return; setBusy(true); void onContinue(); };
  return <motion.div className="tracking-ask" role="dialog" aria-modal="true" aria-labelledby="tracking-ask-title" aria-describedby="tracking-ask-text"
    initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: reduced ? .12 : .24 }}>
    <motion.section className="tracking-ask-card paper" initial={reduced ? { opacity: 0 } : { opacity: 0, y: 48 }} animate={{ opacity: 1, y: 0 }}
      transition={reduced ? { duration: .12 } : { type: 'spring', stiffness: 320, damping: 30, delay: .06 }}>
      <Character pose="coqui-wave" height={112} className="tracking-ask-coqui" delay={.25}/>
      <h2 id="tracking-ask-title">{t('CocoWash es gratis gracias a los anuncios')}</h2>
      <p id="tracking-ask-text">{t('Apple te preguntará ahora si los anuncios pueden usar tu identificador para ajustarse a tus gustos.')}</p>
      <ul className="tracking-ask-facts">
        <li><span className="tracking-ask-icon"><ShieldCheckIcon size={18} weight="bold"/></span>{t('Tus fotos no salen de tu iPhone')}</li>
        <li><span className="tracking-ask-icon"><SmileyIcon size={18} weight="bold"/></span>{t('Elijas lo que elijas, todo funciona igual')}</li>
      </ul>
      <button ref={button} type="button" className="ob-next tracking-ask-next" onClick={go} aria-busy={busy}>
        <span className="ob-next-label">{t('Continuar')}<CaretRightIcon size={18} weight="bold" className="flip-rtl"/></span>
      </button>
    </motion.section>
  </motion.div>;
}
