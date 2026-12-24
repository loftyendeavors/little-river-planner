# Scout shows you around, round 2 (December 23, 2026)

A drawing, not a build. **Not kept.** Issue #1296. Nothing in `js/`, `css/` or `worker/` changes. Round 1 is `../round-1/`; this round uses its page pictures (`pg/`) and lifted pages (`press/pages.json`).

| File | What it is |
|---|---|
| `tour-3-press-it.html` | The page to press, laptop and phone: the first five things, and "Plan beans every week" from start to end |
| `board-1.png`, `board-2.png` | How she leads (light, whole job, talking back, silence); every line, ten before and after, eight whole jobs |
| `lines.csv` | All 214 lines to record: stop, when, words, the word the light arrives on |
| `route.js`, `voice.js` | The one source of the stops, jobs, answers and light words |

## State and next
**Done:** the route (14 chapters, 61 stops), eight whole jobs written step by step, every line rewritten to be heard, the light compared, the voice's timing, talking back, the one silence key, both boards, the page to press.

**Half done**
- No voice yet. The page plays `sounds/<stop>.mp3` where it exists; until then each line has an estimated length.
- The page has no microphone. Press Scout's head and choose what you say. In the planner she listens by herself after each line.
- Only the beans job runs. The other seven, and thirteen chapters, are words.
- Lines said after the page answers exist for the first chapter only.
- "Find in half a second" was not timed on people. The color-blind picture is a computed filter, not a person.
- The pictures on board 2 have the old order of the bar ("Growing"); the page to press has the new one.

**What follows:** his word on `lines.csv`, then record them in her voice, "Mary - Warm & Engaging" (ElevenLabs), as `sounds/<stop>.mp3`. Then his "keep it", then the build.

**How to run**
- `node check.js` (words, lengths, parts), `node lines.js` (writes `lines.csv`)
- `cd press && python3 build.py` (the page), `python3 test.py [folder] [-q]` (walks it by mouse, touch, keyboard, Next, reduced motion). Last whole run: 349 held, 0 did not; after lighting the two beds as one, the short run: 172 held, 0 did not.
- `python3 pic.py board-1 1.25`. It writes a scratch page in `/tmp/tour/`, so make that folder first. Frames in `fr/` are pictures from the test.
- `press/lift-*.py` read other drawings from copies in `/tmp/tour/src/<branch part>/`; not needed again unless those drawings change.

## His words tonight
- 9:37 pm: "the tour of the app happens in the app with scout guiding live through all features"
- 10:02 pm: "scout can be annoying so needs to be super easy to silence"
- 10:08 pm: "tour looks nice but what about just highlighting the area instead of frosting the background, what if larger tasks must be demonstrated. I like the animation and concept a lot. just needs refinement and better more direct and natural language choices but awesome job on tour 3"
- 10:09 pm: "the frosting is ok, just wondering if its best choice"
- 10:15 pm: "scout needs to talk to you during this tour of course"

## What is recommended
1. **Full color, always.** The light closes in on the thing as she names it: he finds it by its movement and still sees where it sits. Frost is quicker for one tiny key but hides the page being learned. The page has a "Light" key to try all three.
2. **He presses, she follows;** Next does it for him. Pressing elsewhere works: the light waits on the way back.
3. **Quiet** stands beside her head everywhere. One press stops voice, offers and lines, mid-word, until pressed again. Kept with the farm, so on every device. Alarms still sound. On the phone's Today it takes room: a long day name has to be shortened.

## How it stays true
- A stop or step is data: page, control, press or look, words, what must be true after it. Controls carry `data-tour="forecast.gap"`; the tour finds them by that name and presses them through the page's own handler.
- One check runs every stop and job on the made-up farm, on a laptop and a phone: the control is there, not covered, the thing that must be true is true, and the plan's content key is the same before and after. A page that loses a control fails it and names the stop.
- The copy has no way out: the store's writer, the sync service, the houses, clocks and kitchen links get stand-ins that refuse.
- Feature off: its chapters, stops and jobs leave (`needs`). With everything off, 7 chapters and 28 stops are left. A new feature adds its stop in the same pull request.

| Order | Build | Tier | Files |
|---|---|---|---|
| 1 | The practice copy and its stand-ins | T3 (touches the store) | `js/store.js`, `js/sync.js`, new `js/practice.js` |
| 2 | Light, bar, Quiet, first five things | T2 | new `js/tour.js`, `js/tourroute.js`, `js/riverbar.js`, `css/app.css` |
| 3 | Voice files and listening | T2 | `js/scoutvoice.js`, `sounds/` |
| 4 | Chapters, with each page's own redesign | T2 | `js/tourroute.js` |
| 5 | Whole jobs, beans first | T2 | the same |

## Real and made up
Real: crops, beds, dates, pounds, the two bean sowings (the planner's own solver, Successions round 9), the forecast after them. Made up: ticks, kitchens, house readings, the 84 lb. The beans card on Forecast and the phone's "Weeks with nothing to pick" were drawn for this and belong to no kept page.

## Looked at outside farming
| Example | Taken |
|---|---|
| [Superhuman's onboarding](https://review.firstround.com/superhuman-onboarding-playbook/) | A safe practice copy; Undo is taught right after the act; few things first |
| [Portal's developer commentary](https://theportalwiki.com/wiki/Portal_developer_commentary) | One idea at a time; it goes on when he has done it |
| [World 1-1](https://en.wikipedia.org/wiki/World_1-1) | A wrong press costs little |
| [Linear's onboarding](https://supademo.com/user-flow-examples/linear) | Doing in place of a tour of tooltips |
| [Duolingo's first lesson](https://screensdesign.com/articles/duolingo-onboarding-design/) | Practice before explanation |
| [Flight Simulator's lessons](https://flight.wiki.gg/wiki/Microsoft_Flight_Simulator_(2020)/Flight_Training) | Voice, a lit instrument, short lessons (read, not seen) |
| [Bloomberg Connects](https://ixd.prattsi.org/2025/02/design-critique-bloomberg-connect/) | Any stop, any day |
