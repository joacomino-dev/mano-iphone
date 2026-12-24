import type { Insight } from './insights.ts';
import { t } from './i18n.ts';

/** What can be seen in a photo, as filters: «perros», «playa». Each one gathers labels that Apple's
 * classifier gives on the phone (VNClassifyImageRequest, 1303 of them, stored raw in the index) so
 * this table can change without looking at the library again. `name` is what the chip says. */
type Concept = { labels: string[]; name: () => string };
export const CONCEPTS = {
  dog: { labels: ['dog'], name: () => t('Perros') },
  cat: { labels: ['cat', 'adult_cat', 'kitten'], name: () => t('Gatos') },
  bird: { labels: ['bird'], name: () => t('Pájaros') },
  horse: { labels: ['horse'], name: () => t('Caballos') },
  fish: { labels: ['fish', 'aquarium', 'fishtank', 'coral_reef'], name: () => t('Peces') },
  animal: { labels: ['animal', 'mammal', 'reptile', 'insect', 'dog', 'cat', 'bird', 'fish'], name: () => t('Animales') },
  beach: { labels: ['beach', 'sunbathing', 'sandcastle'], name: () => t('Playa') },
  sea: { labels: ['ocean', 'beach', 'underwater', 'harbour', 'surfing'], name: () => t('Mar') },
  mountain: { labels: ['mountain', 'hill', 'volcano', 'glacier'], name: () => t('Montaña') },
  snow: { labels: ['snow', 'blizzard', 'skiing', 'snowboarding', 'snowman', 'sledding'], name: () => t('Nieve') },
  forest: { labels: ['forest', 'jungle'], name: () => t('Bosque') },
  flower: { labels: ['flower', 'blossom', 'bouquet', 'flower_arrangement'], name: () => t('Flores') },
  plant: { labels: ['plant', 'decorative_plant', 'garden', 'greenhouse'], name: () => t('Plantas') },
  river: { labels: ['river', 'lake', 'creek', 'waterways'], name: () => t('Ríos y lagos') },
  waterfall: { labels: ['waterfall'], name: () => t('Cascadas') },
  sunset: { labels: ['sunset_sunrise'], name: () => t('Atardeceres') },
  night: { labels: ['night_sky', 'moon', 'aurora'], name: () => t('Noche') },
  rainbow: { labels: ['rainbow'], name: () => t('Arcoíris') },
  people: { labels: ['people', 'adult', 'child', 'teen', 'baby', 'crowd'], name: () => t('Personas') },
  baby: { labels: ['baby'], name: () => t('Bebés') },
  child: { labels: ['child', 'baby'], name: () => t('Niños') },
  group: { labels: ['crowd'], name: () => t('Grupos de personas') },
  wedding: { labels: ['wedding', 'bride', 'groom', 'wedding_dress', 'wedding_cake'], name: () => t('Bodas') },
  party: { labels: ['celebration', 'birthday_cake', 'disco_ball', 'nightclub', 'balloon'], name: () => t('Fiestas') },
  food: { labels: ['food'], name: () => t('Comida') },
  dessert: { labels: ['dessert', 'cake', 'ice_cream', 'cookie', 'cupcake', 'chocolate', 'candy'], name: () => t('Postres') },
  coffee: { labels: ['coffee'], name: () => t('Café') },
  drink: { labels: ['drink', 'cocktail', 'beer', 'wine', 'juice', 'liquor'], name: () => t('Bebidas') },
  city: { labels: ['cityscape', 'skyscraper', 'building'], name: () => t('Ciudad') },
  street: { labels: ['street', 'crosswalk', 'sidewalk', 'alley'], name: () => t('Calles') },
  bridge: { labels: ['bridge'], name: () => t('Puentes') },
  monument: { labels: ['monument', 'statue', 'castle', 'ruins', 'megalith', 'obelisk', 'pyramid'], name: () => t('Monumentos') },
  museum: { labels: ['museum'], name: () => t('Museos') },
  car: { labels: ['car', 'automobile', 'convertible', 'jeep', 'suv', 'sportscar', 'limousine'], name: () => t('Coches') },
  motorcycle: { labels: ['motorcycle', 'scooter', 'motocross'], name: () => t('Motos') },
  bicycle: { labels: ['bicycle', 'cycling'], name: () => t('Bicicletas') },
  plane: { labels: ['airplane', 'aircraft', 'airport'], name: () => t('Aviones') },
  boat: { labels: ['boat', 'watercraft', 'sailboat', 'yacht', 'cruise_ship', 'speedboat', 'kayak', 'canoe'], name: () => t('Barcos') },
  train: { labels: ['train', 'train_real', 'train_station', 'monorail', 'tramway'], name: () => t('Trenes') },
  book: { labels: ['book', 'bookshelf', 'library'], name: () => t('Libros') },
  computer: { labels: ['computer', 'laptop', 'computer_monitor', 'computer_keyboard'], name: () => t('Ordenadores') },
  toy: { labels: ['toy', 'doll', 'stuffed_animals', 'puzzles', 'blocks'], name: () => t('Juguetes') },
  sport: { labels: ['sport', 'ballgames', 'sports_equipment', 'stadium', 'athletics', 'gymnastics', 'watersport', 'winter_sport'], name: () => t('Deporte') },
  concert: { labels: ['concert', 'performance', 'orchestra'], name: () => t('Conciertos') },
  fireworks: { labels: ['fireworks', 'pyrotechnics'], name: () => t('Fuegos artificiales') },
  christmas: { labels: ['christmas_tree', 'christmas_decoration', 'santa_claus'], name: () => t('Adornos de Navidad') },
  art: { labels: ['art', 'painting', 'graffiti', 'illustrations'], name: () => t('Arte') },
  pool: { labels: ['pool', 'jacuzzi'], name: () => t('Piscina') },
  home: { labels: ['interior_room', 'living_room', 'bedroom', 'kitchen', 'kitchen_room', 'dining_room', 'house_single'], name: () => t('Casa') },
  clothes: { labels: ['clothing', 'shoes', 'footwear', 'jewelry'], name: () => t('Ropa') },
} as const satisfies Record<string, Concept>;
export type ConceptId = keyof typeof CONCEPTS;
export const CONCEPT_IDS = Object.keys(CONCEPTS) as ConceptId[];
const known = (id: string): id is ConceptId => Object.hasOwn(CONCEPTS, id);

const byLabel = new Map<string, ConceptId[]>();
for (const id of CONCEPT_IDS) for (const label of CONCEPTS[id].labels) byLabel.set(label, [...(byLabel.get(label) ?? []), id]);
/** Three faces or more. */
const GROUP = 3;
/** What a photo shows; undefined when its labels were never read (it is not «nothing»). */
export function conceptsOf(insight: Pick<Insight, 'faces'> & { labels?: readonly string[] }): ConceptId[] | undefined {
  if (!insight.labels) return undefined;
  const found = new Set(insight.labels.flatMap(label => byLabel.get(label) ?? []));
  if (insight.faces > 0) found.add('people');
  if (insight.faces >= GROUP) found.add('group');
  return [...found];
}

/** One content filter, as it is stored: `dog`; `beach|mountain` (any of them); `!people` (none). */
export function parseAbout(value: string): { ids: ConceptId[]; not: boolean } | null {
  const not = value.startsWith('!'), ids = (not ? value.slice(1) : value).split('|');
  return ids.length && ids.every(known) ? { ids: ids as ConceptId[], not } : null;
}
export const normalizeAbout = (value: unknown): string[] =>
  Array.isArray(value) ? [...new Set(value.filter((v): v is string => typeof v === 'string' && !!parseAbout(v)))].slice(0, 6) : [];
/** All the filters at once. A photo not looked at yet matches none of them, not even «sin». */
export function aboutTest(about: readonly string[] | undefined): (seen: readonly string[] | undefined) => boolean {
  if (!about?.length) return () => true;
  // Read once: it is asked for every photo of the library.
  const wanted = about.flatMap(value => parseAbout(value) ?? []);
  return seen => !!seen && wanted.every(one => one.ids.some(id => seen.includes(id)) !== one.not);
}
export const aboutMatch = (seen: readonly string[] | undefined, about: readonly string[] | undefined) => aboutTest(about)(seen);
export function aboutName(value: string, locale: string): string {
  const one = parseAbout(value); if (!one) return '';
  const names = one.ids.map(id => CONCEPTS[id].name());
  const name = names.length > 1 ? new Intl.ListFormat(locale, { type: 'disjunction' }).format(names) : names[0];
  return one.not ? t('Sin: {what}', { what: name }) : name;
}
