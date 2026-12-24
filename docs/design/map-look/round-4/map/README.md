# The Map, whole: laptop and phone, to press

December 24, 2026. His words: "I need you to finish this project" and "put an incredible effort to make me a beautiful polished and streamlined map page" (12:45 pm). 1:39 pm, on the version with a word in every bed: "strong work, keep going in this direction and polishing and fleshing this out as much as possible ... this the corner stone feature of the app". **Sent to him, waiting for "keep it". Nothing is built into the planner.**

**KEPT, December 24, 3:09 pm:** "Love the map, the whole season view is and and need to be re-though (the filter that shows successions within the bed). Map should open to show all beds full, maybe peak moment on farm? Not a winter month where it looks empty. Keep, now issue a very deep improvement and polish chat". So everything here is kept but the **Whole season** view, which is thought through again, and the opening day. His fullest days are July 17 to 23 (84 of 100 beds, 2,241 of 2,608 ft); July 23 has the most beds being picked (43). The next round copies this folder; it does not draw over it.

| File | What it is |
|---|---|
| `The Map - press it.html` | The page to press, laptop and phone. One file, nothing fetched, nothing saved |
| `the-map-board.webp` | Twelve screens on one board |
| the film (65 s) | Sent to him, not kept here. `python3 app/film.py` makes it again |
| `src/`, `app/` | The drawing and the page. From round 3; the camera, movement and planting are the ones he liked, the look and layout are new |

## What it is made of
- **The bed he kept** (12:02 pm), everywhere, from the whole farm down to one bed. **The deep green he likes** (12:28 and 12:39 pm), with the trees of `../step-2-round-3`.
- **Whole farm, every bed named** (his words, December 24, 1:19 pm: "we need to improving labelling and recognizing whats a in a bed from a zoomed out state"; 1:24 pm, on the first try: "way too condensed"). The photo says the crop, the word after it the **variety**, along the bed. Why the variety: it is not shorter (65 of 115 are longer than their crop's name) but says more, five beds of "Tomatoes" being Contessa, Mocha and Darkstar.
  - A long name has a **short form** for the whole farm ("variety names can be abbrecivated as well", 1:29 pm): `BRIEF` in `src/look.js`, 17 by hand, Claude's. An opened garden says the whole name.
  - A name with no room in a short bed stands **on the soil past its end**, only where that soil is free. No variety on record, several in a bed, or still no room: the crop's name.
  - Bed numbers wait until you zoom in or open a garden.
  - The words stop when a bed is drawn under 16.4 pixels thick: on a phone's whole farm the list below says it, and a white ring shows which garden the list is.
- **Gardens stand closer together** (his yes, 1:19 pm). `LAY` in `src/data2.js`, by hand: places, how thick a bed is, how far apart. Order, side of the road and the way beds lie are kept.
- **One bed, one word: the question picks the word** (`src/ask.js`). Five questions, one menu, the same places and the same green each time:
  - **Variety**; **Next date** (first pick, or the last one).
  - **Whole season:** the bed itself is its year, March at the photo end to November. Pale is growing, deep is picking, white is open; bands that overlap lie side by side. Opened, the months stand beside the garden.
  - **Projected revenue** a bed foot, with each garden's total; **In use**, the share of the season planted. The planner's own figures and its own scale (`js/maplens.js`).
  - An opened garden keeps the question. Placing, moving and finding set it aside, because then the beds answer that.
- **This week:** the seven days from the day on the strip. Beds say "Pick Jul 10", "Last pick Jul 9" or "Plant Jul 12", with the photo of what is coming; the rest steps back. A week back and on.
- **Find:** a crop or a variety, typed or picked; its beds stay. Something not planted yet takes the day to when it is.
- **Plant any crop:** 32 crops, in two groups, sown in the bed now or set out as plants started earlier. The beds with room say when he would pick; the line says what the frost or the season costs. `src/fits.cjs` asks the planner's own engine (`fit`, `warnings`).
- **A crop carried by hand** in an opened garden. Let go over a bed that can take it: done, with Undo. Over none: it goes back.
- **Pointing at a bed** rings every other bed of that variety and says how many. Keys: arrows a day, `/` Find, `w` this week, `o` open ground, `p` plant, `1` to `5` the question.
- **One strip of controls** along the bottom of the land: the day, the season as a line (how many beds are planted), Open ground, Plant a crop. What is being done takes the strip's place, with its keys at the right.
- **One way back:** "Whole farm", always at the top left.
- **A garden open:** crop above, next date, variety and what follows below; level beds have their words left and right; a house with several varieties in a bed names each where it stands. The other gardens go, the land stays.
- **Planting and moving:** beds that can take the crop get a green edge, all others step back. What is chosen says so under the bed.

## Real, and not
- **Real:** beds, crops, varieties, dates, photos, openings, what comes next, projected revenue (his plan as read December 22 and 23); rows and spacing by the planner's own rules (plan as read December 21, `src/rows.cjs`).
- **No rows drawn** where the record has none: raspberries, two blackberries, dahlias, one lettuce without a variety.
- **Not true to the ground:** distances between gardens; house, garage, pool, road and drive are moved with them and simplified; the trees are made up. Crates and the Dahlia Garden stand west of the houses, beside the house. Beds are drawn slimmer than they are. An opened garden is not to scale, and Pool Garden and Glass GH Front show their blocks side by side.
- **How wide a row is drawn** still rests on `SPREAD`, an estimate.
- **Made up:** which crate holds which flower (the counts are his). Crates look the same all year. Planting is worked out for July 8 only.
- **Not wired:** Scout, the other pages, editing the layout, print, carrying a crop between gardens or on the phone. The question menu and Find are not on the phone. Towers and crates don't answer revenue, use or season: they step back.
- **Two readings of his plan:** what a crop would do is worked out on the plan as read December 21, the beds are the plan as read December 22 and 23. A bed the later plan holds is never offered.

## Tested
`python3 app/test.py`: all pass (1707 and 1440 wide, movement off, no worker, phone at 390 and 360), among them every crop laid in, revenue added up again, this week counted a second way, a crop carried by a real mouse. Found and mended on the way: pointing at the crates broke the label; opening Find could push the controls off the screen. `python3 app/perf.py new 1 4`, no graphics card: median 16.7 ms a frame (measured before the names were added); pulling and zooming no late frame; opening a garden 22 of 60 late, longest 33 ms; next garden up to 67 ms. **Not measured:** his laptop, an iPhone, Safari, sunlight.

## For the build
- **The Map opens on a full farm,** the peak of the plan in hand, worked out from the plan and not a fixed date (his word, 3:09 pm; it replaces December 19). Whether it opens on today while things are growing is not answered.
- **A variety needs a short name** saved with it (Scout can propose, the grower can change it). Without one the Map uses the whole name, then the crop's.
- A garden needs a second saved place for the drawing (or a rule that shortens lawn), beside its true one. The true distances stay in the record.
- A new farm has no `LAY`: until there is a rule, its Map shows true positions.
