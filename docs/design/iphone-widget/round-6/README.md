# Your day in order, with real photos

Drawn December 29, 2026. **Approved in the review book at 6:43 pm (page 263).** To "How often may Claude read your jobs for it?" the answer was "Every hour, 6 am to 6 pm".

A round between this one and round 5 drew each crop as a flat shape, because a widget that reads the planner through its own connector may show no photo. It was sent back at 6:17 pm: "Revert to previous version with real photos please and polish".

**So the widget is filled another way.** A scheduled Claude task reads the record through the read-only connector and writes the day into the widget's own data (at most 16 KB, at most one run an hour). A widget filled that way may show photos, and they come from the planner's photo store. Each run uses some of the grower's Claude allowance; how much is to be measured on the first day.

| Size | What it shows |
|---|---|
| Large | The job in hand over its crop's photo, with the time it is due; the day's sky, with the first delivery and the rain; the three jobs after it; the bar for the day |
| Medium | The job over its photo, the two jobs after it, and when the rain comes, in words |
| Small | The job over its photo, and the bar |
| Lock Screen | The job, its place and its time; or the jobs left |

Polished from round 5: the photo stays clear above the words and fades into the green; the sky is one bar with its hours under it; the photos beside the next jobs are larger; there are fewer lines and one green.

`widget.js` is the widget's code and `days.cjs` its four made-up days. The iPhone widget checker finds nothing broken or cut in the four sizes. Still to do in the build:

- a way to reach the jobs that don't fit in medium and small, which the checker asks for;
- the hour now from the clock (the drawing takes it from the data), and the forecast;
- how old the data is, once it is over two hours old in the working day;
- a try on a real iPhone.

Some store photos have white sides; `bare` says how wide they are. The finished pictures show a seed house's photos and are not kept here.
