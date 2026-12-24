import type { Lang } from '../i18n.ts';

/** Android wording for the texts that name iPhone-only things (the Photos app,
 * «Eliminado recientemente», iPhone, Settings paths). Keys are the same Spanish
 * source keys the app already passes to t(); on Android, t() reads this table
 * first, so no screen needs its own platform branch. Every key has all seven
 * languages (i18n test). Android moves deleted items to the trash of the phone's
 * gallery (Google Photos, Samsung Gallery…) for 30 days; CocoWash never opens or
 * empties it. */
type Text = Record<Lang, string>;
export const ANDROID_TEXT: Record<string, Text> = {
  "Una operación de Fotos quedó interrumpida. Comprueba su resultado en Fotos antes de volver a intentarla. Tus decisiones guardadas se conservan.": {
    "es": "Una operación de la galería quedó interrumpida. Comprueba su resultado en la galería antes de volver a intentarla. Tus decisiones guardadas se conservan.",
    "en": "A gallery operation was interrupted. Check its result in your gallery before trying it again. Your saved decisions are preserved.",
    "fr": "Une opération de la galerie a été interrompue. Vérifie son résultat dans la galerie avant de réessayer. Tes décisions enregistrées sont conservées.",
    "de": "Ein Galerie-Vorgang wurde unterbrochen. Prüfe das Ergebnis in deiner Galerie, bevor du ihn erneut versuchst. Deine gespeicherten Entscheidungen bleiben erhalten.",
    "it": "Un’operazione della galleria è stata interrotta. Controlla il risultato nella galleria prima di riprovare. Le decisioni salvate sono conservate.",
    "ar": "توقفت عملية في المعرض. تحقّق من نتيجتها في المعرض قبل المحاولة مجددًا. قراراتك المحفوظة لم تتغير.",
    "ja": "ギャラリーの操作が中断されました。再試行する前にギャラリーで結果を確認してください。保存済みの選択は保持されています。"
},
  "Fotos no muestra ahora los elementos pendientes. Puedes recuperarlos de la cola; no se darán por eliminados.": {
    "es": "La galería no muestra ahora los elementos pendientes. Puedes recuperarlos de la cola; no se darán por eliminados.",
    "en": "Your gallery is not showing the queued items right now. You can recover them from the queue; they will not be marked as deleted.",
    "fr": "La galerie n’affiche pas les éléments en attente pour le moment. Tu peux les retirer de la file ; ils ne seront pas considérés comme supprimés.",
    "de": "Deine Galerie zeigt die vorgemerkten Elemente gerade nicht an. Du kannst sie aus der Warteschlange zurückholen; sie werden nicht als gelöscht markiert.",
    "it": "La galleria non mostra gli elementi in coda al momento. Puoi recuperarli dalla coda; non verranno segnati come eliminati.",
    "ar": "لا يعرض المعرض العناصر المعلقة حاليًا. يمكنك استعادتها من قائمة الانتظار؛ لن تُعتبر محذوفة.",
    "ja": "現在ギャラリーに保留中の項目が表示されていません。削除待ちから戻すことができます。削除済みとして扱われることはありません。"
},
  // End of round: deleted items wait 30 days in the gallery's trash.
  'Fotos te pedirá confirmación; lo eliminado queda 30 días en «Eliminado recientemente», también en iCloud.': {
    es: 'Android te pedirá confirmación; lo eliminado queda 30 días en la papelera de tu galería.',
    en: 'Android will ask you to confirm; deleted items stay in your gallery’s trash for 30 days.',
    fr: 'Android te demandera de confirmer ; ce que tu supprimes reste 30 jours dans la corbeille de ta galerie.',
    de: 'Android fragt dich zur Bestätigung; Gelöschtes bleibt 30 Tage im Papierkorb deiner Galerie.',
    it: 'Android ti chiederà conferma; ciò che elimini resta 30 giorni nel cestino della galleria.',
    ar: 'سيطلب منك Android التأكيد؛ يبقى المحذوف 30 يومًا في سلة مهملات المعرض.',
    ja: 'Android が確認します。削除したものはギャラリーのゴミ箱に30日間残ります。',
  },
  'en «Eliminado recientemente»': {
    es: 'en la papelera', en: 'in the trash', fr: 'dans la corbeille', de: 'im Papierkorb',
    it: 'nel cestino', ar: 'في سلة المهملات', ja: 'ゴミ箱へ',
  },
  'Para vaciarlo ya': {
    es: 'Para vaciarla ya', en: 'To empty it now', fr: 'Pour la vider maintenant', de: 'Um ihn jetzt zu leeren',
    it: 'Per svuotarlo subito', ar: 'لإفراغها الآن', ja: '今すぐ空にするには',
  },
  'Abre Fotos.': {
    es: 'Abre tu galería (Google Fotos, Galería…).', en: 'Open your gallery app (Google Photos, Gallery…).',
    fr: 'Ouvre ta galerie (Google Photos, Galerie…).', de: 'Öffne deine Galerie-App (Google Fotos, Galerie…).',
    it: 'Apri la galleria (Google Foto, Galleria…).', ar: 'افتح تطبيق المعرض (صور Google أو المعرض…).',
    ja: 'ギャラリーアプリ（Google フォト、ギャラリーなど）を開きます。',
  },
  'Busca el álbum «Eliminado recientemente».': {
    es: 'Entra en la Papelera.', en: 'Go to Trash.', fr: 'Va dans la Corbeille.', de: 'Öffne den Papierkorb.',
    it: 'Vai nel Cestino.', ar: 'ادخل إلى سلة المهملات.', ja: 'ゴミ箱を開きます。',
  },
  'Toca Seleccionar › Eliminar todo.': {
    es: 'Vacíala desde su menú.', en: 'Empty it from its menu.', fr: 'Vide-la depuis son menu.',
    de: 'Leere ihn über sein Menü.', it: 'Svuotalo dal suo menu.', ar: 'أفرغها من قائمتها.', ja: 'メニューから空にします。',
  },
  'En 30 días, Fotos lo vacía solo.': {
    es: 'En 30 días, Android la vacía solo.', en: 'In 30 days, Android empties it on its own.',
    fr: 'Dans 30 jours, Android la vide tout seul.', de: 'Nach 30 Tagen leert Android ihn von selbst.',
    it: 'Tra 30 giorni Android lo svuota da solo.', ar: 'بعد 30 يومًا يفرغها Android تلقائيًا.',
    ja: '30日後に Android が自動で空にします。',
  },
  'Esperando a Fotos…': {
    es: 'Esperando a Android…', en: 'Waiting for Android…', fr: 'En attente d’Android…', de: 'Warte auf Android…',
    it: 'In attesa di Android…', ar: 'بانتظار Android…', ja: 'Android を待っています…',
  },
  // Access to photos and videos.
  'Permitir acceso a Fotos': {
    es: 'Permitir acceso a fotos y vídeos', en: 'Allow access to photos and videos', fr: 'Autoriser l’accès aux photos et vidéos',
    de: 'Zugriff auf Fotos und Videos erlauben', it: 'Consenti l’accesso a foto e video', ar: 'السماح بالوصول إلى الصور والفيديو',
    ja: '写真と動画へのアクセスを許可',
  },
  'Para empezar, permite el acceso a Fotos. Todo se queda en tu iPhone.': {
    es: 'Para empezar, permite el acceso a tus fotos y vídeos. Todo se queda en tu teléfono.',
    en: 'To start, allow access to your photos and videos. Everything stays on your phone.',
    fr: 'Pour commencer, autorise l’accès à tes photos et vidéos. Tout reste sur ton téléphone.',
    de: 'Erlaube zuerst den Zugriff auf deine Fotos und Videos. Alles bleibt auf deinem Handy.',
    it: 'Per iniziare, consenti l’accesso a foto e video. Tutto resta sul tuo telefono.',
    ar: 'للبدء، اسمح بالوصول إلى صورك ومقاطع الفيديو. كل شيء يبقى على هاتفك.',
    ja: 'まず写真と動画へのアクセスを許可してください。すべてスマホの中に残ります。',
  },
  'CocoWash necesita acceso a Fotos para mostrarte tu carrete. No sube ni comparte nada, y solo se borra lo que confirmes en Fotos.': {
    es: 'CocoWash necesita acceso a tus fotos y vídeos para mostrarte tu galería. No sube ni comparte nada, y solo se borra lo que confirmes en Android.',
    en: 'CocoWash needs access to your photos and videos to show you your gallery. It uploads and shares nothing, and only what you confirm in Android is deleted.',
    fr: 'CocoWash a besoin d’accéder à tes photos et vidéos pour te montrer ta galerie. Rien n’est envoyé ni partagé, et seul ce que tu confirmes dans Android est supprimé.',
    de: 'CocoWash braucht Zugriff auf deine Fotos und Videos, um dir deine Galerie zu zeigen. Nichts wird hochgeladen oder geteilt, und gelöscht wird nur, was du in Android bestätigst.',
    it: 'CocoWash ha bisogno di accedere a foto e video per mostrarti la galleria. Non carica né condivide nulla, e si elimina solo ciò che confermi in Android.',
    ar: 'يحتاج CocoWash إلى الوصول إلى صورك ومقاطع الفيديو ليعرض لك معرضك. لا يرفع أو يشارك أي شيء، ولا يُحذف إلا ما تؤكده في Android.',
    ja: 'ギャラリーを表示するため、CocoWash は写真と動画へのアクセスが必要です。何もアップロード・共有せず、削除されるのは Android で確認したものだけです。',
  },
  'Sin acceso a Fotos no podemos mostrarte tu carrete. Actívalo en Ajustes › CocoWash › Fotos y vuelve aquí.': {
    es: 'Sin acceso a tus fotos y vídeos no podemos mostrarte tu galería. Actívalo en Ajustes › Aplicaciones › CocoWash › Permisos y vuelve aquí.',
    en: 'Without access to your photos and videos we can’t show you your gallery. Turn it on in Settings › Apps › CocoWash › Permissions and come back.',
    fr: 'Sans accès à tes photos et vidéos, on ne peut pas te montrer ta galerie. Active-le dans Paramètres › Applications › CocoWash › Autorisations, puis reviens.',
    de: 'Ohne Zugriff auf deine Fotos und Videos können wir dir deine Galerie nicht zeigen. Aktiviere ihn unter Einstellungen › Apps › CocoWash › Berechtigungen und komm zurück.',
    it: 'Senza accesso a foto e video non possiamo mostrarti la galleria. Attivalo in Impostazioni › App › CocoWash › Autorizzazioni e torna qui.',
    ar: 'بدون الوصول إلى صورك ومقاطع الفيديو لا يمكننا عرض معرضك. فعّله من الإعدادات › التطبيقات › CocoWash › الأذونات ثم عُد إلى هنا.',
    ja: '写真と動画へのアクセスがないとギャラリーを表示できません。設定 › アプリ › CocoWash › 権限 で許可して、ここに戻ってください。',
  },
  'Abre Ajustes › CocoWash › Fotos para permitir el acceso.': {
    es: 'Abre Ajustes › Aplicaciones › CocoWash › Permisos para permitir el acceso.',
    en: 'Open Settings › Apps › CocoWash › Permissions to allow access.',
    fr: 'Ouvre Paramètres › Applications › CocoWash › Autorisations pour autoriser l’accès.',
    de: 'Öffne Einstellungen › Apps › CocoWash › Berechtigungen, um den Zugriff zu erlauben.',
    it: 'Apri Impostazioni › App › CocoWash › Autorizzazioni per consentire l’accesso.',
    ar: 'افتح الإعدادات › التطبيقات › CocoWash › الأذونات للسماح بالوصول.',
    ja: '設定 › アプリ › CocoWash › 権限 を開いてアクセスを許可してください。',
  },
  'Permite acceso a Fotos en Ajustes.': {
    es: 'Permite el acceso a fotos y vídeos en Ajustes.', en: 'Allow access to photos and videos in Settings.',
    fr: 'Autorise l’accès aux photos et vidéos dans les Paramètres.', de: 'Erlaube den Zugriff auf Fotos und Videos in den Einstellungen.',
    it: 'Consenti l’accesso a foto e video nelle Impostazioni.', ar: 'اسمح بالوصول إلى الصور والفيديو من الإعدادات.',
    ja: '設定で写真と動画へのアクセスを許可してください。',
  },
  'No se pudo abrir el selector de Fotos.': {
    es: 'No se pudo abrir el selector de fotos.', en: 'Couldn’t open the photo picker.', fr: 'Impossible d’ouvrir le sélecteur de photos.',
    de: 'Die Fotoauswahl konnte nicht geöffnet werden.', it: 'Impossibile aprire il selettore di foto.', ar: 'تعذّر فتح أداة اختيار الصور.',
    ja: '写真の選択画面を開けませんでした。',
  },
  'Abriendo Fotos…': {
    es: 'Abriendo la galería…', en: 'Opening the gallery…', fr: 'Ouverture de la galerie…', de: 'Galerie wird geöffnet…',
    it: 'Apertura della galleria…', ar: 'جارٍ فتح المعرض…', ja: 'ギャラリーを開いています…',
  },
  // Items that disappeared from the library.
  'Este elemento ya no está disponible en Fotos.': {
    es: 'Este elemento ya no está disponible en la galería.', en: 'This item is no longer in your gallery.',
    fr: 'Cet élément n’est plus dans ta galerie.', de: 'Dieses Element ist nicht mehr in deiner Galerie.',
    it: 'Questo elemento non è più nella galleria.', ar: 'لم يعد هذا العنصر في المعرض.', ja: 'この項目はギャラリーにもうありません。',
  },
  'Este vídeo ya no está en Fotos.': {
    es: 'Este vídeo ya no está en la galería.', en: 'This video is no longer in your gallery.', fr: 'Cette vidéo n’est plus dans ta galerie.',
    de: 'Dieses Video ist nicht mehr in deiner Galerie.', it: 'Questo video non è più nella galleria.', ar: 'لم يعد هذا الفيديو في المعرض.',
    ja: 'この動画はギャラリーにもうありません。',
  },
  'Ya no está\nen Fotos': {
    es: 'Ya no está\nen la galería', en: 'No longer\nin your gallery', fr: 'Plus dans\nta galerie', de: 'Nicht mehr\nin der Galerie',
    it: 'Non è più\nnella galleria', ar: 'لم يعد\nفي المعرض', ja: 'ギャラリーに\nもうありません',
  },
  'Algunas ya no\nestán en Fotos': {
    es: 'Algunas ya no\nestán en la galería', en: 'Some are no longer\nin your gallery', fr: 'Certaines ne sont plus\ndans ta galerie',
    de: 'Einige sind nicht mehr\nin der Galerie', it: 'Alcune non sono più\nnella galleria', ar: 'بعضها لم يعد\nفي المعرض',
    ja: '一部はギャラリーに\nもうありません',
  },
  // Android: hearts reach the gallery together when the round ends (one dialog).
  'Guardada en Favoritas': {
    es: 'Al terminar, irá a favoritas de tu galería', en: 'It’ll join your gallery’s favorites when you finish',
    fr: 'Elle rejoindra les favoris de ta galerie à la fin', de: 'Sie wird am Ende ein Favorit in deiner Galerie',
    it: 'Alla fine passerà tra i preferiti della galleria', ar: 'ستنضم إلى مفضلة المعرض عند الانتهاء',
    ja: '終了時にギャラリーのお気に入りに加わります',
  },
  '¡Se queda en tu carrete!': {
    es: '¡Se queda en tu galería!', en: 'It stays in your gallery!', fr: 'Elle reste dans ta galerie !', de: 'Es bleibt in deiner Galerie!',
    it: 'Resta nella tua galleria!', ar: 'تبقى في معرضك!', ja: 'ギャラリーに残ります！',
  },
  '¡A salvo en tu carrete!': {
    es: '¡A salvo en tu galería!', en: 'Safe in your gallery!', fr: 'À l’abri dans ta galerie !', de: 'Sicher in deiner Galerie!',
    it: 'Al sicuro nella tua galleria!', ar: 'في أمان في معرضك!', ja: 'ギャラリーに無事保存！',
  },
  'Desliza hacia arriba para guardarla en Favoritas': {
    es: 'Desliza hacia arriba para marcarla como favorita', en: 'Swipe up to mark it as a favorite', fr: 'Glisse vers le haut pour la mettre en favori',
    de: 'Wisch nach oben, um es als Favorit zu markieren', it: 'Scorri verso l’alto per segnarla come preferita', ar: 'اسحب للأعلى لتمييزها كمفضلة',
    ja: '上にスワイプでお気に入りに印を付けます',
  },
  // «iPhone» → the phone.
  'Tus fotos no salen de tu iPhone.': {
    es: 'Tus fotos no salen de tu teléfono.', en: 'Your photos never leave your phone.', fr: 'Tes photos ne quittent jamais ton téléphone.',
    de: 'Deine Fotos verlassen nie dein Handy.', it: 'Le tue foto non lasciano mai il telefono.', ar: 'لا تغادر صورك هاتفك أبدًا.',
    ja: '写真がスマホの外に出ることはありません。',
  },
  'Todo se analiza en tu iPhone.': {
    es: 'Todo se analiza en tu teléfono.', en: 'Everything is analyzed on your phone.', fr: 'Tout est analysé sur ton téléphone.',
    de: 'Alles wird auf deinem Handy analysiert.', it: 'Tutto viene analizzato sul tuo telefono.', ar: 'يُحلَّل كل شيء على هاتفك.',
    ja: 'すべてスマホの中で分析します。',
  },
  'Algunos datos no están disponibles en este iPhone.': {
    es: 'Algunos datos no están disponibles en este teléfono.', en: 'Some details aren’t available on this phone.',
    fr: 'Certaines données ne sont pas disponibles sur ce téléphone.', de: 'Einige Angaben sind auf diesem Handy nicht verfügbar.',
    it: 'Alcuni dati non sono disponibili su questo telefono.', ar: 'بعض البيانات غير متاحة على هذا الهاتف.',
    ja: 'このスマホでは一部の情報を表示できません。',
  },
  'Pantalla completa\nsolo en el iPhone': {
    es: 'Pantalla completa\nsolo en el teléfono', en: 'Full screen\non the phone only', fr: 'Plein écran\nsur le téléphone seulement',
    de: 'Vollbild\nnur auf dem Handy', it: 'Schermo intero\nsolo sul telefono', ar: 'ملء الشاشة\nعلى الهاتف فقط', ja: '全画面表示は\nスマホのみ',
  },
  'Revisando tu fototeca en el iPhone: {done} de {total}. Irán apareciendo más.': {
    es: 'Revisando tu galería en el teléfono: {done} de {total}. Irán apareciendo más.',
    en: 'Going through your gallery on your phone: {done} of {total}. More will show up.',
    fr: 'Analyse de ta galerie sur ton téléphone : {done} sur {total}. D’autres vont apparaître.',
    de: 'Deine Galerie auf dem Handy wird durchgesehen: {done} von {total}. Es kommen noch mehr.',
    it: 'Sto esaminando la galleria sul telefono: {done} di {total}. Ne arriveranno altre.',
    ar: 'جارٍ مراجعة معرضك على الهاتف: {done} من {total}. سيظهر المزيد.',
    ja: 'スマホのギャラリーを確認中：{total} 件中 {done} 件。まだ増えます。',
  },
  'Se mide lo que está en tu iPhone; lo que solo está en iCloud va al final.': {
    es: 'Se mide el tamaño de cada archivo en tu teléfono.', en: 'Each file’s size is measured on your phone.',
    fr: 'La taille de chaque fichier est mesurée sur ton téléphone.', de: 'Die Größe jeder Datei wird auf deinem Handy gemessen.',
    it: 'La dimensione di ogni file viene misurata sul telefono.', ar: 'يُقاس حجم كل ملف على هاتفك.',
    ja: '各ファイルのサイズをスマホの中で測ります。',
  },
  // Android cannot tell yet what is in each photo: the examples ask for what it can do.
  'Pídelo: fotos de ayer con mi perro': {
    es: 'Pídelo: capturas de la semana pasada', en: 'Ask: last week’s screenshots', fr: 'Demande : captures de la semaine dernière',
    de: 'Frag: Screenshots von letzter Woche', it: 'Chiedi: screenshot della settimana scorsa', ar: 'اطلب: لقطات الشاشة الأسبوع الماضي', ja: '例：先週のスクリーンショット',
  },
  'En Filtros escribe, por ejemplo, «fotos de hace 5 días con mi perro». También puedes dictarlo con el micrófono del teclado.': {
    es: 'En Filtros escribe, por ejemplo, «capturas de la semana pasada». También puedes dictarlo con el micrófono del teclado.',
    en: 'In Filters, type something like “last week’s screenshots”. You can also dictate it with the keyboard’s microphone.',
    fr: 'Dans Filtres, écris par exemple « captures de la semaine dernière ». Tu peux aussi le dicter avec le micro du clavier.',
    de: 'Schreib in den Filtern zum Beispiel „Screenshots von letzter Woche“. Du kannst es auch mit dem Mikrofon der Tastatur diktieren.',
    it: 'In Filtri scrivi, per esempio, «screenshot della settimana scorsa». Puoi anche dettarlo con il microfono della tastiera.',
    ar: 'اكتب في الفلاتر مثلًا «لقطات الشاشة الأسبوع الماضي». ويمكنك أيضًا إملاؤها بميكروفون لوحة المفاتيح.',
    ja: 'フィルターに「先週のスクリーンショット」のように入力してください。キーボードのマイクで音声入力もできます。',
  },
};

let previewPlatform: "ios" | "android" | undefined;
/** Browser preview only: the device chosen in the preview picker (iPhone / Pixel 10)
 * decides the platform wording, so the Android texts can be reviewed without a phone. */
export const setPreviewPlatform = (platform: "ios" | "android" | undefined) => { previewPlatform = platform; };

/** True inside the Android app (Capacitor sets window.Capacitor before any script),
 * or in the browser preview with the Pixel selected. */
export const onAndroid = (): boolean => {
  const cap = (globalThis as { Capacitor?: { getPlatform?: () => string; isNativePlatform?: () => boolean } }).Capacitor;
  if (cap?.isNativePlatform?.()) return cap.getPlatform?.() === "android";
  return previewPlatform === "android";
};
