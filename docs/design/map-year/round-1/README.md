# The Map through the year, round 1

**State:** drawn December 29, 2026; waits in the review book (page 242). Nothing is built. Only "keep it" or Approve approves it.

**The job:** at any date, see what is in the ground, what is empty and what is next.

Open `map-year.html` for the moving version (one file, no network). Stills: `computer-1-march` to `computer-6-bed`, and `phone-all`.

## How it reads

- **A garden** is a line drawing until something grows in it, then solid deep green. **A bed** takes color along its length on the day it is planted, lightens toward its first picking, is yellow-green while it is picked and goes back to an outline when it is cleared. Nothing is laid on top of the beds.
- **A white edge** means planted within 14 days. The garden's name carries the next crop and its date where there is room.
- **The land** is a pale cold blue while frost can still come.
- **The foot** holds play, the date, day back and on, Today, four keys with their counts, the hill of beds planted with the beds being picked in front, and a list of what is next. A key pressed leaves only its beds lit and changes the list. A bed pressed puts its own year in place of the hill.
- **On a phone** the gardens are tiles, three to a row. A garden pressed lists its beds.
- **Keyboard:** arrows a day, Page Up and Page Down two weeks, Home and End, Escape. With reduced motion the beds change at once, without gliding.

## If it is kept

It is one more choice in the Map's first key, "The year". The kept Map stays and still opens first. This changes a kept page, so the three rough forms were skipped.

## Made up

The farm, its layout, every planting and date: the made-up farm of the tests (`tests/farm`), read through the planner's own engine on its practice page.

## Weak points

- Crops are not named on the beds, only when one is pressed or pointed at.
- Crates and towers take color but are not counted among the 90 beds.
- On a phone the beds in a tile are too small to press one by one, and a long garden name is cut short on a narrow one.
- Looked at in Chromium at 1280, 1440, 1707 and 3440 wide, and at phone sizes 375, 402 and 430. Not tried in Safari or on a real phone.

## Making it again

```sh
cd page
python3 -I farm.py farm.json crates.json keys.json   # writes data.json
python3 -I build.py ../map-year.html <instrument-sans-latin-wght-normal.woff2>
```

`page.js` and `page.css` are a drawing's code, not the planner's: a build starts from the Map's own files.
