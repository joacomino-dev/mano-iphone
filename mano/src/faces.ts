import { registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { isNative } from './library';
import { onAndroid } from './locales/android';
import type { Veil } from './veilStyle';
import { veilsChanged } from './veil';

/** «Personas»: the bridge to CocoFaces (FacesPlugin.swift). Every face stays on the iPhone; what comes here
 * is which photos somebody is in, and small cut-outs to look at. */
/** `unavailable`: this phone cannot (Android, before iOS 26, or no model for it). `off`: nobody has said
 * yes. `missing`: said yes, and the model has to be fetched again. */
export type FacesState = 'unavailable' | 'off' | 'missing' | 'ready';
/** `sure`: the photos the person is in; `unsure`: those the app would rather ask about. */
/** `veil`: how their face is covered in the app; without it, it is not. */
export type Person = { id: string; name: string; contact?: string; cover?: number; sure: string[]; unsure: string[]; questions: number; veil?: Veil };
/** Somebody who keeps appearing and is nobody yet. `faces`: a few of them, different from each other. */
export type Suggestion = { face: number; faces: number[]; photos: number };
/** Fractions of the picture: left, top, width, height. */
export type Spot = [number, number, number, number];
/** `covered`: it is covered, for being somebody who is or for the doubt. */
export type FaceHere = { face: number; box: Spot; person?: string; sure: boolean; known: boolean; covered?: boolean };
export type FaceQuestion = { face: number; id: string; box: Spot; left: number };
export type Pause = 'stopped' | 'background' | 'memory' | 'heat' | 'power' | 'model' | 'store';
export type FacesPlugin = {
  /** `download`: the model is not on the phone yet. */
  status(): Promise<{ state: FacesState; download?: boolean }>;
  /** The yes is kept even if the model could not be fetched: `missing` until it can. */
  enable(): Promise<{ state: FacesState }>;
  plan(options: { first: string[] }): Promise<{ total: number; left: number }>;
  /** `eager`: somebody is watching, so low power mode does not stop it. */
  scan(options: { count: number; eager?: boolean }): Promise<{ left: number; done: number; found: number; stopped?: Pause }>;
  stop(): Promise<void>;
  people(): Promise<{ faces: number; looked: number; cloud: number; people: Person[] }>;
  suggestions(): Promise<{ suggestions: Suggestion[] }>;
  around(options: { face: number }): Promise<{ faces: number[] }>;
  here(options: { id: string }): Promise<{ faces: FaceHere[] }>;
  learn(options: { name: string; contact?: string; yes: number[]; no: number[] }): Promise<{ id: string }>;
  question(options: { person: string }): Promise<{ question?: FaceQuestion }>;
  answer(options: { person: string; faces: number[]; yes?: boolean }): Promise<void>;
  rename(options: { person: string; name: string; contact?: string }): Promise<void>;
  forget(options: { person: string }): Promise<void>;
  ignore(options: { face: number }): Promise<void>;
  /** As it is in the app, covered or not. `bare`: never covered, to be told who it is. `veil`: how it would
   * look covered that way. */
  crop(options: { face: number; size: number; room: number; bare?: boolean; veil?: Veil }): Promise<{ src: string; at?: Spot }>;
  /** Covers somebody's face in the whole app; without `veil`, not any more. Photos is never touched. */
  veil(options: { person: string; veil?: Veil }): Promise<void>;
  /** A face the app did not see, pointed at in a photo: it is theirs. */
  point(options: { person: string; id: string; box: Spot }): Promise<void>;
  /** The iPhone's keyboard of emojis: any there is. Nothing if none was chosen; `keyboard` false, this iPhone has it off. */
  emoji(options: { title: string; cancel: string }): Promise<{ emoji?: string; keyboard?: boolean }>;
  /** Of these, those where somebody covered comes out. `look`: only one, on screen; it waits to be sure. */
  hidden(options: { ids: string[]; look?: boolean }): Promise<{ photos: string[]; videos: string[] }>;
  /** One photo without covers for as long as it is on screen (uncover.ts); without `id`, that is over. */
  glimpse(options: { id?: string; size?: number }): Promise<{ src?: string }>;
  contact(): Promise<{ contact?: string; name?: string }>;
  erase(): Promise<void>;
  addListener(event: 'faceModel', listener: (data: { progress: number }) => void): Promise<PluginListenerHandle>;
  /** These photos are now covered in another way; without `ids`, any of them could be. */
  addListener(event: 'veiled', listener: (data: { ids?: string[] }) => void): Promise<PluginListenerHandle>;
  /** The app is not in front any more: what was uncovered has to go. */
  addListener(event: 'glimpseOver', listener: () => void): Promise<PluginListenerHandle>;
};
const native = registerPlugin<FacesPlugin>('CocoFaces');
/** Outside the phone, drawn people stand in for it: no photo of anybody is in the project. */
const demo = new Proxy({} as FacesPlugin, { get: (_, name: string) => async (...args: unknown[]) => {
  const { demoFaces } = await import('./facesDemo');
  return (demoFaces as unknown as Record<string, (...a: unknown[]) => unknown>)[name](...args);
} });
export const Faces: FacesPlugin = isNative ? native : demo;
/** Whether it makes sense to ask at all. */
export const facesPossible = () => !onAndroid();

/** The cut-out of a face, asked for once and shared. */
const cuts = new Map<string, Promise<{ src: string; at?: Spot }>>();
/** `as`: «bare», never covered; a veil, covered that way; without it, as in the rest of the app. */
export function faceCut(face: number, size: number, room: number, as?: 'bare' | Veil) {
  const key = `${face}-${size}-${room}-${as ?? ''}`, known = cuts.get(key); if (known) return known;
  const cut = Faces.crop({ face, size, room, ...(as === 'bare' ? { bare: true } : as ? { veil: as } : {}) }); cuts.set(key, cut);
  cut.catch(() => cuts.delete(key));
  if (cuts.size > 160) cuts.delete(cuts.keys().next().value!);
  return cut;
}
export const forgetCuts = () => cuts.clear();
/** From now on, a photo that is covered in another way is asked for again wherever it is (veil.ts). */
export function followVeils() {
  if (!facesPossible()) return () => {};
  const listening = Faces.addListener('veiled', ({ ids }) => { forgetCuts(); veilsChanged(ids); });
  listening.catch(() => { /* no Personas on this phone: nothing is ever covered */ });
  return () => { void listening.then(one => one.remove()).catch(() => {}); };
}
