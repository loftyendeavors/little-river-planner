# The farm walk, round 7: kept

**Kept by the owner on Dec 23, 2026, 7:20 am: "Go with 7".** He had seen it beside the first drawing and the combined one (`against-the-earlier-ones.webp`). It replaces rounds 4 to 6 (`../walk-plant-reading/`, `../walk-lab-result/`) for the pages, their order and their controls. The pictures, names and checks of those rounds stay. Drawing only: nothing here is app code.

| File | What it is |
|---|---|
| `app.js`, `round-7.css` | The kept walk: every page, its words, when it shows and what it saves. The source of truth for questions and order |
| `rules.js` | The move, as the drawing works it out (Dec 17). In the app the move comes from `js/farmcore.js`, never from this file; compare the two first |
| `problems.js` | Pests, diseases, fruit troubles and feeding signs a house, with pictures and descriptions |
| `look/walk.css`, `look/walk.js`, `look/board.webp` | The same pages in the phone's parts (phone layout round 5, #1128), and how a job on Today and a job on the walk are one record |
| `pictures/` | The 28 pictures not in the repository before; `elsewhere.json` says where the other 51 are |

The page to press is `docs/design/phone-layout/round-5/Phone-layout-round-5.html` on the branch `design/phone-layout-round-1`: Today, then Walk on House A. Screens lists every page.

**The look is the one in `look/`** (owner, Dec 23, 2026, 7:23 am: yes, for the walk's pages only): the same questions with answers, Back and Next 72 high, a chosen answer as a tint with a ring, and dark only for the key that goes on. It fills the screen, so it does not need the phone's bottom bar. The build is #1173 to #1186, #1089 to #1091 and #1102 to #1104.

## Rules of every page
- One question a page. The same rows in the same place: house and part, Scout and Close; five parts; the question; picture and answers; one optional row; Back and the key. Nothing changes place after a press.
- No slider: five words, at least 8 apart. The plant picture still slides under a thumb, from where it is.
- A second press on Back or the key within 0.3 s of a new page is let go.
- The key says the ordinary answer until something is pressed ("Looks balanced", "A few plants", "Nothing new", "None of these"). Midday, soil, leaks, last Monday's finds, fruit set and lab results have none: he has to choose.
- A walk left half done carries on where it stopped.

## The questions
| Question | When it shows | What it changes |
|---|---|---|
| Plants, a page a crop | Every walk | The move |
| Signs | A tomato off, first Monday that way | The move, or a job |
| Stems, three pages | Full size off, or due | The move |
| Leaks | A meter or flow says so | A job |
| Midday | After a hot or dry week | A job |
| Soil | A meter disagrees with the rest | Dry rules out drier beds and gives "Check the drip line"; moist or wet gives "Reseat the soil meter" |
| Last Monday's finds | Until gone | A job when no better |
| Anything new? | Every walk | A job; asked again the next Monday |
| What got done | Jobs not ticked in the week, his own to-dos with them | Not ticked comes back |
| Did last week's move work | A fast move that was done | "Didn't" takes that move off this week's list |
| Fruit set | The move would be More fruit, after 85 °F or over | Dropping gives "Keep every fruit that sets" |
| This week's move | Every walk | Nothing is sent until the week is approved |
| This week in the house | A move or a job | The list; he adds his own |

**Dropped:** bag drainage as a question (it stays under Drip and water, by eye, when he opens it); "Some of it" on jobs; where on the plant; the speck or spot question on leaves, now its check line.

## What the records can't hold yet
1. A find's places are a list of beds and a list of spots, not pairs: bed 2 at the back with bed 4 by the door comes back as four places. Needs pairs (T3).
2. A job ticked on Today and on the walk must be one job (T3).
3. `drain` wants ounces in and out; the page gives a band.
4. Fruit set belongs on the crop for the week; `fruitSet` on a plant row marks first set.
5. `houseMove` has no reason "tried last week, didn't work"; `chooseLever` moves to the next kind of lever, this page rules out one move. A slow move has to hold back "Did it work?".
6. `F.FEEL` has soggy; the page has three.

## Not checked
A real iPhone, gloves, sun. Hands free shows Scout's questions but does not listen. The readings, dates and lab figures are made up. The pictures are Figma AI's, not checked by a plant lab.
