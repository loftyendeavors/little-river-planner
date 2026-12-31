# What the last watering did at its meter

**The idea is kept and is polished before it is built, in the look of the planner's own charts.** Answered on December 31, 2026, at 11:17 am, on the drawing in `docs/design/proposals/897/` (#897): "the concept is fine but it needs serios visual polish. match our cold ground chart style or another chart on page".

**It replaces** the look of that first drawing. The polish is in `docs/design/last-watering/round-1/`.

**Why:** a clock reports that a valve ran, not that water reached the roots. The meter in the bed is the only thing on the farm that can say so, and nothing set the two side by side.

**Claude's choices, not answered one by one:**

- It stands under the zone that is pressed on Water, This week, and only where the zone has a shallow meter marked full and refill point and ran in the last seven days.
- A rise is claimed only with a reading in the two hours before the run and one in the two hours after it. Rain of more than 0.05 in on any day between those readings, rain that isn't known, reports that don't agree or a missing reading claim nothing, and say why.
- A day's rain is read once the day has ended, so an outdoor run shows its two readings the same day and is credited with the rise the day after. In a house there is no rain to wait for.
- A meter not heard since the run asks for the soil to be felt at root depth.
- A zone that ran more than three times that day waters in pulses and has no card: one pulse can't be told from the next.
- The pale hill is the forecast the week was approved on. A week not approved has none.
- Left out of the first drawing: the reading of the day before, and "What did we learn?" as a part of its own.
- It changes no minutes and saves nothing.

It changes `docs/product/water.md`.
