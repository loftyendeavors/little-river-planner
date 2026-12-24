# Scout sets up a farm, round 2

December 24, 2026. **Drawings, waiting for his word. Build nothing from here.** Starts from `../round-1` (kept) and `../../farm-drawing/round-1`.

**His words:** "I love the concept of this walk and the bed creation, it needs heavy polish and more depth of thought though. I think building crop library comes next after map creation and basic set-up. that part needs to be made super easy as well." "just needs to be easier to click out of a garden." "I hate the example illustration." Scout "needs to be super easy to silence".

| Board | Holds |
|---|---|
| `crop-library.png`, `.webp` | The missing step: what do you grow, are these right, a crop opened, one more by voice, a crop the library lacks, a whole list at once, done, the first plan, the phone |
| `walk.png`, `.webp` | The whole walk in six screens, then Today; silenced; left and picked up. The garden and the first plan at true size; the phone |

## The crop library, thought through
- **The library answers first, he only corrects.** Five figures decide a first plan: started inside or in the bed, days to first picking, plants apart, rows in a bed, how long it is picked. They stand as a line a crop to read, not as fields. The dates it would be picked on his farm stand beside them, because a wrong figure shows there first.
- **Can wait:** price, yield, storage. One line in the opened crop, with the library's figure.
- **Where a figure comes from:** black is the library's, green is his, with the library's figure beside it.
- **Ways in:** say them all, press them (all 53 crops of the library on one page), photograph or paste a list, seed packets (drawn in another round). "What grows near him" is left out: nothing in the planner knows it.
- **A crop the library lacks** starts as a copy of the one it grows most like, then takes what the packet says.
- **A new grower** opens on six ticked (his yes); drawn on the phone.

## Presses
Counted by hand from the drawings. Nothing here can be pressed yet.

| | Presses | Typed |
|---|---|---|
| Whole walk, six crops ticked: Find it, Yes, Save, Check, These are right, Plant | 6 (round 1: 8, without the figures) | the address |
| Ten crops said: Say it, Check, These are right. Assumes the microphone stops by itself | 3 | |
| Ten crops from a photographed list: Photograph, the shutter, Add, These are right | 4 | |
| Ten crops pressed, starting with none ticked | 12 | |
| Each figure changed: its line, then one step of the key | 2, more if it is far off | |
| A form of the same five figures | 50 fields (260 for all 26) | |

## Changed in the walk
- Welcome and Place are one screen; Name, Frosts and Ground are one yes. Eight screens before Today became six, with the figures added.
- Beds are the Map's newest (`../../map-look/round-4/step-1-round-9`, its own `bed.js`): one green in steps, plain rows, photo in the head. If the Map's bed changes, draw this again.
- "Whole farm" is large, always top left. Scout is one white line, Silence always in it; on the phone Silence is in the top bar.
- Changes to the garden wait for "Save Field 1".

## Real, and made up
- **Real:** the library's figures and crop names (`js/library.js`); every date, row and seed count (`src/data.cjs` asks the planner's engine); carrots fitting from June 24; the second radish sowing (picked May 31 to June 9).
- **Made up:** Hollow Oak Farm, its address, frosts and station; the varieties; the three figures he changed; the pasted list; okra's figures, which are examples and not checked against a packet.
- **The land is drawn, not photographed.** No aerial photograph was found in the repository. On a real farm this is the state's picture; how the pin and keys read on one is untested.
- First-plan beds are drawn shorter and wider than true. The garden being made is to scale. On the season chart, changes that last one day are smoothed away.
- The crop photos belong to a seed supplier and can't ship to other growers (#1162, #1164). 20 of the 53 crops show a letter for lack of one.

## Weak
1. "Is this your farm?" asks for name, frosts and picture in one yes, so a wrong frost could slip by.
2. The 53 crops are small on the laptop board (half size); the phone's "All 53" list is not drawn.

## Not drawn
Packets being read; varieties with their own days; an address not found; no signal; a misheard crop; tunnel and greenhouse figures.

## Again
In `src/`: `node data.cjs`, then `flock /tmp/chrome.lock python3 pic.py crop-library` and `... pic.py walk`. The frame is read from `../../today-widgets`. The checker's "OUT fr3" lines are headings whose box is wider than their words.
