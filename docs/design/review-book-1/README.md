# Review book 1: answered (December 24, 2026)

**All 53 pages answered, 9:03 to 9:29 am. His answers, what they add up to, where they clash and what each page does next: `answers.md`.** What follows is how the book was made.

**The book:** https://claude.ai/artifact/SdkhRDExjjvt2dG2Er4ABc (id `cf962bde-5d0c-41e9-9b6c-d14d35ed9613`, private to him).
**Read his answers:** `db_list`, collection `ratings`, one document a page: `a` the key pressed and `word` in words, `t` his note, `q` the small questions, `w` decisions marked wrong, `lines` his own words for Scout's tour (document `tour`). `src/spec.py` holds every page's id and text.

- 54 pages, 53 to answer. Order: the new look (8), what he may have missed (21), questions (13), answered this morning (5), kept last night (6), decisions (1). Questions moved ahead of the answered ones, because he asked for the unanswered first.
- Every picture was compared with the last push of its own branch: all are the latest. One drawing was missing from the list below and is in the book: delivery days, times and cut-off (`docs/design/delivery-windows/`, on `main`).
- Faults said on the page itself: Bricolage; a number pad in Crops' prices; eight keys on Autopilot's phone; 5 lb said and 5.75 shown in the tour; lettuce drawn too thin on Crops; no place for pests on Houses & fields; "Save a sheet" needs one sowing day.
- Checked: saving, closing and reopening in the artifact viewer; 360, 390 and 1707 wide in Chrome. Not tried on a real phone or in Safari.
- To make it again: `src/seg.py` finds the pictures on each board, `make.py` cuts them, `flat.py` lays the files side by side. They expect `/tmp/bk` and this repository in `/home/claude`; the walk's page comes from `proposals/walk-slide/round-14/build.py`, and `press/tour.html` is the tour's page with two lines added that send his notes to the book.

What follows is the brief it was made from.

---

# The review book: start here (December 24, 2026)

**The job: one book of last night's drawings and decisions for Joshua to go through. No new design in this chat.** His words, 7:15 am: "Next chat I want a polish review book for all decision and drawings made in last night round for approval disapproval or feedback. Before moving onto to next design round. I see you did some good stuff I missed!"

He missed things because some fifty files came one by one overnight. So the book's job is that nothing is missed and answering is quick.

## How to make it
- **One link, like boards 1 to 3**, which he liked ("I really like this process", "love this style of approval for design work"): one thing at a time, his answers saved as he goes. Reuse `docs/design/library/rating-board-1/link.js` and `link.py` in a NEW artifact with its own `db` (collection `ratings`, one document a page; saving worked, 56 of 56 read back). The rule about drawings as files has this as its known exception: he asks for the link. One publish, so he approves once. Read his answers with `db_list`.
- **Each page:** the drawing large and sharp (press to fill the screen), a title in his words, one line on what it is, what he said last with the time, and what changed since. Then three keys, **Keep, Change, No**, and a place to write or speak. "Press it" opens the working page where there is one. A strip shows how many are answered and which are left; he can stop and come back.
- **He is often on his phone**: thick fingers, pictures that zoom, nothing wider than the screen. Try it at 390 and at 1707 wide, and save, close and reopen once before sending the link.
- **Few words.** "Clear useful data that leads to action, no wordy explanations."
- **Honest labels:** what is made up in a picture, and "you haven't answered this" on those he may have missed.
- Pictures are on branch `design/all-together`, under `docs/design/`. Look at every one before it goes in; replace any that is out of date with the later round. Outside inspiration pictures do not go in the book.
- Polish the book, not the drawings. If a drawing has a plain fault, say so on its page.

## Pages, in this order
Folders are under `docs/design/`.

**A. The big ones, not answered**
1. The new look, "the mix": `fresh/round-1/fresh-2-mix.webp`; press `planner-press-it.html`. Beside it `fresh-1-three.webp` (A the farm, B the almanac, C the instrument). Say plainly that nothing of it is kept and that its heavy letters are Bricolage, which he once rated 3.
2. to 7. The six pages in that look: `family/round-1/family-1-nursery`, `-2-houses`, `-3-crops`, `-4-harvest`, `-5-timeline`, `-6-orders` (.webp).
8. Successions, three ways: `successions/round-12/succ-r12-three-ways.png`. Keys here are 1, 2, 3, None. Advice: 3, with 1's keys in its bar.

**B. Not answered, easy to have missed**
9. Scout sets up a farm: `scout-setup/round-1/scout-setup-1-walk.png`, `-2-phone.png`, press `-3-press-it.html`.
10. to 12. Forecast and Crop data's corners: `forecast-crops/round-1/crops-1-picked`, `-2-buyers`, `-3-figures` (.png).
13. to 16. Houses: `growing/round-2/houses-r2-1-autopilot`, `-2-air`, `-3-feed`, `-4-clocks` (.png).
17. to 20. Corners: `shell/corners-1/corners-1-offline`, `-2-empty`, `-3-signin-help-print`, `-4-screens` (.png).
21. to 23. Orders: `chef-and-orders/round-2/orders-2-inventory`, `-3-changes`, `-4-invoices` (.png).
24. Scout's tour, third round, 130 lines, 5 min 26 s: `scout-tour/round-3/`.
25. Field sheet, fourth round: `print-outs/round-4/print-r4-1-field.png`, `-2-days.png`, the PDF.
26. Leaving a whole feature out: `map-look/round-3/features-off.webp`, `towers-crates/round-1/farm-with.webp` and `farm-without.webp`.

**C. Answered this morning: his answer is shown, he only adds to it**
27. Map ("serious improvements"): `map-look/round-3/`, and `map-look/round-4/map-liked-and-refused.png`.
28. Lean and lower ("serious improvements"), and the stem wheel, **which he has not answered by itself**: `proposals/walk-slide/round-14/walk-r14-1-stem.webp`, `-2-lower.webp`. Two pages.
29. Harvest on the laptop ("serious improvements"): `chef-and-orders/round-2/orders-1-harvest-laptop.png`. The phone: "mobile fine".
30. Towers and crates ("much improved, needs a polish"): `towers-crates/round-1/towers-1` to `-4`. Crates are not answered by themselves.
31. Widgets ("serious improvement", the idea stays): `today-widgets/round-3/board.webp`.

**D. Kept last night: look once more, change your mind if you like**
32. Putting off a job in two presses (`all-together/pictures/putoff-r3.webp`). 33. Where the ground comes from, 34. making and changing a garden, 35. starting a farm (`farm-drawing/round-1/setup-1` to `-3`, the film, the press page). 36. Drawers and motion (`map-look/round-3/map-r3-4-press-it.html`). 37. The fourth word in the bar, "Houses & fields", is Claude's pick, not his.
Then one page that only lists what he kept earlier on December 23 (`all-together/README.md`, "Kept"), with small pictures from `all-together/pictures/`, each openable. He does not have to answer those.

**E. The questions**, one a page, with the advice as the first key: the fifteen in `whole-planner-redesign-night-of-2026-12-23.md` ("Questions for him"), less the two that pages 1 and 8 ask. The lean-or-lower question (cucumbers leaned or coiled) goes on page 28.

**F. Decisions recorded last night**, to correct if one is wrong: read `docs/PRODUCT.md`'s decision table for December 23 and 24 on `main` and show the ones from the evening on as a plain list, each with "That's wrong" beside it. Include 44 ports a tower (changed in his live plan at 11:35 pm).

If it comes out longer than about 45 pages, keep the order: he may stop after A and B, and that must already be useful.

## After he has answered
1. File his answers word for word in `docs/design/review-book-1/answers.md`, and his decisions in `docs/PRODUCT.md`, the same day.
2. Say in a few lines what is kept, what is redrawn and in what order.
3. **Then** the next design round, each its own chat, starting with the Map (`map-round-4-start-here-2026-12-24.md`), with `inspiration-for-every-page-2026-12-24.md` read first and his marks on it if he has given any.

Still true: nothing on the chef's own page changes before the Wequassett meeting on Saturday, December 26. Issue #1322 (towers) waits for his keep.
