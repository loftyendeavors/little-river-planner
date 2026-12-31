# Look Back at the Forecast, in bars

**How good the Forecast was is shown one crop at a time, a bar a week: the white bar is what was forecast, and it fills with what was picked and sold.** Kept as drawn on December 30, 2026, 7:11 pm: "Keep it in bars" (`docs/design/forecast-look-back/round-2/`; #1701).

**It replaces** the hills of round 1, and for this one kind of chart the rule that a season is drawn as hills (`DESIGN.md`, "Charts").

**Not built from that drawing:** the keys "Promise 2 Weeks Ahead" and "Leave It". A kitchen's page and the service behind it know an amount for a week, or none. None reads there as no harvest, and the kitchen can't ask for that week. So the key would either do nothing or hide the crop. It needs a "likely" week drawn on the kitchens' page and built there first. No crop can be advised before its first pickings of 2027, so nothing is lost by the wait.

**Claude's choices:**

- A crop is judged from three weeks at every distance, with two thirds of its due weeks written down. These are the limits Picked and the question about yields already go by.
- 85% of the forecast is a good week, and 80% of the weeks have to be good, as in the drawing. Every nearer distance has to hold as well.
- A week nobody wrote down stands pale and is not counted. Only where that week's own record says nothing was left to pick does it count as nothing picked.
- The varieties of a crop are read together, as the Forecast's rows are.
- All crops that hold seven weeks ahead are listed. The drawing had two of them and "41 more".
- What sold has no bar until the plan holds sales (#347). Until then the dark bar is what was picked.
- "Use My Own Yield" opens the question about yields that comes from December 1. Before that a line says so.
- On a phone an open crop has the back key every page has, before "All Crops".
- The first page, before there is a season, names the first crop that can be read and the day.

The rule is in `docs/product/field.md`, "Look Back says how far ahead each crop can be promised".
