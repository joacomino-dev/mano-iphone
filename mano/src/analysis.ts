/** Everything the app looks at by itself, for the one ring on «Filtros» (user, 2026-12-29: it has to stand
 * for all of it, faces included). In the order it is done. */
export type StageName = 'alike' | 'weights' | 'clean' | 'contents' | 'faces';
export type Stage = { name: StageName; left: number; total: number };
/** What one photo costs in each: the ring moves with the time that is left, not with the number of photos. */
const COST: Record<StageName, number> = { alike: .6, weights: .05, clean: 1, contents: 1, faces: 2.5 };
export type Analysis = { share: number; now: Stage };

/** How far the whole of it is, or undefined once nothing is left. `first`: the stage that goes ahead of its
 * turn, because it is being watched. */
export function analysisOf(stages: Stage[], first?: StageName): Analysis | undefined {
  const known = stages.filter(one => one.total > 0), left = known.reduce((sum, one) => sum + Math.min(one.left, one.total) * COST[one.name], 0);
  if (left <= 0) return undefined;
  const waiting = known.filter(one => one.left > 0);
  return { share: 1 - left / known.reduce((sum, one) => sum + one.total * COST[one.name], 0), now: waiting.find(one => one.name === first) ?? waiting[0] };
}
/** The ring never goes back while it is on: a stage that turns out longer only makes it wait. */
export function steady(shown: number, now: Analysis | undefined) { return now ? Math.min(.99, Math.max(shown, now.share)) : 0; }
