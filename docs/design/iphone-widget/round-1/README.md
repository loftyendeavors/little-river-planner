# The next job on an iPhone, round 1

Drawn December 29, 2026. **Kept that day at 2:58 pm, the form "The next job"**, with the note "This just give it a visual polish": [round 2](../round-2/README.md). The Home Screen and Lock Screen of an iPhone, made as a widget of the Claude app. Nothing is built and nothing reads the plan: every job, bed and figure is made up.

`widget.html` works: press a time of day and the four phones change. The pictures are taken from it.

## What it says
- **One answer:** the next job, how much of it, and where. The figure leads.
- **One shape:** a bar for the day. Green is done, white is the job in hand, the rest is still to do.
- **Larger sizes add, they don't stretch.** Medium: the two jobs after this one. Large: three, and the week as one ridge, as high as each day has jobs, like the days along the top of Today.
- **Late** is the one orange thing, in words and in the bar, and a late job comes first.
- **All done** says so and shows tomorrow's first jobs.
- **Old figures say how old they are** ("As of 7 am"), when the planner hasn't been opened since.
- **Lock Screen:** one line above the time, and a wide and a round one under it. They have no color there, so nothing depends on it.
- Pressing it is meant to open Today in the browser (not in the drawing). It has no Done key: that would write to the plan.

Two rough forms stand beside it: what to pick today, and the night ahead in one house.

## What an iPhone allows (checked December 29, 2026)
- The Claude app makes such widgets since December 2026, in beta on the Pro, Max and Ultra plans, from iOS 26.4 ([Claude's help page](https://support.claude.com/en/articles/18999074)). It can't be shared: each person makes their own. So it suits the grower, not a crew or a customer.
- New figures come every 15 to 60 minutes for a widget that is looked at often; iOS decides. Apple's own figure is [40 to 70 times a day](https://developer.apple.com/documentation/widgetkit/keeping-a-widget-up-to-date). It can't ring or notify, so it is never an alarm.
- It stops getting figures if the Claude app isn't opened for about a week.
- Letters are the iPhone's own; Instrument Sans can't be used.
- Its words show on a locked phone, unless Lock Screen Widgets is turned off in the iPhone's settings.

## What it would need, a decision of its own
A widget may hold no key or passphrase, so it can't open the plan's service by address. It can use one connector of the person's Claude account, and one they add themselves will do.

1. **A small record of the day,** made by the grower's planner when it saves, as the crew's copy is: for each of seven days the jobs' names, amounts, places and state. No prices, revenue, orders, customers' names or notes.
2. **A read-only connector** on the plan's service with one tool, "the farm's day", its own sign-in, and nothing that can write. It can be shut off without changing the passphrase.
3. The widget itself, from `next-job.js`.

The first two are T3 (saved data, the service). The day is as fresh as the last time the planner was open somewhere, which is why old figures say their time.

The other way, a scheduled Claude task that writes the day into the widget, runs once an hour at most and uses the account's allowance each time. Not advised.

## Not checked
Not tried on a real iPhone. The pictures come from the widget guide's own layout check, with a free typeface in place of Apple's; it found no word cut off in any state shown.
