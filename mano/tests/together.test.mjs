import test from 'node:test';
import assert from 'node:assert/strict';
import { initialState, initialFilter as defaultFilter, decide, decideTogether, lastDecisions, undo, restore, eligible, validateRecordState, UNDO_LIMIT } from '../src/domain.ts';
import { dealHand, togetherWith, upcomingFrom, lockedHand, playable } from '../src/sequence.ts';
import { saveSession, readSession } from '../src/session.ts';

const NOW = 1_800_000_000_000, initialFilter = { ...defaultFilter, order: 'oldest' };
const photo = (id, date = 0, extra = {}) => ({ id, kind: 'photo', date, width: 100, height: 150, duration: 0, ...extra });
const group = (n, extra = () => ({})) => Array.from({ length: n }, (_, i) => photo(`g${i}`, i, { group: 'x', ...extra(i) }));
const ids = list => list.map(a => a.id);
const keep = { action: 'keep', ids: ['a', 'b'] }, discard = { action: 'discard', ids: ['c', 'd', 'e'] };

test('one tap keeps some and sets the rest aside; one undo takes all of it back', () => {
  const before = decide(initialState(), ['z'], 'keep', 1), after = decideTogether(before, [keep, discard], NOW);
  assert.deepEqual(after.pending, ['c', 'd', 'e']); assert.deepEqual(Object.keys(after.marks).sort(), ['a', 'b', 'z']);
  assert.deepEqual(after.removed, [], 'nothing is deleted: it waits for the review');
  assert.equal(after.history.length, 3);
  assert.deepEqual(lastDecisions(after).map(d => d.action), ['keep', 'discard']);
  assert.deepEqual(undo(after), before);
  assert.deepEqual(undo(undo(after)), initialState(), 'the decision before it is its own step');
});

test('two groups in a row are two undos, and a lone action is a batch too', () => {
  const one = decideTogether(initialState(), [keep, discard], NOW), two = decideTogether(one, [{ action: 'discard', ids: ['m', 'n'] }], NOW + 1);
  assert.equal(lastDecisions(two).length, 1); assert.ok(lastDecisions(two)[0].batch);
  assert.deepEqual(undo(two), one); assert.deepEqual(undo(undo(two)), initialState());
});

test('kept again, a photo gets its earlier seal back; a postponed one, its place', () => {
  let s = decide(initialState(), ['a'], 'keep', 1); s = decide(s, ['p', 'c', 'q'], 'later', 2);
  const after = decideTogether(s, [keep, discard], NOW);
  assert.equal(after.marks.a.level, 2); assert.deepEqual(after.later, ['p', 'q']);
  assert.deepEqual(undo(after), s);
});

test('the history is cut at its limit without leaving half of a batch', () => {
  let s = decideTogether(initialState(), [keep, discard], NOW);
  for (let i = 0; i < UNDO_LIMIT - 1; i++) s = decide(s, [`n${i}`], 'keep', NOW + 1 + i);
  assert.equal(s.history.length, UNDO_LIMIT - 1, 'the half that would have stayed goes too');
  assert.ok(s.history.every(d => !d.batch));
  for (let i = 0; i < UNDO_LIMIT + 5; i++) s = undo(s);
  assert.deepEqual(s.pending, ['c', 'd', 'e'], 'the group stays decided, all of it'); assert.deepEqual(Object.keys(s.marks).sort(), ['a', 'b']);
});

test('photos recovered one by one in the review do not break the undo of the rest', () => {
  let s = decideTogether(decide(initialState(), ['z'], 'keep', 1), [keep, discard], NOW);
  s = restore(s, 'd'); assert.deepEqual(undo(s).pending, []); assert.deepEqual(Object.keys(undo(s).marks), ['z']);
  // All of what was set aside recovered: only the kept half is left, and undo takes that.
  for (const id of ['c', 'e']) s = restore(s, id);
  assert.deepEqual(lastDecisions(s).map(d => d.action), ['keep']); assert.deepEqual(Object.keys(undo(s).marks), ['z']);
  // Recovering something decided earlier never joins two batches.
  const pair = decideTogether(decideTogether(initialState(), [discard], NOW), [keep], NOW + 1);
  assert.equal(lastDecisions(restore(pair, 'c')).length, 1);
});

test('closing the app between the decision and the undo changes nothing', () => {
  const store = new Map(), storage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  const record = decideTogether(initialState(), [keep, discard], NOW, { handIds: ['a', 'b', 'c'], rotated: [], selected: [] });
  assert.ok(saveSession('s', { version: 1, active: true, seed: 1, filter: initialFilter, context: { handIds: [], rotated: [], selected: [] }, updatedAt: NOW, record }, storage));
  const back = readSession('s', storage).record;
  assert.equal(lastDecisions(back).length, 2); assert.deepEqual(undo(back), initialState());
  assert.equal(validateRecordState({ ...record, history: record.history.map(d => ({ ...d, batch: 7 })) }).history[0].batch, undefined);
});

test('the pile holds five; together, the whole group, as it was taken', () => {
  const assets = [...group(8), photo('other', 50)].reverse(), queue = eligible(assets, initialState(), initialFilter, NOW);
  const hand = lockedHand(dealHand(queue), new Map(assets.map(a => [a.id, a])), playable(initialState(), false));
  assert.equal(hand.length, 5);
  assert.deepEqual(ids(togetherWith(queue, hand)), ['g0', 'g1', 'g2', 'g3', 'g4', 'g5', 'g6', 'g7']);
  assert.deepEqual(ids(togetherWith(queue, [photo('solo')])), ['solo']);
});

test('together leaves out what the pile leaves out: decided, postponed, favourites, videos', () => {
  const assets = group(9, i => i === 8 ? { kind: 'video' } : {});
  let s = decide(initialState(), ['g1'], 'discard', NOW); s = decide(s, ['g2'], 'keep', NOW); s = decide(s, ['g3'], 'favorite', NOW); s = decide(s, ['g4'], 'later', NOW);
  const queue = eligible(assets, s, initialFilter, NOW), hand = queue.slice(0, 2);
  assert.deepEqual(ids(togetherWith(queue, hand, s.later)), ['g0', 'g5', 'g6', 'g7']);
});

test('«Mejor toma» is judged over the whole group, so the pile and the matrix name the same one', () => {
  const assets = group(8, i => ({ quality: i === 6 ? .8 : .1 + i / 100 })), queue = eligible(assets, initialState(), initialFilter, NOW);
  const lock = dealHand(queue);
  assert.deepEqual(lock, { ids: ['g6', 'g0', 'g1', 'g2', 'g3'], best: 'g6' });
  // The read-ahead window prepares exactly those cards.
  assert.deepEqual(ids(upcomingFrom(queue, [], [], 5)), lock.ids);
});
