import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { ask, askFilter, askedFor, otherReading, rangeOf, understand } from '../src/ask.ts';
import { complete, fromReading, READING } from '../src/askModel.ts';
import { aboutMatch, CONCEPT_IDS, conceptsOf, normalizeAbout } from '../src/concepts.ts';
import { filterChips } from '../src/filterChips.ts';
import { filterChanged, filterScope, gridMatch, initialFilter, initialState, normalizeFilter, pileCount, setSummary } from '../src/domain.ts';
import { validateSession } from '../src/session.ts';
import { phrases } from './ask.test.mjs';

const NOW = new Date(2026, 11, 24, 12), FIRST = new Date(2010, 5, 15, 12);
const all = [...phrases('phrases.txt'), ...phrases('phrases-heldout.txt')];

test('no phrase puts on a filter that is not on screen: every part has its chip, and the chips take all of it off', () => {
  for (const { lang, phrase } of all) {
    const asked = understand(phrase, lang), filter = askFilter(asked, NOW, FIRST), chips = filterChips(filter, NOW, FIRST);
    assert.equal(chips.length > 0, filterChanged(filter), phrase);
    assert.ok(chips.every(c => c.label.trim().length > 0 && !/undefined|\{/.test(c.label)), `${phrase}: ${chips.map(c => c.label)}`);
    assert.equal(new Set(chips.map(c => c.id)).size, chips.length);
    let left = filter; for (const chip of filterChips(filter, NOW, FIRST)) left = { ...left, ...filterChips(left, NOW, FIRST).find(c => c.id === chip.id).clear };
    assert.equal(filterChanged(left), false, `${phrase}: ${JSON.stringify(left)}`);
    // And saved and read again, it is the same filter.
    assert.deepEqual(filterChips(normalizeFilter(JSON.parse(JSON.stringify(filter))), NOW, FIRST), chips, phrase);
  }
});

test('«hace 5 días» is that day; one tap makes it from that day on, and another brings it back', () => {
  const asked = ask('fotos de hace 5 días', 'es'), other = otherReading(asked.when);
  assert.deepEqual(rangeOf(other, NOW, FIRST), { dateRange: 'custom', from: '2026-12-19', to: '2026-12-24' });
  assert.deepEqual(rangeOf(otherReading(other), NOW, FIRST), rangeOf(asked.when, NOW, FIRST));
  assert.equal(filterChips(askFilter(asked, NOW), NOW)[0].label, '19 de diciembre');
  assert.equal(filterChips(askFilter({ ...asked, when: other }, NOW), NOW)[0].label, 'Desde el 19 de diciembre');
  assert.equal(otherReading(ask('entre 2019 y 2021', 'es').when), undefined); assert.equal(otherReading(ask('hoy', 'es').when), undefined);
});

test('dates hold on the hard days: 29 February, the 31st, New Year, Sundays', () => {
  const on = (phrase, date) => { const r = rangeOf(ask(phrase, 'es').when, date, FIRST); return `${r.from}..${r.to}`; };
  assert.equal(on('hace un mes', new Date(2027, 2, 31, 9)), '2027-02-01..2027-02-28');
  assert.equal(on('últimos 3 meses', new Date(2027, 4, 31, 9)), '2027-02-28..2027-05-31');
  assert.equal(on('hace 5 días', new Date(2027, 0, 2, 0, 5)), '2026-12-28..2026-12-28');
  assert.equal(on('la semana pasada', new Date(2027, 0, 3, 23, 55)), '2026-12-21..2026-12-27');
  assert.equal(on('fin de semana pasado', new Date(2026, 11, 27, 9)), '2026-12-26..2026-12-27');
  assert.equal(on('29 de febrero de 2023', NOW), '2023-02-01..2023-02-28', 'a day that never was: its month');
  assert.equal(on('domingo', new Date(2026, 11, 27, 9)), '2026-12-20..2026-12-20');
});

const photo = (id, about, extra = {}) => ({ id, kind: 'photo', date: NOW.getTime() - 1000, width: 3, height: 4, duration: 0, ...(about ? { about } : {}), ...extra });
test('content filters: all of them at once, «o» inside one, «sin»; a photo not looked at yet matches none', () => {
  const assets = [photo('dog', ['dog', 'animal']), photo('both', ['dog', 'beach']), photo('hill', ['mountain']), photo('empty', []), photo('unseen')];
  const pile = about => assets.filter(a => aboutMatch(a.about, about)).map(a => a.id);
  assert.deepEqual(pile(['dog']), ['dog', 'both']); assert.deepEqual(pile(['dog', 'beach']), ['both']); assert.deepEqual(pile(['beach|mountain']), ['both', 'hill']);
  assert.deepEqual(pile(['!dog']), ['hill', 'empty']); assert.deepEqual(pile([]), assets.map(a => a.id)); assert.deepEqual(pile(undefined), assets.map(a => a.id));
  // The pile, the counts, the cards, the grid and the progress all agree.
  const filter = { ...initialFilter, about: ['dog'] }, state = initialState(), now = NOW.getTime();
  assert.equal(pileCount(assets, state, filter, now), 2); assert.equal(setSummary(assets, state, filter, now).count, 2); assert.equal(assets.filter(gridMatch(state, filter, now, assets)).length, 2); assert.equal(filterScope(assets, state, filter, now).total, 2);
  // With a quick set and a date as well.
  const shots = [photo('a', ['dog'], { screenshot: true }), photo('b', ['dog'])];
  assert.equal(pileCount(shots, state, { ...filter, kinds: ['screenshots'], dateRange: '1h' }, now), 1);
});

test('a content filter survives being saved; what is not a known one does not', () => {
  assert.deepEqual(normalizeFilter({ ...initialFilter, about: ['dog', 'beach|sea', '!people', 'nonsense', 7, 'dog'] }).about, ['dog', 'beach|sea', '!people']);
  assert.equal('about' in normalizeFilter({ ...initialFilter, about: ['nonsense'] }), false); assert.equal('about' in normalizeFilter({}), false);
  assert.deepEqual(validateSession({ version: 1, active: true, seed: 1, filter: { ...initialFilter, about: ['cat'] }, context: { filter: { about: ['dog'] } } }).filter.about, ['cat']);
  assert.deepEqual(normalizeAbout('dog'), []);
});

test('what Vision says becomes concepts; without its labels a photo is «not looked at», never «nothing»', () => {
  assert.deepEqual(conceptsOf({ faces: 0, labels: ['dog', 'canine', 'grass'] }).sort(), ['animal', 'dog']);
  assert.ok(conceptsOf({ faces: 4, labels: [] }).includes('group')); assert.deepEqual(conceptsOf({ faces: 1, labels: [] }), ['people']);
  assert.deepEqual(conceptsOf({ faces: 0, labels: [] }), []); assert.equal(conceptsOf({ faces: 2 }), undefined);
});

test('the model only adds: it never changes what the rules understood, nor adds more than was left', () => {
  const rules = ask('nevó en la playa ayer con mi perro', 'es'); assert.deepEqual(rules.unknown, ['nevó']);
  const reading = { visible: ['snow', 'cat', 'horse'], without: [], when: 'date', month: 5, year: 2020, unit: 'none', amount: 0, day: 0, kind: 'video', quick: 'none', order: 'newest', leftover: [] };
  const next = complete(rules, fromReading(reading, 'nevó en la playa ayer con mi perro'));
  assert.deepEqual(next.when, rules.when); assert.deepEqual(next.about, [...rules.about, 'snow']); assert.equal(next.media, undefined); assert.equal(next.order, undefined); assert.deepEqual(next.unknown, []);
  assert.equal(complete(rules, fromReading({}, '')), rules, 'nothing to add: exactly what there was');
  assert.equal(complete(rules, fromReading({ visible: ['dog', 'beach'] }, '')), rules);
});

test('an answer out of shape is ignored, field by field', () => {
  for (const bad of [null, 7, 'x', [], { when: 'ago', unit: 'decade', amount: 3 }, { when: 'last', unit: 'day', amount: 0 }, { when: 'date' }, { visible: 'dog' }, { quick: 'delete' }, { month: 13, when: 'date' }]) assert.equal(askedFor(fromReading(bad, 'x')), false, JSON.stringify(bad));
  assert.deepEqual(fromReading({ when: 'date', day: 31, month: 2, year: 2024 }, '').when.base, { k: 'date', y: 2024, m: 2 });
  assert.deepEqual(fromReading({ when: 'ago', unit: 'day', amount: 5 }, '').when, { base: { k: 'ago', unit: 'day', n: 5 }, mode: 'that' });
  assert.deepEqual(fromReading({ visible: ['dog', 'cat'], without: ['cat'] }, '').about, ['dog', '!cat']);
  assert.deepEqual(fromReading({ leftover: ['Quito', 'inventado', ' '] }, 'fotos de Quito').unknown, ['Quito']);
});

test('Swift may answer with the same words TypeScript accepts, and only the model on the phone is used', () => {
  const swift = fs.readFileSync(new URL('../ios/App/App/AskModel.swift', import.meta.url), 'utf8'), list = name => JSON.parse(new RegExp(`static let ${name} = (\\[[^\\]]*\\])`).exec(swift)[1]);
  assert.deepEqual(list('concepts'), CONCEPT_IDS);
  for (const [name, key] of [['whens', 'when'], ['units', 'unit'], ['kinds', 'kind'], ['quicks', 'quick'], ['orders', 'order']]) assert.deepEqual(list(name), [...READING[key]], name);
  assert.doesNotMatch(swift.replace(/\/\/.*/g, ''), /PrivateCloudCompute|URLSession|http/);
});
