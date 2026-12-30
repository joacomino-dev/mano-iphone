# Personas y Modo ex — medidas y diseño (CW-CL-112, 2026-12-25)

Medido en Linux y en los Mac de GitHub, **nunca en un iPhone**. Código en `mano/scripts/face-bench/`; ni las fotos ni los modelos están en el repositorio.

## Ahora: dos buscan la cara, dos dicen de quién es, y el momento (CW-CL-114, 2026-12-29)

El usuario no acepta que se escapen los perfiles («7 % ya es que 1 de cada 10 se te escapan»). Al medir el recorrido entero, con la detección de Apple incluida, era peor: **10,8 %** de los perfiles, no 7 %.

**De dónde salían los fallos**
- Vision no encuentra el 4,85 % de los perfiles (0,03 % de frente) y coloca mal la nariz, a unos 10 píxeles, así que la cara llega torcida al modelo.
- AuraFace miraba una sola vez y con la cara recortada muy justa.
- SFace se había medido con el rojo y el azul cambiados. Corregido, reconoce de perfil el 81,1 % de las parejas en vez del 73,6 % (1 error por 10.000). **Sus cifras y las de «los dos juntos» de más abajo son anteriores a esta corrección.**

**La receta** (`FaceEye.swift`, `FaceMath.swift`, `FaceBook.swift`)
1. **Encontrar**: Vision y YuNet a la vez. YuNet mira la foto entera y luego cada cara de cerca, dos veces.
2. **Reconocer**: SFace mira la cara seis veces (tres formas de enderezarla y sus reflejos). AuraFace mira una, enderezada como mejor la vio SFace. Se guardan los dos resultados juntos, 640 números.
3. **Nitidez**: lo larga que es la respuesta de SFace dice lo bien que se ve la cara. Con una cara clara, no parecerse basta para descartarla. Con una borrosa, tapada o de espaldas, no parecerse dice poco: la duda llega mucho más abajo.
4. **Momento**: si la persona sale segura en una foto, las caras que nadie podría reconocer a menos de 90 minutos quedan como dudosas. No se pregunta por ellas. En la misma foto que una segura, una dudosa es otra persona.

**Laboratorio** (158 personas, 5 ejemplos de frente, 4.179 caras ajenas). Se escapan, según cuántas ajenas se dejan pasar por 1.000:

| | De frente, 10 | De perfil: 3 / 10 / 30 / 100 |
|---|---|---|
| Antes: Vision y AuraFace | 0,26 % | 11,9 / 10,8 / 9,7 / 7,8 % |
| AuraFace con YuNet | 0,26 % | 9,5 / 7,3 / 6,2 / 3,8 % |
| SFace, seis miradas | 0,28 % | 6,0 / 4,3 / 3,2 / 2,2 % |
| Los dos | 0,28 % | 6,0 / 4,1 / 3,0 / 1,9 % |

Una cara de perfil pesa 0,27 puntos: diferencias de una o dos caras no dicen nada.

**Con el código de la app** (`FaceMath.swift`, 79 personas que no se usaron para elegir los límites, 5 ejemplos):

| Preguntas | Se escapan: frente / perfil / otra época / total | Ajenas dudosas o seguras por 1.000 | Dudas por persona |
|---|---|---|---|
| 0 | 0,40 / 2,21 / 1,24 / 0,72 % | 18,2 | 72 |
| 10 | 0,40 / 2,76 / 1,24 / 0,78 % | 6,9 | 27 |
| 20 | 0,40 / 2,76 / 2,07 / 0,90 % | 2,3 | 9 |

Son 181 caras de perfil: una pesa 0,55 puntos. Casi todas las dudas son de otra gente (de 72, menos de una es de la persona): preguntar sirve para descartar.

A esto hay que sumar los perfiles que no encuentra nadie: 13 de 3.503 (0,4 %). El «momento» no entra en estas cifras: las fotos públicas no dicen cuándo se hicieron.

**Con fotos enteras** (CW-CL-115, ejecución 52435860508): en vez de recortes ya preparados, el Swift de la app busca la cara en la foto, la endereza y decide. En un Mac arm64, con 79 personas y 5 ejemplos:

| Preguntas | Se escapan: frente / perfil / otra época / total | Ajenas dudosas o seguras por 1.000 | Dudas por persona |
|---|---|---|---|
| 0 | 0,00 / 3,19 / 1,22 / 0,94 % | 18,1 | 74,5 |
| 10 | 0,00 / 4,79 / 1,22 / 1,25 % | 5,7 | 23,5 |
| 20 (19,3 de media) | 0,00 / 4,79 / 1,22 / 1,25 % | 1,3 | 5,3 |

- **El 1 % se cumple sin preguntas (0,94 %) y no después de ellas (1,25 %).** Los perfiles siguen por encima.
- Aparte, no encuentra ninguna cara en 21 de 2.183 perfiles (0,96 %). De frente y de otra época las encuentra todas (2.844 y 476).
- Grupos de 5 o más caras: 206; 3 llevan a alguien ajeno (5 caras de 2.104).
- Tiempo: 223 ms por foto en ese Mac, solo con el procesador. No dice lo que tardará un iPhone.

**¿Hacen falta los dos?** SFace solo, con los límites anteriores (0,9 y −1,3) y 20 preguntas: 0,96 % se escapa y 1,9 ajenas por 1.000. Los dos juntos: 0,84 % y 0,8. En los grupos, SFace solo mezcla a 19 y los dos a 6. AuraFace aporta poco de perfil y bastante en no confundir a gente distinta.

**Caras pequeñas** (perfil, 10 ajenas por 1.000): a 32 px se escapa el 6,2 %; a 24 px, el 7,8 %. AuraFace solo: 10,0 y 13,2 %. De frente, 0,14 % en los dos tamaños.

**Lo que no mejoró**
- El reconocedor de Apple de iOS 27 (`FaceGroupAnalyzer`, en macOS 27): 89,5 % de frente y 42,9 % de perfil. Casi nunca confunde a nadie (0,04 %), pero deja escapar la mitad de los perfiles. Descartado como segunda opinión.
- Que AuraFace mire también seis veces: 0,5 puntos menos de perfil (dos caras) y seis veces su coste, que es el mayor.

**Licencias**: YuNet, MIT. SFace, Apache 2.0, pero su ficha no dice con qué fotos se entrenó; el artículo del que sale usa CASIA-WebFace, VGGFace2 y MS1MV2, pensadas para investigar. AuraFace, Apache 2.0 y datos comerciales según su autor.

# Medidas anteriores (CW-CL-112 y 113)

## Qué se midió

- **Fotos** (con el sí del usuario, solo para medir y borradas al terminar): LFW (13.233, de frente), CPLFW (11.652, de perfil) y CALFW (12.174, años de diferencia). Copias de Hugging Face sin licencia clara.
- **Simulación de fototeca**: 158 personas con 10 fotos o más. Se dan 5 ejemplos de frente y se buscan sus demás fotos. Los límites se eligen con 60 personas y se comprueban con las otras 98.

## Motores

| Motor | Tamaño | De frente | De perfil | Otra época | Licencia |
|---|---|---|---|---|---|
| AuraFace | 261 MB; **49 MB a 6 bits**, 33 MB a 4 | 94,7 % | 48,5 % | 83,0 % | Apache 2.0; su autor declara datos comerciales |
| SFace | 39 MB | 95,0 % | 49,1 % | 82,9 % | Apache 2.0; datos de entrenamiento sin documentar (opencv_zoo, avisos 313, 318 y 328, sin respuesta) |
| Los dos juntos | — | 97,3 % | 61,2 % | 88,0 % | — |
| MobileFaceNet (Qualcomm) | 4 MB | 96,0 % | 9,7 % | 85,2 % | Descartado: perfil, y entrenado con MS-Celeb-1M |

Porcentaje de parejas de la misma persona reconocidas comparando **una foto con otra**, con 1 error por cada 10.000 parejas de personas distintas. MobileFaceNet se midió con las tres colecciones enteras; los demás, con 19.125 caras (el frente, con 12.832).

Compresión de AuraFace (900 caras, 1 error por 10.000): original 96,8 %, 6 bits 97,0 %, 4 bits 96,3 %. Es una simulación de la compresión de Core ML: falta convertirlo de verdad.

## Una persona con 5 ejemplos (AuraFace, 98 personas)

| Límite | Preguntas | Se escapan: frente / perfil / otra época / total | Ajenas tapadas por 1.000 |
|---|---|---|---|
| Prudente | 0 | 0,5 / 6,3 / 1,4 / 1,1 % | 20,0 |
| Prudente | 10 | 0,5 / 6,8 / 1,7 / 1,2 % | 8,2 |
| Prudente | 20 | 0,5 / 7,6 / 2,0 / 1,3 % | 3,7 |
| Estricto | 0 | 0,6 / 9,3 / 2,4 / 1,6 % | 2,2 |
| Estricto | 10 | 0,5 / 8,0 / 2,0 / 1,3 % | 0,8 |

- **Etiquetas malas**: de las 54 caras escapadas en una pasada con el límite prudente se revisaron a ojo las 48 peores (las otras 6 se cuentan como fallo real). Muchas son otra persona. Quedan entre 26 y 35 fallos reales de 4.414 caras: **0,6–0,8 %** en total; de frente 0,1 %, otra época 1 %, **perfil 5–6 %**.
- **Lo que falla de verdad**: perfil completo con gafas de sol o gorra, y fotos de décadas antes.
- **Tamaño**: con recortes de 36 px (unos 24 px de cara) acierta el 94,8 % a 1/10.000; con 24 px, 83 %; con 16 px, 18 %. Por debajo de unos 24 px de cara no se debe decidir.
- **No funcionó**: preguntar por las caras que quedaron justo fuera, ni meter un perfil entre los ejemplos (7,5 → 7,2 %).
- **Sí funcionó**: preguntar por las del centro de la duda, y sumar un segundo motor (perfil 7,5 → 5,4 %).

## Grupos automáticos (40 personas y 1.200 caras de paso, 3 fototecas)

AuraFace, enlace medio, corte 0,60: **0 grupos mezclados**, 1,02 grupos por persona y el 92,7 % de sus caras en el principal. Con 0,65: 2,4 %, 1,00 y 95,8 %. Sirven para proponer personas («¿Quién es?»); lo que se tapa lo decide el aprendizaje con ejemplos.

## Cuánto oculta cada estilo (SFace, máquina que compara)

| Estilo | La reconoce entre 158 | Si el atacante tapa igual sus fotos (79 personas) |
|---|---|---|
| Sin tapar | 99,4 % | — |
| Franja fina / ancha | 97,8 % / 86,1 % | 98,1 % / 94,9 % |
| Pixelado de 16 / 10 / 7 / 5 cuadros por cara | 11,7 / 0,3 / 0,9 / 0,3 % | 98,7 / 91,1 / 63,9 / 36,7 % |

La franja es un gesto, no oculta. El pixelado hecho con los colores de la cara se puede deshacer en parte: los cuadros deben pintarse con **tonos generados**, no con los de la foto. El emoji opaco que cubre el óvalo entero tampoco deja información.

## Objetivos del encargo

| Medida | Objetivo | Medido |
|---|---|---|
| Se escapan sin tapar ni preguntar | ≤ 1 % | 1,1–1,3 % en bruto; 0,6–0,8 % sin etiquetas malas. **Perfil: 5–6 %, no cumple** |
| Ajenas tapadas tras preguntar | ≤ 5 % | 0,8 % con 10 preguntas |
| Preguntas por persona | ≤ 20 | 10 bastan |

**Sin medir**: niños, gafas por separado, hermanos o parecidos, si el iPhone encuentra todas las caras de una foto entera, velocidad, batería y memoria. El peso del perfil en una fototeca real tampoco se conoce.

## El código de la app (`FaceMath.swift`), 70 personas y 5.211 caras

Mismas huellas, pero decidiendo con el Swift que va en el teléfono (`mano/scripts/face-bench/phone`). Límites elegidos con una mitad de las personas y probados en la otra: segura desde 3,2, dudosa desde 0,4, grupos desde 0,44.

| Caso | Se escapan: frente / perfil / total | Ajenas dudosas por 1.000: sin preguntar / 10 / 20 preguntas |
|---|---|---|
| 5 ejemplos, 70 personas | 0,86 / 7,23 / 1,66 % | 14,6 / 5,9 / 2,4 |
| 5 ejemplos, 40 personas | total 0,95 % | tras 20: 1,5 |
| 1 solo ejemplo | total 3,8 % | — |

- Seguras equivocadas: 0,44 por 1.000.
- Con un ejemplo se escapa el doble: por eso, al señalar una cara, la app enseña su grupo entero para confirmarlo.
- Grupos: 3 de 80 mezclan a otra persona; 1,10 grupos por persona; el principal reúne el 90,5 % de sus caras.
- **El perfil sigue sin cumplir el 1 %.** El total cumple con 40 personas y no con 70.

## Las tapas (CW-CL-117): 180 caras tapadas, 45 personas

Con el código de la app (`FaceVeil.swift`). «Encontrada»: YuNet sigue viendo una cara. SFace y AuraFace: aciertan quién es entre las 45. Al azar, 2,2 %.

| Tapa | Encontrada | SFace | AuraFace | Tiempo |
|---|---|---|---|---|
| Sin tapar | 100 % | 99,4 % | 98,3 % | — |
| Corazón | 0,0 % | 1,7 % | 2,8 % | 1,9 ms |
| Emoji | 0,0 % | 2,2 % | 2,8 % | 2,8 ms |
| Pixelado | 0,0 % | 1,7 % | 1,7 % | 0,4 ms |
| Pixelado, con el pelo | 0,0 % | 3,3 % | 4,4 % | — |
| Banda | 92,2 % | 75,6 % | 82,2 % | — |

- **La banda no esconde a nadie.** La app lo avisa al elegirla.
- El pixelado no guarda la cara: los cuadros llevan tonos generados.
- Medido con modelos, en Linux. Un conocido puede reconocer a alguien por la ropa o el lugar.
- **Desde CW-CL-118** ya no existen el corazón ni «con el pelo», y el emoji va sin la placa clara: debajo lleva el color medio de la
  cara y los de su borde, difuminados, sin ningún rasgo. Comprobado con caras de prueba (324 tapas, `tests/swift-faces/veil`), que no
  dejan ver nada de dentro; **no se ha repetido la medida con los reconocedores**, porque las fotos públicas ya se borraron.

## Las tapas, justas sobre la cara (CW-CL-120, 2026-12-30)

El usuario: «tiene que ser más bien precisa». Antes se tapaba un óvalo con pelo y cuello, y el emoji llevaba alrededor un difuminado; con dos
caras juntas invadía la otra. Ahora la medida es la cara, de la raíz del pelo a la barbilla, y lo que **siempre** queda debajo va de las cejas
a debajo de la boca y de sien a sien. Pueden asomar un poco de frente o de barbilla.

- El emoji se ajusta a su forma: el tamaño más pequeño, y el sitio, que esconden eso. 🤡, 😎, 💩 y 🎃 miden lo que la cara; 🦊, 1,1 veces; ❤️, 1,15; 🌻, 1,3 (medido aquí con
  los dibujos de Google; los de Apple cambian un poco).
- Los que no pueden taparla (🍌, un anillo) llevan debajo una cara lisa del color medio, con su borde.
- El pixelado no pasa de la cara. Los cuadros oscuros están donde cualquiera tiene los ojos y la boca: no salen de la foto.
- Tres fotos generadas de la misma persona (parecido según SFace; sin tapar, de 0,72 a 0,86): emojis, de −0,05 a 0,25; pixelado, de 0,04 a 0,18;
  banda, de 0,25 a 0,29. YuNet «encuentra» una cara en 💩 y a veces en 😎 y 🎃: es la del emoji. **Son tres fotos**, no la medida de 45
  personas de arriba, que no se ha repetido.
- `tests/swift-faces/veil`: 540 caras; nada reconocible debajo y ni un píxel cambiado fuera de la tapa.
- Tiempo por cara en Linux: miniatura, de 5,2 a 1,7 ms; foto de 12 millones de píxeles, de 465 a 120 ms.

## Diseño propuesto

1. **Motor**: AuraFace a 6 bits en Core ML. Descarga al activar Personas, con Background Assets alojado por Apple: incluido en la cuenta de desarrollador, desde **iOS 26**. En iOS 27, `FaceGroupAnalyzer` como segunda opinión si las medidas mejoran.
2. **Encontrar caras**: Vision, enderezadas por los ojos. Una foto por vez, lotes cortos, pausa con gestos, calor o memoria.
3. **Decidir**: distancia media a los 3 ejemplos más parecidos y al centro, corregida por cuánto se parece esa foto a todo el mundo; los «No» separan parecidos. Segura, dudosa o no.
4. **Cerrar el hueco del perfil**, por medir en iPhone: mismo momento (si aparece confirmada a las 17:04, una cara dudosa a las 17:05 se tapa), segunda opinión, y «Falta tapar una cara» de un toque.
5. **Regla de oro**: la duda se tapa. Foto sin analizar, geometría inválida o error: tapada entera. La imagen tapada se genera en Swift antes de llegar a la pantalla.
6. **Persona**: propuesta por los grupos o señalada en una foto; nombre libre o desde un contacto. El contacto da nombre y, si tiene foto, un primer ejemplo que se confirma; no basta para reconocer (con un solo ejemplo SFace deja escapar el 14,6 % de los perfiles con el límite estricto; con cinco, el 12,4 %).
7. **Censura por persona**: pixelado con tonos generados, franja o emoji (elegido, o al azar pero fijo para cada foto), con un regulador de cuánto cubre. La franja avisa de que se la sigue reconociendo.
8. **Datos**: carpeta nueva (no `CocoPeople`, que `LegacyPeopleCleanup` borra), protegida, sin copia de seguridad y separada de AdMob. «Olvidar a esta persona» borra sus números.
