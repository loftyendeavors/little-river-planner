# The Map, round 6: one green ground, picture south, gardens he arranges

December 24, 2026. **Kept, 6:29 pm:** "Keep it, but motion polish hover effects pill formatting all needs more polish. Looks good but make it look great". Nothing here is built into the planner. The polish is round 7, a copy of this folder; what is wrong is listed in the project note `claude/map-great-start-here-2026-12-24.md`. Round 5 is untouched in `../round-5`; its README still holds for everything not named here (the season view, the opening day, short names, `PLAN`, the worker, what is real).

## His words
- 5:16 pm: "the picture should be at southern side of pill on top of variety name and bed number should be north. look for for logical order things like this ... deep polish round ... absolutely crisp, smooth and gorgeus with amazing animation". "very slighten darken the tan behind the beds, maybe refine the pills and borders". 5:18 pm: "the selection hover effect can be improved and made very impressive".
- 5:25 pm: "you actually remove roads and structures and just give me a space that fits within the illustrated foliage and then ill arrange the beds as i like".
- 5:40 pm: "Maybe try to remove the foliage and just a beautiful vibrant green lightly textured background to quiet it? And keep the map somewhat centered and nicely padded?"
- 5:46 pm: "Crates page is a little cheesy".

| File | What it is |
|---|---|
| `The Map - press it.html` | The page to press, laptop and phone. One file, nothing fetched. Only his arrangement is kept, in his browser |
| `the-map-before-and-now.webp` | The board |
| the film | Sent to him, not kept here. `python3 app/film.py` makes it again |

## What waits for him
1. **Which way of pointing.** He did not name one. Sunlight (1) is the one to polish; 2 and 3 go.
2. **His arrangement.** "Copy my arrangement" at the top of the page gives one line to paste into the chat; it becomes `LAY` and `TURNED` in `src/data2.js`.

## What changed
- **Ground** (`src/land.js`): one green, blades of grass at 4 to 8 parts in a hundred, a little light over the middle. No road, house, pool, glass house or woods. The veil, the shade and the strip are deep greens of the same hue.
- **Places** (`LAY`, `src/data2.js`): three rows, one bed thickness, even gaps. Order and side as before.
- **Centered** (`home()`, `app/view.js`): the view frames whatever he arranged, even room on every side, largest size that fits (never over 2.4).
- **Arrange** (`app/arrange.js`; the third key at the top right, or A): any garden is dragged; it falls in line with a neighbor's edge or an even gap; where another garden stands it goes to the nearest free place, shown while he drags; Turn it, Undo, Start over, Done. Beds stay in their garden and in their order: a bed's garden and number are what the plan, the walk and the water know it by.
- **One order inside a bed, everywhere:** upright, number north and picture south; the name reads up from the picture. Both ways were looked at: with the picture north on the farm it had to jump as a garden opened, so the farm's beds turned too. Below an opened bed: variety, date, what follows. Level beds from the left: number, variety over crop, picture, bed, date. Several varieties in one bed: the true place along the bed is kept, each picture at the south end of its part.
- **Crates:** one crop, one bed: being picked, growing, to plant, done, with counts. Alphabetical on the farm and opened.
- **Towers** under What follows say their row. **Phone list:** number first.
- **Open ground means one thing** (`till`, `isOpen`): at least four of his crops could still go in and be picked; a field ends at first frost. November 22: 2 beds, was 82.
- **One size of letter a garden for the year** (`zOf`, `src/gardens.js`).
- **Soil** about 5 percent darker; a fine frame with the soil a little sunk in it; beds with a light upper edge and a softer shadow; a thin white ring round each picture.
- **Pointing** (`app/glow.js`): every bed has a picture of its own, made while nobody looks. Only place, size and opacity move. On the phone the pressed row gives and a light runs along it.
- **Opening** (`grow`, `app/desk.js`): soil and beds scale out of their place on the farm, the bed under the hand first, then the words; closing goes the same way back.

## Tested
- `python3 app/test.py`: all good, none bad (laptop with and without movement, without the worker, two phones), December 24, on the page as sent. It now also checks pointing, and that no garden ever lands on another, stays on the lawn, turns, undoes and starts over.
- **On his laptop** (1707 wide, 1.5, 165 pictures a second), commit 6ee6fcb, by script with `stir()`: the hand across eleven beds, two late, longest 12 ms (was one stall of 486 ms before each bed's picture was shown once ahead, `prime()`); opening a garden, three or four late, longest 23 to 30 ms; closing, none or one.
- **Not measured:** an iPhone; dragging a garden on his laptop; the season running on the new ground.

## Known
- The Dahlia Garden's beds 6 to 10 stand left of 1 to 5, and House A runs 4 to 1, because that is how they lie on the ground.
- Arranging is on a computer only. The phone shows the arrangement but the page's store is one browser's.
- For the build: a garden's place and turn on the Map are saved with the plan, apart from its true place.
- The rule that places gardens for a new farm (`src/place.js`) was not looked at again. With no landmarks, the proposal in round 5's README for "What do you walk past?" needs his word again.

## To make it again
`python3 app/build.py`, `sh app/shots.sh`, `python3 app/board.py`, `python3 app/film.py test`, then without `test`. A real mouse: `python3 app/hand.py`.
