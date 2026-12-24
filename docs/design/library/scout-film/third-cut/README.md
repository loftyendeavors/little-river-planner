# Scout film, third cut: the real app (Dec 23, 2026)

**Shelved Dec 23, 8:49 pm.** His words: "tihs is awful im sorry, lets shelve for now mark as inactive". He did not say what was wrong; ask that first if he comes back to it. The second cut (`../second-cut/`) is the last one he liked.

**Not for merging.** The film to share with friends, 1:45, on Joshua's own plan, with the tools that made it. Not a design to build from.

## His words
- 7:30 pm, on the second cut: "its great but use real live farm app footage, you can also work in some of the new designs weve been making that will go live soon. also make sure the generative steering and crop health features are part of it, but I want real footage"
- 7:36 pm: "look all the recent redesign cards"

Keep from the second cut: the voices (Mary and Joseph), the jazz bed, real cuts, natural talk. Change the pictures.

## Open the app here
1. `git worktree add ../live origin/main`, then `sh tests/setup.sh` in it. It needs the full history (`git fetch --unshallow`) and commits 245210b, ade8ff9, 0f7cb8a.
2. `mkdir -p /tmp/real`, copy these files there, and copy the app folder setup made to `/tmp/real/site`.
3. `node plan.cjs <live> <the made-up farm's plan.json> /tmp/real` writes `plan.json`; put it in `/tmp/real/site/data/`.
4. `rig.py` serves the folder and opens the app with its clock set. Paths in the scripts are fixed: `/tmp/real` and `/home/claude/live`.

| File | What it does |
|---|---|
| `rig.py` | `serve(dir)`, `boot(pw, w, h, scale, now, phone)`; waits for the app to be ready |
| `prep.py` | `CATCH` records every job before the film day as done, so nothing shows late. `PHOTO` does not work: the map stays plain green, which also leaves the house and pool out |
| `plan.cjs` | His 132 beds, 309 plantings and 93 varieties, read from his live plan on Dec 21; prices left out |
| `clim.py` | A stand-in for the greenhouse service, fed with his 2026 hourly record moved to 2027. `clim.link(p)` before opening Climate. It never reaches a greenhouse |
| `walk_look.py`, `scout_look.py` | Press through the live walk, and a harvest told to Scout |
| `steering_look.py`, `walk11_look.py`, `phone_look.py` | Open the water and steering drawings, walk round 11 and phone layout round 5 |

## The film day: Monday, July 5, 2027, about 7:40 am
| Screen | What it really says |
|---|---|
| Today | Nothing is late. Sow cabbage: Caraflex and Rosé, 5 trays of 72. "Seed short" shows unless seed is entered |
| Scout | "I picked 22 lb of cucumbers in Cuke Tunnel bed 1" gives a Record harvest card, then "Applied to the plan" |
| Walk, live | `LRFWalkView.open('g-production-house-a')`: how the plants look, signs, stems, cherry, anything new |
| Climate, live | House A 74°, "Warming fast: about 89°F in two hours.", Autopilot: vents 74° to 68°, "Use it" |

Map, Timeline, Nursery, Forecast and Crop data also open with no errors.

## What is in the film (1:45)
| Time | Picture | What it is |
|---|---|---|
| 0:00 | Map | The app |
| 0:05 | Today on the phone, five trays of cabbage | The app |
| 0:10 | A harvest told to Scout, saved | The app |
| 0:22 | House A: Autopilot, vents 84° to 76°, sent and read back | The app, with a stand-in greenhouse |
| 0:36 | The walk: still lush, stems 13, 14, 13 | The app |
| 0:51 | The walk's new look: thrips in bed 2, "Did it work?" Partly, leave 5 fruit | Drawing, walk round 12 (waiting for his word) |
| 1:18 | Calendar bar on the phone | Drawing, board 3 round 3 (kept) |
| 1:21 | Scout goes through the jobs | The app, from branch `scout-day-guide` (not merged when filmed) |
| 1:24 | Seed count with Scout | Drawing, board 3 round 3 (kept) |
| 1:27 | Forecast, an empty stretch | Drawing, board 3 round 3 (kept) |
| 1:30 | Autopilot, water zone by zone | Drawing, `Water.dc.html` (kept Dec 19); its map is left out, it shows the house and pool |
| 1:33 | Autopilot, one step toward fruit, day 72° to 75° | The app's own code, but the greenhouse service does not offer it yet |
| 1:36 | The season plays, end card | The app |

**His words on the way, Dec 23:** 7:46 pm "your looking at old cards as well as new, choose the most recent and grab cards from design refresh"; then to use the drawings of the thread "Design: Board 3, phone calendar bar, Timeline bars and polish"; 8:27 pm "remember to incorporate scout and autopilot everywhere appropriate. i really like the direction you are going as well!" and "get rid of the coming soon warnings". So no shot carries a tag. The end card says "Still being built. Some screens are designs on the way, and some readings are samples."

**Left out:** Timeline bars and putting off a job (waiting for his word in round 3), the full-screen tray and the crop drawer (made room for Scout and Autopilot; their scenes are still in `design_scenes.py`).

**Changed in the filmed copies only:** dollars and restaurant names; the walk's date and last week's reading (June 28, bullish); two seed lots entered so Today does not say "Seed short"; the set points, vent steps and walk reading the stand-in greenhouse starts from.

## Make it again
`film/`: `recorder.py` steps a page's clock 1/60 s at a time; `times.py` says when each line starts; `app_scenes.py` (map end today scout climate walk lever jobs) and `design_scenes.py` (walk2 cal count fore water) film the screens into `/tmp/film/clips`; `overlays.py` draws the words; `film.py film` puts it together (`film.py shots 5 12.4` for stills). Paths are fixed. `jobs` needs a second copy of the app at `/tmp/real2/site` with that branch's `css`, `js` and `index.html`; `js/built.js` has to be copied over too, or it opens a sample plan. The drawings are read from work trees under `/tmp/w`.

Sound and picture are joined in ElevenLabs, flow `zkXxgUoYABhTFWXLr5Qv`; the finished film is node `0RYMTXVnVEQnNdN4d2lb`, and running node `BfKkeIY6Bhs0Gb3r8wEh` ("Meet Scout, third cut, to share") gives a new download link that lasts about a day. `third-cut-no-sound.mp4` is the picture.

## Limits
- "Real footage" means the real app on his plan.
- No revenue, price, restaurant or order; no house or pool. The end says it is still being built and some readings are samples.

## Voices already recorded
Three scripts, two takes each, on flow `zkXxgUoYABhTFWXLr5Qv`; `takes.txt` has the start and end of every line in seconds. Nobody has heard them. The first line, "Morning, Scout. What've we got today?", is the approved audition take (Joseph `U2nM8I9lKD6dyLthI42u`). Still to record: "Thanks, Scout." and "Anytime. See you in the morning." can be reused from the second cut (`../second-cut/`).

The lines follow the walk's new look, so the filmed copy must show: this week Lush, stems 13, 14, 13, thrips in bed 2 by the door, last week Bullish so "Partly" is the honest answer to "did it work", then "Leave 5 on each new cluster, not 4".
