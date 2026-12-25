# The Map, round 8: light all over with white gardens, line and tray, and a Map of its own for the phone

December 24 and 25, 2026. A copy of round 7, which is untouched in `../round-7`; its README holds for everything not named here. Nothing here is built into the planner, and **he has not yet said "keep it"**.

## Where it stands (December 25, afternoon)
- **Decided:** light all over, with white gardens (1:42 pm: "lets switch to light over white gardens, sorry for the late decision"). The page stands still; pointing at a bed is line and tray; squared beds, a garden opened, the questions, how it moves (review book 4). For an hour before that he had taken deep green gardens on the light page ("Deep green between those two but prefer light view overall"). The light look is the only one left in the code; the others are in git before 2 pm.
- **The phone is drawn again** (section 5). He has the pictures of it, today's beside the new one; no word on it yet.
- **The stop after a rest is gone** on his laptop (section 6).
- **He has not said "keep it".** Nothing here is built into the planner.

## His words
- Dec 24, 8:17 pm: "beacause of the color it look a little summer camp / national foresty can we modernize it a bit color wise?" 9:02 pm, on dark grounds: "just darker, not more modern". 9:21 pm, on a pale ground with the shade of leaves: "that background is real ugly". 9:23 pm: "how about you go back to an attractive dark green radiant for now and keep progressing on map polish". 9:39 pm: "Consider if the glow is the right effect".
- Dec 25, 10:48 am: "My answer to 1,2,34 is to go with your suggestions. I also want a deep polish and overall look at how this relates to the aesthetic look and feel of the rest of the app". 10:58 am: "a lighter them in general would likely match app a little better". 11:22 am: "It's a quandary pale vs dark, maybe you can find a compromise. Would a very subtle background that was dynamic and reflected time of day / season be good or too distracting". 11:27 am: "Don't mind them being on tan or soil color, just need to enhance the look of the "garden" surround the beds, but it would clash w rest of app". 11:28 am: "It want subtle effortless classy dynamic and incredibly smooth user experience". 11:32 am: "Light page it's deep gardens looks nice". 11:41 am: "I'm attracted to light view but the deeper contrast is attractive on dark view maybe you can darken the soil color a little bit? If you think it works". 11:46 am, on the phone: "Could be improved". 12:29 pm: "Deep green between those two but prefer light view overall". 1:42 pm, on the two laid side by side: "lets switch to light over white gardens, sorry for the late decision".

| File | What it is |
|---|---|
| `The Map - press it.html` | The page to press, laptop and phone. One file, nothing fetched. Opens on the phone when the screen is a phone's; `#phone` opens it there on a laptop |
| `3 Before and now.webp` | December 24 (commit 06d829e) over what is drawn now. `python3 app/board.py shoot` |
| `7 The phone - today and new.webp` | The phone, today's beside the new one, sent to him December 25 |
| The film, 1 min 54 s | Not in this folder (19 MB): without sound it is `the-map-silent.mp4` on branch `film/map-round-8`, made by `python3 app/film.py`. With its music it is on ElevenLabs, flow `llUgvRT1M1ZgsitpsBF5`: run the node "The Map at work, to share" for a new link, good for about a day. |
| `2`, `4`, `5`, `6` | History: the deep green page, the four ways of pointing, light beside deep, deep gardens or soil |

## 1. The frame and the letters
The page has the kept pages' own frame (`docs/design/parts`): the top bar, then a row with Plan, Map and Timeline and the page's keys at the right, one solid green key. Letters 13, 15, 16, 20, 30 in two weights, corners 8, 12, 18. Crops are named in the plural, bed 8 is Shallots, as in `docs/design/round-4/FAMILY.md`.

## 2. The colors (`src/wear.js`)
- **The page** is the app's sage grey. **A garden** is a white card, as everything else in the app; a house has a slightly cooler floor and its ribs. All words are dark.
- **The beds** wear the app's greens: pale is growing, middle is being picked. Open ground is white with a green line, as on the Timeline. Resting is a pale grey, so in January the farm looks at rest.
- "Plant a crop" is the only solid green on the page.
- What it costs: open beds are white on white. The line and the plus show them, but they call less than on a dark ground. "Open ground" still brings them forward.

## 3. The ground stands still
Nothing is drawn on it and nothing moves: "No, keep it still". The slider still changes the beds.

## 4. The bed, and pointing at it (`src/look.js`, `app/glow.js`)
- The corner is a fifth of the bed's width at every size; the photo has the same corner. Several varieties in a bed are parted by one plain line.
- A fine line on the bed a press would pick, a little off it; a tray of another tone under its group; the same tray under the same variety elsewhere once the hand rests. Nothing else changes. A picked bed lays a shade over the others while its card is open.

- **Mended December 25:** at some window heights the words of a pointed-at bed lay over the beds of the top row (seen in the film's stills at Turkish Delight). They now stand on the garden's own line there too; the test asks it of five beds.

## 5. The phone (`app/pocket.js`, `foldOf` in `src/data2.js`)
- **The farm fills the screen,** about three times as large as before, every garden with its name. So that a wide farm fits a tall screen it is **folded once**: cut from north to south where no garden stands in the way, the east half goes under the west half. Inside a half every garden keeps its place. The cut is worked out from the grower's own arrangement and screen, so it holds for any farm; a farm that is tall already is not cut. On a short phone the farm keeps its full width and a finger draws it up.
- **A garden pressed stays that garden:** the same card, soil and beds, each where it lies in the field, grown out of its own place. Its words are upright, so House A says all twelve of its varieties. A finger drawn across, or the arrows, goes to the next garden.
- **Only a garden whose beds would be under 60 px wide lies down** (Front Field North and South, 15 beds): the west bed is at the top, one level row each.
- **What is being done comes up from the foot** (this week, open ground, planting, moving, Find) and the farm stays in sight over it. After planting or moving he is back in the garden he came from.
- **What it costs:** the glass houses and Houses A and B are below the fields, not to the right as on the laptop. The fifteen rows are 41 px from one to the next, less than the 48 of the phone's rule, so that the garden is seen whole; a wrong press only opens a card.

## 6. The stop after a rest (`stir` in `app/ui.js`)
His laptop's graphics (Intel Arc, 167 pictures a second, plugged in) doze when the screen stands still. The next touch draws two pictures and then stops, on any page, even an empty one. Measured on the laptop December 25, 1 pm, 6 to 9 s of rest before each touch:

| What the page does while he rests | First touches that stopped |
|---|---|
| Nothing (as sent at noon) | 3 of 6, and 5 of 8, for 0.16 to 0.44 s |
| One small step four times a second | worse: the picture stops for about half a second, again and again |
| One unseen dot moves all the time | 0 of 8, and 0 of 9 under a real mouse; the longest picture 7.6 ms |

So the dot moves while the page is in front and the laptop is plugged in; on battery for a minute after the last touch; on a phone for four seconds; hidden, not at all. **What it costs:** the graphics never rest while the Map is in front. How much power that is was not measured. **It belongs to the app's shell, not to the Map:** every page has the same stop.

The table was measured with deep green gardens; the light look was measured again at commit d45b149: six first touches after 8 s of rest, none late, the longest picture 11.5 ms; two gardens opened and closed, at most 1 late picture each, the longest 30 ms on the very first, 16 ms after; nine seconds of the season, none late of 1,584. The phone's Map on the laptop's screen (deep green): 0 to 4 late, the longest 50 ms, before the first movement. **Not measured:** an iPhone.

## Tested, December 25
`python3 app/test.py`: a 176 good, b 176, c 176, d 83, e 83, none bad (laptop with and without movement, without the worker, two phones). `python3 app/contrast.py`: 41 pairs, none under 4.5 to one.

- **Seen, not mended:** at 1440 wide "Pool Garden 2 open" touches "Hill Garden". At his 1707 it doesn't.

## What is left
1. His word on the phone.
2. With his "keep it": his word in `docs/PRODUCT.md` the same day, then the Map's building instructions for rounds 5 to 8 together, for a Claude chat (his word, December 25, 2:02 pm: Claude builds the shared parts, then the Map, carrying over this drawing's own code), with section 6 going to the shared parts. The older bed is still drawn on Harvest (`round-4/harvest-laptop`), Which bed, Successions, `leaned-and-lowered` and in `beds()` of `docs/design/parts/parts.js`; they follow the kept one.

## To make it again
`python3 app/build.py`, `python3 app/test.py a` to `e`, `python3 app/contrast.py`, `python3 app/board.py shoot`, `python3 app/film.py test`, then without `test`.
