# Walk photos may go to Scout's AI for guesses

**Yes, build it: when the grower presses Send to Scout, up to three photos and the crop's list of problems go to Scout's AI, and up to three guesses come back.** Chosen on December 31, 2026, at 4:09 pm, over "No, keep photos here" (#1092). With it: the farm's name, bed, date and place are never sent, and a limit of its own, $5 a month.

**It replaces** "Photos are not part of this" in the decision of December 22, 2026, on Scout's AI. The page is the one kept that day (rounds 4 and 5, #1105).

**What it rests on:** one trial, approved that afternoon and run once, on 20 published photos: 16 sick plants, two healthy ones, and two leaves on which speck and spot can't be told apart. Of the first 18, the right name was among three guesses on 17 and came first on 12. It was never wrong while sure. Both gray mold leaves were called late blight first. Published photos are clearer than a phone's in a house, so expect less here. It cost 23 cents. [The write-up](https://claude.ai/artifact/Jg2qH58QuuPZ2k7L1hMLMy).

**Claude's choices:**
- Late blight among the guesses always asks for a lab or the extension office first, because acting on it can mean pulling a crop.
- What the farm expects in that bed is not sent: told a wrong expectation on purpose, the trial's answers leaned to it.
- The photos are asked for on the route on which nobody keeps them. Cloudflare's own code sends that request on one address only, so the service uses that address and has no second way: if it fails, the grower is told, and names the find by hand.
- The month is counted in the service itself, from what each answer cost.
- Photos whose answer was lost on the way are not sent again unasked, because the first try may have been paid for. The service is reached first, so photos with no signal still wait and go by themselves.
- Undo takes back a sending that still waits. Photos changed before they went are not sent: only those the key was pressed for are.
- Guesses that came stand when one more photo brings none, and it says why. Undo of a name or of a photo leaves them too.
- A find kept unknown can still take a name from its guesses, but sends no more photos.
- "Keep the photos" stays beside "Send to Scout", and a spoken word only keeps them.
- An answer that comes during a walk is put in the plan when the walk closes.
- One more photo is sent together with the first ones, as a new look that is paid for again.

**The rule** is in `docs/product/scout.md`.
