# Water and crop steering: the final drawings (round 21)

These are the drawings the screens are built from. They are round 21's polish of what the owner kept in rounds 18 to 20. He kept them on Dec 19, 2026 at 5:20 pm ("you did a fantastic job with this"). At 5:22 pm he made their look **the style standard for the rest of this module**: see [`STYLE.md`](STYLE.md).

Decisions and their dates are in `docs/PRODUCT.md`, under "Water and feed". The round's notes, with what changed and why, are in the claude.ai project doc `claude/water-and-steering-round-21-2026-12-19.md`.

## Opening them

Each `*.dc.html` is one board. It is self-contained apart from `support.js` (the drawing runtime, from the design canvas) and `pictures/`. Serve this folder and open a board, for example `python3 -m http.server` here, then `http://localhost:8000/Water.dc.html`. Opening a file straight from disk may block the pictures. Every board fits a laptop (1440 px) and a phone (390 px). The Phone boards are drawn at phone size.

| Board | What it shows |
|---|---|
| `Water.dc.html` | This week: Needs you (the grouped autopilot card as a list), last week's carried-over asks, the map with lenses and layers, the zone panel, Autopilot · the farm (every zone's row, now → Sunday), Every zone |
| `ZoneChart.dc.html` | One zone's panel: state, the zone chart with day bars to scale, autopilot, the root zone's basis, and neighbouring zones at card size |
| `RootZone.dc.html` | The root-zone chart and strip in their states |
| `Feed.dc.html` | One card per Dosatron, then a pressed card: the fill (ppm on one axis, the fill table), what's in the water, the recipe record |
| `Clocks.dc.html` | Clocks: what waits for an offline clock, its stations, hard maximums. **Laptop only.** |
| `Equipment.dc.html` | Placing Dosatrons, meters and valves. **Laptop only.** |
| `HouseA`, `HouseB`, `HouseGlass`, `HouseCuke` | A house's page: Needs you, crop balance, feed, this week's steer, last week's steer judged, the season's steers |
| `Dashboard.dc.html` | The farm at a glance |
| `TheMap.dc.html` | The map's lenses and layers at bed level |
| `PhoneWater`, `PhoneFeed`, `PhoneHouse`, `PhoneClock`, `PhonePush` | The phone pages and the push notification |
| `ClockPage.dc.html`, `PhoneClockPage.dc.html` | Round 23: one clock's control page in Hunter's order, Home, Zones (a tile and a Run button each), a zone (Run now, run time, Stop), Status, and the flow-meter version. No dial |
| `Leaks.dc.html` | Round 23: Needs you, the leak marker on the map, the leak card (verdict and one picture; Why behind a key), the flow-meter version, open, fixed and after |
| `PhoneWalk.dc.html` | Round 23: the walk's leak check and midday check, with photographic leak and tomato pictures |
| `R22.dc.html` | Round 22's board: the two decisions, the walk rules, what "keep it" covered |
| `R23.dc.html` | Round 23's board: the leak red, Hunter's order, the dial dropped, before and after for each board, mismatches with round 21 fixed. `Water`, `PhoneWater` and `TheMap` carry the leak marker as a patch (`source/round23/mappatch.py`) |
| `R21.dc.html` | Round 21's board: the word sheet and type sizes, the pieces at each width, the Feed choice, and what "keep it" covered |

`pictures/round-21-board.png` is the R21 board as a picture.

## Read with the drawings

- **Feed: "What's in the water" is folded into the ppm chart** (option B on `R21.dc.html`, section 5, recommended and kept). Under each element: its ppm now, and what the readings say (rising, steady, falling, readings disagree, no test). The Feed page's separate section 2 becomes the press-for-why list behind it. `Feed.dc.html` still draws the two pictures side by side; build B.
- **The figures are samples** on the owner's farm. The bag zones show the sample sizes from before the rule (peppers 3 min × 10 runs, cucumbers 4 min × 10 runs). #800 sets the real ones, in runs a day. Levels, aims, tests and walk notes are samples too.
- **Pictures:** the cucumber and pepper crop-balance strips are an older drawing. Round 16's redrawn ones could not be recovered.
- **House A is dated Monday, July 5**, after the walk. That page reviews last week's steer; next week's forecast lives on Monday's Water page.
- **Round 22** (kept Dec 19, 6:22 pm) adds the clock page, leaks and the two walk checks, and changes `Clocks` and `PhoneClock` (Open the clock; runs and suspends move to the clock page). Round 23 polishes them to this standard. Its code is in `source/round22/` (a Python generator writing plain boards on the same runtime).

## Source

`source/` holds the code that made the boards from the round 14 design canvas, as a record:

- `work/` holds each round's drawing code, inserted after `// ==== round 14 roll-out end ====` on every board;
- `tools/patch*.py` holds each round's page patches;
- `tools/build.py` builds them, and `tools/shoot.py` runs the checks.

The paths inside are the design session's own. A builder works from the boards and `STYLE.md`, and does not run this code. Where the screens already exist in `js/waterview.js`, build them to look like these drawings in the app's own code.
