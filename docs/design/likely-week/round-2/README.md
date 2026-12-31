# A likely week for kitchens, round 2: polished (Dec 31, 2026)

Sent back on December 31, 2026, "slightly more polish"; round 3 follows. Form 1 of round 1, an amount in each week, polished.

| Still | What it shows |
|---|---|
| `polished` | The picked form beside the polished one, and the new moment |
| `polished-full` | The whole page on a phone and a laptop |

## What changed since round 1

1. **The bar says when.** "Likely. Amounts come two weeks before", in a deeper green that fades with distance. With too little room, only "Likely".
2. **One bar in Season and Week,** with its word inside it, in place of a pale strip with a word floating above.
3. **What a kitchen wants is sea blue,** not peach and orange, by the Cold ground rule (`docs/decisions/2026-12-29-cold-ground-colors.md`). Orange is left for the week that needs an answer. This reaches the kitchen's whole calendar, not only its likely weeks.
4. **New: the amount came in lower.** "77 lb on Aug 9. You asked for 90. This is what we can promise." Take 77 sets the week to 77. Still ask for 90 also sets it to 77, and puts the question to the farm in Review. Until the kitchen answers, its own amount stands.

## What a build has to settle

- **The amount must not leave the farm.** The sheet a kitchen is sent has to say "likely" without the figure. In the drawing the figure is in the sheet and only hidden.
- **The sync service refuses an ask for a week with no amount.** It has to take one for a likely week. It goes first, then the kitchens' page, then the planner's Promise key.
- **No limit in a likely week.** A kitchen can ask for more than its share, which departs from the rule that a chef never asks for more than its own figure. The farm has to see such asks as asks and not as sales.
- **An ask above the amount is moved out of the plan today** ("Harvest changed"). For a week that was likely it has to stay until the kitchen answers.
- Drawn in code but in no still: a week that ends with nothing ("None on Aug 9", with Take It Off). A variety's own likely weeks, and a kitchen that never answers, are not drawn.
- The delivery page opens two weeks ahead, so a crop promised only one week ahead would reach it without an amount.

## Made up, and not checked

As in round 1. Both answers were pressed in the drawing, in Chromium at 390 and 1280 wide. The repository's checks were not run on the drawing's code.

## Files

`drawing.patch` applies to the branch `chef-link/stage-1`. Serve the build with `../round-1/serve.cjs` on port 8812; `shots.cjs` takes the stills. It shows the look and is not the code to build.
