# Review book 2: the 32 boards of December 24, 2026

**State: answered December 24, 1:09 to 1:16 pm; word for word in `answers.md`.** The second round, drawn from `../parts/`, is listed in the project note `design-round-2-start-here-2026-12-24.md`.

**The book:** https://claude.ai/artifact/Vei8YGMkuV5uV7ARRR2zye (id `e803bfcd-0ec5-4425-81ad-a906a501d701`, private to him). One page a board, numbered as in the project note `other-pages-start-here-2026-12-24.md`.
**Read his answers:** `db_list`, collection `ratings`, one document a page: `n` the board's number, `word` the key (Keep, Change, No), `t` his note, `q` the small questions by their short names. `src/spec.py` holds every page's id, text and questions.

- 32 pages, 22 questions on 17 of them: those of the note's table, no others. "Beans" (page `successions`) changes his live plan, only on his yes, and the live plan is read again first.
- Each page: the newest picture large, the board's own numbered lines under it as text, then the states, the phone and what it was before. Lean and lower, Successions and Scout's tour have their film or page to press.
- **Drawings not changed.** Said on the page or the cover: some bars still show "Saved"; the bed finder and Leaving a part out stand on the old pale ground.
- Mended for the book: the walk's page to press is drawn at one fixed size, so on a phone its green key was cut. The book scales it to the room there is.
- Checked: every page at 390 and 1707 wide in Chrome (nothing wider than the screen, no key under 48 px, no picture missing); answers saved, closed and opened again with a stand-in for the store; the first page in the artifact viewer. Not tried on a real phone or in Safari.
- Make it again: `python3 src/make.py /tmp/book2` (`src/seg.py` finds the pictures on each board, once), then `src/try.py` and `src/try-save.py` through `flock /tmp/chrome.lock`.

## When he says "done"
1. File his answers word for word in `answers.md` here, and what he kept in `docs/PRODUCT.md`, the same day (a notes-only pull request).
2. "Change": one agent a page, one new round from that board, brief in `../all-together/round-dec-24/BRIEF.md`. "No": nothing more is drawn until he says what is wrong.
3. Nothing is built from a board without his Keep. Nothing on the chef's own page changes before December 26.
