import test from 'node:test';
import assert from 'node:assert/strict';
import { GridSelection, SELECTION_KEEP_MS } from '../src/gridSelection.ts';
const memory = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: k => m.delete(k), m }; };

test('a selection survives the app being closed, and says whether the grid was open', () => {
  const disk = memory(), before = new GridSelection(disk);
  before.shown(true); before.set(new Set(['a', 'b', 'c'])); before.save();
  const after = new GridSelection(disk);
  assert.deepEqual(after.recover(() => true), { count: 3, open: true });
  assert.deepEqual([...after.get()], ['a', 'b', 'c']);
});
test('photos already decided or gone do not come back', () => {
  const disk = memory(), before = new GridSelection(disk); before.set(new Set(['a', 'b'])); before.save();
  const after = new GridSelection(disk);
  assert.deepEqual(after.recover(id => id === 'b'), { count: 1, open: false });
});
test('an emptied selection leaves nothing behind; an old or broken one is dropped', () => {
  const disk = memory(), s = new GridSelection(disk); s.set(new Set(['a'])); s.save(); s.set(new Set()); s.save();
  assert.equal(disk.m.size, 0);
  s.set(new Set(['a'])); s.save();
  assert.equal(new GridSelection(disk).recover(() => true, Date.now() + SELECTION_KEEP_MS + 1).count, 0);
  disk.m.set('cocowash-grid-selection-v1', '{oops'); assert.equal(new GridSelection(disk).recover(() => true).count, 0);
});
test('listeners hear changes once, and an empty change is no change', () => {
  const s = new GridSelection(memory()); let heard = 0; const stop = s.subscribe(() => heard++);
  s.set(new Set()); assert.equal(heard, 0); s.set(new Set(['a'])); s.set(p => new Set([...p, 'b'])); assert.equal(heard, 2); assert.equal(s.get().size, 2); stop(); s.set(new Set()); assert.equal(heard, 2);
});
test('going to the background before the recovery does not erase what was saved', () => {
  const disk = memory(), before = new GridSelection(disk); before.shown(true); before.set(new Set(['a', 'b'])); before.save();
  const after = new GridSelection(disk); after.save();
  assert.deepEqual(after.recover(() => true), { count: 2, open: true });
});
