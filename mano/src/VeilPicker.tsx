import { useEffect, useRef, useState, type ReactNode } from 'react';
import { CheckIcon, ProhibitIcon, ShuffleIcon, SmileyIcon } from '@phosphor-icons/react';
import { Faces, type Person } from './faces';
import { haptic } from './haptics';
import { t, tn } from './i18n';
import { isNative } from './library';
import { Morph } from './Motion';
import { FaceCut } from './PeopleBits';
import type { FacesView } from './useFaces';
import { ANY_EMOJI, VEIL_EMOJIS, firstEmoji, keepEmoji, myEmojis, readVeil, writeVeil, type VeilLook } from './veilStyle';

const LOOKS: [VeilLook, () => string][] = [['emoji', () => t('Emoji')], ['pixels', () => t('Pixelado')], ['band', () => t('Banda')]];

/** «Tapar su cara» (user, 2026-12-29): one touch on this person's page and nobody sees that face in the app
 * any more. Each way is shown on the face itself, drawn by the same code that covers the photos. */
export function VeilPicker({ person, faces }: { person: Person; faces: FacesView }) {
  // What was just chosen, until the phone says the same.
  const [now, setNow] = useState(person.veil), [failed, setFailed] = useState(false), turn = useRef(0);
  // «Cualquier emoji»: on the iPhone's own keyboard; without it, written or pasted here.
  const [writing, setWriting] = useState(false), [mine, setMine] = useState(myEmojis);
  useEffect(() => { if (!turn.current) setNow(person.veil); }, [person.veil]);
  const is = now ? readVeil(now) : undefined, emoji = useRef(VEIL_EMOJIS[0]); if (is?.emoji) emoji.current = is.emoji;
  const choose = async (veil: string | undefined) => {
    if (veil === now) return; const mine = ++turn.current; setNow(veil); setFailed(false); haptic(veil ? 'light' : 'selection');
    try { await Faces.veil({ person: person.id, ...(veil ? { veil } : {}) }); await faces.refresh(); } catch { if (mine === turn.current) { setNow(person.veil); setFailed(true); } }
    if (mine === turn.current) turn.current = 0;
  };
  const put = (one: string) => { setWriting(false); void choose(writeVeil('emoji', one)); };
  const found = (one: string) => { keepEmoji(one); setMine(myEmojis()); put(one); };
  const seek = async () => {
    haptic('selection'); if (writing) { setWriting(false); return; }
    const { emoji: one, keyboard } = await Faces.emoji({ title: t('Elige un emoji'), cancel: t('Cancelar') }).catch(() => ({ emoji: undefined, keyboard: false }));
    if (one) found(one); else if (keyboard === false) setWriting(true);
  };
  const photos = person.sure.length + person.unsure.length;
  // Whatever covers this face is among them, wherever it was chosen.
  const row = [...new Set([...(is?.emoji && is.emoji !== ANY_EMOJI && !VEIL_EMOJIS.includes(is.emoji) && !mine.includes(is.emoji) ? [is.emoji] : []), ...mine, ...VEIL_EMOJIS])].slice(0, 12);
  if (is?.emoji && is.emoji !== ANY_EMOJI && !row.includes(is.emoji)) row[11] = is.emoji;
  return <section className="people-part veil-part" aria-labelledby="veil-title"><h3 id="veil-title">{t('Tapar su cara')}</h3>
    <div className="veil-looks" role="group" aria-labelledby="veil-title">
      <Option on={!now} name={t('Sin tapar')} press={() => void choose(undefined)}>{now ? <span className="face-cut" aria-hidden="true"><ProhibitIcon weight="bold"/></span> : <FaceCut face={person.cover}/>}</Option>
      {LOOKS.map(([kind, name]) => <Option key={kind} on={is?.look === kind} name={name()} press={() => void choose(writeVeil(kind, emoji.current))}><FaceCut face={person.cover} as={writeVeil(kind, emoji.current)}/></Option>)}
    </div>
    <Morph id={is ? is.look === 'band' ? 'band' : is.look === 'emoji' ? 'emoji' : 'plain' : null} className="veil-fold"><div className="veil-more">
      {is?.look === 'emoji' && <div className="veil-emojis" role="group" aria-label={t('Emoji')}>
        <button type="button" className="veil-any is-seek" aria-expanded={writing} onClick={() => void seek()}><SmileyIcon size={19} weight="bold"/>{t('Buscar cualquier emoji')}</button>
        {writing && <label className="veil-write"><input type="text" autoFocus autoComplete="off" autoCorrect="off" spellCheck={false} aria-label={t('Elige un emoji')} placeholder={t('Escribe o pega un emoji')} value="" onChange={e => { const one = firstEmoji(e.currentTarget.value); if (one) found(one); }} onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); setWriting(false); } }}/>
          {isNative && <span>{t('Este iPhone tiene apagado el teclado de emojis. Se enciende en Ajustes › General › Teclado › Teclados.')}</span>}</label>}
        {row.map(one => <button key={one} type="button" aria-pressed={is.emoji === one} aria-label={one} onClick={() => put(one)}>{one}</button>)}
        <button type="button" className="veil-any" aria-pressed={is.emoji === ANY_EMOJI} onClick={() => put(ANY_EMOJI)}><ShuffleIcon size={17} weight="bold"/>{t('Uno distinto en cada foto')}</button></div>}
      <p>{is?.look === 'band' ? t('Con la banda se la reconoce casi siempre. Para que no se sepa quién es, elige otra.') : tn('veiledIn', photos)}</p>
    </div></Morph>
    <Morph id={failed ? 'failed' : null}><p className="people-fine" role="alert">{t('No se pudo guardar. Prueba otra vez.')}</p></Morph>
  </section>;
}
function Option({ on, name, press, children }: { on: boolean; name: string; press: () => void; children: ReactNode }) {
  return <button type="button" className="veil-look" aria-pressed={on} onClick={press}><span className="strip-ring">{children}<span className="strip-check" aria-hidden="true"><CheckIcon size={11} weight="bold"/></span></span><span className="veil-name">{name}</span></button>;
}
