# Scout sets up a farm, round 1

December 23, 2026. **A drawing. Not judged yet, so build nothing from here.** Everything stands on `../../farm-drawing/round-1/`, whose three boards he approved at 10:59 pm: "starting farm with scout approved", making and changing a garden "excellent work", where the ground comes from "need improvement but great".

**His words:** "a button to initiate an assisted farm set-up process with scout and what that will look like is important eventually" (9:11 pm). "i dont like that grass" (10:41 pm). "needs to be easier to reject a scout suggestion" (9:27 pm). "scout can be annoying so needs to be super easy to silence" (10:02 pm).

| File | What |
|---|---|
| `scout-setup-1-walk.png` | Laptop: every screen in order, then four things that can happen any time |
| `scout-setup-2-phone.png` | The same on the phone |
| `scout-setup-3-press-it.html` | The whole walk to press, laptop and phone. On a real phone it opens as the phone |

## State and next
**Done:** all of the above, tested. **Next:** his word, then the questions at the foot. The page is one file made from `src/`.

## What each step asks

| Step | The least to answer | What Scout fills in | Refused by |
|---|---|---|---|
| Place | An address or town, typed or said; or "Use where I am" | The farm's name, from the road | "Another name", or the × |
| Frosts | Nothing | Both days, from the nearest station | "I know mine" empties both |
| Ground | Nothing | The farm from the air. Own picture, sketch or none stand beside it | One press on another row |
| Garden | Nothing | 12 beds, 30 in by 50 ft, 18 in paths | "My own size", or change any figure |
| Crops | Nothing | Six crops for a first year | "I'll choose" clears them |
| First plan | One yes | Beds shared out, each crop on its first safe day | − and +, "Change crops" |
| First job | | Seed to order, counted; then the next jobs by date | Undo |

A refused offer does not come back. Every step can be said as well: plain rules read it, no AI. In the page the microphone plays an example sentence; typing works for real.

**Counted by the test, first screen to first job:** 8 presses and 1 typed answer. Said aloud: 8 and 0. Alone, with three crops of one’s own: 11 presses and 5 typed (counted by hand). Round 1 counted 10 and 2 to one planted bed.

**Left and picked up:** each green key keeps its step. "Go on later" (phone: "Later") leads to Today, with one card for the next step. "Not today" folds it to one row. Any step already done can be pressed in the bar and changed.

**Quiet:** the same key on every screen. One press takes away Scout's offers and its sentence field; the questions, figures and keys stay. "Set it up myself" is the same walk with Quiet on. Undo never wakes Scout.

## Changed from the approved boards
- Grass gone: colors and bed drawing are those of `kit/farmlook` (Map round 3, way B). The page draws them itself, because its beds move; same values.
- Ground: each choice shows its own small picture, the pin stays, the map behind changes at once, and a sketch is sized on the next screen, two ends and one number.
- Place and Frosts are two screens on the laptop too, so each asks one thing. The frost-free days are drawn as one bar.
- Crops have photos in place of letters, and six are offered.
- The first job is ordering seed. In February nothing can be sown yet, so the approved "Sow tomatoes, March 10" left nothing to do today.
- On the phone a press on the ground moves the garden there.

## Real and made up
- **Real:** every crop's days, first and last picking and seed count come from the planner's engine on an empty farm (`src/crops.cjs`). The test compares 16 crops at six settings of frost and cover.
- **Made up:** Hollow Oak Farm, its address, frosts, ground and sketch; the date, February 2, 2027; which six crops are offered.
- **The picture from the air is drawn.** A real one is a photograph, with real grass. It would be lightened under the beds; that was not tried on a real photo.
- **The crop photos belong to a seed supplier** and may not ship to other growers (#1162, #1164). Our own have to be taken.

## New to build
Already there: an empty plan, field dates worked from two frosts, beds made in Edit layout, first safe days, planting several crops with Undo, seed counts. #1161 to #1163 cover the walk itself. New beyond them:
1. Address to a place; public pictures; frosts from a station (steps 8 and 9 in the farm drawing's README).
2. A picture that keeps its own size apart from the beds (its step 1, which also mends the 11 ft paths).
3. The farm's name from the road; the six crops offered; remembering what was refused.
4. The card on Today, and "Order your seed" as a job on Today.
5. Plain rules that read a sentence.
6. Our own crop photos.

## Feature off

| Off | Goes | Closes up |
|---|---|---|
| Scout | Its head, Quiet, the sentence field, all offers, "Start with Scout" | "Set it up myself" is the one key; the figures move up |
| Greenhouses | Tunnel and Greenhouse | One kind left, so that switch goes |
| Nursery | Its page | Sowing days stay on Today |

The Quiet screens on both boards show the first row. The others are not drawn.

## Not drawn
Turning a garden, copying it, odd shapes and a second garden (all on the approved garden board); warm crops going under cover first when there is a tunnel; the agreement tick, which belongs to sign-in (`../../shell/round-2`); no signal; an address not found; two devices at once; picking varieties; Safari was not tried.

## Looked at outside farming
Fewer than the brief asks. Most of the pictures on these pages did not load, so they were mainly read.

| Example | Taken | Where |
|---|---|---|
| [Shopify's setup guide](https://shopify.dev/docs/api/app-home/patterns/compositions/setup-guide) | The set-up waits as one card on the home page, says how much is done, and can be put away | The card on Today, "Not today" |
| [ScreensDesign on progress marks](https://screensdesign.com/articles/onboarding-progress-indicator-examples/) | Named steps; count decisions, not screens; the first page must show what was answered | The bar's six words; Place has two screens and one step; Today shows the beds |
| [Mobbin, 1,460 first runs](https://mobbin.com/blog/the-long-onboarding-a-study-of-1-460-flows) | Ask only what the app can't start without | Seven of the eight screens can be answered with one yes |

## Questions for him
1. May six crops be ticked for a new grower, to take or clear? I would: an empty page stops people.
2. Is ordering seed the right first job when it is too early to sow? I would.

## To make it again
In `src/`: `python3 ground.py`, `node crops.cjs`, `python3 build.py`, `python3 test.py`. Pictures: `shot.py l /tmp/su/l`, `shot.py p /tmp/su/p`, `shot2.py /tmp/su/q`, then `board.py walk /tmp/su` and `board.py phone /tmp/su`.
