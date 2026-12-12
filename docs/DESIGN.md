# Bird Journal: design plan

Status: draft, awaiting approval.

## Subject, audience, job

- Subject: a personal life list of wild birds, with field-guide-grade species profiles.
- Audience: one French birder. Used two ways: in the field (bright light, one hand, gloves, hurry) and at home (browsing, reliving).
- Primary job: log a sighting in three taps; second job: make the collection feel like a treasured specimen drawer.

## Direction: "the ring and the plate"

Two vernaculars from ornithology carry the identity:

- **The plate**: the bird image is presented like a plate in a monograph. Large, unframed, on a quiet surface, with no card, shadow or border competing with it.
- **The ring**: bird-ringing (baguage) bands. Every species on the life list gets its life-list number shown as a small ring band, like the numbered metal ring on a bird's leg: "n° 214". This is the one recurring graphic mark of the app, and the lifer moment is the ring closing.

Everything else stays quiet.

## Color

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

- **Atkinson Hyperlegible Next** (OFL): all UI and body text. Built for legibility; chosen for reading in harsh field light. Tabular figures for counts and ring numbers.
- **Newsreader Italic** (OFL): Latin binomials only, following scientific convention. The only serif in the app, so the italic reads as "taxonomy" wherever it appears.
- Scale (pt, at 100% dynamic type): 34 species name on profile, 24 screen title, 17 body, 15 secondary, 13 caption. Line height 1.35 body. All sizes scale with system font size; layouts wrap instead of truncating names.
- Display rule: French CINFO name, then _Latin name_ in parentheses, English name on its own line in Roseau. In English UI, English name first.
- No all-caps anywhere. Sentence case for all copy.

## Layout principles

1. The image owns the top of every species screen. Edge to edge, no rounded card, no shadow.
2. Lists are rows separated by space and one Roseau hairline, not cards. A thumbnail, the name pair, and the ring number on the right.
3. One action color. If something is Martin-pêcheur, it is tappable.
4. Loriot appears only when something is new for the user. Its rarity keeps it meaningful.
5. Left-aligned text everywhere; numbers right-aligned in lists. Centered text only in Wrapped.
6. Field ergonomics: primary actions sit in the bottom third; touch targets ≥ 48 dp; the add flow works one-handed.
7. Motion answers touches only (sheets, expanding sections, the ring closing on a lifer). Wrapped is the one choreographed sequence. Reduced motion swaps every animation for a fade or nothing.
8. "Not available" is shown plainly where data is missing, with the source list one tap away. Every image and recording shows source, author and license; AI images carry a visible "AI illustration" badge on the image itself.

## Navigation

Bottom bar, four places plus the add button in the middle:
Journal, Lieux (catalogs), [+ Ajouter], Carte, Bilan (stats, rarities, badges, Wrapped).

## Wireframes

### Journal (life list)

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

If the species is new: the ring band closes around "n° 313" in Loriot, then the sheet dismisses. Toast: "Pic noir added. New for your life list."

### Species profile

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

### Lieux (catalog)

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

### Wrapped (story, one of ~8 screens)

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

- Life list: 10, 50, 100, 250, 500, 1,000 species.
- Year list: 100 species in one year; 200 in one year.
- Country: 50, 100, 200 species in one country.
- Continents: one species on each of 2, 4, 6 continents.
- Families: 10 raptor species; all European owls; 5 woodpeckers; 10 waders; 5 tits; 3 grebes.
- Habits: a sighting before 6:00; a sighting every month of a year; 10 species in one day; 50 in one day.
- Rarity: first vagrant; first species with rarity ≥ 80; first globally threatened species (VU, EN or CR).
- Places: 10 named sites; 5 countries.

## Review against the brief: what changed

- Background: first instinct was a warm cream paper, the common generated look. Changed to cool heron grey, which comes from the subject and makes plumage colors read truer.
- Display type: first instinct was a high-contrast serif for species names. Changed to the sans for names and kept the serif only for Latin italics, where it has a real job.
- Accent: first instinct was kingfisher orange for highlights, close to the common terracotta accent. Changed to golden oriole yellow, used only for "new for you".
- Lists: dropped the card-per-species layout for rows with hairlines, so the images carry the visual weight.
- Removed a planned monospace face for counts; Atkinson's tabular figures do that job.
