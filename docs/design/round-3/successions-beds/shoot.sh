#!/bin/sh
# sh shoot.sh: works the figures out of his plan, then draws laptop.png, laptop-2.png, phone.png, phone-2.png (frame alone, device scale 2) and first.png beside round 1.
cd "$(dirname "$0")/../.." || exit 1
D=round-3/successions-beds
node $D/figures.cjs || exit 1
for a in ".lap 0 laptop" ".lap 1 laptop-2" ".ph 0 phone" ".ph 1 phone-2"; do set -- $a; flock /tmp/chrome.lock python3 parts/draw.py $D/page.js 2 --page $1 $2 $D/$3.png || exit 1; done
flock /tmp/chrome.lock python3 round-3/beside.py $D "Successions, from the beds" round-1
