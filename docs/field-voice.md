# Scout in the field

[Three unscheduled ideas](IDEAS.md) · December 19, 2026

The grower wants to talk to the planner through Ray-Ban Meta Gen 3 glasses while working, with the phone locked in a pocket. Try seed inventory first. Keep one conversation going across the seed shelf, the scale and the weekly walk. All quantities below are examples.

## Seed inventory

> **Grower** — I have 14 grams of Genovese basil left.\
> **Scout** — Which lot, A7 or B2?\
> **Grower** — A7.\
> **Scout** — Change A7 from 18 grams to 14 grams? That would leave 20 grams on the shelf, 2 grams short for the next sowing. There are 10 grams on order.

Start with a stock lookup and a draft the grower can review in Seeds. Here B2 holds 6 g and the next sowing needs 22 g. Count only usable lots in the same unit. Ask for a packet size or a weight when the conversion is unknown.

“Left” replaces the count for one lot. “Arrived” matches an open order. Receiving all 10 g after the confirmed recount brings the shelf to 30 g and clears that order once. A partial receipt needs review. Only a completed sowing should draw seed for that job. Use the existing [seed library](../js/seedlib.js) for these distinctions.

### Seed inventory by photo

The owner, December 23, 2026, 9:28 pm: "scout could also bring you a photo recognition and counting software for seed inventory as well as being able to do it verbally". Not scheduled. It adds a third way beside pressing a picture (#1261) and saying it (#1262), and writes the same count through the same rules.

Two jobs, and they are not equally hard:

1. **Read the packet.** One photo of the label gives variety, supplier, lot, year and packet size. Scout matches it to a lot in the list and shows what it read, pale, for the grower to keep or refuse. What it cannot read stays empty. This saves the most typing and comes first.
   **It also adds seed** (his ask, December 23, 10:10 pm: "seed adding by camera"): when no lot matches, the same photo starts a new one, and a variety that isn't in the library is offered as a new variety with what the packet says. Several packets laid out in one photo become a list to go down. An order that was on its way is matched, so it isn't counted twice.
2. **Count the seed.** Loose seed spread in one layer on a plain sheet, photographed from above. Every seed counted gets a dot on the photo, so a miss or a clump shows; a press adds or removes one. The counting is ordinary image work on the phone, with no signal needed, not a guess by an AI model.

   **With a scale as well** (the owner, December 27, 2026, 3:39 pm: "dumping out the seeds on a scale with a tray of known dimensions would allow you to combine knowledge of seed weight with visual intelligence to determine" full or partly used packets, "could be captured in photo"). The seed is tipped into a tray that stands on the scale, and one photo takes in the seed and the scale's figure. Suggested order of work, not decided:
   1. **A small sample, spread out:** the photo counts it and the scale weighs it, which gives this lot's own seeds per gram. The supplier's figure is an average, and [a list of them](https://vitalseeds.co.uk/growing-resources/vital-seeds-resources/seeds-per-gram) runs from 600 to 1,200 for lettuce and from 220 to 500 for tomato.
   2. **Then all of it, in a heap:** its weight times that figure. The photo is not asked to count a heap, because from above it sees only the top layer.
   3. **The tray's known size** gives the photo its scale, so it knows how large one seed is and can tell two that touch from one. In [a study with wheat](https://pmc.ncbi.nlm.nih.gov/articles/PMC5209368), a phone using a sheet of paper that way was wrong by about 2 in 100, most of it from grains that touched.
   4. **The scale has to be fine enough.** One that shows 0.01 g needs a sample of about a quarter gram to be right within 2 in 100: 150 to 300 lettuce seeds, 55 to 125 tomato, 10 cucumber. A kitchen scale that shows whole grams does not do for a packet.
   5. **It could start without the photo:** the grower counts the sample and types two weights. Count seed already turns grams into seeds, but only for a packet whose count and weight are both on file.

Rules to hold:

- A count is a draft until the grower keeps it. Seeds that touch are marked "can't tell" and asked to be spread, never estimated in silence.
- Fine seed (basil, lettuce, microgreens) and large lots are better weighed: grams, times the packet's own seeds per gram. Scout says so instead of asking for a photo.
- A photo of a closed or foil packet says nothing about how much is in it.
- The photo stays on the device and is dropped after the count unless the grower keeps it with the lot.
- Refusing is one press.

**Try before building:** ten varieties of his from large to fine, each counted by hand, by photo, and by sample and scale, three times on his phone. A close estimate is enough (`docs/PRODUCT.md`, "Seed packets and lots"): build the counting for the sizes where it is close and quicker than pressing the picture, and point to the scale for the rest. The seed count before January 18 does not wait for this.

## Harvest recording

> **Grower** — Snap peas on trellis two. Six pounds, one pound culled.\
> **Scout** — Is six pounds the total or the good weight?\
> **Grower** — Total.\
> **Scout** — Five pounds marketable and one pound culled. Record this basket?

If the grower says “six good,” the total is 7 lb. Resolve the planting, harvest date, product and selling unit through the [harvest entry](../js/appplace.js). Keep estimates out of picked totals. An identical weight could be a second basket, so ask. Retrying the same save must never create another basket. Keep sales and customer allocations separate.

## Guided farm walk

*Built in December 2026 (#1217): the rules are in [`docs/product/scout.md`](product/scout.md). What follows is the research it came from.*

Follow the planner’s [walk route and time budget](../js/farmcore.js). Ask one question at a time. In a shared bed, “plant one” may need a variety. Read back “Pewter Pearl, plant one, 11.5 millimeters.” Correcting the head measurement must preserve that plant’s cluster count and the other variety’s reading.

Keep door, middle and back soil checks separate in the [walk log](../js/walklog.js). If the door feels dry, offer a task to check that spot tomorrow. Leave skipped checks open. As leak and wilt checks become available, distinguish a suspected leak from a repair and midday wilt from evening recovery. A walk observation never approves a watering schedule or operates equipment.

## One conversation across jobs

Keep a separate draft for each job. “Actually, fourteen” revises only the active draft. “Cancel” drops it. “Wrap up” separates saved work from open questions. On return, name the target and read back the pending change before asking for confirmation.

For a later voice save, recheck the farm, record and version. If anything changed, ask again. Use the planner’s normal save and undo paths. Distinguish a draft, a local save and a synced record. If a reply is lost, check the original save before retrying.

**Field test.** Start a seed recount, leave it unconfirmed, log a basket, interrupt a walk and say “back to seeds.” The count should still be a draft, the basket should appear once and the next walk question should be unchanged. Repeat near a fan and after a disconnect. Count phone touches, wrong targets and duplicate entries.

Test starting from a locked phone separately from continuing after locking it. Verify the glasses microphone, spoken replies, interruptions, mute and reconnect on the actual device. A quiet assistant may still be listening. Provide a clear stop control. Keep photos optional and on request. A packet label or plant photo could help identify a record, with the grower confirming the match before any change.
