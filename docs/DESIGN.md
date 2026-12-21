# Bird Journal: design

Status: the direction is set in `docs/PLAN_V2.md` (approved 2026-12-21). This file describes that direction and keeps the parts of the earlier design that still apply.

Milestone 9 (the working list) gives the main page its new look. Milestone 10 moves the species page, journal, map, summary, badges and recap to the new look. Until then, those screens keep the earlier design below, and the parts marked "until milestone 10" describe them.

## Subject, audience, job

- Subject: a personal life list of wild birds, with field-guide-grade species profiles.
- Audience: a few friends and you. No accounts and no app store. Built for a computer browser first, then iPhone (web app) and Android.
- Primary job: see the list of all birds, tick the ones you have met, and watch the count grow.

## Direction: a sky you climb

The app's main page is a photorealistic 3D sky (atmosphere, volumetric clouds, sun rays, moon and stars). It follows the real time of day where you are. Two liquid glass windows sit over it: the left one holds the count and the five rarity levels, the right one holds search, filters and the list of birds.

- **Rarity is height.** Common birds live near the ground, rare ones fly above the clouds, and exceptional ones sit where the sky darkens into space. Every level also has its name in text, so height is never the only sign.
- **Your flock.** Every species you tick adds one bird to the flock that flies across the screen. Above 300 birds the flock stays at 300, and the count carries on.
- **Feathers.** None fall at random. Now and then one falls from a passing bird. Clicking it opens an unseen bird that is common or uncommon in Belgium.
- **Perching birds.** One to three birds perch on the window edges and leave when the pointer comes close.
- **Unseen birds** are dim and light up when ticked. Sound is off by default.

| Level       | Height in the sky              |
| ----------- | ------------------------------ |
| Common      | Near the ground                |
| Uncommon    | Low, near the treetops         |
| Rare        | Above the clouds               |
| Very rare   | High, above the clouds         |
| Exceptional | Where the sky darkens to space |

The levels come from one rarity score from 0 to 100, which mixes how uncommon a bird is with how far it is from home. Either one is enough to make a bird rare. The rules and the table of examples are in `docs/PLAN_V2.md`.

### Glass and text

- The glass is drawn in the 3D scene, not with browser glass effects, because those do not bend the edges in every browser. The text stays ordinary HTML above it.
- The glass edges bend the sky. The center of each window is blurred and tinted so the text stays readable by day and by night.
- Text contrast is at least 4.5:1 over the moving background.

### Motion

- The sky and the flock animate all the time, as long as the device keeps up. The app measures its own frame rate and lowers the flock size, the resolution and the effects step by step.
- The scene pauses when the page is hidden, and follows the system's reduced-motion setting.
- Scrolling the list climbs the sky in rarity order. Picking a rarity flies to its height. Sorting by name or family keeps the height still.
- Ticking a bird ripples through the glass, lights up its photo, and sends a bird to join the flock. The count rolls up.
- The sky fades in at the current time of day when the page opens. Any click skips it.

### Main page layout

```
+--------------------------------------------------------------+
|  [sky, clouds and flock behind the two glass windows]         |
|                                                              |
|  LEFT GLASS                    RIGHT GLASS                   |
|  214 of 725 species            Search a bird                 |
|  Here Neighbors Europe World   All | Seen | Not seen        |
|  Common 98/112                 Sort v                        |
|  Uncommon 71/140               ----------------------------- |
|  Rare 33/180                   (photo, color) European Robin |
|  Very rare / Exceptional ...   (photo, dim)   Bluethroat     |
+--------------------------------------------------------------+
```

- **Region:** Here (your country), Neighbors, your continent, World, or any country. A bird that does not live there shows its nearest home country and how far that is.
- **Sort:** family order, name, rarity.
- **Tick card:** date and place already filled in, a **Confirm** button, how many, "heard only", and **More details** (photo, notes, site), which opens the full form. Undo is offered for a few seconds.
- **Past birds:** the card also offers another date, or "I don't remember when". Such a tick counts in the total but not in yearly figures. No date is made up.
- **Unticking** asks first. A bird with several sightings opens them instead.
- **Navigation:** Birds, Journal, Add, Map, Summary. Places opens from the region name on the Birds page.
- Opening a bird makes its photo grow into the species page without a cut (milestone 10).

### Birds in the sky

The birds are realistic 3D models, all under CC BY licenses with their authors credited on the Sources page. The models and their licenses are listed in `docs/PLAN_V2.md`. Paid models are not used, because several stores do not allow a file that visitors can extract from a public page.

## Color

Until milestone 10, the other screens use this palette. The main page's sky and glass are drawn by the 3D scene and do not use it.

| Name           | Light     | Dark                       | Role                                                                                                          |
| -------------- | --------- | -------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Héron          | `#ECEFEC` | `#172126` (Nuit de marais) | Surface. Cool heron grey, not warm cream.                                                                     |
| Choucas        | `#1E2528` | `#ECEFEC`                  | Ink: text, icons. Jackdaw slate.                                                                              |
| Roseau         | `#5E6455` | `#A3AB98`                  | Secondary text, hairlines, inactive icons. Dry-reed green-grey.                                               |
| Martin-pêcheur | `#0B6B88` | `#4FB3D1`                  | The only action color: buttons, links, map pins, progress. Kingfisher back.                                   |
| Loriot         | `#E2B007` | `#E2B007`                  | Reserved for "new for you": lifer ring, new-species marks, Wrapped highlights. Golden oriole. Never for text. |

Contrast (light): Choucas/Héron ≈ 15:1, Roseau/Héron ≈ 5.3:1, Martin-pêcheur/Héron ≈ 5.2:1, white on Martin-pêcheur ≈ 6:1, Choucas on Loriot ≈ 7.7:1.
IUCN status uses the official IUCN category colors, always with the text code (LC, NT, VU, EN, CR) so color is never the only signal.

## Type

- **Atkinson Hyperlegible Next** (OFL): all UI and body text. Built for legibility, chosen for reading in harsh field light. Tabular figures for counts and ring numbers. This stays for the new look.
- **Newsreader Italic** (OFL): Latin binomials only, following scientific convention. Until milestone 10, it is the only serif in the app.
- Scale (pt, at 100% dynamic type): 34 species name on profile, 24 screen title, 17 body, 15 secondary, 13 caption. Line height 1.35 body. All sizes scale with the system font size; layouts wrap instead of truncating names.
- Display rule: French CINFO name, then _Latin name_ in parentheses, English name on its own line in Roseau. In English UI, English name first.
- No all-caps anywhere. Sentence case for all copy.

## Layout principles

These still apply to every screen.

1. Field ergonomics: primary actions sit in the bottom third; touch targets are at least 48 dp; the add flow works one-handed.
2. One action color. If something is Martin-pêcheur, it is tappable.
3. Loriot appears only when something is new for the user.
4. Left-aligned text everywhere; numbers right-aligned in lists. Centered text only in Wrapped.
5. "Not available" is shown plainly where data is missing, with the source list one tap away. Every image and recording shows its source, author and license.
6. Motion answers the user's touches or the scene. Reduced motion turns every animation into a fade or nothing.

Until milestone 10, the earlier layout rules also apply to the other screens:

- The image owns the top of every species screen: edge to edge, no rounded card, no shadow.
- Lists are rows separated by space and one Roseau hairline, not cards: a thumbnail, the name pair, and the ring number on the right.

## Navigation

Bottom bar: Birds, Journal, Add (in the middle), Map, Summary. Places opens from the Birds page.

Until milestone 10, the earlier bar (Journal, Lieux, Add, Map, Bilan) is replaced by the one above. The Journal screen itself keeps its content.

## Wireframes

The main page is drawn above. The wireframes below belong to the earlier design. They still show what each screen holds, and they get the new look in milestone 10.

### Journal (life list), until milestone 10

```
┌──────────────────────────────────┐
│ Journal                    ⌕  ⚙ │
│ 312 espèces            2026 ▾    │
│──────────────────────────────────│
│ [img] Pic noir          (n°312)  │
│       Dryocopus martius          │
│       12 déc., Forêt de Rambouil.│
│ ──────────────────────────────── │
│ [img] Bruant des neiges (n°311)  │
│       Plectrophenax nivalis      │
│       3 déc., Baie de Somme      │
│ ──────────────────────────────── │
│ ...                              │
│──────────────────────────────────│
│ Journal  Lieux  [+]  Carte Bilan │
└──────────────────────────────────┘
```

Empty state: "Add your first sighting" with the add button highlighted.

### Add a sighting (3 taps: +, species, Save)

```
┌──────────────────────────────────┐
│ ┌──────────────────────────────┐ │
│ │ pic n|                       │ │  search: FR/EN/Latin, accents ignored
│ └──────────────────────────────┘ │
│ Probable ici en décembre         │  from local checklist + season
│ [img] Pic noir                   │
│       Dryocopus martius          │
│ [img] Pic épeiche                │
│       Dendrocopos major          │
│ [img] Pic vert                   │
│       Picus viridis              │
└──────────────────────────────────┘
          tap species ▼
┌──────────────────────────────────┐
│ Pic noir  (Dryocopus martius)    │
│ ◉ Forêt de Rambouillet  ±8 m  ✎ │
│ ◷ Aujourd'hui 09:41          ✎  │
│ Nombre  [ 1 ]  −  +              │
│ More details ▸  (sex/age, code,  │
│                  photo, notes…)  │
│                                  │
│ [        Save sighting        ]  │  bottom third, Martin-pêcheur
└──────────────────────────────────┘
```

If the species is new, the ring band closes around "n° 313" in Loriot, then the sheet dismisses. Toast: "Pic noir added. New for your life list." The ring mark belongs to the earlier design; whether it stays is decided in milestone 10.

### Species profile, until milestone 10

```
┌──────────────────────────────────┐
│                                  │
│        [ hero image, full        │
│          width, ~55% height ]    │
│                       © author ⓘ │
│──────────────────────────────────│
│ Pic noir                (n°312)  │
│ Dryocopus martius                │
│ Black woodpecker                 │
│ Piciformes, Picidae        LC    │
│                                  │
│ Your sightings  4 ▸   Rarity 38  │
│ ▶ Song  0:42  ─────○──  XC12345  │
│ Identification             ▾     │
│ Size  45–57 cm  Span 64–84 cm    │
│ Habitat and diet           ▸     │
│ Breeding                   ▸     │
│ Migration  [J F M A M J J A S O N D] presence bars
│ Range      [GBIF-derived map]    │
│ Sources                    ▸     │
└──────────────────────────────────┘
```

Sections are expandable rows, not cards. Each section footer names its source.

### Lieux (catalog), until milestone 10

Regions and places now open from the Birds page. The layout below is the earlier one.

```
┌──────────────────────────────────┐
│ ‹ Europe        France     2026 ▾│
│ 214 / 580 regular species        │
│ ▕██████████████░░░░░░░░░░▏       │
│ [Seen]  Not yet seen   incl. vagrants ☐
│──────────────────────────────────│
│ Régions                          │
│ Île-de-France         142 / 290  │
│ Hauts-de-France       118 / 310  │
│ Sites                            │
│ Mon jardin             31        │
└──────────────────────────────────┘
```

### Wrapped (story, one of ~8 screens), until milestone 10

```
┌──────────────────────────────────┐
│ ▬▬▬▬ ▬▬▬▬ ▬▬── ──── ──── ────    │  progress
│                                  │
│      Your rarest bird of 2026    │
│                                  │
│        [ large plate image ]     │
│                                  │
│      Bruant des neiges           │
│      Plectrophenax nivalis       │
│      Vagrant in Île-de-France    │
│                                  │
│                    Share image ⇪ │
└──────────────────────────────────┘
```

Each screen takes one palette color as its full-bleed ground (Nuit, Martin-pêcheur, Loriot for lifers, Héron). Swipe or tap to advance.

## Proposed badges (to edit)

Unchanged by `docs/PLAN_V2.md`. Their look and their rarity rules follow milestone 10.

- Life list: 10, 50, 100, 250, 500, 1,000 species.
- Year list: 100 species in one year; 200 in one year.
- Country: 50, 100, 200 species in one country.
- Continents: one species on each of 2, 4, 6 continents.
- Families: 10 raptor species; all European owls; 5 woodpeckers; 10 waders; 5 tits; 3 grebes.
- Habits: a sighting before 6:00; a sighting every month of a year; 10 species in one day; 50 in one day.
- Rarity: first vagrant; first species with rarity ≥ 80; first globally threatened species (VU, EN or CR).
- Places: 10 named sites; 5 countries.

## Earlier review against the brief (history)

These choices were made for the earlier design. They are kept for the record.

- Background: a cool heron grey was chosen over a warm cream, so plumage colors read truer.
- Display type: the sans is used for names, and the serif only for Latin italics.
- Accent: golden oriole yellow is used only for "new for you".
- Lists: rows with hairlines instead of a card per species, so the images carry the visual weight.
- A separate monospace face for counts was dropped; Atkinson's tabular figures do that job.
