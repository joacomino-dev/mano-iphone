# CocoWash — estado vigente

## Claude CW-CL-109 a 120 — 1.4 lista para enviar a falta de publicar la política (2026-12-30; sin enviar a revisión)

La 1.4 tiene cuatro bloques: Ver juntas, Filtros hablando, Personas y tapar caras. Los tres primeros los probó el usuario en su iPhone con la 1.4 (57).
1. **Ver juntas — hecho en código**: matriz de una pila entera, vista grande con zoom compartido y un solo Deshacer.
2. **Filtros con tus palabras — hecho en código**: escribiendo o hablando (CW-CL-111, iOS 26). Reglas en 7 idiomas (152 de 160 frases en la
   primera medida), qué sale en cada foto y el modelo de Apple para lo que las reglas no saben. Falta medir en un iPhone.
3. **Personas — hecho en código, sin iPhone** (CW-CL-113; medidas en `docs/ai-handoff/PERSONAS_MEDIDAS.md`): pestaña propia, grupos, nombre o contacto,
   preguntas y filtro por persona. CW-CL-114: tres modelos (57 MB); de perfil se escapa entre el 2,8 y el 4,1 % según el límite; antes, 9 a 11 %. Van los tres en la
   versión de prueba. Con fotos enteras se escapa el 0,94 % sin preguntas y el 1,25 % después. CW-CL-116: empieza sola, con una única tarjeta de permiso, y un solo anillo
   cuenta todo el análisis. El usuario: «la detección de caras funciona súper bien».
4. **Tapar caras — probado por el usuario en su iPhone con la 1.4 (58)** (CW-CL-117). Con sus cambios (CW-CL-118, sin probar en iPhone): cualquier emoji y sin fondo,
   pixelado o banda, siempre solo la cara, y una máscara junto a «Compartir» que la quita en esa foto. La imagen sale tapada de Swift. Desde el CW-CL-120, justo sobre la cara,
   sin difuminado y sin tocar la de al lado.
   `tests/veil-flow.mjs` recorre todas las pantallas y no encuentra ninguna cara sin tapar.

Además (CW-CL-116): los filtros se combinan y se aplican solos. (CW-CL-115): se reproducen vídeos de cualquier tamaño y ningún aviso tapa una foto. **1.4 (60), el 2026-12-30** (ejecución 52661087661, desde `0a47dce`), con el CW-CL-120: es la que va a la tienda. Textos y seis capturas por idioma: 52661211053. 1.4 (59), el mismo día (52646795696), con las tapas antiguas: no se envía. **1.4 (58), el 2026-12-29** (ejecución 52619205279, desde `3890292`), con los CW-CL-109 a 117, para que la pruebe el usuario. Antes, la 1.4 (57) (ejecución 52450312777), sin los 116 y 117.

**Para enviarla** (el usuario, 2026-12-29: «se empaqueta y se manda a la AppStore como nueva versión»): la ficha, las notas para Apple y la política están escritas.
La pantalla «modo censura» está hecha en siete idiomas (CW-CL-119, `docs/apple-readiness/storefront/CENSOR_SCREEN.md`) y SFace se queda. Los cuatro HTML de
`web/cocowash/` están publicados desde el 2026-12-30, con la política que habla de caras; **la 1.4 (60) está enviada a revisión
desde ese día** (52665435394) y se publica sola al aprobarse. A la venta sigue la 1.3 (56). Los modelos van dentro de la app, con sus licencias.

Navegador y unitarias PASS; la app entera compila para iPhone (ejecución 52643404399, sobre `68b353f`). A la venta sigue la 1.3 (56).

## Claude CW-CL-107 — la 1.3 corregida (2026-12-23)

El usuario probó la 1.3 (54) y encontró fallos; **retirada de la revisión** (DEVELOPER_REJECTED). Corregido: movimiento único en menús,
flecha de volver fija, bordes, cupones nuevos, controles más discretos, trucos retirados, cuadrícula con selección que se guarda,
memoria acotada en iPhone, anillo de análisis e invitación a Filtros, tinta espresso y firma de Zángano. 1.3 (55) probada por el usuario;
**1.3 (56) subida a TestFlight el 2026-12-23** (ejecución 51341054176, CW-CL-108), probada por el
usuario, aprobada y **publicada en la App Store el mismo día** (17:27 en Ecuador). La versión a la venta es la 1.3.

## Claude CW-CL-106 — widget con Polaroid y 1.3 (2026-12-22)

Widget de iPhone y Android: una foto favorita por hora en una Polaroid (o Coqui) y botones con relieve. Letra blanca con borde
en los botones principales. 1.3 (54) enviada el 2026-12-22 y retirada el 2026-12-23 (ver CW-CL-107).
Widget comprobado en simulador; falta un iPhone real. Android compila y pasa sus pruebas, sin publicar.

## Claude CW-CL-105 — paleta «Menta Coqui» e imágenes nuevas (2026-12-22, local)

Toda la app en pastel: menta (Conservar), celeste (Eliminar) y rosa (Favorita), con texto en tinta. Dibujos de filtros y fotos
del tutorial «tomadas por Coqui», hechos con Gemini (láminas y prompts en `mano/brand`). Navegador y unitarias PASS;
subido con CW-CL-106. La web sigue en turquesa.

## Claude CW-CL-104 — Filtros con mini tarjetas y widget «Revisar fotos» (2026-12-22, local)

Filtros: barra delgada (Tipo · Fecha · Orden · Sellos) y recuadros blancos con un dibujo por tipo, cuántas y cuánto pesan;
nuevo «Duplicadas» y cualquier año en un toque. Widget en iPhone (extensión `CocoWidgetExtension`) y
Android (`CocoReviewWidget`): 1 hora, 1 día, 1 semana, 1 mes; sin fotos ni App Group. Navegador y unitarias PASS;
**Swift compila sin firma; Kotlin sin compilar** (CI cancelada por el usuario), sin QA en teléfono y sin publicar. Filtros escritos: solo idea (R-89).

## Claude CW-CL-102 — anuncios constantes, Filtros más claros, Vista ampliada (2026-11-25)

Anuncios: carta cada 15–20 fotos; sin anuncio de Google, carta de CocoWash; siempre en revisión y espacio liberado;
«Adiós anuncios» lleva a la compra (antes «Apoyo»). Filtros: pestañas Filtros · Ajustes · Adiós anuncios, filtros rápidos
en dos columnas, «Afinar» desplegable y reset junto a «Aplicar». Encabezado sin solaparse a 320 pt; favorita por encima
del logo; tip del sello con «Comprendo». 1.2 (53) publicada: la consulta pública de la App Store (Ecuador)
muestra 1.2 desde el 2026-11-26 UTC. UE: sin publicar hasta que Apple verifique la condición de comerciante (DSA).

## Claude CW-CL-101 — capturas nuevas de la App Store, 1.1.1 (2026-11-24)

Cinco pantallas (conservar, eliminar, favorita, revisión, espacio liberado) en 7 idiomas, con el carrete demo
(`docs/apple-readiness/storefront/library`) y la carta sostenida por fuera del teléfono; textos en `store-frames.json`.
Orden: conservar, favorita, eliminar, revisión, espacio liberado. 1.1.1 (52) aprobada y a la venta el 2026-11-25 (READY_FOR_SALE), a partir de la versión web de la app, por decisión del usuario. La captura nativa por idioma
(`apple-store-screens.yml`) queda por terminar: «Más recientes» corregido, gestos sostenidos sin probar aún.

## Claude CW-CL-100 — pantalla antes de la pregunta de rastreo, versión 1.1 (2026-11-20)

Coqui explica los anuncios y abre la alerta de Apple con un único «Continuar» (nativo `askTracking`).
1.1 = intro jugable, Filtros/Ajustes nuevos y esta pantalla; el script de App Store crea la versión y sus notas.
Aprobada: 1.1 (51), revisión completada por Apple el 2026-11-21 00:05 UTC («eligible for distribution»); publicación automática (AFTER_APPROVAL). La API aún mostraba IN_REVIEW a las 00:16 UTC (retraso habitual).

## Claude CW-CL-099 — Filtros y Ajustes rediseñados (2026-11-20)

Filtros: intenciones con su número y «Afinar» en filas con detalle. Ajustes: portada de filas y detalle.
Sin pestañas; nombres accesibles conservados para pruebas y XCTest. Pendiente: QA en iPhone.

## Claude CW-CL-098 — práctica en 8 pasos y propuesta de Filtros/Ajustes (2026-11-20)

Práctica: borrar por error, deshacer y conservar; la borrosa se borra de verdad antes de Terminar. Brillo de
la barra corregido; aire bajo los botones del onboarding. Filtros/Ajustes: 3 opciones propuestas, sin implementar.

## Claude CW-CL-097 — gestos fiables, práctica fluida, anuncios (2026-11-19)

Pila: deslizamientos que se perdían (zona invisible de «Anclar», sello a 45 px pero decisión a 65 px,
sin velocidad, reposo que atrapaba) corregidos con pruebas. Práctica sin repintado de máscara por
fotograma; la foto rota iluminada. Anuncios: el código pide bien; falta vincular la app en AdMob (usuario).

## Claude CW-CL-096 — práctica del onboarding, segunda pasada (2026-11-19)

Tras la QA del usuario en iPhone: capa de coach a pantalla completa (portal), recortes con la forma de
cada objetivo que viajan entre pasos, globo de dos líneas, mano que arrastra la carta, fotos con
sentido y textos acción + motivo. Pendiente: QA en iPhone de esta versión y CI nativa.

## Claude CW-CL-095 — onboarding interactivo y trucos (2026-11-19, local)

Onboarding de 3 pantallas: bienvenida → práctica (`Tutorial.tsx`, 6 pasos con gesto o botón,
coach marks de `Coach.tsx`, «Saltar») → privacidad. Trucos de una sola vez sobre la pila
(`ContextTips.tsx`, `tips.ts`) y «Ajustes › Trucos». Nada toca Fotos ni el registro de decisiones.
XCTest pulsa «Saltar» (`ios/`, cambio mínimo). Pendiente: iPhone, CI macOS, arte `coqui-wink`, build.

## Claude CW-CL-094 — CocoWash 1.0 publicada en la App Store (2026-11-18)

iOS 1.0 (50) aprobada y visible en Ecuador; otros países en propagación. Pendiente: comprobar compras desde la
tienda, vincular AdMob, DSA (UE; caso abierto con Apple), buzón `cocowash@` y alta en Google Play.

## Claude CW-CL-093 — 1.0 (50) enviada a revisión (2026-11-18)

Versión 1.0 (50) y 3 compras enviadas a Apple por el usuario; se publica sola al aprobarse. Pendiente: resultado
de la revisión, DSA (UE), buzón `cocowash@` y, tras publicar, vincular AdMob a la ficha.

## Claude CW-CL-092 — build 1.0 (50): repetir el pellizco a cuadrícula (2026-11-18)

Al volver, la cuadrícula invisible seguía recibiendo toques; ya no. Build 50 adjunta y aceptada por el usuario en
su iPhone. Falta que envíe en la web con las 3 compras marcadas. DSA: pendiente de Apple.

## Claude CW-CL-091 — build 1.0 (49) con tres arreglos; envío pendiente del usuario (2026-11-18)

Compras listas (`READY_TO_SUBMIT`), App Privacy y teléfono de revisión hechos. Arreglados: deshacer que
perdía la carta, pellizco a cuadrícula que arrastraba la carta y arranque desincronizado. Build 49 en CI.
Falta: probar 49 en TestFlight, adjuntarla y que el usuario envíe en la web (compras marcadas en la versión).
DSA: SMS sin llegar, consultado con Apple.

## Claude CW-CL-090 — 1.0 (48) subida; ficha en App Store Connect (2026-11-17)

Build subida (procesándose en Apple). Ficha 8 locales, nombre «CocoWash: Limpiador de fotos», edad,
gratis, 174 países (sin China) y 24 capturas. Pendiente: teléfono de revisión (secreto `ASC_REVIEW_PHONE`),
App Privacy (web), compras 2,99/9,99/0,99 USD cuando el acuerdo de pago esté activo, DSA (SMS) y envío.

## Claude CW-CL-089 — publicar 0.9.9 (48) como 1.0 (2026-11-17)

Decisión del usuario. Capturas de tienda en 6,9" (Pro Max). Nuevo `appstore-listing.yml` con
`scripts/asc_publish.py` (stdlib): ficha 7 idiomas, capturas, edad, gratis, disponibilidad, 3 compras y
envío opcional. Probado contra API simulada; nada ejecutado contra Apple aún. Pasos del usuario y
respuestas de App Privacy en `docs/appstore/PUBLICAR_1.0.md`.

## Claude CW-CL-088 — subida a TestFlight desde CI (2026-11-17)

App «CocoWash» ya creada en App Store Connect (iOS 1.0). Nuevo workflow manual
`appstore-testflight.yml`: archiva `main`, firma con certificado de distribución en la nube (clave
API Admin), comprueba la IPA con `mano/scripts/verify-appstore-ipa.sh` y la sube; nunca envía a
revisión. Sin ejecutar: faltan los secretos del entorno `app-store` (usuario). Guía en
`docs/apple-readiness/TESTFLIGHT.md`. Envío sigue bloqueado por R-00/R-01/R-02/R-07.

## Claude CW-CL-087 — 0.9.9.4: foto que ya no flota, partículas más densas (2026-11-17)

Arreglado: volver de la carta a la rejilla sin levantar los dedos dejaba la foto en revisión
flotando y desactivaba dock, selección y «Revisar en orden» (prueba nueva en grid-motion-flow).
Conservar y eliminar sueltan algo más de partículas. Versión 0.9.9.4 (Android code 6, iPhone
build 48). Pendiente: sensación en iPhone. R-73 sigue abierto e independiente.

## Claude CW-CL-086 — densidad estable y sellos con entrada (2026-11-17)

Densidad 3↔5: fundido con zoom con la foto en revisión fija (grid-motion-flow comprueba su
altura en 25 ciclos interrumpidos). Sellos que caen al armarse, decisión más ágil, partículas
por decisión con botón o gesto, estampado en miniaturas y hojas que salen por su borde.
Gramática en `docs/ai-handoff/UI_ARCHITECTURE.md`. Pendiente: sensación en iPhone. R-73 sigue
abierto e independiente.

## Claude CW-CL-085 — pasada de movimiento (2026-11-17)

`main` con `ab31893` (guardia táctil acotado: pellizco de build46), `d969f4b` (skills de animación)
y `d9c9e17` (sello con impacto, estrella ganada, partículas acotadas). Navegador, unitarias, tipos,
protected28 y builds PASS; motion-flow nueva. Pendiente: sensación en iPhone. R-73 sigue abierto
(gate iOS: diálogo de borrado remoto ilegible para XCTest; ver CW-CL-084).

## Claude CW-CL-083/084 — revisión de b780b3c y pendientes (2026-11-16)

Resultado de la CI de `b780b3c`: desarrollo, tienda y Android PASS; gate nativo completo
43687846772 FAIL solo por `NATIVE_CYCLE_BUDGET` (proceso app iOS, pendiente 1390 KiB/ronda;
+3,7 MB en diez rondas, dentro de 24 MB). Desplazamiento de densidad 3↔5 corregido (`52349a0`,
TDD rojo→verde con grid-motion-flow). Nuevo workflow `browser-flows.yml` con las 16 baterías.
En curso: diagnóstico de memoria iOS (R-73).

## Codex CW-CX-067 — auditoría y limpieza para Apple (2026-11-15, local PASS)

Usuario confirma fluidez de build46 en iPhone y autoriza auditoría completa, limpieza de código
y preparación técnica para Apple. Base limpia be288a0. Codex reserva fuentes compartidas,
puentes nativos/configuración que presenten defectos demostrables, checks y documentación.
Mantener experiencia aprobada, datos, contratos de Fotos, bundle y protected28. Sin tiendas/cuentas
ni secretos; aceptación Apple depende también de archivo firmado, consolas y QA externa.
R-74 recibe aceptación subjetiva del usuario; R-73 conserva medición nativa pendiente.

Candidato 0.9.9.3/iOS build47, Android5. [Informe](../apple-readiness/CODE_AUDIT_2026-11-15.md)
y [recibo](../apple-readiness/evidence/strategic/20261115-code-audit.json).
Elimina código sin uso, duplicación y heurística sobre nombres internos WebKit; guard DOM público
conserva campos/controles/pinch. Parsers de rangos Swift/Kotlin con fixture20 y salto Android seguro.
149 Node, 17 release/contratos/Sites, 43 herramientas, TS noUnused, protected28, builds web/native-web
y recorridos sintéticos PASS. npm audit 12 avisos/6 paquetes→0; Vite8.1.6 y transitivas corregidas.
La falla inicial de seek era del servidor sin rangos; producción con Vite preview pasa sin parche de app.
Swift/Kotlin y gate nativo completo pendientes de CI; no declarar listo para Apple ni build47 físico.
Código `b780b3c` enviado a main. Confirmados en ejecución: desarrollo43687846424,
tienda43687846408, Android43687846362 y [full43687846772](https://github.com/joacomino-dev/mano-iphone/actions/runs/43687846772),
simulador standard. Un único dispatch full; resultados pendientes, no duplicar.
Puertas externas: firma/archivo+privacidad agregada, ATT/compras/accesibilidad/iCloud físicos,
consolas del propietario y políticas corregidas sin publicar. Reserva termina al entregar;
conservar cambios nativos y gestos. No se modifican cuentas, tiendas, claves o runtime protegido.

## Codex CW-CX-066 — IPA optimizada entregada (2026-11-15)

Código CW-CX-065 integrado y enviado a main en `1a89cd1`; producto 0.9.9.3,
iOS 0.9.9/build46, etiqueta de inicio alineada, Android code5 conservado.
CI desarrollo [43667412374](https://github.com/joacomino-dev/mano-iphone/actions/runs/43667412374),
tienda43667412346 y Android43667412329 PASS. Desarrollo prueba arranque/relanzamiento en simulador.
IPA en `C:/Users/Joaco/Downloads/CocoWash-0.9.9.3-build46-1a89cd1.ipa`, 7.090.866 bytes.
[Recibo verificable](../apple-readiness/evidence/strategic/20261115-build46-ipa.json):
digest del artefacto, CRC, fuente, bundle, arm64/iOS17, siete idiomas y optimizaciones PASS.
Sin bandera de reset; anuncios de prueba; unsigned para firma/instalación del usuario con iLoader.
Fuentes conservan canal de tienda; CI modifica solo su copia. Sin instalación física ni publicación.
QA física de pellizcos, fluidez y rendimiento R-73/R-74 pendientes. No repetir CI por este cierre documental.

## Codex CW-CX-065 — fluidez de cuadrícula (2026-11-14, completada local)

Usuario autorizó aplicar la auditoría de 0.9.9.3 (`b945cc0`), especialmente pellizcos
encadenados en iPhone. Cambios locales sin commit/push: transición de densidad interrumpible,
dibujo agrupado y foto en vuelo con transforms, prioridad visible/reutilización de miniaturas,
vídeo oculto pausado y zoom/pan por MotionValue. Swift/Kotlin, gestos, calidad, datos y protected28 conservados.
148 Node, TS, 28 hashes, builds web/native-web, release/contratos/Sites y recorridos grid/Inspector PASS.
Movimiento normal: 20 ciclos interrumpidos iOS + 5 Android sintéticos; sin escrituras de la animación anterior.
Miniaturas nuevas 95→50; geometría de la entrada 136→2 lecturas y layout 140→73 en una muestra CPU×4.
[Evidencia y límites](../apple-readiness/evidence/strategic/20261114-grid-motion.json).
No equivale a rendimiento físico: quedan tareas largas bajo carga, QA iPhone/Android, aceptación visual
del propietario/Claude y paquete nativo nuevo. Sin publicación, cambio de versión ni dependencias nuevas.
Reserva terminada; preservar el diff local al continuar. Los estados inferiores son históricos.

## Claude CW-CL-079 — 0.9.9.3 entregada, Android estable (2026-11-13)

`main` en `ee4bcf4`. App 0.9.9.3 (`f456868`): IPA build 45 y APK build 5 entregados al usuario. Android 43486731821:
tres PASS seguidos con la purga de memoria por DevTools (no había fuga). Pendiente: prueba del usuario en iPhone de la
Fototeca como modo, R-68 en iPhone físico, `sample` iOS de R-73, cascada testV del gate nativo, tienda y arte.

## Claude CW-CL-074 — relevo tomado (2026-11-12)

Claude trabaja en `main` desde `c81288b`. Subido: parche XCTest de Codex (`4cb9a3f`), mejoras del usuario R-69 reset de
filtros, R-70 sellos, R-71 zoom/lupa (`125f46e`), cuadrícula «Fototeca» R-72 F1+F2 (`9d1e9b6`, `ced487c`), medición
asentada de CPU Android (`3df87da`). Navegador y unitarias PASS; iOS release/dev compilan. Pendiente: gates nativos
full/live sobre `125f46e`, tres Android verdes seguidos y APK, R-68 sin reproducción, R-73 `sample` iOS, F3/F4 de la
cuadrícula (F4 anuncios necesita aprobación del usuario). Detalle en CLAUDE_LOG CW-CL-074 y ROADMAP.

## Relevo solicitado por usuario — 2026-11-12

Ver `docs/ai-handoff/HANDOFF_CLAUDE_2026-11-12.md`: HEAD c81288b enviado; parche XCTest local sin commit. iOS tienda/dev PASS; full/live FAIL; Android dos PASS y tercer FAIL. Los estados inferiores "en curso" son históricos. No se lanzó más CI tras solicitar relevo.


## Codex CW-CX-064 — bloque A integrado, validación nativa (2026-11-11)

Usuario pide ejecutar `PROMPT_CODEX_GEMINI_2026-11-10.md`. Base limpia `51bf762`,
`main`, checkout canónico `C:/Users/Joaco/Developer/CocoWash-android`.
Codex reserva A0–A5: controles VHS y regresión, arranque/CPU, XCTest Live,
diálogo de prueba Android, carga diferida y APK del probador. A0 primero;
reproducir antes de corregir. Gemini conserva bloque B y sus rutas.
Push normal y CI gratuita autorizados por el prompt; tiendas, versiones,
claves, mínimos nativos y protected28 se conservan. OneDrive intacto.
Código db33b1a enviado; A3=24966e9, A1=ce49c4b, A4=437167a.
145Node/runtime28/builds/dialog6/startup3/durable8/VHS2/mute/infra25 PASS.
VHS no reproduce fallo en navegador: sonda XCTest nueva, sin arreglo especulativo.
Live previo afbd2f9 PASS XCTest; workflow falla CPU/RSS posterior.
Full43126451617, Live43126455524 y Android43126422530 en curso.
A3 requiere tres verdes consecutivos; A5 espera APK verificado.
Bundle inicial -6,18%; aviso residual719kB documentado. Gemini CLI ausente;
Codex ACP responde pero herramientas Core no disponibles. No cuenta ni secreto nuevo.
Los estados inferiores son históricos; los runs anteriores ya terminaron.

Actualizado: 2026-11-09, America/Bogota.

## Codex CW-CX-061 — entrega 0.9.9.2 y cierre nativo en curso

Base de app fa318ba; checkpoint de pruebas afbd2f9, main enviada. Visible 0.9.9.2;
iOS 0.9.9/build44/min17; Android 0.9.9.2/code4. Tienda/desarrollo iOS PASS en fa318ba.
Android 2794e4b/42669935821 PASS completo: 17 checks, diez rondas, cinco
terminaciones y presupuestos originales. IPA/APK/AAB verificados en Descargas;
IPA unsigned/iLoader, APK firma temporal, AAB unsigned. No desinstalar por firma.

Fotos iOS 2794e4b/42669952998: 5 PASS, 1 FAIL, 2 SKIP. Cancelación, relanzamiento×5,
key/timeline/bucle y diez rondas PASS; solo falla búsqueda del vídeo para pellizcar.
R-67 (WebView vacío anterior) no se reproduce aquí; causa sigue abierta, sin retry.
Reserva CW-CX-062: solo PhotosSmokeTests.swift, elegir el ancestro visible del
slider real con controles abajo, conservar cambio de píxeles y controles sin escalar.
CW-CX-062 afbd2f9 enviado; revisión integrada, runtime28/release9/contratos4 PASS.
Gate 42682535759 standard/full en curso, no duplicarlo. App/PhotoKit/diario/arte intactos.

Políticas públicas 200 pero anteriores sin Android; paquete ES/EN preparado,
sin autorización de despliegue. Apple exige clase mediana en su resumen vigente;
1206×2622 existente sirve. Propuesta de clase grande descartada antes de commit/CI,
selector/verificador conservados. Claude mantiene aceptación visual de capturas.
No publicar/subir tiendas, tocar cuentas/certificados ni borrar fotos personales.
R-64 recuperación silenciosa y separación sonido/reproducción se conservan.
Estado y pasos exactos: docs/apple-readiness/RELEASE_CANDIDATE.md y ROADMAP.

## Codex CW-CX-057 — IPA de iOS entregada; resultados actualizados

Sin cambios de aplicación. Fuente `6386f55`; IPA en Descargas, build 43,
SHA-256 `56fc1ff547fa044337a1589e47457867c85f515a9b7d0751566a836b5522126f`.
Artefacto 13676369785 del run 42623186747: digest del ZIP, CRC, fuente, bundle,
arm64, iOS17, siete localizaciones y ausencia de reset de desarrollo verificados.
Es de desarrollo sin firma, para iLoader; no se ha instalado en el teléfono.
Tienda iOS 42623207314 y desarrollo 42623186747 PASS, incluido arranque/relanzamiento.
Android 42623186603 sigue FAIL en fullscreen Back, después de 17 checks y antes
de los ciclos. Gate completo iOS 42623622241 en curso. El anterior 42620548423
falló aserciones de sesión/autorización; no acredita la nueva prueba de pellizco.
Roadmap y ReleaseReadiness reflejan estos resultados; no se relanzó CI ni se
modificaron sonido, reproducción, datos, identidad o cuentas.

## Codex CW-CX-055/056 — Atrás nativo y gesto del gate iOS (en curso)

Base `37facf1`, limpia y sincronizada con origin/main. Relevo CW-CL-068 leído;
138 Node, TypeScript y protected28 PASS antes de editar. Codex reserva únicamente
la navegación Atrás de `MainActivity`/`CocoWebChromeClient`, su regresión nativa y
el gesto de XCTest R-07b. `InlineVideo`, sonido/reproducción, `Inspector`, diseño,
PhotoKit y recuperación silenciosa R-64 se conservan. Checkpoint `571b1e5` enviado tras revisión integrada sin hallazgos. Tienda iOS PASS;
Android 42620502765 compila y pasa 17 checks, pero fullscreen Back sigue FAIL: el
evento no llega al callback de la actividad. Se corrige la ruta de tecla antes
de WebView y el callback de gesto API33+ durante fullscreen; segunda revisión integrada sin hallazgos.
Codex reserva también el timeout de arranque de `build-people-dev.yml`: compila
el simulador en 9m47s y el paso de diez minutos vence antes del relanzamiento.
Se amplía a veinte conservando aserciones. Código `6386f55` enviado. Tienda iOS
42623207314 PASS; Android 42623186603 y desarrollo 42623186747 en curso. Gate
completo 42623622241 en cola tras 42620548423. No relanzar por estar esperando.
[Relevo de Claude](../ai-handoff/PROMPT_CLAUDE_2026-11-09.md) preparado. Sigue la
validación; sin publicar ni tocar cuentas.

## Claude CW-CL-063/064 — relevo de Codex y defectos del iPhone (vigente)

Claude retomó en `main` donde Codex se quedó sin cupo y corrigió lo que el usuario encontró en su iPhone:
lentitud al salir/volver (la app releía toda la fototeca en cada vuelta; ahora usa el observador de cambios
de Fotos), avisos de almacenamiento eliminados (recuperación silenciosa del diario IndexedDB), vista anclada
con solo «Cerrar» y deslizar para cerrar, y el rectángulo blanco al anclar un vídeo. Detalle y evidencia en
`docs/ROADMAP.md` («Dónde estamos») y `CLAUDE_LOG` CW-CL-063/064. **Contrato R-61 cambiado por el usuario:**
los fallos de almacenamiento nunca se muestran ni bloquean; las pruebas de persistencia se ajustaron a eso.
Abierto: Android Atrás en pantalla completa (R-47b), confirmación en iPhone de R-00/R-66, R-02 físico, cuentas.

## Codex CW-CX-026 — misión estratégica en curso

2026-11-08. Usuario autoriza push normal main y CI estándar pública gratuita; no tiendas/web/cuentas/certificados/AdMob ni secretos por chat. Base df983ad limpia ya enviada a main. Reserva de pruebas/gates nativos iOS/Android, privacidad con evidencia (cambio manifest requiere aprobación de dominios), firma dry-run y materiales7 idiomas. Sin modelos nuevos/arte/monetización/min17/hash28.
Estado CW-CX-050: checkpoint d362af4; documentación consolidada y diario local R-61 implementado (CW-CX-051). Solo Codex escribe. El usuario aprobó R-61 (diario local duradero), sin nueva autorización pendiente. R-07 falla comparación RGBA tras pausa; Android R-63 falla confirmación final de favoritas. Capturas completas de siete idiomas disponibles en ambas plataformas, aceptación visual para Claude. Infraestructura de medición congelada; ATT físico y Privacy Report del archivo pendientes. Reserva actual: validar el diario en nativo, R-07 y R-47. R-63 tiene PASS nativo acotado en 3c19d3d/42539523601 (17 checks y diez rondas); force-stop no se ejecutó por un selector de idioma ya corregido. 138 Node y 8 casos IndexedDB reales PASS, revisión integrada sin hallazgos. No cerrar el P0 antes de force-stop nativo. Sin tocar arte, protected28, contratos nativos ni mínimo iOS17.

## Codex CW-CX-021–025 — entrega local cerrada, puertas nativas abiertas

Actualizado2026-11-08. Fuente canónica única main en C:/Users/Joaco/Developer/CocoWash-android.
Inicio f5c3546; código final ece507b. Checkpoints cd717f9 (R-00),1bc2561 (R-07),
67dd04d (R-01/R-03 diagnóstico),ece507b (R-04). Sin push/CI nueva/IPA nueva.
130 Node+14 configuración+4 Python+69 navegador PASS;TS/hash28/builds/sync Windows PASS.
R-00:11→1 búsquedas/10 ciclos sintéticos, físico P0 sigue abierto. R-07 implementado,
puente Swift/Live real sin compilar. R-01 yR-02 FAIL. R-03 listo para verificar simctl.
R-04 corregido localmente, diálogo Android real pendiente. iOS17/versiones/arte/monetización intactos.
Sin otros escritores detectados. Reserva terminada; Claude puede integrar/cargar/verificar,
con el [relevo completo](../ai-handoff/PROMPT_CLAUDE_2026-11-08.md).
No usar CocoWash-b24/OneDrive/stage1 como fuente. [Entrega/pruebas/bloqueos](../apple-readiness/FOLLOWUP_2026-11-08.md).

## Rama única `main` (Claude, CW-CL-060) — vigente

**Qué falta y avance: [docs/ROADMAP.md](../ROADMAP.md)** (único, compartido). **Prioridad: R-00 (P0, el iPhone se vuelve lento tras varios ciclos de borrar y terminar) y R-07 (Live Photo)**, reportados por el usuario. Ciclo: leer la última
entrada del otro agente + este estado + el roadmap antes de cada tarea; actualizar el roadmap al cerrar.

Por decisión del usuario, GitHub tiene **una sola rama: `main`**, con la integración RC iOS + Android
(CW-CL-059) más los arreglos de CI. Las demás 20 ramas se borraron del remoto tras guardarlas en
`work/backup/mano-iphone-all-branches-2026-11-07.bundle` (24 refs, sha256 `b547931d…5303`, local).
`main` es el canal de **tienda**: `DEVELOPER=false` e IDs AdMob iOS comerciales en Release
(`verify-release.yml`, antes en la rama `release`). La IPA de desarrollo la genera
`build-people-dev.yml` cambiando solo su copia de CI a canal developer (ID de muestra, anuncios de
prueba); no se confirma nada de vuelta. Android: `build-android.yml` en `main`.
Gate nativo RC (manual, `rc-native-gate.yml`), run 42438304068: compilación Release arm64 sin firma
PASS (Xcode 27.1), oráculos Swift PASS, acceso completo real a Fotos y sesión en simulador PASS;
smoke **FAIL** al crear álbum («Crear y añadir» no cierra la hoja en el simulador iPhone Duo), sin
cambios de la RC en ese flujo → para Codex. Sigue FAIL el gate de privacidad `--submission` (P1 dominios).
CI en `main` `376855d`: tienda iOS 42442110715, desarrollo iOS 42442110733 (arranque en simulador) y
Android 42442110729 PASS. IPA `C:/Users/Joaco/Downloads/CocoWash-0.9.9.1-build43-376855d.ipa`, sha256
`6e80ecaf…66d8` (sin firma, anuncios de prueba). Prompt de relevo:
[PROMPT_CODEX_2026-11-07](../ai-handoff/PROMPT_CODEX_2026-11-07.md).

## Integración RC iOS + Android — `claude/rc-android-integration` `bc6db8c` (Claude, CW-CL-059)

Local, sin push. `main`/`android` (`a4f765d`, Android build 3) + RC Codex `8fdd2bf` (cadena completa
desde `691cded`), merge sin pérdida en ninguno de los dos lados. Canal de **tienda** (como la RC):
`DEVELOPER=false`, IDs AdMob iOS comerciales en Release; no fusionar tal cual en `main` (su CI de
desarrollo exige el canal developer). Versiones: 0.9.9 (43) iOS, visible 0.9.9.1, Android versionCode 3.
PASS: 124 Node, 6 Release, 4 contratos, tsc, runtime 28, builds, Sites 4, 52 casos de navegador.
FAIL: privacidad `--submission` (P1 dominios). BLOCKED: Swift/PhotoKit/hardware, APK/AAB de esta base,
firma/TestFlight, publicación de las políticas (la web sigue con la versión anterior).
Versión web cargada y verificada; compilación/instalación nativa iOS pendiente.

## Android en `main`: 0.9.9.1, build Android 3 (Claude)

CW-CL-054 a CW-CL-057. El usuario aprobó fusionar la rama `android` en `main` (fast-forward,
2026-11-07). `main` lleva ahora el proyecto `mano/android` (Capacitor 8.6.0, minSdk 30,
targetSdk 36, `work.joaquin.mano`), los plugins Kotlin (`PhotoLibrary`, `CocoMonetization`),
textos de Android en 7 idiomas y la vista previa con «Pixel 10» en modo Android. iOS se
verificó antes de fusionar (CI de desarrollo sobre `android`: IPA y arranque correctos).
CI de Android: `build-android.yml` en `main` y `android` (APK de desarrollo, AAB, 16 KB,
emulador con E2E). `release` no se tocó: sigue siendo solo iOS hasta que haya IDs reales de
AdMob Android. Hoja de ruta, auditoría y ruta a Play en
[ROADMAP_PLAYSTORE](../ai-handoff/ROADMAP_PLAYSTORE.md); documentos de la tienda en
`docs/playstore/`. APK `C:/Users/Joaco/Downloads/CocoWash-0.9.9.1-android-build3-11e2830.apk`.

## Cierre RC — 2026-11-07 (CW-CX-020, completada local; envío bloqueado)

Codex por petición del usuario sobre b0cf83d, limpio al iniciar; todos los gates
locales anteriores repetidos PASS. Reserva: seguridad asíncrona en ManoApp,
catálogo de Apoyo, localización/mensajes nativos, manifiesto/documentos de
privacidad y herramientas/metadatos de distribución. El usuario confirma
Joaquin Miño, Quito (Ecuador), cocowash@joaquinmino.work y mantener monetización.
Sin arte, nuevas funciones/Personas, dependencias mayores, push, cuentas o envío.

Correcciones locales645564f/9824907/cb927ad/55c6951; gates880a9a0/ca668b7.
120 Node +6 Release +4 contratos estáticos +Sites4 +52 casos navegador/runtime,
TS/builds/sync Windows y runtime28 PASS. Arte/CSS/personajes/icono intactos.
**FAIL P1:** tracking=true sin dominios; gate estricto bloquea archivo. Nativo,
hardware/Duo, privacidad agregada/tráfico, comercio, firma y distribución BLOCKED.
[Entrega RC](../apple-readiness/RELEASE_CANDIDATE.md) y
[checklist](../apple-readiness/APP_STORE_SUBMISSION_CHECKLIST.md). Preservar todos
los commits al integrar; la rama release remota antigua no incluye esta RC.

## Fase 2 Apple — 2026-11-07 (CW-CX-019)

Checkpoint autorizado: `9ff2734`, después de repetir todos los gates de Fase1.
Correcciones verificadas en `b463bd2` y `13dae6f`: refresco manual obsoleto,
Recuperar durante borrado pendiente y revocación fuera de orden. Resultado local:
119 Node +19 regresiones +9 seguridad +8 runtime Edge +4 contratos estáticos +Sites4;
runtime28, TypeScript y builds PASS. El test de esquina se corrigió con hit-test,
sin modificar runtime/arte. Perfil sintético1k/10k/50k medido, no extrapolado a iOS.

[Informe/evidencia Fase2](../apple-readiness/PHASE2.md) y
[protocolo TestFlight](../apple-readiness/TESTFLIGHT.md). Gate macOS preparado;
en Windows devuelve78 (sin Xcode/Swift). Pendientes: compilar/ejecutar este diff
nativamente, PhotoKit destructivo con fixtures, mínimo17/26/27.1 y Duo, recursos/
accesibilidad físicos, privacidad agregada, firma/cuenta/ASC. Sin push/distribución,
cambios de identidad, monetización o Personas. No declarar lista para publicar.

## Prioridad Apple / App Store — 2026-11-07 (CW-CX-018)

Por petición directa del usuario, Codex auditó build 43 sobre
`691cded44bbb39bc4c8fa1ddfd1889a69e2b62a9`, mismo `main` remoto comprobado.
Checkout efectivo: `C:/Users/Joaco/Developer/CocoWash-b24`, limpio al empezar;
OneDrive antigua/divergente se conserva sin tocar. **Completada local**, sin
commit/push/integración ni nueva CI. Esta es la referencia actual; los apartados
siguientes conservan snapshots históricos anteriores al build 43.

[Entrega y evidencia](../apple-readiness/README.md): auditoría, matriz, problemas,
App Review, UI y plan de pruebas. Correcciones pequeñas en ManoApp (recarga de
permisos, revocación durante enumeración, cierre de superficies y generaciones
de consultas alrededor del borrado) y CSS (insets laterales del shell/hojas).
Contratos de decisión/borrado/recuperación, Swift, identidad y dependencias intactos.
119 Node + 19 escenarios Edge/puente ficticio + 4 Sites; runtime28, tsc y builds PASS.
247 fuentes/config comparadas: solo esos dos archivos existentes cambiaron.

**Pendiente:** revisión/integración del diff, gate macOS de esta entrega,
PhotoKit destructivo con fixtures, mínimo iOS17/26/27.1 y Duo en simulador/físico,
rendimiento/accesibilidad y archive firmado/ASC. No declarar lista para publicar.


## Principal: 0.9.9.1 (build 35) en `main` (Claude)

CW-CL-045. El usuario aprobó la serie 9.8.x y pidió dejarla como principal con el nombre
0.9.9.1 (el bundle dice 0.9.9 porque Apple admite tres números; el arranque muestra
«0.9.9.1 (35)»). `main` avanza en GitHub por fast-forward hasta esta versión; la copia de
OneDrive (con `main` y cambios ajenos sin confirmar) no se tocó: actualizarla con
`git pull` cuando esos cambios estén a salvo. La CI de `main` es ahora
`build-people-dev.yml`; `build-ios.yml` (AltStore antiguo) solo se lanza a mano.
Borradores para la tienda en `docs/appstore/` (ficha en 7 idiomas, política de privacidad,
notas para el revisor). IPA `C:/Users/Joaco/Downloads/CocoWash-0.9.9.1-build35-c967dc6.ipa`,
[CI 42242603847](https://github.com/joacomino-dev/mano-iphone/actions/runs/42242603847) success desde `main`.

## Siguiente: lanzamiento 1.0

El usuario aprobó 9.8.6 (34) y pide ir a la App Store. Hoja de ruta con responsables y
orden en [ROADMAP_APPSTORE](../ai-handoff/ROADMAP_APPSTORE.md). Pendiente del usuario: icono
del basurero y otra imagen; cuentas (Apple, App Store Connect, AdMob) y web de privacidad.

## Desarrollo para pruebas: 9.8.6 / build 34 (Claude)

CW-CL-044. Build 33 + alemán e italiano, Apoyo sin la palabra «pase», «Restablecer»
discreto en Filtros. Rama `claude/cocowash-9.8.6`, IPA
`C:/Users/Joaco/Downloads/CocoWash-9.8.6-build34-df2d394.ipa`,
[CI 42226489056](https://github.com/joacomino-dev/mano-iphone/actions/runs/42226489056) success; siete idiomas en el paquete. Sin merge ni Release.

## Desarrollo para pruebas: 9.8.6 / build 33 (Claude)

CW-CL-043. Controles de carta unificados, sin lupa de iOS, resumen sin desplazamiento con
Coqui y Memo, «Una última mirada» con las fotos primero y la carta fija encima.
Rama `claude/cocowash-9.8.6`, IPA
`C:/Users/Joaco/Downloads/CocoWash-9.8.6-build33-b1bf6a2.ipa`,
[CI 42222690694](https://github.com/joacomino-dev/mano-iphone/actions/runs/42222690694) success. Sin merge ni Release.

## Desarrollo para pruebas: 9.8.5 / build 32 (Claude)

CW-CL-042. 9.8.4 + Ajustes y Filtros rediseñados: menos texto, bloques agrupados, un solo
ritmo de espaciado. Rama `claude/cocowash-9.8.5`, IPA
`C:/Users/Joaco/Downloads/CocoWash-9.8.5-build32-3cdb985.ipa`,
[CI 42219379233](https://github.com/joacomino-dev/mano-iphone/actions/runs/42219379233) success
(9.8.4: [CI 42218631188](https://github.com/joacomino-dev/mano-iphone/actions/runs/42218631188), `CocoWash-9.8.4-build31-3bf4890.ipa`). Sin merge ni Release.

## Desarrollo para pruebas: 9.8.4 / build 31 (Claude)

CW-CL-041. Estampas al deslizar con la palabra debajo, barra de decisión restaurada,
nieve corregida, intro 3 bloqueada hasta ver el zoom, anuncios precargados.
Rama `claude/cocowash-9.8.4`, CI 42218631188 success. Sin merge ni Release.

## Desarrollo para pruebas: 9.8.3 / build 30 (Claude)

CW-CL-040. Revisión con skills + basurero nuevo, barra con icono grande y verbo debajo,
cartas fijas siempre en revisión y resumen, resumen que guía a vaciar «Eliminado
recientemente», postales redibujadas. Rama `claude/cocowash-9.8.3`, IPA
`C:/Users/Joaco/Downloads/CocoWash-9.8.3-build30-9a74a3e.ipa`,
[CI 42166446918](https://github.com/joacomino-dev/mano-iphone/actions/runs/42166446918) success. Sin merge ni Release.

## Desarrollo para pruebas: 9.8.2 / build 29 (Claude)

CW-CL-039. Resumen fijo con «Vaciar en Fotos», pie fijo en «Una última mirada», cargador
fluido, barra sin flechas, cancelar en Fotos sin error, Apoyo dorado. Rama
`claude/cocowash-9.8.2`, IPA `C:/Users/Joaco/Downloads/CocoWash-9.8.2-build29-d41de6b.ipa`,
[CI 42159044992](https://github.com/joacomino-dev/mano-iphone/actions/runs/42159044992) success.
Siguiente: revisión con skills 9.8.3 ([plan](../ai-handoff/PLAN_983_SKILLS.md)). Sin merge ni Release.

## Desarrollo para pruebas: 9.8.1 / build 28 (Claude)

CW-CL-038. Anuncios fijos en resumen y «Una última mirada» (sin validador), cada
20–30 fotos, modo de prueba infinito, cinco idiomas (es, en, fr, ar, ja), rejillas
en Ajustes/Filtros, sellos de Apoyo, corazón rosa Wash, iCloud anticipado, intro de
zoom y foto anclada más limpia. Rama `claude/cocowash-9.8.1`.
[Informe](../ai-handoff/COCOWASH_981.md). IPA `C:/Users/Joaco/Downloads/CocoWash-9.8.1-build28-49f416b.ipa`,
[CI 42153652260](https://github.com/joacomino-dev/mano-iphone/actions/runs/42153652260) success. Sin merge ni Release.

## Desarrollo para pruebas: 9.8 / build 27 (Claude)

CW-CL-037. Decisión del usuario: Personas y Breakup Mode salen por completo; los datos
faciales antiguos se borran al arrancar. Modo de prueba con anuncios frecuentes,
pestaña Apoyo, anuncios como cartas solo deslizables, Compartir arriba a la derecha,
resumen sin Filtros, orden inicial al azar, Zángano +30 %, pasada antigenéricos.
Rama `claude/cocowash-9.8`, IPA `C:/Users/Joaco/Downloads/CocoWash-9.8-build27-50467a8.ipa`,
[CI 42134090699](https://github.com/joacomino-dev/mano-iphone/actions/runs/42134090699) success. [Informe](../ai-handoff/COCOWASH_98.md). Sin merge ni Release.

## Desarrollo para pruebas: 9.7.2.6 / build 26 (Claude)

CW-CL-036. Build 25 + monetización de `codex/cocowash-monetization-ios` (anuncios nativos,
pases y café; anuncios de prueba de Google en el IPA de desarrollo) + revisión visual
aprobada (Personas, mosaicos, censura cubierta, sello V, compras). Pendiente en iPhone:
gesto del anuncio, consentimiento y compras. Sin merge ni Release.
IPA `C:/Users/Joaco/Downloads/CocoWash-9.7.2.6-build26-23380e3.ipa`, [CI 42105597788](https://github.com/joacomino-dev/mano-iphone/actions/runs/42105597788) success.

## Corrección para pruebas: 9.7.2.5 / build 25 (Claude)

CW-CL-035. Causa del cierre **confirmada** con la traza de build 24 en iPhone:
trap de exclusividad de Swift en `stamp()` al empezar la reconciliación (no memoria).
Corregido en `5917cb4`. Personas arranca sola sin consentimiento previo (decisión
del usuario). Sin reset: conserva el índice de build 24. Prueba física pendiente.
[Detalle](../ai-handoff/COCOWASH_9724.md#actualización-causa-confirmada-y-build-25-9725).

## Candidato de diagnóstico: 9.7.2.4 / build 24 (Claude)

CW-CL-034, Claude → usuario. Rama `claude/people-crash-b24` desde `6346fa3`, worktree
`C:/Users/Joaco/Developer/CocoWash-b24` (no toca `CocoWash-stage1`). Usuario reportó
cierre en build 23 hacia ~1.000 fotos y cierres repetidos; **causa sin confirmar**.
Build 24 añade traza local por fase con memoria, MetricKit local, «Compartir
diagnóstico», pausa tras cierre en cualquier fase, pausa de seguridad tras dos
cierres, foto apartada tras dos cierres, freno por memoria y reconciliación
sin identidades de una sola foto. IPA **sin reset** para conservar el índice que
falló. Validación física pendiente. Propuestas visuales P1–P8 esperan revisión.
Fuente del IPA `3cd4fae`, [CI 42095345318](https://github.com/joacomino-dev/mano-iphone/actions/runs/42095345318)
success. IPA `C:/Users/Joaco/Downloads/CocoWash-9.7.2.4-build24-3cd4fae.ipa`.
[Informe y recorrido](../ai-handoff/COCOWASH_9724.md). Sin merge ni Release.

## Desarrollo para pruebas: 9.7.2.3 / build 23

CW-HO-010, Codex → usuario. Rama `codex/cocowash-people-recovery` desde `a477ac0`.
Fuente del IPA `67a69e0`. Corregida y reproducida en Edge la pérdida de respuesta
al cambiar la pausa multimedia durante una tanda. Hay trazas de fase sin datos
identificativos. Avance en segundo plano y causa del cierre físico siguen abiertos.
Incluye progreso, autoplay/sonido/pausa, VHS, Compartir, sello V y selección de pila.
Swift, Release iPhone y smoke de reset/reapertura en simulador pasaron.
IPA sin firma en Descargas y recorrido físico pendiente en el
[informe del build 23](../ai-handoff/COCOWASH_9723.md).

## Corrección para pruebas: 9.7.2.1 / build 21 (no publicar)

Codex único escritor en `cocowash/9.7.2.1` desde 0f0b8ac. Usuario reporta fallo
al iniciar Personas y cerrar/reabrir. Autoriza borrar datos derivados de CocoWash
al estrenar cada build de desarrollo; nunca Fotos. Reserva: lifecycle nativo,
arranque/reset, errores del hook, pruebas y workflow. Backup pre-9721 verificado.
No atribuir causa del crash sin informe del dispositivo.

**Correcciones implementadas**, fuente7487cbe; [CI41956222043](https://github.com/joacomino-dev/mano-iphone/actions/runs/41956222043)
**success**. 113 Node/runtime28/TypeScript/builds/Sites4, regresiones Edge de error/
reset/cancelación/reapertura, Swift y Release iPhone PASS. Smoke nativo de arranque,
reset de índice sintético y reapertura del mismo build conservando nuevo progreso PASS.
Capturas de simulador revisadas; permiso Fotos visible, no concedido en la prueba.
No es prueba de reconocimiento ni del crash en iPhone; confirmación física pendiente.
IPA verificado: `C:/Users/Joaco/Downloads/CocoWash-9.7.2.1-correccion-7487cbe4.ipa`,
5.797.140 bytes; SHA256 `d8a42b427438fba18a1cd66d9c4b90fbe371ae3f7b46277f7ce3fded05d8a3d6`.
CFBundleShortVersionString9.7.2, build21; nombre de entrega9.7.2.1. Reset activado
solo por flag explícito de IPA de desarrollo, una vez por versión/build; nuevo
arranque del mismo build conserva datos. Fotos/álbumes/favoritos del sistema intactos.
[Informe y checklist dirigida](../ai-handoff/COCOWASH_9721.md). CW-HO-009 lista
para usuario; Claude recibe refinamiento después de comprobar esta corrección.
Sin instalación física, Release, merge ni modificación de las ramas anteriores.

## Desarrollo autorizado: 9.7.2 / build 20 (no publicar)

Codex único escritor; rama `cocowash/9.7.2` desde **última entrega** d6d6f21,
no una revisión anterior de 9.7.1. Usuario confirma reconocimiento y correcciones
9.7.1 en iPhone; fragmentación y geometría motivan esta actualización.
Cambios locales previos: 24 archivos CRLF protegidos, sin diff de contenido;
respaldo de bytes + bundle Git verificados en
`C:/Users/Joaco/CocoWash-Backups/20261105T003938Z-pre-972`.
Alcance reservado: motor/identidades/publicación/migración/miniaturas/máscaras,
Personas en submenú y ajustes funcionales. Claude recibe refinamiento visual después.
Sin merge a main, Release ni App Store. Se conserva el IPA estable anterior.

**Entregada para pruebas, con regresión física reportada posteriormente** (fallo
al iniciar Personas/cerrar app); no aceptada. Corrección9.7.2.1 arriba. Fuente `01f150b`.
[CI final 41949432356](https://github.com/joacomino-dev/mano-iphone/actions/runs/41949432356)
success: Swift/API pública/Release iPhone; 113 Node, runtime28, TypeScript, builds,
Sites4 y regresiones Edge PASS. Identidades lógicas/alias, reconciliación conservadora,
publicación finita/estable, mínimo5, screenshots,4 recortes y censura refinada.
IPA verificado: `C:/Users/Joaco/Downloads/CocoWash-9.7.2-desarrollo-01f150b8.ipa`,
5.782.219 bytes, SHA256 `2500ced0224112b4277a550c56ea22f8d2c9868f3dc6e2f7f84fa087416bd086`.
[Detalle, límites y checklist](../ai-handoff/COCOWASH_972.md).
CW-HO-008 lista: usuario prueba → Claude refina UI; precisión/censura/RAM/FPS
físicos pendientes, sin dataset etiquetado ni aprobación de publicación.
Fuentes compiladas idénticas tras cierre documental; no resetear índice para probar.

## Desarrollo autorizado: 9.7.1 / build 19 (sin publicar)

Codex es el único escritor en `C:/Users/Joaco/Developer/CocoWash-stage1`, rama
`cocowash/9.7.1`, base estable exacta `a3dba60051b4705cd403cae2f9ee6988aede7ea1`.
Alcance del documento del usuario: Personas local/incremental, Breakup Mode,
Terminar, logo, nube y undo 30. Usuario confirma iOS 27. API oficial elegida:
Media Intelligence / FaceGroupAnalyzer, iOS 27+, gate de inicialización real.
Se conservan iOS 17+ para el resto y todos los contratos de PhotoKit.
Detalle/QA: [COCOWASH_971](../ai-handoff/COCOWASH_971.md).
111 pruebas Node, runtime28, TypeScript, web/native-web, Sites4 y regresiones
Edge PASS. [CI final 41936437603](https://github.com/joacomino-dev/mano-iphone/actions/runs/41936437603)
success para `268224a`: API pública, oráculos Swift, SQLite 50.000 metadatos,
sync y Release iPhone. IPA de desarrollo verificado en Descargas:
`CocoWash-9.7.1-desarrollo-268224a9.ipa` (5.665.113 bytes), SHA256
`729dfa41479f9757540c9412c026ba5a3b812db4a9e3e9f45d768eca56e32b7a`.
Mach-O arm64 enlaza Media Intelligence **débilmente**, mínimo iOS17; fotos, textura,
versión/build, CRC y digest de GitHub verificados. Sin instalación ni publicación de app.
CW-HO-007: Codex → usuario, **aceptada físicamente según reporte del usuario** al
solicitar 9.7.2; no integrada en main. La siguiente lista era pendiente al entregarse:
Precisión, censura con fotos reales y memoria/calor físicos pendientes; no son métricas
acreditadas por fixtures ni por la prueba de metadatos.
No modificar main, publicar app ni distribuir una entrega definitiva.
Los cambios aparentes del runtime son el estado CRLF previo; no tocarlos.

## Versión aprobada: 0.9.7 / build 18

El usuario confirma pruebas en iPhone y una experiencia fluida; autoriza que esta
sea la versión actual del repositorio. **Aceptación física recibida.** No equivale
a mediciones de FPS/RAM ni a resolver la incidencia de XCTest.

**Integrada en main** mediante [PR #3](https://github.com/joacomino-dev/mano-iphone/pull/3),
merge `a536c8b9617adf418b897bb4ecf90ff76783d09b`, origen `df00d52`.
Se conservan los commits por etapa y la rama de desarrollo. Las fuentes de app
coinciden con `ed47909`, el IPA probado (también fce0deb). Estado y README se
actualizan después con un commit solo documental. Cierre: [CW-CX-013](CODEX_LOG.md).

## Implementación y evidencia

- Etapas 1–7 implementadas; [detalle y límites](../ai-handoff/OPTIMIZATION_097.md).
- 106 pruebas Node, runtime28, TypeScript, builds, Sites4 y QA demo PASS.
- Oráculo Swift exacto y Release para iPhone: [CI 41899040312](https://github.com/joacomino-dev/mano-iphone/actions/runs/41899040312), success.
- IPA aceptado: `C:/Users/Joaco/Downloads/CocoWash-0.9.7-completa-ed47909f.ipa`, 5.553.746 bytes.
- SHA256: `1db4dc6a25c79aedc05573c0fb740b557f5f8485dbc6493f4df304d2b7e4d68c`.
- CW-HO-006: Codex → usuario, **aceptada**; 0.9.7 es la nueva base funcional.

## Incidencias y límites conservados

- [Smoke 41893615114](https://github.com/joacomino-dev/mano-iphone/actions/runs/41893615114): failure por timeout de snapshot de accesibilidad de SpringBoard tras permiso Fotos. No errores JS registrados; causa raíz no acreditada. Mantener separado de la aceptación física y del CI de paquete.
- Vision conserva peor caso cuadrático; buckets temporales acotados y prioridad multimedia mejorados. Instrumentar antes de sustituir agrupación.
- La actualización 9.7.1 está autorizada en su rama; no integrar ni publicar sin nueva autorización.

## Continuidad y recuperación

Checkout de trabajo ahora en rama `codex/cocowash-people-recovery`, con `main` estable preservada: `C:/Users/Joaco/Developer/CocoWash-stage1`. El checkout anterior
en OneDrive, HEAD 76744e2 y sus cambios previos permanecen intactos. Respaldo de
1.457 archivos/.git verificado en `C:/Users/Joaco/CocoWash-Backups/20261104-stage1-current`;
366 fuentes originales revalidadas tras la implementación.

Leer [PROTOCOL](PROTOCOL.md) y [CODEX_LOG](CODEX_LOG.md) antes de intervenir.
La bitácora de Claude se conserva en [CLAUDE_LOG](CLAUDE_LOG.md). Los mapas de octubre
son históricos: contrastar con código y esta entrega. El estado anterior y handoffs
históricos se conservan íntegros en [Git, snapshot 842ab93](https://github.com/joacomino-dev/mano-iphone/blob/842ab93a07e017bb47a04daea9d43d7b3056b63e/docs/ai-collaboration/CURRENT_STATE.md).
