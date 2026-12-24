#!/bin/sh
# sh shoot.sh: works the figures out of his plan, then draws laptop.png and phone.png (frame alone, device scale 2) and first.png beside round 13.
# The older drawing's two shots are made by start.py and do not change.
cd "$(dirname "$0")/../.." || exit 1
node round-3/successions-beds/figures.cjs || exit 1
flock /tmp/chrome.lock python3 parts/draw.py round-3/successions-beds/page.js 2 --page .lap 0 round-3/successions-beds/laptop.png || exit 1
flock /tmp/chrome.lock python3 parts/draw.py round-3/successions-beds/page.js 2 --page .ph 0 round-3/successions-beds/phone.png || exit 1
flock /tmp/chrome.lock python3 round-3/beside.py round-3/successions-beds "Successions, from the beds"
