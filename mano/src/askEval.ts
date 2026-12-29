import { rangeOf, understand, type Ask } from './ask.ts';
import { complete, fromReading } from './askModel.ts';
import { CONCEPT_IDS } from './concepts.ts';
import type { Lang } from './i18n.ts';

/** How often phrases are understood, on this phone, with Apple's model: the tests cannot say it,
 * the model only exists on an iPhone. Development builds only (Ajustes › Modo developer). */
export type Phrase = { lang: Lang; phrase: string; means: string };
/** The dates in the phrases are counted from here: Thursday 24 December 2026, first photo in 2010. */
export const EVAL_NOW = new Date(2026, 11, 24, 12), EVAL_FIRST = new Date(2010, 5, 15, 12);
const tidy = (parts: string[]) => parts.map(p => p.startsWith('#') && p.includes('|') ? `#${CONCEPT_IDS.filter(id => p.slice(1).split('|').includes(id)).join('|')}` : p).sort().join(' ');
/** What a phrase was understood as, written like tests/fixtures/phrases.txt. */
export function meaning(asked: Ask): string {
  const range = asked.when ? rangeOf(asked.when, EVAL_NOW, EVAL_FIRST) : {};
  return tidy([range.dateRange === 'custom' ? `${range.from}..${range.to}` : range.dateRange, asked.media && `m:${asked.media}`, asked.kinds?.length && `s:${asked.kinds.join(asked.kindsAll ? '+' : '|')}`, asked.order && `o:${asked.order}`, asked.seal && `seal:${asked.seal}`,
    ...asked.about.map(a => `#${a}`), ...asked.unknown.map(u => `?${u.toLowerCase()}`), ...asked.cannot.map(u => `~${u.toLowerCase()}`)].filter((p): p is string => !!p)) || '-';
}
export function readPhrases(text: string): Phrase[] {
  return text.split('\n').filter(l => l.trim() && !l.startsWith('#')).map(line => { const [lang, phrase, means] = line.split(' | ');
    return { lang: lang as Lang, phrase, means: tidy(means.split(/ (?=[?#~]|(?:m|s|o|seal):|\d{4}-\d\d-\d\d\.\.|(?:1h|24h|7d|30d|1y)(?: |$))/).map(p => p.trim())) }; });
}
/** Only what became a filter: the model may word what it did not understand in its own way. */
const filters = (means: string) => means.split(/ (?=[?#~]|(?:m|s|o|seal):|\d)/).filter(p => !/^[?~]/.test(p)).join(' ') || '-';
export type Score = { total: number; rules: number; model: number; both: number; seconds: number; wrong: string[] };
export async function evaluate(phrases: Phrase[], read: (text: string, unknown: string[], lang: Lang) => Promise<unknown>, step?: (done: number) => void): Promise<Score> {
  const score: Score = { total: 0, rules: 0, model: 0, both: 0, seconds: 0, wrong: [] }, started = performance.now();
  for (const { lang, phrase, means } of phrases) {
    const rules = understand(phrase, lang), raw = await read(phrase, rules.unknown.length ? rules.unknown : [phrase], lang), model = fromReading(raw, phrase), both = rules.unknown.length ? complete(rules, model) : rules, wanted = filters(means);
    score.total++; if (filters(meaning(rules)) === wanted) score.rules++; if (filters(meaning(both)) === wanted) score.both++;
    if (filters(meaning(model)) === wanted) score.model++; else score.wrong.push(`${phrase} → ${filters(meaning(model))} (${wanted})`);
    step?.(score.total);
  }
  score.seconds = (performance.now() - started) / 1000; return score;
}
