# Personas y Modo ex — medidas y diseño (CW-CL-112, 2026-12-25)

Medido en un contenedor Linux, sin iPhone. Código en `mano/scripts/face-bench/`; ni las fotos ni los modelos están en el repositorio.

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

## Diseño propuesto

1. **Motor**: AuraFace a 6 bits en Core ML. Descarga al activar Personas, con Background Assets alojado por Apple: incluido en la cuenta de desarrollador, desde **iOS 26**. En iOS 27, `FaceGroupAnalyzer` como segunda opinión si las medidas mejoran.
2. **Encontrar caras**: Vision, enderezadas por los ojos. Una foto por vez, lotes cortos, pausa con gestos, calor o memoria.
3. **Decidir**: distancia media a los 3 ejemplos más parecidos y al centro, corregida por cuánto se parece esa foto a todo el mundo; los «No» separan parecidos. Segura, dudosa o no.
4. **Cerrar el hueco del perfil**, por medir en iPhone: mismo momento (si aparece confirmada a las 17:04, una cara dudosa a las 17:05 se tapa), segunda opinión, y «Falta tapar una cara» de un toque.
5. **Regla de oro**: la duda se tapa. Foto sin analizar, geometría inválida o error: tapada entera. La imagen tapada se genera en Swift antes de llegar a la pantalla.
6. **Persona**: propuesta por los grupos o señalada en una foto; nombre libre o desde un contacto. El contacto da nombre y, si tiene foto, un primer ejemplo que se confirma; no basta para reconocer (con un solo ejemplo SFace deja escapar el 14,6 % de los perfiles con el límite estricto; con cinco, el 12,4 %).
7. **Censura por persona**: pixelado con tonos generados, franja o emoji (elegido, o al azar pero fijo para cada foto), con un regulador de cuánto cubre. La franja avisa de que se la sigue reconociendo.
8. **Datos**: carpeta nueva (no `CocoPeople`, que `LegacyPeopleCleanup` borra), protegida, sin copia de seguridad y separada de AdMob. «Olvidar a esta persona» borra sus números.
