import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Faces, facesPossible, forgetCuts, type FacesState, type Person, type Suggestion } from './faces';

/** Photos looked at in one go: about a second, so a gesture never waits long. */
const CHUNK = 12;
/** Who is who is worked out again at most this often while looking: it takes longer in large libraries. */
const REFRESH_MS = 6000, QUIET_REFRESH_MS = 60_000, COOL_MS = 30_000, IDLE_MS = 400;
/** Without the model, it is tried again after this long, and then twice as long each time. */
const RETRY_MS = 60_000, RETRY_MOST_MS = 1_800_000;
export type FacesView = {
  /** Undefined until the phone answers. */
  state?: FacesState; download: boolean;
  /** Getting the model, 0–1. */
  fetching?: number; failed: boolean;
  people: Person[]; suggestions: Suggestion[]; loaded: boolean;
  faces: number; cloud: number; left: number; total: number; looking: boolean;
  /** `left` is known; before that, it could be the whole library. */
  planned: boolean;
  /** Why it is waiting: the phone is hot, short of memory or saving power. */
  waiting?: 'heat' | 'memory' | 'power'; broken: boolean;
  /** The people surely in each photo; `version` grows when it changes. */
  who: ReadonlyMap<string, readonly string[]>; version: number;
  enable: () => Promise<void>; refresh: () => Promise<void>; erase: () => Promise<void>;
};
const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

/** Looks at the library a few photos at a time while the app is open and nothing else is going on, and
 * says who is in what. Nothing runs until the person agrees. `watched`: Personas is on screen.
 * `first`: photos where there are surely people, to have somebody to show soon. */
export function useFaces(enabled: boolean, fingerprint: string, paused: boolean, watched: boolean, first: () => string[]): FacesView {
  const [state, setState] = useState<FacesState>(), [download, setDownload] = useState(false), [fetching, setFetching] = useState<number>(), [failed, setFailed] = useState(false);
  const [seen, setSeen] = useState<Pick<FacesView, 'people' | 'suggestions' | 'faces' | 'cloud' | 'loaded'>>({ people: [], suggestions: [], faces: 0, cloud: 0, loaded: false });
  const [pass, setPass] = useState<Pick<FacesView, 'left' | 'total' | 'looking' | 'planned' | 'waiting' | 'broken'>>({ left: 0, total: 0, looking: false, planned: false, broken: false });
  const now = useRef({ paused, watched, first }); now.current = { paused, watched, first };
  const active = enabled && facesPossible();
  useEffect(() => { if (!active) return; let here = true; Faces.status().then(({ state, download = false }) => { if (here) { setState(state); setDownload(download); } }).catch(() => { if (here) setState('unavailable'); }); return () => { here = false; }; }, [active]);

  const turn = useRef(0);
  const refresh = useCallback(async () => {
    const mine = ++turn.current, [{ people, faces, cloud }, { suggestions }] = await Promise.all([Faces.people(), Faces.suggestions()]);
    // Only the last one counts: an answer given meanwhile is already in it.
    if (mine === turn.current) setSeen({ people, suggestions, faces, cloud, loaded: true });
  }, []);
  useEffect(() => {
    if (!active || state !== 'ready') return;
    let here = true;
    void (async () => {
      try {
        await refresh();
        let { total, left } = await Faces.plan({ first: now.current.first() }), fresh = false, shown = performance.now(), cost = 0;
        if (!here) return;
        const planned = true; setPass({ total, left, looking: false, planned, broken: false });
        while (here && left > 0) {
          if (now.current.paused || document.hidden) { await sleep(IDLE_MS); continue; }
          setPass({ total, left, looking: true, planned, broken: false });
          const step = await Faces.scan({ count: CHUNK, eager: now.current.watched }); if (!here) return;
          left = step.left; fresh ||= step.found > 0;
          if (step.stopped === 'model' || step.stopped === 'store') { setPass({ total, left, looking: false, planned, broken: true }); break; }
          if (step.stopped === 'heat' || step.stopped === 'memory' || step.stopped === 'power') { setPass({ total, left, looking: true, planned, waiting: step.stopped, broken: false }); await sleep(step.stopped === 'power' ? REFRESH_MS : COOL_MS); continue; }
          if (step.stopped) await sleep(IDLE_MS);
          const gap = Math.max(now.current.watched ? REFRESH_MS : QUIET_REFRESH_MS, cost * 12);
          if (fresh && performance.now() - shown > gap) { const from = performance.now(); fresh = false; await refresh(); shown = performance.now(); cost = shown - from; }
        }
        if (!here) return;
        if (fresh) await refresh();
        if (left <= 0) setPass({ total, left: 0, looking: false, planned, broken: false });
      } catch { if (here) setPass(p => ({ ...p, looking: false, broken: true })); }
    })();
    return () => { here = false; void Faces.stop().catch(() => {}); };
  }, [active, state, fingerprint, refresh]);

  const getting = useRef(false);
  const enable = useCallback(async () => {
    if (getting.current) return;
    getting.current = true; setFailed(false); setFetching(0);
    const listening = await Faces.addListener('faceModel', ({ progress }) => setFetching(progress));
    try { setState((await Faces.enable()).state); } catch { setFailed(true); setState(old => old === 'off' ? 'missing' : old); } finally { getting.current = false; setFetching(undefined); void listening.remove(); }
  }, []);
  // Said yes, and the model is not here (no connection then, or the iPhone made room): it comes by itself.
  useEffect(() => {
    if (!active || state !== 'missing') return;
    let here = true, wait = RETRY_MS, timer = 0;
    const again = () => { void enable().finally(() => { if (here) { timer = window.setTimeout(again, wait); wait = Math.min(RETRY_MOST_MS, wait * 2); } }); };
    timer = window.setTimeout(again, failed ? wait : 0);
    return () => { here = false; window.clearTimeout(timer); };
  }, [active, state, enable]);
  const erase = useCallback(async () => {
    turn.current++; await Faces.erase(); forgetCuts();
    setSeen({ people: [], suggestions: [], faces: 0, cloud: 0, loaded: false }); setPass({ left: 0, total: 0, looking: false, planned: false, broken: false }); setState('off');
  }, []);
  const who = useMemo(() => { const map = new Map<string, string[]>(); for (const one of seen.people) for (const id of one.sure) { const list = map.get(id); if (list) list.push(one.id); else map.set(id, [one.id]); } return map; }, [seen.people]);
  const version = useRef(0), last = useRef(who); if (last.current !== who) { last.current = who; version.current++; }
  return useMemo(() => ({ state: active ? state : undefined, download, fetching, failed, ...seen, ...pass, who, version: version.current, enable, refresh, erase }), [active, state, download, fetching, failed, seen, pass, who, enable, refresh, erase]);
}
