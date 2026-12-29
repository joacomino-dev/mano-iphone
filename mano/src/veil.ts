import { useSyncExternalStore } from 'react';
import type { Asset } from './domain.ts';

/** With somebody's face covered (FaceGuard.swift), every picture reaches this side already painted. What is
 * kept here is the memory of it: when a photo is covered in another way, or not any more, the picture that
 * was asked for before is no longer that photo's. Each photo has a number that is part of the name under
 * which its pictures are kept, everywhere, so an old one can never be found again. */
let turn = 0, all = 0;
const each = new Map<string, number>(), listeners = new Set<() => void>();
/** `ids`: the photos that are now covered in another way; without them, any of them could be. */
export function veilsChanged(ids?: readonly string[]) {
  turn++;
  if (ids) for (const id of ids) each.set(id, turn); else { all = turn; each.clear(); }
  for (const listener of [...listeners]) listener();
}
export const veilVersion = (id: string) => Math.max(all, each.get(id) ?? 0);
export const subscribeVeils = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
/** Changes when the pictures of this photo have to be asked for again. As the `key` of whatever shows them,
 * the old one is gone at once. */
export const useVeilVersion = (id: string | undefined) => useSyncExternalStore(subscribeVeils, () => id === undefined ? 0 : veilVersion(id));
let covering = false;
/** Whether anybody is covered now: only then a picture can be waiting to be looked at first. */
export const setCovering = (value: boolean) => { covering = value; };
export const isCovering = () => covering;
/** Changes whenever anything is covered or uncovered anywhere. */
export const useVeilTurn = () => useSyncExternalStore(subscribeVeils, () => turn);
/** The name under which the pictures of a photo are kept. */
export const pictureKey = (asset: Pick<Asset, 'id' | 'modified'>) => { const version = veilVersion(asset.id); return `${asset.id}:${asset.modified ?? 0}${version ? `:v${version}` : ''}`; };
