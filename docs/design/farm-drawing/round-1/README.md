# Drawing the farm, round 1

December 23, 2026. **A drawing. He has not rated it, so build nothing from here.**

**His words:** "also dont forget the renovation of the map drawing process, uploading the original image, the question of satellite, photo scale, intuitive garden creation and that set up interface" (9:32 pm); "a button to initiate an assisted farm set-up process with scout and what that will look like is important eventually" (9:11 pm). Also held to: one green key for settings and set-up forms (9:31 pm), fat fingers (8:36 pm), features that lift out (9:14 pm).

Started from the kept walk with Scout (`docs/design/scout-next/round-1` at commit 8b6bcb1, #1161 to #1163), the newest Map (`design/map-board-4`, round 2) and sign-in (`design/shell-round-1`, round 2).

| File | What is on it |
|---|---|
| `setup-1-ground.webp` | Where the ground comes from, three ways to put a garden on it, setting a picture's size, phone, which pictures we may use |
| `setup-2-garden.webp` | Making a garden, what each pull does, changing his own farm, a crop never lost, another picture under the same beds, phone |
| `setup-3-start.webp` | Where Scout's key stands, the whole walk on phone and laptop, what waits for a computer, counts |
| `setup-4-press-it.html` | One garden to pull, set or say, and a picture's size set by one known length. Mouse and touch. His own picture stays on the device. The sentence is read by plain rules, no AI |
| `setup-5-making-a-garden.mp4` | A film of making gardens, his ask at 10:04 pm ("show me an animated video of the bed creation"): 53.5 s, 1920 x 1080, 60 frames a second, no sound. 41 s on the laptop, the rest on the phone. A drawing that moves, not the planner; Hollow Oak Farm is made up. One pace throughout: soft start, long settle, never past its end (from round 2 of the movement drawing) |

## The idea
**The picture says where. The tape says how big.** Beds are kept in feet. The picture is a sheet under them with its own place, turn and size, so changing it never moves or resizes a bed. Public pictures can't show a 30 inch bed in most places and a phone is 16 ft out, so neither is allowed to decide a bed's size.

## Today, walked on build 0.494 (`before/`, made-up farm)
- First screen: about 300 words, 75 things to press. First planted bed on a picture of the right size: 15 presses (two are drags) and 4 typed answers. Here: 10 and 2, after signing in. With no picture: 9 today, 11 here.
- A plan can't be started on a phone.
- **Fault: setting a picture's scale after a garden is drawn spoils the garden.** A picture counts as 0.1 ft a pixel until its scale is set. Setting it keeps each bed's middle on the picture, so 2 ft paths became 11 ft (beds 60 pixels apart, 15 ft at 0.25, less the 4 ft bed).
- **Fault: the Measure card shows the word "null"** before a line is drawn.
- Beds are saved in the picture's own pixels (`bed.px`, `map.ftPerPx`), and a new picture is stretched to the first one's size (`imgW`, `imgH`).

## Pictures from above: what may be used
Terms read December 23, 2026. Not legal advice; the last column goes to a lawyer before the planner is sold.

| Source | What its own page says | A 30 in bed is | Certain | For the lawyer |
|---|---|---|---|---|
| [MassGIS 2025](https://www.mass.gov/info-details/massgis-data-2025-aerial-imagery) | Flown March 18 to April 23, 2025. 15 cm, 7.5 cm on Cape Cod. States that no restrictions apply; asks for credit | 5 dots, or 10 on the Cape | May be shown, kept and drawn over | Its ready-made web tiles sit on Esri's service: use the downloaded files |
| Other states | Differ. [New York](https://gis.ny.gov/orthoimagery-faqs) is free of charge; its terms were not found on that page | differs | Nothing yet | One check a state before it is switched on |
| [USDA NAIP](https://catalog.data.gov/dataset/national-agriculture-imagery-program-naip-imagery) | Marked public domain. In leaf, at most a 3 year cycle, 60 cm, about half the states at 30 cm in 2025. [Minnesota's record](https://mnatlas.org/metadata/2025_fsa.html): within 4 m of the reference, credit asked | 1 to 2.5 dots: not seen | May be shown, kept and drawn over. Lower 48 only | Little |
| [Google](https://cloud.google.com/maps-platform/terms) (Aug 26, 2026) | 3.2.3 (a), (b), (c), (e): no keeping, no making content from it, tracing named, not beside another map | | Not usable | |
| [Apple](https://developer.apple.com/support/terms/apple-developer-program-license-agreement) | Attachment 6, 2.2, 2.3, 2.5: no derived data, no copies, only short caching | | Not usable | |
| [Azure Maps](https://www.microsoft.com/licensing/terms/productoffering/MicrosoftAzureServices/MCA) (Bing's follower) | Raw tiles may never be saved; no replacing its map. Tracing isn't mentioned | | No offline copy | Tracing |
| [Mapbox](https://docs.mapbox.com/data/tilesets/guides/imagery/) | Tracing for OpenStreetMap is allowed; commercial drawing from it needs their commercial satellite license | | Not without a contract | Its Product Terms PDF (Oct 20, 2026) was not opened |
| Esri World Imagery | [Its magazine](https://esri.com/about/newsroom/arcuser/use-arcgis-online-imagery-to-digitize-analyze-contribute): ArcGIS users may digitize. [Forum, Esri](https://community.esri.com/t5/arcgis-image-server-questions/arcgis-online-basemap-imagery-licensing/m-p/257788): the layer isn't for offline copies | differs | Bulk copies are out | Tracing inside a product that isn't Esri's |
| [Vexcel](https://vexceldata.com/wp-content/uploads/2025/10/2025.09-EULA-for-vexceldata.pdf), [Maxar](https://maxar.com/legal/display-media-license) | Vexcel's standard license: internal use, no vector drawings from it. Maxar's display license: listed publications only | good | Not on standard terms | A price for growers abroad |
| Parcels and buildings (OpenStreetMap, Microsoft) | Open Database License, which can ask that a derived database be shared alike | outlines only | Not needed | Before any use |
| Outside the US | Country by country. Nothing chosen | | The grower's own picture, or none | |

**Recommendation.** New growers in the lower 48 open on a public picture: their state's where we have checked it, else USDA's. One patch round the farm is copied into their own plan with its year and credit, so it works offline and never changes under them. Their own picture is always offered. Nobody else's satellite service is used. **His farm keeps his drawn map**; he turned the state's pictures down as his base map on December 17, and this does not bring them back. Worth knowing only: the 2025 Cape picture is fine enough to check a new garden's place against.

**Finding the place.** The [Census address service](https://geocoding.geo.census.gov/geocoder/Geocoding_Services_API.html) is free with no key named, US only, and guesses along the street, so the pin always needs a press. The address then goes to that service, which the screen should say. **Frosts:** NOAA's [1991 to 2020 station record](https://www.ncei.noaa.gov/pub/data/cdo/documentation/normals-annualseasonal-1991-2020_documentation.pdf) holds the 32 °F dates by chance, 10 to 90%. The 50% day is drawn.

**Phone GPS:** [about 16 ft under open sky](https://www.gps.gov/node/70), worse by trees and buildings. At worst 32 ft between two corners: 8% on 400 ft, 64% on a 50 ft bed. It finds the field and never sizes a bed.

## Three ways (board 1)
A, trace the picture: only as good as the picture. **B, say it and slide it into place (recommended):** the size is the grower's own, and it works with a poor picture or none. C, walk it: 16 ft out at each corner. B is also the walk he kept on December 22, with a picture laid under it.

## Against earlier decisions
- December 22: where a garden lies waits for a computer. Drawn here: a square garden may be put on the picture from the phone, by pressing the place. **His word needed.** Drawing shapes still waits.
- Today no frost date is offered. Drawn here: filled in from the nearest station, to check. **His word needed.**
- Changes to the ground save themselves today. Drawn here: they wait for one green key. **His word needed.**

## If it is built: tier, size, and what is hard
| Step | Tier | Size | Hard part |
|---|---|---|---|
| 1. The picture gets its own place, turn and size; its scale moves the picture, not the beds | T3 | Medium | One new saved field; left out, it means today's. Water's map, the lenses and the Dosatron map draw the picture too. Mends the 11 ft paths. **First, and useful alone** |
| 2. Two dots and one length, and the second reading | T2 | Small | |
| 3. Four corners on a tilted picture | T2 | Medium | Flat ground only: roofs and trees lean, hills stay wrong. A big phone picture can run a phone out of memory, so it is shrunk first |
| 4. Garden by figures and pulls | T3 (#1161) | Large | Uses Edit layout's bed maker. Grips at thumb size on a small garden |
| 5. Say it | T2 | Small | Plain rules read the sentence, as in the page to press |
| 6. Odd shapes: beds stop at the line; curved sides | T3 | Medium | The outline exists; bed lengths that differ change plant counts. A curve is saved as many dots |
| 7. Edit layout holds changes until Save | T3 | Large | **The hardest.** Every edit is saved and synced at once today. A held draft must survive a reload and a change from another device |
| 8. A public picture for an address | T3 | Large | A small service that cuts and keeps the patch; the states' files are big; one check a state |
| 9. Frosts from the station | T3 | Small | Low ground is colder than its station |
| 10. Scout's steps, go on later, the card on Today | T3 (#1161 to #1163) | Medium | The step reached is worked out from the plan |

Order: 1, 2, 4, 5, 10, then the rest. 7 and 8 can wait without spoiling the others. The Map section of `docs/PRODUCT.md` puts all of this at the end of the pipeline.

## Feature off, what goes, what closes up
| Off | Goes | Closes up |
|---|---|---|
| Scout | "Start with Scout", the sentence field, "Add a garden with Scout" | "Set it up myself" becomes the one green key; the figures move up. Drawn on board 2. Scout has no switch today |
| Towers, crates | Their kinds in "Make a garden", their figures in the panel | Field, Tunnel, Greenhouse remain |
| Greenhouses | Tunnel and Greenhouse | One kind left, so the switch goes |
| No picture | The picture and the pin | Plain ground with a 10 ft grid |

## Looked at, outside farming
Links only. The cloud browser stopped at Figma's page, saying someone may have pressed Stop, so it was not used again; one Sims guide refused it. So fewer pictures were seen than the brief asks: Concepts, magicplan and Duolingo's write-up were opened in part, the rest were read as text.

| Example | Taken | Where |
|---|---|---|
| [Concepts, scale and measurement](https://concepts.app/en/tutorials/scale-and-measurement-concepts) (opened) | Line on a known thing, one number, everything after it reads true | One length you know |
| [magicplan, import and draw](https://help.magicplan.app/import-and-digitalize-an-existing-floor-plan) (opened) | The same, and a warning: there the scale can't be changed afterward | Changing the size any day, beds unmoved |
| [Cities: Skylines II, road tools](https://www.paradoxinteractive.com/games/cities-skylines-ii/features/road-tools) (read) | A whole grid from three presses, shown before it is agreed | The block that fills with beds |
| [The Sims 4, build mode](https://primagames.com/eguides/the-sims-4-eguide/architecture-and-design/build-mode) (read) | A room is one thing: pick it, pull a wall, turn it whole | Grips on the garden, not on beds |
| [IKEA kitchen planner](https://www.ikea.com/us/en/customer-service/knowledge/articles/g612cd5b-fb1e-47ff-9339-496e024g5d4b.html) (read) | A few questions first, or start from nothing; answers can change later | Start with Scout, or Set it up myself |
| [Duolingo's first minutes](https://goodux.appcues.com/blog/duolingo-user-onboarding) (opened) | One question a screen, a bar that shows how far | The walk |
| [Footpath, drawing a route](https://footpathapp.com/user-guide/drawing-a-route/) (read) | One undo for the last piece, always in the same corner | Undo in the bar |

## Real, and not
- **Real:** his gardens, beds, crops on July 8, open beds, 100 beds and 9,448 sq ft (`farm.js`, his plan as read December 23; the live plan was not opened). The crop days on Hollow Oak Farm come from the planner itself for frosts May 12 and October 4. Today's screens.
- **Made up:** Hollow Oak Farm, its address, frosts and pictures (`ground.py` draws them); the three changes on his farm; pulling Front Field North shorter.
- His beds are drawn a little wider than true. The curve's bed lengths are worked out from the drawing.
- **Not drawn:** crate, pot and tower panels; bed tops; the question asked on leaving with changes waiting; picking several gardens; a second page for many gardens; errors (no signal, address not found, no public picture). Straightening is drawn, not in the page to press.
- **Not read:** the claude.ai project notes on the empty farm walk and the map (no Projects tool here), so the 13 faults listed there were not checked against this.

## To make one again
`python3 ground.py`, `python3 pic.py setup-1-ground` (also `setup-2-garden`, `setup-3-start`), `python3 press.py`. The film: `python3 film/film.py part 0 14`, then `14 28`, `28 41`, `41 53.5`, then `join`; `stills 9.5` pictures one moment. `g.js` draws the ground and gardens in feet, `setup.css` the parts; the other files are copies of the kit and of the Map's round 2.
