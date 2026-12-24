# The planner on a phone, round 6: the next look, and one Today (Dec 23, 2026)

A drawing for #1128, not a build. **Not kept yet.** Nothing in the app changes until the owner says "keep it".

| File | What it is |
|---|---|
| `1-today.png` | Today on a full day and on a walk Monday, before and after; the two old drawings made one; the one open choice |
| `2-houses-harvest-more.png` | Houses, one house with a change waiting, Harvest with a pick being typed, More, the way into the map |
| `3-how-it-moves.png` | Six stills of a press: tick and fold, the page sliding in, the key that fills |
| `Phone-layout-round-6.html` | The page itself, one file of 2.9 MB, to press through on a phone. It opens on Today. For the branch, not for `main` |

`page.html` is the source, restyled from round 5's. The walk is round 5's own files, read from `../round-5/`. `build.py <round 5's html>` makes the page, `test.py` presses through it, `shot.py` pictures its screens, `moves.py` takes the stills, `board.py` draws the boards.

## His words
- Round 3: "this all looks excellent and just needs a good polish round"; work first on Today, most urgent at the top. Round 4: urgent work in "a card of its own"; run keys colored. Round 5: Monday's walk in a "card of its own".
- December 23, 7:50 pm, on trying round 5: "the whole phone interface is so dysfunctional it was impossible to test, though the new ones you've created is much improved but havent been able to use it". So this round is also a page that works in the hand.
- December 23, 8:01 pm: the phone's calendar bar is kept (`../../library/rating-board-3/round-3/cal4.webp`). Today here is that drawing: its dates, Week, one key for both arrows, work as headings that stay at the top, slim dates when scrolled, Done today at the end.

## One Today, and what gave way
Round 5's Today and the home page's fourth drawing (`../../library/home-page-4/`) are the same page and disagreed. The kept calendar bar settled most of it.

| | Stays | Gave way | Why |
|---|---|---|---|
| Top | The kept calendar bar | Home rule 5, the week behind the date | Kept by him after that rule was written |
| Urgent | Round 5's card with every urgent job | Home rule 2, one large orange job | His word of Dec 22, and nothing stands above the kept list. **Shown as the other way, for him to choose** |
| The jobs | A heading for each kind of work with its sum, a row a variety and garden | Round 5's Nursery and Field; the home page's Late, Today, Suggested | The kept list |
| Home rule 1, one act in one place is one job | Used when a kind has more than eight rows, as on May 3: a row a crop and garden | On other days a row is one variety | The kept list; May 3 would be 27 rows under one heading |
| Finishing | The ring | Word keys (Sown, Planted) | The kept list; one ring for every job |
| Home rule 2, five lines and "2 more" | | Every line shows | The heading already sums them, and nothing is hidden |
| Home rule 3, nothing said twice | Kept: a suggestion is on the dial only; the map is in the bar only | | |
| Home rule 4, a bar only for a crop that is behind | | Picking is one line on Today, its bars are on Harvest | Today is long enough |
| Houses | The dial with a suggestion; round 5's strip of three without | The home page's line a house | The strip says the same in a third of the height |
| Home rule 6, the bar | Round 5's bar, with the kept drawing's pale marker | | |

## What changed on the other pages
- **Houses:** outside first, with the one job it asks for (the same record as on Today); the temperature at 44; the dial laid flat as a bar; a suggestion is accepted there.
- **One house:** the dial (rated 5, twice) with − and + of 80 by 64; heat and vents share the keys; the old set point dashed, the new one green; the suggestion under his own keys. The change waits over the bar on every page.
- **Harvest:** the week's forecast in dollars and what is written down; the row being typed is tinted; Save over the keyboard goes on to the next crop. Three flowers that had a letter have photos now.
- **More:** the same eleven pages, each with what it holds; Find works on crops, gardens and pages.
- **Water, the walk, the bed card and the map** only take the colors and keys. Another drawing does the map.
- Ways 2 and 3 for the walk are gone.

## Outside farming: what was looked at
Pictures looked at on their own pages on December 23. None is copied here.

| Example | Taken | Where |
|---|---|---|
| [Uber Driver's offer card](https://apps.apple.com/us/app/uber-driver-drive-deliver/id1131342792) | One figure, the facts, one wide key whose fill is the time | The house's suggestion; the Send key that fills |
| [Toast Go's order screen](https://support.toasttab.com/en/article/New-POS-Experience-Ordering-Screens) | The key that sends is locked at the bottom while the list moves above | Save over the keyboard; the change that waits over the bar |
| [Google Home, Nest thermostat](https://9to5google.com/2024/08/15/google-home-app-nest-thermostat-controls-update/) | The dial leads, one pair of keys, plain rows of state under it | One house |
| [Things](https://apps.apple.com/us/app/things-3/id904237743) | Short groups under quiet headings, one kind of row | Today's list |
| [Epic Rover, nurses' lists](https://apps.apple.com/us/app/epic-rover/id583359867) | The round to tick at the left edge, name then dose and place | A job's row |
| [TaskRN](https://apps.apple.com/us/app/taskrn/id1485468760) | Overdue is counted apart from the rest. Its colored cards were left | Urgent |
| [Flighty](https://www.applaunchflow.com/inspiration/apps/flighty) | One line for each thing, state in color only when it is late | Rows; orange only for late |

Carrot, Tide Guide, airline crew and courier apps other than Uber's were not looked at.

## Real, and made up
**Real:** his plan's jobs, beds, counts, varieties and photos; $949, $4,135 and $5,288 a week, $101,934 the season, the pounds a week for each crop (`/home/claude/shared/kit/data.js`, read December 23); December 22's readings and wind.
**Made up:** which jobs are ticked or late; the dahlia tubers on hand; every temperature and the suggestion in May and July; the picks; the walk's finds; Water's figures and its "5 need you"; Crop data's 10 and the 4 loose ends are round 5's counts, not read again.
**Counted from the beds on the map:** other days' jobs, so sowings for the towers are missing there. May 11 has them.

## Tested
`test.py` in Chrome, by touch, at 390 x 664, 390 x 844, 430 x 932 and 360 x 640: 58 screens, no script error, nothing off the side or cut, nothing under 13 outside pictures, no key under 44 but the calendar's two arrows (39 wide, as kept; 31 on a 360 phone). Presses from the icon: tick a job 1; accept the suggestion 1; House A up 4° and sent 7; a pick 3 and the figure; start the walk 1.

**Not tested: Safari.** Its engine is not on this machine, so the keyboard strip (Save) and the sticky headings are unproven on an iPhone. Opened from the Files app an iPhone may only preview the page, with nothing to press; it has to open in Safari, from a link.

## Not drawn
- Putting off a job (its card waits for his word, `pd2.webp`). Today has no way to it yet.
- Slide to send for a large change; how large is his to say.
- An old reading shown as old, no signal, an order that is short.
- Pages that say "Drawn in a later round": Timeline, Successions, Forecast, Nursery, Seeds, Crop data, Orders, Loose ends, Farm and backup.
- Pulling from the left edge to go back. The Back key does it.

## Where the shared look did not fit
- The kept calendar bar has the page edge at 12, cards 8 apart and corners 18; the brief says 16, 8 to 12 and 20. The kept drawing was followed on every page.
- `DESIGN.md`'s scale has no 14, 16, 19 or 27; the kept drawing uses them, so this one does.
- Pressed is green with white letters, but the bar's marker is pale green with ink, as in the kept drawing.
