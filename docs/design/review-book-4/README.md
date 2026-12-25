# Review book 4: the Map's look, the 13 polished pages, and what is next (December 25, 2026)

**State: answered, 11:43 to 11:50 am the same day; every answer in [answers.md](answers.md).** His words, 11:25 am: "Generate me an approve or deny / comment book please before we move on to next chat", and "Also list what's next".

**The book:** https://claude.ai/artifact/6hLwYFvB7WRiQTgGA5YLcg (id `2e1fbb96-53ae-4abe-8e00-78ee006cfeb9`, private to him). Read his answers: `db_list`, collection `ratings`, one document a page: `word` the key (Approve, Change, Deny; "Answered" on a page that is only a question), `t` his comment, `q` the small questions by their short names. `src/spec.py` holds every page's id, words and questions. **Approve is his "keep it".**

- 22 pages: 8 of the Map (`../map-look/round-8`, as it stood at commit 41385e1, 11:09 am), the 13 of `../round-4`, and one page that lists what is next, in order, with dates.
- Two pages have only a question: `ground` (light, deep green, or one between) and `season` (a ground that changes with the hour and season; advice: no).
- **Found while making it:** Harvest, Which bed and Successions still draw their beds in the old Map's tan and pill shapes. They need the Map's final look before they are built. It says so on their pages.
- Left out, because they are details to settle and not his to answer: "Mark" or "Add" thrips; an ask for a house on Hold stays gray; an order already in keeps its day when that day is turned off.
- Checked: every page at 390 and 1707 wide in Chrome (nothing wider than the screen, no key under 48 px, no picture missing); answers saved, closed and opened again with a stand-in for the store; the two pages to press open. Not tried on a real phone.
- Make it again, in `src`: `python3 seg.py`, `python3 map-pictures.py`, `python3 make.py /tmp/book4`, then `try.py` and `try-save.py`.

**When he says "done":** his answers word for word in `answers.md` here; what he approves in `docs/PRODUCT.md` the same day; the Map's answers go to the chat "Map: Finish the look, then hand it to the builders", the 13 pages' to "Design: Your word on the 13 polished pages".
