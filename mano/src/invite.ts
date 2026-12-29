import { initialFilter, setSummary, type Asset, type Kind, type RecordState } from './domain.ts';

/** «Encontré 48 duplicadas»: the invitation to the filters (user, 2026-12-23: many people never
 * opened them). Rules, so it stays an invitation and never a nuisance:
 * - only with something real to show, after a few decisions, with the pile at rest;
 * - three times at most, two days apart, and never again once the filters were opened.
 * Pure logic; FilterInvite.tsx draws it. */
export type InviteMemory = { shown: number; at: number; opened: boolean };
export type Finding = { kind: Kind; count: number };
export const INVITE_KEY = 'cocowash-filter-invite-v1', INVITE_TIMES = 3, INVITE_GAP_MS = 2 * 86_400_000, INVITE_AFTER = 4;
/** Enough to be worth it: a few when everything was looked at, more while still looking. */
export const WORTH = 3, WORTH_EARLY = 12;
type Store = Pick<Storage, 'getItem' | 'setItem'>;
const store = (): Store | null => { try { return typeof localStorage === 'undefined' ? null : localStorage; } catch { return null; } };
export function readInvite(storage: Store | null = store()): InviteMemory {
  try {
    const raw = JSON.parse(storage?.getItem(INVITE_KEY) ?? 'null') as Partial<InviteMemory> | null;
    return { shown: Number.isFinite(raw?.shown) ? Math.max(0, raw!.shown!) : 0, at: Number.isFinite(raw?.at) ? raw!.at! : 0, opened: raw?.opened === true };
  } catch { return { shown: 0, at: 0, opened: false }; }
}
export function saveInvite(memory: InviteMemory, storage: Store | null = store()) { try { storage?.setItem(INVITE_KEY, JSON.stringify(memory)); } catch { /* it may show again */ } }
export const mayInvite = (memory: InviteMemory, decisions: number, now = Date.now()) =>
  !memory.opened && memory.shown < INVITE_TIMES && decisions >= INVITE_AFTER && now - memory.at >= INVITE_GAP_MS;
/** What is most worth saying, in this order: what people come to clean first. */
export function finding(assets: Asset[], state: RecordState, done: boolean, now = Date.now()): Finding | null {
  const least = done ? WORTH : WORTH_EARLY;
  for (const kind of ['similar', 'lowQuality', 'screenshots', 'heavy'] as const) {
    const { count } = setSummary(assets, state, { ...initialFilter, kinds: [kind] }, now);
    if (count >= least) return { kind, count };
  }
  return null;
}
