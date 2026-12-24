/** «Ver juntas» (user, 2026-12-24): a whole group of similar photos on one screen, large and
 * uncropped. This module only does sums (no React, no DOM), so it is tested on its own:
 * - `spread`: where each photo goes. Up to six fit without scrolling, in the rows of one to three
 *   photos that leave the most photo on screen for all of them; from seven on, two columns that
 *   scroll.
 * - the large view: zoom and the point looked at are kept as a place in the photo, so going from
 *   one photo to the next shows the same face at the same size. */
export type Box = { x: number; y: number; width: number; height: number };
type Sized = { width: number; height: number };
export type Spread = { boxes: Box[]; height: number; scrolls: boolean };
/** Up to here everything is seen at once. */
export const FIT = 6;
const ROW = 3;
/** Wider than this, half a screen is too narrow to judge the photo: it takes both columns. */
const WIDE = 2;
export const ratioOf = (a: Sized) => Math.max(.05, Math.min(20, a.width / Math.max(1, a.height) || 1));

/** Every way to cut `n` photos, in order, into rows of one to three. */
function cuts(n: number): number[][] {
  if (n === 0) return [[]];
  const all: number[][] = [];
  for (let first = 1; first <= Math.min(ROW, n); first++) for (const rest of cuts(n - first)) all.push([first, ...rest]);
  return all;
}
/** Row heights sharing `room`: none taller than its own limit (the screen's width), and what a
 * low row does not use goes to the others, so photos stay as even as they can be. */
function share(limits: number[], room: number): number[] {
  const heights = limits.map(() => 0); let open = limits.map((_, i) => i), left = room;
  while (open.length) {
    const each = left / open.length, full = open.filter(i => limits[i] <= each);
    if (!full.length) { for (const i of open) heights[i] = each; break; }
    for (const i of full) { heights[i] = limits[i]; left -= limits[i]; }
    open = open.filter(i => !full.includes(i));
  }
  return heights;
}

function rows(ratios: number[], room: { width: number; height: number }, gap: number): Spread {
  // The areas are multiplied, not added: the sum alone chooses one giant beside three stamps
  // (four portraits: 332 × 443 and three of 119 × 159), and those cannot be compared.
  let best: { rows: number[]; heights: number[]; score: number } | null = null;
  for (const cut of cuts(ratios.length)) {
    let at = 0;
    const sums = cut.map(k => { const sum = ratios.slice(at, at + k).reduce((n, r) => n + r, 0); at += k; return sum; });
    const limits = cut.map((k, i) => Math.max(1, room.width - gap * (k - 1)) / sums[i]);
    const heights = share(limits, Math.max(1, room.height - gap * (cut.length - 1)));
    const score = heights.reduce((n, h, i) => n + cut[i] * 2 * Math.log(h), 0);
    // A hair more photo is not worth another arrangement: the first (fewer photos per row) stays.
    if (!best || score > best.score + .001) best = { rows: cut, heights, score };
  }
  const { rows: cut, heights } = best!, used = heights.reduce((n, h) => n + h, 0) + gap * (cut.length - 1);
  const boxes: Box[] = []; let y = Math.max(0, (room.height - used) / 2), at = 0;
  cut.forEach((k, i) => {
    const line = ratios.slice(at, at + k), wide = line.reduce((n, r) => n + r * heights[i], 0) + gap * (k - 1);
    let x = (room.width - wide) / 2;
    for (const ratio of line) { boxes.push({ x, y, width: ratio * heights[i], height: heights[i] }); x += ratio * heights[i] + gap; }
    y += heights[i] + gap; at += k;
  });
  return { boxes, height: room.height, scrolls: false };
}

function columns(ratios: number[], room: { width: number; height: number }, gap: number): Spread {
  const column = Math.max(1, (room.width - gap) / 2), ends = [0, 0], boxes: Box[] = [];
  for (const ratio of ratios) {
    const both = ratio >= WIDE, side = both || ends[0] <= ends[1] ? 0 : 1, cell = both ? room.width : column;
    // A very tall one is seen whole too: never higher than the screen it scrolls in.
    const height = Math.min(cell / ratio, Math.max(1, room.height)), width = height * ratio;
    const y = both ? Math.max(...ends) : ends[side];
    boxes.push({ x: side * (column + gap) + (cell - width) / 2, y, width, height });
    if (both) ends.fill(y + height + gap); else ends[side] = y + height + gap;
  }
  return { boxes, height: Math.max(...ends) - gap, scrolls: true };
}

/** Where each photo goes inside `room`, in the order given. Never cropped, always in its own
 * proportion. */
export function spread(photos: readonly Sized[], room: { width: number; height: number }, gap = 8): Spread {
  if (!photos.length) return { boxes: [], height: 0, scrolls: false };
  const ratios = photos.map(ratioOf);
  return photos.length <= FIT ? rows(ratios, room, gap) : columns(ratios, room, gap);
}
/** The photos worth holding in memory: on screen, or within `margin` of it. */
export function inSight(boxes: readonly Box[], top: number, height: number, margin = height): number[] {
  return boxes.flatMap((b, i) => b.y + b.height >= top - margin && b.y <= top + height + margin ? [i] : []);
}

/** What the finger did in the matrix, as decisions: with nothing marked there is none to make
 * (the two plain ways out say what they do). */
export function verdict(ids: readonly string[], marked: ReadonlySet<string>): { keep: string[]; discard: string[] } {
  return { keep: ids.filter(id => marked.has(id)), discard: ids.filter(id => !marked.has(id)) };
}

/* ---------- The large view ---------- */

/** `zoom` over the fitted photo and the point of the photo at the centre of the screen, from 0 to
 * 1 on each side. It belongs to no photo in particular: that is what makes comparing work. */
export type Look = { zoom: number; u: number; v: number };
export const WHOLE: Look = { zoom: 1, u: .5, v: .5 };
export const MAX_ZOOM = 6;
/** The photo whole inside the screen. */
export function fitted(photo: Sized, screen: { width: number; height: number }): { width: number; height: number } {
  const ratio = ratioOf(photo), width = Math.min(screen.width, screen.height * ratio);
  return { width, height: width / ratio };
}
const clamp = (value: number, limit: number) => Math.min(limit, Math.max(-limit, value));
/** How far the photo's centre is from the screen's, in pixels, to look at that point; no empty
 * edges while the photo is larger than the screen. */
export function panOf(look: Look, photo: { width: number; height: number }, screen: { width: number; height: number }): { x: number; y: number } {
  const w = photo.width * look.zoom, h = photo.height * look.zoom;
  return { x: clamp((.5 - look.u) * w, Math.max(0, (w - screen.width) / 2)), y: clamp((.5 - look.v) * h, Math.max(0, (h - screen.height) / 2)) };
}
/** The other way round: what is being looked at after moving the photo to `pan`. */
export function lookAt(pan: { x: number; y: number }, zoom: number, photo: { width: number; height: number }): Look {
  return zoom <= 1 ? WHOLE : { zoom, u: .5 - pan.x / (photo.width * zoom), v: .5 - pan.y / (photo.height * zoom) };
}
/** Zooming around a finger: the point under it stays under it. `at` is measured from the
 * screen's centre. */
export function zoomAt(look: Look, zoom: number, at: { x: number; y: number }, photo: { width: number; height: number }, screen: { width: number; height: number }): Look {
  const next = Math.min(MAX_ZOOM, Math.max(1, zoom));
  if (next === 1) return WHOLE;
  const pan = panOf(look, photo, screen), k = next / look.zoom;
  return lookAt(panOf(lookAt({ x: at.x - (at.x - pan.x) * k, y: at.y - (at.y - pan.y) * k }, next, photo), photo, screen), next, photo);
}
