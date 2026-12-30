# What got done each day, round 1 (Dec 30, 2026)

Waits for an answer. **The goal, in a grower's words:** "Press a day and see what was picked, watered and done, and what is still waiting. If something is wrong, press it and put it right." It is what is left of #1299.

**One example** (from #761). On June 25, 13 of 14 jobs are done. Lettuce for Kitchen Garden 7 waits, because its bed isn't free until June 29. 29 lb were picked: basil 3, cucumbers 18, peppers 8. House B was watered once, for 20 minutes. Two jobs are due tomorrow.

| Form | Still | What it is |
|---|---|---|
| **A. The day in photos** (recommended, finished) | `a-done`, `a-open`, `a-monday`, `p-done`, `p-open` | A photo for each thing done, with its amount on it, under Picked, Watered, Sown and Planted Out. A press opens its record at the side, or from the foot of a phone |
| B. A plain list (rough) | `b-list` | The same records, a line each |
| C. The farm, lit where work was done (rough) | `c-farm` | The Map in the dark, with the day's beds lit |

A shows the whole day at a glance, and the thing to press is the crop itself. B holds the same but reads as a ledger, and is the one to choose if days run to 30 records or more. C is a good picture and a poor record: a sowing happens in a tray and not in its bed, and eight tower plantings fall on one spot.

It is the planner's own Today page with one new tab, **Done**, beside The Day. The total "13 Jobs Done" opens it too. A day that has passed opens on its record at once, because nothing on it is left to do.

From the library: Correct a harvest (`harvest-correct/round-5`), whose photo to press, large amount and Undo it takes over, and Today itself.

## What it does

- A task counts once, on the day it was done. What waits is named, with the reason and one key.
- Pounds, bunches and minutes are added up apart, never together.
- A planting set out in part says so on its photo: "240 of 300".
- The amount of a harvest or a watering can be changed and undone. A job is taken back, and then waits again.
- An empty day says that nothing was recorded, and offers to add a harvest or a watering.
- It saves nothing of its own: no closing of the day, no reminder, no new kind of record.

## Made up, and not checked

- The jobs, beds, amounts and first pickings of June 21 to 25 are the made-up farm's (`tests/farm`), as the planner gives them. Every harvest and watering is invented, and so is the planting set out in part.
- Checked at 320, 402, 1280, 1707 and 2560 wide in Chromium, with the main keys pressed at a computer's and a phone's size (open, change, save, undo, take back, put off, tick, another day). See The Bed, Open Saturday and the two Add keys only say what they would open. Not tried on a real phone, in Safari, or with a screen reader.

## What a build has to settle

- **A job keeps only its day, not its hour,** while harvests and waterings keep both. So the record can't be put in order of time.
- A harvest with no weight reads "No weight", never zero, and stays out of the total. No such harvest is drawn here.
- A skipped job, and one done days late, need a word of their own on the photo. Neither is drawn.
- Whether a watering's minutes can be corrected where the controller sent them, or only where they were typed in.
- A day with more than about 25 records scrolls inside its card.

## Files

`record.html` works when opened from a server at the repository's root: `?done` opens the record, `?day=2027-06-21` a past day, `?open=1` one of its records. `rough.html?form=list` and `?form=farm` are the rough forms. `today.js` is the Today page as the planner draws it, `data.js` the week, `shots.cjs` takes the stills. The crop photos are not in the repository, so a letter stands in their place here. It shows the look and is not the code to build.
