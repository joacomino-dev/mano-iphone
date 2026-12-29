import test from 'node:test';
import assert from 'node:assert/strict';
import { initialState, initialFilter as defaultFilter, decide, undo, eligible, pileCount, normalizeFilter, validateRecordState, filterScope, nextSessionHand } from '../src/domain.ts';
// These suites check order-dependent behaviour on a chronological pile (9.8 starts random).
const initialFilter = { ...defaultFilter, order: 'oldest' };
import { upcomingSessionAssets } from '../src/preload.ts';
import { categorize, qualityOf, bestShot } from '../src/insights.ts';
import { formatBytes, vhsLayout, defaultDisplay, normalizeDisplay } from '../src/meta.ts';
import { fitOsd } from '../src/pixelfont.ts';

const item = (id, date, extra = {}) => ({ id, kind: 'photo', date, width: 1, height: 1, duration: 0, ...extra });

test('«Más tarde» keeps marks, waits at the end of the pile and undo restores the position', () => {
  const assets = [item('a', 1), item('b', 2), item('c', 3)];
  let s = decide(initialState(), ['a'], 'later', 10);
  assert.deepEqual(s.later, ['a']);
  assert.deepEqual(s.marks, {});
  assert.deepEqual(eligible(assets, s, initialFilter).map(a => a.id), ['b', 'c', 'a']);
  s = decide(s, ['b'], 'later', 11);
  assert.deepEqual(eligible(assets, s, initialFilter).map(a => a.id), ['c', 'a', 'b']);
  assert.deepEqual(eligible(assets, s, { ...initialFilter, kinds: ['later'] }).map(a => a.id), ['a', 'b']);
  const kept = decide(s, ['a'], 'keep', 12);
  assert.deepEqual(kept.later, ['b'], 'a decision settles a postponed item');
  assert.deepEqual(undo(kept).later.sort(), ['a', 'b']);
  const again = decide(s, ['a'], 'later', 13);
  assert.deepEqual(again.later, ['b', 'a'], 'postponing again moves it to the end');
  assert.deepEqual(undo(again).later.sort(), ['a', 'b']);
  assert.deepEqual(undo(decide(initialState(), ['a'], 'later', 1)).later, []);
});

test('record validation keeps later lists and later history entries', () => {
  const s = decide(decide(initialState(), ['a'], 'later', 1), ['a'], 'keep', 2);
  const back = validateRecordState(JSON.parse(JSON.stringify(s)));
  assert.deepEqual(back.later, []);
  assert.equal(back.history[0].action, 'later');
  assert.deepEqual(back.history[1].wasLater, ['a']);
  assert.deepEqual(validateRecordState({ marks: {}, pending: [] }).later, []);
  assert.equal(validateRecordState({ marks: {}, pending: [], later: [3] }), null);
});

test('size orders put the heaviest or lightest first and unmeasured files last', () => {
  const assets = [item('s', 1, { bytes: 10 }), item('u', 2), item('l', 3, { bytes: 900 }), item('m', 4, { bytes: 300 })];
  assert.deepEqual(eligible(assets, initialState(), { ...initialFilter, order: 'largest' }).map(a => a.id), ['l', 'm', 's', 'u']);
  assert.deepEqual(eligible(assets, initialState(), { ...initialFilter, order: 'smallest' }).map(a => a.id), ['s', 'm', 'l', 'u']);
});

test('unversioned filters fall back to the 9.8 random default; a chosen order is kept', () => {
  assert.equal(normalizeFilter({ order: 'random' }).order, 'random');
  assert.equal(normalizeFilter({ order: 'nope' }).order, 'random');
  assert.equal(normalizeFilter({ order: 'random', v: 2 }).order, 'random');
  assert.equal(normalizeFilter({ order: 'newest' }).order, 'newest');
  // A filter saved before 1.4 had one quick filter, by another name.
  assert.deepEqual(normalizeFilter({ order: 'largest', smart: 'text' }).kinds, ['text']); assert.equal(normalizeFilter({ smart: 'all' }).kinds, undefined);
  assert.deepEqual(normalizeFilter({ kinds: ['text', 'heavy', 'text', 'nope'], kindsAll: true }).kinds, ['heavy', 'text']);
  assert.equal(normalizeFilter({ smart: 'nope' }).kinds, undefined); assert.equal(normalizeFilter({ kinds: ['nope'], kindsAll: true }).kindsAll, undefined);
});

test('clean-up sets: screenshots, low quality and text (faces last), counted without sorting', () => {
  const assets = [item('shot', 1, { screenshot: true }), item('blur', 2, { low: true }), item('doc', 3, { text: 1 }), item('selfie-note', 4, { text: .5 }), item('plain', 5)];
  const s = initialState();
  assert.deepEqual(eligible(assets, s, { ...initialFilter, kinds: ['screenshots'] }).map(a => a.id), ['shot']);
  assert.deepEqual(eligible(assets, s, { ...initialFilter, kinds: ['lowQuality'] }).map(a => a.id), ['blur']);
  assert.deepEqual(eligible(assets, s, { ...initialFilter, kinds: ['text'], order: 'newest' }).map(a => a.id), ['doc', 'selfie-note']);
  assert.equal(pileCount(assets, s, { ...initialFilter, kinds: ['text'] }), 2);
  assert.equal(pileCount(assets, s, initialFilter), 5);
  assert.equal(filterScope(assets, s, { ...initialFilter, kinds: ['screenshots'] }).total, 1);
});

test('Vision signals become categories: documents without faces, blurred or dark photos', () => {
  assert.deepEqual(categorize({ text: .2, lines: 14, faces: 0, sharp: 400, luma: .8 }), { low: false, text: 1 });
  assert.deepEqual(categorize({ text: .2, lines: 14, faces: 1, sharp: 400, luma: .8 }), { low: false, text: .5 });
  assert.deepEqual(categorize({ text: 0, lines: 0, faces: 0, sharp: 8, luma: .5 }), { low: true, text: 0 });
  assert.deepEqual(categorize({ text: 0, lines: 0, faces: 0, sharp: 300, luma: .02 }), { low: true, text: 0 });
  assert.deepEqual(categorize({ text: 0, lines: 1, faces: 2, sharp: 300, luma: .5 }), { low: false, text: 0 });
  assert.deepEqual(categorize({ text: 0, lines: 0, faces: 0, sharp: 300, luma: .5, score: -.6, utility: false }), { low: true, text: 0 });
  assert.deepEqual(categorize({ text: .01, lines: 3, faces: 0, sharp: 9, luma: .5, score: -.6, utility: true }), { low: false, text: 1 });
});

test('bytes read the way iOS counts them (decimal units, Spanish comma)', () => {
  assert.equal(formatBytes(undefined), undefined);
  assert.equal(formatBytes(0), undefined);
  assert.equal(formatBytes(820_000), '820 KB');
  assert.equal(formatBytes(3_420_000), '3,4 MB');
  assert.equal(formatBytes(148_300_000), '148 MB');
  assert.equal(formatBytes(1_240_000_000), '1,2 GB');
  assert.equal(formatBytes(24_600_000_000), '25 GB');
});

test('VHS shows the weight under the duration, and the fit counts both lines', () => {
  const asset = { id: 'v', kind: 'video', date: new Date(2021, 5, 17, 14, 25).getTime(), width: 1, height: 1, duration: 84, bytes: 148_300_000 };
  const layout = vhsLayout(asset, undefined, defaultDisplay.video);
  assert.deepEqual(layout.right, ['01:24', '148 MB']);
  assert.deepEqual(vhsLayout(asset, undefined, { ...defaultDisplay.video, size: false }).right, ['01:24']);
  assert.deepEqual(vhsLayout({ ...asset, bytes: undefined }, undefined, defaultDisplay.video).right, ['01:24']);
  assert.equal(normalizeDisplay({ video: { size: false } }).video.size, false);
  // 9.8.1: iCloud cards download by default; «Ahorrar datos» is an explicit choice.
  assert.equal(normalizeDisplay({}).cloud, 'always');
  assert.equal(normalizeDisplay({ cloud: 'save' }).cloud, 'save');
  const tall = fitOsd(['PM 02:25', 'JUN. 17 2021'], ['01:24', '148 MB'], { width: 340, height: 260 });
  const short = fitOsd(['PM 02:25', 'JUN. 17 2021'], ['01:24'], { width: 340, height: 260 });
  assert.ok(tall.pixel >= 1 && tall.pixel <= short.pixel);
});

test('a group member sent to «Más tarde» leaves its hand and comes back alone at the end', () => {
  const assets = [item('g1', 1, { group: 'g' }), item('g2', 2, { group: 'g' }), item('g3', 3, { group: 'g' }), item('x', 4)];
  const s = decide(initialState(), ['g1'], 'later', 1);
  assert.deepEqual(nextSessionHand(assets, s).map(a => a.id), ['g2', 'g3']);
  assert.deepEqual(upcomingSessionAssets(assets, s).map(a => a.id), ['g2', 'g3', 'x', 'g1']);
  const all = decide(decide(s, ['g2'], 'later', 2), ['g3'], 'later', 3);
  assert.equal(nextSessionHand(assets, all)[0].id, 'x');
  const onlyLater = decide(all, ['x'], 'keep', 4);
  assert.deepEqual(nextSessionHand(assets, onlyLater, initialFilter, 5).map(a => a.id), ['g1', 'g2', 'g3'], 'postponed members regroup once only they remain');
});

test('best shot: only a clear winner among rated similar photos, exposure first', () => {
  assert.equal(bestShot([{ id: 'a', quality: .6 }, { id: 'b', quality: .2 }]), 'a');
  assert.equal(bestShot([{ id: 'a', quality: .25 }, { id: 'b', quality: .2 }]), undefined, 'too close to call');
  assert.equal(bestShot([{ id: 'a', quality: .6 }, { id: 'b' }]), undefined, 'not rated yet');
  assert.equal(bestShot([{ id: 'a', quality: .6 }]), undefined);
  assert.equal(qualityOf({ text: 0, lines: 0, faces: 1, sharp: 900, luma: .02, score: .9 }), -1);
  assert.equal(qualityOf({ text: 0, lines: 0, faces: 1, sharp: 150, luma: .5 }), 0);
  assert.equal(qualityOf({ text: 0, lines: 0, faces: 1, sharp: 150, luma: .5, score: .4 }), .4);
});

test('«Duplicadas y parecidas»: only groups with two photos left, never videos nor a lone survivor', async () => {
  const { setSummary, liveGroups, gridMatch } = await import('../src/domain.ts');
  const p = (id, group, extra = {}) => ({ id, kind: 'photo', date: Number(id.slice(1)), width: 1, height: 1, duration: 0, group, bytes: 100, ...extra });
  const lib = [p('a1', 'g'), p('a2', 'g'), p('a3', 'h'), p('a4', 'h', { bytes: undefined }), p('a5'), p('a6', 'g', { kind: 'video' })];
  const similar = { ...defaultFilter, kinds: ['similar'] };
  assert.deepEqual(normalizeFilter(similar).kinds, ['similar']);
  assert.deepEqual(eligible(lib, initialState(), similar, 10).map(a => a.id).sort(), ['a1', 'a2', 'a3', 'a4']);
  const all = setSummary(lib, initialState(), similar, 10);
  assert.deepEqual([all.count, all.groups, all.bytes, all.unknown, all.videos], [4, 2, 300, 1, 0]);
  const two = setSummary([p('a1', 'g', { bytes: 300 }), p('a2', 'g', { bytes: 100 }), p('a3', 'g', { bytes: 200 })], initialState(), similar, 10);
  assert.equal(two.freeable, 400, 'about: an average one stays');
  // One of the pair marked for deletion: the other is no longer a duplicate.
  const dropped = decide(initialState(), ['a1'], 'discard', 10);
  assert.deepEqual([...liveGroups(lib, dropped)], ['h']);
  assert.equal(pileCount(lib, dropped, similar, 10), 2);
  // One kept: it is still in the library, so its twin still is one.
  const kept = decide(initialState(), ['a1'], 'keep', 10);
  assert.deepEqual(eligible(lib, kept, similar, 11).map(a => a.id).sort(), ['a2', 'a3', 'a4']);
  assert.equal(lib.filter(gridMatch(initialState(), similar, 10, lib)).length, 4);
  assert.equal(filterScope(lib, kept, similar, 11).total, 4);
});

test('a post-it never says something different from the pile it opens', async () => {
  const { setSummary, KINDS } = await import('../src/domain.ts');
  const lib = Array.from({ length: 40 }, (_, i) => ({ id: `x${i}`, kind: i % 9 ? 'photo' : 'video', date: i * 1000, width: 1, height: 1, duration: 0, bytes: 10, group: i % 4 < 2 ? `g${i >> 2}` : undefined, low: i % 5 === 0, text: i % 6 === 0 ? 1 : 0, screenshot: i % 7 === 0 }));
  let state = decide(initialState(), ['x1', 'x8'], 'keep', 1); state = decide(state, ['x5'], 'discard', 2); state = decide(state, ['x3'], 'later', 3);
  for (const kinds of [[], ...KINDS.map(kind => [kind]), ['similar', 'heavy'], ['text', 'favorites'], KINDS]) for (const kindsAll of [false, true]) {
    const filter = { ...defaultFilter, kinds, kindsAll };
    assert.equal(setSummary(lib, state, filter, 50_000).count, eligible(lib, state, filter, 50_000).length, kinds.join());
  }
});

test('«Resetear filtros» is off for the defaults even after they were saved', async () => {
  const { filterChanged } = await import('../src/domain.ts');
  assert.equal(filterChanged(normalizeFilter(JSON.parse(JSON.stringify(defaultFilter)))), false);
  assert.equal(filterChanged({ ...normalizeFilter(defaultFilter), geek: true, off: true }), false);
  for (const change of [{ kinds: ['similar'] }, { order: 'oldest' }, { media: 'video' }, { dateRange: '7d' }, { seal: 2 }, { includeWaiting: true }]) assert.equal(filterChanged({ ...defaultFilter, ...change }), true);
});

test('«Vídeos pesados»: measured videos over 50 MB, heaviest first whatever the order', () => {
  const v = (id, bytes, kind = 'video') => ({ id, kind, date: 1, width: 1, height: 1, duration: 9, bytes });
  const lib = [v('a', 60e6), v('b', 40e6), v('c', 900e6), v('d', undefined), v('e', 90e6, 'photo'), v('f', 200e6)];
  assert.deepEqual(eligible(lib, initialState(), { ...defaultFilter, kinds: ['heavy'] }, 10).map(a => a.id), ['c', 'f', 'a']);
  assert.deepEqual(normalizeFilter({ ...defaultFilter, kinds: ['heavy'] }).kinds, ['heavy']);
});

test('filters left off with the old switch become an ordinary time-order filter', async () => {
  const { withoutSwitch, effectiveFilter } = await import('../src/domain.ts');
  const lib = Array.from({ length: 9 }, (_, i) => ({ id: `o${i}`, kind: i % 2 ? 'photo' : 'video', date: 9 - i, width: 1, height: 1, duration: 0 }));
  const off = normalizeFilter({ ...defaultFilter, media: 'video', off: true, geek: true });
  const moved = withoutSwitch(off);
  assert.equal(moved.off, undefined); assert.equal(moved.geek, true);
  assert.deepEqual(eligible(lib, initialState(), moved, 10).map(a => a.id), eligible(lib, initialState(), effectiveFilter(off), 10).map(a => a.id));
  const from = { ...off, startAt: 4 }; assert.equal(withoutSwitch(from), from, '«desde esta foto» stays');
  assert.equal(withoutSwitch(defaultFilter), defaultFilter);
});

test('several quick filters: any of them, all at once, and only among the favourites', () => {
  const lib = [
    item('shot', 1, { screenshot: true }), item('blur', 2, { low: true }), item('both', 3, { screenshot: true, low: true, who: ['ana'] }),
    item('doc', 4, { text: 1, who: ['ana', 'luis'] }), item('plain', 5, { who: ['luis'] }), item('loved', 6, { low: true }),
  ];
  const state = { ...initialState(), favorites: ['loved'], later: ['doc'] };
  const ids = change => eligible(lib, state, { ...initialFilter, order: 'oldest', ...change }, 50_000).map(a => a.id).sort();
  assert.deepEqual(ids({ kinds: ['screenshots', 'lowQuality'] }), ['blur', 'both', 'shot']);
  assert.deepEqual(ids({ kinds: ['screenshots', 'lowQuality'], kindsAll: true }), ['both']);
  assert.deepEqual(ids({ kinds: ['screenshots', 'lowQuality'], who: ['ana'] }), ['both']);
  assert.deepEqual(ids({ kinds: ['screenshots', 'later'] }), ['both', 'doc', 'shot']);
  assert.deepEqual(ids({ kinds: ['lowQuality', 'favorites'] }), ['loved']);
  assert.deepEqual(ids({ kinds: ['screenshots', 'favorites'] }), []);
  assert.deepEqual(ids({ who: ['ana', 'luis'] }), ['doc']); assert.deepEqual(ids({ who: ['ana', 'luis'], whoAny: true }), ['both', 'doc', 'plain']);
});
