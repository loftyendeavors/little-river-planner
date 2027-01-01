# Guests, round 3 (January 1, 2027)

One addition to the page kept in `../round-2/`: pausing a guest's farm. **Waits for the owner's answer. Not built on the page.** The service can already do it once #1930 is in (`LRFApp.sync().growers.pause(id)` and `.resume(id)`).

- An opened guest who has started a farm has "Pause Ines's Farm". It asks once, and says what it does: they can't save to the cloud until they are let back in, their planner tells them so, and both the farm and the copy on their own device are kept.
- A paused guest goes last in the list, as "Paused today", with "Let Ines Back In".
- Recommended: build it, so that one guest can be stopped without deleting anything.

`round-4/` is a polish of the page without this. If the pause is kept, its key goes under Write in an opened guest.
