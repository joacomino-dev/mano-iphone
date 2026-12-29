import { useEffect, useRef } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { useAndroidBack } from './androidBack';
import { Character } from './Characters';
import { haptic } from './haptics';
import { t } from './i18n';

export type ShareChoice = 'veiled' | 'original' | null;
/** `photos` and `videos`: where somebody with a covered face comes out; `rest`: how many more there are. */
export type ShareQuestion = { photos: number; videos: number; rest: number; answer: (choice: ShareChoice) => void };

/** What is shared leaves CocoWash, and the photo in Photos is not covered: before it goes, one has to say
 * which of the two. A video cannot be covered, only sent as it is or left out. */
export function ShareAsk({ ask }: { ask: ShareQuestion | null }) {
  const reduced = useReducedMotion(), button = useRef<HTMLButtonElement>(null);
  useAndroidBack(!!ask, () => ask?.answer(null));
  useEffect(() => { if (!ask) return; const timer = window.setTimeout(() => button.current?.focus(), 350), escape = (e: KeyboardEvent) => { if (e.key === 'Escape') ask.answer(null); };
    document.addEventListener('keydown', escape); return () => { window.clearTimeout(timer); document.removeEventListener('keydown', escape); }; }, [ask]);
  if (!ask) return null;
  const say = (choice: ShareChoice) => { haptic(choice ? 'light' : 'selection'); ask.answer(choice); };
  // Nothing would be left of what was chosen: only videos where they come out.
  const alone = !ask.photos && !ask.rest;
  const why = alone ? t('Un vídeo no se puede tapar: se comparte como está en Fotos.') : ask.photos ? t('Solo la tapa CocoWash: en Fotos sigue como siempre. Elige cuál compartes.') : '';
  return <motion.div className="tracking-ask faces-ask share-ask" role="dialog" aria-modal="true" aria-labelledby="share-ask-title" aria-describedby="share-ask-text"
    initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: reduced ? .12 : .24 }}>
    <motion.section className="tracking-ask-card paper" initial={reduced ? { opacity: 0 } : { opacity: 0, y: 48 }} animate={{ opacity: 1, y: 0 }}
      transition={reduced ? { duration: .12 } : { type: 'spring', stiffness: 320, damping: 30, delay: .06 }}>
      <Character pose="coqui-think" height={112} className="tracking-ask-coqui" delay={.25}/>
      <h2 id="share-ask-title">{t('Sale alguien con la cara tapada')}</h2>
      <p id="share-ask-text">{[why, !alone && ask.videos ? t('Los vídeos donde sale no se pueden tapar: se quedan fuera.') : ''].filter(Boolean).join(' ')}</p>
      <button ref={button} type="button" className="ob-next tracking-ask-next" onClick={() => say(alone ? 'original' : 'veiled')}><span className="ob-next-label">{alone ? t('Compartir sin tapar') : ask.photos ? t('Compartir tapada') : t('Compartir el resto')}</span></button>
      <div className="faces-ask-more">{!alone && <button type="button" className="text-button" onClick={() => say('original')}>{ask.videos ? t('Compartir todo sin tapar') : t('Compartir sin tapar')}</button>}
        <button type="button" className="text-button" onClick={() => say(null)}>{t('Cancelar')}</button></div>
    </motion.section>
  </motion.div>;
}
