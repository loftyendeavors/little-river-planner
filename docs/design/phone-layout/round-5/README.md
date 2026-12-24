# The planner on a phone, round 5: polish, with the walk in it (Dec 22, 2026)

A drawing for #1128, not a build. Nothing in the app changes until the owner says "keep it". Nothing here is sent to a greenhouse or a clock, and nothing is saved.

- `Phone-layout-round-5.html` (7.9 MB, not kept on `main`: make it with `build.py`, or take it from the branch `design/phone-layout-round-1`): open it on a phone or a computer (7.7 MB: the walk's pictures ride inside). On a phone the dark strip at the top belongs to the drawing: **Screens** lists every screen, **1 2 3** switches the three places for Monday's walk. It goes away while a house is walked.
- `Phone-layout-round-4-and-5.webp`: the three ways, round 4 beside round 5, and the finished walk's own pages beside this round's.
- `page.html`, `walk.css` and `walk.js` are the source. `walk-rules.js` and `walk-problems.js` are the finished walk's own files (round 7, 5:50 pm), byte for byte; `build.py` stops if they differ. `walk.js` is its page code with a new frame, a new way in and out, and one record with Today. Its questions, their order and what decides them are as they were.
- `build.py` makes the page, `test.py` presses every job by touch and counts it, `webkit.py` does the main ones in Safari's engine, `measure.py` holds it to `DESIGN.md`'s scale, `shot.py` and `board.py` make the picture (`board.py` needs pictures of the walk's round 7 page).

## The question: where Monday's walk stands on Today

| | 1, recommended | 2 | 3 |
|---|---|---|---|
| | **A card of its own,** under Urgent, a row for each house | **On the houses:** a Walk key under each temperature | **Among the house jobs:** two rows at the head of the jobs the walk gives |
| For | Says what each house will ask, how far a half-done one got, and what a finished one said | Shortest, 0.2 screens less | One card for all the work of the houses |
| Against | One card more | Can't say what is open or how far he got; the key stands right under the press that opens the climate | With three urgent jobs, House B's key is off the first screen |

Start is one press in all three. With three urgent jobs on an iPhone in Safari (390 x 664), the Walk keys end at 518 and 590 in way 1, 524 in way 2, 594 and 666 in way 3; the bar starts at 600.

## The size of what is pressed
**No new size.** The walk takes three heights round 4 already had: 72 for every answer and for Back and Next, 56 for the one optional line, 112 for "how much". Pictures to choose from and the places along a bed fill the room there is.

| At 390 x 664 | The walk, round 7 | Here |
|---|---|---|
| Answers | 64 | 72 |
| Stem sizes | 58 | 72 |
| Back and Next | 60 | 72 |
| The set point's − and + (round 4: 56) | | 72 |

12 between answers, 8 where five stand in a row, as in round 7. Day and night apart keep 56: three rows of them.
**Jumpy:** 124 answers pressed on the walk's pages at each of three phone sizes; nothing on the page moved but the words in it.
**Chosen is a tint with a ring,** not dark. Dark is only the one key that goes on (`DESIGN.md`: ink is never for "chosen").
**The bar goes away while a house is walked.** Left there, the plant's picture is 212 high in place of 276, and five more things to press stand right under Next. Close leaves, and Today carries on where he was. "The same with the bar left under it" is in the list of screens.

## What the walk finds, on Today
- One record. A job of last week ticked on Today is not asked on the walk; ticked on the walk, it is done on Today.
- This week's jobs stand in **Houses, by Sunday**. They carry no day, so they are not urgent on Monday.
- **Urgent by the same three rules.** Not ticked when the next Monday comes: "Late since Sunday". A walk not finished on its Monday is late from Tuesday: "Finish walking House B, left at Problems". More than three late fold to one line, walk or not. Holding up another job, or a deadline within two days, would count too; no walk drawn here has one.
- A walk's job opens its bed, as every job does.
- Other days: "3 at the lab" on the Weekly walk door at the foot of Today. It opens the samples and each house as the last walk left it. The last walk's word also stands on each house on Houses, and in the house.

## In presses, from the app's icon

| Job | Round 4 | Round 5 |
|---|---|---|
| Raise House A 4° and send it | 3 held, 7 pressed | 3, 7 |
| Tick a job; next bed | 1; 1 | 1; 1 |
| See a named bed | 3, or 1 from its job | 3, or 1 |
| Record a pick | 2 and the figure | 2 and the figure |
| Run a zone | 4 | 4 |
| Start walking a house | 1 (opened an empty page) | 1 |
| Walk House A, July 5, everything as it looks | | 11, or 10 with last week's job ticked on Today first |
| Walk House B, the same | | 7 |
| Carry on where he left off | | 1 |
| A problem found, a few plants in one spot | | 5 |
| Tick a job the walk gave | | 1 |
| A lab result, low | | 4 |

## Polished from round 4
- **Water** is drawn in this round's parts: flat keys, one dark key, headings in sentence case.
- **"Hold − or + to run"** stands under the set point until he has held one once.
- Not touched: the laptop's white Run keys. No answer from him yet.

## Taken out
- Today: ways 2 and 3 for urgent work. On a walk Monday, the Weekly walk door at the foot, because the walk has its own card.
- The walk: its first page (Today is it), its dark answers and dark move card, Scout's dark disc.
- Water: "a week, then To do", "here since Monday", "The rest checked against today's forecast: nothing to do", what the colours on the map mean, the word Layer. **Not redrawn, to decide:** House A's soil line through the week and its "less, a little" sign.

## Real, and example
Real: his plan as read Dec 22 and its jobs for those days (July 5: the two cabbages), what is in each house, December's houses and wind. **Example:** every walk reading, find, lab sample and last week's job (the finished walk's own made-up days), July's temperatures and set points, Water's figures. July's jobs come from the beds on the map, so sowings for the towers are not in them. Dec 22 has no walk: nothing is planted.

## Checked, and not
Pressed through by touch in Chrome at 390 x 664, 320 x 568 and 430 x 932, and in WebKit, Safari's engine, with House A walked from Today to its end: no script error, nothing off the side. Every size on the scale, the same nine size-and-weight pairs as round 4. **Not tried:** Safari on an iPhone, gloves, sun, the camera for photos. Hands free shows Scout's questions but does not listen, as in round 7.

## For the builds
The two walks must write one job, not two that agree (T3, saved records). `docs/design/phone-layout/PLAN.md` has the rounds ahead.
