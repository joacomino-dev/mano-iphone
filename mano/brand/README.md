# CocoWash brand sources

The character keeps the supplied reference's central action: a sly, relaxed
coconut washes its happy pink brain. The sponge touches the brain's upper lobe;
foam is confined to the rim. No raster tracing, embedded images, filters or
remote resources are used in the SVG masters.

## Assets

- `public/assets/cocowash.svg`: complete character, semantic path groups, 512².
- `public/assets/cocowash-compact.svg`: optical simplification, 256². No legs,
  shell hatching or brain hands; faces and sponge receive more visual weight.
- `public/assets/cocowash-icon.svg`: compact character on the full square brand
  background, 1024², without an extra rounded mask.
- `public/assets/cocowash-mono.svg`: one dark ink on ivory knockout variant.
  Use on ivory; do not recolor it as a flat silhouette.
- `public/assets/cocowash-wordmark.svg`: separate editable text wordmark, local
  Arial/sans-serif fallback. It is intentionally absent from the small icon.
- `public/assets/app-icon.png`: opaque 1024² RGB native icon. The same PNG is
  copied to the existing iOS asset-catalog filename.
- `brand/palette.json`: exact principal brand tokens and limited complements.

## Rebuilding

`generate-assets.mjs` is the editable construction source. It only writes the
listed brand assets, the iOS icon PNG, palette and brand proof exports. It does
not alter app UI, bundle identifiers or user data. Set `COCO_OUTPUT_DIR` to the
desired proof-export folder, and `COCO_SHARP_MODULE` to a locally available
`sharp` module if the package is not installed in the project.

Use a full illustration at larger welcome sizes; use the compact variant in
the header. At 32 px the two faces and cleaning gesture remain recognizable,
but small sponge pores and shell marks are intentionally not a fidelity goal.
The supplied proof sheet includes real 32/48/64 px renders, a 32 px enlarged
view, grayscale and both principal backgrounds. Physical iPhone inspection is
still needed to judge actual home-screen perception.

The illustration is a logo, not a functional control. Controls still need
separate accessible names and contrast checks. Do not apply the brand palette
or any logo rendering filter to the user's photographs.

## Characters: Coqui and Memo (31 October 2026)

The app's characters are **Coqui**, the coconut with white sunglasses, and
**Memo**, the brain. Their source of truth is the user's model art in
`brand/characters/` (`coqui-memo-model.png`, `coqui-model-sheet.png`,
`memo-model-sheet.png`). App art is cut from those files without redrawing:
background removed (edge-connected background plus enclosed gaps between legs
and arms, with edge colour decontamination), one transparent WebP per pose in
`public/assets/characters/`, plus `coqui-face.webp` (round crop for loaders).
`app-icon.png` / `AppIcon-512@2x.png` (0.8, 1 November 2026): the user's new
icon art (`app-icon-source.png`) recoloured to the brand by `recolor-app-icon.py`
— background from off-palette cyan #01B4B5 to the official turquoise #1E7470
(flat, full bleed, no baked rounded corners: iOS applies its own mask), blue-black
lines to the model ink, coconut/brain/sponge nudged to the model art's tones.
1024² opaque RGB. Run `python3 -I brand/recolor-app-icon.py brand/app-icon-source.png out.png`. Keep the models' own colours (including the yellow sponge):
the no-yellow rule applies to UI chrome, not to the characters.

The earlier vector mascot (`cocowash*.svg`, built by `generate-assets.mjs`) is
superseded and no longer used by the app; do not regenerate the app icon from
it. New poses should be added to the model sheets first and cut the same way.

## Logo, icon and maker mark — 0.9.4 (2 November 2026, user)

- **Logo** `cocowash-logo.svg` (served as `public/assets/brand/cocowash-logo.svg`):
  the user's lettering — «Coco» coffee `#90481D` over «Wash» pink `#F17472` —
  traced from `cocowash-logo-source.png` by `trace-logo.py` (potrace, one path per
  colour). Measured against the source: IoU 0.989 / 0.983; outside the 1 px
  anti-aliasing band the shapes match exactly. Used in the header, the tour and
  wherever the name appears (`Wordmark` in `src/Chrome.tsx`).
- **Full logo** (launch mark only, `src/Splash.tsx`): Coqui washing Memo
  (`characters/coqui-memo.webp`) with the logo to its right.
- **App icon** `public/assets/app-icon.png` = `AppIcon-512@2x.png`: the logo at
  80 % width centred on its own cream `#FDF9F6`, 1024² opaque RGB. Supersedes the
  0.8 character icon below.
- **Maker mark** `zangano-isotipo.svg`: Zángano's isotype (`#1A1A1A`), traced the
  same way (IoU 0.998), shown under the full logo at launch. Full Zángano
  lockup (with name) pending from the user.
- Native launch screen (`Splash.imageset`): plain cream `#F3ECE1`, so the web
  launch mark appears over the same colour without a flash.

## Filter drawings and Coqui's camera roll — 22 December 2026 (user, CW-CL-105)

Made with Gemini (Nano Banana 3, «Crear imagen») at the user's request, from Coqui's
model sheet and the pastel palette. Sheets are kept here; the app ships the cuts.

- `filters/sheet-1.webp`: 4×2 icons (a bit of everything, duplicates, scale, blurry,
  receipt, screenshot, clock, heart). `filters/sheet-2.webp`: the scale and the phone
  that replaced panels 3 and 6. Cut (from `mano/`):
  `node brand/filters/slice.mjs brand/filters/sheet-1.webp all similar - lowQuality text - later favorites`
  and `… sheet-2.webp heavy screenshots`.
- `coqui-photos/sheet-1.webp`: beach selfie, daisy, birthday. `sheet-2.webp`: receipt,
  accidental photo of the floor, mountain selfie. Cut:
  `node brand/coqui-photos/slice.mjs brand/coqui-photos/sheet-1.webp beach:.85 flowers:.7 birthday:.35`
  and `… sheet-2.webp ticket:.6 floor:.5:46 mountain:.5` (the last number is the smear).
- Prompt recipe: attach the previous sheet and ask for «exactly the same hand, outline
  and pastel colours», one 16:9 image, tall 2:3 panels, white gutters, flat pastel
  background, one big object filling ~85 %, no words except «6 GB» on the dial.
- Idea behind the photos: Coqui took them himself. His glove holds the camera in the
  selfies and shows in the daisy and the receipt; the floor is his own slip.
