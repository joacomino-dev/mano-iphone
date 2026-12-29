import { useEffect, useMemo, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { animate, motion, useMotionValue, useReducedMotion, useTransform } from 'motion/react';
import { AddressBookIcon, ArrowCounterClockwiseIcon, CheckIcon, DeviceMobileIcon, PencilSimpleIcon, PlusIcon, QuestionIcon, TrashIcon, XIcon } from '@phosphor-icons/react';
import { Character } from './Characters';
import type { Asset } from './domain';
import { Faces, type FaceQuestion, type Person, type Suggestion } from './faces';
import { haptic } from './haptics';
import { formatNumber, t, tn } from './i18n';
import { thumbnail } from './library';
import { openLink, privacyUrl } from './links';
import { MOVE, Morph, Pages, Ring } from './Motion';
import { FaceCut, NameInput, personName, useCut, VeilMark } from './PeopleBits';
import { PEOPLE_HOME, peopleBack, type PeoplePage } from './peoplePages';
import { releaseVelocity, swipeDecision, swipeZone, type Sample } from './swipe';
import type { FacesView } from './useFaces';
import { useVeilVersion } from './veil';
import { VeilPicker } from './VeilPicker';

/** «Personas» (user, 2026-12-24): one touches a face, says who it is, and the app looks for them in the
 * whole library, asking when in doubt. Everything happens on the iPhone (faces.ts). */
type Props = { faces: FacesView; assets: Asset[]; page: PeoplePage; setPage: (page: PeoplePage) => void; seePhotos: (person: string) => void; scroller: () => HTMLElement | null };
/** Questions in one sitting: after these it stops and says how it is going. */
const SITTING = 10;

export function PeoplePanel(props: Props) {
  const { faces, page, setPage } = props, person = 'id' in page ? faces.people.find(one => one.id === page.id) : undefined;
  // Forgotten, here or elsewhere: there is no page of nobody.
  const gone = 'id' in page && faces.loaded && !person; useEffect(() => { if (gone) setPage(PEOPLE_HOME); }, [gone]);
  if (faces.state !== 'ready') return <Welcome faces={faces}/>;
  const pages = [{ id: 'home', keep: true, content: <Home {...props}/> },
    { id: 'group', content: page.at === 'group' ? <Group {...props} given={page.faces} touched={!!page.touched}/> : <Kept/> },
    { id: 'person', content: person ? <PersonPage key={person.id} {...props} person={person}/> : <Kept/> },
    { id: 'ask', content: page.at === 'ask' && person ? <Questions key={person.id} {...props} person={person}/> : <Kept/> }];
  return <Pages deep active={page.at} scroller={props.scroller} back={page.at === 'home' || page.at === 'ask' ? undefined : () => { haptic('selection'); setPage(peopleBack(page)); }} pages={pages.map(one => ({ ...one, content: <Still active={page.at === one.id}>{one.content}</Still> }))}/>;
}
const Kept = () => null;
/** The page that leaves keeps what it showed while it slides away. */
function Still({ active, children }: { active: boolean; children: ReactNode }) { const last = useRef(children); if (active) last.current = children; return <>{last.current}</>; }

/** Before anything is looked at: what it does, where it happens, and a yes that means yes. */
function Welcome({ faces }: { faces: FacesView }) {
  const getting = faces.fetching !== undefined;
  return <div className="people people-welcome">
    <div className="people-stage" aria-hidden="true"><span className="stage-dot"/><Character pose="coqui-photos" height={148}/><span className="stage-dot"/></div>
    <h3>{t('Encuentra a alguien en todas tus fotos')}</h3>
    <p>{t('Toca una cara y di quién es. CocoWash la busca en tu fototeca y te pregunta cuando duda.')}</p>
    <ul className="people-facts">
      <li><DeviceMobileIcon size={20} weight="bold"/><span>{t('Las caras se analizan en este iPhone y no salen de él.')}</span></li>
      <li><TrashIcon size={20} weight="bold"/><span>{t('Puedes borrarlo todo cuando quieras. Tus fotos no cambian.')}</span></li>
    </ul>
    <button type="button" className="sheet-action" disabled={getting} aria-busy={getting} onClick={() => { haptic('light'); void faces.enable(); }}>{getting ? <><Ring size={20} value={faces.fetching || undefined}/>{t('Preparando…')}</> : faces.state === 'missing' ? t('Descargar de nuevo') : t('Activar Personas')}</button>
    <Morph id={faces.failed ? 'failed' : faces.download ? 'size' : null}><p className="people-fine" role="status">{faces.failed ? t('No se pudo descargar. Revisa la conexión y prueba otra vez.') : t('Descarga 57 MB una sola vez.')}</p></Morph>
    <button type="button" className="text-button" onClick={() => void openLink(privacyUrl()).catch(() => {})}>{t('Política de privacidad')}</button>
  </div>;
}

function Home({ faces, setPage }: Props) {
  const [erasing, setErasing] = useState(false), { people, suggestions, looking, left, total } = faces, done = total - left;
  const empty = faces.loaded && !people.length && !suggestions.length;
  return <div className="people">
    <Morph id={looking || faces.broken ? 'looking' : null} className="analysis-fold"><div className="analysis" role="status">{faces.broken ? <QuestionIcon size={26}/> : <Ring size={26} value={total ? done / total : undefined}/>}<span>
      <strong>{faces.broken ? t('No he podido seguir mirando') : t('Mirando quién sale en tus fotos')}</strong>
      <small>{faces.broken ? t('Vuelve a abrir CocoWash para intentarlo otra vez.') : faces.waiting === 'heat' ? t('El iPhone está caliente. Sigo en cuanto se enfríe.') : faces.waiting === 'power' ? t('Ahorro de batería activado. Sigo cuando lo quites.') : faces.waiting ? t('El iPhone necesita memoria. Sigo en un momento.') : t('{done} de {total}. Puedes seguir mientras.', { done: formatNumber(done), total: formatNumber(total) })}</small></span></div></Morph>
    {people.length > 0 && <section className="people-part" aria-label={t('Tus personas')}><h3>{t('Tus personas')}</h3>
      <div className="people-grid">{people.map(one => <button key={one.id} type="button" className="person" data-person={one.id} onClick={() => { haptic('selection'); setPage({ at: 'person', id: one.id }); }}>
        <span className="person-ring"><FaceCut face={one.cover}/>{one.questions > 0 && <span className="person-doubts"><span aria-hidden="true">{one.questions > 99 ? '99+' : formatNumber(one.questions)}</span><span className="sr-only">{tn('doubts', one.questions)}</span></span>}{one.veil && <><VeilMark/><span className="sr-only">{t('Cara tapada')}</span></>}</span>
        <strong>{personName(one)}</strong><small>{tn('photos', one.sure.length)}</small></button>)}</div></section>}
    {suggestions.length > 0 && <section className="people-part" aria-label={t('¿Quién es?')}><h3>{t('¿Quién es?')}</h3><p>{t('Salen a menudo en tus fotos. Toca a quien quieras encontrar.')}</p>
      <div className="people-grid is-unknown">{suggestions.map(one => <Unknown key={one.face} one={one} open={() => { haptic('selection'); setPage({ at: 'group', faces: one.faces }); }}/>)}</div></section>}
    {empty && <div className="people-empty"><Character pose={looking ? 'coqui-think' : 'coqui-shrug'} height={104}/><p>{looking ? t('En cuanto alguien salga en varias fotos, aparecerá aquí.') : t('Nadie sale en cuatro fotos o más. También puedes abrir una foto en grande y tocar «¿Quién sale?».')}</p></div>}
    <footer className="people-foot">
      {faces.cloud > 0 && !looking && <p>{tn('cloudFaces', faces.cloud)}</p>}
      <p>{t('Las caras se analizan en este iPhone y no salen de él.')}</p>
      <Sure open={erasing} ask={t('Borrar todo lo de Personas')} text={people.some(one => one.veil) ? t('Se borran las personas, sus nombres y lo aprendido de sus caras. Ninguna cara seguirá tapada en CocoWash.') : t('Se borran las personas, sus nombres y lo aprendido de sus caras. Tus fotos no cambian.')} yes={t('Borrar todo')} toggle={setErasing} act={() => void faces.erase()}/>
    </footer>
  </div>;
}
function Unknown({ one, open }: { one: Suggestion; open: () => void }) {
  return <button type="button" className="person" onClick={open} aria-label={t('¿Quién es? {photos}', { photos: tn('photos', one.photos) })}><span className="person-ring"><FaceCut face={one.face} as="bare"/><span className="person-add" aria-hidden="true"><PlusIcon size={13} weight="bold"/></span></span><small>{tn('photos', one.photos)}</small></button>;
}
/** Something that cannot be undone: the button turns into the question, in its place. */
function Sure({ open, toggle, ask, text, yes, act }: { open: boolean; toggle: (open: boolean) => void; ask: string; text: string; yes: string; act: () => void }) {
  return <Morph id={open ? 'sure' : 'ask'} order={open ? 1 : 0} className="sure-fold">{open
    ? <div className="sure" role="group" aria-label={ask}><p>{text}</p><div className="sure-actions"><button type="button" className="sheet-action secondary" onClick={() => { haptic('selection'); toggle(false); }}>{t('Cancelar')}</button><button type="button" className="sheet-action danger" onClick={() => { haptic('light'); toggle(false); act(); }}>{yes}</button></div></div>
    : <button type="button" className="text-button is-danger" onClick={() => { haptic('selection'); toggle(true); }}><TrashIcon size={16} weight="bold"/>{ask}</button>}</Morph>;
}

/** «Elegir de Contactos»: Apple's own list; only the one chosen comes back. */
function ContactButton({ linked, pick }: { linked: boolean; pick: (contact: string, name: string) => void }) {
  return <button type="button" className={`people-contact${linked ? ' is-on' : ''}`} onClick={() => { haptic('selection'); void Faces.contact().then(({ contact, name }) => { if (contact) pick(contact, name ?? ''); }).catch(() => {}); }}>
    <AddressBookIcon size={18} weight="bold"/>{linked ? t('Vinculada a un contacto') : t('Elegir de Contactos')}{linked && <CheckIcon size={14} weight="bold"/>}</button>;
}

/** The faces the app believes are one person: take out those that are not, and say who it is. */
function Group({ given, touched, faces, setPage }: Props & { given: number[]; touched: boolean }) {
  const [out, setOut] = useState<number[]>([]), [name, setName] = useState(''), [contact, setContact] = useState<string>(), [busy, setBusy] = useState(false), [failed, setFailed] = useState(false);
  const yes = given.filter(one => !out.includes(one)), no = given.filter(one => out.includes(one));
  const save = async (known?: Person) => {
    if (busy || !yes.length) return; setBusy(true); setFailed(false); haptic('light');
    try {
      let id = known?.id;
      if (id) { await Faces.answer({ person: id, faces: yes, yes: true }); if (no.length) await Faces.answer({ person: id, faces: no, yes: false }); }
      else id = (await Faces.learn({ name: name.trim(), ...(contact ? { contact } : {}), yes, no })).id;
      await faces.refresh(); setPage({ at: 'person', id });
    } catch { setFailed(true); setBusy(false); }
  };
  const skip = async () => { haptic('selection'); await Faces.ignore({ face: given[0] }).catch(() => {}); await faces.refresh().catch(() => {}); setPage(PEOPLE_HOME); };
  return <div className="people people-group">
    <h3>{given.length > 1 ? t('¿Son todas la misma persona?') : t('¿Cómo quieres que se llame?')}</h3>
    {given.length > 1 && <p>{t('Toca las que no lo sean. Cuanto mejor sea este grupo, menos me equivoco.')}</p>}
    <div className={`group-grid${given.length < 3 ? ' is-few' : ''}`}>{given.map((one, i) => { const off = out.includes(one), fixed = touched && i === 0 || given.length === 1;
      return <button key={one} type="button" className={`group-face${off ? ' is-out' : ''}`} aria-pressed={!off} disabled={fixed} aria-label={off ? t('Cara {n}: no es', { n: i + 1 }) : t('Cara {n}: sí es', { n: i + 1 })} onClick={() => { haptic('selection'); setOut(list => off ? list.filter(other => other !== one) : [...list, one]); }}>
        <FaceCut face={one} as="bare"/><span className="group-mark" aria-hidden="true">{off ? <XIcon size={13} weight="bold"/> : <CheckIcon size={13} weight="bold"/>}</span></button>; })}</div>
    {given.length > 1 && <h3>{t('¿Cómo quieres que se llame?')}</h3>}
    <div className="people-name"><NameInput value={name} change={setName} placeholder={t('Nombre')} label={t('¿Cómo quieres que se llame?')} done={() => void save()}/></div>
    <ContactButton linked={!!contact} pick={(id, called) => { setContact(id); if (called) setName(called); }}/>
    {faces.people.length > 0 && <div className="people-same"><p>{t('O es alguien que ya conozco:')}</p><div className="people-strip">{faces.people.map(one => <button key={one.id} type="button" className="strip-person" disabled={busy} onClick={() => void save(one)}><span className="strip-ring"><FaceCut face={one.cover}/></span><span className="strip-name">{personName(one)}</span></button>)}</div></div>}
    <button type="button" className="sheet-action" disabled={busy || !yes.length} aria-busy={busy} onClick={() => void save()}>{busy ? <><Ring size={20}/>{t('Buscando…')}</> : t('Buscar en mis fotos')}</button>
    <Morph id={failed ? 'failed' : null}><p className="people-fine" role="alert">{t('No se pudo guardar. Prueba otra vez.')}</p></Morph>
    {!touched && <button type="button" className="text-button" onClick={() => void skip()}>{t('No me interesa')}</button>}
  </div>;
}

function Shot({ asset, chosen, press, label }: { asset: Asset; chosen: boolean; press: () => void; label: string }) {
  const [src, setSrc] = useState(''), veil = useVeilVersion(asset.id);
  useEffect(() => { const stop = new AbortController(); thumbnail(asset, 320, false, false, stop.signal).then(value => { if (!stop.signal.aborted) setSrc(value); }).catch(() => { if (!stop.signal.aborted) setSrc(''); }); return () => stop.abort(); }, [asset.id, asset.modified, veil]);
  return <button type="button" className="person-shot" aria-pressed={chosen} aria-label={label} onClick={press}>{src && <img src={src} alt="" draggable={false}/>}</button>;
}
/** Covered, nobody could tell whether it is them: the face that was taken for theirs, as it is. */
function WhoIsIt({ asset, person }: { asset: string; person: string }) {
  const [face, setFace] = useState<number>();
  useEffect(() => { let here = true; Faces.here({ id: asset }).then(({ faces }) => { if (here) setFace(faces.find(one => one.person === person)?.face); }).catch(() => {}); return () => { here = false; }; }, [asset, person]);
  return <span className="person-ring"><FaceCut face={face} size={360} room={2.2} as="bare"/></span>;
}
const SHOWN = 12;
function PersonPage({ person, faces, assets, setPage, seePhotos }: Props & { person: Person }) {
  const [editing, setEditing] = useState(false), [name, setName] = useState(person.name), [forgetting, setForgetting] = useState(false), [wrong, setWrong] = useState<string>(), [fixed, setFixed] = useState<{ face: number }>();
  const mine = useMemo(() => { const sure = new Set(person.sure); return assets.filter(a => sure.has(a.id)).sort((a, b) => b.date - a.date); }, [assets, person.sure]);
  const rename = async (next: string, contact = person.contact) => { setEditing(false); if (next.trim() === person.name && contact === person.contact) return; await Faces.rename({ person: person.id, name: next.trim(), ...(contact ? { contact } : {}) }).catch(() => {}); await faces.refresh().catch(() => {}); };
  const notThem = async (id: string) => { haptic('light'); const { faces: here } = await Faces.here({ id }), one = here.find(f => f.person === person.id); setWrong(undefined); if (!one) return; await Faces.answer({ person: person.id, faces: [one.face], yes: false }); setFixed({ face: one.face }); await faces.refresh(); };
  const back = async () => { if (!fixed) return; haptic('selection'); await Faces.answer({ person: person.id, faces: [fixed.face] }); setFixed(undefined); await faces.refresh(); };
  const called = personName(person);
  return <div className="people person-page">
    <header><span className="person-ring is-large"><FaceCut face={person.cover} size={360}/>{person.veil && <VeilMark/>}</span>
      <Morph id={editing ? 'edit' : 'name'} className="person-title">{editing
        ? <div className="people-name"><NameInput value={name} change={setName} placeholder={t('Nombre')} label={t('Nombre')} done={() => void rename(name)}/><button type="button" className="name-done" aria-label={t('Guardar')} onClick={() => void rename(name)}><CheckIcon size={18} weight="bold"/></button></div>
        : <button type="button" className="person-name" onClick={() => { haptic('selection'); setName(person.name); setEditing(true); }} aria-label={t('Cambiar el nombre: {name}', { name: called })}><strong>{called}</strong><PencilSimpleIcon size={17} weight="bold"/></button>}</Morph>
      <ContactButton linked={!!person.contact} pick={(contact, picked) => void rename(person.name || picked, contact)}/></header>
    <Morph id={person.questions ? 'doubts' : null} className="doubts-fold"><button type="button" className="doubts" onClick={() => { haptic('selection'); setPage({ at: 'ask', id: person.id }); }}><QuestionIcon size={24} weight="bold"/><span><strong>{tn('doubts', person.questions)}</strong><small>{t('Responde unas pocas y acertaré más.')}</small></span><span className="doubts-go">{t('Responder')}</span></button></Morph>
    <button type="button" className="sheet-action" data-testid="see-person" disabled={!mine.length} onClick={() => seePhotos(person.id)}>{tn('seePhotos', mine.length)}</button>
    <VeilPicker person={person} faces={faces}/>
    {mine.length > 0 && <section className="people-part"><p>{t('¿Alguna está mal? Tócala.')}</p>
      <div className="person-shots">{mine.slice(0, SHOWN).map((a, i) => <Shot key={a.id} asset={a} chosen={wrong === a.id} label={t('Foto {n}', { n: i + 1 })} press={() => { haptic('selection'); setFixed(undefined); setWrong(now => now === a.id ? undefined : a.id); }}/>)}</div>
      <Morph id={wrong ? 'wrong' : fixed ? 'fixed' : null}>{wrong ? <div className="shot-wrong">{person.veil && <WhoIsIt asset={wrong} person={person.id}/>}<button type="button" className="sheet-action secondary" onClick={() => void notThem(wrong).catch(() => {})}><XIcon size={18} weight="bold"/>{t('En esta foto no sale {name}', { name: called })}</button></div> : <div className="person-fixed" role="status"><span>{t('Anotado.')}</span><button type="button" className="text-button" onClick={() => void back().catch(() => {})}><ArrowCounterClockwiseIcon size={16} weight="bold"/>{t('Deshacer')}</button></div>}</Morph></section>}
    <footer className="people-foot"><Sure open={forgetting} toggle={setForgetting} ask={t('Olvidar a esta persona')} text={person.veil ? t('Se borra lo aprendido de su cara, su nombre y tus respuestas. Su cara dejará de estar tapada.') : t('Se borra lo aprendido de su cara, su nombre y tus respuestas. Tus fotos no cambian.')} yes={t('Olvidar')} act={() => void Faces.forget({ person: person.id }).then(() => { setPage(PEOPLE_HOME); return faces.refresh(); }).catch(() => {})}/></footer>
  </div>;
}

/** «¿Es Ana?», one at a time, with the gesture of the pile: to the right yes, to the left no. */
function Questions({ person, faces, setPage, seePhotos }: Props & { person: Person }) {
  const reduced = !!useReducedMotion(), called = personName(person);
  const [now, setNow] = useState<FaceQuestion | null>(), [count, setCount] = useState(0), [last, setLast] = useState<{ face: number; question: FaceQuestion }>(), [failed, setFailed] = useState(false);
  const busy = useRef(false), [rest, setRest] = useState(false);
  const next = async () => { try { setNow((await Faces.question({ person: person.id })).question ?? null); } catch { setFailed(true); } };
  useEffect(() => { void next(); return () => { void faces.refresh().catch(() => {}); }; }, []);
  const x = useMotionValue(0), turn = useTransform(x, [-240, 240], [-12, 12]), yes = useTransform(x, [16, 64], [0, 1]), no = useTransform(x, [-64, -16], [1, 0]);
  const drag = useRef<{ id: number; x: number; y: number; zone: string; samples: Sample[] } | null>(null);
  const answer = async (value: boolean) => {
    if (busy.current || !now) return; busy.current = true; haptic(value ? 'light' : 'soft'); const was = now;
    try {
      const said = Faces.answer({ person: person.id, faces: [was.face], yes: value });
      // Without movement it only changes: an animation of no length would arrive after the next question.
      if (!reduced) await animate(x, (value ? 1 : -1) * 460, { ...MOVE, duration: .28 });
      await said; const { question = null } = await Faces.question({ person: person.id });
      setNow(question); setLast({ face: was.face, question: was }); setCount(count + 1); setRest((count + 1) % SITTING === 0); setFailed(false);
    } catch { setFailed(true); }
    x.jump(0); busy.current = false;
  };
  const undo = async () => { if (busy.current || !last) return; busy.current = true; haptic('selection'); try { await Faces.answer({ person: person.id, faces: [last.face] }); setNow(last.question); setLast(undefined); setCount(n => Math.max(0, n - 1)); } catch { setFailed(true); } busy.current = false; };
  const down = (e: PointerEvent<HTMLDivElement>) => { if (!e.isPrimary || busy.current) return; drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, zone: '', samples: [{ t: e.timeStamp, x: e.clientX, y: e.clientY }] }; };
  const move = (e: PointerEvent<HTMLDivElement>) => { const d = drag.current; if (!d || e.pointerId !== d.id) return; const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (Math.abs(dx) > 6) { try { e.currentTarget.setPointerCapture(d.id); } catch { /* lifted */ } }
    d.samples.push({ t: e.timeStamp, x: e.clientX, y: e.clientY }); x.set(dx); const zone = swipeZone(dx, dy); if (zone !== d.zone) { d.zone = zone; if (zone === 'keep' || zone === 'discard') haptic('selection'); } };
  const up = (e: PointerEvent<HTMLDivElement>) => { const d = drag.current; if (!d || e.pointerId !== d.id) return; drag.current = null; const { vx, vy } = releaseVelocity(d.samples), said = e.type === 'pointercancel' ? null : swipeDecision(e.clientX - d.x, e.clientY - d.y, vx, vy);
    if (said === 'keep' || said === 'discard') void answer(said === 'keep'); else animate(x, 0, reduced ? { duration: 0 } : { type: 'spring', stiffness: 520, damping: 42 }); };
  if (now === null || rest && now) return <div className="people ask-done"><Character pose="coqui-cheer" height={128} motion="hop"/>
    <h3>{now ? t('Vas muy bien') : t('No me queda ninguna duda')}</h3><p>{tn('foundIn', person.sure.length, { name: called })}</p><Settle faces={faces}/>
    {now && <button type="button" className="sheet-action" onClick={() => { haptic('selection'); setRest(false); }}>{t('Seguir respondiendo')}</button>}
    <button type="button" className={`sheet-action${now ? ' secondary' : ''}`} onClick={() => seePhotos(person.id)}>{t('Ver sus fotos')}</button>
    <button type="button" className="text-button" onClick={() => setPage({ at: 'person', id: person.id })}>{t('Volver')}</button></div>;
  return <div className="people ask-page">
    <div className="ask-who"><FaceCut face={person.cover} as="bare"/><span><strong>{t('¿Es {name}?', { name: called })}</strong><small>{now ? now.left > 1 ? tn('doubtsLeft', now.left) : t('La última') : ' '}</small></span>
      <button type="button" className={`ask-undo${last ? ' is-on' : ''}`} inert={!last} aria-label={t('Deshacer')} onClick={() => void undo()}><ArrowCounterClockwiseIcon size={20} weight="bold"/></button></div>
    <div className="ask-stack"><span className="ask-under" aria-hidden="true"/>
      <motion.div className="ask-card" style={{ x, rotate: turn }} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        {now && <Doubt key={now.face} face={now.face}/>}<motion.span className="ask-say is-yes" style={{ opacity: yes }} aria-hidden="true">{t('Sí')}</motion.span><motion.span className="ask-say is-no" style={{ opacity: no }} aria-hidden="true">{t('No')}</motion.span></motion.div></div>
    <div className="ask-answers"><button type="button" className="ask-answer is-no" disabled={!now} onClick={() => void answer(false)}><XIcon size={22} weight="bold"/>{t('No')}</button><button type="button" className="ask-answer is-yes" disabled={!now} onClick={() => void answer(true)}><CheckIcon size={22} weight="bold"/>{t('Sí')}</button></div>
    <Morph id={failed ? 'failed' : null}><p className="people-fine" role="alert">{t('Eso no se ha guardado. Prueba otra vez.')}</p></Morph>
  </div>;
}
/** Leaves what the answers changed up to date before the figures are read. */
function Settle({ faces }: { faces: FacesView }) { useEffect(() => { void faces.refresh().catch(() => {}); }, []); return null; }
/** The face with its surroundings, which is how people are recognised, and a ring on whom it asks about. */
function Doubt({ face }: { face: number }) {
  const cut = useCut(face, 900, 3, 'bare'), [x, y, w, h] = cut?.at ?? [0, 0, 0, 0], r = Math.max(w, h) * 1.3;
  return <motion.div className="ask-photo" initial={{ opacity: 0 }} animate={{ opacity: cut ? 1 : 0 }} transition={{ duration: .18 }}>{cut?.src && <img src={cut.src} alt="" draggable={false}/>}{cut?.at && <span className="ask-ring" style={{ left: `${(x + w / 2 - r / 2) * 100}%`, top: `${(y + h / 2 - r / 2) * 100}%`, width: `${r * 100}%`, height: `${r * 100}%` }}/>}
    {cut?.lost && <p>{t('Esta foto está en iCloud y no se puede enseñar ahora.')}</p>}</motion.div>;
}
