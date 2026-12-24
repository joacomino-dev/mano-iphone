import type { ConceptId } from './concepts.ts';
import type { Order, Smart } from './domain.ts';
import type { Lang } from './i18n.ts';

/** The words «Pídelo con tus palabras» understands, in the seven languages (ask.ts reads them).
 * Written without accents or capitals, as fragments of regular expression, longest first where one
 * contains another. In patterns: {N} a number, {U} day/week/month/year, {M} a month, {D} a day of
 * the week, {Y} a year, {d} the number of a day. */
export type Unit = 'day' | 'week' | 'month' | 'year';
/** `that`: that very day, week, month or year; `since`: from then until today; `older`: before. */
export type Ago = 'that' | 'since' | 'older';
export type Pack = {
  numbers: Record<string, number>; units: Record<Unit, string>; months: string[]; weekdays: string[];
  /** N units ago; the pattern has {N} and {U}, or only {U} for one. */
  ago: [string, Ago][];
  /** The unit we are in («este mes»): the pattern has {U}. */
  current: string[];
  /** Fixed days counted back from today. */
  days: [string, number][];
  hour: string; day24: string; weekend: string; weekday: string;
  /** Dates: order of the groups in `date` patterns. */
  dates: [string, string][];
  since: string; after: string; before: string; until: string; and: string; between: string;
  not: string; or: string; stop: string;
  media: { video: string; live: string }; only: string;
  heavy: string;
  smart: Partial<Record<Smart, string>>; unsealed: string;
  order: Partial<Record<Order, string>>;
  concepts: Partial<Record<ConceptId, string>>;
};

const es: Pack = {
  numbers: { un: 1, una: 1, uno: 1, dos: 2, 'un par de': 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, quince: 15, veinte: 20, treinta: 30 },
  units: { day: 'dias?', week: 'semanas?', month: 'mes(?:es)?', year: 'anos?' },
  months: ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'sep?tiembre', 'octubre', 'noviembre', 'diciembre'],
  weekdays: ['lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado', 'domingo'],
  ago: [['(?:desde )?hace mas de {N} {U}', 'older'], ['hace (?:como|casi|mas o menos|aproximadamente) {N} {U}', 'that'], ['(?:de |con )?mas de {N} {U}(?: de antiguedad)?', 'older'], ['(?:desde|a partir de) hace {N} {U}', 'since'], ['hace {N} {U}', 'that'], ['{N} {U} atras', 'that'],
    ['ultim[oa]s {N} {U}', 'since'], ['{N} ultim[oa]s {U}', 'since'], ['ultim[oa] {U}', 'since'], ['{U} pasad[oa]', 'that'], ['pasad[oa] {U}', 'that'], ['{U} anterior', 'that']],
  current: ['est[ea] (?:mism[oa] )?{U}'],
  days: [['anteayer|antes de ayer|antier|antes de anoche', 2], ['ayer(?: (?:por la|en la) (?:manana|tarde|noche))?|anoche', 1], ['hoy(?: mismo)?|esta (?:manana|tarde|noche)', 0]],
  hour: 'ultima hora|hace una hora', day24: 'ultimas (?:24|veinticuatro) (?:horas|h)|ultimo dia', weekend: '(?:este |ultimo |pasado )?(?:fin de semana|finde)(?: pasado)?', weekday: '(?:pasado )?{D}(?: pasado)?',
  dates: [['{d} (?:al?|y(?: el)?|hasta(?: el)?|-) {d} de {M}(?: del?)?(?: ano)? ?{Y}?', 'ddMY'], ['(?:dia )?{d} de {M}(?: del?)?(?: ano)? ?{Y}?', 'dMY'], ['{M}(?: del?)?(?: ano)? ?{Y}?', 'MY'], ['(?:ano )?{Y}', 'Y']],
  since: 'desde|a partir de(?:l)?', after: 'despues de(?:l)?|posterior(?:es)? a(?:l)?', before: 'antes de(?:l)?|anterior(?:es)? a(?:l)?', until: 'hasta', and: 'y|al?|hasta|-', between: 'entre|de(?:l)?|desde',
  not: 'sin|no(?: quiero(?: ver)?| haya| hay| salgan?| aparezcan?| sean?| sale| tengan?)?|nada de|excepto|menos|ni', or: 'o|u|y/o',
  stop: 'a|al|ahi|algo|borrar|borre\\w*|elimin\\w*|oye|hola|pero|como|mes|tengo|algun[oa]?s?|alla|ano|aparec\\w*|aquell?[oa]s?|asi|bien|buenas?|busca\\w*|con|cosas?|cual\\w*|cuando|cuyo|da|das|dame|de|del|dia|donde|e|el|ella|ellos|en|ensename|ensenar?|era|es|esa|ese|eso|esos|esas|esta|este|estos|estas|estaba\\w*|fecha|foto|fotico\\w*|fotitos?|fotografi\\w*|fotos|fue|fuimos|fui|graba\\w*|grabe|guard\\w*|ha\\w{0,3}|hay|hice|hicimos|imagen(?:es)?|ir|jugando|la|las|le|limpiar|lo|los|me|mi|mia|mias|mio|mios|mis|mostrar|mostra\\w*|muestra\\w*|necesito|nuestr[oa]s?|os|para|pics?|pon\\w*|por|porfa(?:vor)?|puedes|que|quier[oea]\\w*|quisiera|random|revis\\w*|sac\\w*|sal[eg]?\\w{0,3}|se|sea|sean|ser|si|solo|solamente|son|su|sus|tambien|te|tenga\\w*|teng\\w*|toda|todas|todo|todos|tom\\w{1,4}|tu|tus|un|una|unos|unas|ve[ro]?|viendo|vi|vimos|y|ya|yo|favor|tipo|del ano|ano',
  media: { video: 'videos?|videitos?|grabaciones|lo que grab\\w+|peliculas?', live: 'live ?photos?|fotos? en vivo|fotos? vivas?' }, only: 'solo fotos|solamente fotos|fotos solo',
  heavy: 'videos? (?:muy )?(?:pesados?|grandes?|enormes?)|videos? que (?:mas )?(?:ocup\\w+|pes\\w+) (?:mucho|demasiado|bastante)',
  smart: { screenshots: 'capturas?(?: de)?(?: la)?(?: pantalla)?|pantallazos?|screenshots?|grabaci(?:on|ones) de pantalla',
    similar: '(?:casi )?(?:duplicad[oa]s?|repetid[oa]s?|parecid[oa]s?|iguales|similares)', lowQuality: 'borros[oa]s?|movid[oa]s?|desenfocad[oa]s?|oscur[oa]s?|mala calidad|feas?|mal(?:as)? (?:hechas?|sacadas?|tomadas?)|quemad[oa]s?',
    text: 'documentos?|recibos?|facturas?|tickets?|papeles|notas?|apuntes?|comprobantes?|chats?|textos?', later: '(?:para )?(?:luego|despues|mas tarde)', favorites: 'favorit[oa]s?' },
  unsealed: 'sin (?:revisar|sello|ver|decidir)|no (?:he )?(?:revisad[oa]s?|vist[oa]s?)|pendientes?(?: de revisar)?|(?:me )?faltan? por revisar',
  order: { largest: '(?:l[oa]s? )?(?:que )?mas (?:pesad[oa]s?|grandes?|ocupan?|espacio ocupan?|pesan?)|que (?:mas )?(?:ocup\\w+|pes\\w+) mas(?: espacio)?|que mas (?:espacio )?(?:ocup\\w+|pes\\w+)(?: espacio)?', smallest: 'mas (?:ligeras?|ligeros?|pequen[oa]s?|livian[oa]s?)|que menos (?:ocupan?|pesan?)',
    newest: 'mas (?:recientes?|nuev[oa]s?)|recientes|(?:las |los |lo )?ultim[oa]s?(?= *(?:$|fotos?|imagenes|\\u0001))', oldest: '(?:mas )?(?:antigu[oa]s?|viej[oa]s?)|primer[oa]s?(?= *(?:$|fotos?|imagenes|\\u0001))', random: 'al azar|aleatori[oa]s?' },
  concepts: { dog: 'perr(?:o|a|it[oa]|et[ea])s?|cachorr(?:o|a|it[oa])s?|chuchos?|canes', cat: 'gat(?:o|a|it[oa])s?|mininos?', bird: 'pajar(?:o|it[oa])s?|aves?|loros?', horse: 'caballos?|yeguas?', fish: 'peces|pez|pescados? vivos?|acuarios?', animal: 'animal(?:es|it[oa]s)?|bichos?',
    beach: 'playas?', sea: 'mar|oceano', mountain: 'montanas?|cerros?|volcan(?:es)?', snow: 'nieve|nevad[oa]s?|esqui\\w*', forest: 'bosques?|selvas?', flower: 'flor(?:es|ecitas?)?|rosas?|ramos?', plant: 'plantas?|plantitas?|jardin(?:es)?|arboles|arbol', river: 'rios?|lagos?|lagunas?', waterfall: 'cascadas?|cataratas?',
    sunset: 'atardecer(?:es)?|amanecer(?:es)?|puestas? de(?:l)? sol|ocasos?', night: '(?:de )?noches?|cielo nocturno|estrellas|luna', rainbow: 'arco ?iris',
    people: 'gente|personas?|alguien|nadie|humanos|amig[oa]s?|famili(?:a|ares)', baby: 'bebes?|bebitos?', child: 'nin[oa]s?|niñ[oa]s?|crios?|hij[oa]s?', group: 'en grupo|grupal(?:es)?|grupos? de (?:gente|personas|amigos)|multitud', wedding: 'bodas?|matrimonios?|casamientos?|novia', party: 'fiestas?|cumple(?:anos)?|celebracion(?:es)?',
    food: 'comidas?|platos?|almuerzos?|cenas?|desayunos?|restaurantes?', dessert: 'postres?|past?el(?:es)?|tortas?|tartas?|dulces?|helados?|galletas?', coffee: 'cafes?|cafecitos?', drink: 'bebidas?|cervezas?|vinos?|cocteles|tragos?',
    city: 'ciudad(?:es)?|edificios?|rascacielos', street: 'calles?', bridge: 'puentes?', monument: 'monumentos?|estatuas?|castillos?|ruinas', museum: 'museos?',
    car: 'coches?|carros?|autos?|automovil(?:es)?', motorcycle: 'motos?|motocicletas?', bicycle: 'bicis?|bicicletas?', plane: 'avion(?:es)?|aeropuertos?', boat: 'barcos?|botes?|veleros?|cruceros?|lanchas?', train: 'tren(?:es)?|metro|tranvias?',
    book: 'libros?|biblioteca', computer: 'ordenador(?:es)?|computador[ae]?s?|laptops?|portatil(?:es)?', toy: 'juguetes?|munec[oa]s?|peluches?', sport: 'deportes?|deportiv[oa]s?|futbol|baloncesto|tenis|partidos?|estadios?', concert: 'conciertos?|recital(?:es)?', fireworks: 'fuegos? artificiales?|pirotecnia',
    christmas: '(?:arbol(?:es)?|adornos?|decoracion(?:es)?|luces) de navidad|papa noel|navidenas?', art: 'arte|cuadros?|pinturas?|grafitis?|murales?|dibujos?', pool: 'piscinas?|albercas?|jacuzzi', home: 'casa|hogar|habitacion(?:es)?|cocina|salon', clothes: 'ropa|vestidos?|zapatos?|zapatillas?|outfits?' },
};

const en: Pack = {
  numbers: { a: 1, an: 1, one: 1, 'a couple of': 2, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, fifteen: 15, twenty: 20, thirty: 30 },
  units: { day: 'days?', week: 'weeks?', month: 'months?', year: 'years?' },
  months: ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september|sept', 'october', 'november', 'december'],
  weekdays: ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'],
  ago: [['(?:more than|over) {N} {U} (?:ago|old)', 'older'], ['older than {N} {U}', 'older'], ['since {N} {U} ago', 'since'], ['{N} {U} ago', 'that'], ['(?:last|past) {N} {U}', 'since'], ['past {U}', 'since'], ['(?:last|previous) {U}(?: s)?', 'that']],
  current: ['this {U}(?: s)?'],
  days: [['(?:the )?day before yesterday', 2], ['yesterday(?: s)?|last night', 1], ['today(?: s)?|this (?:morning|afternoon|evening)|tonight', 0]],
  hour: '(?:last|past) hour|an hour ago', day24: '(?:last|past) 24 (?:hours|h)', weekend: '(?:last |this |past )?weekend(?: s)?', weekday: '(?:last )?{D}(?: s)?',
  dates: [['{M} {d}(?:st|nd|rd|th)? (?:to|through|and|-) {d}(?:st|nd|rd|th)?(?: of)? ?{Y}?', 'MddY'], ['{d}(?:st|nd|rd|th)? (?:to|and|-) {d}(?:st|nd|rd|th)?(?: of)? {M} ?{Y}?', 'ddMY'], ['{M} {d}(?:st|nd|rd|th)?(?: of)? ?{Y}?', 'MdY'], ['{d}(?:st|nd|rd|th)?(?: of)? {M} ?{Y}?', 'dMY'], ['{M}(?: of)? ?{Y}?', 'MY'], ['(?:year )?{Y}', 'Y']],
  since: 'since|starting(?: from)?', after: 'after|later than', before: 'before|older than|earlier than', until: 'until|till|up to', and: 'and|to|through|until|-', between: 'between|from',
  not: 'without(?: any)?|no|not|with no|except|excluding', or: 'or',
  stop: 'a|about|all|everything|what|did|shoot|delete|remove|but|month|an|and|any|are|at|by|can|clean|contain\\w*|day|every|find|for|from|get|give|has|have|having|i|image|images|in|is|it|just|let|like|look\\w*|me|my|of|on|only|our|photo|photographs?|photos|pics?|picture|pictures|please|review\\w*|s|see|shot|shots|show\\w*|some|taken|that|the|them|there|these|they|those|to|took|up|want|was|we|were|where|which|who|with|you|your|appears?|playing|made|may|recorded',
  media: { video: 'videos?|clips?|movies?|footage', live: 'live ?photos?' }, only: 'photos only|only photos|just photos',
  heavy: '(?:heavy|big|large|huge) videos?|videos? (?:that )?tak(?:e|ing) (?:up )?(?:a lot|too much)(?: of)?(?: space)?',
  smart: { screenshots: 'screen ?shots?|screen ?grabs?|screen recordings?', similar: 'duplicates?|duplicated|similar|repeated|look ?alikes?', lowQuality: 'blurry|blurred|out of focus|dark|bad(?: quality)?|shaky', text: 'documents?|receipts?|invoices?|tickets?|notes?|papers?|chats?', later: '(?:saved )?for later', favorites: 'favou?rites?|favou?rited' },
  unsealed: 'unreviewed|not (?:yet )?reviewed(?: yet)?|unsorted',
  order: { largest: '(?:biggest|largest|heaviest)', smallest: '(?:smallest|lightest)', newest: '(?:most )?recent|newest|latest', oldest: 'oldest|old', random: 'random(?:ly)?|shuffled' },
  concepts: { dog: 'dogs?|doggos?|doggy|doggies|pupp(?:y|ies)|pups?', cat: 'cats?|kitt(?:y|ies|ens?)', bird: 'birds?|parrots?', horse: 'horses?|pon(?:y|ies)', fish: 'fish(?:es)?|aquariums?', animal: 'animals?|pets?|wildlife', beach: 'beach(?:es)?', sea: 'sea|ocean', mountain: 'mountains?|hills?|volcano(?:es)?', snow: 'snow(?:y)?|skiing', forest: 'forests?|woods|jungle',
    flower: 'flowers?|roses?|bouquets?', plant: 'plants?|gardens?|trees?', river: 'rivers?|lakes?', waterfall: 'waterfalls?', sunset: 'sunsets?|sunrises?', night: '(?:at )?nights?|night sky|stars|moon', rainbow: 'rainbows?',
    people: 'people|persons?|anyone|anybody|somebody|someone|friends?|family', baby: 'bab(?:y|ies)|newborn', child: 'child(?:ren)?|kids?', group: 'groups?(?: of people)?|crowds?', wedding: 'weddings?|bride', party: 'part(?:y|ies)|birthdays?|celebrations?',
    food: 'foods?|meals?|dinners?|lunch(?:es)?|breakfasts?|restaurants?', dessert: 'desserts?|cakes?|ice cream|cookies?|sweets', coffee: 'coffees?', drink: 'drinks?|beers?|wines?|cocktails?', city: 'cit(?:y|ies)|buildings?|skyline|skyscrapers?', street: 'streets?', bridge: 'bridges?', monument: 'monuments?|statues?|castles?|ruins', museum: 'museums?',
    car: 'cars?', motorcycle: 'motorcycles?|motorbikes?|scooters?', bicycle: 'bikes?|bicycles?', plane: 'planes?|airplanes?|airports?', boat: 'boats?|ships?|cruises?', train: 'trains?|subway', book: 'books?|library', computer: 'computers?|laptops?', toy: 'toys?|dolls?|teddy bears?', sport: 'sports?|soccer|football|basketball|tennis|stadiums?', concert: 'concerts?|gigs?', fireworks: 'fireworks?',
    christmas: 'christmas (?:trees?|decorations?|lights?)|santa', art: 'art|paintings?|drawings?|murals?|graffiti', pool: '(?:swimming )?pools?', home: 'home|house|room|kitchen', clothes: 'clothes|clothing|dress(?:es)?|shoes?|outfits?' },
};

const fr: Pack = {
  numbers: { un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10, quinze: 15, vingt: 20, trente: 30 },
  units: { day: 'jours?', week: 'semaines?', month: 'mois', year: 'ans?|annees?' },
  months: ['janvier', 'fevrier', 'mars', 'avril', 'mai', 'juin', 'juillet', 'aout', 'septembre', 'octobre', 'novembre', 'decembre'],
  weekdays: ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'],
  ago: [['(?:il y a|de) plus de {N} {U}', 'older'], ['(?:vieux|vieilles|agees?) de plus de {N} {U}', 'older'], ['depuis {N} {U}', 'since'], ['il y a {N} {U}', 'that'], ['{N} derni(?:ers|eres) {U}', 'since'], ['derni(?:ers|eres) {N} {U}', 'since'], ['{U} (?:dernier|derniere|passee?)', 'that'], ['derni(?:er|ere) {U}', 'since']],
  current: ['ce(?:tte|t)? {U}(?: ci)?'],
  days: [['avant hier', 2], ['hier(?: soir| matin)?', 1], ['aujourd hui|ce matin|ce soir|cet apres midi', 0]],
  hour: 'derniere heure|il y a une heure', day24: '(?:dernieres 24|24 dernieres) (?:heures|h)', weekend: '(?:ce |dernier )?(?:week ?-?end)(?: dernier| passe)?', weekday: '{D}(?: dernier| passe)?',
  dates: [['{d} (?:au|et(?: le)?|-) {d} {M} ?{Y}?', 'ddMY'], ['{d}(?:er)? {M} ?{Y}?', 'dMY'], ['{M}(?: de)? ?{Y}?', 'MY'], ['(?:annee )?{Y}', 'Y']],
  since: 'depuis|a partir d[eu]', after: 'apres', before: 'avant', until: 'jusqu(?: a| en| au)?', and: 'et|au?|jusqu a|-', between: 'entre|d[eu]',
  not: 'sans(?: aucune?)?|pas d[e]?|sauf', or: 'ou',
  stop: 'a|supprimer|mais|mois|afficher?|ai|au|aux|avec|avons|ca|ce|celles?|ces|cet|cette|chercher?|dans|de|des|donne|du|d|elle|en|est|et|il|image|images|j|je|l|la|le|les|ma|mes|moi|mon|montre\\w*|nos|notre|on|ou|par|photo|photos|pour|prises?|qu|que|qui|s|sa|se|ses|seulement|son|sont|sur|svp|t|ta|tes|ton|tout|toutes?|tous|trouver?|un|une|uniquement|veux|voir|voudrais|y|sort|apparait|annee|clich\\w+|trier',
  media: { video: 'videos?|films?', live: 'live ?photos?' }, only: 'photos (?:seulement|uniquement)|seulement (?:les |des )?photos|uniquement (?:les |des )?photos',
  heavy: 'videos? (?:tres )?(?:lourdes?|volumineuses?|grosses?)|grosses videos|videos? qui prennent (?:beaucoup|trop) de place',
  smart: { screenshots: 'captures?(?: d)?(?: ecran)?|screenshots?', similar: 'doublons?|en double|similaires?|identiques?|pareilles?', lowQuality: 'floues?|sombres?|ratees?|mauvaise qualite', text: 'documents?|recus?|factures?|tickets?|notes?|papiers?', later: 'pour plus tard|a voir plus tard', favorites: 'favoris|favorites?|preferees?' },
  unsealed: 'non (?:vues?|triees?)|pas encore (?:vues?|triees?)|a trier',
  order: { largest: '(?:les )?plus (?:lourdes?|grosses?|volumineuses?)', smallest: '(?:les )?plus (?:legeres?|petites?)', newest: '(?:les )?plus recentes?|recentes?|dernieres', oldest: '(?:les )?plus (?:anciennes?|vieilles?)|anciennes?|vieilles?', random: 'au hasard|aleatoires?' },
  concepts: { dog: 'chien(?:ne|s|nes)?|chiots?|toutous?', cat: 'chat(?:te|on)?s?', bird: 'oiseaux?|perroquets?', horse: 'chev(?:al|aux)', fish: 'poissons?|aquariums?', animal: 'anim(?:al|aux)', beach: 'plages?', sea: 'mer|ocean', mountain: 'montagnes?|volcans?', snow: 'neige|ski', forest: 'forets?|bois|jungle', flower: 'fleurs?|roses?|bouquets?', plant: 'plantes?|jardins?|arbres?', river: 'rivieres?|lacs?|fleuves?', waterfall: 'cascades?|chutes d eau',
    sunset: 'couchers? de soleil|levers? de soleil', night: '(?:de )?nuits?|etoiles|lune', rainbow: 'arcs? en ciel', people: 'gens|personnes?|quelqu un|amis?|amies?|famille', baby: 'bebes?', child: 'enfants?|filles?|garcons?', group: 'en groupe|groupes?(?: de personnes)?|foule', wedding: 'mariages?|mariee', party: 'fetes?|anniversaires?', food: 'nourriture|repas|plats?|restaurants?|bouffe', dessert: 'desserts?|gateaux?|glaces?|patisseries?', coffee: 'cafes?', drink: 'boissons?|bieres?|vins?|cocktails?',
    city: 'villes?|immeubles?|batiments?', street: 'rues?', bridge: 'ponts?', monument: 'monuments?|statues?|chateaux?|ruines', museum: 'musees?', car: 'voitures?', motorcycle: 'motos?|scooters?', bicycle: 'velos?', plane: 'avions?|aeroports?', boat: 'bateaux?|voiliers?|croisieres?', train: 'trains?|metro|tramway', book: 'livres?', computer: 'ordinateurs?', toy: 'jouets?|poupees?|peluches?', sport: 'sports?|foot(?:ball)?|tennis|stades?', concert: 'concerts?', fireworks: 'feux? d artifice',
    christmas: '(?:sapins?|decorations?) de noel|pere noel', art: 'art|tableaux?|peintures?|dessins?', pool: 'piscines?', home: 'maison|chambre|cuisine|salon', clothes: 'vetements?|robes?|chaussures?' },
};

const de: Pack = {
  numbers: { ein: 1, eine: 1, einem: 1, einer: 1, einen: 1, zwei: 2, drei: 3, vier: 4, funf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9, zehn: 10, funfzehn: 15, zwanzig: 20, dreissig: 30 },
  units: { day: 'tag(?:en?|e|s)?', week: 'wochen?', month: 'monat(?:en?|e|s)?', year: 'jahr(?:en?|e|es)?' },
  months: ['januar', 'februar', 'marz', 'april', 'mai', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'dezember'],
  weekdays: ['montag', 'dienstag', 'mittwoch', 'donnerstag', 'freitag', 'samstag|sonnabend', 'sonntag'],
  ago: [['(?:vor|von vor) (?:mehr als|uber) {N} {U}', 'older'], ['alter als {N} {U}', 'older'], ['seit {N} {U}', 'since'], ['vor {N} {U}', 'that'], ['letzten {N} {U}', 'since'], ['{N} letzten {U}', 'since'], ['(?:letzte[nrsm]?|vorige[nrsm]?|vergangene[nrsm]?) {U}', 'that']],
  current: ['diese[nrsm]? {U}'],
  days: [['vorgestern', 2], ['gestern(?: abend| morgen)?', 1], ['heute(?: morgen| abend)?', 0]],
  hour: 'letzten? stunde|vor einer stunde', day24: 'letzten 24 (?:stunden|std|h)', weekend: '(?:letzte[ns]?|diese[ns]?|vom|am)? ?wochenendes?', weekday: '(?:letzten? )?{D}',
  dates: [['{d}\\.? (?:bis(?: zum)?|und(?: dem)?|-) {d}\\.? {M} ?{Y}?', 'ddMY'], ['{d}\\.? {M} ?{Y}?', 'dMY'], ['{M} ?{Y}?', 'MY'], ['(?:jahr(?:es)? )?{Y}', 'Y']],
  since: 'seit(?: dem)?|ab(?: dem)?', after: 'nach(?: dem)?', before: 'vor(?: dem)?', until: 'bis(?: zum)?', and: 'und(?: dem)?|bis(?: zum)?|-', between: 'zwischen(?: dem)?|vo[nm]',
  not: 'ohne|keine?n?|nicht|ausser', or: 'oder',
  stop: 'ab|aber|loschen?|monat|alle|allen|als|am|an|auf|aufnahmen?|aus|bei|bild|bilder|bildern|bitte|da|das|dem|den|denen|der|des|die|dies\\w*|du|ein\\w{0,2}|es|finde|foto|fotos|fur|gemacht\\w*|gib|haben?|ich|ihr|im|in|ist|jahr|man|mein\\w{0,2}|mich|mir|mit|mochte|nur|sehen|sein\\w{0,2}|sind|sortieren|suche?|und|uns\\w{0,3}|unter|vom|von|war|waren|was|wo|will|wir|zeige?|zu|zum|zur|zeigen|drauf|darauf',
  media: { video: 'videos?|filme?', live: 'live ?-?(?:photos?|fotos?)' }, only: 'nur fotos|nur bilder',
  heavy: '(?:grosse[nrs]?|schwere[nrs]?|riesige[nrs]?) videos?|videos?,? die viel (?:platz|speicher) (?:brauchen|belegen)',
  smart: { screenshots: 'screenshots?|bildschirm(?:fotos?|aufnahmen?)', similar: 'doppelte[nrs]?|duplikate?|ahnliche[nrs]?|gleiche[nrs]?', lowQuality: 'unscharfe?[nrs]?|verwackelte?[nrs]?|verschwommene?[nrs]?|dunkle[nrs]?|schlechte[nrs]?', text: 'dokumente?n?|quittung(?:en)?|rechnung(?:en)?|belege?|notizen?|kassenbons?|zettel', later: 'fur spater', favorites: 'favoriten?|lieblings(?:fotos?|bilder)' },
  unsealed: 'noch nicht (?:gesehene?n?|sortierte?n?|gepruften?)|ungesehene?n?|unsortierte?n?',
  order: { largest: 'grossten?|schwersten?', smallest: 'kleinsten?|leichtesten?', newest: 'neuesten?|neusten?|letzten|aktuellsten?', oldest: 'altesten?|alten?', random: 'zufallig(?:en?|e)?' },
  concepts: { dog: 'hunde?n?|hundchen|welpen?', cat: 'katzen?|katzchen|kater', bird: 'vogel[ns]?|papageien?', horse: 'pferde?n?', fish: 'fische?n?|aquarium', animal: 'tiere?n?', beach: 'strand(?:es)?|strande?n?', sea: 'meer(?:es)?|ozean', mountain: 'berge?n?|gebirge|vulkan', snow: 'schnee|ski', forest: 'wald(?:es)?|walder?n?|dschungel', flower: 'blumen?|rosen?|blumenstrauss', plant: 'pflanzen?|garten|baume?n?|baum', river: 'fluss(?:e[sn]?)?|flusse?n?|seen?', waterfall: 'wasserfall(?:e[ns]?)?|wasserfalle?n?',
    sunset: 'sonnenuntergang(?:e[ns]?|s)?|sonnenuntergange?n?|sonnenaufgang(?:e[ns]?|s)?|sonnenaufgange?n?', night: 'nachts?|nachthimmel|sterne|mond', rainbow: 'regenbogen', people: 'menschen?|personen?|leuten?|jemand|freunden?|freundin(?:nen)?|familie', baby: 'babys?', child: 'kinder[n]?|kind', group: 'gruppen?|menschenmenge', wedding: 'hochzeit(?:en)?|braut', party: 'part(?:ys?|ies)|feiern?|geburtstage?n?', food: 'essen|gerichte?n?|restaurants?|mahlzeiten?', dessert: 'nachtisch|dessert|kuchen|torten?|eis|kekse', coffee: 'kaffees?', drink: 'getranke?n?|biere?|weine?|cocktails?',
    city: 'stadt|stadte?n?|gebaude|hochhauser', street: 'strassen?', bridge: 'brucken?', monument: 'denkmal(?:er)?|statuen?|schloss(?:er)?|burgen?|ruinen', museum: 'museum|museen', car: 'autos?|wagen', motorcycle: 'motorrad(?:er)?|roller', bicycle: 'fahrrad(?:er)?|rader', plane: 'flugzeuge?n?|flughafen', boat: 'boote?n?|schiffe?n?|kreuzfahrt', train: 'zuge?n?|zug|u ?bahn|strassenbahn', book: 'bucher?n?|buch', computer: 'computer|laptops?', toy: 'spielzeuge?|puppen?|kuscheltiere?', sport: 'sport|fussball|tennis|stadion', concert: 'konzerte?n?|konzert', fireworks: 'feuerwerke?',
    christmas: 'weihnachts(?:baum|baume|deko\\w*|schmuck)|weihnachtsmann', art: 'kunst|gemalden?|zeichnungen?', pool: 'pool|schwimmbad', home: 'zuhause|haus|wohnung|zimmer|kuche', clothes: 'kleidung|kleider|schuhe' },
};

const it: Pack = {
  numbers: { un: 1, una: 1, uno: 1, due: 2, 'un paio di': 2, tre: 3, quattro: 4, cinque: 5, sei: 6, sette: 7, otto: 8, nove: 9, dieci: 10, quindici: 15, venti: 20, trenta: 30 },
  units: { day: 'giorn[oi]', week: 'settiman[ae]', month: 'mes[ei]', year: 'ann[oi]' },
  months: ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'],
  weekdays: ['lunedi', 'martedi', 'mercoledi', 'giovedi', 'venerdi', 'sabato', 'domenica'],
  ago: [['(?:di )?(?:piu di|oltre) {N} {U} fa', 'older'], ['(?:piu vecchi[eo]? di|con piu di) {N} {U}', 'older'], ['da {N} {U}(?: fa)?', 'since'], ['{N} {U} fa', 'that'], ['ultim[iae] {N} {U}', 'since'], ['{U} (?:scors[oa]|passat[oa])', 'that'], ['scors[oa] {U}', 'that'], ['ultim[oa] {U}', 'since']],
  current: ['quest[oa] {U}'],
  days: [['l altro ieri|altro ieri|ieri l altro|avantieri', 2], ['ieri(?: sera| mattina)?', 1], ['oggi|stamattina|stasera|questa (?:mattina|sera)', 0]],
  hour: 'ultima ora|un ora fa', day24: 'ultime 24 (?:ore|h)', weekend: '(?:questo |scorso |ultimo )?(?:fine settimana|weekend)(?: scorso)?', weekday: '{D}(?: scors[oa])?',
  dates: [['{d} (?:al|e(?: il)?|-) {d} {M}(?: del)? ?{Y}?', 'ddMY'], ['{d} {M}(?: del)? ?{Y}?', 'dMY'], ['{M}(?: del)? ?{Y}?', 'MY'], ['(?:anno )?{Y}', 'Y']],
  since: 'da(?:l|ll)?|a partire da(?:l)?', after: 'dopo(?: il)?|successive a(?:l)?', before: 'prima de(?:l|ll)?|prima di|precedenti a(?:l)?', until: 'fino a(?:l)?', and: 'e(?: il)?|al?|fino a(?:l)?|-', between: 'tra(?: il)?|fra(?: il)?|da(?:l)?|de[il]?',
  not: 'senza|non|tranne|niente', or: 'o|oppure',
  stop: 'a|ma|mese|elimina\\w*|cancella\\w*|ad|ai|al|alla|alle|anche|anno|che|ci|con|cui|da|dal|dalla|dammi|degli|dei|del|dell|della|delle|di|dove|e|ed|era|fammi|fatt[eoai]|foto|fotografi[ae]|gli|ho|i|il|immagin[ei]|in|io|l|la|le|lo|ma|mi|mia|mie|miei|mio|mostra\\w*|nei|nel|nella|nostr\\w+|per|scatt\\w+|se|si|solo|soltanto|sono|su|sua|suo|sul|tra|trova\\w*|tutt[eoai]|un|una|uno|vedere|voglio|vorrei|compare|appare|rivedere|ch[ei]|quell[eoai]|quest[eoai]|negli|nelle',
  media: { video: 'video|filmat[oi]', live: 'live ?photos?' }, only: 'solo foto|soltanto foto',
  heavy: 'video (?:molto )?(?:pesanti|grandi|grossi|enormi)|video che occupano (?:molto|troppo)(?: spazio)?',
  smart: { screenshots: 'screenshots?|schermat[ae]|cattur[ae] (?:dello )?schermo', similar: 'doppi[eo]?|duplicat[eoi]|simili|uguali|ripetut[ei]', lowQuality: 'sfo[cg]at[eao]|sfocat[eao]|moss[eao]|scur[eao]|brutt[eao]|buie', text: 'document[oi]|scontrin[oi]|ricevut[ae]|fattur[ae]|appunt[oi]|note', later: 'per dopo|per piu tardi', favorites: 'preferit[eoi]' },
  unsealed: 'da rivedere|non (?:ancora )?(?:viste|riviste)',
  order: { largest: 'piu (?:pesanti|grandi|grosse)', smallest: 'piu (?:leggere|leggeri|piccol[ei])', newest: 'piu recenti|recenti|ultim[ei]', oldest: '(?:piu )?(?:vecchi[eo]?|antich[ei])', random: 'a caso|casuali' },
  concepts: { dog: 'can[ei]|cagnolin[oaie]|cuccioli?|cagnett[oaie]', cat: 'gatt[oaie]|gattin[oaie]', bird: 'uccell[oi]|uccellin[oi]|pappagall[oi]', horse: 'cavall[oi]', fish: 'pesc[ei]|acquario', animal: 'animal[ei]', beach: 'spiagg(?:ia|e)', sea: 'mare|oceano', mountain: 'montagn[ae]|vulcan[oi]', snow: 'neve|sci', forest: 'bosc(?:o|hi)|forest[ae]|giungla', flower: 'fior[ei]|ros[ae]|mazz[oi] di fiori', plant: 'piant[ae]|giardin[oi]|alber[oi]', river: 'fium[ei]|lag(?:o|hi)', waterfall: 'cascat[ae]',
    sunset: 'tramont[oi]|alb[ae]', night: '(?:di )?nott[ei]|stelle|luna', rainbow: 'arcobalen[oi]', people: 'gente|person[ae]|qualcuno|nessuno|amic(?:i|he|o|a)|famiglia', baby: 'neonat[oiae]|bebe', child: 'bambin[oiae]|figli[oae]?', group: 'di gruppo|grupp[oi](?: di persone)?|folla', wedding: 'matrimoni[o]?|sposa', party: 'fest[ae]|complean(?:no|ni)', food: 'cib[oi]|piatt[oi]|pranz[oi]|cen[ae]|ristorant[ei]', dessert: 'dolc[ei]|tort[ae]|gelat[oi]|biscott[oi]', coffee: 'caffe', drink: 'bevand[ae]|birr[ae]|vin[oi]|cocktail',
    city: 'citta|edific[io]+|grattacieli?', street: 'strad[ae]|vie', bridge: 'pont[ei]', monument: 'monument[oi]|statu[ae]|castell[oi]|rovine', museum: 'muse[oi]', car: 'macchin[ae]|auto', motorcycle: 'moto|motociclett[ae]|scooter', bicycle: 'bici|biciclett[ae]', plane: 'aere[oi]|aeroport[oi]', boat: 'barc(?:a|he)|nav[ei]|croc[ie]+r[ae]', train: 'tren[oi]|metro|tram', book: 'libr[oi]', computer: 'computer|portatil[ei]', toy: 'giocattol[oi]|bambol[ae]|peluche', sport: 'sport|calcio|tennis|stadi[o]?|partit[ae]', concert: 'concert[oi]', fireworks: 'fuochi d artificio|fuochi artificiali',
    christmas: '(?:alber[oi]|decorazion[ei]) di natale|babbo natale', art: 'art[ei]|quadr[oi]|dipint[oi]|disegn[oi]', pool: 'piscin[ae]', home: 'casa|camera|cucina|salotto', clothes: 'vestit[oi]|abit[oi]|scarp[ae]' },
};

/** Arabic: words carry their article and prepositions (بالبحر); ask.ts allows them before any word. */
const ar: Pack = {
  numbers: { 'واحد': 1, 'واحده': 1, 'ثلاثه': 3, 'ثلاث': 3, 'اربعه': 4, 'اربع': 4, 'خمسه': 5, 'خمس': 5, 'سته': 6, 'ست': 6, 'سبعه': 7, 'سبع': 7, 'ثمانيه': 8, 'تسعه': 9, 'عشره': 10, 'عشر': 10 },
  units: { day: 'ايام|يوما|يوم', week: 'اسابيع|اسبوعا|اسبوع', month: 'اشهر|شهور|شهرا|شهر', year: 'سنوات|سنين|سنه|اعوام|عاما|عام' },
  months: ['يناير', 'فبراير', 'مارس', 'ابريل', 'مايو', 'يونيو|يونيه', 'يوليو|يوليه', 'اغسطس', 'سبتمبر', 'اكتوبر', 'نوفمبر', 'ديسمبر'],
  weekdays: ['الاثنين', 'الثلاثاء', 'الاربعاء', 'الخميس', 'الجمعه', 'السبت', 'الاحد'],
  ago: [['(?:قبل|من|منذ) اكثر من {N} {U}', 'older'], ['اقدم من {N} {U}', 'older'], ['(?:قبل|منذ|من) {N} {U}', 'that'], ['اخر {N} {U}', 'since'], ['(?:قبل|منذ) {U}', 'that'], ['(?:ال)?{U} (?:الماضيه?|الفائته?|السابقه?)', 'that'], ['اخر {U}', 'since']],
  current: ['(?:هذا|هذه) (?:ال)?{U}'],
  days: [['اول امس|قبل امس', 2], ['امس|البارحه', 1], ['اليوم|هذا الصباح|هذا المساء', 0]],
  hour: 'اخر ساعه|الساعه الاخيره', day24: 'اخر 24 ساعه', weekend: '(?:نهايه|عطله) الاسبوع(?: الماضيه?)?', weekday: '(?:يوم )?{D}(?: الماضي)?',
  dates: [['{d} (?:الي|و|-) {d} {M} ?{Y}?', 'ddMY'], ['{d} {M} ?{Y}?', 'dMY'], ['{M} ?{Y}?', 'MY'], ['(?:عام |سنه )?{Y}', 'Y']],
  since: 'منذ|من|ابتداء من', after: 'بعد', before: 'قبل', until: 'حتي|الي', and: 'و|الي|حتي|-', between: 'بين|من',
  not: 'بدون|من دون|بلا|ليس(?:ت)? فيها|لا', or: 'او',
  stop: 'صور[هي]?|صورتي|الصور|في|من|مع|علي|الي|عن|التي|الذي|كل|جميع|اريد|ان|اري|عرض|اعرض|ارني|لي|هذه|هذا|تلك|فيها|يظهر|تظهر|فقط|انا|كان|كانت|و|يوم|عام|سنه|شهر|ابحث|التقطتها|عندما',
  media: { video: 'فيديو(?:هات)?|مقاطع|مقطع', live: 'live ?photos?|صور حيه' }, only: 'صور فقط',
  heavy: '(?:ال)?فيديوهات (?:ال)?(?:كبيره|ثقيله)',
  smart: { screenshots: 'لقطات (?:ال)?شاشه|لقطه (?:ال)?شاشه|سكرين ?شوت', similar: 'مكرره|متشابهه|متطابقه', lowQuality: 'ضبابيه|مشوشه|غير واضحه|مهزوزه|مظلمه', text: 'مستندات|وثائق|فواتير|ايصالات|ملاحظات', later: 'لوقت لاحق|لاحقا', favorites: 'مفضله|المفضله' },
  unsealed: 'لم اراجعها|غير مراجعه',
  order: { largest: 'الاكبر|الاثقل|اكبر', smallest: 'الاصغر|الاخف|اصغر', newest: 'الاحدث|احدث', oldest: 'الاقدم|اقدم|قديمه', random: 'عشوائيه?' },
  concepts: { dog: 'كلاب|كلبه|كلب|جرو', cat: 'قطط|قطه|قط', bird: 'طيور|طائر|عصافير|عصفور', horse: 'خيول|خيل|حصان', fish: 'اسماك|سمك', animal: 'حيوانات|حيوان', beach: 'شاطئ|شاطي|شواطئ|شواطي', sea: 'بحر|محيط', mountain: 'جبال|جبل', snow: 'ثلوج|ثلج', forest: 'غابات|غابه', flower: 'زهور|ازهار|ورود|ورد|زهره', plant: 'نباتات|نبات|حديقه|اشجار|شجره', river: 'انهار|نهر|بحيرات|بحيره', waterfall: 'شلالات|شلال', sunset: 'غروب(?: الشمس)?|شروق(?: الشمس)?', night: 'ليليه|ليل|قمر|نجوم', rainbow: 'قوس قزح',
    people: 'اشخاص|ناس|احد|اصدقاء|عائله|اسره', baby: 'رضيع|رضع|مولود', child: 'اطفال|طفله|طفل', group: 'جماعيه|مجموعه', wedding: 'زفاف|عرس|زواج', party: 'حفلات|حفله|عيد ميلاد', food: 'طعام|اكل|مطاعم|مطعم', dessert: 'حلويات|كعكه|كعك', coffee: 'قهوه', drink: 'مشروبات|مشروب', city: 'مدينه|مدن|مباني', street: 'شوارع|شارع', bridge: 'جسور|جسر', monument: 'تماثيل|تمثال|قلعه|اثار', museum: 'متاحف|متحف', car: 'سيارات|سياره', motorcycle: 'دراجات ناريه|دراجه ناريه', bicycle: 'دراجات|دراجه', plane: 'طائرات|طائره|مطار', boat: 'قوارب|قارب|سفن|سفينه', train: 'قطارات|قطار|مترو',
    book: 'كتب|كتاب', computer: 'حواسيب|حاسوب|كمبيوتر', toy: 'العاب|لعبه|دميه', sport: 'رياضه|كره القدم', concert: 'حفلات موسيقيه|حفله موسيقيه', fireworks: 'العاب ناريه', christmas: 'شجره عيد الميلاد', art: 'لوحات|لوحه|فن', pool: 'مسبح|حوض سباحه', home: 'منزل|بيت|غرفه', clothes: 'ملابس|احذيه|فستان' },
};

/** Japanese has no spaces: words are looked for anywhere, longest first. */
const ja: Pack = {
  numbers: { '一': 1, '二': 2, '三': 3, '四': 4, '五': 5, '六': 6, '七': 7, '八': 8, '九': 9, '十': 10 },
  units: { day: '日', week: '週間|週', month: '(?:か|ヶ|カ|ケ|箇)月', year: '年' },
  months: ['1月', '2月', '3月', '4月', '5月', '6月', '7月', '8月', '9月', '10月', '11月', '12月'],
  weekdays: ['月曜日?', '火曜日?', '水曜日?', '木曜日?', '金曜日?', '土曜日?', '日曜日?'],
  ago: [['{N}{U}以上前', 'older'], ['{N}{U}より前', 'older'], ['{N}{U}前から', 'since'], ['{N}{U}前', 'that'], ['(?:過去|最近の?|直近の?|ここ|この){N}{U}間?', 'since']],
  current: [],
  days: [['一昨日|おととい|おとつい', 2], ['昨日|きのう|昨夜', 1], ['今日|きょう|今朝|今夜', 0]],
  hour: '(?:過去|直近の?|この)1時間|1時間前', day24: '(?:過去|直近の?|この)?24時間', weekend: '先週末|今週末|週末', weekday: '(?:先週の|この前の)?{D}',
  dates: [['{Y}年{M}{d}日', 'YMd'], ['{M}{d}日(?:から|〜|~|-)(?:{M})?{d}日', 'MdMd'], ['{M}{d}日', 'Md'], ['{Y}年の?{M}', 'YM'], ['{M}', 'M'], ['{Y}年?', 'Y']],
  since: '以降|から', after: 'より後|の後', before: 'より前|以前|の前', until: 'まで', and: 'から|〜|~|-|と', between: '',
  not: 'のない|がない|なしの?|いない|のいない|写っていない|以外の?', or: 'または|か|もしくは',
  stop: '写真|画像|見せて(?:ください)?|見たい|探して|表示して?|写って(?:いる|る)|入って(?:いる|る)|撮った|全部|すべて|うちの|私の|僕の|俺の|だけ|もの|やつ|一緒に?|の|を|が|は|と|に|で|も|や|な|から|まで|へ|ある|いる|した|して|ください|お願い|頃|ごろ|分|中',
  media: { video: '動画|ビデオ', live: 'live ?photos?|ライブフォト' }, only: '写真だけ|写真のみ',
  heavy: '(?:重い|大きい|サイズの大きな?)(?:動画|ビデオ)',
  smart: { screenshots: 'スクリーンショット|スクショ|画面収録', similar: '重複|似ている|似た|同じ|そっくり', lowQuality: 'ぼやけた|ぼけた|ぼけている|ブレた|ブレている|ピンぼけ|暗い', text: '書類|領収書|レシート|請求書|メモ|文書', later: 'あとで見る|後で見る|あとで|後で', favorites: 'お気に入り' },
  unsealed: 'まだ見ていない|未確認の?|未整理の?',
  order: { largest: '(?:一番)?(?:容量の?)?(?:重い|大きい)順?', smallest: '(?:一番)?(?:容量の?)?(?:軽い|小さい)順?', newest: '最新の?|新しい順?|最近の?', oldest: '(?:一番)?古い順?', random: 'ランダム' },
  concepts: { dog: '子犬|犬|ワンちゃん|わんちゃん|いぬ|イヌ', cat: '子猫|猫|ネコ|ねこ|にゃんこ', bird: '鳥|小鳥', horse: '馬', fish: '魚|水族館', animal: '動物|ペット', beach: 'ビーチ|海辺|砂浜', sea: '海', mountain: '山|火山', snow: '雪|スキー', forest: '森|林', flower: '花束|花|バラ|桜', plant: '植物|庭|木', river: '川|湖', waterfall: '滝', sunset: '夕焼け|夕日|日の出|朝焼け|夕陽', night: '夜景|夜空|夜|月夜|星空', rainbow: '虹',
    people: '人物|人々|人|友達|友だち|家族|誰か', baby: '赤ちゃん', child: '子供|子ども|こども', group: '集合写真|大勢', wedding: '結婚式|花嫁', party: 'パーティー?|誕生日', food: '食べ物|料理|ごはん|ご飯|レストラン|ランチ|ディナー', dessert: 'デザート|ケーキ|アイス|スイーツ|お菓子', coffee: 'コーヒー', drink: '飲み物|ビール|ワイン|お酒', city: '街並み|都市|街|ビル|建物', street: '道路|通り', bridge: '橋', monument: '記念碑|銅像|お?城|遺跡', museum: '美術館|博物館',
    car: '自動車|車', motorcycle: 'オートバイ|バイク', bicycle: '自転車', plane: '飛行機|空港', boat: '船|ボート|ヨット', train: '電車|列車|新幹線|地下鉄', book: '本|図書館', computer: 'パソコン|ノートパソコン', toy: 'おもちゃ|人形|ぬいぐるみ', sport: 'スポーツ|サッカー|野球|テニス', concert: 'コンサート|ライブ', fireworks: '花火', christmas: 'クリスマスツリー|サンタ', art: 'アート|絵画|絵', pool: 'プール', home: '家の中|自宅|家|部屋', clothes: '洋服|服|靴' },
};
/** Fixed Japanese words for a unit back or the current one: 先週, 今月… */
export const JA_UNITS: [string, Unit, number][] = [['先々週', 'week', 2], ['先週', 'week', 1], ['今週', 'week', 0], ['先々月', 'month', 2], ['先月', 'month', 1], ['今月', 'month', 0], ['一昨年|おととし', 'year', 2], ['去年|昨年', 'year', 1], ['今年', 'year', 0]];
/** Two of something is one word in Arabic. */
export const AR_PAIRS: [string, Unit][] = [['يومين', 'day'], ['اسبوعين', 'week'], ['شهرين', 'month'], ['سنتين|عامين', 'year']];

export const PACKS: Record<Lang, Pack> = { es, en, fr, de, it, ar, ja };
