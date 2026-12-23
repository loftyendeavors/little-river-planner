# Walk: one slide control (round 8, Dec 23, 2026)

**A proposal. Not kept yet: do not build from it.** The owner, Dec 23, 9:56 am, on the built round 7: he doesn't like the page with three pictures, thinks a slide or swap would suit a gloved hand better, and thinks the walk regressed in the polish.

- **One control** for plants, stem and midday: slide anywhere on the picture or its words, or press the wide key that names the next answer. The plant moves from where it is, never to where the finger lands. A finger that lands and lifts changes nothing. Nothing changes place.
- **No ordinary answer** (stem, midday): the picture starts between two answers, and the key waits.
- **Midday:** the big plant is 1 pm, the small one 7 pm, because flagged and limp differ by whether it came back, not by how far it drooped.
- **Signs:** one large picture at a time, slide to swap, one key "I see this".
- `wilt.webp`: 17 new frames, 560 px each, from `docs/design/water-and-steering/source/round23/turgor.py`; frames 0 to 8 are w 0 to .45, 8 to 16 are w .45 to 1; 28 samples, rendered at 640.
- `build.py` makes the one-file page from `src.html`; `shot.py` presses and slides through it at 390 x 844 and 360 x 640. Paths are the design chat's own.

Not checked: a real iPhone, Safari, gloves, sun.
