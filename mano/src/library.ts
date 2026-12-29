import { Capacitor, registerPlugin } from '@capacitor/core';
import type { Asset } from './domain';
import type { Insight } from './insights';
import { cacheBytes, cloudDownloads, previewQuality } from './preview';
import { RequestQueue } from './requests';
import { pictureKey } from './veil';
export type Album = { id: string; title: string };
export type AssetMetadata = {
  id: string; kind: Asset['kind']; filename?: string; uniformTypeIdentifier?: string;
  width: number; height: number; creationDate?: number; modified?: number; duration: number;
  isFavorite: boolean; isHidden: boolean;
  location?: { latitude: number; longitude: number; altitude?: number };
  exifStatus: 'notRequested' | 'available' | 'absent' | 'unavailable' | 'notApplicable';
  exif?: { cameraMake?: string; cameraModel?: string; lensModel?: string; dateTimeOriginal?: string;
    iso?: number; fNumber?: number; exposureTime?: number; focalLength?: number; orientation?: number };
};
type LibraryPlugin = {
  authorize(): Promise<{ status: string }>;
  assets(): Promise<{ assets: Asset[]; status: string; version?: number }>;
  /** iOS: counter of real Photos changes (PHPhotoLibraryChangeObserver); absent = unknown. */
  libraryVersion(): Promise<{ version?: number }>;
  /** network false: only what is on the iPhone; `cloud` marks a smaller local
   * version of an iCloud original (code IN_CLOUD when there is none). */
  thumbnail(options: { id: string; size?: number; requestId?: string; cacheBytes?: number; network?: boolean }): Promise<{ path: string; cloud?: boolean }>;
  albums(): Promise<{ albums: Album[] }>;
  addToAlbum(options: { ids: string[]; albumId: string }): Promise<void>;
  createAlbum(options: { title: string; ids: string[] }): Promise<{ album: Album; added: number }>;
  metadata(options: { id: string; includeExif?: boolean }): Promise<AssetMetadata>;
  favorite(options: { ids: string[]; value: boolean; ignoreMissing?: boolean }): Promise<{ missing: string[] }>;
  deleteAssets(options: { ids: string[] }): Promise<{ deleted: string[] }>;
  preview(options: { id: string }): Promise<void>;
  /** `veiled`: a copy with the faces covered as in the app (faces.ts) instead of the original; videos have none. */
  share(options: { id: string; veiled?: boolean }): Promise<void>;
  /** Several originals in one share sheet (the Fototeca's selection), up to 50. */
  shareMany(options: { ids: string[]; veiled?: boolean }): Promise<void>;
  prepareVideo(options: { id: string; requestId: string; network?: boolean }): Promise<{path:string; url?:string; mimeType:string; cached:boolean; bytes:number}>;
  cancelVideoPreparation(options: { requestId: string }): Promise<{cancelled:boolean}>;
  cancelThumbnailPreparation(options: { requestId: string }): Promise<{cancelled:boolean}>;
  /** Grid only: Photos prepares these local previews ahead of the scroll (iOS); [] stops. */
  cacheThumbnails(options: { ids: string[]; size: number }): Promise<{ cached?: number }>;
  releasePreparedVideos(options?: {ids?:string[]}): Promise<{released:number}>;
  analyze(options: { ids: string[]; threshold: number }): Promise<{ groups: string[][]; skipped: number; cancelled: boolean }>;
  cancelAnalysis(): Promise<void>;
  /** Bytes per asset (all its resources), at most 2000 ids per call. */
  sizes(options: { ids: string[]; flush?: boolean }): Promise<{ sizes: Record<string, number> }>;
  /** Local Vision signals for photos, at most 400 ids per call (cached natively). */
  /** `contents`: also what is in each one, for photos measured before 1.4 (keeping what they had) and
   * for the first frame of videos, which only carry `labels` and `faces`. */
  classify(options: { ids: string[]; flush?: boolean; contents?: boolean }): Promise<{ results: Record<string, Insight>; skipped: number; cancelled: boolean }>;
  cancelClassify(): Promise<void>;
  /** iOS 26 with Apple Intelligence: the phone's own model reads the words the rules did not know
   * (askModel.ts). `state` other than «ready»: there is no model now. */
  understand(options: { text: string; unknown: string[]; language: string }): Promise<{ state: 'ready' | 'off' | 'downloading' | 'unsupported'; reading?: unknown }>;
  /** iOS 26: can this iPhone turn this language into text by itself? Asks for nothing. */
  dictation(options: { language: string }): Promise<{ available: boolean }>;
  /** Asks for the microphone (only the first time) and listens. Words arrive as `dictation` events
   * with the same `session`; «listening» means the microphone is open. */
  startDictation(options: { language: string; session: number }): Promise<{ state: 'listening' | 'denied' | 'unsupported' | 'failed' }>;
  /** Closes the microphone and answers once the last words have arrived; with `cancel`, none does.
   * The event «ended» is for when the system closes it: a call, another app, half a minute. */
  stopDictation(options: { cancel?: boolean }): Promise<void>;
  addListener(event: 'analysisProgress', cb: (data: { done: number; total: number }) => void): Promise<{ remove(): Promise<void> }>;
  addListener(event: 'mediaPreparationProgress', cb: (data: { requestId: string; phase?: 'download' | 'prepare' | 'look'; progress: number }) => void): Promise<{ remove(): Promise<void> }>;
  /** Android only: Back closes the open sheet or anchored view (androidBack.ts). */
  /** iOS: the system is short of memory and may close the app. */
  addListener(event: 'memoryWarning', cb: () => void): Promise<{ remove(): Promise<void> }>;
  addListener(event: 'dictation', cb: (data: { session: number; state: 'downloading' | 'text' | 'ended'; text?: string }) => void): Promise<{ remove(): Promise<void> }>;
  addListener(event: 'backButton', cb: () => void): Promise<{ remove(): Promise<void> }>;
  /** A button of the home-screen widget opened the app (kept until someone listens). */
  addListener(event: 'openReview', cb: (data: { range?: string }) => void): Promise<{ remove(): Promise<void> }>;
  permissionStatus(): Promise<{ status: string }>;
  openSettings(): Promise<void>;
  /** Opens an https://joaquinmino.work page in Safari (help, privacy). */
  openLink(options: { url: string }): Promise<void>;
  manageLimitedAccess(): Promise<{ changed: boolean }>;
  haptic(options: { kind: HapticKind }): Promise<void>;
  place(options: { id: string }): Promise<Place & { retry?: string }>;
  diagnostic(options: { message: string }): Promise<void>;
};
/** Methods only the Android plugin (PhotoLibraryPlugin.kt) implements. Kept out of
 * `LibraryPlugin`, which is the contract shared with PhotoLibrary.swift and checked
 * against it by tests/native-contract.test.mjs. Callers guard by platform. */
type AndroidLibraryPlugin = LibraryPlugin & {
  /** While active, the system Back button/gesture emits `backButton`. */
  backHandling(options: { active: boolean }): Promise<void>;
};
export type HapticKind = 'selection' | 'light' | 'soft' | 'medium' | 'rigid' | 'success' | 'warning' | 'error';
export type Place = { locality?: string; region?: string; country?: string; countryCode?: string };
export type PhotoPermission = 'authorized' | 'limited' | 'denied' | 'notDetermined';
export const isNative = Capacitor.isNativePlatform();
export const Library = registerPlugin<AndroidLibraryPlugin>('PhotoLibrary');
export type Thumb = { src: string; cloud: boolean };
/** In-flight and recent preview answers (file references), shared by every
 * caller. Bounded, least recently used first: one entry per item seen, so an
 * unbounded map grew with every card of a long session. The files themselves
 * live in the native, size-bounded preview cache. */
const thumbnails = new RequestQueue<Thumb>();
let thumbnailRequest = 0;
export const clearThumbnailReferences = () => thumbnails.clear();
/** `network` defaults to the iCloud preference; true downloads if needed. */
export function thumbnailInfo(asset: Asset, size = 900, refresh = false, network = cloudDownloads(), signal?: AbortSignal, progress?: (value: number) => void, priority = false): Promise<Thumb> {
  if (asset.demo) return Promise.resolve({ src: demoPostcard(asset), cloud: !!asset.cloud && !network });
  const budget = cacheBytes(previewQuality());
  const key = `${pictureKey(asset)}:${size}:${network ? 'net' : 'local'}:${budget}`;
  if (refresh) thumbnails.forget(key);
  return thumbnails.request(key, async (owned, report) => {
    const requestId = `preview-${Date.now()}-${++thumbnailRequest}`;
    const cancel = () => { void Library.cancelThumbnailPreparation({ requestId }).catch(() => {}); };
    owned.addEventListener('abort', cancel, { once: true });
    const listener = network ? Library.addListener('mediaPreparationProgress', e => { if (e.requestId === requestId) report(e.progress); }) : undefined;
    try {
      const result = await Library.thumbnail({ id: asset.id, size, network, requestId, cacheBytes: budget });
      if (owned.aborted) throw new DOMException('Solicitud cancelada', 'AbortError');
      const src = Capacitor.convertFileSrc(result.path);
      return { src: refresh ? `${src}${src.includes('?') ? '&' : '?'}cw=${requestId}` : src, cloud: !!result.cloud };
    } finally { owned.removeEventListener('abort', cancel); void listener?.then(l => l.remove()).catch(() => {}); }
  }, signal, priority, progress);
}
export const thumbnail = (asset: Asset, size = 900, refresh = false, network?: boolean, signal?: AbortSignal) => thumbnailInfo(asset, size, refresh, network, signal).then(t => t.src);
/** Owned by the review loader, independently cancellable from the main pile.
 * Local-only, as the previous review thumbnails; no original or iCloud fetch. */
export async function reviewThumbnail(asset: Asset, size: number, signal: AbortSignal, refresh = false, priority = false): Promise<Thumb> {
  if (signal.aborted) throw new DOMException('Revisión cancelada', 'AbortError');
  return thumbnailInfo(asset, size, refresh, false, signal, undefined, priority);
}
export const inCloudError = (error: unknown) => (error as { code?: string })?.code === 'IN_CLOUD';
// Demo media spans several days so date filters and the counter can be tried;
// only some carry a (demonstration) place, to show the layouts without one.
// Images are CocoWash's own generated postcards (no people, no stock photos);
// similar-photo groups share one postcard so they read as «parecidas». Two
// extra cards stand for the clean-up sets: a receipt and a chat screenshot.
const POSTCARDS: [number, number][] = [[1000, 1500], [1500, 1000], [1000, 1500], [1200, 1200], [1500, 1000], [1000, 1500], [1000, 1500], [900, 1950]];
// `demo-12` and its later rounds in «Modo de prueba» (`demo-12~3`) share postcard 12.
const demoIndex = (asset: Pick<Asset, 'id'>) => Number(/\d+/.exec(asset.id)?.[0]) || 0;
const RECEIPTS = [7, 16], SCREENSHOTS = [8, 18], LOW = [12, 17];
const postcardOf = (i: number) => RECEIPTS.includes(i) ? 6 : SCREENSHOTS.includes(i) ? 7 : i < 4 ? 0 : i >= 10 && i < 14 ? 4 : i % 6;
export const demoPostcard = (asset: Pick<Asset, 'id'>) => `/assets/demo/postcard-${postcardOf(demoIndex(asset)) + 1}.svg`;
// What Vision would say of each postcard, so a phrase can be tried in the demonstration.
const DEMO_ABOUT = [['beach', 'sea', 'sunset'], ['mountain'], ['city', 'night'], ['food', 'coffee', 'drink'], ['beach', 'sea', 'sunset'], ['flower', 'plant'], [], []];
// Plausible weights for the demonstration: photos 1,6–5,2 MB, a Live Photo adds
// its motion, screenshots are light, the two videos weigh 186 MB and 64 MB.
const demoBytes = (i: number, kind: Asset['kind']) => kind === 'video' ? (i === 4 ? 186_400_000 : 64_200_000)
  : SCREENSHOTS.includes(i) ? 640_000 + i * 9_000 : Math.round((1.6 + (i * 37 % 36) / 10) * 1e6) + (kind === 'live' ? 2_400_000 : 0);
export const demoAssets: Asset[] = Array.from({ length: 20 }, (_, i) => { const video = i === 9 || i === 4; const [width, height] = video ? [1500, 1000] : POSTCARDS[postcardOf(i)];
  const kind: Asset['kind'] = video ? 'video' : i === 14 ? 'live' : 'photo';
  return { id: `demo-${i}`, kind, date: Date.now() - (i < 6 ? (i + 1) * 3 * 3600000 : i < 13 ? (i - 4) * 86400000 : (i * 3) * 86400000), width, height, duration: video ? 2 : 0, group: i<4?'trip-a':i>=10&&i<14?'trip-b':undefined, hasLocation: i % 3 !== 1 && !SCREENSHOTS.includes(i), demo: true,
    bytes: demoBytes(i, kind), screenshot: SCREENSHOTS.includes(i), low: LOW.includes(i), text: RECEIPTS.includes(i) || SCREENSHOTS.includes(i) ? 1 : 0, about: DEMO_ABOUT[postcardOf(i)], cloud: i === 4 || i === 5,
    // Similar groups get a clear best shot (demo-2, demo-11) to show «Mejor toma».
    quality: i === 2 || i === 11 ? .62 : LOW.includes(i) ? -.6 : .2 - (i % 4) * .05 }; });
/** «Modo de prueba» never runs out: round n repeats the twenty postcards as new
 * items (own ids, groups and older dates), so sorting, deleting and ads can be
 * tried for as long as wanted. Nothing here touches Fotos. */
export function demoRound(round: number): Asset[] {
  if (round <= 0) return demoAssets;
  return demoAssets.map(asset => ({ ...asset, id: `${asset.id}~${round}`, group: asset.group ? `${asset.group}~${round}` : undefined, date: asset.date - round * 41 * 86400000 }));
}
const demoPlaces: Place[] = [{ locality: 'Quito', country: 'Ecuador' }, { locality: 'Cartagena', country: 'Colombia' }, { locality: 'Lisboa', country: 'Portugal' }, { locality: 'Zaragoza', country: 'España' }];
export function demoPlace(asset: Asset): Place { return asset.hasLocation ? demoPlaces[demoIndex(asset) % demoPlaces.length] : {}; }
