import { useCallback, useSyncExternalStore, type SyntheticEvent } from 'react';
import { CloudIcon, CloudArrowDownIcon, CloudSlashIcon, ArrowClockwiseIcon } from '@phosphor-icons/react';
import { CardNote } from './CardNote';
import type { Asset } from './domain';
import { cloudPreviews, type CloudState } from './media';
import { cloudDownloads } from './preview';
import { t } from './i18n';
import { useVeilVersion } from './veil';

/** The live iCloud state of one item's preview (media.ts `cloudPreviews`). */
export function useCloud(asset: Asset | undefined): CloudState | undefined {
  const id = asset?.id, modified = asset?.modified, veil = useVeilVersion(id);
  const subscribe = useCallback((listener: () => void) => asset ? cloudPreviews.subscribe(asset, listener) : () => {}, [id, modified, veil]);
  return useSyncExternalStore(subscribe, () => asset ? cloudPreviews.state(asset) : undefined);
}

const stop = (e: SyntheticEvent) => e.stopPropagation();
const R = 7.4, C = 2 * Math.PI * R;

/** The cloud mark inside a ring: the ring fills with the real download
 * progress, turns (indeterminate) while PhotoKit has not reported any yet, and
 * is absent when nothing is downloading. Reduce Motion: no turning. */
function CloudRing({ state, size = 20 }: { state?: CloudState; size?: number }) {
  const known = state?.status === 'downloading' && typeof state.progress === 'number';
  const busy = state?.status === 'pending' || state?.status === 'retrying' || state?.status === 'downloading';
  const failed = state?.status === 'error';
  const Icon = failed ? CloudSlashIcon : CloudIcon;
  return <span className={`cloud-ring ${busy ? 'is-busy' : ''} ${known ? 'is-known' : ''}`} style={{ width: size, height: size }} aria-hidden="true">
    {busy && <svg className="cloud-progress-ring" viewBox="0 0 18 18"><circle className="cloud-ring-track" cx="9" cy="9" r={R}/><circle className="cloud-ring-arc" cx="9" cy="9" r={R} strokeDasharray={known ? `${C * Math.max(.04, state!.progress!)} ${C}` : `${C * .28} ${C}`}/></svg>}
    <Icon size={busy ? size * .6 : size * .8} weight="bold"/>
  </span>;
}

/** One indicator for an item that lives in iCloud — the same one on the card
 * and in the anchored view. It reads only real states: the smaller version
 * already on the iPhone («vista ligera»), a requested download (pending, then
 * real progress), a retry, a failure with «Reintentar». It disappears when the
 * preview has arrived. Progress is not announced on every step: VoiceOver hears
 * the changes of state, and can read the value on the progress bar.
 * It sits in the Polaroid's margin, beside the place, and never on the photo; a
 * failure, which has something to press, is a CardNote. `at`: the anchored view's
 * place for notes. */
export function CloudBadge({ state, lite, onRetry, at }: { state?: CloudState; lite: boolean; onRetry?: () => void; at?: HTMLElement | null }) {
  const status = state?.status;
  if (status === 'ready') return null;
  if (!status && !lite) return null;
  // 9.8.1: cards download by themselves (and the next ones in line), so «vista
  // ligera» only shows when that did not work — or with «Ahorrar datos de iCloud».
  if (!status && cloudDownloads()) return null;
  const percent = status === 'downloading' && typeof state?.progress === 'number' ? Math.round(state.progress * 100) : undefined;
  const spoken = status === 'error' ? t('No se pudo descargar de iCloud; se ve la vista ligera') : status === 'retrying' ? t('Reintentando la descarga de iCloud') : status ? t('Descargando de iCloud') : t('Vista ligera; el original está en iCloud');
  const mark = <><span role="progressbar" aria-label={t('Descarga de iCloud')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-valuetext={spoken}><CloudRing state={state}/></span>
    <span className="sr-only" role="status">{spoken}</span></>;
  if (status === 'error') return <CardNote at={at}>{mark}<span className="card-note-text" aria-hidden="true">{t('Vista ligera')}</span>
    {onRetry && <button onPointerDown={stop} onClick={e => { stop(e); onRetry(); }}><ArrowClockwiseIcon size={15} weight="bold"/>{t('Reintentar')}</button>}</CardNote>;
  return at === undefined ? <span className="cloud-chip">{mark}</span> : <CardNote at={at}>{mark}</CardNote>;
}

/** A card with nothing of it on the iPhone yet: the same indicator, larger,
 * and — when nothing downloads by itself («Ahorrar iCloud») — the one button
 * that fetches just this preview. */
export function CloudPlaceholder({ state, download, retry, quiet }: { state?: CloudState; download: () => void; retry: () => void; quiet?: boolean }) {
  if (quiet) return <div className="photo-loading is-cloud"/>;
  const status = state?.status;
  const percent = status === 'downloading' && typeof state?.progress === 'number' ? Math.round(state.progress * 100) : undefined;
  return <div className="photo-loading is-cloud">
    <CloudRing state={state} size={40}/>
    <span role="status">{status === 'downloading' ? t('Descargando de iCloud: {percent} %', { percent: percent ?? 0 }) : status === 'pending' ? t('Pidiendo a iCloud…') : status === 'retrying' ? t('Reintentando…') : status === 'error' ? t('No se pudo descargar') : t('En iCloud')}</span>
    {!status && <button onPointerDown={stop} onClick={e => { stop(e); download(); }}><CloudArrowDownIcon size={16} weight="bold"/>{t('Descargar vista previa')}</button>}
    {status === 'error' && <button onPointerDown={stop} onClick={e => { stop(e); retry(); }}><ArrowClockwiseIcon size={16} weight="bold"/>{t('Reintentar')}</button>}
  </div>;
}
