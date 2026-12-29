import { aboutName } from './concepts.ts';
import { initialFilter, type Filter, type Kind, type Order } from './domain.ts';
import { locale, t } from './i18n.ts';

/** Every part of a filter that is not as it comes, as a chip that says it and takes it off. What a
 * phrase was understood as is shown only through these: nothing can be on and not be here. */
export type Chip = { id: string; label: string; clear: Partial<Filter> };
const pad = (n: number) => String(n).padStart(2, '0');
const lastDay = (year: number, month: number) => new Date(year, month + 1, 0).getDate();
/** A whole year or month as a custom range, and its short name back from one. */
export const wholeYear = (year: number) => ({ from: `${year}-01-01`, to: `${year}-12-31` });
export const wholeMonth = (year: number, month: number) => ({ from: `${year}-${pad(month + 1)}-01`, to: `${year}-${pad(month + 1)}-${pad(lastDay(year, month))}` });
export function rangeName(from?: string, to?: string) {
  if (!from || !to) return t('A medida');
  const [year, month] = from.split('-').map(Number);
  const same = (range: { from: string; to: string }) => range.from === from && range.to === to;
  if (same(wholeYear(year))) return String(year);
  if (same(wholeMonth(year, month - 1))) return new Date(year, month - 1, 1).toLocaleDateString(locale, { month: 'short', year: 'numeric' });
  return t('A medida');
}
const noon = (day: string) => new Date(`${day}T12:00:00`);
const iso = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
/** «19 de diciembre», «Desde el 19 de diciembre», «14–20 dic», «agosto de 2023». `first`: the oldest photo. */
export function dateName(filter: Filter, now: Date, first?: Date): string {
  switch (filter.dateRange) {
    case '1h': return t('Última hora');
    case '24h': return t('Últimas 24 h');
    case '7d': return t('Últimos 7 días');
    case '30d': return t('Últimos 30 días');
    case '1y': return t('Último año');
  }
  const { from, to } = filter, year = now.getFullYear(), day = (date: Date) => date.toLocaleDateString(locale, { day: 'numeric', month: 'long', ...(date.getFullYear() === year ? {} : { year: 'numeric' }) });
  if (!from || !to) return from ? t('Desde el {date}', { date: day(noon(from)) }) : to ? t('Hasta el {date}', { date: day(noon(to)) }) : t('Elegir fechas');
  const a = noon(from), b = noon(to);
  if (from === to) return day(a);
  const whole = rangeName(from, to); if (whole !== t('A medida')) return a.getMonth() === b.getMonth() ? a.toLocaleDateString(locale, { month: 'long', year: 'numeric' }) : whole;
  if (to === iso(now)) return t('Desde el {date}', { date: day(a) });
  if (first && from === iso(first)) return t('Hasta el {date}', { date: day(b) });
  return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', ...(a.getFullYear() === year && b.getFullYear() === year ? {} : { year: 'numeric' }) }).formatRange(a, b);
}
const KIND: Record<Kind, () => string> = { similar: () => t('Duplicadas'), heavy: () => t('Vídeos pesados'), lowQuality: () => t('Borrosas'), text: () => t('Documentos'), screenshots: () => t('Capturas'), later: () => t('Para luego'), favorites: () => t('Favoritas') };
const ORDER: Record<Order, () => string> = { random: () => t('Al azar'), oldest: () => t('Más antiguas'), newest: () => t('Más recientes'), largest: () => t('Más pesadas'), smallest: () => t('Más ligeras') };
const MEDIA: Record<Exclude<Filter['media'], 'all'>, () => string> = { photo: () => t('Fotos'), video: () => t('Vídeos'), live: () => t('Live Photos') };
export function filterChips(filter: Filter, now = new Date(), first?: Date, people: readonly { id: string; name: string }[] = []): Chip[] {
  const chips: Chip[] = [], { kinds = [], dateRange = 'all', about = [], who = [] } = filter;
  for (const id of who) chips.push({ id: `who:${id}`, label: people.find(one => one.id === id)?.name || t('Sin nombre'), clear: { who: who.filter(other => other !== id) } });
  if (dateRange !== 'all') chips.push({ id: 'date', label: dateName(filter, now, first), clear: { dateRange: 'all', from: undefined, to: undefined } });
  for (const value of about) chips.push({ id: `about:${value}`, label: aboutName(value, locale), clear: { about: about.filter(other => other !== value) } });
  if (filter.media !== 'all') chips.push({ id: 'media', label: MEDIA[filter.media](), clear: { media: 'all' } });
  for (const kind of kinds) chips.push({ id: `kind:${kind}`, label: KIND[kind](), clear: { kinds: kinds.filter(other => other !== kind) } });
  if (filter.seal !== 'all') chips.push({ id: 'seal', label: filter.seal === 'none' ? t('Sin sello') : t('Sello {level}', { level: '★'.repeat(Number(filter.seal) - 1) }).trim(), clear: { seal: 'all' } });
  if (filter.includeWaiting) chips.push({ id: 'waiting', label: t('Incluir las que descansan'), clear: { includeWaiting: false } });
  if (filter.order !== initialFilter.order) chips.push({ id: 'order', label: ORDER[filter.order](), clear: { order: initialFilter.order } });
  return chips;
}
/** What is on, in one line: «Capturas o Borrosas», «Joaquín y Jorge», «Último año». `join`: more than one, and
 * whether any of them is enough or all are needed is one tap away. */
export type Said = { id: string; label: string; join?: 'kinds' | 'who' };
export function filterSaid(filter: Filter, now = new Date(), first?: Date, people: readonly { id: string; name: string }[] = []): Said[] {
  const chips = filterChips(filter, now, first, people), said: Said[] = [];
  const list = (id: 'kinds' | 'who', prefix: string, any: boolean) => {
    const names = chips.filter(chip => chip.id.startsWith(prefix) && chip.id !== 'kind:favorites').map(chip => chip.label); if (!names.length) return;
    said.push({ id, label: new Intl.ListFormat(locale, { type: any ? 'disjunction' : 'conjunction' }).format(names), ...(names.length > 1 ? { join: id } : {}) });
  };
  list('kinds', 'kind:', !filter.kindsAll); list('who', 'who:', !!filter.whoAny);
  for (const chip of chips) if (!/^(?:kind|who):/.test(chip.id) || chip.id === 'kind:favorites') said.push({ id: chip.id, label: chip.label });
  return said;
}
