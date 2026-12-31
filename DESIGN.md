# The design rules

*Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. Not open source: see [LICENSE](LICENSE).*

Every build that draws or changes a screen follows these. This page is the one statement of them in the repository. A T2 or T3
pull request that adds or reshapes a screen has a line for each rule that applies: how it meets it, or which rule it breaks and why. T1 polish owes no lines.

The numbers of the scale are held by a check, `tools/scale.mjs`, which runs on every push ("scale", in the fast checks) and
fails on a size, a corner or a speed that is not a step. [How the scale is held](#how-the-scale-is-held) says what it reads
and what it leaves alone.

## Which rules hold for which page

The planner is changing its look one page at a time (from December 2026, #1302). **A page is wholly old or wholly new, never half.**

| | Holds |
|---|---|
| The bar over every page, and any page built again from a kept drawing | [Pages of the new look](#pages-of-the-new-look), below |
| A page not yet built again | Everything from [The five rules](#the-five-rules) on |
| Both | [Words](#words), [Crops](#crops), [Loose ends](#loose-ends), and three colors: the sage ground, the gray of small words, the green main key |

When the last page is built, the older rules go and the new ones are this page.

## Pages of the new look

Made from the shared parts: `css/parts.css` holds the sizes and colors, `js/parts.js` builds them (`LRFParts`). A new page puts the class `np` on its own
root and has no size, corner or color of its own. What only one page has goes in a sheet of its own, `css/page-<name>.css`, which `index.html` loads after
`css/parts.css`, as the farm walk's and Today's do, and its class names begin with the page's (`np-map-day`, not `np-day`), so that no page restyles another; the Nursery's and the Forecast's still stand at the foot of `css/parts.css`. The old and new sheets never
reach each other's pages: every name in the new ones begins with `np`, and `css/app.css` never says it (`tools/scale.mjs` holds that, and the steps).
Drawings and the owner's words: `docs/design/parts` and `docs/design/round-4/FAMILY.md` on the branch `design/all-together`.

**The steps**

| | |
|---|---|
| Letters | 13, 15, 16, 20, 30, 48, 64. Instrument Sans in two weights, 400 and 600. 13 for a second line under a name, 15 for words, 16 for a name in a list, 20 for a card's title or a figure, 30 for the page's title, 48 for the one figure a page may lead with, 64 for one thing only: the single number being set on a page (Harvest, Watering clocks, Feed, Sow more). Nothing under 13, except in the Timeline, the Forecast table and labels on the Map |
| Corners | 8, 12, 18, and round. 8 for a photo or a side of a switch, 12 for a key, 18 for a card and the bar |
| Gaps | 4, 8, 12, 16, 24, 32. Cards stand 12 apart; inside a card the margin is 24, on a phone 16 |
| Keys | 48 high, 40 in the bar and on the Map, 56 for the main key on a phone |
| Movement | 120 ms for a press, 240 ms for what arrives, one easing, none when the computer asks for less. The green of the bar alone takes longer, 300 to 400 ms, for the way it travels. It answers a press or says that a figure changed, never for show |

**One color, one meaning**

| Color | Says |
|---|---|
| Solid dark green | The one thing to do, one key to a card, and the page you are on in the bar. The same act said again elsewhere is pale green with green words. A second choice is tinted, with no outline. An outline means a value that can be changed |
| Green, four steps | Growing, planned, done, good. Stronger is more |
| Green, pale teal, slate blue | A kind of crop: vegetables, microgreens, flowers |
| Orange red | Needs you now. One solid orange shape to a card, or to a line in a list, the rest words. Never a past bar, never today's mark, never a crop |
| Amber | Watch it: between good and late |
| Blue | Water; vents and fans cooling a house; the frost months of a bed on the Timeline |
| Slate, pale slate | More than wanted; none, or short |
| Each crop's own color | On the Timeline only |

A tick means done and nothing else. Past is quiet, today is strong, what is to come is paler still.

**Light and land** are drawn where they say something, never as decoration. Light says hot, cold or night. Height lines say where the ground rises. A figure says it too, so nobody
has to read a color.

**A window over the page** (`LRFParts.sheet`) is 560 wide, or the phone's width less 16 at each side. Its name stands over one gray line, and the cross at the right is its one way out, with Escape: no Done beside it. Both stay in sight while a long list scrolls. A key in it does something to the plan or the device. The window that asks a question before a change keeps Cancel and its main key.

**The bar.** One line, 56 high, the same over every page. First the Map, with its sign and in green letters: the place to come back to from every job. Then seven words:
Today, Plan, Nursery, Houses, Field, Harvest, Crops: the way a crop goes, and last its figures. Each page stands with the work it is used in: the Forecast under Plan, Seeds under Nursery. Harvest runs Harvest sheet, Inventory, Orders, Kitchens, Invoices. The word you are on is solid green. Houses opens on Climate, with Water and Equipment beside it; Field opens on Water, with Fields before it and Equipment after. Water and Equipment are one page
each for the whole farm, so they stand under both words, and on Water the zones of the word pressed come first. A farm with no house has no Houses. **The drawer** (`js/drawer.js`): the pages of the open word stand in one row that opens under it, 40 high, from the
word's left edge, or as far right as they fit. The bar and its drawer are one white shape. The page on screen is a pale green pill under the solid green of its word, and it slides from page to page.
The drawer stays open while its word is open: a page is one press away and is never looked for elsewhere, in the bar or beside a title. Only the Map, one page, has none. Today's day, rest of the farm
and whole week, the Nursery's pages, Crop figures, Inventory and Invoices stand there too. What is on one page alone (Water's This week, Feed and Clocks; a house's Now, Season and Set up) stays on that page.
**Nothing in the bar moves aside for anything else:** each word keeps the room its bold letters need. When you press another word the green slides there, the edge in front first, and slows down without a bounce, and
the word's pages come down from under it; the page below fades in (`js/barglide.js`). A part of the farm that is switched off takes its page, or its
word, with it and leaves no gap.
At the right stand Find as its sign alone, Loose ends while something needs you, Undo and Redo while there is something to undo or redo, and Scout. The farm's name opens the farm's page, and is green while that page is open.
**While all is well the bar says nothing about saving;** any trouble stands there in words and is pressed there. A count that waits on a page (orders to review) shows on its
word until the drawer with the page is open. Below 1400 a whole thing leaves: the year, the words Undo and Redo, then the rest in the order `fitHeader` gives (`js/main.js`).
Nothing wraps, and no letter shrinks.

**The browser's Back is a way back too** (`js/back.js`). Every page of the bar is a step in it. So is what opens within a page, once `js/back.js` is told how to read it, open it and shut it: a garden and a card on the
Map, a house, a tab. A new page with parts of its own adds them there.

**A card gives one answer first:** the answer, one picture, one row of figures, three totals at most, one key. A figure that hardly changes from day to day becomes a total. The rest
is one press away.

- **Three sizes of letters to a card:** 30 for the answer, 20 for a name or a figure, 15 for all the rest, and 13 in a chart. The other steps belong to the page: its lists, its bar and
  the one figure it may lead with.
- **Everything starts on one left edge,** and gray words stand under the figure they explain.
- **A photo earns its size:** small beside a name (square, 40 or 48, with a small corner), round in a chart, on a bed or on a bar, large where the grower judges by it, like a leaf.

**The page.** Title at 30, what is on this page alone as tabs beside it, its keys at the right edge. Its word's pages are in the drawer. Under Houses the row of houses stands over it. Then cards on a grid of
12: a card is as tall as what it holds, its key follows the words by 24, and spare room gathers once, at the foot of the page. A list you work from has no large job:
every line at one size, grouped by what is done together. The chosen row is pale green, one row, never a group. A thing stands in one place on a page. No job needs a
swipe, a hold or a drag. A slide to send only for the large climate and water changes.

**Before a page is shown to the owner** it is held to these rules at full size, on a laptop and a phone, with the farm's own figures where there are any, beside the page it replaces.

**Charts.** What rises and falls along one line and helps decide something is drawn as hills, by one part (`LRFParts.land`, `js/landchart.js`): a night, a week, a season, a
field. Where many things are compared at once, rows, bars and cells stay: the Timeline, the Forecast's crops, open beds, trays.
A crop's weeks in the Forecast are one bar: its color runs from the middle of one week to the middle of the next, deepest in the crop's own fullest week, and a figure stands once, in the middle of the weeks it holds for. A pointed week says its own. Where the color says what kind of week it is (picked, under, still to come), it changes at the week's edge.

- **Amounts that belong to one week each, set against another amount, are bars** (Look Back, `js/lookbackpage.js`): nothing lies between two pickings, so no slope is drawn there. The white bar is what was forecast and it fills with what came; the months stand a little apart, and the season's sums are the key. A week that came in is dark, one that fell short is pale with the white above it, and a week that is not known is an empty bar, never nothing. Its greens are the hills', without their lines.
- **Two years of one crop are two bars, one over the other** (Sold, `js/soldpage.js`): last year pale and whole, this year's plan white with a green line, filled dark with what has sold. In the list they lie, so that a long list of crops can be read down; on the open crop they stand, two to a month. The three sums above the list are the key.
- **The title is the answer** ("House B reached 106°"), and the chart is read without a guess: a scale with its unit at the left, every figure straight under its hour, week or
  month, what it adds up to at the right. An edge goes through every reading. A reading that is missing leaves the ground open.
- **The hills are one green**, pale at the back and dark in front; here the shade says which is nearer, not how much. A kind of crop keeps its own color: vegetables green,
  microgreens pale teal, flowers slate blue. Blue is water, slate the ground under its dry line.
- **Light says hot, cold or night,** and a figure says it too. It never moves.
- **A mark stands on its exact reading,** on a thin stem that leaves the edge free: one dark, or orange red where it needs you, the others white. Figures and marks that would touch
  give way by themselves, the ones that matter last.
- **One pale band** runs through the hills and the figures, for the one hour, week or month that matters.
- **No dashed or dotted line, and no line between months:** every other month is lightly shaded.
- **Figures are never drawn as dots,** in rows, rings or fields: they have to be counted. A solid shape that fills or rises says the same at a glance. One mark for "now", a plant at its spacing on a bed and the row marks on the Map's beds are not figures and stay.
- **What one page alone needs in the picture** it draws there itself (`own`), behind the hills or over them, and the marks keep clear of it. The hills, marks and rows stay the part's.

**On a phone** (700 wide or less) every page has the same top and the same distances: 16 at every edge, 12 from one row or card to the next, 16 inside a card.
What is pressed is at least 48 by 48; keys side by side at 56 for the last step.

- **The top**, in this order: the page's name at 20 at the left over one gray line, the page's own keys, Scout last (`phoneHead`; a back key of 48 before the name on a page
  opened from another). The day can be the name, and is then pressed to pick another; on the Map it is at 30, with "Map" under it (at 20 under 360 wide). Under it the page's
  own tabs, words with a line (`phoneTabs`); the other pages of its place are in the drawer. Nothing else stands over a page. Undo and Redo are under More.
- **Trays and houses are known by a picture**: a job to sow and a crop in the Nursery carry the tray in the shares of its varieties (`trayPic`); a house its own shape and the color of its
  crop (`houseOf`).
- **The bar stands at the foot**, 64 high, the same under every page: Today, Map, Nursery, Houses, Field, Harvest, More; a sign over a word, the place you are in on pale green. Under 344 wide seven keys would be too narrow to press, and the Nursery stands under More. A place leads only to pages that fit a phone, and one whose part of the farm is off leaves no gap. What waits is counted on its place: orders to
  review on Harvest, Loose ends on More.
- **The drawer** stands over the places, 48 high, in the same white bar: the pages of Nursery, Houses, Field and Harvest. Today and the Map are one page and have none, and what is under More goes back to More. While a crop is picked, a watering written down, a zone set up or a tank filled the drawer is shut: its keys stand at the foot, and Back is the way out. A message with its Undo stands clear of a page's keys at the foot. The foot holds
  these two rows and no third: a page's own keys (Needs a yes, Tonight, Walk; Tanks, Clocks, Meters; the answers on Fields; a house's Air, Water, Crops) stand under its head.
- **More** holds Undo and Redo with what they would change, the Timeline, Successions, the Forecast, Crops, Find, Loose ends, the farm's page and the full planner, one line each with what it
  says now. Scout is the key at its top, as on every page. In the full planner "Phone", at the left of the bar over the page, comes back.
- **Trouble with saving** stands on a line of its own over the bar, on every page, in whole words, and is pressed there. While all is well there is no line.

| Part (`LRFParts`) | For |
|---|---|
| `head`, `places` | On a computer, the page's title with its own tabs and keys; the row of houses |
| `phoneHead`, `phoneTabs` | A phone page's top: its name and keys; the page's own tabs |
| `trayPic`, `houseOf` | A tray in the shares of its varieties; a house in its own shape |
| `tickRow` | A job to tick, with its picture |
| `card`, `tile` | A card with its foot; a crop's photo |
| `key`, `segment`, `stepper`, `figure` | A key in its four looks; a choice of view; minus and plus round a figure; the same with a figure that is typed |
| `week` | The days of a week, one line each: name and date, what it holds, the day on screen in green, late work in orange |
| `scale`, `photo`, `beds` | One question's answers in one bar; a photo to press; the beds of a place, to say where something stands |
| `land` | A chart drawn as hills, with its marks and its rows of figures ("Charts") |
| `icon` | One line weight |

**On the Map a bed is a drawing** (`js/mapdraw.js`), and Harvest, Which bed and paper draw their beds with it. Its corner is a fifth of its width at every size, its photo's too.
Letters on a bed go by how thick the bed is, one size for the whole farm: 11 to 14.5 from the whole farm, 18 near. Never under 11: then the words go, and come back as he zooms in.
Its greens are the four above in the shades a body of light needs, named once in `css/page-map.css` (`--np-map-…`). An orange tag on a bed: two plantings are booked on the same ground, or a bed
with something to settle while Loose ends are walked.

**An estimate is a soft shaft, not a bar**: the likely first pick on a bed's card (`js/winterlight.js`) fades at both ends, on the same months as the year above it, for a range has no hard edges.

**A bed from above is one drawing** (`js/mapdrip.js`): a bed's card (`js/mapbed.js`) draws it to scale, its rows left to right, each planting on its own part, and the crop card on the Timeline (`js/cardbed.js`) draws the same ground, rows and plants with its measurements.
A plant is a dot with pale room round it, at its true spacing; the drip lines lie over the room and under the dots. One planting in the bed has its inches written on it, from plant to plant and from row to row; plantings that share a bed have their names there.
The Map lays the same drip lines over that bed's rows (`draw.tape`).
Every line lies on whole pixels of the screen and all are equally thick. They are drawn in SVG, for a browser rounds a box's edges by itself and two lines then differ by a pixel.

**The Map's drawer** (`js/mapcard.js`) is the one place something slides in from the right: a bed's card, All details of a tower or a crate, Find. It is as tall as what it holds, at most the page; the farm is never
drawn again for it, the open garden stands aside. It keeps the keyboard while it is open, and gives it back to the bed or the farm it came from. Paper (`js/mapprint.js`) is the Map as it stands,
on white, with little ink.

**A garden's settings** (`js/gardencard.js`) stand in the same drawer, opened from the garden's name in the head. One row a setting, its name muted on the left and its value on the right: a key with its list under it, a stepper, or plain words
where nothing can be chosen. A change waits: what it moves is said in a pale green block, and Cancel and Save stand under it, in sight however short the window is. While it waits the rest of the Map rests, and a press beside the card does nothing.

**Edit layout and the garden maker** (`js/layoutpanel.js`, `js/gardenmaker.js`, `css/page-layout.css`) are the ground on the left, to the window's edges, and one panel beside it that holds whatever is picked: a garden, a bed, a group of containers, a garden being made. A figure is a row of its own, its name muted on the left, minus and plus round a figure that is also typed
(`LRFParts.figure`). A grip on the ground says its own figure, and the same figure in the panel follows it. What changed waits in a list at the panel's foot over Cancel and one solid green Save that counts the changes; with nothing waiting there is only Done. What is asked before saving stands with the change it belongs to.
A new bed has an empty bed's look: pale green means a crop is growing. A bed that has to stay has an orange edge until the question is settled. From 2,400 wide the rows under More stand open. On a phone the maker is two pages: the four numbers, then the picture to lay it on.

**A crop in hand on the Map** (`js/mapplant.js`, `js/mapmove.js`), to plant or to move: the beds that suit it are lit, the best one brightest, each with its one reason in it; the rest of the farm steps back and is still pressed
and answers. What will happen is said at the foot, where the season stood, beside its one green key; nothing is written before that key or the hand let go. A press by a lit bed means that bed. Every refusal
says why, and everything it does is one Undo. **The farm arranged** (`js/maparrange.js`) stands at the foot the same way: a garden follows the hand and is set down clear of the others.
It falls in line with a neighbor's edge, touches it, or stops at the gap chosen for the whole farm: a line or a filled gap shows which, and Ctrl leaves it free. All the page shows is ground, and past its edge the ground moves on.

**A big field on the Map** (`js/mapfold.js`) is laid in rows when its beds would come out under 20 pixels wide in one: the fewest rows at which a bed is 30 wide and shows its number. A row ends at a full ten and a
wider path follows it. A bed's word comes before its number: where the beds are too short for both, the open ones and those with a short word still say theirs. A word never stands on the path. Every ten opens as a garden does.

**The Map on a phone** (`js/mapfarm.js`, `css/page-mapfarm.css`) is not a smaller drawing of the farm. A garden is a tile, 52 high and three to a row: its whole name at 13, on two lines where it needs them, and its beds under it, those of the list below lit and counted. Under the tiles a sheet comes up over them, with This week, Open and Plant on top and a line for each thing.
A garden that is opened is one strip of its beds, each with its number and photo, on the garden's ground; then one card with a line a bed: number, photo, name, and at the right a word over its date. Beds side by side that say the same share a line. Every line has its number, photo and name in the same columns. No bed is a box of its own with words in it.
What is planted or moved stands at the foot with its two keys, and the beds that take it are the list. The drawer, the season and the question come up from the foot as sheets.

**The harvest sheet** (`js/harvestpage.js`, `js/harvestbed.js`, `css/page-harvest.css`) is the walk on the left and the garden to pick in on the right. A stop is a garden, its number on a thin line that runs down the list; a crop is one row with its photo, its beds, the amount and who wants it. On the right the crop in hand stands in one pale green band: the amount in a box,
the one green key that records it, and one other key beside it (Only part, All beds, Leave at 17 lb). Under it one line says what to do ("Cut the heads in color"), and the crop's beds lie under each other with their plants in their rows, seen from above: in full color on a greener ground as far as they are to be cut, faint after that. Over each stands its number, how far and how many, and one large figure, its share of the bed. A crop that is picked over again and again has its whole bed in color and no share. Only part turns the ends of the colored part into white handles that stay under the finger. Short is said in orange words; a tick means picked.
An amount nobody has weighed yet, the forecast, is gray in the box. Towers and crates have no rows and are one strip each. On a phone the list and the garden take turns, and the two keys stand at the foot. **What was recorded is said where it was pressed:** the key reads "73 heads picked" for a second, then the line at the foot of the list says it with Undo, or with no signal that it is on this phone. On a computer Undo stands in the crop's own row. **The plants are small pictures** (`js/bedplants.js`, made by `tools/bed-plants/`) in light from the upper left. They stand in beds only; a crop in a list, a card or a head is its photo.
What the sheet has no line for (another day, culls, a planting that is not listed) is recorded in one window (`js/harvestform.js`), the same from every page. What the day has recorded stands there as photos, each with its amount and a pen on it: pressed, that one has the window to itself to be corrected.

**Towers** (`js/towerspage.js`, `js/towersheets.js`, `js/towerpic.js`, `css/page-towers.css`) stand side by side as they do in the greenhouse, all to one scale, each a drawing with a plant in every port that is planted. Beside a tower a thin line runs along the sections of a variety, with its name and its count; whole towers come before those that are shared.
The varieties are keys at the top with their count, each opening its window, and the one green key says how many plants it puts in the plan. Under the towers lie the rockwool sheets, 14 rows of 7, a row in the color of what is sown in it and an empty one in outline; a last sheet of three rows or fewer says so in red.
On a phone one tower fills the page: its sections are numbered from the top and the next to plant stands in a green outline. A press on a section says it is planted down to there.

**Crates** (`js/cratespage.js`, `js/cratepic.js`, `css/page-crates.css`) are drawn from above, three at a time and to scale, with the net over them and a round photo of the flower where each plant stands; the whole row lies small under them, with a green window on the three. Beside them each flower has its count and a choice of every other square, one or two to a square, and small drawings of the ways the flowers can share the crates. Crates planted alike on one day are one key at the top.
On a phone one crate fills the page between its neighbors. The flower in hand is bright and the others faint, and what is planted is drawn as young plants.

**Fill Short Weeks** (`js/shortpage.js`, `css/page-short.css`) stands a crop's months side by side, a tile a week, each filled as high as there is to pick: pale green for what is planned, orange where the week is under the grower's limit, deep green for what the planting shown would add. A small key over the weeks names the three, and every figure on the card has its unit. The green card beside them is the planting for the week pressed: its picture, the week's amount now and with it, its dates, the rockwool sheets or plug trays to start, where it goes and how many plants of each variety. A week that is not short says where its picking stands instead.
On a phone the card comes first, then the limit, and the weeks lie five across under their month.

**What lies behind the Map** (`js/mapland.js`, `js/mapterrace.js`, `js/mapscene.js`, `js/mapback.js`) is a backdrop: it fills the page, stays still while the farm is moved, and is painted once. Every other page, and the Map on a phone, has the same land in the light green, very faint under its sage (`.np-quiet`), always at one strength and whatever the Map shows; a farm without a place has the sage alone. A drawn picture (lily pads, a river valley, a carved swell) needs no place, and while it is chosen its pale version lies there instead.
Nothing that is read lies on it but a page's title and its keys, in darker small words (`--np-mut-land`).
The light comes from the top. On the light greens words are ink, on Deep green, Terraced fields and the drawn pictures they are white and the green key turns pale. Where words stand on the land the lines step back and the ground is held light or
dark enough for 4 to 1 at the least. What has a sheet of its own (the bar, the season at the foot) is white and does not change with the ground.
**A garden's beds lie on a ground of their own** (`js/mapdraw.js`, `GROUNDS`): green glass, or soil where the grower chooses it, lit from the upper left, with a lit edge and a soft bloom that falls on the land and never on a garden beside it. The whole farm lets a
little of the land through; an opened garden does not. Words that stand on it are white and keep 4 to 1. On paper a garden is a white card.

**Towers and crates on the Map** (`js/mapcrates.js`) stand on the garden's own green with soft hills behind them, their words in white on it. From the whole farm a row of towers
is one real tower, as grown as its plants are, with how many there are under it. Opened, every tower stands with those that are picked the same day, on as many lines as let
them stand tallest. A crop's crates are its photo, its name, its next day and a small square each: its photo while they are picked, green while they grow, an outline while they are
to be planted; what is done is left out. Where a figure is asked, or beds come forward, a tower from the whole farm is a round bed again, since each then has an answer of its own.

**Outdoors** (`js/outdoors.js`, `css/page-outdoors.css`) is a phone's page for full sun and wet or gloved hands, and has rules of its own, because sunlight takes tints and thin lines first. White is to read, one solid green is to press, deep bay is the frame, and nothing is said by a tint. No letter is under 20 px and no key under 56, but for the count on the key that opens it. The one figure of a page is 96 px, 64 on a narrow phone. Second keys have an outline. The green key is the ground the page stands on, with two low rises for its edge; it says "Saved" where it was pressed, and for that moment hears no other press.
It lies over Today or Harvest as a layer and not as a window, so that changes from other devices still come in while it is open.

A list, a tag, a switch, a box to type in, a ring and the other charts are drawn but not made: the first page that needs one makes it here, as a part.

## The five rules

*From here on: for the pages not yet built again.*

1. **One frame for every page.** A page that is read has one width in one place (`--frame`), so its title does not move from
   tab to tab. Climate stands as wide as the header over it (the grower, Dec 16, 2026). Where a page is wide its parts stand side by side (Water's boards in two columns, Nursery supplies beside fertilizer, the page that changes the benches two-up). A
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
4. **One list for what needs the grower.** Loose ends, in the bar, in two kinds: needs you (counted, in orange) and when
   you have a minute (not counted). Its key is in the bar only while something is counted. A state of things (seed on order) is a filter on its own page, not a notice. A flag
   stands on the row it blocks and opens where it is mended.
5. **One scale under everything**, below.

## The scale

- **Type**: 11, 13, 15, 18, 24, 32. Two weights. One typeface on the screen, Instrument Sans, with a capital on every word
  of a heading, a tab, a key, a column's title and a short label ("No Jobs"), and sentence case in a sentence. The style sheet does it once
  (the end of `css/parts.css`), so the words are typed in sentence case in the code; a unit and a name the grower typed keep their own
  letters (`UI.units`, `data-own`). No condensed title, no second face for figures, with tabular figures down a column. A figure the grower typed is
  ink and bold and a default is grey. Printed sheets keep their three typefaces (Bricolage Grotesque, Instrument Sans, JetBrains
  Mono) until they are redrawn. The sowing report (the tray map, `js/traymapview.js`) is redrawn: Instrument Sans alone, in ink,
  sizes in points.
- **Two densities on those steps.**

| | Roomy: a list that is ticked (Tasks, Loose ends, a card's rows) | Dense: a table or a chart (Timeline, Forecast, Successions) |
|---|---|---|
| Page title | 24 | 24 |
| Card or section title | 24 | 18 |
| A row | 15 over 13 | 13 over 11 |

- **Space**: 4, 8, 12, 16, 24, 32.
- **Corners**: 4, 8, 12, 20, and the pill. 4 for a tick or a tag; 8 for a control; 12 for a photograph, a part inside a card,
  a menu or a hint; 20 for a card, a popup or a sheet.
- **Controls**: 32 high on a page, 28 inside a card or a table, 44 for anything pressed on a phone. A button does something:
  main (green, `--look-key`), standard (white, bounded by a hairline ring) or quiet. A link goes somewhere and is underlined. One switch: a
  track, the chosen side raised in white. One filter pill: the chosen one a tint. A round tick finishes a job; a square tick sets
  a yes or a no. A box in a table row has no ring until the pointer or the keyboard is on it; every drop-down keeps room for its
  arrow. Scroll bars are thin.
- **Colour**: the page is a soft sage (`--look-ground`), never cream; what is drawn on it is a warm off-white (`--raised`, `--np-sheet`), and a key or the bar a little lighter (`--np-white`). Pure white over a whole page glares: it is for paper and for the Map's own sheets. A drip line is one plain black
  line, `#0d1410`: in the picture of a bed only, never a panel, a control or a chart. A pale crop is deepened in its own hue until it stands clear of what it is drawn on. Green is for the one main
  button of a screen, ink for today, and neither for "chosen". The ten family hues are for crops and nowhere else. An amount is ink, lighter to darker. Orange means "look
  here now": the thing picked, today's line, where a drop will land, what is late or needs the grower. How a thing stands is
  a dot and a word: green (done, room to spare), amber (short of something), red (cannot be). One amber. Never a coloured
  panel.
- **Depth**: what the planner draws on the ground is an off-white plate with a soft fall and a hairline ring, never a border. The
  ground of Edit layout runs to the window's edges, with the header, the library, the tools and the season as plates over it,
  12 in from the window (`--gap-plate`); the farm's photo runs under them, never over them, and the page never
  scrolls sideways. Water is cards on the ground; Forecast, Nursery and Successions are one white
  sheet. A floating thing has the strong shadow.
- **Motion**: 120 ms for a press or a tick; 240 ms for something that arrives or moves; one easing; none when the computer
  asks for reduced motion. **A picture may move without end where the thing it shows does** (the grower's word, Dec 16, 2026): clouds, rain, snow,
  stars, mist, a fan that is on, a heater that is on. It moves at the thing's own pace, it says nothing that the words beside it do
  not, and it stays in the picture: never a control, a figure, a chart or a notice. One exception, kept as drawn (Dec 23, 2026, #1259): the glow
  around Scout moves while she speaks, because it shows whose turn it is. And one thing nobody sees moves on every page (#1393, `js/awake.js`): a dot of two pixels in the
  color of the page, so that the screen doesn't doze and the first touch after a rest answers at once. It stops a minute after the last touch and with the page out of sight; a phone and paper have none.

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
| A button | `.btn`; `.btn.primary` (or `.btn.main`); `.btn.quiet`; `.btn.small` | Standard is bounded, main is green, quiet has no edge. 13 px, weight 600, corner 8 |
| A switch | `.seg` | A track, the chosen side raised in white |
| A switch that works a thing in a greenhouse (Climate only) | `.cl-rock`, `.cl-lever`, `.cl-run`, `.cl-key` | The switch above, 44 high, its track sunk and its key standing on a lip; a run is a round key with its minutes round it. The grower asked for controls that feel like controls (Dec 16, 2026). Never for a choice of view |
| A setting that can only be looked at (Climate only) | `.cl-mode` | A word in a pill, Auto, Off or On, where the switch will stand once the house takes changes. Never a switch that does not answer; what is in the way, and where to change it meanwhile, is said once over them |
| What is changed and not sent (Climate only) | `.cl-ask`; on a house's own page the bar at its foot | The one orange edge of the page. On the page of all houses it takes the place of the bar of hours while it waits, so it lies over no switch. On that page orange is kept for this, for what is wrong or not known, and for the hour in hand: a suggestion is a white key in ink, the air now a filled dot, a set point a ring that can be moved |
| The headline (Climate only) | `.cl-brief`; the rules in `js/climatesay.js` | One sentence at 24, what follows from it at 15. It leads by a fixed order: a house in trouble, wind, the night, the day. A tick where only the grower can say it is done; trouble that a reading shows has none, and goes when the reading does. What it says is not said again under "Needs you" |
| Tonight's lows (Climate only) | `.cl-lows` | A bar for each house, standing on the lowest outside and reaching the lowest inside, over the frost. Warm yellow: a heater holds it there |
| A filter pill | `.chip` | A pill; the chosen one a tint, its count at 4.5:1 |
| A box to type in or choose from | `.field`, `.fld` | As high as a button beside it |
| A menu | `.menu-pop` | Floating, corner 12 |
| The "?" of a page | `LRFPageHelp.key(title, rows)` | The bar card, opened by a round key beside the page's name: what a grower comes to do there, a row each, and "Show me", which rings the key on the page. A single word or figure keeps its own hint, below |
| A hint and its "?" | `.hint`, `.help-btn`; in a script, `LRFUI.help(lead, from, more)` | Floating, corner 12; "?" is a round button of 26 (square, 30, among the Timeline's tools). The hint says what the page's standing paragraph said, then what each of the page's controls does (the words a control shows only under a pointer) |
| A sheet and its foot | `.dialog`; `.sheet-foot` (or `.dialog-actions`) | Corner 20, 24 of padding. The foot: the way back at the left (`.back`), then Cancel and the one main button at the right |
| A page's line of figures | `.frame-figs` | 13 px, the words in grey and each value in ink and bold. In a narrow panel the figures stand one to a line |
| A plate | `.gc-plate` | The ground a picture inside a card is drawn on: the page's grey, corner 12, 12 of margin. The bed on it is white in the year, and green from above, as on a bed's card on the Map. It keeps its height whatever it shows |
| A measured distance | `.dim` | A hairline with an arrow at both ends and the inches on it, in ink; orange where it does not fit. Too short for that, the arrows point in from outside. Pressed, its figure is typed. In a picture only |
| Photos | `LRFPhotos`, with `.np-end-short` | The bar card opened from the farm's page. The varieties planted with no picture, a key each; the ones that have one stand behind one line |
| Loose ends | `LRFLooseEnds`, with `.np-end` and `.np-end-line`; its rows come from `LRFPanels.looseEnds()` | The card its key in the bar opens, over the page at the right and from below on a phone. A thing to a row, with its picture, what is wrong and one key |
| A card a key of the bar opens | `.np-bar-card`, on `LRFParts.sheet` | 600 wide under the bar at the right, with the page still in use beside it; a sheet from below on a phone |
| Print | `LRFPrint.open(sheet, { day, week, form })`; a sheet is drawn with `LRFPaper` | The one window every Print key opens, 1040 wide: what (a key a sheet, the one on screen green) and when at the left, the real pages at the right, and one green key that says how many. Nothing to print is one sentence and a key to the next day that has some. On a phone the pages stand between the controls and the key |

A control's height is one of three, named at the head of the style sheet: `--control` (32, on a page), `--control-in` (28,
inside a card or a table) and `--control-phone` (44, anything pressed on a phone).

- **A row**: a photograph 40 px square, a name over one line of detail, one word at the right. A variety's photograph stands
  wherever a variety is named.
- **A date**: one calendar. It says what a day would move before the day is picked.
- **A delay** (#759): the calendar asks the save's own checks first. A shortcut that would be refused is not shown (the first day that works stands in its place), a refused day saves nothing and names the crop in the way, and a day that changes the season's amounts, or that the save takes with the ground still booked twice, is said in one line and saved by its own button.
- **A place a carried crop fits** (room for a crop): the opening lit white with a 1 px orange edge, and the planting drawn in
  it as the Timeline draws any planting, on the first day it can go. Everything else on the page at half strength.
- **A sheet**: 520, 760 or 960 wide. A title, one sentence, the boxes, what the change will do. One foot: the way back at the
  left, then Cancel and the one main button at the right. A sheet that changes nothing closes with "Done". No × as well.

## Where the frame stands

The bar is described above. On a phone, and on a window 860 high or less, the plates stand closer to the edge.

**Today** (`js/today.js`) fills the window and draws what `LRFSowView.desk.page()` gives it; it works out no figure of its own.

- **The week, three totals, one list.** On a computer the days are seven keys over one landscape, whose hills stand as high as each day is busy: the date, the day's name,
  up to three of its crops, and its jobs by kind, or what is late. A narrow key says its jobs as one figure. The Nursery has the same keys (`LRFParts.week`); a phone keeps its short strip. The totals add up the list under them, and one pressed shows only its own jobs. What does
  not fit in three is one total, "more jobs", with its kinds named.
- **Climate's headline stands over the day** while it is an alert: one line under the days on the pale slate of late work, its sentence, what follows from it, "Open Climate" in white and a quiet "Not today". No solid key, so Scout's Start keeps the one there is.
- **A row ends on one line:** the ring, the crop, the job and its place, how much, then what the grower has to know before starting (seed short, days late, sheet and rows).
- **A job's card** takes the middle column on a computer and stands at the foot on a phone: what it is, one main key, "Put it off", and the rest under More.
- **A planting's bed is a control** (`js/bedrow.js`, `.np-bedrow`) on a planting-out job and on the planting's card: its plants in their rows (`js/bedplants.js`), a white grip where they end, bare ground after it. The figure over it can be typed; minus and plus come once it was touched. Under it stands one line, what the plants should give and from when. Where a number is given another way, as to Scout, the same bed is shown with no grip.
- **What got done** (`js/todaydone.js`, `css/page-done.css`) is Today's page Done and the page of any day gone by: a photo a record in groups by kind, the amount on a white label at the photo's foot, name and place under it. The label is dark green once an amount
  was just saved. A record opens in the side column on a computer and from the foot of a phone, with one large figure to type where the amount can be corrected. It keeps nothing of its own: it reads the harvest entries, the waterings and the jobs.
- **A job done in several presses** is a photo for each, with its place, and each is taken back by itself.
- **Coming up** says under a week's jobs how many of its sowings have no seed, in small orange red words.
- **Sowings over two weeks late stand on one line under the days** (`.np-missed`): how many, since when, up to five of their crops, "Drop or Move". It opens a window of rows; the answer to a press there, with its Undo, stands at the window's own foot.
- **A short day goes on** to the next jobs, which have no ring because they are not due. More than four late jobs stand behind their total while the day has work of its own.
- **One solid key:** Scout's Start gives way to the card's key while a card is open.
- **Beside the jobs, only today:** the houses (`js/todaycards.js`, by what Climate last read) with the one that needs the grower on the dial, and this week's picking against what is
  recorded. A card with nothing to tell is not drawn, Coming up in four weeks with no job and the benches with no tray among them. How hot a shut house would get is never said, because the estimate counts no vent.
- **The jobs of a house** (the greenhouse season's, what the farm walk left, leaks, To dos that name a house) stand last in the list, with their place. A walk's job is its week's and
  late from the next Monday; one with no day is never late.
- **What the season asks for** (`js/todayseason.js`): the zones too dry by Sunday, the driest by day, with a yes to the extra run they need; the crops that run out, with the bed that
  fills their weeks and the last day to sow it; the revenue a week. The chart of what runs out stands in whole months, its figures by month adding up to the total as the Forecast rounds
  it, and each sowing is named at its fullest week by its ground and the day it is sown. They are drawn on the land chart. Water stands on the day while it asks. Before the year's first picking, with no
  house that needs the grower, Running out leads over both columns with Tonight and Revenue under it, from two weeks before its last day to sow. On a phone it is a card then, by months, and a line for the rest of the year.
  Which bed fits is worked out by `js/weekstofill.js`, a little at a time, for this page and the Forecast.
- **Rest of the farm** (`js/todayfarm.js`) is one press from the day: short seed, the open beds as a short list (which bed, from when, what fits), the walk's finds, the room on the benches once trays stand there, and
  what the season asks for. The number on its tab counts the cards that ask
  for something soon. Every figure is its own page's (the order sheet, Openings, the walk, the Nursery), and a card with nothing to say is left out, with the rows closing up. On a phone
  each is one line at the foot of the page.
- **Arrange** (`js/todayarrange.js`), on a computer, says which cards stand beside the day's jobs: three at the most, dragged or moved with a key, with no sizes. Every other card with
  something to show is on Rest of the farm, so none is lost, and the tab counts one that asks for something. The choice is kept in the browser. With none made the page chooses.
- **Four screens.** Below 1400 wide one card stands beside the jobs and the others are on Rest of the farm; Arrange and the photos on the totals leave with them. From 2400 the day
  has every card of the farm, the days of two weeks, and the week to come under the jobs, so Rest of the farm is no longer a tab and Coming up is not needed. The arranged cards stand first.
- **Putting off a job** (`js/todayputoff.js`) is two presses: the job, then the day. The card draws the free days between the crop and the next one in its bed, and each day says what it
  gives before it is pressed. A day that changes only the job's own dates is saved at once; one that moves the crops after it, or the season's amounts, shows what changes and waits for one
  key. One Undo takes it all back. Late jobs can go to tomorrow together from under their list. Whole week keeps the older calendar.
- **On a phone** the day is changed by the strip, the title's calendar or Coming up, and the farm bar stands under the list.
- **Whole week** keeps the older lists under the new head on a computer. **On a phone it is a card a day**, in the order of the week, with Today's own rows: the day's name opens it as a page, one or two
  jobs of a kind stand each on a line, and three or more are one line that says what they add up to and opens. The field's jobs in it are headed by their areas. Late work stands on the day it was due,
  and what is late from before this week behind its total. A day with nothing has no card but today, what is done is one line at the end, and a job opens the same card as on the day. A week that is over is what was done, day by day.

**Every house side by side** (`js/housesview.js`, `css/page-houses.css`) is the page Climate opens on.

- **One line at the top of every page of Houses,** in the same place: All houses, then each house with its temperature, and beside them Now, Season and Set up (`bar` in `js/housepage.js`). A press on a house keeps the page it is on.
- **A section a question** (`js/housesections.js`): Air, Doors, Water, Feed and Health. Each opens with one sentence on how the farm stands in it and the key that opens more, over every house in one order, with the fields or the outside last.
- **Each shows the thing itself:** the dial, the day's curve and the week's one move; the doors as they stand; a zone's week in seven pillars; the injectors and their tanks; the disease a house is most open to, with its photo and what to do. A house's name opens its page.
- **Each house stands over its dial with what runs in it** (`js/housepicture.js`), drawn from its own record with its cover see-through. Gold is heat that is on, green is a vent, louver or fan that is open or running, and neither color means anything else in it. What is not read is faint, and an old reading turns the whole house gray. The words under it say the same.
- **Doors are marked here.** The scale marks both, or the one whose picture is pressed. It writes the mark down and moves nothing.
- **What needs a yes or a hand stays at the left while the sections scroll,** three at most and the rest behind a count, with tonight under it. Below 1400 wide it stands across the top; from 2400 two sections stand beside each other.
- **With nothing in a bed** Water, Feed and Health are one card that names the first planting.
- **An old reading shows no figure** and its place says since when. A house in trouble stands on a pale red ground. With Water off its three sections go.
- **On a phone** it is the houses' temperatures, a key a question that says how it stands and unfolds its houses, one at a time, and three keys at the foot: what waits, Tonight and Walk.

**Fields** (`js/fieldsview.js`, `css/page-fields.css`) is the first page of Field, for the ground outside.

- **Three columns:** what needs a yes and what is watered by hand; the map of the zones; the zone that is pressed, with its week, why, and the way to its clock. Crop health of the field stands with them. Below 1500 wide the pressed zone stands under the map.
- **The map has two lenses:** Needs you marks the zones that end the week too dry, with the extra minutes each asks for. This week colors them by more or less water than last week.
- **Its Approve and Leave it answer for the zones outside only.** They answer in the week's own record, as Water does, and send nothing to a clock.
- **On a phone** each zone is a tile that unfolds, and the answers stand at the thumb.

**Equipment** (`js/equipmentview.js`, the same style sheet) is what runs the water and the air: a clock that is offline first, then the clocks, tanks and Dosatrons, soil meters by garden, what each house has, and what runs when the power goes out. It reads and links; it switches nothing.

**A house's own page** (`js/housepage.js`, `css/page-house.css`) opens from every house side by side and from Today, under the same line.

- **Air first.** The dial, one sentence on how the house stands, and the set points under it. A house with no reading says since when, shows no figure on the dial, and sends nothing.
- **What the grower moves stands apart from what the controller works.** Doors and the shade cloth are marked by hand; vents and heat are switches with Auto beside them.
- **Water and crop health are read here and worked elsewhere:** each has one key to its own page.
- **This week** is the farm model's one move for the house, in the words Water and the walk use, and the day and night air it asks for, with the figure it would be without the move under each. It has no key.
  Where the grower's own lever, no walk yet or none for two weeks, crops with no figures or an old reading stand in the way, it says which and shows no figure. A week not walked yet says so and keeps the air that age and light give. Every house side by side says the move under its air.
- **The last days** is one card with a tab for each chart, and from 2400 wide every chart stands open beside the others.
- **Disease risk** (`js/houserisk.js`, `css/page-risk.css`) lists what the crops in the house are open to, in the grower's order; the pressed one has a sentence, one graph and one thing to do.
  It speaks of last night, since the humidity ahead is not known. A step redraws level, figure and graph as they would have been, with the old level struck through. "Weekly look", "No rule yet",
  "No reading" and "Not over yet" are never green, nor is weather that partly suits a disease nobody has read reports of. Whether a disease is near is not read, so the page never says that none is.
- **Nothing is sent by a step.** What is changed waits in the bar at the foot of the page, which names every change before its key is pressed (`js/climateset.js`).
- **On a phone** the page is Air, Water and Crops on three keys at the thumb; vents and heat, and the charts, open as pages of their own with a way back.

**What comes on when** (`js/housestarts.js`, `css/page-starts.css`) opens from a house's own page, and Controls opens from it. Back goes one step at a time.

- **The temperature is the scale.** Each thing stands at the temperature it starts at, warmest at the top, on one line with its own place in the picture: day numbers at the left, night
  numbers at the right.
- **Three zones say what runs:** blue where vents open, pale where nothing runs, teal where the heater is on, each named once. A thin line in the blue is where the vents open further.
  The night is a darker sky over the same three.
- **The edge of today's hill says what did run:** blue while a vent was open or a fan on, teal while the heater was, white while nothing was. It is read from the controller, never worked
  out from the numbers.
- **A number is a key.** Pressed, it stands between its minus and its plus, with the old number struck through; the arrow keys move it too. Every number that moves with it shows its own old
  one. What moves is the rule's (`moveStart` in `js/housecontrols.js`), never this page's.
- **Only what can be changed looks like a key.** A heater on a thermostat of its own, the hours before dawn, and a house that takes no changes show plain numbers.
- **The place of the sentence is kept,** so the rows and the chart stay still when it comes. Why a number goes no further, and a clash with an alarm, stand at that number's own line.
- **The air is only what was read.** Today's hill stops at now. The hours ahead show yesterday's temperatures, pale and low, under yesterday's name. They are no forecast: the estimate for a
  house is no better than "the same as yesterday". A day's high is given only when the whole of that day was read.
- **The first line says what runs now,** and with a number in hand what the change does this minute, where that is sure.
- **On a phone** the picture stands over a list of the numbers, for one part of the day at a time.

**The Nursery** has the new head over its four pages: This week, Benches, Live trays, Supplies. The benches are changed from Benches ("Change benches"), and that page
closes with "Done". All four are built again (`js/nurseryweek.js`, `js/benchpage.js`, `js/livetrays.js`, `js/supplypage.js`), for a computer and a phone.

- **This week is by the tray that is filled.** Each day is a heading and its trays, a tray's varieties in the order they go in it, each with its rows, its cells and
  its seed. Trays that one sowing runs across stand as one group, because a sowing is recorded whole. A group has one key, "Tray 1 sown".
- **A tray has one name everywhere:** on its head, its key, the phone's picker and when it is open. "Tray 2" where a set is sown a tray at a time, by the number Tasks and the
  printed sheet give it. A set of its own is named by its crop, "Stock tray", "3 Lettuce sheets", because those numbers start from 1 again in every set. Under the name,
  the cells the whole tray has, then its seed.
- **The tray stands beside the list, drawn cell for cell,** the end the rows are counted from at the top. A row pressed on it says "sown to here", and snaps to the end of that
  variety. With nothing picked the panel says what to get ready: trays, mix, seed.
- **A tray has twelve colors of its own** (`--np-fruit-1` to `-12`), given in the order varieties go in the week. They tell two rows apart and mean nothing else.
- **On paper it is the nursery sheet** (`js/nurserysheet.js`), in two forms laid out from the same groups: every tray drawn, or the day on one page. Letter, black, 0.75 in clear at the
  left, nothing under 9 pt: 38 the day, 15 a name, 11 the rest. Varieties are told apart by light grey, a slanted line, dots and level lines; white is always empty. A block that doesn't fit goes whole
  to the next page, a heading with it. Three or more full trays of one variety are drawn once, with a small tray to tick for each.
- **The field's sheet** (`js/fieldsheet.js`): a line a bed, all of one height, its figures at 16 and nothing on the list under 11. The gardens stand level over it, today's beds black. Page one folds
  between two lines. A bed is planted from a drawing of its end: rows as plain bands, three plants a row, the measures outside the bed.
- **The pick sheet** (`js/picksheet.js`): a crop named once at 15, its gardens under it in the order they are walked, a line to write what came in, and each kitchen a soft column. Past four kitchens
  they are named under the crop. A kitchen's slip has its name at 30.
- **The week's sheet** (`js/weeksheet.js`): a row a day, its date at 30, the nursery beside the field, the trays to fill drawn 19 wide with their cells under them. A crop is said once a day.
- **On a phone** each tray is a card, opened on a screen of its own with the tray and one key at the foot. Get ready is a screen as well.
- A sowing's row on Today says its sheet and rows in words; its card has the tray drawn small beside them. A tray has one number wherever it is said: its place among
  the trays its sowings share. Today and the Nursery keep one day or week between them.

Field jobs stand by work area in the plan's garden order, beds in natural order, and have no "Mark all done": where an area has two or more
jobs of one kind free to do, its line carries one button that names them ("Finish 8 towers"), and a job whose bed is not free is never in it.
Sowings that share trays stand under a neutral tag with a tray on it (bold, corner 8), and a grey rail down the left holds the rows it speaks for: it says how the
trays are filled, so it is never amber. On Benches the day's benches are ground-grey floors (corner 12) inside
the white sheet, one for each house and kind of bench, each bench a white top drawn to scale, and the trays on it in four colours for
their kinds (`--tr-live`, `--tr-tray`, `--tr-rockwool`, `--tr-pot`), never a crop's hue; a house with nothing in it that day is one line. A line of
filter pills, never two, lights a crop's trays; the crops with no room on it are in a menu at its end. The day stands over the benches with an arrow at each
side and the calendar under it: past the week's end the jobs go with it. How full the benches are is a row for each kind, a column a week: the top of a column is
all the room that kind has, the fuller the darker, the week in hand in orange and a week over its room in red, with the day in hand at the left and the fullest day at the right. The Forecast page (once Harvest) stands in it too: projected revenue leads at 32 with revenue by week drawn beside it,
the week in hand at the right of that line, and the season's own figures on the line under it (0.80; the grower kept the
chart, Nov 20).

## Crops

The one home of a crop's figures (`js/cropview.js`, `js/things.js`), in the new look. Three pages under one word: **Every crop**, **Crop figures** and **Next year**.

- **Every crop is one line of the list**: its photo, price, what is ready this week, what the season gives, the season as a bar on the months, and
  its revenue as a bar and a figure. The season bar is strongest in the crop's best weeks. A press opens the crop beside the list; the list then keeps the name,
  the season and the revenue.
- **"This week" shows only while the plan has this week in it.** Outside the season the column and the figure in the head leave.
- **A crop opens on its year**, a bar for each place it grows in: nursery, growing and picked, where they fall over all its plantings there. The days are typed in the bar.
  A bar's stage is never narrower than its figure. What the crop gives in a week stands under it, a tile a month: the average of the weeks that give, in the unit it is sold by, and how many they are where some give none. A tile is deeper the more it gives, the one with this week in it has a ring, and pointing at one, or a tap, says each of its weeks. Today is a dark line; orange means only that something needs doing.
- **The growing days are always days in the bed.** What a figure is counted from is a menu at the foot of the crop, changed by that menu alone.
- **Figures use regular ink regardless of source.** Units and supporting words are muted, and a light fill marks a field. **Sources** names the origin of
  every figure in words. Restoring a setting uses the same change and Undo as clearing it.
- **Show both spacings in inches.** In-row measures plant to plant. Between rows measures center to center.
- **What a crop wants is a question on its own card, with its answers as buttons.** The same crops are gathered under **Check**, where one press answers for all of
  them at once. Published guidance can wait: it stands at the crop's foot and is not counted.
- **A figure typed or chosen waits for Save.** Its field takes a dark edge and nothing is written to the plan. The foot says what the waiting changes do to the season, then Cancel and
  one green key that names what it saves. One Save is one step and one Undo; what a change asks today (ground booked twice, what a product counts as) is asked once, for all of them. Leaving with something
  waiting asks: Save, Leave without saving, Stay. A change that arrives from another device goes into the plan, and what waits goes on waiting on top of it. Ctrl+Z takes back the last figure that waits.
  Undo, one price confirmed, a name, a photo, a crop, unit or product added or taken away, and the answers under Check that do a whole group are done at once.
- **Scout's figure in an empty field is thin and green on pale green,** with Scout's crest at one end and a round × at the other, and its source under the field's name. Pressed, it turns to ink and waits
  for Save. On a computer typing goes over it, Enter takes it, Escape and Delete refuse it, and Tab goes past; on a phone it is a key, so no keyboard comes up. One line at the foot answers for all of them at once,
  or says what the last one would move. For half a second after a press there the foot takes no other press, because the next key stands at the same spot.
- **What a step did is said along the foot of the card, beside Undo,** never in a toast: how many plantings move, by how much, and what it does to projected revenue.
- **A crop sold by more than one unit has a line for each**: in the list, a price and a unit under the first; on its card, the "Sold by" table, where
  the second price is also said in the first unit ("$5.00 a lb, or $2.50 a bunch"). A price with no share of the harvest is kept, asked about and not counted.
- **Crop figures is one figure of every crop, down a column**: price, yield, days, spacing, trays, seed or water. Enter goes to the crop under it. A figure a crop does not have is a dash.
- **Every crop is for prices, what a season gives and what it earns.** The weeks belong to Forecast: a press on a crop's season bar opens its line there, varieties and all, with any search or choice made on Forecast put away. On a phone the bar is too thin to press, and the line opens the crop.
- **Below 1,400 px** the kinds of crop, Check and the revenue bars leave the head and the list; below 1,100 a crop takes the page and × goes back to the list. From 2,400 a crop
  always stands open beside the whole list, and from 3,000 the prices to confirm stand open too. On a phone the groups of a crop open in place, under a line that says what is in them.
- **Next year asks about one crop at a time** (`js/nextyearpage.js`, `css/page-nextyear.css`): the list by what is asked, then the crop on the land chart, dark green for what stays and pale behind it for what didn't sell. An added bed is an open outline.
  The crop's beds are bars under the weeks they were picked, 32 high, and pressing one leaves it out or keeps it. A phone lists the beds in question, with the rest behind one key. One green key at a time: the answer, then the next crop, and the save once every crop is settled.
- A planting's card leads here ("Crops", in its ⋯ and on its price) and the crop leads back to the planting.

**Seed** (`js/seedpage.js`, `js/seedcard.js`, `js/seedorders.js`, `css/page-seed.css`) answers one question: is there enough seed, and what has to be bought. `js/seeds.js` works out the figures and takes every step.

- **A line is one thing bought**: a variety's seed, the plugs of a variety that is bought in as well as sown, or a crop planted with no variety chosen. The list stands by first sowing, so what is needed first is at the top; the Crop heading gathers
  it by crop, each with its own line to fold.
- **"Is there enough?" is a bar and its words**: strong green is on hand, pale green is ordered, the rest is still to buy. **Orange means the first day there is no seed for is late or within two weeks**, because an order takes that long to come. The same shortage further off is
  amber, and none on hand at all is pale slate. The Buy column says it in the sizes that supplier sells.
- **A press opens the variety beside the list**, which then keeps the name, the first sowing and the bar. Its card leads with the answer and one key: what is short and what covers it, or that it is covered. Under it stand its packets, each day it is sown with what is
  short that day, and its days and figures. Up and Down go from variety to variety with the card open.
- **A packet is counted where it is entered**, on the card: how many, how full, its year. One entry is one step and one Undo.
- **Pour into one** stands beside Enter another packet where two packets or more of seed are on hand, and its form takes the packets' place: a line to tick for each, the seeds in it now, and the words to write on the packet. The poured packet, opened, names the lots in it.
- **A recorded sowing names the packet it came from**, here and on the planting's card. Where the planting is given another variety later, its seed stays counted from the first one, and **Correct sowing** stands beside Take it back: it says what goes back on
  which packet and what comes off which, and does it as one step once that is confirmed.
- **Seed or plugs is one switch**, on a day for all its plantings and on a planting for itself. A day whose plantings differ says so and nothing is pressed.
- **One green key**: Count seed while no card is open, and the card's own once the grower opens one.
- **Orders stands in the list's place**, with one key back: what to order, by supplier, beside what is on the way. A line says how much is short and what covers it at the least cost; the size is a choice on the line, with the supplier's other sizes and what each
  comes to. Where no size is on file it asks for one. **Mark as ordered** moves a supplier's lines across in the packets shown, as one step.
- **What is on the way is ticked as it comes**, a line at a time or all of an order. A line of several packets can come in part: the rest waits on a line of its own. What came stays ticked in its place that day, and a second press puts it back until it is sown from or counted.
- **On Orders the one green key** is the first supplier with something needed soon; with nothing left to order it is All of it came.
- **Below 1,400 px** the kinds of crop and Photos go under More. From 2,400 a variety always stands open beside the whole list, until it is closed. Below 1,000 the two halves of Orders stand one over the other.
- **On a phone Seed is three tabs** (`js/seedphone.js`, `css/page-seedphone.css`), opened from More: Varieties by the month they are first sown, To order, and On the way. A variety opens as a page of its own, the computer's card with each part on a sheet
  of its own. Ordered is pale green on the bar there, since a line at a thumb's length does not read as an outline.
- **To order says what can't wait before what can.** Under each supplier, **Order now** holds what is short for a sowing within two weeks, always in full; **Can wait** holds the rest, the first four in sight so the supplier's key stays in reach. A line is a
  name, how much is short and for which day, and its packets over their price. **A press opens the packets it is sold in** from the foot: each size with what it comes to and how many seeds are left over, or another amount.
- **Every door to Seed opens the phone's page**: Today, Find, a planting, the Nursery, the end of a count.

## Words

The grower's word of Nov 20: every word on a screen is technical or financial, brief, and makes sense on its own. Money is
said as a farm's books say it: **projected revenue** for the season (not "the season's worth"), **revenue** for a week, a kind
or a crop, **peak week**, and **Harvest** for a span of picking. A term once chosen reads the same on every screen and in every
message, toast and sheet. A build that names a figure takes its word from the glossary the project keeps, and a new term is
put to the grower before it is used. The Forecast page speaks this way from 0.80, and every other page's messages, sheets,
cards and hover texts from the build "projected revenue everywhere" ("projected revenue goes from $A to $B", "projected revenue
stays $A"). Names in the code (`worth`, `worthOf`, `auWorth`, hooks such as `swap-worth`) keep the old word: they are not read.

## Loose ends

The one list for what needs the grower is opened from the bar. Its key says "Loose ends"; its count is orange and counts only the
first kind.

- **What needs the grower stands first, by name.** Three at most, the first of every kind before the second of any, so a long kind never hides a short one. Each
  says what is wrong in one line, and its key goes to that very thing. The first key is the solid green one. What is left of a kind is one line with its count.
- **Where one press can safely settle it, the key is the answer.** The row names the answer ("Front Field South 6 is open, 20 ft"), the key gives it, and the row then says so on a
  tinted ground with Undo in the key's place, while the next key turns green. Only the last answer has its row. The row's words still open the place, for another answer. A thing with
  no safe answer keeps the key that opens the place.
- **What can wait is asked one thing at a time,** the longest overdue first, with its two answers as keys. The rest are lines with their count.
- **On a phone** the same rows stand on a sheet, their keys under the words and as wide as the card. A row mended on Seed as a computer has it says so and has no key.

- **Climate and Water come first,** as many as each page lists under what needs the grower, each with a house or a drop for its picture and "Open" on its key.

| Kind | What is listed | Where it opens |
|---|---|---|
| Needs you (counted) | What Climate lists: a storm, a house in trouble, something left off, a house's changes that wait for a yes | Climate, at that house |
| | What Water lists: the week's water, an extra run, a leak, a zone off, an empty tank | Water, at This week; a tank at its fill |
| | Ground booked twice, or plantings longer than their bed | The Map, bed by bed, each with its fixes on its card and said by Scout at the foot. Outside this walk a card says it in one line, with how many when there is more than one, and one press opens the mends in place |
| | Plantings with no bed yet. The answer is an open bed of the same kind and length for all of its days, with nothing to warn of | The Map, in its list of crops under Waiting for a bed. Beside the Timeline, To place in the library |
| | Seed no line can count | Seed, with the lots as the card beside the list |
| When you have a minute (not counted) | Plantings with figures of their own | Crops, at Check: one press for what changes nothing, and the window of what differs |
| | Crop figures that want a look; yields not checked, and crops with no price; published guidance not yet used | Crops, at Check |
| | Supplier days that do not say where they are counted from | Seed, at Check |

A page hands its rows over with a function named `loose` (`LRFSeries.loose`, `LRFSeeds.loose`, `LRFCropView.loose`), Climate and Water with one named `needsYou`; the list asks each page and
sorts what comes back. A row that needs the grower also names its things (`items`) and what its key says (`go`). A state of things is not a loose end: seed on order is a choice of the Seed list, and late work is on
Tasks. A new notice is never the way to say that something needs the grower: it is a row here, or a flag on the row it blocks.

## Find

One box over the page finds anything in the plan and goes there. It is the card a key of the bar opens (`.np-seek` in `css/page-find.css`), and on a phone a sheet
as tall as the screen lets it be, so that the box keeps its place over the phone's keyboard.

- **A row** is a picture or a sign, what it is, one line under it, and at the right the one figure that matters most: what a crop gives in the season, how many beds
  a variety stands in, when a planting is picked. The heading over a group says what kind of thing it holds, so a row doesn't.
- **Plantings of one crop in one garden with the same days are one row** that names all their beds.
- The row in hand is pale green, and it is the first until the arrows or the pointer move it.
- **Ask Scout** stands under the list with the words typed. They are put in Scout's box for the grower to finish; nothing is sent by the press.

## Leave alone

The drag and the tooltip that names the dates before a drop. The bench chart and the supplies table. The
seed gallery. The density of the Forecast table. The one typeface of the screen and the three of the printed
sheets (the scale, above). The farm photograph in colour. No glass, no blur.

## How the scale is held

The steps of type, corners, space and motion of the older pages are named once, at the head of `css/app.css` (`--type-13`, `--corner-8`,
`--space-12`, `--speed-press`, `--speed-move`, `--ease`), and every size, corner, padding, gap and speed in the style sheet is
written by one of those names. `node tools/scale.mjs check` reads the style sheet and fails on one that is not; `node tools/scale.mjs move` puts a
value that is off the scale on its nearest step (under 12 to 11; 12 to under 14 to 13; 14 to under 16.5 to 15; 16.5 to 20 to
18; over 20 to 27 to 24; above that 32. Corners: up to 5 to 4; 6 to 9 to 8; 10 to 15 to 12; 16 and over to 20; 50 % and 99
and over to the pill. A padding or a gap from 3 px to 32 to the nearest step, and to the lower one when it stands midway. A
speed under 180 ms to the press, the others to the move). It is safe to run again. The same two hold `css/parts.css` to its own steps, given above.

What the check leaves alone, each written in a list at the head of `tools/scale.mjs` with its reason, and each failing the
check on the day it no longer matches anything:

- **The corners of marks on a chart**: a bar, a cell or an opening of the Timeline, a meter, the swatch of a key. They are
  drawn to the chart's own measure (a day, a foot of bed), not to a control's.
- **Type sized to the thing it is drawn on**: a label on the ground in Edit layout grows with it; a letter that stands for a photograph
  grows with its tile.
- **Sizes in points**: the printed sheets. Paper is not a screen.
- **Space inside the parts listed under "Leave alone"**: the Forecast table, the bench chart and the supplies
  table. And any padding or gap of 2 px or less (a hair), or over 32 (a placement: a line
  set in under a photograph, a column kept for a label). A placement that follows a padding has to be kept in step by hand.
- **Four animations that are not an arrival or a press**: a message that waits before it fades, a flash that draws the eye,
  the flourish of a tick.
- **Loops in a picture**, listed by name: the sky, the weather, the fans and the heaters of the Climate page's picture. The check
  fails on a loop that is not listed, on one outside a picture, and on the day nothing stops them for reduced motion.

What the check does not hold yet: margins, the heights of controls (no check measures them: the parts above give them, and
a page's own rule can still say otherwise), colour, and which step a thing takes (it sees that a title is on a step, not that it is on the right one).
It reads `css/app.css` and looks for a size set by a script in `js/`; it does not look at the page in a browser, so a size
the browser gives a tag by itself is not seen.
