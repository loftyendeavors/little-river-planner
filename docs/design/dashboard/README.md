# The dashboard, with the review book inside (December 25, 2026)
His words, 11:26 pm: "Robust dashboard feature with links to review books as well please, or build interactive decision making into dashboard". 11:29 pm: "I want to see GitHub status as well, what's agents are doing, overall progress".

**The page:** https://claude.ai/artifact/WkyKfRnCb46L9WZtwCpBSf (id `f0fcb678-408e-4df9-b166-95c6c0d6d5c0`, private to him). One link for every round.

- **State:** the store's document `board/now`. `board.json` here is its source; `python3 github.py` fills in GitHub (`words.json` holds the plain words for each pull request, which are ready and which issue each ends). Then write it: `db_write_files`, op `set`, with the document's version. **No new version of the page is needed for that.**
- **What he presses:** `ratings` (one document a page of the book: `word`, `t` his comment, `q` the small questions), `answers` (the quick decisions), `ticks` (what only he can do), `notes` (what he wrote to Claude; set `read: true` and a short `reply` once it is dealt with). Read them with `db_list` at the start of every round.
- **A new book:** change `P` in `spec.py`, give the ids a new prefix (`b6-`), change `LS` in `book.js`, then `python3 seg.py` if boards are cut, `python3 make.py /home/claude/board`, `try-board.py` and `try.py`, and make it a new version of the same page. The book it replaces goes to `books` in `board.json` only if it had a page of its own.
- A yes to merging is never taken from the page: it is asked in the chat.
- Tried at 390 and 1707 wide in Chrome, with a stand-in for the store: answers, ticks and notes kept and read again, a half-written note not lost when the state changes. Not tried on a real phone.
