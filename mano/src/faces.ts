import { registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { isNative } from './library';
import { onAndroid } from './locales/android';

/** «Personas»: the bridge to CocoFaces (FacesPlugin.swift). Every face stays on the iPhone; what comes here
 * is which photos somebody is in, and small cut-outs to look at. */
/** `unavailable`: this phone cannot (Android, before iOS 26, or no model for it). `off`: nobody has said
 * yes. `missing`: said yes, and the model has to be fetched again. */
export type FacesState = 'unavailable' | 'off' | 'missing' | 'ready';
/** `sure`: the photos the person is in; `unsure`: those the app would rather ask about. */
export type Person = { id: string; name: string; contact?: string; cover?: number; sure: string[]; unsure: string[]; questions: number };
/** Somebody who keeps appearing and is nobody yet. `faces`: a few of them, different from each other. */
export type Suggestion = { face: number; faces: number[]; photos: number };
/** Fractions of the picture: left, top, width, height. */
export type Spot = [number, number, number, number];
export type FaceHere = { face: number; box: Spot; person?: string; sure: boolean; known: boolean };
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
  crop(options: { face: number; size: number; room: number }): Promise<{ src: string; at?: Spot }>;
  contact(): Promise<{ contact?: string; name?: string }>;
  erase(): Promise<void>;
  addListener(event: 'faceModel', listener: (data: { progress: number }) => void): Promise<PluginListenerHandle>;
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
export function faceCut(face: number, size: number, room: number) {
  const key = `${face}-${size}-${room}`, known = cuts.get(key); if (known) return known;
  const cut = Faces.crop({ face, size, room }); cuts.set(key, cut);
  cut.catch(() => cuts.delete(key));
  if (cuts.size > 160) cuts.delete(cuts.keys().next().value!);
  return cut;
}
export const forgetCuts = () => cuts.clear();
