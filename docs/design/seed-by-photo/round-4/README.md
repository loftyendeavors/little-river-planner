# Seed by photo, round 4: the seed wall with the crops' photos (December 28, 2026)

**Not kept.** Approved in the review book on Dec 28, 2026, 12:36 pm, then answered again at 1:37 pm: Change, "make sure there's an easy way to click scout and automate this workflow by voice control / meta glasses in the interface". `../round-5` is the answer. Part of #1384. How it works is as in `../round-2/README.md`, the bins as in `../round-3/README.md`.

**The answer to round 3** (owner, Dec 28, 2026, 12:11 pm): "one more polish please".

**What was wrong with round 3:** the wall was 28 dark bins of the same white paper, so only the label told them apart; the page said nothing the grower could act on until the seed was saved; and the picked packet's small photo was stretched until it blurred.

## What changed
- **A packet's front is its variety's own photo.** The wall is read by its pictures first. This follows the owner's ratings of December 23: real pictures beat clever ones.
- **A bin says what is short** for the season on its lip, before anything is saved. The page's head adds it up.
- **Beside the open photo on a computer:** the packet, what is left in it, and whether the whole variety is enough for the season, on one bar with a mark at what is to be sown.
- **Packets rise into their bins** one bin after another once the photos are read (240 ms a packet). It happens once, and not when the computer asks for less movement.

## Rules for the build
- At most five packets are drawn in a bin. The one in front is the variety sown most.
- A variety with no photo is a plain packet, pelleted lettuce a bottle, a handwritten lot a brown envelope.
- "Short" is the figure the Seed page already gives. No second sum is made here.
- A bin that asks something shows its question and not its shortage: one mark to a bin.

**Tools used:** `frontend-design` and `make-interfaces-feel-better`. **References:** the owner's ratings (`docs/design/library/rating-board-2/ratings.md`), the Seed page as it stands, and the owner's own seed wall, whose photo is not kept here.

**Real and made up:** the bin names and the varieties' photos are the owner's (the photos are those in `docs/design/library`). How many packets a bin holds, how full they are, some lots, the envelope, what is short and what is to sow are made up. The photo of the table is drawn (`../round-3/photo.py`).

**Pictures:** `computer.webp` (1440 by 900), `phone.webp`, `phone-settle.webp`, made by the planner itself with `seedphotos.js` and `wall.css`. Also looked at in 1280 by 720 and 1920 by 1080, and pressed through on a phone's width from the first page to the last. The drawing reads no photo and saves nothing.

**Not tried:** a real phone, Safari, and photos from the glasses.
