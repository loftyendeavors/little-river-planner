# Which crops and beds earn their place, round 1 (Dec 29, 2026)

**Turned down** on December 29, 2026, 3:58 pm: "This needs some rethinking". See `round-2`. **The goal, in a grower's words:** "Which of my crops and beds are worth the work, and which should I grow less of?" The planner can say what a bed brings in, never what it takes to get it.

**One example.** Raspberries on the made-up farm bring in $1,063 for 59 hours: $18 an hour, where the grower asks for $30. They would need $13.23 a pound, not $8.00.

| Form | Still | What it is |
|---|---|---|
| **A. Steps** (recommended, finished) | `a-crops`, `a-beds`, `a-ground`, `a-first`, `a-phone` | One solid shape. A step is as wide as the hours a crop took and as tall as what an hour brought in, so its size is its money. Green pays, slate doesn't |
| B. The Map says it (rough) | `b-map` | The planner's Map with one more thing for a bed to say: what an hour of work in it brings in |
| C. One crop at a time (rough) | `c-one-crop` | A winter job: each crop that falls short, and one answer for next year |

A answers the question at a glance and opens down to one bed. B shows where but not how much work, so one small bed looks as grave as ten. C comes after the answer, not before it. B could join A later as a thing the Map can say.

## What the planner has today, and what it lacks

- **Has:** what each bed gives (harvest by price), the weeks a crop holds a bed, trays, jobs ticked on Today, what a seed lot cost.
- **Lacks:** any hours at all. Sales from the books are by crop, not by bed. Boxes, feed and fuel belong to no crop.
- **So "A Week Of Bed" works from the first harvest,** with nothing to enter. "An Hour Of Work" starts empty and says so (`a-first`).

## The least a grower enters

1. After a job is ticked, "How Long Did It Take?" Asked once a day at most, for the job that would tell most. Skip is always there.
2. "An Hour Has To Bring In", one figure, once.

One timing gives a pace (56 seconds a bunch), and the plan's own amounts spread it over the season. On the made-up farm 18 timings cover 80% of the hours. Where most of a crop's hours are still a guess, its step has a soft top and its figure says "about".

## Made up, and not checked

- Every pace is made up; no source gives them for a farm this size. Which crops fall short here says nothing about a real farm. Crops, beds, weeks and prices are the made-up farm's.
- To settle before a build: where a timing is saved (saved data, so T3), whether a second timing replaces the first or is averaged, what a helper's phone asks, and where a guess comes from before anything is timed.
- Left out: microgreens, and three crops without a price.
- The figures in `a-first` are written in by hand from the made-up plan. On `phone.html` the jobs on Today are a drawing.
- Not tried on a real phone, nor read aloud by a screen reader.

## Files

`earn.html` (computer; `?by=beds`, `?at=bed`, `?none`), `phone.html` (`?s=ask`, `saved`, `page`, `crop`) and `one-crop.html` work when opened from a server at the repository's root. `data.js` holds the made-up farm's rows, `calc.js` the sums, `chart.js` the steps. The Map in `b-map` is the planner's own, with the figures from `data.js` laid in. They show the look and are not the code to build.
