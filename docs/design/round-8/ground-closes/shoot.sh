#!/bin/sh
# sh shoot.sh: laptop.png (the farm's settings), laptop-2.png (kale in Crops), phone.png, phone-2.png, and the kept sheet as before-laptop-2.png and before-phone-2.png, through ../../parts/draw.py
cd "$(dirname "$0")"
d(){ flock /tmp/chrome.lock python3 ../../parts/draw.py "$1" 2 --page "$2" "$3" "$4"; }
d page.js .lap 0 laptop.png; d page.js .lap 1 laptop-2.png; d page.js .ph 0 phone.png; d page.js .ph 1 phone-2.png
cp page.css kept.css; d kept.js .lap 0 before-laptop-2.png; d kept.js .ph 0 before-phone-2.png; rm kept.css
