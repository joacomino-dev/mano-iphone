import test from 'node:test';
import assert from 'node:assert/strict';
import { INVITE_AFTER, INVITE_GAP_MS, INVITE_KEY, INVITE_TIMES, WORTH, WORTH_EARLY, finding, mayInvite, readInvite, saveInvite } from '../src/invite.ts';
import { initialState as emptyState } from '../src/domain.ts';
const now = 1_760_000_000_000, fresh = { shown: 0, at: 0, opened: false };
const shots = n => Array.from({ length: n }, (_, i) => ({ id: `s${i}`, kind: 'photo', date: now - i * 1000, width: 100, height: 200, duration: 0, screenshot: true }));

test('the invitation waits for a few decisions, comes at most three times, two days apart', () => {
  assert.equal(mayInvite(fresh, INVITE_AFTER - 1, now), false);
  assert.equal(mayInvite(fresh, INVITE_AFTER, now), true);
  assert.equal(mayInvite({ ...fresh, shown: 1, at: now - INVITE_GAP_MS + 1 }, 50, now), false);
  assert.equal(mayInvite({ ...fresh, shown: 1, at: now - INVITE_GAP_MS }, 50, now), true);
  assert.equal(mayInvite({ ...fresh, shown: INVITE_TIMES }, 50, now), false);
});
test('whoever has opened the filters is not invited again', () => {
  const data = new Map(), disk = { getItem: k => data.get(k) ?? null, setItem: (k, v) => data.set(k, v) };
  saveInvite({ ...fresh, opened: true }, disk); assert.equal(mayInvite(readInvite(disk), 99, now), false);
  data.set(INVITE_KEY, '{bad'); assert.deepEqual(readInvite(disk), fresh);
});
test('it only speaks with something to show, and asks for more while still looking', () => {
  assert.equal(finding(shots(WORTH - 1), emptyState(), true, now), null);
  assert.deepEqual(finding(shots(WORTH), emptyState(), true, now), { smart: 'screenshots', count: WORTH });
  assert.equal(finding(shots(WORTH), emptyState(), false, now), null);
  assert.deepEqual(finding(shots(WORTH_EARLY), emptyState(), false, now), { smart: 'screenshots', count: WORTH_EARLY });
});
