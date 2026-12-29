import { useEffect, useState, type KeyboardEvent } from 'react';
import { CheckIcon, MaskHappyIcon, UserIcon } from '@phosphor-icons/react';
import { faceCut, type Person, type Spot } from './faces';
import { t } from './i18n';
import { isNative } from './library';
import { KeyboardInput, useKeyboard } from './mobile';
import { useVeilTurn } from './veil';
import type { Veil } from './veilStyle';
import './people.css';

/** What «Personas» shares between its page, the filters and the photo held large. */
export const personName = (person?: Pick<Person, 'name'>) => person?.name || t('Sin nombre');

/** Fetched when it is on screen; until then, and if it cannot be, a silhouette. `as`: faces.ts, `faceCut`. */
export function useCut(face: number | undefined, size: number, room: number, as?: 'bare' | Veil) {
  const turn = useVeilTurn(), veils = as ? 0 : turn;
  const [cut, setCut] = useState<{ face: number; src: string; at?: Spot; lost?: boolean }>();
  useEffect(() => {
    if (face === undefined) return; let here = true;
    faceCut(face, size, room, as).then(one => { if (here) setCut({ face, ...one }); }).catch(() => { if (here) setCut({ face, src: '', lost: true }); });
    return () => { here = false; };
  }, [face, size, room, as, veils]);
  return cut?.face === face ? cut : undefined;
}
export function FaceCut({ face, size = 240, room = 1.7, as, className = '' }: { face?: number; size?: number; room?: number; as?: 'bare' | Veil; className?: string }) {
  const cut = useCut(face, size, room, as);
  return <span className={`face-cut ${className}`} aria-hidden="true"><UserIcon weight="fill"/>{cut?.src && <img src={cut.src} alt="" draggable={false}/>}</span>;
}

/** On the portrait of somebody whose face is covered in the app. */
export const VeilMark = () => <span className="veil-mark" aria-hidden="true"><MaskHappyIcon weight="fill"/></span>;

/** The people one can filter by: round portraits, several at once. */
export function PeopleStrip({ people, chosen, change }: { people: Person[]; chosen: readonly string[]; change: (who: string[]) => void }) {
  return <div className="people-strip" role="group" aria-label={t('Personas')}>{people.map(one => { const on = chosen.includes(one.id);
    return <button key={one.id} type="button" className="strip-person" aria-pressed={on} onClick={() => change(on ? chosen.filter(id => id !== one.id) : [...chosen, one.id])}>
      <span className="strip-ring"><FaceCut face={one.cover}/><span className="strip-check" aria-hidden="true"><CheckIcon size={11} weight="bold"/></span></span><span className="strip-name">{personName(one)}</span>
    </button>; })}</div>;
}

type Field = { value: string; change: (value: string) => void; placeholder: string; label: string; done?: () => void };
export function NameInput({ value, change, placeholder, label, done }: Field) {
  const field = { value, placeholder, 'aria-label': label, maxLength: 60, autoComplete: 'off', autoCapitalize: 'words', enterKeyHint: 'done' as const, onKeyDown: (e: KeyboardEvent<HTMLInputElement>) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); done?.(); } } };
  return isNative ? <input type="text" {...field} onChange={e => change(e.target.value)}/> : <PreviewName {...field} change={change}/>;
}
function PreviewName({ change, ...field }: { value: string; placeholder: string; change: (value: string) => void }) {
  const keyboard = useKeyboard();
  return <KeyboardInput {...field} onChange={e => change(e.target.value)} onBlur={() => keyboard.hide()}/>;
}
