import { useCallback, useEffect, useRef, useState } from 'react';
import { haptic } from './haptics';
import { lang } from './i18n';
import { isNative, Library } from './library';
import { onAndroid } from './locales/android';

/** «Pídelo con tus palabras», out loud (user, 2026-12-25). The iPhone turns the voice into text on
 * the phone (Dictation.swift, iOS 26); the text goes where typed text goes. The microphone is asked
 * for only when its button is touched, and it closes by itself: a phrase is said in one breath.
 * Where the iPhone cannot do it for this language the button is not there: the keyboard has its own. */
export const QUIET_MS = 1700, SILENT_MS = 7000, CLOSE_MS = 3000;
export type Ear = 'off' | 'starting' | 'downloading' | 'listening';
/** Why it stopped without a phrase. */
export type EarIssue = 'denied' | 'silent' | 'failed';
let known: boolean | undefined;
export function useDictation({ hear, done }: { hear: (text: string) => void; done: (text: string) => void }) {
  const [ready, setReady] = useState(known === true), [ear, setEar] = useState<Ear>('off'), [issue, setIssue] = useState<EarIssue | null>(null);
  const latest = useRef({ hear, done }); latest.current = { hear, done };
  // Each time it listens has a number: what arrives late from an earlier one is dropped.
  const turn = useRef(0), said = useRef(''), open = useRef(false), timer = useRef(0);
  const later = (run: () => void, ms: number) => { window.clearTimeout(timer.current); timer.current = window.setTimeout(run, ms); };
  /** Closed, whatever the native side does: the button never stays on. */
  const listening = useRef(false);
  const close = useCallback((why: EarIssue | null) => {
    if (!open.current) return;
    open.current = false; listening.current = false; turn.current++; window.clearTimeout(timer.current); setEar('off'); setIssue(why);
    if (!why && said.current) latest.current.done(said.current);
  }, []);
  /** Lets the last words arrive, then closes. `quiet`: nobody said anything. */
  const stop = useCallback((quiet = false) => {
    if (!open.current) return;
    const mine = turn.current, end = () => { if (mine === turn.current) close(said.current || !quiet ? null : 'silent'); };
    later(end, CLOSE_MS); void Library.stopDictation({}).then(end, end);
  }, [close]);
  const cancel = useCallback(() => { if (!open.current) return; said.current = ''; void Library.stopDictation({ cancel: true }).catch(() => {}); close(null); }, [close]);
  const start = useCallback(async () => {
    // Touched again: listening, that is the end of the phrase; still getting ready, never mind.
    if (open.current) { if (listening.current) stop(); else cancel(); return; }
    const mine = ++turn.current; open.current = true; said.current = ''; setIssue(null); setEar('starting'); haptic('light');
    try {
      const { state } = await Library.startDictation({ language: lang, session: mine });
      if (mine !== turn.current) return;
      if (state !== 'listening') { if (state === 'unsupported') { known = false; setReady(false); } close(state === 'denied' ? 'denied' : 'failed'); return; }
      listening.current = true; setEar('listening'); if (!said.current) later(() => stop(true), SILENT_MS);
    } catch { if (mine === turn.current) close('failed'); }
  }, [cancel, close, stop]);
  useEffect(() => {
    if (!isNative || onAndroid()) return;
    let here = true;
    if (known === undefined) void Library.dictation({ language: lang }).then(({ available }) => { known = available; if (here) setReady(available); }).catch(() => { known = false; });
    const listener = Library.addListener('dictation', ({ session, state, text }) => {
      if (!open.current || session !== turn.current) return;
      if (state === 'downloading') setEar('downloading');
      else if (state === 'text' && text?.trim()) { said.current = text.trim(); latest.current.hear(said.current); later(() => stop(), QUIET_MS); }
      else if (state === 'ended') close(said.current ? null : 'silent');
    });
    const hidden = () => { if (document.visibilityState !== 'visible') cancel(); };
    document.addEventListener('visibilitychange', hidden);
    return () => { here = false; document.removeEventListener('visibilitychange', hidden); cancel(); void listener.then(l => l.remove()).catch(() => {}); };
  }, [cancel, close, stop]);
  return { ready, ear, issue, start, cancel, forget: () => setIssue(null) };
}
