import { aboutTest, normalizeAbout } from './concepts.ts';
export type MediaKind = 'photo' | 'video' | 'live';
/** `bytes`: what deleting it frees (all its resources), when measured.
 * `screenshot`: screenshots and screen recordings (PhotoKit subtype).
 * `low` / `text`: on-device Vision signals (insights.ts); text 1 = document or
 * screenshot of text, .5 = text with a face (kept last in that filter);
 * `quality` −1…1 picks the best shot of a similar group.
 * `cloud`: demonstration only — behaves as if the original were in iCloud.
 * `about`: what Vision sees in it (concepts.ts); undefined while it has not been looked at.
 * `who`: the people of «Personas» who are surely in it (useFaces.ts).
 * `favorite`: Photos says it is a favourite (native enumeration, read by
 * reconcileLibrary; the record's `favorites` is what the pile uses). */
export type Asset = { id: string; kind: MediaKind; date: number; width: number; height: number; duration: number; modified?: number; group?: string; hasLocation?: boolean; demo?: boolean;
  bytes?: number; screenshot?: boolean; low?: boolean; text?: number; quality?: number; cloud?: boolean; favorite?: boolean; about?: readonly string[]; who?: readonly string[] };
export type Mark = { level: number; due: number; keptAt: number };
/** What was on the table when a decision was made, to put it back exactly on
 * undo: `handIds` in display order (front first, already rotated), the
 * selection, the filter and the group's «Mejor toma» (`best`). `rotated` is
 * only read from records written before 0.9.3, whose `handIds` were unrotated. */
export type DecisionContext = { handIds: string[]; rotated: string[]; selected: string[]; group?: string; filter?: Filter; best?: string };
/** `later` («Más tarde») leaves the marks untouched and moves the item to the
 * end of the pile; `wasLater` lets undo put a postponed item back where it was.
 * `unfavorite` only exists inside the «Favoritas» set: it takes the item out of
 * Favorites and back to the general pile (undo puts it back). */
export type Action = 'keep' | 'discard' | 'favorite' | 'later' | 'unfavorite';
export const UNDO_LIMIT = 30;
export const ACTIONS: Action[] = ['keep', 'discard', 'favorite', 'later', 'unfavorite'];
/** `laterAt`: where each postponed item stood in `later` before this decision,
 * so undo puts it back in exactly that place (not at the end). */
/** `batch`: «Ver juntas» decides a whole group at once, some kept and the rest set aside. A
 * decision holds one action, so that is two of them with the same `batch`, and undo takes both. */
export type Decision = { ids: string[]; action: Action; previous: Record<string, Mark | null>; at: number; context?: DecisionContext; wasLater?: string[]; laterAt?: Record<string, number>; batch?: string };
/** The last UNDO_LIMIT decisions, never half of a batch: undoing the half left would recover
 * what was set aside and leave the rest kept. */
const recent = (history: Decision[]): Decision[] => {
  const cut = history.length - UNDO_LIMIT; if (cut <= 0) return history;
  const torn = history[cut - 1].batch; let from = cut;
  if (torn) while (from < history.length && history[from].batch === torn) from++;
  return history.slice(from);
};
export type RecordState = { marks: Record<string, Mark>; pending: string[]; favorites: string[]; removed: string[]; history: Decision[]; later: string[] };
export type Order = 'oldest' | 'newest' | 'largest' | 'smallest' | 'random';
/** The quick filters, several at once and combinable with every other one; none is «Un poco de todo».
 * «favorites» is the only one that shows favourites (everywhere else they stay out of the pile), so
 * it narrows the others instead of adding to them: with «lowQuality», the blurred favourites. */
export type Kind = 'similar' | 'heavy' | 'later' | 'screenshots' | 'lowQuality' | 'text' | 'favorites';
export type Smart = 'all' | Kind;
/** `off` (user, 2026-11-12): the Filtros switch is off — the whole library in time order,
 * the chosen filters kept for when it is switched back on. `startAt`: with filters off,
 * the time order starts at this capture date («Revisar en orden desde esta foto»). `startId`:
 * that photo leads the pile whatever its seal, wait or mark — opening it from the grid is the
 * point (user, 2026-11-13); it stops leading once it gets a decision.
 * `about`: what has to be in the photo (concepts.ts), all of it, along with everything else.
 * `kinds`: any of them is enough or, with `kindsAll`, all of them at once in the same photo.
 * `who`: the people who have to be in it, all of them or, with `whoAny`, any. */
export type Filter = { seal: number | 'all' | 'none'; order: Order; media: 'all' | MediaKind; includeWaiting: boolean; dateRange?: 'all' | '1h' | '24h' | '7d' | '30d' | '1y' | 'custom'; from?: string; to?: string; geek?: boolean; kinds?: Kind[]; kindsAll?: boolean; about?: string[]; who?: string[]; whoAny?: boolean; v?: 2; off?: boolean; startId?: string; startAt?: number };
export const ORDERS: Order[] = ['oldest', 'newest', 'largest', 'smallest', 'random'];
export const KINDS: Kind[] = ['similar', 'heavy', 'later', 'screenshots', 'lowQuality', 'text', 'favorites'];
export const LEVELS = ['Blanco', 'Rojo', 'Verde', 'Negro', 'Azul'];
export const DAYS = [7, 14, 30, 60, Infinity];
const MAX_SEAL = DAYS.length;
const sealLevel = (level: number) => Math.min(level, MAX_SEAL);
const migrateMark = (mark: Mark): Mark => mark.level >= MAX_SEAL ? { ...mark, level: MAX_SEAL, due: Number.MAX_SAFE_INTEGER } : { ...mark };
export const initialState = (): RecordState => ({ marks: {}, pending: [], favorites: [], removed: [], history: [], later: [] });
/** 9.8: the very first round is random, any date, every kind of item. From
 * then on the filters the person applies are kept between sessions. */
export const initialFilter: Filter = { seal: 'all', order: 'random', media: 'all', includeWaiting: false, dateRange: 'all', v: 2 };
export const normalizeWho = (value: unknown): string[] => Array.isArray(value) ? [...new Set(value.filter((id): id is string => typeof id === 'string' && id.length > 0 && id.length < 80))].slice(0, 6) : [];
const whoTest = ({ who, whoAny }: Filter) => (a: Asset) => !who?.length || (whoAny ? who.some(id => a.who?.includes(id)) : who.every(id => a.who?.includes(id)));
/** Up to 1.3 there was one quick filter, in `smart`. */
export const normalizeKinds = (value: unknown, old?: unknown): Kind[] => { const list = Array.isArray(value) ? value : [old]; return KINDS.filter(kind => list.includes(kind)); };
export const hasKind = (filter: Filter, kind: Kind) => !!filter.kinds?.includes(kind);
/** The kinds that add to each other: «Favoritas» narrows them, it is not one more. */
export const mixed = (filter: Filter): Kind[] => (filter.kinds ?? []).filter(kind => kind !== 'favorites');
export function normalizeFilter(value: unknown): Filter {
  const input = value && typeof value === 'object' ? value as Record<string, unknown> : {};
  const kinds = normalizeKinds(input.kinds, input.smart), who = normalizeWho(input.who);
  return {
    seal: input.seal === 'all' || input.seal === 'none' ? input.seal :
      Number.isInteger(input.seal) && Number(input.seal) >= 1 && Number(input.seal) <= 8 ? sealLevel(Number(input.seal)) : initialFilter.seal,
    // Before 0.6 «random» was the default nobody chose: those filters become
    // chronological once; a «random» picked in 0.6 (v: 2) is kept.
    order: ORDERS.includes(input.order as Order) && (input.v === 2 || input.order !== 'random') ? input.order as Order : initialFilter.order,
    media: ['all', 'photo', 'video', 'live'].includes(String(input.media)) ? input.media as Filter['media'] : initialFilter.media,
    includeWaiting: input.includeWaiting === true,
    dateRange: ['all', '1h', '24h', '7d', '30d', '1y', 'custom'].includes(String(input.dateRange)) ? input.dateRange as Filter['dateRange'] : 'all',
    ...(typeof input.from === 'string' ? { from: input.from } : {}),
    ...(typeof input.to === 'string' ? { to: input.to } : {}),
    geek: input.geek === true,
    ...(input.off === true ? { off: true } : {}),
    ...(typeof input.startAt === 'number' && Number.isFinite(input.startAt) ? { startAt: input.startAt } : {}),
    ...(typeof input.startId === 'string' && input.startId ? { startId: input.startId } : {}),
    ...(kinds.length ? { kinds } : {}), ...(kinds.length && input.kindsAll === true ? { kindsAll: true } : {}),
    ...(normalizeAbout(input.about).length ? { about: normalizeAbout(input.about) } : {}),
    ...(who.length ? { who } : {}), ...(who.length && input.whoAny === true ? { whoAny: true } : {}),
    // 9.8 retired People/Breakup Mode: old person, breakup and censor fields are dropped here.
    v: 2,
  };
}
export function normalizeDecisionContext(value: unknown): DecisionContext {
  const input = value && typeof value === 'object' ? value as Record<string, unknown> : {};
  const ids = (items: unknown) => Array.isArray(items) ? [...new Set(items.filter((id): id is string => typeof id === 'string' && id.length > 0))] : [];
  return { handIds: ids(input.handIds), rotated: ids(input.rotated), selected: ids(input.selected),
    ...(typeof input.group === 'string' ? { group: input.group } : {}),
    ...(input.filter && typeof input.filter === 'object' ? { filter: normalizeFilter(input.filter) } : {}),
    ...(typeof input.best === 'string' && input.best ? { best: input.best } : {}) };
}
function localDate(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const [year, month, day] = match.slice(1).map(Number);
  const date = new Date(0); date.setFullYear(year, month - 1, day); date.setHours(0, 0, 0, 0);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day ? date : null;
}
/** Asset.date is PhotoKit creationDate expressed in milliseconds, not modified time. */
export function matchesDate(date: number, filter: Filter, now = Date.now()): boolean {
  const range = filter.dateRange ?? 'all';
  if (range === 'all') return true;
  if (!Number.isFinite(date)) return false;
  if (range !== 'custom') {
    const duration = range === '1h' ? 3600000 : range === '24h' ? 86400000 : (range === '7d' ? 7 : range === '1y' ? 365 : 30) * 86400000;
    return date >= now - duration && date <= now;
  }
  const from = filter.from ? localDate(filter.from) : undefined;
  const to = filter.to ? localDate(filter.to) : undefined;
  if (from === null || to === null) return false;
  if (to) { to.setDate(to.getDate() + 1); to.setHours(0, 0, 0, 0); }
  return (!from || date >= from.getTime()) && (!to || date < to.getTime());
}
/** Which items a decision may touch. Favourites can be kept (a seal: they rest
 * in the «Favoritas» set like anywhere else), postponed or taken out of
 * Favorites, never queued for deletion nor favourited twice. */
function decidable(state: RecordState, action: Action) {
  // Sets, not lists: a selection of thousands from the grid froze the app (2026-12-23).
  const out = new Set([...state.removed, ...state.pending]), favorites = new Set(state.favorites);
  return (id: string) => !out.has(id)
    && (action === 'unfavorite' ? favorites.has(id) : action === 'keep' || action === 'later' || !favorites.has(id));
}
export function decide(state: RecordState, ids: string[], action: Action, now = Date.now(), context?: DecisionContext, batch?: string): RecordState {
  const unique = [...new Set(ids)].filter(decidable(state, action));
  if (!unique.length) return state;
  const marks = { ...state.marks }; const previous: Decision['previous'] = {};
  for (const id of unique) {
    previous[id] = marks[id] ? { ...marks[id] } : null;
    if (action === 'keep') { const level = sealLevel((marks[id]?.level ?? 0) + 1);
      marks[id] = { level, keptAt: now, due: Number.isFinite(DAYS[level - 1]) ? now + DAYS[level - 1] * 86400000 : Number.MAX_SAFE_INTEGER }; }
  }
  const later = state.later ?? [], decided = new Set(unique), place = new Map(later.map((id, i) => [id, i]));
  const wasLater = unique.filter(id => place.has(id));
  const laterAt = Object.fromEntries(wasLater.map(id => [id, place.get(id)!]));
  const rest = later.filter(id => !decided.has(id));
  return { ...state, marks, pending: action === 'discard' ? [...state.pending, ...unique] : state.pending,
    favorites: action === 'favorite' ? [...state.favorites, ...unique] : action === 'unfavorite' ? state.favorites.filter(id => !decided.has(id)) : state.favorites,
    // Postponing again moves it to the very end; any other decision settles it.
    later: action === 'later' ? [...rest, ...unique] : rest,
    history: recent([...state.history, { ids: unique, action, previous, at: now, ...(wasLater.length ? { wasLater, laterAt } : {}), ...(context ? { context: normalizeDecisionContext(context) } : {}), ...(batch ? { batch } : {}) }]) };
}
export type Part = { action: Action; ids: string[] };
/** Several actions decided with one tap, undone with one tap. */
export function decideTogether(state: RecordState, parts: readonly Part[], now = Date.now(), context?: DecisionContext, batch = `${now.toString(36)}-${Math.random().toString(36).slice(2, 8)}`): RecordState {
  return parts.reduce((s, part) => decide(s, part.ids, part.action, now, context, batch), state);
}
/** What one «Deshacer» takes back, oldest first: the last decision, or all of its batch. */
export function lastDecisions(state: Pick<RecordState, 'history'>): Decision[] {
  const last = state.history.at(-1); if (!last) return [];
  if (!last.batch) return [last];
  let from = state.history.length - 1; while (from > 0 && state.history[from - 1].batch === last.batch) from--;
  return state.history.slice(from);
}
export function undo(state: RecordState): RecordState {
  return lastDecisions(state).reduce(s => undoOne(s), state);
}
function undoOne(state: RecordState): RecordState {
  const last = state.history.at(-1); if (!last) return state; const marks = { ...state.marks };
  for (const id of last.ids) { const previous = last.previous[id]; if (previous) marks[id] = previous; else delete marks[id]; }
  const undone = new Set(last.ids);
  const later = (state.later ?? []).filter(id => !undone.has(id));
  // Postponed items go back to the exact place they held (older records without
  // `laterAt` append them, as before).
  for (const id of [...(last.wasLater ?? [])].sort((a, b) => (last.laterAt?.[a] ?? Infinity) - (last.laterAt?.[b] ?? Infinity))) {
    const at = last.laterAt?.[id]; later.splice(typeof at === 'number' ? Math.min(at, later.length) : later.length, 0, id);
  }
  return { ...state, marks, history: state.history.slice(0, -1), pending: last.action === 'discard' ? state.pending.filter(id => !undone.has(id)) : state.pending,
    favorites: last.action === 'favorite' ? state.favorites.filter(id => !undone.has(id)) : last.action === 'unfavorite' ? [...new Set([...state.favorites, ...last.ids])] : state.favorites,
    later };
}
export function restore(state: RecordState, id: string): RecordState {
  return { ...state, pending: state.pending.filter(x => x !== id), history: state.history.map(d => ({ ...d, ids: d.ids.filter(x => x !== id) })).filter(d => d.ids.length > 0) };
}
function hash(id: string, seed: number) { let n = seed | 0; for (const c of id) n = Math.imul(n ^ c.charCodeAt(0), 16777619); return n >>> 0; }
/** «Vídeos pesados»: from this size on (measured, on this phone), heaviest first. */
export const HEAVY_VIDEO = 50_000_000;
/** Quick clean-up set membership (screenshots/recordings, low quality, text,
 * postponed). Vision signals arrive progressively; unanalysed items stay out. */
function isKind(kind: Kind, asset: Asset, later: ReadonlySet<string>, favorites: ReadonlySet<string>, groups?: ReadonlySet<string>): boolean {
  switch (kind) {
    case 'similar': return stackable(asset) && !!groups?.has(asset.group!);
    case 'heavy': return asset.kind === 'video' && (asset.bytes ?? 0) >= HEAVY_VIDEO;
    case 'later': return later.has(asset.id);
    case 'screenshots': return !!asset.screenshot;
    case 'lowQuality': return !!asset.low;
    case 'text': return (asset.text ?? 0) > 0;
    case 'favorites': return favorites.has(asset.id);
  }
}
/** Whether it is of the kinds asked for. */
function kindTest(filter: Filter, state: RecordState, assets: readonly Asset[]) {
  const later = new Set(state.later ?? []), favorites = new Set(state.favorites), kinds = mixed(filter), only = hasKind(filter, 'favorites');
  const groups = kinds.includes('similar') ? liveGroups(assets, state) : undefined, is = (a: Asset) => (kind: Kind) => isKind(kind, a, later, favorites, groups);
  return (a: Asset) => (!only || favorites.has(a.id)) && (!kinds.length || (filter.kindsAll ? kinds.every(is(a)) : kinds.some(is(a))));
}
/** «Duplicadas y parecidas»: groups that still have at least two photos in the library.
 * Photos already deleted or marked for deletion no longer count, so the last one left
 * is not called a duplicate; a kept or favourite sibling does count. */
export function liveGroups(assets: readonly Asset[], state: RecordState): Set<string> {
  const gone = new Set([...state.pending, ...state.removed]), seen = new Set<string>(), live = new Set<string>();
  for (const a of assets) if (stackable(a) && !gone.has(a.id)) { if (seen.has(a.group!)) live.add(a.group!); else seen.add(a.group!); }
  return live;
}
/** The library grid with «Filtros» on: what the active filters select (kind, capture
 * date, quick set, seal), decided or not, so stamps stay visible. Never removed items. */
export function gridMatch(state: RecordState, filter: Filter, now = Date.now(), assets: readonly Asset[] = []) {
  const kind = kindTest(filter, state, assets), about = aboutTest(filter.about), who = whoTest(filter);
  return (a: Asset) => (filter.media === 'all' || filter.media === a.kind) && matchesDate(a.date, filter, now)
    && kind(a) && about(a.about) && who(a) && (filter.seal === 'all' || matchesSeal(state.marks[a.id], filter.seal));
}
/** The pile's membership test, shared by eligible() and the filter counts.
 * Favourites only ever appear in the «Favoritas» set, which shows nothing else. */
function matchesSeal(mark: Mark | undefined, seal: Filter['seal']) {
  if (seal === 'none') return !mark;
  const level = sealLevel(mark?.level ?? 0);
  return seal === 'all' ? level < MAX_SEAL : level === seal;
}
function pileTest(state: RecordState, filter: Filter, now: number, assets: readonly Asset[]) {
  const kind = kindTest(filter, state, assets);
  const favorites = new Set(state.favorites);
  const onlyFavorites = hasKind(filter, 'favorites');
  const excluded = new Set([...state.pending, ...state.removed]);
  const about = aboutTest(filter.about), who = whoTest(filter);
  return (a: Asset) => { const mark = state.marks[a.id]; return !excluded.has(a.id) && favorites.has(a.id) === onlyFavorites
    && (filter.media === 'all' || filter.media === a.kind)
    && matchesDate(a.date, filter, now)
    && kind(a)
    && about(a.about) && who(a)
    && matchesSeal(mark, filter.seal)
    && (filter.includeWaiting || filter.seal !== 'all' || !mark || mark.due <= now); };
}
/** «Favoritas» in the filter sheet: every favourite in the library (Photos'
 * own and those made here) within the media and date filters — the number the
 * person sees in Photos. Unlike the pile, it ignores seals and the wait after
 * «Conservar»: a favourite never stops being one. */
export function favoritesTotal(assets: Asset[], state: RecordState, filter: Filter, now = Date.now()) {
  const favorites = new Set(state.favorites), removed = new Set(state.removed), about = aboutTest(filter.about), who = whoTest(filter);
  let n = 0;
  for (const a of assets) if (favorites.has(a.id) && !removed.has(a.id) && (filter.media === 'all' || filter.media === a.kind) && matchesDate(a.date, filter, now) && about(a.about) && who(a)) n++;
  return n;
}
/** What a post-it in Filtros says about its set: how many files, what they weigh
 * (`unknown` of them not measured, so the weight is «al menos»), how many groups of
 * similar photos. */
/** `freeable`: about what deleting frees when one photo of each group stays (duplicates only):
 * which one stays is the person's choice, so it counts an average one. */
export type SetSummary = { count: number; bytes: number; freeable: number; unknown: number; groups: number; videos: number };
export function setSummary(assets: Asset[], state: RecordState, filter: Filter, now = Date.now()): SetSummary {
  const test = pileTest(state, filter, now, assets);
  const groups = new Map<string, { bytes: number; count: number }>(); let count = 0, bytes = 0, unknown = 0, videos = 0;
  for (const a of assets) {
    if (!test(a)) continue;
    count++; if (a.bytes) bytes += a.bytes; else unknown++;
    if (a.kind === 'video') videos++;
    if (stackable(a)) { const g = groups.get(a.group!) ?? { bytes: 0, count: 0 }; g.bytes += a.bytes ?? 0; g.count++; groups.set(a.group!, g); }
  }
  let kept = 0; for (const g of groups.values()) kept += g.bytes / g.count;
  return { count, bytes, freeable: Math.max(0, bytes - kept), unknown, groups: groups.size, videos };
}
/** The filters differ from the defaults (Modo Geek and «desde esta foto» are not filters).
 * Compared by meaning: a saved filter carries extra keys, so its text always differed. */
export function filterChanged(filter: Filter): boolean {
  const { seal, order, media, includeWaiting, dateRange } = initialFilter;
  return filter.seal !== seal || filter.order !== order || filter.media !== media || !!filter.includeWaiting !== includeWaiting
    || (filter.dateRange ?? 'all') !== dateRange || !!filter.kinds?.length || !!filter.about?.length || !!filter.who?.length;
}
/** How many files a filter puts in the pile, without sorting (filter sheet). */
export function pileCount(assets: Asset[], state: RecordState, filter: Filter, now = Date.now()) {
  const test = pileTest(state, filter, now, assets); let n = 0;
  for (const a of assets) if (test(a)) n++;
  return n;
}
const bySize = (a: Asset, b: Asset, direction: 1 | -1) => {
  const x = a.bytes ?? 0, y = b.bytes ?? 0;
  if (!x || !y) return (x ? 0 : 1) - (y ? 0 : 1); // not measured yet: last
  return (x - y) * direction;
};
/** The canonical sequence: the whole library in the chosen order (stable: ties
 * keep library order). It depends only on the assets, the order and the seed,
 * so it is sorted once and reused while decisions change the record. */
/** A button of the home-screen widget: everything from that stretch of time, whatever was
 * filtered before (only the order and Modo Geek stay). Anything but the four known values is
 * ignored: the request arrives from outside the app. */
export const WIDGET_RANGES = ['1h', '24h', '7d', '30d'] as const;
export type WidgetRange = typeof WIDGET_RANGES[number];
export const widgetRange = (value: unknown): WidgetRange | undefined => WIDGET_RANGES.find(range => range === value);
export const widgetFilter = (current: Filter, dateRange: WidgetRange): Filter => ({ ...initialFilter, order: current.order, geek: current.geek, dateRange });
/** The whole library from the oldest on: what «Revisar en orden desde aquí» shows in Filtros. */
export const timeOrder = (filter: Filter): Filter => ({ ...initialFilter, order: 'oldest', geek: filter.geek });
/** Up to 1.2 the header had a switch that turned the filters off. Whoever left it off would have
 * no way to see why: the same pile, said with an ordinary filter. */
export const withoutSwitch = (filter: Filter): Filter => filter.off && filter.startAt === undefined ? timeOrder(filter) : filter;
/** What the pile actually uses: the chosen filters, or — with the switch off — every
 * item in time order (from `startAt` when set, then wrapping to the older ones). */
export function effectiveFilter(filter: Filter): Filter {
  if (!filter.off) return filter;
  return { ...initialFilter, order: 'oldest', geek: filter.geek, off: true, ...(filter.startAt !== undefined ? { startAt: filter.startAt } : {}), ...(filter.startId ? { startId: filter.startId } : {}) };
}
export function orderAssets(assets: Asset[], order: Order, seed = 1, startAt?: number): Asset[] {
  if (order === 'oldest' && startAt !== undefined) {
    const sorted = [...assets].sort((a, b) => a.date - b.date), from = sorted.findIndex(a => a.date >= startAt);
    return from <= 0 ? sorted : [...sorted.slice(from), ...sorted.slice(0, from)];
  }
  if (order === 'random') {
    const keys = new Map(assets.map(a => [a.id, hash(a.id, seed)]));
    return [...assets].sort((a, b) => keys.get(a.id)! - keys.get(b.id)!);
  }
  return [...assets].sort((a, b) => {
    switch (order) {
      case 'newest': return b.date - a.date;
      case 'largest': return bySize(a, b, -1) || a.date - b.date;
      case 'smallest': return bySize(a, b, 1) || a.date - b.date;
      default: return a.date - b.date;
    }
  });
}
/** The pile from an ordered sequence, in one linear pass: unsealed first, then
 * seal by seal, each in sequence order; «Más tarde» items wait at the end,
 * oldest postponement first, unless the person opened exactly that set. Same
 * result as sorting by (postponed, text, seal, order) — see domain tests. */
export function eligibleFrom(ordered: Asset[], state: RecordState, filter: Filter, now = Date.now()): Asset[] {
  const test = pileTest(state, filter, now, ordered);
  const postponedLast = !hasKind(filter, 'later'), only = mixed(filter).length === 1 ? mixed(filter)[0] : undefined;
  const rank = postponedLast ? new Map((state.later ?? []).map((id, i) => [id, i])) : new Map<string, number>();
  const levels: Asset[][] = []; const waiting: Asset[] = [];
  for (const a of ordered) {
    if (!test(a)) continue;
    if (rank.has(a.id)) { waiting.push(a); continue; }
    // Filters off: plain time order, whatever the seal (user, 2026-11-12).
    const level = filter.off ? 0 : state.marks[a.id]?.level ?? 0;
    (levels[level] ??= []).push(a);
  }
  let head = levels.flatMap(bucket => bucket ?? []);
  // Stable: within the same text score, the seal-then-sequence order stands.
  if (only === 'text') head = head.sort((a, b) => (b.text ?? 0) - (a.text ?? 0));
  if (only === 'heavy') head = head.sort((a, b) => (b.bytes ?? 0) - (a.bytes ?? 0));
  const result = waiting.length ? [...head, ...waiting.sort((a, b) => rank.get(a.id)! - rank.get(b.id)!)] : head;
  // «Revisar en orden desde aquí»: that photo first, sealed or not (never a deleted one).
  const lead = filter.startId && !state.removed.includes(filter.startId) ? ordered.find(a => a.id === filter.startId) : undefined;
  return lead ? [lead, ...result.filter(a => a.id !== lead.id)] : result;
}
export function eligible(assets: Asset[], state: RecordState, filter: Filter, now = Date.now(), seed = 1) {
  return eligibleFrom(orderAssets(assets, filter.order, seed, filter.startAt), state, filter, now);
}
export function nextHand(queue: Asset[], similar: boolean) {
  if (!queue.length) return []; if (!similar || !queue[0].group) return [queue[0]];
  return queue.filter(a => a.group === queue[0].group).slice(0, 7);
}
/** The hand that `first` opens: its similar group (up to 5), leaving out members
 * postponed with «Más tarde» unless the hand itself is a postponed one. Videos
 * are never stacked: a video is always a hand of its own and never joins a
 * group of photos. */
export const stackable = (a: Asset) => !!a.group && a.kind !== 'video';
export function handOf(queue: Asset[], first: Asset, later: readonly string[] = []) {
  return groupOf(queue, first, later).slice(0, HAND);
}
/** At most this many cards on the table. */
export const HAND = 5;
/** The whole group behind that hand, however many there are («Ver juntas»). */
export function groupOf(queue: Asset[], first: Asset, later: readonly string[] = []) {
  if (!stackable(first)) return [first];
  const waiting = new Set(later.includes(first.id) ? [] : later);
  return queue.filter(a => a.group === first.group && stackable(a) && !waiting.has(a.id));
}
export function nextSessionHand(assets: Asset[], state: RecordState, filter: Filter = initialFilter, now = Date.now(), seed = 1): Asset[] {
  const queue = eligible(assets, state, filter, now, seed);
  const first = queue[0];
  if (!first) return [];
  return handOf(queue, first, state.later);
}
export function reviewedCount(assets: Asset[], state: RecordState) {
  const decided = new Set([...Object.keys(state.marks), ...state.pending, ...state.favorites, ...state.removed]);
  return assets.filter(a => decided.has(a.id)).length;
}
export function reconcileLibrary(state: RecordState, fresh: Asset[]): RecordState {
  const present = new Set(fresh.map(a=>a.id));
  // Photos is the truth for what it returns: its favourites (made here or in
  // Photos) join the record, and a returned ID without the flag is no longer one.
  // A formerly deleted ID returned by Photos has been restored by the user.
  const favorites = [...new Set([...state.favorites.filter(id=>!present.has(id)), ...fresh.filter(a=>a.favorite).map(a=>a.id)])];
  return {...state, favorites, removed:state.removed.filter(id=>!present.has(id))};
}
export function libraryFingerprint(assets: Asset[]) {
  let n=2166136261;
  for(const a of [...assets].sort((a,b)=>a.id.localeCompare(b.id))) for(const c of `${a.id}:${a.modified??0}`) n=Math.imul(n^c.charCodeAt(0),16777619);
  return `${assets.length}:${n>>>0}`;
}
export function validateRecordState(value: unknown): RecordState | null {
  if (!value || typeof value !== 'object') return null;
  const input = value as Record<string, unknown>;
  const object = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
  const strings = (v: unknown): v is string[] => Array.isArray(v) && v.every(id => typeof id === 'string' && id.length > 0);
  const mark = (v: unknown): v is Mark => object(v) && Number.isInteger(v.level) && Number(v.level) >= 1 && Number(v.level) <= 8 && typeof v.due === 'number' && Number.isFinite(v.due) && typeof v.keptAt === 'number' && Number.isFinite(v.keptAt);
  if (!object(input.marks) || !Object.values(input.marks).every(mark) || !strings(input.pending)) return null;
  if (input.favorites !== undefined && !strings(input.favorites) || input.removed !== undefined && !strings(input.removed)) return null;
  if (input.later !== undefined && !strings(input.later)) return null;
  const history: Decision[] = [];
  for (const raw of Array.isArray(input.history) ? input.history.slice(-UNDO_LIMIT) : []) {
    if (!object(raw) || !strings(raw.ids) || !ACTIONS.includes(raw.action as Action) || typeof raw.at !== 'number' || !Number.isFinite(raw.at) || !object(raw.previous)) continue;
    if (!Object.values(raw.previous).every(v => v === null || mark(v))) continue;
    const previous: Decision['previous'] = {};
    for (const id of raw.ids) { const old = raw.previous[id]; previous[id] = mark(old) ? migrateMark(old) : null; }
    const laterAt = object(raw.laterAt) ? Object.fromEntries(Object.entries(raw.laterAt).filter(([, v]) => Number.isInteger(v) && Number(v) >= 0)) as Record<string, number> : undefined;
    history.push({ ids: [...new Set(raw.ids)], action: raw.action as Action, at: raw.at, previous,
      ...(strings(raw.wasLater) && raw.wasLater.length ? { wasLater: [...new Set(raw.wasLater)], ...(laterAt && Object.keys(laterAt).length ? { laterAt } : {}) } : {}),
      ...(raw.context ? { context: normalizeDecisionContext(raw.context) } : {}),
      ...(typeof raw.batch === 'string' && raw.batch ? { batch: raw.batch } : {}) });
  }
  return { marks: Object.fromEntries(Object.entries(input.marks).map(([id, value]) => [id, migrateMark(value as Mark)])), pending: [...new Set(input.pending)], favorites: [...new Set(input.favorites as string[] ?? [])], removed: [...new Set(input.removed as string[] ?? [])], history,
    later: [...new Set(input.later as string[] ?? [])] };
}
export function readState(key: string): RecordState {
  try { return validateRecordState(JSON.parse(localStorage.getItem(key) || 'null')) ?? initialState(); }
  catch { return initialState(); }
}
/** What the session counter shows: the files the active filters select (media,
 * capture date, seal), how many of them are already decided and how many remain
 * in the pile. `decidedHere` keeps items decided under a seal filter in scope
 * after their seal changes, so the count never shrinks under the person. */
export function filterScope(assets: Asset[], state: RecordState, filter: Filter, now = Date.now(), decidedHere: ReadonlySet<string> = new Set(), remaining?: number) {
  const removed = new Set(state.removed), favorites = new Set(state.favorites);
  const kind = kindTest(filter, state, assets), about = aboutTest(filter.about), who = whoTest(filter);
  // Favourites count only in their own set (and stay counted once decided here).
  const inScope = assets.filter(a => !removed.has(a.id) && (decidedHere.has(a.id) || favorites.has(a.id) === hasKind(filter, 'favorites'))
    && (filter.media === 'all' || filter.media === a.kind)
    && matchesDate(a.date, filter, now)
    && (decidedHere.has(a.id) || kind(a) && about(a.about) && who(a))
    && (decidedHere.has(a.id) || matchesSeal(state.marks[a.id], filter.seal)));
  const left = remaining ?? eligible(assets, state, filter, now).length;
  return { total: inScope.length, remaining: left, reviewed: Math.max(0, inScope.length - left) };
}
