import { useEffect, useState } from 'react';
import type { Asset } from './domain';
import { Faces, facesPossible } from './faces';
import { zoomPixels } from './preview';
import { isCovering, setBare, useVeilTurn } from './veil';

/** The censorship of one photo, off and on again from the photo itself (user, 2026-12-29): beside «Compartir»
 * on the card and on the dock of the large view. Only one photo at a time, and only while it is on screen:
 * going on to another, opening anything else or leaving the app covers it again. */
let turn = 0, open = false;
export function coverAgain() {
  turn++; if (!open) return; open = false;
  // The phone first: a video that is asked for from now on is not to be played.
  void Faces.glimpse({}).catch(() => {}); setBare(null);
}
/** False if it could not be. */
export async function uncover(asset: Asset) {
  const mine = ++turn; open = true; setBare({ id: asset.id, src: '' });
  const src = await Faces.glimpse({ id: asset.id, size: zoomPixels(asset) }).then(one => one.src, () => undefined);
  if (mine !== turn) return true;
  if (src) setBare({ id: asset.id, src }); else coverAgain();
  return !!src;
}
/** `id`: the photo on screen. When it is another, or none, the one that was uncovered is not any more. */
export function useCoverOnLeaving(id: string | undefined) {
  useEffect(() => coverAgain, [id]);
  useEffect(() => {
    if (!facesPossible()) return;
    const away = () => { if (document.hidden) coverAgain(); }, over = Faces.addListener('glimpseOver', coverAgain); over.catch(() => {});
    document.addEventListener('visibilitychange', away);
    return () => { document.removeEventListener('visibilitychange', away); void over.then(one => one.remove()).catch(() => {}); };
  }, []);
}
/** Whether somebody covered comes out in this photo: only then there is something to turn off. `again`: what
 * tells that a video has been watched meanwhile. With nobody covered since the app was opened there is nothing
 * to ask, and before the yes to «Personas» the phone is not asked anything at all. */
export function useCovered(asset: Asset | undefined, active = true, again = '') {
  const veils = useVeilTurn(), id = active && (isCovering() || veils > 0) ? asset?.id : undefined, [yes, setYes] = useState('');
  useEffect(() => {
    if (!id) return; let on = true;
    Faces.hidden({ ids: [id], look: true }).then(({ photos, videos }) => { if (on) setYes(photos.length || videos.length ? id : ''); }).catch(() => {});
    return () => { on = false; };
  }, [id, veils, again]);
  return !!id && yes === id;
}
