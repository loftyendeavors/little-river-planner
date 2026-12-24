# The parts: one planner, drawn from one set (December 24, 2026)

**Read `HOW-WE-DRAW.md` first.**

Every page is drawn from this folder: `parts.css` (sizes, colors, frame, card, keys), `parts.js` (the functions), `icons.js`, `ph/` (his varieties), `draw.py` (draws a board and refuses what breaks the set). See all of it on `example/parts-sheet.webp`; the measure for a finished page is `example/crops.webp`.

**Why it exists.** His word at 1:17 pm: "there was some degardation in quality from some of the last draws ... think about the unity of the whole project". Counted over 15 pages: 24 letter sizes, 20 corners, 102 colors, because each round copied the one before. And "one green, no color for each crop", his word about **beds on the Map**, had been put on every page: the crop list lost nine tenths of its color.

## How to use it
`flock /tmp/chrome.lock python3 docs/design/parts/draw.py <your folder>/<page>.js [1.12]`. A page is one `.js` that calls the parts and ends with `board(title, lead, ...)`. `//use ../../x/data.js` on a line of its own puts a figures file before it. A `.css` with the same name is for **placing only** (columns, gaps): a letter size, corner or color of your own is refused. `--page .lap 0 out.png` saves one page at true size to look at.
A part that is missing, or that your page needs to do more: write it in your own page first, and name it in your report. The main chat moves it here. **Don't edit this folder.**

| Part | For |
|---|---|
| `lap`, `bar`, `places`, `head`, `phone`, `phead` | The frame. "Saved" is not in the bar |
| `card({t,s,w,h,body,foot})` | A card on the grid of 12. Its foot says what to do and holds the key |
| `list` | Photo, name over a gray line, figures in columns, one key |
| `season`, `months`, `share`, `split`, `cols`, `chart`, `dial`, `beds` | Pictures that carry figures |
| `k`, `seg`, `step`, `fd`, `tag`, `sw`, `ring`, `scout` | Controls |

## Colors say something
| Color | Says |
|---|---|
| Green, four steps | Growing, planned, done, good. Stronger is more |
| Orange | Late, short, over the line. A filled bar, a tag `h`, or bold words |
| Amber | Watch it: between good and late |
| Blue, orange, in a house | Blue: vents and fans cool it. Orange: the heater runs. As on the dial he gave a 5 and the drawing he liked better |
| Ochre, rose, on lists by crop | Trays, flowers. Vegetables are green |
| Each crop's own color | Only on the Timeline, as he kept it |
| Beds | Soil, white open, green growing, stronger green picked, darkest the one in hand; quiet sand for the rest |
