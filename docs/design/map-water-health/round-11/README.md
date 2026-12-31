# Round 11: a leak on the Map

A leak shows on the Water page's own map and card. This round puts it on the main Map, under the Water question, in the look round 9 settled. Two ways are drawn, and **one red drop is kept** (December 31, 2026, 1:20 pm Eastern, picked on a card in the project thread; `docs/decisions/2026-12-31-a-leak-on-the-map.md`).

- **One red drop:** the Water page's leak sign, once for each leak, on the bed a soil meter points to or in the middle of the valve's beds. Picked. One leak has one mark, it is a sign the grower already knows, and its white drop doesn't rest on telling red from green.
- **A red outline** round each bed the valve feeds, not chosen. It names the beds and lays nothing on them, but one leak turns every bed on the valve red.

**The same in both**

- The garden's name says "Likely Leak" in red, where it otherwise says "Dry Now". A possible leak doesn't take the place of "Dry Now".
- The leak's card stands first at the foot, with the sign and no figure: a draw of 141% beside soil at 54% would read as water in the ground.
- Pressed, only its beds keep their color, and the opened card shows the Water page's chart with one key, "Check It on the Walk".
- On a phone, a red "Leak" tag on the garden's tile and the first line of the list.

**What it changes in round 9:** the drop is an exception to "nothing else lies on a bed". A card at the foot is at least 214 px wide, so that "1–8, Dry Now" is whole; with six cards the last is reached by scrolling.

**Made up:** the farm, the week and the leak. The chart needs a flow meter; without one it draws the tank's fills or the bed meter.

**Weak:** the drop covers a little of the water in the beds under it. The soft ring that grows round a likely leak's sign on the Water page isn't drawn. The drop is placed for the Map at rest and doesn't yet follow a zoom. Looked at 1707 and 402 wide; not tried on the farm's own plan or a real phone. A possible and a found leak are not pictured.

**Pictures:** `one-red-drop-laptop.webp`, `red-outline-laptop.webp`, `opened-laptop.webp`, `phones.webp` (the list with the drop, its card opened, and the list with the outline).

**To see it work:** `git apply docs/design/map-water-health/round-11/drawing.patch` on commit `6d684612`, set `LEAK_LOOK` to `drop` or `bed` before the page loads, open the practice copy of the July week, give a zone's last runs more metered gallons than their minutes allow, and choose Water on the Map. For the drop, call `LRFMapCare.drops()` once the Map stands. The patch is a drawing and is not for merging.
