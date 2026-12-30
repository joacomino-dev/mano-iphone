# Pantalla de la App Store: modo censura

Pedida por el usuario el 2026-12-29: «este es nuestro feature clave», con la historia de una chica que
termina con alguien y ya no quiere verle la cara. **Estado: hecha en siete idiomas.**

## Qué cuenta

1. Titular: «¿Ya no quieres **verle la cara**?». Subtítulo: «Reconoce su cara en tus fotos y la censura: emoji, barra negra o pixelado.»
2. En la carta, una pareja en una cafetería: ella sonríe, él lleva un 💩. Es la app de verdad, con sus botones. En la foto
   de la playa las caras están tan juntas que el emoji tapaba también la de ella.
3. A los lados asoman otras dos fotos de la misma pareja: a la izquierda, en la playa, él con la barra negra; a la derecha,
   en el parque, pixelado.
   Son las otras dos censuras de la app, y el código de la app lo encuentra en las tres. Pedido por el usuario el
   2026-12-30: que no parezca que solo hay emojis.
4. La máscara, ampliada sobre su botón, y el sello «Modo censura».

Va la segunda, después de «Conserva»: la búsqueda de la App Store enseña las tres primeras y la
primera tiene que decir qué hace la app. Textos en siete idiomas: `store-frames.json`, `06-censor`.

No promete que tape todas las caras (alguna se escapa, `docs/ai-handoff/PERSONAS_MEDIDAS.md`).

## Las tres fotos

Generadas, como las demás de `library/`. Nunca fotos de personas reales. Verticales 3:4, las mismas dos
personas en las tres, las dos caras enteras, de frente o casi, sin gafas de sol y sin que nada las cruce.
Lado largo de 1536 px o más. Pedirlas en la misma conversación, una detrás de otra:

**1 · `x1-couple-beach`** (asoma por la izquierda, en espejo)

> Vertical 3:4 smartphone photo, natural and candid, not a studio shot. A couple in their late twenties taking a
> selfie on a beach at golden hour. On the left, a woman with long dark brown hair and a coral t-shirt, laughing
> with her eyes almost closed. On the right, slightly behind her, a man with short black hair, a short beard and a
> blue t-shirt, smiling at the camera. Both faces complete, facing the camera, close together, in the lower half of the
> picture; sky and sea fill the upper third. Real skin texture, slight phone-camera grain. No text, no logos, no
> sunglasses. Both people are invented and do not resemble anyone real.

**2 · `x2-couple-cafe`** (la carta: las dos caras separadas)

> Same two people as in the previous photo, same faces and hair. Vertical 3:4 smartphone photo taken by a friend
> across the table of a bright café: the man on the left, the woman on the right, coffee cups on a wooden table, plants
> and a window behind them. He wears a green shirt, she wears a cream sweater. Both faces complete and facing the
> camera, he is entirely inside the left half. Candid, daylight, no text, no logos.

**3 · `x3-couple-park`** (asoma por la derecha: él tiene que estar a la derecha)

> Same two people as in the previous photos, same faces and hair. Vertical 3:4 smartphone photo in a park with a
> golden puppy: the woman on the left, the man on the right holding the puppy. He wears a mustard sweater, she wears a
> denim jacket. Both faces complete and facing the camera, he is entirely inside the right half. Candid, soft
> daylight, no text, no logos.

## Cómo se hace

`.github/workflows/store-censor.yml`, en un Mac de GitHub para que el emoji sea el de Apple:

1. `mano/scripts/store-censor/cover.swift` señala a la persona en la primera foto; `FaceEye` y `FaceSearch` la
   encuentran en las otras dos y `FacePaint` la tapa. Si no la reconoce, el trabajo falla.
2. `compose.mjs` abre la app con esa foto en la carta y monta las siete imágenes.
3. Salen en el registro, en base64 y con su SHA-256. Van a `screens/<idioma>-06-censor.jpg`.

El orden de la ficha está en `SCREENS`, en `scripts/asc_publish.py`. Apple solo deja cambiar las capturas antes de
enviar la versión. Las tres fotos no están en `items` de `manifest.json`: no entran en el carrete del simulador.
