# Widgets for Today, round 1

December 23, 2026, late evening. **Drawn, not kept.** Design only: nothing in `js/`, `css/` or `worker/` changed.

## His words
- 10:10 pm: "I think an agent could also start designing additional widgets for the front page dashboard that would be relevant. eventually would be nice to add and remove widgets and move them around on that dashboard page."
- 10:11 pm: "remembering that clear useful data that generates actionable insight is our goal, no wordy explanations either". Every widget had to pass this: a figure, what it means against what he wants, one press that acts on it.
- Earlier, still ruling: "farmers have fat fingers"; "strip entires features off seamlessly"; a green key that commits settings (9:31 pm); Scout "super easy to silence" (10:02 pm); "something smoother for motion please". A figure alone got 1; figure, facts and what to do got 4.

## State and next
| | |
|---|---|
| **Done** | 19 widgets in up to three sizes; Today beside the list and the whole farm; phone; alarm, winter, a smaller farm, a new farm; arranging on laptop and phone; `press.html`, tried by mouse, finger and keys at 360, 390, 430 and 1707 wide (`check.py`, all passed, in Chrome only) |
| **Half done** | The three boards were looked at twice and mended; the last small mends (April map's edge, five seed pictures on one line, the winter set, the third way's width) were redrawn but only checked by the script, not by eye |
| **Next** | Look at the three boards once more at full size. Put them to him with the page to press. Then his word on the choices below |

**To run:** `python3 pic.py b1 1.1` (or `b2`, `b3`) draws a board; `python3 build.py` makes `press.html`; `python3 check.py [folder]` presses through it. The boards and the page come from the same files: `data.js` (figures), `widgets.js` (each widget), `page.js` (pages), `app.js` (pressing). `shell.css` and `shell.js` are copied from the six pages' round 4.

| File | Holds |
|---|---|
| `widgets.webp` | Every widget: its question, act, when quiet, whether the figures are ready |
| `today.webp` | Before and after, a picking day, the whole farm, three ways, phones, other farms |
| `arranging.webp` | Adding, moving, taking away, sets, phone, Scout, keys |
| `press.html` | The page to press |

## Open choices, with my recommendation
1. **Where they live.** (a) beside the day's list, (b) a page of widgets with the list as one of them, (c) both, one arrangement seen two ways. **Take c**, building a first. Cost: one more key, Whole farm. b costs Today its list: it gets one column of four.
2. **On the phone:** after the list, with one bar that says how many need him and goes there. **Take this** over a view of its own, whose switch pushes the work down 66 px.
3. **By the season:** the set changes by itself (Sowing January 18, Picking June, Winter November) until he arranges his own. **Yes.** The dates are my proposal.
4. **Which widgets he would never look at.** First to build of the new ones: Orders, Open beds, Running out, Seed to order, Tonight.

Not asked of him yet, but seen while drawing: on July 8 the page is full. If he finds it too much, start with four widgets in the column, not twelve.

## The nineteen
| Widget | Question | Act | Needs | Figures |
|---|---|---|---|---|
| Orders | Who gets what next, is it picked? | Mark picked, pack, answer a chef | Restaurants | Ready with Orders |
| Picking | What is behind, what first? | Record harvest | | Ready |
| Running out | Which crop stops, what closes the hole? | Plan a sowing | | Hole ready (`forecast.gaps`); last sowing day new |
| Seed to order | Which seed is missing on its day? | Order, or count | Seed | Ready (`seedlib`) |
| Open beds | Where next, what fits? | Plan a crop | | Ready (`succession.openings`) |
| Nursery room | Room for more trays? | Add trays | Nursery | Ready |
| Coming weeks | Which week is too heavy? | See what can move | | Ready |
| Where to go | Where does something need me? | Press a number | | "Needs you" on the Map is new |
| Houses | Is each where I want it? | Open doors, accept | Climate | Ready |
| Tonight | What do I shut? | Tick the doors | Climate | Houses ready; fields new |
| Weather | Does it change a job? | Move the job | | New: which job each weather stops |
| Water | What goes dry first? | Approve | Water | Ready |
| Feed tanks | Which runs out, when? | Fill | Water | Days left new |
| Autopilot | What waits for my yes? | Approve or leave | Water or Climate | Ready |
| From the walk | What is still open? | Mark done | Walk | Ready |
| Disease | Which has its weather? | Dry the leaves | Pests | Being built (#1206) |
| Sprayed | When can I go in, and pick? | Leave it off today | Pests | New: the spray log |
| Money | On plan, which crop is behind? | Open the crop, check a price | | Sales need QuickBooks |
| A year ago | What went wrong this day? | Put it on today's list | Climate | Record kept; finding the lesson new |

"Ready" was read from the code's functions, not run on his plan. Cut: gas tonight, light, loose ends (in the bar), Scout's offer, today's jobs (they are the page).

## Rules
- A widget with nothing to ask leaves; one line at the foot names it. Changes only when the page opens.
- An alarm stands above everything and is never a widget. A feature that is off has no widget, in Add either.
- A suggestion stands once: on its own widget if that is on the page, otherwise in Autopilot.
- Silencing Scout keeps the widgets and drops her offers and her line inside one.
- Two small ones pair; one left alone widens. A day with one list gives the farm two columns.
- Laptop and phone keep their own arrangement, saved with the account. Leaving with changes asks once.

## Build order
1. T2: the column as widgets from figures that are ready (Houses, Coming weeks, Picking, Seed to order, Open beds, Nursery room, From the walk, Water), fixed order.
2. T2: Whole farm; the phone's stack and its bar. 3. T3 (saved data, sync): arranging, sets, one record a device. 4. T3: last sowing day, tank days, weather by job, fields at night. 5. With their own features: Orders, Sprayed, Disease, Money's sales.

## Real and made up
- **His plan** (read December 23): jobs, forecast by week, seed, beds of three gardens (Hill, Front Field North and South), trays on May 3, July 8 and 9, projected revenue, 8 of 47 prices confirmed. Gaps and days were worked out from the saved tables, not by running the app's engine: his plan file is not here. Radish 21 days to first pick and 37 to clear is his April 15 sowing's; carrots 94 days, his Glow Stix.
- **His houses, 2026:** House B by the hour on April 12 (109° highest) and July 8 (94°); 49° and 34° outside on April 12; House A's wet hours.
- **Label figures:** Radiant, 4 hours and 1 day, from the pests page's sources.
- **Made up:** all orders and kitchens, what was picked and sold, what is late, water, tanks, the walk's finds, the spray, the rain and gusts, January's cold, April's house temperatures and all house settings, "heading for 100°".

## Not drawn
Dragging from Add into the column; the 3440 desktop; dark evening use; Safari; the pages the widgets open.

## Looked at outside farming
| Example | Took | Where |
|---|---|---|
| [Home Assistant, sections and grid](https://www.home-assistant.io/blog/2024/03/04/dashboard-chapter-1) (seen) | Even rows, a predictable order, others move out of the way | The grid; making room |
| [Apple, widget guidance](https://developer.apple.com/design/human-interface-guidelines/widgets.md) (read) | A larger size adds detail on the same question | Small, wide, tall |
| [Apple Fitness summary](https://www.iphoneincanada.ca/2025/01/02/customize-your-fitness-app-summary-tab/) (one still seen) | Edit at the foot, add, take away, done | Arrange at the foot |
| [Apple Weather widgets](https://9to5mac.com/2023/12/13/new-weather-widgets-iphone-ios-17-2/) (seen small) | One fact to a small one | Small |
| [Android widget quality](https://developer.android.com/design/ui/mobile/guides/widgets/widget_quality_guide?hl=en) (read) | Previews with the person's own content; 48 targets | Add |
| [Linear dashboards](https://linear.app/changelog/2025-07-24-dashboards) (page seen) and [advice](https://linear.app/blog/dashboards-best-practices) (read) | A figure beside what it is compared with | Every lead |
| [Stripe home](https://support.stripe.com/questions/dashboard-home-charts-overview) (read) | Edit, add, then one key applies | Save this arrangement |

Things, Notion Calendar, Arc, Apple Home, car clusters and newspapers were not looked at.
