# Water: 50 small windows, 10 cards after

December 25, 2026. A list only: nothing drawn, nothing built, no app file changed. Read in the code of `/home/claude/little-river-planner`, not pressed through in the app. Line numbers are where the window is opened, in `js/`.

**Now 50. 11 go, 29 join, 10 stay.** Of the 10 cards, 4 are drawn and kept already (Soil meter, Mark a soil meter, A zone on the clock, Pause a clock). **Six are left to draw.**

The brief said about 34. `waterview.js` has 43 window calls, and 7 more open from Clocks, the clock’s page, the meters and the Dosatrons. `watercharts.js`, `feedview.js` and `walkwater.js` open none. One call with two titles (Count shelf, Receive delivery) counts once; the clock’s one phone window with two contents counts twice.

## The cards

| Card | Asks | Takes in | Opens from | Drawn |
|---|---|---|---|---|
| **What a garden got** | What water and fertilizer went on here this season? | 6: (garden name), e.g. Front Field South; Season plan · (garden); Season fertility · (garden) · (year); (garden) · (zone); Review run evidence / stock reports / application reports; Check duplicate station runs | The garden’s name on Water; the bed on the Map | No |
| **Write down a watering** | Which garden did you water, and how much? | 1: Record watering | What a garden got; the phone’s Today; a garden with no valve on This week | No |
| **Fertilizer on the shelf** | How much is left, and did you buy, count or spread some? | 6: Fertilizers; Fertilizer product; Count shelf · (product) and Receive delivery · (product); Stock history · (product); Plan fertilizer order · (year); Record field application · (garden) | Recipes and stock, on Feed; Nursery supplies | No |
| **Tests** | What did the lab or your meter say? | 4: Add lab test / Edit lab test; Record check · (crop) / Edit check · (crop); Checks · (crop); Edit target · (crop) / Add crop target | What a garden got; the walk’s lab page | No |
| **Set up a zone** | Which beds, which clock, which tape? | 8: Irrigation zone · (garden); Drip tape · (garden); Tape, regulators and injectors; Other drip tape / pressure regulators / injectors; Work past waterings again · (garden); Use the typed flow again · (garden); (clock) · Station (n); (clock) · Station (n) (link to a zone) | Set up, on Watering clocks; Equipment | No |
| **Place a soil meter** | Which bed is this meter in, and how deep? | 4: Place soil probe · (garden); Move soil probe; End probe placement; Relink probe channel | Equipment; Soil meter | No |
| **Soil meter** | How wet is this bed, and how has it been? | 3: (bed) · channel (n), the meter card; Probe history · (garden); Ecowitt soil readings · (garden) | Meters, on a zone’s card in This week | Kept |
| **Mark a soil meter** | Is this bed full now, or ready for water? | 1: (bed): its scale | Soil meter; the March To do | Kept |
| **A zone on the clock** | Run it now, stop it or pause it? | 1: Zone panel on the clock | The clock’s name on Watering clocks | Kept |
| **Pause a clock** | Skip watering for how long? | 1: Suspend · (clock or zone) | The clock’s page | Kept |

Four more windows join something that is no small card: **Floor · (garden)** joins the garden’s settings on the Map; **Start watering · (zone)** joins the Watering clocks page; **Controller runs** joins the Watering clocks page; **(Dosatron): what to weigh in** joins the Feed page. `list.json` has no field for these, so its cards hold 35 windows, not 39.

The "Opens from" column is my proposal. Only Recipes and stock, Set up, Meters and the clock’s name stand in kept drawings.

## Every window

| # | Window | Code | How he gets there | What he does | What it saves | Verdict | Why |
|---|---|---|---|---|---|---|---|
| 1 | (garden name), e.g. Front Field South | `waterview.js:1717` | Garden name or Garden details, on Fertility and Irrigation; Water and feed history… on the bed panel and bed card of the Map | Reads water, fertilizer and tests; opens most of the others | Nothing itself | **Stays**: What a garden got | Cut down to a list of what went on, by date, with the season totals over it. Its Setup part moves to Set up a zone |
| 2 | Season plan · (garden) | `waterview.js:1977` | Garden card, View full season | Reads the same season again, larger | Nothing | Joins What a garden got | Second telling of the garden card. Its nutrient table and pounds an acre stand under the list |
| 3 | Season fertility · (garden) · (year) | `waterview.js:1670` | Season targets, on Fertility, the garden card and Set up (garden) | Types N, P₂O₅, K₂O in lb an acre, and floor or bed tops | Setting: season targets. **Only place** | Joins What a garden got | One line at the totals: goal, press to change. See question 2 |
| 4 | (garden) · (zone) | `waterview.js:2020` | A run in the Today chart or its run list, Irrigation | Reads one run; can take it back or attach a meter figure | Nothing itself | Joins What a garden got | The row opens in place |
| 5 | Review run evidence / stock reports / application reports | `waterview.js:1358` | Review reports, on any entry with two reports | Chooses which figures stand, or counts them as two jobs | Record: his decision. **Only place** | Joins What a garden got | A question in the row itself: Two entries disagree. Which is right? For deliveries and counts, the same question in the shelf row; for a tank fill two gardens share, on Feed |
| 6 | Check duplicate station runs | `waterview.js:1339` | Review reports, when two runs name one station and start | Takes the extra run back | Record: the run is taken back | Joins What a garden got | Asks the same as the one above, in other words |
| 7 | Record watering | `waterview.js:1271` | Record watering on Irrigation, Fertility and the phone; Record run on a zone | Garden, zone, gallons or minutes, start, feed used | Record: a watering by hand. **Only place** | **Stays**: Write down a watering | Needed for the five gardens with no valve. First view: garden, minutes or gallons, when. Feed fills itself from the Dosatron; planned minutes and evidence are not asked; status stays only as interrupted or skipped, one press away |
| 8 | Watering recorded | `waterview.js:1300` | By itself after saving a watering older than the season on screen | Reads what he just typed | Nothing | **Goes** | The short message at the bottom already says it, with Undo |
| 9 | Attach Hunter meter reading | `waterview.js:595` | Attach Hunter meter reading, in a run’s row | Types one run’s gallons from Hydrawise | Record: a second report on the run | **Goes** | Metered gallons are asked in Record watering, and the same start joins them to the same run. No clock has a flow meter today; with one, the clock page reads the gallons (round 23) |
| 10 | Take back (run, refill or spreading)? | `waterview.js:1377` | Take back entry, in any history row | Confirms | Record: the entry is taken back | **Goes** | The key saves at once and Undo puts it back. The key stays in the row |
| 11 | Take back (run)? | `waterview.js:1341` | Take back this run, inside Check duplicate station runs | Confirms | Record: the entry is taken back | **Goes** | Same: key, then Undo |
| 12 | Run evidence to review | `waterview.js:1779` | Review run evidence, Irrigation, when more than one run waits | Picks which run to review | Nothing | **Goes** | Only a list on the way to another window. Rows that disagree stand on top in the garden’s list |
| 13 | Fertilizers | `waterview.js:154` | Fertilizers, on Feed, Fertility and Nursery supplies; Add a fertilizer… in Dosatron set-up | Reads the products and their labels | Nothing itself | **Stays**: Fertilizer on the shelf | Becomes the shelf: one row a product with pounds left. It takes the place of the Fertilizer supplies block on Nursery’s Supplies tab too, or the same shelf stands twice |
| 14 | Fertilizer product | `waterview.js:119` | Add product or Edit product; also by itself when he records spreading with no product saved | Name, bag weight, N, P₂O₅, K₂O | Setting: the product. **Only place** | Joins Fertilizer on the shelf | A row’s Edit, and Add at the foot |
| 15 | Count shelf · (product) and Receive delivery · (product) | `waterview.js:173` | Stock history, its two keys. One window with two titles | Bags and loose pounds; for a delivery also when and the invoice line | Record: a count or a delivery. **Only place** | Joins Fertilizer on the shelf | Two keys in the product’s row: Bought, Counted |
| 16 | Stock history · (product) | `waterview.js:195` | Stock history, in the Fertilizer supplies block | Reads every movement | Nothing itself | Joins Fertilizer on the shelf | What opens under the product’s row |
| 17 | Take back (count, delivery, refill or spreading)? | `waterview.js:209` | Take back entry, in stock history | Confirms | Record: the entry is taken back | **Goes** | Same: key, then Undo |
| 18 | Plan fertilizer order · (year) | `waterview.js:261` | Plan fertilizer order, in the supplies block | Types fills to come, field pounds and spare; downloads a list | Nothing. A file to download | Joins Fertilizer on the shelf | Kept Feed drawing already says what to bring and has Plan it. Here one line, To buy, with fills to come and the download behind it |
| 19 | Record field application · (garden) | `waterview.js:1678` | Record field application, on Fertility, Season and the garden card | Product, pounds, when, beds | Record: a spreading. **Only place** | Joins Fertilizer on the shelf | The third key in the product’s row: Spread. Also opens from What a garden got, with the garden filled in |
| 20 | Add lab test / Edit lab test | `waterview.js:2626` | Add lab test, on Fertility’s Lab tests, the garden card and Set up (garden); Edit in a row | Kind, date, lab, garden, beds, each reading; or pastes them | Record: a lab test. **Only place** | **Stays**: Tests | Uses the kept page for one lab result (Dec 22). Paste a sheet stays behind one press |
| 21 | Record check · (crop) / Edit check · (crop) | `waterview.js:2980` | Fertility, the planting table; Add check in the list below | Date, kind, root zone EC | Record: an EC reading. **Only place** | Joins Tests | A kind of test: EC I read myself. The EC and pH after a fill belong to Feed (#1208), not here |
| 22 | Checks · (crop) | `waterview.js:3023` | Checks, in the planting table | Reads that planting’s readings; edits or removes | Nothing itself; Remove saves at once | Joins Tests | The same list, for one crop |
| 23 | Edit target · (crop) / Add crop target | `waterview.js:3098` | Fertility, the planting table and Crop fertility targets | EC range for feed and root zone, and how it is judged | Setting: the crop’s range. **Only place to change it**; most crops start with one. The climate and feed rules read it | Joins Tests | The good range beside a reading, press to change |
| 24 | Irrigation zone · (garden) | `waterview.js:129` | Add zone or Edit zone, on Irrigation and the garden card; Add irrigation zone in Set up (garden) | Name, flow, tape, clock, station, beds | Setting: the zone. **Only place**, except the station | **Stays**: Set up a zone | Name, which beds, which clock and station, water a minute, longest run |
| 25 | Drip tape · (garden) | `waterview.js:1476` | Choose tape or Change tape, garden card | Tape, regulator, injector, pressure, catch test | Setting: the garden’s tape; past runs worked out again. **Only place** | Joins Set up a zone | Zone setup asks for tape flow too, so flow is asked three ways today. One question: which tape. Say plainly that it is for the whole garden |
| 26 | Tape, regulators and injectors | `waterview.js:1419` | Tape, regulators and injectors, on Irrigation and Fertility | Reads makers’ figures; picks the farm’s usual one | Setting: the farm’s usual tape and parts. **Only place** | Joins Set up a zone | The tape list itself, with Use for the whole farm |
| 27 | Other drip tape / pressure regulators / injectors | `waterview.js:1409` | Other…, in the two above | Types a maker’s figures | Setting: one more part. **Only place** | Joins Set up a zone | Other, at the foot of the list |
| 28 | Work past waterings again · (garden) | `waterview.js:1502` | Same words, garden card, after a tape is chosen | Reads before and after, confirms | Record: gallons of past runs change. **Only place after a line count or date is mended** | Joins Set up a zone | One yes or no, shown only when past gallons would change: Fix past waterings too? |
| 29 | Use the typed flow again · (garden) | `waterview.js:1512` | Same words, garden card, only when the saved tape is gone or old tape flows remain | Confirms | Setting: tape cleared; past runs go back | Joins Set up a zone | Already a section of Drip tape (1482). One choice in the tape list: No tape, I type the flow |
| 30 | (clock) · Station (n) | `waterview.js:2165` | Station…, Irrigation’s Controllers board | Picks the zone; pauses or resumes the station | Setting: the link. Pause and resume are sent to the clock | Joins Set up a zone | Its two halves are both made twice: the link below, the pause on the clock’s own page |
| 31 | (clock) · Station (n) (link to a zone) | `clocksview.js:1022` | Link zone, Change zone or Fix clash, Clocks | Picks the zone | Setting: the link | Joins Set up a zone | Same answer as the one above and as the clock line in zone setup |
| 32 | Set up (garden) | `waterview.js:1840` | Set up, in Your gardens on Irrigation and Fertility | Picks one of four windows | Nothing | **Goes** | Only a menu. Each of its four keys has its own place |
| 33 | Floor · (garden) | `waterview.js:1697` | Set floor size or Edit floor size, garden card | Width and length of the whole floor | Setting: the garden’s measured floor. **Only place** | Joins the garden’s settings on the Map | A garden’s own settings on the Map (his word, Dec 24, 8:31 pm). It is a size, not water |
| 34 | Place soil probe · (garden) | `waterview.js:774` | Place probe, Irrigation | Meter, bed, zone, depth, distance from tape, when | Record: where the meter is. **Only place** | **Stays**: Place a soil meter | On Equipment’s kept drawing for placing things: press the bed. First view: which meter, which bed, how deep. The zone follows from the bed and is asked only where two serve it |
| 35 | Move soil probe | `waterview.js:820` | Move probe, in the garden’s probe list | New bed, depth, when | Record: a new place. **Only place** | Joins Place a soil meter | Same questions as placing, with the meter known |
| 36 | End probe placement | `waterview.js:845` | End placement, same list | When it came out | Record: end of the place. **Only place** | Joins Place a soil meter | One key: Took it out |
| 37 | Relink probe channel | `waterview.js:877` | Relink channel, same list | New meter on an old channel, bed, depth, when | Record: a fresh history. **Only place** | Joins Place a soil meter | One key: A new meter on this channel. It must still start a new history |
| 38 | Remove probe placement? | `waterview.js:751` | Remove placement, same list | Confirms | Record: the place is removed | **Goes** | Key, then Undo |
| 39 | (bed) · channel (n), the meter card | `meterview.js:1944` | Meter card, Irrigation; press on the meters’ To do | Reads moisture, EC, temperature and history | Nothing itself | **Stays**: Soil meter | Kept Dec 19. Opens from Meters on This week’s zone card |
| 40 | Probe history · (garden) | `waterview.js:1009` | Reading history, Irrigation | Reads every reading; removes one | Nothing itself | Joins Soil meter | The card has the history as a chart. Pressing a bad point removes it, or removal has no home |
| 41 | Ecowitt soil readings · (garden) | `waterview.js:705` | Read soil probes, Irrigation | Loads a file, picks the channel, saves it to the garden | Record: soil readings. **The only way a reading gets into the plan today** | Joins Soil meter | Can’t go yet: the soil collector exists, but no screen reads it. Bring in a file, one press away. Goes the day the planner reads the meters itself |
| 42 | Remove this reading? | `waterview.js:1010` | Remove reading, in Probe history | Confirms | Record: the reading is removed | **Goes** | Key, then Undo |
| 43 | Remove daily summary? | `waterview.js:628` | Remove summary, under Daily soil summaries, Irrigation | Confirms | Record: the day is removed | **Goes** | Key, then Undo |
| 44 | (bed): its scale | `meterview.js:1965` | Meter scale, on the meter card | Marks full and refill point | Setting: the two marks. Also on the March To do | **Stays**: Mark a soil meter | Kept Dec 19 |
| 45 | Start watering · (zone) | `waterview.js:2142` | Start…, Irrigation | Minutes, then Start | Sent to the clock. No record here | Joins the Watering clocks page | Water in the zone’s row does this in place (#1377). It takes up to 240 min today and never looks at the zone’s longest run; the row must |
| 46 | Controller runs | `waterview.js:2184` | Review and add, Irrigation | Adds the clocks’ runs to the records | Record: waterings | **Goes** | The same window is on Clocks, below. First carry over two things: gallons from the tape, and starts never seen running |
| 47 | Controller runs | `clocksview.js:1063` | Review and add, Clocks | Adds the clocks’ runs to the records | Record: waterings. **Needed for as long as it isn’t automatic** | Joins the Watering clocks page | One line on Clocks: 14 runs to add, Add. See question 1 |
| 48 | Zone panel on the clock | `clockview.js:116, 425` | A zone on the clock’s own page. Side panel on the laptop, window on the phone | Run now with minutes, Stop, Pause, reads its facts | Sent to the clock | **Stays**: A zone on the clock | Kept Dec 19 and again in #1377 |
| 49 | Suspend · (clock or zone) | `clockview.js:116, 666` | Suspend… on the clock’s own page. Panel or window, as above | 1 day, 2 days, 1 week or a date | Sent to the clock | **Stays**: Pause a clock | Kept with it. Its key says Suspend today |
| 50 | (Dosatron): what to weigh in | `dosatronview.js:162` | A tank row on Today’s To do | Says what was left, reads pounds, marks refilled | Record: a refill, off the shelf | Joins the Feed page | The fill on Feed asks the same (#1380). The row opens Feed on that tank |

## Asked twice or more today

- **Flow of a zone, three ways:** typed (129), tape rating and lines in the same form (129), the garden’s tape (1476). Keep the tape; the typed figure is for a zone with no tape. The kept Equipment drawing already says "Worked out from the tape until its bucket test".
- **Which zone a station is, three ways:** 129, 2165, `clocksview.js:1022`.
- **Add the clocks’ runs, twice, and not the same:** 2184 stores the flow of the beds planted that day; `clocksview.js:1034` adds the run without it (`H.add(b, fresh, null)`). So where a garden’s flow comes from its tape, the record depends on which page he pressed. Mend this before 2184 is deleted.
- **Start and pause:** 2142 and 2165 against the clock’s page.
- **What went on this season:** 1717 and 1977.
- **The injector:** picked with the tape (1476), though the garden’s Dosatron is already in his plan. It serves one warning, too much flow for it.

## Found on the way

- **The longest run can’t be typed anywhere.** The rule is there (`setZoneLimits`, `waterfeed.js:488`), no screen calls it, Clocks says "Longest run not set", and zone setup only carries an old figure along (140 to 145). The drawings of Water and Clocks lean on it. It belongs in Set up a zone; the kept Equipment drawing has it with minus and plus.
- **Soil readings reach the plan only as a file** (705). The collector (`worker/lrf-ecowitt-collector.js`, `/soil/readings`) has no reader in `js/`. The meter card, the meters’ bars on This week and the refill rules have nothing to stand on until it does.
- **"By hand" on the kept zone card** is run, skip or pause from here (round 21’s source). It isn’t the writing down of a watering. Two things, so they need two names.

## Unsure

- **Taking the confirming windows away** rests on Undo in the short message. Undo steps back through changes one by one, so a wrong press found a day later is typed again. The entry isn’t erased, only marked as taken back, but no screen brings it back.
- **Regulator, injector, pressure, catch test:** I put them behind one press in zone setup. Whether he ever fills them in, I can’t tell from the code.
- **Season targets** are read by no rule, only shown beside the totals. Whether his plan holds any, I didn’t look: the live plan was not opened.
- **Tests** holds lab results and his own EC readings. If the kept lab page has no room for the second, it is a small second face of the card.
- **Fertilizer on the shelf** holds three acts (bought, counted, spread). If spreading reads oddly there, it becomes card 11.
- **On Water’s first page today** Fertility and Irrigation are two tabs; the three settled pages have neither. This list covers their windows. Their tables (Planting fertility, Crop fertility targets, Needs attention, Recorded) also need a home: I assumed Tests and What a garden got.

## Questions for him

1. Should runs from the clocks go into your records by themselves? I recommend yes. You would only be asked when a station has no zone.
2. Do you want to set a season goal for each garden in pounds an acre? I recommend no. The card would show what went on, and goals you already saved would stay in your plan.
