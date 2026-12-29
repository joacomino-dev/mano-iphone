import { useEffect, useMemo, useRef, useState } from 'react';
import type { Asset } from './domain';
import { Library } from './library';
import { categorize, qualityOf, validInsight } from './insights';
import { conceptsOf } from './concepts';
import { IndexState } from './index-state';
import { onAndroid } from './locales/android';

export type Flags = { low: boolean; text: number; quality: number };
export type LibraryIndex = {
  /** Bumps whenever sizes or flags grow; use it as a memo dependency. */
  version: number;
  sizes: ReadonlyMap<string, number>; flags: ReadonlyMap<string, Flags>;
  sized: number; analyzed: number; photos: number;
  measuring: boolean; analyzing: boolean;
  /** Still owed, running or waiting its turn: an empty set means «not looked at yet». */
  pending: { sizes: boolean; vision: boolean; contents: boolean };
  /** Measured photos and videos whose content was never looked at: older ones, a pass of their own. */
  untold: number;
  /** What is in each photo or video: how many are known, how many are still to be looked at. */
  about: ReadonlyMap<string, readonly string[]>; unseen: number; looking: boolean;
};

const SIZE_CHUNK = 200, VISION_CHUNK = 120;
/** Vision results reach the pile at most this often: each bump re-sorts it. */
const VISION_REFRESH_MS = 4000;
/** Weights reach the pile at most this often while they are being measured. */
const SIZE_REFRESH_MS = 1500;

/** The library's weight and clean-up signals, measured on the iPhone in the
 * background once the library is open: weights first (originals on the iPhone,
 * public API; iCloud-only ones stay unknown),
 * then Vision over photos, oldest first, a chunk at a time. Native caches make
 * later launches near instant. Vision pauses while the similar-photo search,
 * a warm-up or loading runs, and resumes where it stopped. Last, what is in the photos measured
 * before 1.4 and in the first frame of videos: nothing already measured is lost or done again. Nothing is sent
 * anywhere; a missing native method just leaves the sets empty. */
export function useLibraryIndex(assets: Asset[], fingerprint: string, enabled: boolean, paused: boolean): LibraryIndex {
  const [index] = useState(() => new IndexState<Flags>());
  const sizes = { current: index.sizes }, flags = { current: index.flags };
  // Reconcile before enrichment can read stale data from an edited/deleted ID.
  useMemo(() => index.reconcile(assets), [index, assets]);
  const generation = index.generation;
  const latest = useRef(assets); latest.current = assets;
  const [version, setVersion] = useState(0);
  const [measuring, setMeasuring] = useState(false);
  const [analyzing, setAnalyzing] = useState(false), [looking, setLooking] = useState(false);
  const [sized, setSized] = useState(-1), [seen, setSeen] = useState(-1);

  useEffect(() => {
    if (!enabled) return;
    let alive = true; setSized(-1);
    void (async () => {
      // Videos first: they weigh the most and the VHS shows their weight.
      const ids = [...latest.current].sort((a, b) => Number(b.kind === 'video') - Number(a.kind === 'video')).map(a => a.id).filter(id => !sizes.current.has(id));
      if (ids.length) setMeasuring(true);
      // Each bump re-enriches the library and refreshes the pile: the first
      // chunk shows at once, the rest at most every SIZE_REFRESH_MS.
      let shown = -Infinity, pending = false;
      try {
        for (let i = 0; i < ids.length && alive; i += SIZE_CHUNK) {
          const { sizes: chunk } = await Library.sizes({ ids: ids.slice(i, i + SIZE_CHUNK), flush: i + SIZE_CHUNK >= ids.length });
          if (!alive || generation !== index.generation) return;
          for (const [id, bytes] of Object.entries(chunk)) if (index.accepts(generation,id) && Number.isFinite(bytes) && bytes > 0) { sizes.current.set(id, bytes); pending = true; }
          if (pending && performance.now() - shown > SIZE_REFRESH_MS) { shown = performance.now(); pending = false; setVersion(v => v + 1); }
        }
      } catch { /* unavailable: the weights measured so far still show */ }
      finally { if (alive) { if (pending) setVersion(v => v + 1); setMeasuring(false); setSized(generation); } }
    })();
    return () => { alive = false; };
  }, [enabled, fingerprint, generation]);

  useEffect(() => {
    if (!enabled || sized !== generation || paused) return;
    let alive = true;
    void (async () => {
      let shown = performance.now(), pending = false;
      /** False when it was stopped, or the library changed meanwhile. */
      const pass = async (ids: string[], contents: boolean): Promise<boolean> => {
        for (let i = 0; i < ids.length; i += VISION_CHUNK) {
          const chunk = ids.slice(i, i + VISION_CHUNK);
          const result = await Library.classify({ ids: chunk, flush: i + VISION_CHUNK >= ids.length, ...(contents ? { contents } : {}) });
          if (!alive || result.cancelled || generation !== index.generation) return false;
          for (const [id, insight] of Object.entries(result.results)) {
            if (!index.accepts(generation, id)) continue;
            if (!contents && validInsight(insight)) { flags.current.set(id, { ...categorize(insight), quality: qualityOf(insight) }); pending = true; }
            const seen = insight && conceptsOf({ faces: insight.faces ?? 0, labels: insight.labels });
            if (seen) { index.about.set(id, seen); pending = true; }
          }
          if (contents) for (const id of chunk) if (!index.about.has(id)) index.blind.add(id);
          if (pending && performance.now() - shown > VISION_REFRESH_MS) { shown = performance.now(); pending = false; setVersion(v => v + 1); }
        }
        return alive;
      };
      try {
        const ids = latest.current.filter(a => a.kind !== 'video' && !flags.current.has(a.id)).map(a => a.id);
        if (ids.length) { setAnalyzing(true); if (!await pass(ids, false)) return; }
      } catch { /* unavailable: clean-up sets stay empty */ }
      finally { if (alive) { if (pending) { pending = false; setVersion(v => v + 1); } setAnalyzing(false); } }
      if (!alive || generation !== index.generation) return;
      setSeen(generation);
      // Android has no classifier of scenes on the phone yet.
      const unseen = onAndroid() ? [] : latest.current.filter(a => !index.about.has(a.id) && !index.blind.has(a.id)).map(a => a.id);
      if (!unseen.length) return;
      setLooking(true);
      try { await pass(unseen, true); } catch { /* unavailable: content filters say so */ }
      finally { if (alive) { if (pending) setVersion(v => v + 1); setLooking(false); } }
    })();
    return () => { alive = false; setAnalyzing(false); setLooking(false); void Library.cancelClassify().catch(() => {}); };
  }, [enabled, sized, paused, fingerprint, generation]);

  const photos = useMemo(() => assets.reduce((n, a) => n + (a.kind === 'video' ? 0 : 1), 0), [assets]);
  // Those the pass over photos will not tell by itself: it learns what is in them as it goes.
  const untold = useMemo(() => onAndroid() ? 0 : assets.reduce((n, a) => n + (index.about.has(a.id) || index.blind.has(a.id) || a.kind !== 'video' && !flags.current.has(a.id) ? 0 : 1), 0), [assets, version, seen, looking]);
  return { version, sizes: sizes.current, flags: flags.current, sized: sizes.current.size, analyzed: Math.min(photos, flags.current.size), photos, measuring, analyzing,
    pending: { sizes: enabled && (measuring || sized !== generation), vision: enabled && photos > 0 && (analyzing || seen !== generation), contents: enabled && untold > 0 && (looking || seen !== generation) },
    untold,
    about: index.about, looking, unseen: Math.max(0, assets.length - index.about.size) };
}

const NOBODY: ReadonlyMap<string, readonly string[]> = new Map();
/** Library assets with their measured weight, clean-up flags and the people of «Personas» in them. */
export function enrich(assets: Asset[], index: Pick<LibraryIndex, 'sizes' | 'flags' | 'about'>, people = NOBODY): Asset[] {
  if (!index.sizes.size && !index.flags.size && !index.about.size && !people.size) return assets;
  return assets.map(a => {
    const bytes = index.sizes.get(a.id), flag = index.flags.get(a.id), about = index.about.get(a.id), who = people.get(a.id);
    return bytes === undefined && !flag && !about && !who ? a : { ...a, ...(bytes !== undefined ? { bytes } : {}), ...(flag ? { low: flag.low, text: flag.text, quality: flag.quality } : {}), ...(about ? { about } : {}), ...(who ? { who } : {}) };
  });
}
