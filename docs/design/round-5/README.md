# Round 5: five pages drawn again, and three small mends (December 25, 2026)
Chat: "Design: Five pages to draw again". It answers review book 4 (`../review-book-4/answers.md`). Drawings only; nothing is built. **His word, December 25, 1:34 pm: "all looks good, i can start a second chat for lean and lower".** Four pages are kept, and the mends of Inventory, Successions and Timeline; Leaned and lowered goes on in a chat of its own. What he saw before stands untouched in `../round-4`.

Each folder has its source, a `shoot` file that draws it, and `first.webp` (`first-phone.webp`): the version he had just seen, over the new one. Full size pictures (`.png`) are not kept here. `python3 beside.py <folder> "<name>" before` makes the board.

| Page | Folder | His words, December 25 | What changed | His word |
|---|---|---|---|---|
| Forecast, laptop (To sell, Asked) | `forecast` | "I hate the chunky red pills on the timeline , like them in phone view" | Every row one height. The stretch with none is empty. "Sow by" is a small key beside the crop's name, first date only | **kept** |
| Autopilot, laptop | `autopilot` | "This could be more graphical on desktop laptop view" | Each ask shows its reading on a scale: too little, good, too much. The open ring is where it stands or goes if he leaves it, the full one where his yes takes it | **kept** |
| Watering clocks | `clocks` | "Still need more clarity and visual logic" | Did it run, water now, the days to come. One scale for every bar, 60 min at its end. Every key has a word. No dashed box | **kept** |
| Which bed | `which-bed` | "There's a better way to handle this, figure it out" | No page of its own. On the Map's beds, in the garden the walk is in. Laptop: pointing shows the bed's three parts, one press marks. Phone: press the bed, then the part | **kept** |
| Leaned and lowered | `leaned-and-lowered` | "Red fruit only, still a bit cheesy" | No made plants. Eight rows with the days since, one press a row. One small photograph, red tomatoes | not kept yet, its own chat |
| Harvest, part of a bed | none | "The partial bed pill connector is awkward"; then, 1:39 pm, on the drawing without it: "you can actually return the shared bed pills from harvest and inventory" | Nothing. The white handle across the rows picked together stays, laptop and phone. **The drawing to build is `../round-4/harvest-laptop`** | **kept as in round 4** |
| Inventory | `inventory` | Inventory's bars: "Bring them back" | The bars are back | **kept** |
| Successions, Timeline | `successions`, `timeline` | "Of the crops that fill a gap, the one that earns most first: Yes" | Kale $864, carrots $209, bush beans $108 | **kept** |

## Rules settled while drawing, for the builder
- **Watering waits for no dry day.** A zone already too dry goes today; the others go before the day they would be too dry. So Front Field South goes today, House A on Friday, July 9, not Saturday.
- **One ask, two places.** Front Field South's 60 minutes on Autopilot and on Clocks is one ask. A yes on one takes it off the other; Autopilot then asks for six zones.
- **Which bed** holds back the Map's own answer to a press while a find is being marked (`find.js`). It sits on `../map-look/round-8` as it stood at commit 165d69b and changes nothing there. When the Map is kept, run `which-bed/shoot.py` again.
- **Timeline and Successions** offer first what fills a gap of three weeks or more, by dollars, then what earns most. Where nothing reaches a gap (bed 2, open from July 17), what earns most stands first, as before.

## Where the figures come from
- **Autopilot's readings are examples.** Worked out on them: Front Field South 60 min is 0.45 in, 37 points of 1.2 in, so 79% on Sunday against 42%. House A 30 min is 0.13 in, 9 points of 1.5 in, so 66% on Friday against 57%. (Round 1's 78% for House A was too high for 30 minutes at that valve.) Good ranges: soil 60 to 96% (`water-and-steering`, r17), stem 8 to 12 mm (`js/walkview.js`), potassium 180 to 300 ppm for peppers (FAIM in `water-and-steering`).
- **Carrots** in North 10, sown May 24: 55.8 lb, August 2 to 31, at $3.75 a lb. Through the solver, as `../round-4/forecast/figures.cjs` does.
- **Leaned and lowered:** dates and hours are examples.

## Weak, or not drawn
- **His own photographs** of the tomatoes (December 24, 4:43 pm) are in the chat of that day and could not be opened. The small picture is the crop's shared one.
- **Forecast:** sunflowers have two empty stretches; the key shows the first date, August 15 waits behind it. On Asked the key no longer says "Gold Star"; its press has to open with that variety, because the one he grows most is too late by then. The key is 22 px high in a 28 px row: the whole row must press.
- **Successions** still has the same red pills under "You run short of". He approved that page, so they stand.
- **Autopilot on the phone** has only the two dates mended. The stem has no figure for after: "under 12 mm" is the aim, not a promise.
- **Which bed:** beds are 36 px high on the phone, as on the Map there. The phone's Map is still being drawn.
- Harvest and Successions still wear the old Map's tan ground and round beds. They wait for the Map's "keep it".

## Still to ask him (asked 1: December 25, 1:30 pm; not answered with his "all looks good")
1. Autopilot: does a later vent opening wait until the heat has passed? Advice: yes. The walk's own rule refuses later vents once a house reaches 85°, and Saturday is 91° outside.
2. Clocks: do an offline clock's waiting minutes lapse after the day, and ask again? Advice: yes.
