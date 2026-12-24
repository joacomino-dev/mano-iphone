import type { Ask, Base, Mode, When } from './ask.ts';
import type { Unit } from './askWords.ts';
import { CONCEPT_IDS, type ConceptId } from './concepts.ts';
import type { Order, Smart } from './domain.ts';

/** Apple's language model, on the phone (AskModel.swift; iOS 26 with Apple Intelligence), for the
 * words the rules left over: «nevó», «mi nene». It is asked only when something is left, it answers
 * with fields of a fixed shape, and it never counts a date: «hace 5 días» comes back as day, 5,
 * that day. Whatever the rules understood stays; it can only add, and what it adds is a chip too. */
export const MODEL_WAIT_MS = 5000;
/** The words Swift may answer with; tests/ask-model.test.mjs keeps both lists the same. */
export const READING = {
  when: ['none', 'ago', 'last', 'date', 'since', 'before', 'after'], unit: ['none', 'day', 'week', 'month', 'year'],
  kind: ['any', 'video', 'live'], quick: ['none', 'similar', 'heavy', 'lowQuality', 'text', 'screenshots', 'later', 'favorites'], order: ['none', 'oldest', 'newest', 'largest', 'smallest'],
} as const;
const one = <T extends string>(list: readonly T[], value: unknown): T | undefined => list.find(x => x === value);
const whole = (value: unknown, min: number, max: number) => Number.isInteger(value) && Number(value) >= min && Number(value) <= max ? Number(value) : 0;
const NOTHING = (): Ask => ({ about: [], unknown: [], cannot: [] });

/** The model's answer, checked field by field: anything out of its place is ignored. */
export function fromReading(value: unknown, phrase: string): Ask {
  const raw = value && typeof value === 'object' ? value as Record<string, unknown> : {}, out = NOTHING();
  const kind = one(READING.when, raw.when) ?? 'none', unit = one(READING.unit, raw.unit) ?? 'none', n = whole(raw.amount, 0, 400);
  const y = whole(raw.year, 1990, 2100), m = whole(raw.month, 1, 12), d = whole(raw.day, 1, 31);
  if ((kind === 'ago' || kind === 'last') && unit !== 'none' && (n || kind === 'ago')) out.when = { base: { k: 'ago', unit: unit as Unit, n }, mode: kind === 'ago' ? 'that' : 'rolling' };
  else if (kind !== 'none' && kind !== 'last' && (y || m)) {
    // A day needs its month, and a month that has it.
    const base: Base = { k: 'date', ...(y ? { y } : {}), ...(m ? { m } : {}), ...(m && d && d <= new Date(y || 2024, m, 0).getDate() ? { d } : {}) };
    const mode: Record<string, Mode> = { date: 'that', since: 'from', before: 'before', after: 'after' };
    out.when = { base, mode: mode[kind] ?? 'that' } as When;
  }
  const media = one(READING.kind, raw.kind); if (media && media !== 'any') out.media = media;
  const quick = one(READING.quick, raw.quick); if (quick && quick !== 'none') out.smart = quick as Exclude<Smart, 'all'>;
  const order = one(READING.order, raw.order); if (order && order !== 'none') out.order = order as Order;
  const ids = (list: unknown) => Array.isArray(list) ? [...new Set(list.filter((id): id is ConceptId => CONCEPT_IDS.includes(id as ConceptId)))] : [];
  const without = ids(raw.without);
  out.about = [...ids(raw.visible).filter(id => !without.includes(id)), ...without.map(id => `!${id}`)].slice(0, 4);
  // Only words that are really in the phrase.
  const said = phrase.toLowerCase();
  out.unknown = Array.isArray(raw.leftover) ? [...new Set(raw.leftover.filter((w): w is string => typeof w === 'string' && w.trim().length > 1 && said.includes(w.trim().toLowerCase())).map(w => w.trim()))] : [];
  return out;
}

/** The rules' reading with what the model adds. With nothing to add, nothing changes. */
export function complete(rules: Ask, model: Ask): Ask {
  // One leftover word cannot become five filters: that would be guessing.
  let room = rules.unknown.join(' ').split(/\s+/).filter(Boolean).length;
  const next: Ask = { ...rules, about: [...rules.about] }, named = new Set(rules.about.flatMap(a => a.replace('!', '').split('|')));
  const add = (take: () => void) => { if (room > 0) { take(); room--; } };
  if (!rules.when && model.when) add(() => { next.when = model.when; });
  for (const id of model.about) if (!named.has(id.replace('!', ''))) add(() => next.about.push(id));
  if (!rules.media && model.media) add(() => { next.media = model.media; });
  if (!rules.smart && model.smart) add(() => { next.smart = model.smart; });
  if (!rules.order && model.order) add(() => { next.order = model.order; });
  const same = next.when === rules.when && next.media === rules.media && next.smart === rules.smart && next.order === rules.order && next.about.length === rules.about.length;
  return same ? rules : { ...next, unknown: model.unknown };
}
