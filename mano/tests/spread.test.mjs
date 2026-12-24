import test from 'node:test';
import assert from 'node:assert/strict';
import { spread, inSight, verdict, fitted, panOf, lookAt, zoomAt, ratioOf, WHOLE, MAX_ZOOM } from '../src/spread.ts';

const P = { width: 3000, height: 4000 }, L = { width: 4000, height: 3000 }, SHOT = { width: 1179, height: 2556 }, PANO = { width: 9000, height: 2200 }, SQ = { width: 1000, height: 1000 };
const mixes = {
  two: [P, L], twoTall: [P, P], three: [P, P, L], five: [L, P, P, L, P], six: [P, L, SHOT, SQ, L, P], sixTall: Array(6).fill(P),
  seven: [P, L, P, SHOT, L, P, L], twenty: Array.from({ length: 20 }, (_, i) => [P, L, SQ, SHOT, PANO][i % 5]),
};
// The room left by the header and the footer on an SE, a 13 mini, a 14 and a Pro Max.
const rooms = [{ width: 304, height: 400 }, { width: 359, height: 480 }, { width: 374, height: 610 }, { width: 414, height: 690 }];
const near = (a, b, message) => assert.ok(Math.abs(a - b) < .01, `${message}: ${a} ≠ ${b}`);

test('every photo is whole, in its own proportion, inside the width and never over another', () => {
  for (const [name, photos] of Object.entries(mixes)) for (const room of rooms) {
    const { boxes, height, scrolls } = spread(photos, room);
    assert.equal(boxes.length, photos.length);
    assert.equal(scrolls, photos.length > 6, name);
    boxes.forEach((b, i) => {
      near(b.width / b.height, ratioOf(photos[i]), `${name} ${i} ratio`);
      assert.ok(b.x >= -.01 && b.x + b.width <= room.width + .01, `${name} ${i} inside the width`);
      assert.ok(b.y >= -.01 && b.y + b.height <= height + .01, `${name} ${i} inside the height`);
      assert.ok(b.height <= room.height + .01, `${name} ${i} seen whole at once`);
      for (const [j, c] of boxes.entries()) if (j > i) assert.ok(b.x + b.width <= c.x + .01 || c.x + c.width <= b.x + .01 || b.y + b.height <= c.y + .01 || c.y + c.height <= b.y + .01, `${name} ${i} over ${j}`);
    });
    if (!scrolls) assert.equal(height, room.height, 'up to six fit without scrolling');
  }
});

test('up to six: the most photo on screen, shared so that every one can be judged', () => {
  const room = rooms[2], areas = (photos, box = room) => spread(photos, box).boxes.map(b => b.width * b.height);
  const lines = (photos, box = room) => { const rows = new Map(); for (const b of spread(photos, box).boxes) rows.set(Math.round(b.y), (rows.get(Math.round(b.y)) ?? 0) + 1); return [...rows.values()]; };
  // On a tall screen two photos go one over the other (half again as large as side by side);
  // on a wide one, side by side. Four and six portraits, two by two.
  assert.deepEqual(lines([P, P]), [1, 1]); assert.deepEqual(lines([L, L]), [1, 1]);
  assert.deepEqual(lines([P, P], { width: 700, height: 340 }), [2]);
  assert.deepEqual(lines([P, P, P, P]), [2, 2]); assert.deepEqual(lines(mixes.sixTall), [2, 2, 2]);
  // Better than the plain grids anyone would try first.
  for (const photos of [mixes.three, mixes.five, mixes.six, Array(5).fill(L)]) for (const k of [2, 3]) {
    const w = (room.width - 8 * (k - 1)) / k, n = Math.ceil(photos.length / k), h = (room.height - 8 * (n - 1)) / n;
    const grid = photos.map(p => { const f = fitted(p, { width: w, height: h }); return f.width * f.height; });
    const mean = list => Math.exp(list.reduce((n, a) => n + Math.log(a), 0) / list.length);
    assert.ok(mean(areas(photos)) >= mean(grid) - .01, `${photos.length} photos against ${k} columns`);
  }
});

test('from seven on: two columns, in order, and a panorama takes both', () => {
  const room = rooms[2], { boxes } = spread(mixes.twenty, room);
  assert.equal(boxes[4].x, 0); near(boxes[4].width, room.width, 'panorama');
  assert.ok(boxes.every((b, i) => i === 0 || b.y >= boxes[0].y));
  const plain = spread(Array(8).fill(P), room).boxes;
  assert.deepEqual(plain.map(b => b.x > 0 ? 1 : 0), [0, 1, 0, 1, 0, 1, 0, 1]);
});

test('no photos, one photo, broken sizes', () => {
  assert.deepEqual(spread([], rooms[0]).boxes, []);
  assert.equal(spread([P], rooms[0]).boxes.length, 1);
  for (const b of spread([{ width: 0, height: 0 }, { width: 100, height: 0 }, P], rooms[0]).boxes) assert.ok(Number.isFinite(b.x + b.y + b.width + b.height) && b.width > 0);
});

test('only the photos near the screen are held', () => {
  const { boxes, height } = spread(Array(40).fill(P), rooms[2]);
  assert.ok(height > 4000);
  const top = inSight(boxes, 0, 600), middle = inSight(boxes, 2000, 600);
  assert.ok(top.includes(0) && top.length < 14, String(top.length));
  assert.ok(!middle.includes(0) && !middle.includes(39) && middle.length < 18);
  assert.deepEqual(inSight(boxes, 0, 600, 0).slice(0, 2), [0, 1]);
});

test('marked is kept, the rest goes to the review', () => {
  assert.deepEqual(verdict(['a', 'b', 'c'], new Set(['b'])), { keep: ['b'], discard: ['a', 'c'] });
  assert.deepEqual(verdict(['a', 'b'], new Set(['a', 'b', 'gone'])), { keep: ['a', 'b'], discard: [] });
});

const screen = { width: 390, height: 600 };
test('the next photo shows the same point at the same zoom', () => {
  const photo = fitted(P, screen), look = zoomAt(WHOLE, 3, { x: 80, y: -120 }, photo, screen);
  // The point under the finger did not move.
  const pan = panOf(look, photo, screen);
  near((80 - pan.x) / (photo.width * 3), 80 / photo.width, 'x under the finger');
  near((-120 - pan.y) / (photo.height * 3), -120 / photo.height, 'y under the finger');
  // Another shot of the same scene, in another size: same place, same zoom.
  const other = fitted({ width: 1500, height: 2000 }, screen);
  assert.deepEqual(panOf(look, other, screen), pan);
  // One in another proportion may have to stop at its edge, but the look itself is not lost.
  const wide = fitted(L, screen); panOf(look, wide, screen);
  assert.deepEqual(panOf(look, photo, screen), pan);
});

test('zoom has limits, leaves no empty edges and comes back to the whole photo', () => {
  const photo = fitted(P, screen);
  assert.equal(zoomAt(WHOLE, 99, { x: 0, y: 0 }, photo, screen).zoom, MAX_ZOOM);
  assert.deepEqual(zoomAt({ zoom: 3, u: .1, v: .9 }, .8, { x: 0, y: 0 }, photo, screen), WHOLE);
  const corner = panOf({ zoom: 2, u: 0, v: 0 }, photo, screen);
  near(corner.x, (photo.width * 2 - screen.width) / 2, 'left edge'); near(corner.y, (photo.height * 2 - screen.height) / 2, 'top edge');
  // Lower than the screen even zoomed: it stays centred on that side.
  const flat = fitted(PANO, screen);
  assert.equal(panOf({ zoom: 2, u: .5, v: 0 }, flat, screen).y, 0);
  const back = lookAt(panOf({ zoom: 2.5, u: .4, v: .6 }, photo, screen), 2.5, photo);
  near(back.u, .4, 'u'); near(back.v, .6, 'v');
});
