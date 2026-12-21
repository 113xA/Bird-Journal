# Bird Journal 2: every bird, and yours

Status: approved, 2026-12-21. Replaces the "Direction" part of `DESIGN.md`.

## What changes

The app's main job becomes: **see the list of all birds, tick the ones you have met, watch the count grow.** The journal, map, summary, badges, recap, import, export and backup all stay.

For you and a few friends. No accounts, no app store. Tuned for a computer browser first, then iPhone (web app) and Android.

## Decided by you

| Topic          | Decision                                                                                                  |
| -------------- | --------------------------------------------------------------------------------------------------------- |
| Tick           | Fills in date and place by itself. A small card: confirm at once, a few quick details, or "More details". |
| Counter        | Species only.                                                                                             |
| Rarity         | One single score: how uncommon the bird is, plus how far it is from home.                                 |
| Opens on       | Where you are now.                                                                                        |
| Look           | Photorealistic 3D sky, liquid glass windows, realistic 3D birds, animated all the time.                   |
| Unseen birds   | Dim, light up when ticked.                                                                                |
| Sound          | Yes, off by default.                                                                                      |
| First delivery | A visual prototype.                                                                                       |

## The idea: a sky you climb

The sky is a photorealistic 3D scene: atmosphere, volumetric clouds, sun rays, moon and stars. It follows the real time of day where you are. Rarity is height: common birds live near the ground, rare ones fly above the clouds, and exceptional ones sit where the sky darkens into space.

**Your flock.** The birds flying across the screen are your count. Every species you tick adds one bird to the flock. A new user has a single bird; at 200 species, 200 birds turn together. Above 300 the flock stays at 300 to keep it smooth, and the number carries on.

**Feathers.** None fall at random. Now and then one falls from a passing bird. Clicking it opens an unseen bird that is common or uncommon in Belgium.

**Perching birds.** One to three birds perch on the window edges and leave when the pointer comes close.

This borrows igloo.inc's level of finish (one living scene, everything reacts), not its ice, layout or graphics.

### Moments

1. **Opening.** The sky fades in at the current time of day, the glass windows slide in, and the count appears. Under 3 seconds, once per visit, any click skips it.
2. **Ticking a bird.** A ripple runs through the glass, the photo lights up, and a bird takes off to join the flock. The count rolls up.
3. **Changing region.** The new list settles into the glass. The sky stays where it is.
4. **Scrolling and pointing.** Scrolling climbs the sky (see The climb). The flock leans with the scroll. Perched birds leave when the pointer comes close.
5. **Opening a bird.** Its photo grows into the species page without a cut.
6. **Milestones** (50, 100, a full family, a badge). The whole flock passes close to the camera.

### Rarity as height

Each level has its own height in the sky, and always its name in text, so height is never the only sign.

| Level       | Height in the sky              |
| ----------- | ------------------------------ |
| Common      | Near the ground                |
| Uncommon    | Low, near the treetops         |
| Rare        | Above the clouds               |
| Very rare   | High, above the clouds         |
| Exceptional | Where the sky darkens to space |

### One rarity score

Each bird has one score from 0 to 100, made of two things:

1. **How uncommon it is.** A wood pigeon is everywhere, a short-eared owl is not.
2. **How far it is from home.** A blue jay is ordinary in the United States and exceptional in Belgium. The score climbs quickly with distance and is close to the maximum from about 4,000 km.

Either one is enough to make a bird rare. Tried on today's data, for Belgium:

| Bird               | Home                      | Score | Level       |
| ------------------ | ------------------------- | ----- | ----------- |
| Common Wood Pigeon | Belgium                   | 0     | Common      |
| Canada Goose       | Belgium, settled long ago | 1     | Common      |
| Short-eared Owl    | Belgium, in winter        | 21    | Uncommon    |
| Snowy Owl          | The north, rarely Belgium | 40    | Rare        |
| Great Grey Owl     | Sweden, 677 km            | 66    | Very rare   |
| Blue Jay           | North America, 3,885 km   | 99    | Exceptional |

- **Home** is every country where the bird makes up a normal share of bird records, compared with the country where it is most common. This matters: a single lost American Robin in Britain attracted so many birdwatchers that a simple count takes it for a regular winter visitor. It also means settled birds like the Canada Goose are at home in Belgium, not treated as lost Americans.
- **Which place counts:** for a bird you have seen, where you saw it, so the score never changes afterwards. For a bird you have not seen, the list you are looking at. In the World list each bird is scored at home; seen from Belgium, about 9 birds in 10 would be exceptional and the level would mean nothing.
- **Conservation status** is no longer part of the score. It stays on the species page as its own label.
- This replaces the current score everywhere, including the Rarities page and the badges.
- When there is not enough data, the page says "Not available".

## The main page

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

The numbers above are examples, except 725, which is today's Belgian list (246 of them vagrants).

- **Windows:** two liquid glass windows. Left: count, place, the five rarities. Right: search, filters, birds. The glass edges bend the sky; the center is blurred and tinted so text stays readable by day and by night.
- **The climb:** scrolling the list climbs the sky in rarity order. Picking a rarity flies to its height. Sorted by name or family, the height stays still.
- **Region:** Here (your country), Neighbors, your continent, World, or any country. A bird that does not live there shows its nearest home country and how far that is.
- **Rarity:** the five levels, each with its own count. One tap filters the list.
- **Sort:** family order, name, rarity.
- **Tick card:** date and place already filled in, a **Confirm** button, how many, "heard only", and **More details** (photo, notes, site), which opens the existing form. Undo is offered for a few seconds.
- **Birds from the past:** the card also offers another date, or "I don't remember when". Such a tick counts in the total but not in yearly figures, and no date is made up.
- **Location refused or not found:** the page opens on the last list used, Belgium the first time. You can still tick, without a place.
- **Unticking:** removes the sighting after a confirmation. If the bird has several sightings, it opens them instead.
- **Sightings you already logged** tick their bird by themselves.
- **Navigation:** Birds, Journal, Add, Map, Summary. Places moves inside Birds, behind the region name.

## How it is built

**Chosen: one three.js scene (React Three Fiber) behind the normal page.** The list stays ordinary text and images, so it stays sharp, searchable and accessible.

| Considered                                  | Why not                                                                           |
| ------------------------------------------- | --------------------------------------------------------------------------------- |
| Pre-rendered video with 2D effects          | Looks good on day one, but cannot react to a tick, a scroll or your count.        |
| Whole app inside the 3D scene, as igloo.inc | 11,021 rows of text in 3D: poor search, zoom, screen reader and battery behavior. |

- The scene loads after the list is usable, and never blocks it.
- The glass is drawn in the 3D scene, not with browser glass effects, because those do not bend edges in every browser. The text stays ordinary HTML above it.
- "Animated all the time" holds as long as the device keeps up. The app measures its own frame rate and lowers flock size, resolution and effects step by step. It pauses when the page is hidden, and follows the system's reduced-motion setting.
- Targets: 60 images per second on a computer while scrolling the world list; scene download under 4 MB; text contrast at least 4.5:1 over the moving background.
- Home countries, distances and rarity are computed in the data pipeline and shipped with the data.

### 3D birds

| Use            | Model                                                                                                               | Price | License | Size            |
| -------------- | ------------------------------------------------------------------------------------------------------------------- | ----- | ------- | --------------- |
| Opening bird   | [Hummingbird, 6 animations](https://sketchfab.com/3d-models/d9b448ac1025485e843d54bebf35390a), Animal Animator      | Free  | CC BY   | 52,600 polygons |
| Flock          | [Belted Kingfisher in flight](https://sketchfab.com/3d-models/14286cc021d34a5798c9e46319717551), Oregon State Univ. | Free  | CC BY   | 2,300 polygons  |
| Fallback flock | [Low-poly seagull](https://sketchfab.com/3d-models/985024328902444c8270c0f09acc897e), simonaskLDE                   | Free  | CC BY   | 580 polygons    |

The hummingbird was viewed online and looks right. The kingfisher has not been judged yet. Both authors are credited on the Sources page. Paid models are avoided: several stores do not allow a file that visitors can extract from a public page.

## Milestones

Each one ends with a link to try, passing checks, and a short note.

**8. Visual prototype.** The main page on a private preview address, on a computer. The sky and glass windows, the climb, real birds and photos, the flock, falling feathers, perched birds, a region change and the tick. A slider tries any time of day (prototype only). Ticks are not saved. The live app does not change.
_Done when you say the look is right, or what to change._

**9. The working list.** The new rarity score, filters, counts, tick card, past dates, undo. Becomes the main page of the live app, with the look approved in 8.
_Done when you can tick a bird in two clicks, every count matches the journal, and the birds in the rarity table above, plus the American Robin, land on the expected level._

**10. The look everywhere.** Species page, journal, map, summary, badges and recap move to the new design, with the transitions between them.

**11. Phones.** iPhone tuning in Safari. Android: a short test decides how the scene runs there, then vibration on ticks and a new app build. Until then, Android has the full list without the 3D scene.

**12. Friends.** A link that holds your list, to open and compare: birds you both saw, birds only one of you saw. The list travels inside the link itself, so nothing is stored on a server. It contains species only: no dates, no places. Plus a share image with your flock.

**13. Sound and finish.** Wind, wings and the bird's own call on a tick where a licensed recording exists. Full review for speed, accessibility and errors.

## Risks

- **Taste.** The biggest one. That is why the prototype comes first, and nothing else is built on it before you approve.
- **Speed on phones.** The scene is designed for a computer first. Phones may get fewer birds and simpler light.
- **Old birds without a date** need a change in how sightings are stored. Existing journals and backups must keep working, so this gets its own tests.
- **Location on a computer** is approximate and can point to the wrong country near a border. The region name is always one click from being changed.
