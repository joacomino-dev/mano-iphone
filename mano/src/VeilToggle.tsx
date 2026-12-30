import { MaskHappyIcon } from '@phosphor-icons/react';
import type { Asset } from './domain';
import { haptic } from './haptics';
import { t } from './i18n';
import { coverAgain, uncover } from './uncover';
import { useBare, useUncovered } from './veil';

/** Turns the censorship of this photo off and on: the mask that marks whoever is covered, filled while it is on. */
export function VeilToggle({ asset, className, size, failed }: { asset: Asset; className: string; size: number; failed: () => void }) {
  const off = useUncovered(asset.id);
  return <button type="button" className={`${className} veil-toggle${off ? ' is-off' : ''}`} aria-label={off ? t('Volver a tapar') : t('Ver sin tapar')} onPointerDown={e => e.stopPropagation()}
    onClick={e => { e.stopPropagation(); haptic(off ? 'selection' : 'soft'); if (off) coverAgain(); else void uncover(asset).then(done => { if (!done) { haptic('error'); failed(); } }); }}>
    <MaskHappyIcon size={size} weight={off ? 'bold' : 'fill'}/></button>;
}
/** The photo as it is, over the covered one. */
export function BarePhoto({ id }: { id: string }) {
  const src = useBare(id);
  return src ? <img className="photo-bare" src={src} alt="" draggable={false}/> : null;
}
