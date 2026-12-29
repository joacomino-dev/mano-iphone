import { AR_PAIRS, JA_UNITS, PACKS, type Ago, type Pack, type Unit } from './askWords.ts';
import { CONCEPT_IDS, normalizeAbout, type ConceptId } from './concepts.ts';
import { initialFilter, normalizeKinds, type Filter, type Kind, type Order } from './domain.ts';
import type { Lang } from './i18n.ts';

/** «Fotos de hace 5 días donde sale mi perrito» as filters (user, 2026-12-24). Everything here is
 * rules, on the phone, in the seven languages; it never guesses in silence: what it understood
 * becomes filters the person sees and can take off; the rest comes back in `unknown`, and what it
 * understood but no filter can do («sin capturas», a second date) in `cannot`.
 * Dates are kept as they were said (`When`) and counted here, never by a language model. */
export const ASK_LIMIT = 160;
/** A stretch of time by name: a unit back, a date (whole month or year if that is all there is), a
 * day of the week (0 Monday), the last weekend, or some days from a date («Navidad»). */
export type Base = { k: 'ago'; unit: Unit; n: number } | { k: 'date'; y?: number; m?: number; d?: number } | { k: 'weekday'; day: number } | { k: 'weekend' } | { k: 'span'; m: number; d: number; days: number; y?: number };
/** `that`: that stretch. `rolling`: the last N days (or months…) up to today. `older`: before that
 * long ago. `from`, `after`, `before`, `until`: seen from that stretch. */
export type Mode = 'that' | 'rolling' | 'older' | 'from' | 'after' | 'before' | 'until';
export type When = { base: Base; mode: Mode; to?: Base } | { hours: 1 | 24 };
export type Ask = { when?: When; media?: Exclude<Filter['media'], 'all'>; kinds?: Kind[]; kindsAll?: boolean; order?: Order; seal?: 'none'; about: string[]; who?: string[]; whoAny?: boolean; unknown: string[]; cannot: string[] };

/* ---------- Dates ---------- */
const pad = (n: number) => String(n).padStart(2, '0');
const at = (y: number, m: number, d: number) => new Date(y, m - 1, d, 12);
export const isoDay = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
const shift = (date: Date, days: number) => at(date.getFullYear(), date.getMonth() + 1, date.getDate() + days);
const lastOf = (y: number, m: number) => at(y, m + 1, 0).getDate();
/** The same day some months away, or the last one if that month is shorter. */
const monthsAway = (date: Date, months: number) => { const first = at(date.getFullYear(), date.getMonth() + 1 + months, 1); return at(first.getFullYear(), first.getMonth() + 1, Math.min(date.getDate(), lastOf(first.getFullYear(), first.getMonth() + 1))); };
const back = (now: Date, unit: Unit, n: number) => unit === 'day' ? shift(now, -n) : unit === 'week' ? shift(now, -7 * n) : monthsAway(now, unit === 'month' ? -n : -12 * n);
/** First and last day. Without a year, the latest one that is not in the future. */
function stretch(base: Base, now: Date): [Date, Date] {
  const year = now.getFullYear(), monday = shift(now, -((now.getDay() + 6) % 7));
  switch (base.k) {
    case 'ago': {
      const day = back(now, base.unit, base.n);
      if (base.unit === 'day') return [day, day];
      if (base.unit === 'week') { const first = shift(monday, -7 * base.n); return [first, shift(first, 6)]; }
      const y = day.getFullYear(), m = day.getMonth() + 1;
      return base.unit === 'month' ? [at(y, m, 1), at(y, m, lastOf(y, m))] : [at(y, 1, 1), at(y, 12, 31)];
    }
    case 'weekday': { const gone = (now.getDay() + 6) % 7 - base.day; const day = shift(now, -(gone > 0 ? gone : gone + 7)); return [day, day]; }
    case 'weekend': { const saturday = shift(monday, now.getDay() === 0 || now.getDay() === 6 ? 5 : -2); return [saturday, shift(saturday, 1)]; }
    case 'span': { const y = base.y ?? (at(year, base.m, base.d) > now ? year - 1 : year), first = at(y, base.m, base.d); return [first, shift(first, base.days)]; }
    case 'date': {
      if (!base.m) { const y = base.y ?? year; return [at(y, 1, 1), at(y, 12, 31)]; }
      if (!base.d) { const y = base.y ?? (base.m > now.getMonth() + 1 ? year - 1 : year); return [at(y, base.m, 1), at(y, base.m, lastOf(y, base.m))]; }
      const y = base.y ?? (at(year, base.m, base.d) > now ? year - 1 : year), day = at(y, base.m, Math.min(base.d, lastOf(y, base.m)));
      return [day, day];
    }
  }
}
type Range = Pick<Filter, 'dateRange' | 'from' | 'to'>;
const PRESETS: Partial<Record<`${Unit}${number}`, Filter['dateRange']>> = { day1: '24h', day7: '7d', day30: '30d', week1: '7d', month1: '30d', year1: '1y' };
/** What was said, in days. `first` is the oldest photo: where «antes de 2020» starts. */
export function rangeOf(when: When, now: Date, first?: Date): Range {
  if ('hours' in when) return { dateRange: when.hours === 1 ? '1h' : '24h' };
  const today = at(now.getFullYear(), now.getMonth() + 1, now.getDate()), oldest = first ?? at(2000, 1, 1);
  const custom = (from: Date, to: Date): Range => { const [a, b] = from <= to ? [from, to] : [to, from]; return { dateRange: 'custom', from: isoDay(a), to: isoDay(b) }; };
  const { base, mode } = when;
  if (when.to) {
    // «Del 28 de diciembre al 3 de enero»: the end follows the start; «entre marzo y mayo de 2024»: one year for both.
    const end = when.to, start: Base = base.k === 'date' && end.k === 'date' && base.y === undefined && end.y !== undefined ? { ...base, y: end.y } : base;
    const [a] = stretch(start, today); let [, b] = stretch(end, today);
    if (end.k === 'date' && end.y === undefined && end.m) { b = stretch({ ...end, y: a.getFullYear() }, today)[1]; if (b < a) b = stretch({ ...end, y: a.getFullYear() + 1 }, today)[1]; }
    return custom(a, b);
  }
  if (base.k === 'ago' && mode === 'rolling') { const preset = PRESETS[`${base.unit}${base.n}`]; return preset ? { dateRange: preset } : custom(back(today, base.unit, base.n), today); }
  if (base.k === 'ago' && mode === 'older') return custom(oldest, back(today, base.unit, base.n));
  const [a, b] = stretch(base, today);
  switch (mode) {
    case 'from': return custom(a, today);
    case 'after': return custom(shift(b, 1), today);
    case 'before': return custom(oldest, shift(a, -1));
    case 'until': return custom(oldest, b);
    default: return custom(a, b);
  }
}
/** «Ese día» or «desde ese día»: the other reading, when the phrase has two. */
export function otherReading(when?: When): Extract<When, { base: Base }> | undefined {
  if (!when || 'hours' in when || when.to) return undefined;
  if (when.mode === 'that') return when.base.k === 'ago' && when.base.n === 0 ? undefined : { ...when, mode: 'from' };
  return when.mode === 'rolling' || when.mode === 'from' ? { ...when, mode: 'that' } : undefined;
}

/* ---------- Words ---------- */
/** The text without accents, capitals or punctuation, and where each letter came from. */
function plain(text: string): { s: string; from: number[] } {
  let s = ''; const from: number[] = [];
  let i = 0;
  for (const letter of text) {
    const kana = /[\u3040-\u30ff]/.test(letter), clean = letter.normalize('NFKC').toLowerCase();
    let out = kana ? clean : clean.normalize('NFD').replace(/\p{M}|\u0640/gu, '');
    out = out.replace(/ß/g, 'ss').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/[٠-٩]/g, d => String(d.charCodeAt(0) - 0x660));
    if (!/[\p{L}\p{N}]/u.test(out)) out = /[/.\-〜~]/.test(out) ? out[0] : out ? ' ' : '';
    for (const c of out) { s += c; from.push(i); }
    i += letter.length;
  }
  // Marks between numbers are part of a date; anywhere else they separate words.
  s = s.replace(/[/.\-〜~]/g, (c, k: number) => /\d/.test(s[k - 1] ?? '') && /[\d ]/.test(s[k + 1] ?? '') || /[〜~]/.test(c) || s[k - 1] === ' ' && s[k + 1] === ' ' && c === '-' ? c : ' ');
  return { s, from };
}
/** `a|b(c|d)` into `a` and `b(c|d)`. */
function options(source: string): string[] {
  const out: string[] = []; let depth = 0, one = '';
  for (const c of source) { if (c === '|' && !depth) { out.push(one); one = ''; continue; } if (c === '(') depth++; if (c === ')') depth--; one += c; }
  return [...out, one].filter(Boolean);
}
type Slot = 'N' | 'U' | 'M' | 'D' | 'Y' | 'd';
type Words = {
  re: (source: string, kind?: 'word' | 'short') => { re: RegExp; slots: Slot[] };
  number: (text: string) => number; unit: (text: string) => Unit; month: (text: string) => number; weekday: (text: string) => number;
};
const built = new Map<Lang, Words>();
function words(lang: Lang): Words {
  const old = built.get(lang); if (old) return old;
  const pack = PACKS[lang], spaced = lang !== 'ja', cache = new Map<string, { re: RegExp; slots: Slot[] }>();
  const numbers = Object.keys(pack.numbers).sort((a, b) => b.length - a.length).join('|');
  const units = (Object.keys(pack.units) as Unit[]).map(u => [u, new RegExp(`^(?:${pack.units[u]})$`, 'u')] as const);
  const full = pack.months.join('|'), short = pack.months.map(m => { const name = options(m)[0].replace(/\?/g, ''); return `${name.slice(0, 4)}\\.?|${name.slice(0, 3)}\\.?`; });
  const months = pack.months.map((m, i) => new RegExp(`^(?:${m}|${short[i]})$`, 'u'));
  const weekdays = pack.weekdays.map(d => new RegExp(`^(?:${d})$`, 'u'));
  const slot: Record<Slot, (short: boolean) => string> = {
    N: () => `(\\d{1,3}|${numbers})`, U: () => `(${Object.values(pack.units).join('|')})`, D: () => `(${pack.weekdays.join('|')})`, Y: () => '((?:19|20)\\d\\d)', d: () => '(\\d{1,2})',
    M: s => lang === 'ja' ? '(\\d{1,2})月' : s && lang !== 'ar' ? `(${full}|${short.join('|')})` : `(${full})`,
  };
  // Arabic words carry «and», «in», «the» in front and «my» behind; German ones, «…fotos».
  const before = spaced ? '(?<![\\p{L}\\p{N}])' : '(?<!\\d)', after = spaced ? '(?![\\p{L}\\p{N}])' : '';
  const lead = lang === 'ar' ? '(?:[وفبلك]{0,2}(?:ال|لل)?)' : '', tail = lang === 'ar' ? '(?:ي|ها|ه|نا|ك|هم)?' : lang === 'de' ? '(?:fotos?|bilder[ns]?|bild|videos?)?' : '';
  const value: Words = {
    re: (source, kind) => {
      const key = `${kind}:${source}`, known = cache.get(key); if (known) return known;
      const slots: Slot[] = [];
      // «My cat» in Arabic changes the last letter of «cat».
      const same = lang === 'ar' ? source.replace(/ئ/g, 'ي').replace(/ؤ/g, 'و') : source;
      const mine = lang === 'ar' && kind === 'word' ? same.replace(/ه(?=\||\)|$)/g, '(?:ه|ت(?=ي|ها|نا|ك|هم))') : same;
      const body = mine.replace(/\{([NUMDYd])\}/g, (_, k: Slot) => { slots.push(k); return slot[k](kind === 'short'); });
      const made = { re: new RegExp(`${before}${kind === 'word' ? lead : lang === 'ar' ? '[وف]?' : ''}(?:${body})${kind === 'word' ? tail : ''}${after}`, 'gu'), slots };
      cache.set(key, made); return made;
    },
    number: text => /^\d+$/.test(text) ? Number(text) : pack.numbers[text] ?? 1,
    unit: text => units.find(([, re]) => re.test(text))?.[0] ?? 'day',
    month: text => /^\d+$/.test(text) ? Number(text) : months.findIndex(re => re.test(text)) + 1,
    weekday: text => weekdays.findIndex(re => re.test(text)),
  };
  built.set(lang, value); return value;
}

/** «Navidad», «Halloween»… as days, in every language. */
const FEASTS: Record<Lang, [string, number, number, number][]> = {
  es: [['(?:la )?(?:ultima |pasada )?navidad(?:es)?(?: pasada)?|nochebuena', 12, 24, 1], ['(?:ultima )?nochevieja|(?:ultimo )?(?:ano nuevo|fin de ano)', 12, 31, 1], ['halloween', 10, 31, 0], ['san valentin', 2, 14, 0]],
  en: [['(?:last )?(?:christmas(?: eve| day)?|xmas)', 12, 24, 1], ['new years?(?: s)?(?: eve| day)?', 12, 31, 1], ['halloween', 10, 31, 0], ['valentines?(?: s)?(?: day)?', 2, 14, 0]],
  fr: [['noel', 12, 24, 1], ['nouvel an|saint sylvestre', 12, 31, 1], ['halloween', 10, 31, 0], ['saint valentin', 2, 14, 0]],
  de: [['weihnachten|heiligabend', 12, 24, 2], ['silvester|neujahr', 12, 31, 1], ['halloween', 10, 31, 0], ['valentinstag', 2, 14, 0]],
  it: [['natale|vigilia', 12, 24, 1], ['capodanno', 12, 31, 1], ['halloween', 10, 31, 0], ['san valentino', 2, 14, 0]],
  ar: [['عيد الميلاد|الكريسماس', 12, 24, 1], ['راس السنه', 12, 31, 1], ['الهالوين', 10, 31, 0], ['عيد الحب', 2, 14, 0]],
  ja: [['クリスマス', 12, 24, 1], ['大晦日|お正月|正月|元日', 12, 31, 3], ['ハロウィン', 10, 31, 0], ['バレンタイン', 2, 14, 0]],
};
const DONE = '\u0001', TIME = '\u0002', PHOTOS = /(?:fotos?|photos?|pics?|pictures?|images?|imagenes|bilder|foto|صور|写真)/;
/** One right after the other: two months, two years, two days. */
const follows = (a: Base, b: Base) => { const now = new Date(), [, end] = stretch(a, now), [start] = stretch(b, now); return isoDay(shift(end, 1)) === isoDay(start) || isoDay(shift(stretch(b, now)[1], 1)) === isoDay(stretch(a, now)[0]); };
const AGO: Record<Ago, Mode> = { that: 'that', since: 'rolling', older: 'older' };

/** What the phrase asks for, by the rules of one language. */
export function ask(text: string, lang: Lang): Ask {
  const input = text.slice(0, ASK_LIMIT), { s: start, from } = plain(input), pack: Pack = PACKS[lang], w = words(lang), spaced = lang !== 'ja';
  let s = start;
  const out: Ask = { about: [], unknown: [], cannot: [] }, refused: [number, number][] = [];
  /** Finds, asks `use` whether it takes it, and marks what was taken. */
  const take = (source: string, use: (found: { groups: string[]; slots: Slot[]; start: number; end: number }) => boolean | void, kind?: 'word' | 'short', mark = DONE) => {
    if (!source) return; const { re, slots } = w.re(source, kind);
    s = s.replace(re, (match: string, ...rest: unknown[]) => {
      if (!match) return match;
      const start = rest.find(x => typeof x === 'number') as number, groups = rest.slice(0, slots.length).map(g => g as string ?? '');
      return use({ groups, slots, start, end: start + match.length }) === false ? match : mark.repeat(match.length);
    });
  };
  const erase = (a: number, b: number) => { s = s.slice(0, a) + DONE.repeat(Math.max(0, b - a)) + s.slice(b); };
  const small = `(?:${pack.stop})`;

  // The things that carry a word of a date in their name go first («árbol de Navidad»).
  type Seen = { ids: ConceptId[]; not: boolean; start: number; end: number };
  const seen: Seen[] = [];
  /** «Sin», «no salga»… right before it (right after, in Japanese). */
  const refusal = (a: number, b: number): [number, number] | null => {
    if (!spaced) { const m = new RegExp(`^(?:${pack.not})`, 'u').exec(s.slice(b)); return m ? [b, b + m[0].length] : null; }
    const m = new RegExp(`(?<![\\p{L}\\p{N}])(?:${pack.not})(?: ${small}){0,2} *$`, 'u').exec(s.slice(0, a)); return m ? [m.index, a] : null;
  };
  const refusals: [number, number][] = [];
  const concept = (id: ConceptId, source: string) => take(source, ({ start, end }) => { const no = refusal(start, end); if (no) refusals.push(no); seen.push({ ids: [id], not: !!no, start, end }); }, 'word');
  take(pack.unsealed, () => { out.seal = 'none'; });
  if (pack.concepts.christmas) concept('christmas', pack.concepts.christmas);

  /* Time: every expression becomes a stretch, then the words around it say how it is meant. */
  type Atom = { start: number; end: number; when: When };
  const atoms: Atom[] = [];
  const time = (source: string, make: (groups: string[], slots: Slot[], start: number, end: number) => When | null, kind?: 'short') =>
    take(source, ({ groups, slots, start, end }) => { const when = make(groups, slots, start, end); if (!when) return false; atoms.push({ start, end, when }); }, kind, TIME);
  time(pack.hour, () => ({ hours: 1 })); time(pack.day24, () => ({ hours: 24 }));
  time(pack.weekend, () => ({ base: { k: 'weekend' }, mode: 'that' }));
  for (const [pattern, m, d, days] of FEASTS[lang]) time(spaced ? `(?:${pattern})(?: del?| of| de)? ?{Y}?` : `(?:{Y}年の?)?(?:${pattern})`, ([y]) => ({ base: { k: 'span', m, d, days, ...(y ? { y: Number(y) } : {}) }, mode: 'that' }));
  if (lang === 'ja') for (const [pattern, unit, n] of JA_UNITS) time(pattern, () => ({ base: { k: 'ago', unit, n }, mode: 'that' }));
  if (lang === 'ar') for (const [pair, unit] of AR_PAIRS) { time(`(?:قبل|من|منذ) (?:${pair})`, () => ({ base: { k: 'ago', unit, n: 2 }, mode: 'that' })); time(`اخر (?:${pair})`, () => ({ base: { k: 'ago', unit, n: 2 }, mode: 'rolling' })); }
  for (const [pattern, n] of pack.days) time(pattern, () => ({ base: { k: 'ago', unit: 'day', n }, mode: 'that' }));
  for (const [pattern, mode] of pack.ago) time(pattern, (groups, slots) => {
    const n = slots.includes('N') ? w.number(groups[slots.indexOf('N')]) : 1, unit = w.unit(groups[slots.indexOf('U')]);
    return n > 0 && n < 400 ? { base: { k: 'ago', unit, n }, mode: AGO[mode] } : null;
  });
  for (const pattern of pack.current) time(pattern, ([unit]) => ({ base: { k: 'ago', unit: w.unit(unit), n: 0 }, mode: 'that' }));
  // 2025-12-19, 19/12/2025, 19.12.25: the day first, except in English and Japanese.
  const valid = (y: number | undefined, m: number, d: number): When | null => m >= 1 && m <= 12 && d >= 1 && d <= lastOf(y ?? 2024, m) ? { base: { k: 'date', ...(y ? { y } : {}), m, d }, mode: 'that' } : null;
  s = s.replace(/(?<!\d)(?:((?:19|20)\d\d)[-/.](\d{1,2})[-/.](\d{1,2})|(\d{1,2})[-/.](\d{1,2})(?:[-/.]((?:19|20)?\d\d))?)(?!\d)/g, (match, y1, m1, d1, a, b, y2, start: number) => {
    let when: When | null;
    if (y1) when = valid(Number(y1), Number(m1), Number(d1));
    else { const y = y2 ? Number(y2) < 100 ? 2000 + Number(y2) : Number(y2) : undefined, monthFirst = lang === 'en' || lang === 'ja'; when = monthFirst ? valid(y, Number(a), Number(b)) ?? valid(y, Number(b), Number(a)) : valid(y, Number(b), Number(a)) ?? valid(y, Number(a), Number(b)); }
    if (!when) return match; atoms.push({ start, end: start + match.length, when }); return TIME.repeat(match.length);
  });
  for (const [pattern] of pack.dates) time(pattern, (groups, slots, start) => {
    const all = (k: Slot) => slots.flatMap((slot, i) => slot === k && groups[i] ? [k === 'M' ? w.month(groups[i]) : Number(groups[i])] : []);
    const [y] = all('Y'), [m, m2 = m] = all('M'), [d, d2] = all('d');
    if (m === undefined && y === undefined) return null;
    // «May» and «march» are also words: alone they need a hint.
    if (lang === 'en' && d === undefined && y === undefined && (m === 3 || m === 5) && !/(?:in|from|of|since|until|till|before|after|last|this|between|and|to) $/.test(s.slice(0, start))) return null;
    if (m !== undefined && (m < 1 || m > 12)) return null;
    if (d !== undefined && !valid(y, m!, d) || d2 !== undefined && !valid(y, m2!, d2)) return null;
    const base: Base = { k: 'date', ...(y ? { y } : {}), ...(m ? { m } : {}), ...(d ? { d } : {}) };
    return d2 !== undefined ? { base, mode: 'that', to: { ...base, m: m2, d: d2 } } : { base, mode: 'that' };
    // Short names only beside a day: «mar» alone is the sea, not March.
  }, pattern.includes('{d}') ? 'short' : undefined);
  time(pack.weekday, ([day]) => ({ base: { k: 'weekday', day: w.weekday(day) }, mode: 'that' }));
  atoms.sort((a, b) => a.start - b.start);
  if (atoms.length) {
    const [one, two] = atoms, plainWhen = (a?: Atom) => a && 'base' in a.when && !a.when.to && a.when.mode === 'that' ? a.when : undefined;
    const lead = (list: string, a: number) => list ? new RegExp(`${spaced ? '(?<![\\p{L}\\p{N}])' : ''}(?:${list})(?: (?:el|la|los|las|dia|le|les|the|il|lo|der|die|das|dem|den|dernier|al))* *$`, 'u').exec(s.slice(0, a)) : null;
    let used = 1; const a = plainWhen(one), b = plainWhen(two), no = refusal(one.start, one.end);
    const link = b && new RegExp(`^ *(${pack.and}|${pack.or})(?: (?:el|la|le|the|il|dem|den))? *$`, 'u').exec(s.slice(one.end, two.start)), between = link && a ? lead(pack.between, one.start) : null;
    // «Enero y febrero» is a stretch; «enero y marzo» is not, unless it says «entre» or «de… a».
    const listed = link && new RegExp(`^(?:y|e|and|et|und|و|と|や|${pack.or})(?= |$)`, 'u').test(link[1]) && !/^(?:entre|between|zwischen|tra|fra|بين)/.test(between?.[0] ?? '');
    if (no) { refused.push([no[0], Math.max(no[1], one.end)]); erase(no[0], no[1]); }
    else if (a && b && link && (!listed || follows(a.base, b.base))) {
      out.when = { base: a.base, mode: 'that', to: b.base }; used = 2; erase(one.end, two.start); if (between) erase(between.index, one.start);
      if (!spaced) { const end = /^(?:まで)?(?:の間)?/u.exec(s.slice(two.end))![0].length; erase(two.end, two.end + end); }
    } else {
      out.when = one.when;
      if (a) for (const [list, mode] of [[pack.after, 'after'], [pack.before, 'before'], [pack.until, 'until'], [pack.since, 'from']] as const) {
        const m = spaced ? lead(list, one.start) : new RegExp(`^(?:${list})`, 'u').exec(s.slice(one.end));
        if (!m) continue;
        // «De agosto» in Italian and Arabic is only «of»: a month or a year alone is itself.
        if (mode === 'from' && /^(?:da|dal|dalla|من)$/.test(m[0].trim()) && a.base.k === 'date' && !a.base.d) continue;
        out.when = { base: a.base, mode }; if (spaced) erase(m.index, one.start); else erase(one.end, one.end + m[0].length); break;
      } else if ('base' in one.when && one.when.to) { const m = lead(pack.between, one.start); if (m) erase(m.index, one.start); }
    }
    // One date at a time: the others are said, not lost.
    for (const extra of atoms.slice(used)) refused.push([extra.start, extra.end]);
  }

  /* Kinds of file, quick sets and order. */
  const kinds: { kind: Kind; start: number; end: number }[] = [];
  take(pack.heavy, ({ start, end }) => { kinds.push({ kind: 'heavy', start, end }); });
  for (const [kind, source] of Object.entries(pack.smart) as [Kind, string][]) take(source, ({ start, end }) => {
    // None can be left out: what does not fit is said.
    const no = refusal(start, end); if (no) refused.push([no[0], Math.max(end, no[1])]); else kinds.push({ kind, start, end });
  }, 'word');
  if (kinds.length) {
    kinds.sort((a, b) => a.start - b.start); out.kinds = normalizeKinds(kinds.map(one => one.kind));
    // «Capturas borrosas» are both things at once; «capturas y borrosas» or «capturas, borrosas», either.
    const joint = new RegExp(spaced ? `(?<![\\p{L}\\p{N}])(?:${pack.and}|${pack.or})(?![\\p{L}\\p{N}])` : `(?:${pack.and}|${pack.or})`, 'u');
    if (out.kinds.length > 1 && kinds.slice(1).every((one, i) => { const last = kinds[i]; return one.kind === last.kind || !joint.test(s.slice(last.end, one.start)) && !/[,;、،/+]/.test(input.slice(from[last.end - 1] + 1, from[one.start])); })) out.kindsAll = true;
  }
  take(pack.only, ({ end }) => /[\p{L}\p{N}\u0001\u0002]/u.test(s.slice(end)) ? false : void (out.media = 'photo'));
  take(pack.media.live, () => { out.media = 'live'; });
  // «Fotos y vídeos» is everything.
  const both = new RegExp(`${PHOTOS.source} *(?:${pack.and}|${pack.or}) *$`, 'u'), bothAfter = new RegExp(`^ *(?:${pack.and}|${pack.or}) *(?:las |los |the |les |die |le )?${PHOTOS.source}`, 'u');
  take(pack.media.video, ({ start, end }) => { const no = refusal(start, end); if (no) refusals.push(no); if (no) out.media = 'photo'; else if (!both.test(s.slice(0, start)) && !bothAfter.test(s.slice(end))) out.media = 'video'; });
  for (const [order, source] of Object.entries(pack.order) as [Order, string][]) take(source, () => { out.order ??= order; }, spaced ? undefined : 'word');

  /* What is in the photo: names of several words first, then the longest. */
  const list = (Object.entries(pack.concepts) as [ConceptId, string][]).filter(([id]) => id !== 'christmas').flatMap(([id, source]) => options(source).map(one => [id, one] as const));
  const weight = (one: string) => (one.includes(' ') ? 1000 : 0) + one.length;
  for (const [id, one] of list.sort((a, b) => weight(b[1]) - weight(a[1]))) concept(id, lang === 'ja' && one === '本' ? '(?<!日)本' : one);
  for (const [a, b] of refusals) erase(a, b);
  seen.sort((a, b) => a.start - b.start);
  const near = new RegExp(`^[ ${DONE}]*(?:(?:${small}) )*(?:${pack.or})(?: (?:${small}))*[ ${DONE}]*$`, 'u'), joined: Seen[] = [];
  for (const one of seen) {
    const last = joined.at(-1), between = last && s.slice(last.end, one.start);
    if (last && !last.not && !one.not && near.test(between!)) { last.ids = [...new Set([...last.ids, ...one.ids])]; erase(last.end, one.start); last.end = one.end; } else joined.push({ ...one });
  }
  const rank = (id: ConceptId) => CONCEPT_IDS.indexOf(id);
  out.about = normalizeAbout(joined.map(one => `${one.not ? '!' : ''}${[...one.ids].sort((a, b) => rank(a) - rank(b)).join('|')}`));

  /* Whatever is left and is not a small word was not understood. */
  s = s.replace(spaced ? new RegExp(`(?<![\\p{L}\\p{N}])${lang === 'ar' ? '[وفبل]?' : ''}(?:${pack.stop}|${pack.and}|${pack.or}|${pack.not})(?![\\p{L}\\p{N}])`, 'gu') : new RegExp(options(pack.stop).sort((a, b) => b.length - a.length).join('|'), 'gu'), m => ' '.repeat(m.length));
  const rest = [...s.matchAll(spaced ? /[\p{L}\p{N}]+(?: +[\p{L}\p{N}]+)*/gu : /[\p{L}\p{N}ー]+/gu)].map(m => [m.index, m.index + m[0].trimEnd().length] as [number, number]);
  const said = (list: [number, number][]) => list.sort((a, b) => a[0] - b[0]).map(([a, b]) => input.slice(from[a], (from[b - 1] ?? input.length - 1) + 1).trim()).filter(Boolean);
  out.unknown = said(rest); out.cannot = said(refused);
  return out;
}

const size = (a: Ask) => a.unknown.join(' ').length;
const got = (a: Ask) => !!(a.when || a.media || a.kinds?.length || a.order || a.seal || a.about.length || a.who?.length);
/** People of «Personas» named in a phrase, and the phrase without them. The first name is enough when it is
 * only one person's. A name that is also a date («Abril») stays a date, and «sin Ana» is not a filter there is. */
export type Named = { id: string; name: string };
export function namesIn(text: string, people: readonly Named[], lang: Lang): { rest: string; who: string[]; any?: boolean } {
  const who: string[] = [], spots: [number, number][] = [], whole = plain(text); let rest = text;
  const firsts = people.map(one => plain(one.name.trim().split(/\s+/)[0]).s.trim());
  const calls = people.flatMap((one, i) => { const whole = plain(one.name).s.trim(); return [[one.id, whole] as const, ...(firsts[i] !== whole && firsts.filter(other => other === firsts[i]).length === 1 ? [[one.id, firsts[i]] as const] : [])]; })
    .filter(([, name]) => name.length > 1 && !ask(name, lang).when).sort((a, b) => b[1].length - a[1].length);
  for (const [id, name] of calls) {
    const { s, from } = plain(rest), spaced = !/[\u3040-\u30ff\u4e00-\u9fff]/.test(name), safe = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const m = new RegExp(spaced ? `(?<![\\p{L}\\p{N}])${safe}(?: s(?![\\p{L}\\p{N}]))?(?![\\p{L}\\p{N}])` : `${safe}(?:さん|ちゃん|くん|君)?`, 'u').exec(s); if (!m) continue;
    if (spaced && new RegExp(`(?<![\\p{L}\\p{N}])(?:${PACKS[lang].not}) *$`, 'u').test(s.slice(0, m.index))) continue;
    if (!who.includes(id)) { who.push(id); const at = new RegExp(spaced ? `(?<![\\p{L}\\p{N}])${safe}(?![\\p{L}\\p{N}])` : safe, 'u').exec(whole.s); if (at) spots.push([at.index, at.index + at[0].length]); }
    const a = from[m.index], b = from[m.index + m[0].length] ?? rest.length; rest = `${rest.slice(0, a)} ${rest.slice(b)}`;
  }
  // «Ana o Luis» is either; «Ana y Luis», both in the same photo.
  spots.sort((a, b) => a[0] - b[0]);
  const any = spots.length > 1 && spots.slice(1).some(([start], i) => new RegExp(`(?:^|[^\\p{L}\\p{N}])(?:${PACKS[lang].or})(?:[^\\p{L}\\p{N}]|$)`, 'u').test(whole.s.slice(spots[i][1], start)));
  return { rest: who.length ? rest.replace(/ {2,}/g, ' ').trim() : text, who, ...(any ? { any } : {}) };
}
/** In the app's language, or in another one if that one understands it better. */
export function understand(text: string, lang: Lang, people: readonly Named[] = []): Ask {
  if (people.length) { const { rest, who, any } = namesIn(text, people, lang); if (who.length) return { ...understand(rest, lang), who, ...(any ? { whoAny: true } : {}) }; }
  const first = ask(text, lang); if (!first.unknown.length) return first;
  let best = first;
  for (const other of Object.keys(PACKS) as Lang[]) if (other !== lang) { const try_ = ask(text, other); if (got(try_) && size(try_) < size(best) * .6) best = try_; }
  return best;
}
export const askedFor = got;
/** The words of a language take a moment to get ready the first time (about a fifth of a second):
 * done one at a time while the person is still looking, so typing never waits. */
export function warmAsk(lang: Lang, wait: (run: () => void) => void) {
  const order = [lang, ...(Object.keys(PACKS) as Lang[]).filter(other => other !== lang)];
  const next = () => { const one = order.shift(); if (!one) return; ask('.', one); wait(next); };
  wait(next);
}

/** The phrase as the whole filter: nothing from before stays unsaid. Only Modo Geek is kept. */
export function askFilter(asked: Ask, now: Date, first?: Date, geek?: boolean): Filter {
  return { ...initialFilter, ...(geek ? { geek } : {}), ...(asked.when ? rangeOf(asked.when, now, first) : {}), ...(asked.media ? { media: asked.media } : {}), ...(asked.kinds?.length ? { kinds: asked.kinds, ...(asked.kindsAll ? { kindsAll: true } : {}) } : {}),
    ...(asked.order ? { order: asked.order } : {}), ...(asked.seal ? { seal: asked.seal } : {}), ...(asked.about.length ? { about: asked.about } : {}), ...(asked.who?.length ? { who: asked.who, ...(asked.whoAny ? { whoAny: true } : {}) } : {}) };
}
