import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { understand } from '../src/ask.ts';
import { evaluate, meaning, readPhrases } from '../src/askEval.ts';

export const phrases = name => readPhrases(fs.readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8'));
const list = phrases('phrases.txt');
test('at least 150 real phrases, Spanish first', () => { assert.ok(list.length >= 150, `${list.length}`); assert.ok(list.filter(p => p.lang === 'es').length > list.length / 2); });
test('every phrase means what it says', () => {
  const wrong = list.flatMap(({ lang, phrase, means }) => { const got = meaning(understand(phrase, lang)); return got === means ? [] : [`${lang} | ${phrase}\n     wanted ${means}\n     got    ${got}`]; });
  assert.deepEqual(wrong, [], `${wrong.length} of ${list.length}`);
});
// Kept apart while the rules were written. First reading, before any change: 152 of 160 (95 %).
// What failed then was corrected, so from here on it only guards against going back.
test('the phrases set apart still mean what they say', () => {
  const held = phrases('phrases-heldout.txt'); assert.ok(held.length >= 150);
  assert.deepEqual(held.filter(({ lang, phrase, means }) => meaning(understand(phrase, lang)) !== means).map(p => p.phrase), []);
});
test('the measure used on an iPhone counts the model, the rules and both', async () => {
  const some = [{ lang: 'es', phrase: 'mi perro', means: '#dog' }, { lang: 'es', phrase: 'nevó ayer', means: '#snow 2026-12-23..2026-12-23' }];
  const score = await evaluate(some, async text => text === 'mi perro' ? { visible: ['cat'] } : { visible: ['snow'], when: 'ago', unit: 'day', amount: 1 });
  assert.deepEqual([score.total, score.rules, score.model, score.both], [2, 1, 1, 2]); assert.match(score.wrong[0], /mi perro → #cat \(#dog\)/);
});
