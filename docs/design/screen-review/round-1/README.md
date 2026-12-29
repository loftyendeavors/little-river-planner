# From the owner's screen review, round 1 (Dec 28, 2026)

The points of the review that change how a page looks, drawn before they are built. Nothing in these files is the build. Only "keep it", or Approve in the review book, approves a drawing.

The `.css` and `.js` files are laid over the running planner on the made-up farm, so everything round a drawing is the planner's own page. They show the look; they are not the code to build. `shots-*.cjs` take the stills with `lib.cjs`. The `.diff` is against commit `071e941a`.

| Drawing | Still | Laid over | State |
|---|---|---|---|
| Forecast: one smooth bar for each crop | `forecast.webp`, `forecast-phone.webp` | `d31.css`, `d31.js` | **Kept** Dec 28, 11:44 am |
| Map: what each bed says, and In use | `map-bed-says.webp`, `map-in-use.webp` | `d13.css`, `d13.js`, `houses-and-in-use.diff` | **Kept** Dec 28, 12:01 pm, its second drawing |
| Today and Nursery: the days along the top | `today-days.webp` | `d20.css`, `d20.js` | **Kept** Dec 28, 12:02 pm, its third drawing |
| Map: the foot of This week | `map-week-foot.webp`, `map-week-foot-one.webp` | `d15.css`, `d15.js` | **Kept** Dec 28, 12:02 pm, its second drawing |
| Map: one bed card, and a bed with two plantings | `bed-card.webp`, `bed-card-two.webp`, `bed-card-halves-phone.webp` | `d6.css`, `d6.js` | **Kept** Dec 28, 12:02 pm |
| Map: houses that look like buildings | `houses-dark.webp`, `houses.webp`, `houses-now-new.webp`, `houses-opened.webp` | `houses-and-crates.diff` | **Kept** Dec 28, 4:23 pm, its fourth drawing. On the way: a serious improvement in its looks, "getting better but needs more work", "One polish run and we'll keep it. Make provisions for narrower houses" |
| Map: crates and towers | `crates-now-new.webp`, `crates-map.webp`, `crates-opened.webp`, `towers-opened.webp` | `houses-and-crates.diff` | **Kept** Dec 28, 7:49 pm, its fourth drawing. The first: "Rethink this, more simple and elegant". The second, with rings for towers: "heading in the right direction, one more refinement". The third, with the real towers: "still could use more round of polish". Of the towers on Plant it again: "I like the use of the actual tower images" |
| Timeline: the Crates tab | `timeline-crates.webp`, `timeline-crates-lower.webp` | `timeline-crates.diff` | **To be built**, Dec 28, 3:36 pm: "Polish and proceed". The stills are the polished ones |
| Map: how strong the background is | `background.webp`, `background-quiet.webp` | `d18.css`, `d18.js` | **Kept** Dec 28, 12:04 pm |
| Water: This Week, in one piece with Feed and Clocks | `water.webp`, `water-phone.webp`, `water-widgets.webp`, `water-winter.webp`, `water-first-zone.webp` | `w29.js`, `d29.css`, `d29.js` | **Kept** Dec 28, 3:32 pm, its second drawing, with the widget "Day By Day" (the seven pillars of `water.webp`) |

## What each says

**Forecast.** A crop's weeks are one bar. Its color runs from the middle of one week to the middle of the next, from pale to the crop's own fullest week. A figure stands once, in the middle of the weeks it holds for. A pointed week shows its own figure, the crop and the week. The "A week, $" row is not there. On a phone the year's strip is one bar too. Weeks without a crop stay empty, so two plantings with a gap are two bars.

**What each bed says.** Each choice shows the same three beds of the grower's own, drawn by `LRFMapDraw.garden` as that view draws them. In use fills a bed to its share of the season instead of shading it, because the shades are the ones Projected revenue uses. The view the grower is in is the one green row, a pointed one lifts on white, and the last two rows also say the farm's own figure. For In use, crates are filled the same way and towers keep their shade.

**The days.** Seven keys over one landscape. The ridge behind them is as high as each day is busy. A key says the date, the day's name, photos of that day's crops and its jobs in one line. Late work is one round badge. The chosen day is the one green key. The phone's strip stays.

**The foot of This week.** Solid cards in one row: the dates between their two arrows, then one card for each kind of bed (start picking, last pick, to plant), with the color those beds have on the Map, how many, their days and photos of their crops. Pressing a card leaves only its beds forward (`map-week-foot-one.webp`); pressing it again brings all back. Close stands alone. *Real:* the counts, days, photos and colors, read with `LRFMapSay.inFront('week')`. *Only for the still:* `window.ONLY`, which stands in for the press.

**One bed card.** The one card a pressed bed opens; "All details" and its second card go. From the top: photo, name with the change arrow, crop and bed, the menu and close; the bed from above with its plants and drip lines; rows, plant spacing and drip lines, which opens Adjust; the bed's year with today and the next crop; its dates; dollars, amount and the bed's total, with the arrows from sowing to sowing; what there is to settle, said in full; Move to another bed. A line with nothing in it is not there. Record harvest, kept on its own page the same day, stands beside Move from the first picking until the crop is out. Two plantings in one bed share the drawing: each name lies on its own part, the pressed one is full and the other pale, and every figure below is the pressed one's.
- *Read off the made-up farm's own two cards and typed into `shots-bed-card.cjs`, so the build reads them live:* names, photos, dates, seeds, spacing, dollars, amount, bed total, the sowing count and the line to settle.
- *Made up:* how many drip lines there are and how far each lies from its row. The planner already resolves both (`js/bedlines.js`) and draws them (`js/mapdrip.js`). A bed whose lines were never set shows none, as today: the third fact then asks "Say How Many" in place of a made-up count.
- *Not drawn:* a tower, a crate, an open bed. They keep the card they have.

**Houses.** A house stands up from the land. A glasshouse has a pitched roof with a lit and a shaded side, a tunnel a round one, a shade house cloth hung between posts. The front wall of a glasshouse or a tunnel is lit from inside: two soft banks of green behind white-framed panes, a sill and a door, and warm light on the ground before it. The green is decoration and says nothing about what grows there. The floor is the gardens' own green and the beds are the same as in every garden, so words keep their colors. The bars run behind the beds, bright at the sides and faint over the middle. Opened, a house keeps a low front wall and its bars keep to the sides. A house reaches about 24 px below its sheet and its name stands 6 px higher, so the Map leaves houses more room at the foot (`maplay.js`) and draws itself about 3% smaller. A garden close below a house needs to move down a little.
- *Narrow houses:* the roof's rise and its rounded peak follow the width (`shell` in `mapdraw.js`). Two beds keep two panes each side of the door, one bed keeps the door and a pane each side. A name wider than its house stands centered over it and takes the free ground on both sides; only where a neighbor's name is in the way does it fall back to its short form.
- *Only for the still:* a tunnel and a shade house are told by their names in `mapsay.js`. The plan holds `tunnel` and `greenhouse`, and no word for a shade house. The centered name is set in `shots-houses.cjs`, and so is the plan with beds taken away (House A keeps bed 1, House B beds 1 and 2, the tunnel bed 1).

**Crates and towers on the Map.** A crate is one small square in the greens the beds have. On the whole farm a crop's crates are its photo, its name and one square for each crate standing today; opened, the Crate Yard is the same picture, larger, in three columns, with one date under each name. There a square holds the crop's photo while its crate is picked, is green while it grows and an outline until it is planted. Crates already done are not drawn. A tower is the real tower of `js/towerpic.js`. On the whole farm one stands for each row, as grown as the planting picked first, with the row's count below. Opened, every tower is drawn with its own crop and its own growth. The towers of one planting stand together over one date and one count, the first to be picked first, on as many lines as let them stand tallest. Behind both lie soft hills with light from above (`hills` in `mapcrates.js`), as on Plant it again. No two plants of a tower are one size, and a lettuce whose name tells no kind takes one of three green cut-outs, always the same for that name.
- *Real:* the crates, their stages, counts and dates, and each tower's crop and growth. *Not drawn:* the phone, and the Map's other questions (Projected revenue, In use), where the towers on the whole farm stay the small rounds of `ring` in `mapcrates.js`.
- *For the build:* on the brightest hill the small words have a contrast of about 4 to 1, so make them white or the front hill a little darker. The tower's pictures arrive after the Map's first drawing, so the Map has to draw the towers again once they are read. The still steps a day on and back instead (`shots-crates.cjs`). The painter's thread has no page to make a canvas in, which `js/towerpic.js` needs. The way a garden opens, bed by bed (`cast` in `mapopen.js`), is not drawn for the new places.

**The Timeline's Crates tab.** Each flower has its own color. A bar carries up to three photos of its varieties, its crates and their names; a short bar keeps the photo and the crates. A crop's row says its crates and its sowings. A slim band in the crop's color stands beside its name. The strip on top of each group, empty before, is one hill of how many of its crates stand planted, week by week, with the fullest week in words. Crocosmia's orange leans to ochre, clear of the orange red that means "needs you now".
- *Typed in for the still:* the color of each of thirteen crops (`FLOWER` in the diff). A crop's own `color` in the plan already wins where one is set (`cropColor` in `js/engine.js`); these crops have none and all take the one color of their group. *Not drawn:* the phone.

Both diffs are against the build of #1621. Houses, crates and towers share one, because they share the Map's files.

**The background's strength.** A key beside the zoom opens a small card: the strength slides along the picture itself, the Map changes with it, and the other backgrounds are one press away. "All choices" opens today's window, Behind the Map. The pictures are those of #1574.

**Water, This Week.** What needs the grower first, then each garden with its water and its feed on one card, then the pressed garden in full. A garden's week is seven pillars, one a day, filled to the water in the ground: pale blue for the days gone, blue for today, orange for what is left if nothing is done, green for what the extra run brings back. One thin solid line marks where the ground is too dry. `water-widgets.webp` sets the pillars beside two other widgets, a dial and days left, and asks which one each garden should have. With nothing growing the page says the day watering starts and folds the zones. With no zones it offers the first one.
- *Real:* the zones' minutes, extra runs and levels come from the planner's own reckoning. *Made up:* the zones and readings (`w29.js`), and in `d29.js` the feed lines, tank days and the resting zones' counts.

## Words

Headings, tabs, keys and short labels get a capital on every word (the owner, Dec 28, 12:02 pm). The stills above were taken before that. The shared style sheet does it, so words in code stay as they are.

## Not checked

Pictures only. Not tried with the owner's longer list of crops, on a real phone, or with the keyboard. The menu of what each bed says is not drawn for a phone.
