# Movement, round 1 (December 23, 2026)

A drawing, not a build. **Not kept yet.** Nothing in `js/` or `css/` changes until he says keep it.

His words, 8:35 pm: "assign and agent to apply intelligent motion and animation throughout the app PC and mobile". 8:36 pm: "remember for mobile, farmers have fat fingers". Before: movement for show is "useless"; tick and fold, pages that slide, a marker that follows the press and a key that shows its own progress got 5; swipe, hold and flick are "too much work and dexterity required".

| File | What it is |
|---|---|
| `motion-1-press-it.html` | Ten moments that work, by mouse or finger. On a laptop it shows the laptop, with a key for the phone; on a phone it is the phone. "Movement off" is what he gets with reduce motion on. "Slower" is five times slower |
| `motion-2-film.mp4` | The same page as a film, 70 seconds, no sound |
| `motion-3-rules.png` | The rules, and stills |

## The rules
| Length | For | Pace |
|---|---|---|
| 120 ms | A press (the key gives 3%), a tick's circle, a thing that leaves | starts fast, settles: `cubic-bezier(.22,.9,.3,1)`, today's `--ease` |
| 240 ms | Something arrives (from 8 px below, 16 from the side, 24 for a laptop page); a marker goes to the finger; the tick is drawn | the same |
| 300 ms | A phone page, a sheet, rows that fold | the same |
| 400 ms | Something travels over a picture: map, timeline, a bar, a crop, the dial | starts and stops softly: `cubic-bezier(.45,.05,.15,1)` |

1. **It has a job, or it is still:** where a thing came from or went, what changed, what is being sent, what needs him.
2. **Never moves:** a number he is reading (it changes at once; its box turns pale green and clears in 0.8 s); a key under his finger; a list while he presses in it (it waits 0.9 s after the last press, and while a finger is down. Today the planner waits 0.48 s).
3. **He never waits.** The plan and the page are already in their new state when the movement starts. A press in the middle of one is taken by the thing he touched, and movement turns round from where it is. What arrives takes no press until it has landed, so nothing slides in under a finger.
4. **Only `transform` and `opacity`**, except the tick's line and Scout's ring, which are drawn: 26 and 76 px, too small to cost a frame. No heights, no blur.
5. **Two loops only:** Scout listening, and a change on its way to a house. The climate picture keeps its weather, fans and heaters (his word, December 16).
6. **Reduce motion on: nothing moves.** Every movement has words or a state that says the same.
7. **No movement depends on a feature being on** (his word, 9:14 pm). A marker goes to where the pressed key really stands, a page comes from the side its key is on, and what is left closes up at once: a bar without Houses moves the same. The two breathing signs go with Scout and with the houses and water. (In this page the phone's bar still counts its five keys; the build measures them.)
8. **Nothing needs a drag, a swipe or a hold.** Keys used from the keyboard: none for what is repeated (search, arrows in a list).

## Every page
"Has it" = the planner does this today and keeps it, on the lengths above. **P** = in the page to press.

| Where | What moves, and why | Length | |
|---|---|---|---|
| **Map** | Closing in, and Fit farm: the ground pressed is held, the close picture comes up over the far one | 400 | has a 280 glide; P |
| | A bed pressed: the ring goes from the last bed to this one, the card comes in from the side. Another bed: the card's words change in place, no movement | 240 | P |
| | Planting: the photo goes from the library into the bed; Undo opens the bed again | 400, 240 | P |
| | Move and trade: the two crops pass each other, before he agrees. Cancel sends them back | 400 | P |
| | Open ground: what is planted steps back, the numbers come up in order | 240 | P |
| | Playing the season: a week every 0.38 s as now, each bed's color fades to the next. Names don't move | 240 | not shown |
| | Wheel, pinch, dragging the map | follows the hand | has it |
| **Timeline** | Days, Weeks, Months: the season opens round today, or round the planting that is open. Bars first, names when they land | 400 | today it jumps; P |
| | A planting pressed: its nursery time draws back from the bed day, the dates open under it | 240 | P |
| | Put off: the bar, its name and its outline slide; the dates say the new days at once | 400 | P |
| | Scrolling, folding a garden | none for the scroll; 300 to fold | not shown |
| **Successions** | One box changed: bars grow from their foot, sowings slide to their new week, a new bed's row opens, the boxes that answered turn pale green | 400, 300 | P |
| | Pointing at a bed to try it | none: it shows and goes at once | not shown |
| **Forecast** | An empty stretch pressed: the card opens from it, its weeks come in left to right | 240 | P |
| | The other suggestion: the figures change in place | none | P |
| | Into Successions and back: the crop's photo goes with him. Added: dashed weeks turn solid | 400, 240 | P |
| **Calendar bar** | Phone: the dates grow slim as the list is scrolled | follows the finger | P |
| | Another day or week: the marker goes there, the list comes from that side | 240 | P |
| **Tasks, Today** | A tick is drawn; finished rows fold together; Undo opens one in its place | 240, 300 | has most of it, by height; P |
| | The last job of a day: "Done" stands there | none | the bouncing tick goes |
| **Putting off** | Phone: a sheet from below. Laptop: a card beside the list. The bar slides from the plan; the job goes to its new date | 300, 400 | P |
| **Nursery** | A tray filling: pressing the last row sown fills to there, row by row downward, 240 in all | 240 | not shown |
| | Benches when the week changes: trays fade to the next week | 240 | not shown |
| **Seeds** | A count: the level in the packet goes to what he said or typed. The figure changes at once | 400 | not shown |
| **Crop data** | The drawer: a crop's row stays, its drawer comes from the side; the next crop changes in place | 240 | has most of it |
| **Bed card** | Phone: rises as a sheet, its photo comes from the bed. Closed: goes down, and the bed keeps its ring half a second. Its rows open in place | 300 | P |
| **Pests** | A threat's rise is a chart that stands still. A find saved goes to its place on the house map | 400 | not shown |
| **Houses** | Autopilot suggests, he approves, the key fills by thirds: sent, the house has it, read back. Only then does the ring go to the new degree. No answer: the key empties, says so, and Try again stands there | as long as it takes; ring 400 | P |
| | − and + | the green mark goes to the degree, 240; the figure at once | P |
| | Temperatures that come in by themselves | none | |
| **Water** | Approve, run, stop: the same key and the same three words. A zone that is running shows its minutes as a bar that grows with the water | as long as it takes | not shown |
| **Scout** | Her bar rises. Her ring moves with her voice (green), breathes while she listens (blue), fills a job at a time | 300, 400 | P, her voice is imitated |
| **Saving** | "Saving", then "Saved", in one place of one width. Trouble stays until he has seen it | none | P |
| **Between pages** | Phone: the page slides from the side it lies on, the marker goes to the finger. Laptop: 24 px and the marker | 300; 240 | P |
| **Loading** | Under 0.3 s nothing. After that the page's own frame stands still with one word. No shimmer | none | not shown |
| **Empty pages** | None. The one key on them is enough | none | |

**Goes from today's planner** (`css/app.css`): the endless red pulse on a likely leak (`lkp`), the 0.9 s orange flash (`wait-flash`), the bouncing tick at the end of a day (`tk-pop`), the 8 s fade behind "Saved" (`insp-said`). The rules for a page change (`::view-transition`, section 8) are never used: no script starts one. They go, or the page change starts using them.

## What the build would need
| Order | Page | Tier | Files |
|---|---|---|---|
| 1 | The four lengths, the second pace, one helper for every movement and one for a press; what goes | T2 | `css/app.css`, a new `js/motion.js`, `tools/scale.mjs`, `DESIGN.md` |
| 2 | Today and Tasks: fold without heights, 0.9 s, Undo in place, calendar bar | T2 | `js/sowview.js`, `css/app.css` |
| 3 | Pages and bar, phone and laptop; Saved | T2; T3 if `js/store.js` or `js/sync.js` is touched | `js/main.js`, `css/app.css` |
| 4 | Timeline's scale, dates and bar | T2 | `js/timeline.js` |
| 5 | Map: closing in, ring, crop into a bed, trade | T2 | `js/map.js`, `js/card.js`, `js/drag.js` |
| 6 | Putting off | T2 for the card; the save's checks stay as they are | `js/sowview.js`, `js/card.js` |
| 7 | Send, for climate and water | T2 on the screen. Nothing in what is sent changes | `js/climateset.js`, `js/clockview.js` |
| 8 | Forecast and Successions | T3 for Forecast (`js/forecast.js` works out the figures too); T2 for Successions' screen | `js/forecast.js`, `js/successions.js` |
| 9 | Scout | with #1259 and #1256 | `js/scoutday.js`, `js/riverbar.js` |

Each goes in with its page's own redesign where one is coming, not as a wave of its own.

## Outside farming: what was looked at
| Example | Taken | Where |
|---|---|---|
| [Family, "Family Values"](https://benji.org/family-values) | The side you press is the side it comes from; a thing on both screens is never drawn twice; the "on its way" sign goes to where he will look for it | Pages, the photo that goes along, the key |
| [Emil Kowalski, on not animating](https://emilkowal.ski/ui/you-dont-need-animations) and [great animations](https://emilkowal.ski/ui/great-animations) | The oftener, the less; under 0.3 s; nothing for the keyboard; can be turned round | Rules 1, 3, 4, 8 |
| [Apple, Motion](https://developer.apple.com/design/human-interface-guidelines/motion) | Never the only way a thing is said; let people cut it short | Rules 3 and 6 |
| [Rauno Freiberg, invisible details](https://rauno.me/craft/interaction-design) | Where a thing appears says where it belongs | Sheets, cards, the crop |
| [Material's motion notes](https://github.com/material-components/material-components-android/blob/master/docs/theming/Motion.md) | Length goes by distance: small, part of the screen, all of it | The table of lengths |
| [60fps, shared element](https://60fps.design/shots/filter/shared-element) (Peaks, Plasma) | Seen as stills: the card that grows into its page. Their dark glow was left | Closing in |
| [MacStories on Things 3](https://www.macstories.net/reviews/things-3-beauty-and-delight-in-a-task-manager/) | The job pressed becomes the card, the rest steps back | A job's sheet |
| [Apple on Flighty](https://developer.apple.com/news/?id=970ncww4) | Text only: as plain as an airport board | Rows and figures stand still |

Read, not watched: most of these are pages; no clip was played through. Linear, Arc and Duolingo were not opened. A map-zoom example behind a browser check was left.

The Map here is the drawing of 8 pm; its second round on the phone (`map-r2`, 9:15 pm: "looks nice good work so far") came after. The movements are the same on it.

## Real, and made up
**Real:** the week of April 12, the radish and its onions, beds, crops, colors, photos, forecast weeks, the bean suggestion and its three and four beds (worked out by the planner's own solver in the Successions drawing), where carrots fit on July 8, Mocha's $387 and 111 lb.
**Made up:** House A's temperatures and suggestion, the times of sending and reading back, Scout's timing, that the carrots or the trade are done. Trading Mocha and Darkstar is said to change no date because both go in on May 1; the planner was not asked.
**Not from the planner:** for days other than April 22 the put-off card leaves the pounds out.
**Works only here:** Bush bean's gap on Forecast, Carrots in the library, Mocha and Darkstar for moving, Donato for putting off.

## Tested
`src/test.py` in Chrome: by mouse at 1707 x 842, by touch at 390 x 844, 390 x 664 and 430 x 932, and with reduce motion on both: 98 checks held, no script error, nothing asked from outside, presses in the middle of a fold, a zoom, a trade and a page change all taken, nothing but the allowed properties moved, targets measured. Frames: at 390 with the processor slowed four times, every movement ran at 60 a second; the first opening of the map dropped two. On the laptop size, not slowed, four of ten movements dropped one frame. This machine draws without a graphics card, so a real phone still has to be measured. **Not tested: an iPhone, Safari, a glove.**

## Where the shared rules did not fit
- Seven dates across a 390 phone are 50 wide with 4 between, and the put-off calendar's 48, with 4 between: 48 and 8 don't both fit seven times. A wrong date costs one more press.
- The two arrows beside Week were one key in the kept calendar bar. They are two now, 20 apart, because they do opposite things.
- On a 360 wide phone the day's name is cut.

`src/build.py` makes the page from the shared kit, the Map drawing (`design/map-board-4`) and the Successions drawing, read from their own worktrees; the finished page holds all of it. `src/film.py` steps the page's own clock (on this machine ffmpeg was made to run at its fast setting), `src/board.py` draws the board.
