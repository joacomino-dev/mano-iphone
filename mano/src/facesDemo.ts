import type { FaceHere, FaceQuestion, FacesPlugin, FacesState, Person, Spot, Suggestion } from './faces';
import { demoAssets } from './library';

/** «Personas» with drawn people, for the preview and its tests: the same answers as the iPhone, made up.
 * Nothing here looks at a picture. */
type Look = { skin: string; hair: string; style: 'long' | 'short' | 'bun' | 'curly' | 'bald'; glasses?: boolean; beard?: boolean; shirt: string };
const LOOKS: Look[] = [
  { skin: '#E8B58C', hair: '#3A2418', style: 'long', shirt: '#2FA58A' },
  { skin: '#C98F63', hair: '#1E1613', style: 'short', beard: true, shirt: '#E4664F' },
  { skin: '#EFC6A0', hair: '#D9D4CB', style: 'bun', glasses: true, shirt: '#6C8FC7' },
  { skin: '#8D5A3B', hair: '#17100D', style: 'curly', shirt: '#F0B84A' },
  { skin: '#F0C9A8', hair: '#B5652E', style: 'short', glasses: true, shirt: '#8A6FB0' },
];
const WALLS = ['#CFE6DC', '#F3E3C3', '#D5E3F0', '#F2D3C8', '#E3DCEE', '#DDE7CF'];
function hair({ style, hair: c }: Look) {
  switch (style) {
    case 'long': return [`<path d="M25 52c-4-34 54-34 50 0l3 34H22z" fill="${c}"/>`, `<path d="M29 45c2-19 40-22 43 1-9-2-20-6-24-13-3 6-10 11-19 12z" fill="${c}"/>`];
    case 'bun': return [`<circle cx="50" cy="17" r="9" fill="${c}"/>`, `<path d="M29 45c1-25 41-25 42 0-8-9-34-9-42 0z" fill="${c}"/>`];
    case 'curly': return [`<g fill="${c}"><circle cx="31" cy="38" r="12"/><circle cx="42" cy="26" r="13"/><circle cx="59" cy="26" r="13"/><circle cx="70" cy="38" r="12"/><circle cx="73" cy="52" r="8"/><circle cx="27" cy="52" r="8"/></g>`, `<path d="M31 40c6-10 32-10 38 0-10-4-28-4-38 0z" fill="${c}"/>`];
    case 'short': return ['', `<path d="M28 47c-3-32 47-33 44 0-2-6-5-10-8-12-9 4-22 4-29 0-3 3-6 7-7 12z" fill="${c}"/>`];
    default: return ['', ''];
  }
}
/** The same person, a little different each time. `room`: how much is around the face. */
function portrait(who: number, take: number, room: number) {
  const look = LOOKS[who], [behind, front] = hair(look), turn = [-7, 4, 0, 8, -3, 6][take % 6], smile = [6, 9, 4, 8][take % 4], span = 58 * room, x = 50 - span / 2 + (take % 3 - 1) * 3 * (room - 1), y = 50 - span / 2 + 2;
  return `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${span} ${span}" width="600" height="600"><rect x="-200" y="-200" width="500" height="500" fill="${WALLS[(who * 2 + take) % WALLS.length]}"/><circle cx="${105 - take * 7}" cy="4" r="26" fill="#fff" opacity=".35"/><rect x="-120" y="${88 + take % 4 * 5}" width="360" height="200" fill="#000" opacity=".07"/><g transform="rotate(${turn} 50 60)">${behind}<path d="M10 140c0-40 18-52 40-52s40 12 40 52z" fill="${look.shirt}"/><path d="M41 72h18v18c-4 7-14 7-18 0z" fill="${look.skin}"/><path d="M41 78c5 5 13 5 18 0v5c-6 4-12 4-18 0z" fill="#000" opacity=".1"/><ellipse cx="50" cy="54" rx="22" ry="26" fill="${look.skin}"/>${look.beard ? `<path d="M29 58c2 30 40 30 42 0-5 8-12 8-21 8s-16 0-21-8z" fill="${look.hair}"/>` : ''}${front}<g fill="#2B1B14"><circle cx="41.500" cy="53" r="2.300"/><circle cx="58.500" cy="53" r="2.300"/></g><path d="M50 55l-2 7h4" fill="none" stroke="#000" stroke-opacity=".2" stroke-width="1.500" stroke-linecap="round"/><path d="M43 68q7 ${smile} 14 0" fill="${look.beard ? '#fff' : 'none'}" stroke="#7A3B2C" stroke-width="1.800" stroke-linecap="round"/>${look.glasses ? '<g fill="none" stroke="#3A2A22" stroke-width="1.800"><circle cx="41.500" cy="53" r="7"/><circle cx="58.500" cy="53" r="7"/><path d="M48.500 53h3"/></g>' : ''}</g></svg>`)}`;
}

/** Who is in each demonstration photo; the face's number says who and which take. */
const face = (who: number, take: number) => (who + 1) * 100 + take, whoOf = (id: number) => Math.floor(id / 100) - 1;
const IN: Record<number, number[]> = { 0: [0, 1, 2, 3, 5, 7, 8, 10, 12, 14, 16, 19], 1: [1, 3, 6, 8, 11, 14, 17], 2: [2, 7, 13, 15, 18], 3: [5, 10, 12, 16], 4: [6, 11, 15, 17, 19] };
const photo = (n: number) => demoAssets[n].id;
const spotOf = (who: number): Spot => [[.33, .3, .2, .14], [.62, .32, .2, .14], [.08, .36, .18, .13], [.42, .5, .17, .12], [.72, .54, .16, .11]][who] as Spot;
type Known = { id: string; name: string; contact?: string; who: number; doubts: number[] };
/** `?personas=lista` opens it switched on and looked at, with somebody known. */
const asked = () => new URLSearchParams(globalThis.location?.search ?? '').get('personas');
let state: FacesState = asked() === 'lista' ? 'ready' : 'off', left = demoAssets.length, next = 1;
let known: Known[] = []; const ignored = new Set<number>(), denied = new Set<number>(), listeners = new Set<(data: { progress: number }) => void>();
if (asked() === 'lista') { left = 0; known = [{ id: 'p0', name: 'Ana', who: 0, doubts: [10, 11] }]; }
const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
const looked = () => demoAssets.length - left, seen = (n: number) => n < looked();
const takes = (who: number) => IN[who].map((n, take) => ({ n, face: face(who, take) })).filter(one => seen(one.n));
function toPerson({ id, name, contact, who, doubts }: Known): Person {
  const all = takes(who).filter(one => !denied.has(one.face)), sure = all.filter(one => !doubts.includes(one.face % 100)), unsure = all.filter(one => doubts.includes(one.face % 100));
  return { id, name, contact, cover: face(who, 0), sure: sure.map(one => photo(one.n)), unsure: unsure.map(one => photo(one.n)), questions: unsure.length };
}
const suggest = (): Suggestion[] => LOOKS.map((_, who) => ({ who, faces: takes(who).map(one => one.face) })).filter(({ who, faces }) => faces.length > 3 && !known.some(k => k.who === who) && !ignored.has(who))
  .map(({ faces }) => ({ face: faces[0], faces: faces.slice(0, 9), photos: faces.length })).sort((a, b) => b.photos - a.photos);
export const demoFaces: FacesPlugin = {
  status: async () => ({ state, download: state !== 'ready' }),
  enable: async () => { for (let i = 1; i <= 12; i++) { await wait(90); listeners.forEach(one => one({ progress: i / 12 })); } state = 'ready'; return { state }; },
  plan: async () => ({ total: demoAssets.length, left }),
  scan: async () => { await wait(520); const done = Math.min(3, left); left -= done; return { left, done, found: done }; },
  stop: async () => {},
  people: async () => ({ faces: LOOKS.reduce((n, _, who) => n + takes(who).length, 0), looked: looked(), cloud: 0, people: known.map(toPerson) }),
  suggestions: async () => ({ suggestions: suggest() }),
  around: async ({ face: id }) => ({ faces: [id, ...takes(whoOf(id)).map(one => one.face).filter(other => other !== id)].slice(0, 9) }),
  here: async ({ id }) => { await wait(240); const n = demoAssets.findIndex(a => a.id === id.replace(/~\d+$/, ''));
    return { faces: LOOKS.flatMap((_, who): FaceHere[] => { const take = IN[who].indexOf(n); if (take < 0) return []; const one = face(who, take), person = denied.has(one) ? undefined : known.find(k => k.who === who); return [{ face: one, box: spotOf(who), person: person?.id, sure: !!person && !person.doubts.includes(take), known: false }]; }) }; },
  learn: async ({ name, contact, yes, no }) => { no.forEach(one => denied.add(one)); const id = `p${next++}`, who = whoOf(yes[0]); known.push({ id, name, contact, who, doubts: IN[who].length > 6 ? [4, 6] : [] }); return { id }; },
  question: async ({ person }) => { const one = known.find(k => k.id === person), doubt = one && takes(one.who).find(f => one.doubts.includes(f.face % 100) && !denied.has(f.face));
    return doubt ? { question: { face: doubt.face, id: photo(doubt.n), box: spotOf(one.who), left: one.doubts.length } satisfies FaceQuestion } : {}; },
  answer: async ({ person, faces, yes }) => { const one = known.find(k => k.id === person); if (!one) return;
    for (const id of faces) { const take = id % 100; if (yes === undefined) { denied.delete(id); if (!one.doubts.includes(take)) one.doubts.unshift(take); } else { one.doubts = one.doubts.filter(d => d !== take); if (yes) denied.delete(id); else denied.add(id); } } },
  rename: async ({ person, name, contact }) => { const one = known.find(k => k.id === person); if (one) { one.name = name; one.contact = contact; } },
  forget: async ({ person }) => { known = known.filter(k => k.id !== person); },
  ignore: async ({ face: id }) => { ignored.add(whoOf(id)); },
  crop: async ({ face: id, room }) => { await wait(60); const at = 1 / room; return { src: portrait(whoOf(id), id % 100, room), at: [(1 - at) / 2, (1 - at) / 2, at, at] }; },
  contact: async () => ({ contact: 'demo', name: 'Luis' }),
  erase: async () => { state = 'off'; left = demoAssets.length; known = []; ignored.clear(); denied.clear(); },
  addListener: async (_, listener) => { listeners.add(listener); return { remove: async () => { listeners.delete(listener); } }; },
};
