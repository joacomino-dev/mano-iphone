import { useEffect, useRef, useState, type ReactNode } from 'react';
import { CheckIcon, ProhibitIcon, ShuffleIcon } from '@phosphor-icons/react';
import { Faces, type Person } from './faces';
import { haptic } from './haptics';
import { t, tn } from './i18n';
import { Morph } from './Motion';
import { FaceCut } from './PeopleBits';
import type { FacesView } from './useFaces';
import { ANY_EMOJI, VEIL_EMOJIS, readVeil, writeVeil, type VeilLook } from './veilStyle';

const LOOKS: [VeilLook, () => string][] = [['heart', () => t('Corazón')], ['emoji', () => t('Emoji')], ['pixels', () => t('Pixelado')], ['band', () => t('Banda')]];

/** «Tapar su cara» (user, 2026-12-29): one touch on this person's page and nobody sees that face in the app
 * any more. Each way is shown on the face itself, drawn by the same code that covers the photos. */
export function VeilPicker({ person, faces }: { person: Person; faces: FacesView }) {
  // What was just chosen, until the phone says the same.
  const [now, setNow] = useState(person.veil), [failed, setFailed] = useState(false), turn = useRef(0);
  useEffect(() => { if (!turn.current) setNow(person.veil); }, [person.veil]);
  const is = now ? readVeil(now) : undefined, emoji = useRef(VEIL_EMOJIS[0]); if (is?.emoji) emoji.current = is.emoji;
  const choose = async (veil: string | undefined) => {
    if (veil === now) return; const mine = ++turn.current; setNow(veil); setFailed(false); haptic(veil ? 'light' : 'selection');
    try { await Faces.veil({ person: person.id, ...(veil ? { veil } : {}) }); await faces.refresh(); } catch { if (mine === turn.current) { setNow(person.veil); setFailed(true); } }
    if (mine === turn.current) turn.current = 0;
  };
  const look = (kind: VeilLook) => void choose(writeVeil({ look: kind, emoji: emoji.current, head: !!is?.head }));
  const photos = person.sure.length + person.unsure.length;
  return <section className="people-part veil-part" aria-labelledby="veil-title"><h3 id="veil-title">{t('Tapar su cara')}</h3>
    <div className="veil-looks" role="group" aria-labelledby="veil-title">
      <Option on={!now} name={t('Sin tapar')} press={() => void choose(undefined)}>{now ? <span className="face-cut" aria-hidden="true"><ProhibitIcon weight="bold"/></span> : <FaceCut face={person.cover}/>}</Option>
      {LOOKS.map(([kind, name]) => <Option key={kind} on={is?.look === kind} name={name()} press={() => look(kind)}><FaceCut face={person.cover} as={writeVeil({ look: kind, emoji: emoji.current, head: false })}/></Option>)}
    </div>
    <Morph id={is ? is.look === 'band' ? 'band' : is.look === 'emoji' ? 'emoji' : 'plain' : null} className="veil-fold"><div className="veil-more">
      {is?.look === 'emoji' && <div className="veil-emojis" role="group" aria-label={t('Emoji')}>{VEIL_EMOJIS.map(one => <button key={one} type="button" aria-pressed={is.emoji === one} aria-label={one} onClick={() => void choose(writeVeil({ ...is, emoji: one }))}>{one}</button>)}
        <button type="button" className="veil-any" aria-pressed={is.emoji === ANY_EMOJI} onClick={() => void choose(writeVeil({ ...is, emoji: ANY_EMOJI }))}><ShuffleIcon size={17} weight="bold"/>{t('Uno distinto en cada foto')}</button></div>}
      {is && is.look !== 'band' && <div className="filter-chips chip-grid cols-2" role="group" aria-label={t('Cuánto se tapa')}>{[false, true].map(head => <button key={String(head)} type="button" aria-pressed={is.head === head} onClick={() => void choose(writeVeil({ ...is, head }))}>{head ? t('Con el pelo') : t('Solo la cara')}</button>)}</div>}
      <p>{is?.look === 'band' ? t('Con la banda se la reconoce casi siempre. Para que no se sepa quién es, elige otra.') : tn('veiledIn', photos)}</p>
    </div></Morph>
    <Morph id={failed ? 'failed' : null}><p className="people-fine" role="alert">{t('No se pudo guardar. Prueba otra vez.')}</p></Morph>
  </section>;
}
function Option({ on, name, press, children }: { on: boolean; name: string; press: () => void; children: ReactNode }) {
  return <button type="button" className="veil-look" aria-pressed={on} onClick={press}><span className="strip-ring">{children}<span className="strip-check" aria-hidden="true"><CheckIcon size={11} weight="bold"/></span></span><span className="veil-name">{name}</span></button>;
}
