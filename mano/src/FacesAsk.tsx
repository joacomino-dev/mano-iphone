import { useEffect, useRef } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { DeviceMobileIcon, TrashIcon } from '@phosphor-icons/react';
import { Character } from './Characters';
import { haptic } from './haptics';
import { t } from './i18n';
import { openLink, privacyUrl } from './links';

const ASKED = 'coco-faces-asked';
export const facesAsked = () => { try { return localStorage.getItem(ASKED) === '1'; } catch { return true; } };
export const rememberFacesAsked = () => { try { localStorage.setItem(ASKED, '1'); } catch { /* asked again next time */ } };

/** Faces are looked for by themselves (user, 2026-12-29), and Apple wants a clear yes before the first one:
 * one card, once, when the pile opens. After it everything goes on alone. The other way in, for whoever
 * said «Ahora no», is the tab «Personas». */
export function FacesAsk({ open, answer }: { open: boolean; answer: (yes: boolean) => void }) {
  const reduced = useReducedMotion(), button = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (!open) return; const timer = window.setTimeout(() => button.current?.focus(), 350); return () => window.clearTimeout(timer); }, [open]);
  if (!open) return null;
  return <motion.div className="tracking-ask faces-ask" role="dialog" aria-modal="true" aria-labelledby="faces-ask-title" aria-describedby="faces-ask-text"
    initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: reduced ? .12 : .24 }}>
    <motion.section className="tracking-ask-card paper" initial={reduced ? { opacity: 0 } : { opacity: 0, y: 48 }} animate={{ opacity: 1, y: 0 }}
      transition={reduced ? { duration: .12 } : { type: 'spring', stiffness: 320, damping: 30, delay: .06 }}>
      <Character pose="coqui-photos" height={112} className="tracking-ask-coqui" delay={.25}/>
      <h2 id="faces-ask-title">{t('Encuentra a alguien en todas tus fotos')}</h2>
      <p id="faces-ask-text">{t('CocoWash mira las caras de tu fototeca. Así ves las fotos de una persona o le tapas la cara.')}</p>
      <ul className="tracking-ask-facts">
        <li><span className="tracking-ask-icon"><DeviceMobileIcon size={18} weight="bold"/></span>{t('Las caras se analizan en este iPhone y no salen de él.')}</li>
        <li><span className="tracking-ask-icon"><TrashIcon size={18} weight="bold"/></span>{t('Puedes borrarlo todo cuando quieras. Tus fotos no cambian.')}</li>
      </ul>
      <button ref={button} type="button" className="ob-next tracking-ask-next" onClick={() => { haptic('light'); answer(true); }}><span className="ob-next-label">{t('Buscar caras')}</span></button>
      <div className="faces-ask-more"><button type="button" className="text-button" onClick={() => answer(false)}>{t('Ahora no')}</button>
        <button type="button" className="text-button" onClick={() => void openLink(privacyUrl()).catch(() => {})}>{t('Política de privacidad')}</button></div>
    </motion.section>
  </motion.div>;
}
