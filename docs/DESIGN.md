# Bird Journal: design

Status: the direction is set in `docs/PLAN_V2.md` (approved 2026-12-21). This file describes that direction and keeps the parts of the earlier design that still apply.

Milestone 9 gave the main page this look, milestone 10 every other page. Milestone 11 brought it to phones, in the web app and the Android app.

## Subject, audience, job

- Subject: a personal life list of wild birds, with field-guide-grade species profiles.
- Audience: a few friends and you. No accounts and no app store. Built for a computer browser first, then iPhone (web app) and Android.
- Primary job: see the list of all birds, tick the ones you have met, and watch the count grow.

## Direction: a sky you climb

The app's main page is a photorealistic 3D sky (atmosphere, volumetric clouds, sun rays, moon and stars). It follows the real time of day where you are. Two liquid glass windows sit over it: the left one holds the count and the five rarity levels, the right one holds search, filters and the list of birds.

- **Rarity is height.** Common birds live near the ground, rare ones fly above the clouds, and exceptional ones sit where the sky darkens into space. Every level also has its name in text, so height is never the only sign.
- **Your flock.** Every species you tick adds one bird to the flock that flies across the screen. Above 300 birds the flock stays at 300, and the count carries on.
- **Feathers.** None fall at random. Now and then one falls from a passing bird. Clicking it opens an unseen bird that is common or uncommon in Belgium.
- **Perching birds.** One to three birds perch on the window edges and leave when the pointer comes close. Every few seconds one has an idea: something alone (preen, stretch, sing, nap) or with a neighbor (bow, duet, feed, huddle, leap, chase, quarrel).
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
- Opening a bird makes its photo grow into the species page without a cut. The sky climbs to the height of its rarity at the same time.

### Birds in the sky

The birds are realistic 3D models, all under CC BY licenses with their authors credited on the Sources page. The models and their licenses are listed in `docs/PLAN_V2.md`. Paid models are not used, because several stores do not allow a file that visitors can extract from a public page.

## Color

The colors come from the sky: ink and paper for text, one sky blue for actions, loriot for what is new.

| Name   | Light      | Dark      | Role                                                      |
| ------ | ---------- | --------- | --------------------------------------------------------- |
| Ground | `#E3EDF6`  | `#0E1928` | Phones only. On the web the ground is the sky itself.     |
| Ink    | `#0A1A2A`  | `#F1F6FB` | Text, and the main button of a page.                      |
| Second | `#1F3344`  | `#B4C3D2` | Secondary text.                                           |
| Sky    | `#0A56B0`  | `#86C5FF` | Links, progress, bars.                                    |
| Loriot | `#E2B007`  | `#E2B007` | Reserved for "new for you" and the recap. Never for text. |
| Well   | white, 38% | white, 9% | Chips, fields, second buttons: a hollow in the glass.     |

IUCN status uses the official IUCN category colors, always with the text code (LC, NT, VU, EN, CR) so color is never the only signal.

## Type

- **Atkinson Hyperlegible Next** (OFL): all UI and body text. Built for legibility, chosen for reading in harsh field light. Tabular figures for counts and ring numbers. This stays for the new look.
- **Newsreader Italic** (OFL): Latin binomials only, following scientific convention. It is the only serif in the app.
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

- Lists are rows separated by space, not lines: a photo, the names, and what this list says about the bird on the right.

## Navigation

Bottom bar: Birds, Journal, Add (in the middle), Map, Summary. Places opens from the Birds page.

On the web the bar floats at the bottom of every page but the recap: Add, Birds, Journal, Map, Summary, Settings.

## The pages (web)

A page is one or two windows. The left one says what the page is about and holds its choices, the right one holds the content. Going from page to page, the glass flows from the old windows to the new ones and the birds ride along on its edge.

| Page                                    | Left window                                        | Right window                                           | Sky                         |
| --------------------------------------- | -------------------------------------------------- | ------------------------------------------------------ | --------------------------- |
| Species                                 | The photo, as large as it gets; names, ring number | Sightings, sounds, texts, measures, range, months      | Height of the bird's rarity |
| Journal                                 | Species count, years                               | Every species by month, with the day it was first seen | Low                         |
| Map                                     | Count, years, countries, one species               | The map, up to the edge of the glass                   | Low                         |
| Summary                                 | Numbers, Rarities or Badges; the big number; recap | Two columns of charts, the ranking, or the badges      | Low                         |
| Place                                   | Count, progress, years, regions and sites inside   | Seen, or not seen yet                                  | Low                         |
| Add                                     | The photo of the chosen bird                       | Search, then date, place and count                     | Low                         |
| Settings, sources, import, one sighting | none: the sky stays open on the left               | The form                                               | Low                         |
| Recap                                   | one window in the middle                           |                                                        | Climbs from trees to space  |

At night the glass and the text turn dark and light with the sky. The windows of a page stand 20 px apart; only the main page keeps a wide gap, for the castle. A round button at the edge puts the windows away to look at the sky, and brings them back.

On a phone (under 860 px wide, or under 480 px high) a page is one window: a strip of sky with the birds above it, the count and filters at the top, the content below, and the ways as six icons with words at the bottom. On its side, the window takes the whole height. The castle moves into the narrow view. A device that cannot draw the 3D sky keeps the painted one.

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

If the species is new, the ring band closes around "n° 313" in Loriot, then the sheet dismisses. Toast: "Pic noir added. New for your life list." The ring mark stays for the number of a species on the life list.

## Proposed badges (to edit)

Unchanged by `docs/PLAN_V2.md`.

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
