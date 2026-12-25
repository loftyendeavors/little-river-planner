# The design rules

*Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. Not open source: see [LICENSE](LICENSE).*

Every build that draws or changes a screen follows these. This page is the one statement of them in the repository. A T2 or T3
pull request that adds or reshapes a screen has a line for each rule that applies: how it meets it, or which rule it breaks and why. T1 polish owes no lines.

The numbers of the scale are held by a check, `tools/scale.mjs`, which runs on every push ("scale", in the fast checks) and
fails on a size, a corner or a speed that is not a step. [How the scale is held](#how-the-scale-is-held) says what it reads
and what it leaves alone.

## The next look: for drawings now, for code at the unification

From the owner's ratings of December 23, 2026 (`docs/design/library/rating-board-1/ratings.md`, `rating-board-2/ratings.md`) and the
home page drawn from them. **A new drawing follows this table where it differs from the rules below. Code follows the rules below, and
`tools/scale.mjs` goes on holding them, until a page's drawing is kept and its build issue names this section.** So no page moves to the
new look alone and by accident. At the unification this section is folded into the rules and goes.

| | The rule below | The next look | His rating |
|---|---|---|---|
| **What leads** | One line of figures; one may lead, at 32 | A page that sums up (Home, a house) leads with one thing, at least twice the size of what comes next: a job, a sentence or a figure. **A list he works from has no large job:** every line stands at one size, grouped by what is done together | Home: one job leads 4, both pages 5. The Nursery's list: one job made larger, 1 |
| **Blocks** | No row of tiles | A page that sums up (Home, a house) is made of blocks of different sizes, each with its figure, the facts behind it and what to do. A page of work (Tasks, Seeds, Forecast) stays a list or a table | Figure, facts, what to do 4; a figure alone 1 |
| **Lettering** | 11, 13, 15, 18, 24, 32 | 13, 15, 18, 24, 32, 44, 64, still Instrument Sans in two weights. Nothing under 13, except in the Timeline, the Forecast table and labels on the map | Louder 4; today's small setting 1 |
| **Color** | Never a colored panel | The one block that leads Home: orange for late work, dark green otherwise. The key that says yes (Accept, Approve, Save) is green. Everything else stands: sage grey, orange for "look here now" | Today's colors 5, all others 1 |
| **Keys** | 32 high on a page, 44 on a phone | A key that finishes or sends something is 40 on a page and 44 on a phone | |
| **A figure** | | A sentence that says it, then a picture that can be read by the day. A dial for a temperature, always with − and + beside it. Plain bars before clever pictures | Dial 5, twice; sentence, then proof 4; crates 1 |
| **Movement** | 120 and 240 ms, one easing | It answers a press or says that a figure changed; never for show. A press shows in the next frame; a tick draws in 240 ms; a finished job folds in 300; a page slides in 300; the bar's marker goes to the place pressed. A page pulled by the finger follows it. A button that sends fills as the sending goes. None of it with reduced motion on | Tick and fold 5; slide 5; marker 5; button that is the progress 5; movement for show "useless" |
| **Skill** | | No job needs a swipe, a hold or a drag: a press always does the same. A slide to send only for the large climate and water changes | Swipe, hold and stack 1; slide to send 4 |
| **Said once** | | A thing stands in one place on a page. Where a job stands in two (the list and the walk), it is one record | |

Unchanged: one card for what is picked, one answer with Undo, Loose ends, the spaces, the corners, no glass, and the parts listed under
"Leave alone". The kept designs (the walk, Water and feed, Climate, the chef link) are not redrawn for this; what clashes in them is
settled at the unification, one question at a time.

## The five rules

1. **One frame for every page.** A page that is read has one width in one place (`--frame`), so its title does not move from
   tab to tab; Forecast, Seeds and Crop data may run wider (`--frame-wide`). Climate stands as wide as the header over it (the grower, Dec 16, 2026). Where a page is wide its parts stand side by side (Tasks'
   lists beside the coming weeks, Water's boards in two columns, Nursery supplies beside fertilizer, Nursery set-up two-up). A
   title that says what is on screen ("Today", "Forecast"). One line of figures; one of them
   may lead, at the largest size. A lead may stand on a line of its own above that line, with a small chart of its own
   course beside it and the period in hand at the right (the Forecast: projected revenue, revenue by week as ink bars on the
   line's baseline with the week in hand in orange, then the season's figures on the one line under it; the work below is
   the full view). **On Climate the lead is a sentence** (the grower, Dec 16, 2026): what matters most now and what to do, on a white card of
   its own over the picture, with a × that leaves one short line of it. Its figures stand on the card beside it, each in a column: what it is, how
   much at 24, when or where; a hairline between them, and no tile round any of them. In a narrow panel the figures stand one to a line, as below. The page's own
   controls. Then the work. The explanation is behind "?". No eyebrow, no paragraph, no row of tiles, no standing notice.
2. **One card for whatever is picked.** A bed, a planting, an opening, a run or a variety opens the same floating card: head
   (what it is, "⋯", ×), one picture, one line of what it comes to, the one or two boxes changed most, a tick, then rows that
   open in place and show their figures when closed. With nothing picked there is no panel. A hint (what a thing is), a help
   ("?"), a calendar and a right-click menu are the same card, smaller. A crop in a bed opens the crop card: two pictures, its
   year and its bed, each with one line of four figures under it, and Scout at the foot. Everything else is one press on the
   revenue.
3. **One answer for each action, where the action happened, with Undo.** Never two. Nothing that answers lies over a control.
4. **One list for what needs the grower.** Loose ends, in the header, in two kinds: needs you (counted, in orange) and when
   you have a minute (not counted). The button is in the header only while something is counted. A state of things (seed on order) is a filter on its own page, not a notice. A flag
   stands on the row it blocks and opens where it is mended.
5. **One scale under everything**, below.

## The scale

- **Type**: 11, 13, 15, 18, 24, 32. Two weights. One typeface on the screen, Instrument Sans, in sentence case (no capitals for
  a label, no condensed title, no second face for figures), with tabular figures down a column. Outside Crop data, a figure the grower typed is
  ink and bold and a default is grey. Printed sheets keep their three typefaces (Bricolage Grotesque, Instrument Sans, JetBrains
  Mono) until they are redrawn. The sowing report (the tray map, `js/traymapview.js`) is redrawn: Instrument Sans alone, in ink,
  sizes in points.
- **Two densities on those steps.**

| | Roomy: a list that is ticked (Tasks, Loose ends, a card's rows) | Dense: a table or a chart (Timeline, Forecast, Seeds, Successions) |
|---|---|---|
| Page title | 24 | 24 |
| Card or section title | 24 | 18 |
| A row | 15 over 13 | 13 over 11 |

- **Space**: 4, 8, 12, 16, 24, 32.
- **Corners**: 4, 8, 12, 20, and the pill. 4 for a tick or a tag; 8 for a control; 12 for a photograph, a part inside a card,
  a menu or a hint; 20 for a card, a popup or a sheet.
- **Controls**: 32 high on a page, 28 inside a card or a table, 44 for anything pressed on a phone. A button does something:
  main (ink), standard (white, bounded by a hairline ring) or quiet. A link goes somewhere and is underlined. One switch: a
  track, the chosen side raised in white. One filter pill: the chosen one a tint. A round tick finishes a job; a square tick sets
  a yes or a no. A box in a table row has no ring until the pointer or the keyboard is on it; every drop-down keeps room for its
  arrow. Scroll bars are thin.
- **Colour**: the page is a daylight grey (`--look-ground`), never cream; what is drawn on it is white. Soil is `#e4ddd1`, darker
  at a bed's two shoulders, `#cdc3b2`, and drip lines are `#1f5a99`: in the picture of a bed only, never a panel, a control or a
  chart. A pale crop is deepened in its own hue until it stands clear of what it is drawn on. Ink is for the one main
  button of a screen and for today, never for "chosen". The ten family hues are for crops and nowhere else. An amount is ink, lighter to darker. Orange means "look
  here now": the thing picked, today's line, where a drop will land, what is late or needs the grower. How a thing stands is
  a dot and a word: green (done, room to spare), amber (short of something), red (cannot be). One amber. Never a coloured
  panel, with one stated exception: **the answer block** of a variety's card on Seeds, the card's one tinted block (amber when
  short, green when covered, corner 12), which says what to buy or that it is covered, with its one button (the grower's, Nov 29).
- **Depth**: what the planner draws on the ground is a white plate with a soft fall and a hairline ring, never a border. The
  farm (Map, Timeline) runs to the window's edges, with the header, the library, the tools and the season as plates over it,
  12 in from the window (`--gap-plate`); the Map's sheet runs under them, never over them, stops at the side panel where that
  stands beside the map, and the page never scrolls sideways. Tasks and Water are cards on the ground; Forecast, Nursery, Seeds and Successions are one white
  sheet; Crop data is one list, with the sheet of the crop pressed over its right side. A floating thing has the strong shadow.
- **Motion**: 120 ms for a press or a tick; 240 ms for something that arrives or moves; one easing; none when the computer
  asks for reduced motion. **A picture may move without end where the thing it shows does** (the grower's word, Dec 16, 2026): clouds, rain, snow,
  stars, mist, a fan that is on, a heater that is on. It moves at the thing's own pace, it says nothing that the words beside it do
  not, and it stays in the picture: never a control, a figure, a chart or a notice. One exception, kept as drawn (Dec 23, 2026, #1259): the glow
  around Scout moves while she speaks, because it shows whose turn it is.

## Parts, made once

Each part is given once, in the "Parts, made once" block of `css/app.css`, under a plain name. On the screen the colour, type and
frame of every part are given by the closing section of `css/app.css` ("The look", Dec 11, 2026, inside `@media screen`); the
earlier rules it overrides are deleted area by area, and until then a screen's colour, type or frame is changed there, not in the
rule above it. A printed sheet is not touched by it. A page that already
had a name of its own for the same part is listed beside it there, so the two cannot drift apart.

| Part | Its name | What it is |
|---|---|---|
| A card | `.card`; floating, `.card.float` | Corner 20. On the page: the soft shadow (`--shadow-card`), no border. Floating: the strong shadow (`--shadow-float`) |
| A row | `.row`, with `.row-name`, `.row-detail`, `.row-word` | A photograph 40 square, a name over one line of detail, one word at the right |
| A tick | `.tick.round`; any checkbox | The round one finishes a job; the square one sets a yes or a no, in ink |
| A button | `.btn`; `.btn.primary` (or `.btn.main`); `.btn.quiet`; `.btn.small` | Standard is bounded, main is ink, quiet has no edge. 13 px, weight 600, corner 8 |
| A switch | `.seg` | A track, the chosen side raised in white |
| A switch that works a thing in a greenhouse (Climate only) | `.cl-rock`, `.cl-lever`, `.cl-run`, `.cl-key` | The switch above, 44 high, its track sunk and its key standing on a lip; a run is a round key with its minutes round it. The grower asked for controls that feel like controls (Dec 16, 2026). Never for a choice of view |
| A setting that can only be looked at (Climate only) | `.cl-mode` | A word in a pill, Auto, Off or On, where the switch will stand once the house takes changes. Never a switch that does not answer; what is in the way, and where to change it meanwhile, is said once over them |
| What is changed and not sent (Climate only) | `.cl-ask`; in an open house `.cl-foot` | The one orange edge of the page. On the page of all houses it takes the place of the bar of hours while it waits, so it lies over no switch. On that page orange is kept for this, for what is wrong or not known, and for the hour in hand: a suggestion is a white key in ink, the air now a filled dot, a set point a ring that can be moved |
| The headline (Climate only) | `.cl-brief`; the rules in `js/climatesay.js` | One sentence at 24, what follows from it at 15. It leads by a fixed order: a house in trouble, wind, the night, the day. A tick where only the grower can say it is done; trouble that a reading shows has none, and goes when the reading does. What it says is not said again under "Needs you" |
| Tonight's lows (Climate only) | `.cl-lows` | A bar for each house, standing on the lowest outside and reaching the lowest inside, over the frost. Warm yellow: a heater holds it there |
| A filter pill | `.chip` | A pill; the chosen one a tint, its count at 4.5:1 |
| A box to type in or choose from | `.field`, `.fld` | As high as a button beside it |
| A menu | `.menu-pop` | Floating, corner 12 |
| A hint and its "?" | `.hint`, `.help-btn`; in a script, `LRFUI.help(lead, from, more)` | Floating, corner 12; "?" is a round button of 26 (square, 30, among the Map's tools). The hint says what the page's standing paragraph said, then what each of the page's controls does (the words a control shows only under a pointer) |
| A sheet and its foot | `.dialog`; `.sheet-foot` (or `.dialog-actions`) | Corner 20, 24 of padding. The foot: the way back at the left (`.back`), then Cancel and the one dark button at the right |
| A page's line of figures | `.frame-figs` | 13 px, the words in grey and each value in ink and bold. In a narrow panel the figures stand one to a line |
| The answer block | `.sc-answer` (`data-state` short or covered) | The one tinted block allowed (Colour, above): a lead of 15 over a line or two of 13, and one button at the right. On a variety's card only |
| A meter | `.sc-meter` | 6 high, a pill: what is on hand in ink, what is on order in lighter ink, on the neutral track. Under a line of figures on a variety's card |
| A plate | `.gc-plate` | The ground a picture inside a card is drawn on: the page's grey, corner 12, 12 of margin. The bed on it is white in the year, and soil from above. It keeps its height whatever it shows |
| A measured distance | `.dim` | A hairline with an arrow at both ends and the inches on it, in ink; orange where it does not fit. Too short for that, the arrows point in from outside. Pressed, its figure is typed. In a picture only |
| Loose ends | `#settleBadge`, `.loose`, `.loose-row`; in a script, `LRFPanels.looseEnds()` | The button in the header: on the header's neutral track, its count alone in orange. The list it opens: floating, corner 12, a row of the parts without its photograph for each loose end, under one of two kinds |

A control's height is one of three, named at the head of the style sheet: `--control` (32, on a page), `--control-in` (28,
inside a card or a table) and `--control-phone` (44, anything pressed on a phone).

- **A row**: a photograph 40 px square, a name over one line of detail, one word at the right. A variety's photograph stands
  wherever a variety is named.
- **A date**: one calendar. It says what a day would move before the day is picked.
- **A delay** (#759): the calendar asks the save's own checks first. A shortcut that would be refused is not shown (the first day that works stands in its place), a refused day saves nothing and names the crop in the way, and a day that changes the season's amounts, or that the save takes with the ground still booked twice, is said in one line and saved by its own button.
- **A place a carried crop fits** (room for a crop): the opening lit white with a 1 px orange edge, and the planting drawn in
  it as the Timeline draws any planting, on the first day it can go. Everything else on the page at half strength.
- **A sheet**: 520, 760 or 960 wide. A title, one sentence, the boxes, what the change will do. One foot: the way back at the
  left, then Cancel and the one dark button at the right. A sheet that changes nothing closes with "Done". No × as well.

## Where the frame stands

The tabs stand centred over the page on a window 1500 wide or more. Where room is short the frame gives way before anything is
cut: once the brand steps down (`js/main.js`, `fitHeader`) the tabs stand in the row and draw closer; on a phone, and on a window
860 high or less, the plates stand closer to the edge.

Tasks was built to it. Nursery and Seeds stand in it: no eyebrow, no standing paragraph, no standing notice, the
title at 24 with "?" beside it, and one line of figures. The Nursery's
tabs stand on the title's line, Set-up apart from them at the right end, because it is done once and must not be hidden. The sowing report, the page's
one main button, stands there too and prints what is on screen, the day or the week; the week list is beside it. Its Week page (Dec 15)
goes from the season to the day: how full the benches are through the season, to choose a week by; the week's bar; its jobs beside what to
get ready and the tray of the one picked; the benches, which stand under the jobs and beside the trays where the trays run well past them. The bar and the list are Tasks' own, drawn by Tasks' code and laid flat on the Nursery's
sheet, the week and its controls level with the page's headings and the seven days alone in a grey bar under them: a job is one row with one tick wherever it is shown, and the two pages keep one day or week between them. A sowing's row, there and on
Tasks, has its trays drawn small at the right with their number and size under them. They are drawn there only: Trays to fill, at the head of Tasks' list,
gives the totals in figures. A tray has one number wherever it is said: its place among the trays its sowings share.
Field jobs stand by work area in the plan's garden order, beds in natural order, and have no "Mark all done": where an area has two or more
jobs of one kind free to do, its line carries one button that names them ("Finish 8 towers"), and a job whose bed is not free is never in it.
Sowings that share trays stand under a neutral tag with a tray on it (bold, corner 8), and a grey rail down the left holds the rows it speaks for: it says how the
trays are filled, so it is never amber. On the Nursery a day's line is the day at 18, its jobs and trays at the right, on a hairline. The day's benches are ground-grey floors (corner 12) inside
the white sheet, one for each house and kind of bench, each bench a white top drawn to scale, and the trays on it in four colours for
their kinds (`--tr-live`, `--tr-tray`, `--tr-rockwool`, `--tr-pot`), never a crop's hue; a house with nothing in it that day is one line. A line of
filter pills, never two, lights a crop's trays; the crops with no room on it are in a menu at its end. The day stands over the benches with an arrow at each
side and the calendar under it: past the week's end the jobs go with it. How full the benches are is a row for each kind, a column a week: the top of a column is
all the room that kind has, the fuller the darker, the week in hand in orange and a week over its room in red, with the day in hand at the left and the fullest day at the right. On Seeds the figures are in the side panel
while nothing is picked, one to a line, because that panel still stands there. A variety picked there opens the card of rule 2
(`js/seedcard.js`): the first of the side panels to become it. The Forecast page (once Harvest) stands in it too: projected revenue leads at 32 with revenue by week drawn beside it,
the week in hand at the right of that line, and the season's own figures on the line under it (0.80; the grower kept the
chart, Nov 20).

## Crop data

The one home of a crop's figures (`js/cropview.js`, Dec 16, 2026; the grower's design). Two plates: the list of crops with the figures a
grower looks for most, and the sheet of the one pressed, which slides out beside it (kept Dec 23, 2026:
`docs/design/library/rating-board-3/round-3/po-crops.webp`, and `improve/crops.webp` for the phone). With nothing open a line has the price and
its unit (both set there), the tick that confirms it, plantings, what the season gives, its weeks on the months, and revenue. With a sheet
open the list draws together to two lines a crop and keeps all but the season's amount; × or a second press on the line puts the sheet away.
On a phone the sheet covers the list, and its groups open in place under a line that says what is in them.

- **Figures use regular ink regardless of source.** Keep headings and names bold, units and supporting text muted.
  A light fill marks an editable field. The coloured day strips keep their own fill. Underlines lead somewhere, and chevrons
  open varieties. **Show sources** names the origin in words. Restoring a setting uses the same change and Undo as clearing it.
- **Show both spacings in inches.** In-row measures plant to plant. Between rows measures center to center.
- **The days of a crop are drawn to length**, one strip for each place it grows in: nursery, growing, harvest, turnover, in four tones of the
  crop's own colour. It is the one place but the crops themselves where a crop's hue is laid down as a band: it says whose days they are.
- **The strip always says days in the bed.** Where the figure typed is counted from is a menu under it, changed by that menu alone.
- **What a crop wants is a question on its own sheet, with its answers as buttons.** An amber dot asks; an empty ring can be left. In the list
  it is said in words, in orange, and never shortened. The same crops are
  gathered under **Check**, where one press answers for all of them at once. Nothing stands over the page.
- **What a step did is said on the page, beside Undo,** never in a toast: how many plantings move, by how much, and what it does to projected revenue.
- **A crop sold by more than one unit has a line for each**: in the list, a price with its unit under the first; on its sheet, the "Sold by" table
  under its name, on the same columns as the days, where the second price is also said in the first unit ("$5.00 a lb, or $2.50 a bunch").
  A price with no share of the harvest is kept, asked about and not counted.
- **All figures** is the list grown wide: the same rows, with every figure in its column. On a phone, pick a group of columns. From 2,200 px the list keeps its columns beside an open sheet.
- A planting's card leads here ("Crop data", in its ⋯ and on its price) and the sheet leads back to the planting.

## Words

The grower's word of Nov 20: every word on a screen is technical or financial, brief, and makes sense on its own. Money is
said as a farm's books say it: **projected revenue** for the season (not "the season's worth"), **revenue** for a week, a kind
or a crop, **peak week**, and **Harvest** for a span of picking. A term once chosen reads the same on every screen and in every
message, toast and sheet. A build that names a figure takes its word from the glossary the project keeps, and a new term is
put to the grower before it is used. The Forecast page speaks this way from 0.80, and every other page's messages, sheets,
cards and hover texts from the build "projected revenue everywhere" ("projected revenue goes from $A to $B", "projected revenue
stays $A"). Names in the code (`worth`, `worthOf`, `auWorth`, hooks such as `swap-worth`) keep the old word: they are not read.

## Loose ends

The one list for what needs the grower is in the header. Its button says "Loose ends"; its count is orange and counts only the
first kind.

| Kind | What is listed | Where it opens |
|---|---|---|
| Needs you (counted) | Ground booked twice, or plantings longer than their bed | The Map, at its list of fixes, each said by Scout at the foot of its card. Outside this walk a card says it in one line, with how many when there is more than one, and one press opens the mends in place |
| | Seed no row can count | Seeds, with the lots shown in the panel as the thing picked |
| When you have a minute (not counted) | Plantings with figures of their own | Crop data, at Check: one press for what changes nothing, and the window of what differs |
| | Crop figures that want a look; yields not checked, and crops with no price; published guidance not yet used | Crop data, at Check |
| | Supplier days that do not say where they are counted from | Seeds, filtered to them |

A page hands its rows over with a function named `loose` (`LRFSeeds.loose`, `LRFCropView.loose`); the header asks each page and
sorts what comes back. A state of things is not a loose end: seed on order is a filter of the Seeds list, and late work is on
Tasks. A new notice is never the way to say that something needs the grower: it is a row here, or a flag on the row it blocks.

## Leave alone

The Timeline's bars. The drag and the tooltip that names the dates before a drop. The bench chart and the supplies table. The
seed gallery. The density of the Timeline and of the Forecast table. The one typeface of the screen and the three of the printed
sheets (the scale, above). The farm photograph in colour. No glass, no blur.

## How the scale is held

The steps of type, corners, space and motion are named once, at the head of `css/app.css` (`--type-13`, `--corner-8`,
`--space-12`, `--speed-press`, `--speed-move`, `--ease`), and every size, corner, padding, gap and speed in the style sheet is
written by one of those names. `node tools/scale.mjs check` reads the style sheet and fails on one that is not; `node tools/scale.mjs move` puts a
value that is off the scale on its nearest step (under 12 to 11; 12 to under 14 to 13; 14 to under 16.5 to 15; 16.5 to 20 to
18; over 20 to 27 to 24; above that 32. Corners: up to 5 to 4; 6 to 9 to 8; 10 to 15 to 12; 16 and over to 20; 50 % and 99
and over to the pill. A padding or a gap from 3 px to 32 to the nearest step, and to the lower one when it stands midway. A
speed under 180 ms to the press, the others to the move). It is safe to run again.

What the check leaves alone, each written in a list at the head of `tools/scale.mjs` with its reason, and each failing the
check on the day it no longer matches anything:

- **The corners of marks on a chart**: a bar, a cell or an opening of the Timeline, a meter, the swatch of a key. They are
  drawn to the chart's own measure (a day, a foot of bed), not to a control's.
- **Type sized to the thing it is drawn on**: a label on the map grows with the map; a letter that stands for a photograph
  grows with its tile.
- **Sizes in points**: the printed sheets. Paper is not a screen.
- **Space inside the parts listed under "Leave alone"**: the Timeline, the Forecast table, the bench chart and the supplies
  table, the seed gallery, the printed week. And any padding or gap of 2 px or less (a hair), or over 32 (a placement: a line
  set in under a photograph, a column kept for a label). A placement that follows a padding has to be kept in step by hand.
- **Four animations that are not an arrival or a press**: a message that waits before it fades, a flash that draws the eye,
  the flourish of a tick.
- **Loops in a picture**, listed by name: the sky, the weather, the fans and the heaters of the Climate page's picture. The check
  fails on a loop that is not listed, on one outside a picture, and on the day nothing stops them for reduced motion.

What the check does not hold yet: margins, the heights of controls (no check measures them: the parts above give them, and
a page's own rule can still say otherwise), colour, and which step a thing takes (it sees that a title is on a step, not that it is on the right one).
It reads `css/app.css` and looks for a size set by a script in `js/`; it does not look at the page in a browser, so a size
the browser gives a tag by itself is not seen.
