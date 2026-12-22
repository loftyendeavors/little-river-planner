# Climate: charts and widgets, round 1 (December 22, 2026)

Not to be built until the owner says keep it. His words that day: "rethink the chart style and improve the climate page display of information with engaging and useful new widgets, improved chart design and more visual and effective way to display info" (5:15 pm); "i like the current icons quite a bit" (5:19 pm); "damp enough chart needs serious attention" (5:20 pm).

`drawing.html` is the running Climate page (with #1043) with the new parts put in, for three moments, two houses and the page of all houses, on a computer and a phone. "Today's page" shows it as it is. `build.py` makes it, `check.py` presses through 45 screens, `shot.py` takes pictures. `take.py`, `cap.py` and `data.py` captured the pages and worked out the figures; their paths are the workspace's.

| Part | In place of |
|---|---|
| One chart for every reading: coloured ground, the line in its ground's colour, names at the right, a straight forecast arrow, no dashes. The Water page's grammar (`docs/design/water-and-steering/STYLE.md`) | Four thin lines and a legend; the blue humidity chart |
| The pale shape behind the line: lowest to highest inside each hour | An hourly average that hid the backup heater's swings |
| Damp nights: five moons, 14 nights against 8 hours, 2026's runs on one lane | The leaf mold bar chart; "Over 85% for 18 of 24 hours" |
| Will venting help? / What would dry it? | New |
| House A beside House B | New |
| Backup heat, last 7 nights; in summer, highs and lows with hours over 85 °F | Gas (which read $0); Highs and lows |
| Three strips on one house | Three ring gauges, each meaning something else |
| Lowest tonight, Hottest today or Humidity now, by the day | Lowest tonight, always |
| The hours drawn: temperature, gusts, wind watch | A row of 15 boxes |

The icons are the page's own, unchanged. Pointing at any chart reads the same hour on all of them.

**The lines used:** tomato 60, 80, 85 °F and flowers dropping over 95 °F from `js/cropguide.js`; damp 85%; a damp night 8 hours at 85% between 5 pm and 9 am, five running (his line for House A, December 22; #1018). "Dry" under 50% and "Close" from 32 to 38 °F are this drawing's own and need a source or his word.

**Measured:** tonight's readings and forecast (5:14 pm); House A and B on July 1 to 4 and August 19 to 22, 2026; all damp night counts. **Worked out:** backup hours (the service's estimate) at 1.5 therms an hour and $1.977 a therm; drying, from the dew point, without the crop's own moisture. **Stand-ins:** in the two 2026 moments the forecast is what the house really did next, outside by the hour is drawn between the day's low and high, and the glass house's hours are made up.
