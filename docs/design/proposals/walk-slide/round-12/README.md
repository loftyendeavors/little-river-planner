# The farm walk, round 12: the last polish (drawn Dec 23, 2026). Waiting for his word

His words: "I like choice b, though it still needs refinement particulary on padding, font"; "its all looks great and just needs another polish". Drawing only; nothing is built until he says keep it.

| Board | What it shows |
|---|---|
| `walk-1-before-and-now.webp` | Where, Moist, What got done, Which pest?, the red end of the bar |
| `walk-2-before-now-and-movement.webp` | Stem, Anything new, Amount; then stills of the pill and of pages going on and back |
| `walk-3-pages-not-seen-before.webp` | Houses, the end of a house, Other ways, Add one, Photo, Lab result, a pest after its photo is pressed, Figures |

`mk12.py` makes `src.html` from round 11's, one change at a time. `build.py out.html` makes the page to press. `test.py out.html` presses through it. `shots.py`, `stills.py` and `boards.py` make the boards.

## What changed, by the ten faults
1. **Where:** a round 32 px mark on the spot in place of the pin. The name moves up or down, clear of it; in a short piece the name goes left and the mark right. A name that is too wide is set smaller. Pieces of a bed are now true to their feet on a short phone too.
2. **Moist:** the photo starts at the top edge of the screen, so the arm comes in from outside. Dry and Wet too.
3. **What got done:** the jobs fill the page, each with its picture. A ticked one folds to one line in 0.3 s and the rest take its room. Presses in that 0.3 s are let go, because the rows move.
4. **Which pest?:** its four photos, asked once. The pressed one grows into the page, with the bar to change it. Same number of presses as before. No dead key: Photo and Something else, both white. On the other pages with no answer yet, each word on the bar stands on a pale plate and the pale key is a plain line, "Press a word above".
5. **Red end:** the color stops before the pill when the pill is on the last word of a scale that ends in red (Found one, Didn't, Worse, Limp, Most).
6. **Chosen:** the three stems stand in one pale bar, and the reading has the white pill.
7. **Anything new:** the photos start below the top row.
8. **Amount:** "Each dot is a plant".
9. **Pages not seen before:** the words, choices and reasons are round 7's (`../../../water-and-steering/walk-round-7/`). Other ways and Something else are the same bar stood on end. The end of a house ties numbers on his beds to a list (his 5).
10. **Movement:** photo and words slide the whole width in 0.3 s, on from the right, back from the left. Top row, bar and key stay. The bar no longer wipes in: that was for show. None of it with reduced motion.

**Also:** the keys at the top are solid white, not see-through (no glass, `DESIGN.md`). On Houses only the next house has a dark key.

## Looked at outside farming
| Example | Took | Where it stands |
|---|---|---|
| [Merlin Bird ID, step by step](https://ixd.prattsi.org/2023/09/design-critique-merlin-bird-id-app/) | Every answer has its own picture, and the word for it appears when it is chosen | Which pest? |
| [ClearQuote, vehicle photos](https://cqapp.freshdesk.com/support/solutions/articles/89000017724-automated-image-capture) | A guide that shows which shots are taken, which is next and which are left | Photo |
| [Duolingo's streak page](https://blog.duolingo.com/streak-milestone-design-animation/) | An ending is one large statement, one line and one key. Left: the mascot and the show | The end of a house |
| [Apple, setting up Face ID](https://support.apple.com/en-us/108411) | One picture, one instruction, one key at the bottom | Photo, Add one |
| [Mitti (was iAuditor)](https://apps.apple.com/us/app/iauditor-inspections-checks/id499999532) | An answer and its photo stay together on one card | What got done |
| [Headspace](https://developer.apple.com/news/?id=fkfnhq8u) | A choice is a whole block, large enough to hit | Houses |
| [Typeform on phones](https://webflow-prod.typeform.com/blog/mobile-form-design-best-practices) | One question at a time; say what is needed, don't show a dead key | "Press a word above" |

## Real, made up, not drawn
- **Real:** beds, varieties and their feet, as in round 9 (from his plan, phone layout round 5).
- **Made up:** the date, readings, finds, jobs, 88 °F, the three potassium figures. The range 3.5 to 5% is the University of Georgia's. The 30 dots are not a count of his plants. All pictures are AI made and not checked by a plant lab.
- **In the page to press:** the camera is a still. Only Pests opens under Anything new. Scout's key does nothing. Speech needs a browser that has it.
- **Not drawn:** Feeding's two questions, fruit set, "Is one of these low?" after a lab result that isn't low, a disease lab's answer, naming the photos later.

## Clashes with the shared look, left as he settled them
Chosen is white here and green elsewhere; the yes key is `#173a2a`, darker than `#1f6b41`; the ground is `#f5f8f2`, paler than sage; the bed map stands on dark green; corners are 24 and answers 48 px; the bar is a color scale.

## Checked
`test.py`, whole output on the final page: both houses and every new page at 390x844, reduced motion, 390x664 and 360x640. No script error, no key moved after a press, nothing under 48 px, no cut words. Changed from round 11's test: one press more on the pest photo, and a second run through the new pages. On 360x640 Other ways, the end of a house and Add one scroll. **Not checked:** a real iPhone, Safari, gloves, sun, a real voice.
