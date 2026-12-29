# Use your own yields next year, round 1

December 28, 2026. Kept (approved in the review book, 3:32 pm). The owner said "Do it" to the question itself (review book, "The review, 3 of 3", its fifth point): at the season's end Forecast asks to use the farm's own yields for next year. No yield changes without the owner's yes.

`laptop.png` and `phone.png` are the planner's own Forecast on the made-up farm, on December 1, 2027, with this page over it. The picks are made up; every other figure is worked out from that plan. `node draw.cjs <address>` takes them again, and the switches work.

## The rule
1. **When.** From December 1, on Forecast, and as one line on Today, until it is answered or put away with "Not this year". It is asked once a season.
2. **What is compared.** Each yield figure the plan rests on, a crop's or a variety's in one kind of place (field, tunnel, heated house, tower), against what was recorded from the plantings that use it. Only weeks that are over and have a record count: a week nobody wrote down is not a week with nothing picked. A yield typed on one planting, live trays, and a crop packed as two things are left out.
3. **What is asked.** A figure that was 15% or more off over the season, with at least three weeks that count. For a crop cleared in one cut, at least three plantings. These are the limits Picked already goes by (`js/picked.js`). The rest were close, and stay.
4. **What starts switched off.** A figure with fewer than two thirds of its weeks written down. It says so, and can still be switched on.
5. **What is never raised.** A crop sold by the plant or the head is not raised over one a plant: more than that was more plants, not a better yield.
6. **What yes does.** One press sets the switched-on figures for next year's plan, in one step with one Undo. This year's forecast keeps the figures it was made with, so Picked still compares with what was expected.

**Example.** Beets in the field are planned at 2 bunches a foot. Over 22 recorded weeks the forecast was off by 24% under. Next year reads 1.53 bunches a foot, and the same beds are forecast 117 bunches lower.

## Known limits
- Low picking can also mean that nobody bought it, or that a bed was lost. The records don't tell these apart, so the grower decides line by line.
- One season is one year's weather. The figure is asked about again the next December.
- The plan has one list of yields for every year it is turned to. Keeping this year's beside next year's is new saved data, so the build is T3.
