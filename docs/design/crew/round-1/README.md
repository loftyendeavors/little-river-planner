# What the crew sees, round 1 (Dec 28, 2026)

A drawing for #482. Nothing here is built, and nothing is kept until the owner says "keep it".

- `crew-phone.webp`, from the left: the owner's Today, a helper's Today the same morning, its foot, a job, "Can't do it", adding a job, picking, the Map, Monday with the walk, the end of a house.
- `crew-yours.webp`: the crew on Your farm, adding someone, the first time their link is opened, one person, Today with what came back, who did what, who picked what, a walked house, what was found, the week's move.
- `crew-yours-laptop.webp`: Your farm on a laptop.

`crew.js` and `crew.css` are laid over the running planner, so every page under them is the planner's own, on the made-up farm. `shots.cjs` takes the stills.

## What it says

1. **One choice for each person: Jobs, or Jobs and the walk.** This changes the issue, which has "walker" and "hands": whoever walks also gets the jobs. The owner is the only one who says yes to a week.
2. **Three places: Today, Map, Harvest.** Houses and Field work real equipment, so they are not there. Nor are More, Scout, prices, revenue, orders, Loose ends, Nursery, Seed, Crops, Timeline and Your farm. The walk has no Scout key for the crew, though it has one for the owner: Scout can speak of prices and change the plan.
3. **Today is the same list, in plain words.** Every row says the crop and the bed, not what the seed shelf is short of. A tray sown for a customer says "Live trays", never whose it is. A note the owner shared stands under its job (#755).
4. **Jobs on hold stand at the foot, with their bed and the day it is free.** They have no ring and are not counted (#755). Another day's jobs are to look at, without a ring.
5. **"Can't do it" stands where "Put off to" is.** Moving a job changes the plan, so the helper says what is in the way and the owner chooses the day.
6. **Anyone can add a job:** what, and where. It goes on today's list with their name.
7. **Harvest is the pick list,** without the forecast. A pick is recorded with the name of whoever picked.
8. **The Map is to look at:** no Plant, no open beds, no moving, no other ways to color it.
9. **The walk is the kept one, page for page,** without the week's move, whether last week's worked, and lab results.
10. **What needs the owner stands over the owner's list:** "Maya can't sow Meadow Tide", "Maya walked House A". It is gone once answered. A walked house opens on what was found, then the move. The owner's own way to walk the other houses stays where it is.
11. **A done job says who and when.** Only that person or the owner can take it back.
12. **The crew stand on Your farm.** A person is let in by a link the owner texts (on a computer, copies). "Take Maya off" shuts that phone out.

## Asked with it

- May the crew record what they pick? Advice: yes, with their name on it.
- A link by text, or a name and a password? Advice: the link.

## Drawn from

The planner's own pages, no outside references: Today on a phone (`phone-layout/round-5`), the walk (`water-and-steering`, round 7), and the chef's link, which already lets someone outside see one page and nothing else.

## Made up, and not checked

- Maya, Sam and Ana, their times, the note and the reason are made up. The farm, its beds and its jobs are the made-up farm of the checks.
- The week's move, "Warmer days", is the planner's own answer to a house walked as lush two Mondays running.
- Not tried on a real phone, or by anyone on a crew. Checked at 360, 390 and 430 wide: nothing new is cut, under 48 to press, or under 13 px.
- Not drawn: the crew card while Devices and sync is off (its one row would open that first), and a crew phone without signal (the line over the bar says so today).
- The totals over the list are cut short at 360 wide ("trays to s…"). The planner does that today.

## Read by another model

Fable read round 1 the same day and held it back for four things, all mended before it was shown: a customer's name on a helper's rows, a "Can't do it" that was easy to miss, notes and seed amounts on a helper's job, and picking that was asked about but not drawn. Jobs on hold, orange words a helper can't act on, and doors that led nowhere were mended with them.

## What the build owes (T3)

From reading the code on Dec 28, 2026; none of it is tried.

- **A key for each person.** Today one passphrase opens the whole plan, and the greenhouse and irrigation controls with it, and an invited grower's link carries it (`js/invite.js`, `worker/lrf-plan-sync.js`). A crew link must never carry it. Each person needs a key of their own that the service knows, with what it may do.
- **A list the service keeps of who is let in.** A signed-in device holds a token that is good for 180 days and ends only when the passphrase changes, so one person can't be taken off today.
- **The service allows a crew key a short list and refuses the rest:** read the crew's copy, and add a record. Everything else it answers is shut to it, the whole-plan copies, orders, Scout, the houses and the clocks among them. Hiding a key on the page is not enough.
- **Records go up by a way of their own.** Saving today sends the whole plan as one file, which a crew phone must never hold or replace.
- **The phone is never sent what it may not show.** The crew's copy leaves out prices, revenue, orders, customers, unshared notes and lab results.
- **Who and when on every record:** a job done, a pick, a problem, a walked page, an added job. Records made before this have no name and say nothing.
- **Two phones and one job.** The first to record it wins, and the second is told who did it (#451).
- **No signal.** What is pressed waits on the phone and says so: "Kept on this phone" on the row until it has gone up, and "You told Joshua" only then. When a person is taken off while their phone is offline, what they recorded before that still comes in, and nothing after.
- **The link on an iPhone.** A page added to the Home Screen may start without what the browser had stored. The link is drawn as good until the person is taken off, so that it can be opened again there; tying it to one phone is safer and needs trying first.
- "Can't do it" is a new record. It ends when the job is done, put off or skipped.
- Limits and lab values stay the owner's by not being on a crew phone, and by the service refusing them.
