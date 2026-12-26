#!/bin/sh
# sh shoot.sh: laptop.png, phone.png, phone-2.png through ../../parts/draw.py; the before pictures are round 6's page, drawn from its own source
cd "$(dirname "$0")"
d(){ flock /tmp/chrome.lock python3 ../../parts/draw.py "$1" 2 --page "$2" "$3" "$4"; }
d page.js .lap 0 laptop.png; d page.js .ph 0 phone.png; d page.js .ph 1 phone-2.png
[ "$1" = before ]||exit 0
cp ../../round-6/leaned-and-lowered/page.js before.js; cp ../../round-6/leaned-and-lowered/page.css before.css
d before.js .lap 0 before-laptop.png; d before.js .ph 0 before-phone.png; d before.js .ph 1 before-phone-2.png; rm before.js before.css
