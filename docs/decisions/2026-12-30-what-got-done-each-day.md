# What got done each day, in photos

**Today's page Done, and the page of any day gone by, show the day in photos: one for each harvest, watering and job, with its amount on it. A photo opens its record, to put the amount right or take it back.** Kept December 30, 2026, 7:04 pm, on a decision card (#1299). The drawing is `docs/design/day-record/round-1`.

**It replaces** the fold "done today" under the day's jobs, with an Undo on each row, and the plain list of a day gone by. A helper's phone and the Whole week keep the fold.

**Claude's choices, not answered one by one:**

- Pounds are never added to bunches, nor minutes to gallons: a heading says each unit by itself.
- A job done late says by how many days, in orange. A job skipped has its own heading and never counts as done.
- Only an amount typed in by hand is changed here. A watering the clock reported, or one whose reports disagree, opens in Water, where it is settled.
- A corrected watering keeps the first report and counts the new one in its place. Undo puts the first back.
- What still waits stands beside the photos on a computer and under them on a phone: three jobs, then a key to all of them.
- A harvest or a watering that was forgotten is added from the page of its day, with that day already set.
- Back closes a record, then the photos, then goes to the page before.

The rule is in `docs/product/shell.md`, "What got done each day".
