# From the owner's screen review, round 1 (Dec 28, 2026)

The points of the review that change how a page looks, drawn before they are built. Nothing here is built. Only "keep it", or Approve in the review book, approves a drawing.

The `.css` and `.js` files are laid over the running planner on the made-up farm, so everything round a drawing is the planner's own page. They show the look; they are not the code to build. `shots-*.cjs` take the stills with `lib.cjs`.

| Drawing | Still | Laid over | State |
|---|---|---|---|
| Forecast: one smooth bar for each crop | `forecast.webp`, `forecast-phone.webp` | `d31.css`, `d31.js` | **Kept** Dec 28, 11:44 am |
| Map: what each bed says, and In use | `map-bed-says.webp`, `map-in-use.webp` | `d13.css`, `d13.js`, `houses-and-in-use.diff` | **Kept** Dec 28, 12:01 pm, its second drawing |
| Today and Nursery: the days along the top | `today-days.webp` | `d20.css`, `d20.js` | **Kept** Dec 28, 12:02 pm, its third drawing |
| Map: the foot of This week | `map-week-foot.webp`, `map-week-foot-one.webp` | `d15.css`, `d15.js` | **Kept** Dec 28, 12:02 pm, its second drawing |
| Map: one bed card, and a bed with two plantings | `bed-card.webp`, `bed-card-two.webp`, `bed-card-halves-phone.webp` | `d6.css`, `d6.js` | **Kept** Dec 28, 12:02 pm |
| Map: houses that look like buildings | `houses.webp`, `houses-now-new.webp`, `houses-opened.webp` | `houses-and-in-use.diff` | Waits for a word |
| Map: how strong the background is | `background.webp`, `background-quiet.webp` | `d18.css`, `d18.js` | Waits for a word |

## What each says

**Forecast.** A crop's weeks are one bar. Its color runs from the middle of one week to the middle of the next, from pale to the crop's own fullest week. A figure stands once, in the middle of the weeks it holds for. A pointed week shows its own figure, the crop and the week. The "A week, $" row is not there. On a phone the year's strip is one bar too. Weeks without a crop stay empty, so two plantings with a gap are two bars.

**What each bed says.** Each choice shows the same three beds of the grower's own, drawn by `LRFMapDraw.garden` as that view draws them. In use fills a bed to its share of the season instead of shading it, because the shades are the ones Projected revenue uses. The view the grower is in is the one green row, a pointed one lifts on white, and the last two rows also say the farm's own figure. For In use, crates are filled the same way and towers keep their shade.

**The days.** Seven keys over one landscape. The ridge behind them is as high as each day is busy. A key says the date, the day's name, photos of that day's crops and its jobs in one line. Late work is one round badge. The chosen day is the one green key. The phone's strip stays.

**The foot of This week.** Solid cards in one row: the dates between their two arrows, then one card for each kind of bed (start picking, last pick, to plant), with the color those beds have on the Map, how many, their days and photos of their crops. Pressing a card leaves only its beds forward (`map-week-foot-one.webp`); pressing it again brings all back. Close stands alone. *Real:* the counts, days, photos and colors, read with `LRFMapSay.inFront('week')`. *Only for the still:* `window.ONLY`, which stands in for the press.

**One bed card.** The one card a pressed bed opens; "All details" and its second card go. From the top: photo, name with the change arrow, crop and bed, the menu and close; the bed from above with its plants and drip lines; rows, plant spacing and drip lines, which opens Adjust; the bed's year with today and the next crop; its dates; dollars, amount and the bed's total, with the arrows from sowing to sowing; what there is to settle, said in full; Move to another bed. A line with nothing in it is not there. Record harvest, kept on its own page the same day, stands beside Move from the first picking until the crop is out. Two plantings in one bed share the drawing: each name lies on its own part, the pressed one is full and the other pale, and every figure below is the pressed one's.
- *Read off the made-up farm's own two cards and typed into `shots-bed-card.cjs`, so the build reads them live:* names, photos, dates, seeds, spacing, dollars, amount, bed total, the sowing count and the line to settle.
- *Made up:* how many drip lines there are and how far each lies from its row. The planner already resolves both (`js/bedlines.js`) and draws them (`js/mapdrip.js`). A bed whose lines were never set shows none, as today: the third fact then asks "Say How Many" in place of a made-up count.
- *Not drawn:* a tower, a crate, an open bed. They keep the card they have.

**Houses.** A greenhouse, a tunnel or a shade house has a clear roof, a ridge, its hoops, a white frame and a wall under it. Open gardens don't change. Opened, a house keeps only the feet of its hoops, so nothing runs behind the words. It goes with the pale houses in `docs/design/towers-crates/`.

**The background's strength.** A key beside the zoom opens a small card: the strength slides along the picture itself, the Map changes with it, and the other backgrounds are one press away. "All choices" opens today's window, Behind the Map. The pictures are those of #1574.

## Words

Headings, tabs, keys and short labels get a capital on every word (the owner, Dec 28, 12:02 pm). The stills above were taken before that. The shared style sheet does it, so words in code stay as they are.

## Not checked

Pictures only. Not tried with the owner's longer list of crops, on a real phone, or with the keyboard. The menu of what each bed says is not drawn for a phone.
