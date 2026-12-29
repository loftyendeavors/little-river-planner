# When a planting fails, round 1

Drawn December 29, 2026. **Rough round:** three forms side by side (review book page 220). Form A was picked the same day and is polished in `../round-2/`.

## The goal
A planting is marked as failed. The grower sees what was lost, what can still finish in that bed if it is sown today, and who was counting on the crop, and settles all three in one place.

**One example.** On June 9, 90 ft of summer squash fails before its first pick: 383 lb, July 13 to August 26. Summer squash sown the same day picks from August 21 to October 4 and brings back 383 lb. Beets would pick from July 28.

## The pictures
| Still | Shows |
|---|---|
| `rescue-1-forms` | A, one question at a time. B, the lost weeks and the choice as one picture, with the choices under it. C, a list of everything: lost, plant, tell, jobs |

**Advised: B.** The gap between the last pick and the next one is the thing to decide on, and only B shows it. A is quickest with one hand and hides the weeks. C leaves nothing out and gives everything the same weight.

## How it would work
- It opens from "Mark as failed", which already shows the loss and the kitchens at risk. The choice of the next crop and the message to the kitchens are new.
- Choices are crops that finish in the bed when sown today, with their own pick dates and amounts. They are not ranked by money: the most valuable one may be far more than can be sold.
- The planner writes the message to a kitchen. The grower sends it.
- Undo brings back the planting and its jobs.

## Made up, and not checked
- The farm is the made-up farm under `tests/farm`. Pounds, bunches and dates were worked out by the planner's own code for June 9, 2027. The height of each week in the picture is drawn from the weekly pounds and smoothed.
- The two kitchens' promised pounds are made up.
- The build has to work out choices from a sowing made today. The list the planner has now also offers transplants that would have to be sown weeks ago.
- Seed on the shelf isn't checked in the drawing.
- Not drawn: part of a planting failing, a bed in a greenhouse, a computer.

`rescue.html` opens from a copy of the repository served over http.
