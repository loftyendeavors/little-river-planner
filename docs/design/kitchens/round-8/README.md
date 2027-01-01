# Kitchens, round 8: more for one kitchen in one week (Dec 31, 2026)

**Shown on Dec 31 and not kept: to be changed first. Not built.** The part of #741 that lets the farm go past a kitchen's share for one week. The card it opens from is kept (`../round-6`).

| Still | What it shows |
|---|---|
| `card` | The opened ask: now, and with one line more that leads to the window |
| `squeeze` | 120 heads for the week of August 2, more than is free: who gives up how much |
| `free` | The same amount in a fuller week: it comes from what is free |
| `fell` | The harvest came in lower than what was given |
| `phone` | The window at 390 px |

## How it reads

- **A bar is a week's harvest, divided.** The kitchen at the foot, everyone else over it, what is free at the top. The week in hand opens wide; a press on another opens that one.
- **The kitchen's part is dragged up,** or set with the keys or by typing. It pushes the others up. What is free goes first, and only then do the others get less, in step with their shares.
- **Who gives up how much is named** under the bar before anything is saved.
- **The dashed blue line is what they asked for,** the color a kitchen's wish has on its own page (`../../likely-week`).
- **Orange stands only where a given amount is no longer coming.** What was given stands until the grower changes it.
- One week at a time. A kitchen that wants more every week needs a larger share, set on its own page (`../round-7`).

## What a build has to settle

- **A new saved record,** a kitchen, a crop with its unit, a week and an amount. It takes the place of the share for that week and is never added to it. `js/appwork.js` already reads such a record (`buyerAllocations`); nothing writes one.
- **One place divides the harvest.** Forecast's list to send, the kitchens' pages (`js/cheflinks.js`) and Kitchens must all take the given amount from it, or they would show different figures.
- **Two given amounts in one week:** what one kitchen was given is not taken for another. The most that can be given is the harvest less what was given to others.
- **An order already saved** for a kitchen that gives up some: the window has to say so where its order is above what is left to it. Not drawn.
- **Approve and the share.** Approve says yes to 120 while the kitchen's page stops at 75. The new line says so, and Approve itself is as it was.
- **"Still ask for 90"** on a likely week could open this window. That drawing is not kept yet.

## Made up, and not checked

- *Made up:* the three kitchens, their asks, their shares (35, 30 and 20%), and the harvest of 96 in `fell`. *The made-up farm's own:* every other amount. The owner's plan has no kitchen asking yet.
- Photos stand in for the made-up farm's.
- Pressed and looked at in Chromium at 1280 and 390 px, with no page error. Dragging was not tried on a real phone, nor the window with a screen reader.

## Files

`shots.cjs <the built app> <photos> <out>` takes the stills. `draw.js` lies over the running planner and saves nothing.
