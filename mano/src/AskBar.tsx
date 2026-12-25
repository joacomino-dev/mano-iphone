import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { MagnifyingGlassIcon, MicrophoneIcon, StopIcon, XIcon } from '@phosphor-icons/react';
import { askedFor, askFilter, otherReading, understand, warmAsk, type Ask, type Named } from './ask';
import { useDictation } from './dictation';
import type { Filter } from './domain';
import { filterChips } from './filterChips';
import { haptic } from './haptics';
import { formatNumber, lang, locale, t } from './i18n';
import { isNative, Library } from './library';
import { complete, fromReading, MODEL_WAIT_MS } from './askModel';
import { onAndroid } from './locales/android';
import { KeyboardInput, useKeyboard } from './mobile';
import { Morph, Ring } from './Motion';

/** «Pídelo con tus palabras» (user, 2026-12-24): a phrase becomes the filters below, each one a chip
 * that comes off with a tap. It changes the same draft as the bar and the cards, so all three always
 * say the same; what was not understood is said, and nothing is sent anywhere. */
type Props = { people?: readonly Named[]; draft: Filter; change: (filter: Filter) => void; first?: Date; unseen: number; seeing: boolean };
const PAUSE_MS = 260, MODEL_PAUSE_MS = 700;
/** Asked once and there is none: not asked again until the app is opened again. */
let noModel = false;
async function secondReading(text: string, rules: Ask): Promise<Ask> {
  if (!isNative || onAndroid() || noModel || !rules.unknown.length) return rules;
  try {
    const answer = await Promise.race([Library.understand({ text, unknown: rules.unknown, language: lang }), new Promise<null>(resolve => setTimeout(() => resolve(null), MODEL_WAIT_MS))]);
    if (answer && answer.state !== 'ready') noModel = true;
    return answer?.reading ? complete(rules, fromReading(answer.reading, text)) : rules;
  } catch { noModel = true; return rules; }
}
export function AskBar({ people = [], draft, change, first, unseen, seeing }: Props) {
  const [text, setText] = useState(''), [asked, setAsked] = useState<Ask | null>(null);
  // The filters from before the phrase: what remains when it is erased.
  const before = useRef(draft), timer = useRef(0), latest = useRef(draft); latest.current = draft;
  useEffect(() => { let here = true; warmAsk(lang, run => window.setTimeout(() => { if (here) run(); }, 120)); return () => { here = false; window.clearTimeout(timer.current); }; }, []);
  // Only the last phrase counts: an answer about an earlier one is dropped.
  const turnOf = useRef(0), [thinking, setThinking] = useState(false);
  const [heard, setHeard] = useState('');
  const show = (next: Ask): Filter => { const filter = askedFor(next) ? askFilter(next, new Date(), first, latest.current.geek) : before.current; setAsked(next); change(filter); return filter; };
  const read = (value: string, now = false) => {
    window.clearTimeout(timer.current); const mine = ++turnOf.current; setThinking(false);
    if (!value.trim()) { setAsked(null); change(before.current); return; }
    const rules = understand(value, lang, people), made = JSON.stringify(show(rules)); setHeard(value);
    if (!isNative || onAndroid() || noModel || !rules.unknown.length) return;
    timer.current = window.setTimeout(() => {
      setThinking(true);
      void secondReading(value, rules).then(next => {
        if (mine !== turnOf.current) return; setThinking(false);
        // A chip taken off meanwhile is the person's word: it is not put back.
        if (next !== rules && JSON.stringify(latest.current) === made) show(next);
      });
    }, now ? 0 : MODEL_PAUSE_MS);
  };
  const type = (value: string) => {
    if (!text.trim()) before.current = latest.current;
    setText(value); window.clearTimeout(timer.current); turnOf.current++; setThinking(false);
    if (value.trim()) timer.current = window.setTimeout(() => read(value), PAUSE_MS); else read(value);
  };
  // Said out loud, the phrase appears as if it were typed; at the end it is read at once.
  const voice = useDictation({ hear: type, done: words => { setText(words); read(words, true); } });
  const write = (value: string) => { voice.cancel(); voice.forget(); type(value); };
  const press = (e: KeyboardEvent<HTMLInputElement>) => { if (e.key === 'Enter') { e.preventDefault(); read(text, true); e.currentTarget.blur(); } };
  const clear = () => { haptic('selection'); voice.forget(); setText(''); read(''); };
  const hearing = voice.ear !== 'off';

  // Chips while there is a phrase, or something on that neither the bar nor the cards can show.
  const chips = asked || draft.about?.length ? filterChips(draft, new Date(), first, people) : [];
  const other = otherReading(asked?.when), dated = !!other && chips.some(c => c.id === 'date'), since = !!other && other.mode === 'that';
  const turn = () => { if (!asked || !other) return; haptic('selection'); const next = { ...asked, when: other }; setAsked(next); const { dateRange, from, to } = askFilter(next, new Date(), first); change({ ...latest.current, dateRange, from, to }); };
  const list = (words: string[]) => new Intl.ListFormat(locale, { type: 'conjunction' }).format(words.map(w => `«${w}»`));
  const notes = [
    voice.ear === 'downloading' && t('Preparando el dictado: la primera vez, el iPhone descarga tu idioma de Apple.'),
    voice.issue === 'denied' && t('CocoWash no tiene permiso para usar el micrófono.'),
    voice.issue === 'silent' && t('No oí nada. Toca el micrófono y prueba otra vez.'),
    voice.issue === 'failed' && t('El dictado no funciona ahora. Puedes escribirlo.'),
    asked && !askedFor(asked) && !asked.unknown.length && !asked.cannot.length && t('No hay ningún filtro en esa frase.'),
    asked?.unknown.length && t('No entendí: {words}', { words: list(asked.unknown) }),
    asked?.cannot.length && t('No tengo un filtro para: {words}', { words: list(asked.cannot) }),
    draft.about?.length && (onAndroid() ? t('En este teléfono aún no puedo ver qué sale en cada foto.') : seeing && unseen > 0 && t('Quedan {n} por mirar: pueden salir más.', { n: formatNumber(unseen) })),
  ].filter((note): note is string => !!note);
  const field = { value: text, enterKeyHint: 'search' as const, maxLength: 160, autoComplete: 'off', placeholder: voice.ear === 'listening' ? t('Te escucho…') : t('Pídelo: fotos de ayer con mi perro'), 'aria-label': t('Pídelo con tus palabras'), onKeyDown: press };
  return <div className="ask" role="search" data-heard={heard}>
    <div className="ask-field"><MagnifyingGlassIcon size={19} weight="bold" aria-hidden="true"/>
      {isNative ? <input type="text" {...field} onChange={e => write(e.target.value)}/> : <PreviewInput {...field} change={write}/>}
      {thinking && <Ring size={18}/>}
      {/* One place at the end of the field: speak, stop, or erase what is there. */}
      {hearing ? <button type="button" className={`ask-mic is-${voice.ear}`} onClick={() => void voice.start()} aria-label={t('Dejar de escuchar')}>{voice.ear === 'listening' ? <StopIcon size={16} weight="fill"/> : <Ring size={18}/>}</button>
        : text ? <button type="button" className="ask-clear" onClick={clear} aria-label={t('Borrar la frase')}><XIcon size={15} weight="bold"/></button>
        : voice.ready && <button type="button" className="ask-mic" onClick={() => void voice.start()} aria-label={t('Decirlo en voz alta')}><MicrophoneIcon size={20} weight="bold"/></button>}</div>
    <Morph id={chips.length || notes.length ? 'said' : null} className="ask-fold"><div className="ask-said">
      {chips.length > 0 && <ul className="ask-chips" aria-label={t('Lo que entendí')}>{chips.map(chip => <li key={chip.id}><button type="button" className="ask-chip" data-chip={chip.id} aria-label={t('Quitar: {what}', { what: chip.label })} onClick={() => { haptic('selection'); change({ ...latest.current, ...chip.clear }); }}><span>{chip.label}</span><XIcon size={12} weight="bold" aria-hidden="true"/></button></li>)}</ul>}
      {/* «Hace 5 días» is that day; «los últimos 5 días», a stretch. One tap goes to the other. */}
      {dated && <div className="ask-reading" role="group" aria-label={t('Fecha')}><button type="button" aria-pressed={!since} onClick={() => since && turn()}>{t('Solo entonces')}</button><button type="button" aria-pressed={since} onClick={() => !since && turn()}>{t('Desde entonces')}</button></div>}
      {notes.length > 0 && <div className="ask-notes" role="status">{notes.map(note => <p key={note}>{note}</p>)}{voice.issue === 'denied' && <button type="button" className="text-button" onClick={() => void Library.openSettings().catch(() => {})}>{t('Abrir Ajustes')}</button>}</div>}
      <span className="sr-only" role="status">{voice.ear === 'listening' ? t('Te escucho…') : ''}</span>
    </div></Morph>
  </div>;
}
function PreviewInput({ change, ...field }: { value: string; change: (value: string) => void; onKeyDown: (e: KeyboardEvent<HTMLInputElement>) => void; placeholder: string }) {
  const keyboard = useKeyboard();
  return <KeyboardInput {...field} onChange={e => change(e.target.value)} onBlur={() => keyboard.hide()}/>;
}
