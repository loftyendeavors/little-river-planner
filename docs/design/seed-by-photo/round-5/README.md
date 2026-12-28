# Seed by photo, round 5: the seed wall counted with Scout (December 28, 2026)

**Waiting for an answer** in the review book. Drawn, not built. Part of #1384. The wall itself is as in `../round-4/README.md`.

**The answer to round 4** (owner, Dec 28, 2026, 1:37 pm): "make sure there's an easy way to click scout and automate this workflow by voice control / meta glasses in the interface". How a bin is done was said in the chat: new packets are read from the label, opened and old lots are tipped out and counted one by one (1:23 pm); "auto advance within a "bin" once the new packets are marked", "count one and move to the next once I confirm amounts counted seem reasonable", "want really smooth workflow on this" (1:25 pm).

## What changed
- **Count with Scout** is the wall's one solid key, with her crest. Add photos stands beside it.
- **Her eyes are chosen once:** a phone on a stand, which sees each lot as it lands, or the photos taken with the glasses, which she goes through afterwards.
- **New packets:** one photo, each packet ringed with the count on its label, one yes for all.
- **Old lots, one at a time:** dashed places show where the packet and its seed go. Once hands are away each seed is ringed, the number stands large, and she asks if it looks right. A yes, or another number, brings the next lot up without a press.
- **When a bin is done** its varieties are listed with what is to be sown and what is short, and she asks for the next bin.
- **On a computer** the key shows a code that opens the page on the phone, and the wall fills in as the bins are counted. A bin opens to the photo each old lot was counted from.
- **The four printed cards are gone.** An opened packet is tipped out instead.

## Rules for the build
- What Scout says aloud is not written out. Each word she answers to has a key that does the same.
- A new number is said back before the next lot. Undo takes back the last lot.
- A count from a photo is saved as an estimate ("About 84"). The label's count is saved for an unopened packet.
- A photo is taken only when nothing in the picture moves.
- Every lot keeps the photo it was counted from, so a wrong number can be looked into.
- A crowded or overlapping spread is asked to be spread again, not guessed.

## What the glasses can do (read December 28, 2026)
- A web page may use the glasses' camera only on Meta Ray-Ban Display ([Meta's setup page](https://wearables.developer.meta.com/docs/develop/webapps/setup)). An iPhone app of its own may use Gen 1, Gen 2, Display and Oakley; Gen 3 is not listed, and store publishing was not open ([Meta's questions page](https://developers.meta.com/wearables/faq/)). So the planner's page can't see through them live.
- They can take photos that are added afterwards, and should serve as headphones and microphone over Bluetooth like any other pair. The second was not tried.
- Safari's own speech recognition fails after the first listen on iOS 27 ([WebKit 321436](https://bugs.webkit.org/show_bug.cgi?id=321436)). The planner doesn't use it there: `js/scoutvoice.js` sends the microphone to its own listener.

**Tools used:** `frontend-design` and `make-interfaces-feel-better`. **References:** Scout's card as kept in `docs/design/library/rating-board-3/count`, the owner's ratings, and round 4.

**Real and made up:** the bin names and the varieties' photos are the owner's. Packets, lots, counts, what is short and what is to sow are made up. The photos of the table are drawn (`photo.py`), and so is the code for the phone.

**Pictures:** `phone-start.webp`, `phone-count.webp`, `computer-start.webp`, `computer-bin.webp`, made by the planner itself with `seedphotos.js` and `wall.css`. Also looked at in 1280 by 720 and 1920 by 1080. The drawing hears nothing, reads no photo and saves nothing.

**Not tried:** the camera and the microphone together on a real phone, the glasses as microphone, and counting on the phone itself. One real photo of about 84 loose tomato seeds was counted as 76 to 80 by software on a computer.
