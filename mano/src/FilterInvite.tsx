import { useEffect } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { CaretRightIcon } from '@phosphor-icons/react';
import { MOVE } from './Motion';
import type { Finding } from './invite';
import { formatNumber, t } from './i18n';

const LINE: Partial<Record<Finding['smart'], (n: string) => string>> = {
  similar: n => t('Encontré {n} fotos duplicadas', { n }),
  lowQuality: n => t('Encontré {n} fotos borrosas', { n }),
  screenshots: n => t('Tienes {n} capturas de pantalla', { n }),
  heavy: n => t('Tienes {n} vídeos pesados', { n }),
};
const STAY_MS = 8000;

/** A small card under «Filtros», pointing at it. It dims nothing, blocks nothing and leaves by
 * itself; a tap opens the filters with that kind chosen, a swipe up sends it away. */
export function FilterInvite({ found, done, open, close }: { found: Finding | null; done: boolean; open: () => void; close: () => void }) {
  const reduced = useReducedMotion();
  useEffect(() => { if (!found) return; const timer = setTimeout(close, STAY_MS); return () => clearTimeout(timer); }, [found]);
  return <div className="invite-layer"><AnimatePresence>{found && <motion.button key={found.smart} type="button" className="invite" onClick={open}
    initial={reduced ? { opacity: 0 } : { opacity: 0, y: -14, scale: .96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={reduced ? { opacity: 0 } : { opacity: 0, y: -10, transition: { ...MOVE, duration: .2 } }} transition={MOVE}
    drag={reduced ? false : 'y'} dragConstraints={{ top: 0, bottom: 0 }} dragElastic={{ top: .6, bottom: .08 }} onDragEnd={(_, info) => { if (info.offset.y < -18 || info.velocity.y < -200) close(); }}>
    <img src={`/assets/filters/${found.smart}.webp`} alt="" draggable={false}/>
    <span role="status"><strong>{LINE[found.smart]?.(formatNumber(found.count))}</strong><small>{done ? t('Míralas en Filtros') : t('Sigo mirando. Míralas en Filtros')}</small></span>
    <CaretRightIcon size={16} weight="bold" className="flip-rtl" aria-hidden="true"/>
  </motion.button>}</AnimatePresence></div>;
}
