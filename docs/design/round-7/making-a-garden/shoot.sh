#!/bin/sh
# sh shoot.sh: laptop.png, laptop-2.png, phone.png, phone-2.png of page.js with ../../parts
cd "$(dirname "$0")"
d(){ flock /tmp/chrome.lock python3 ../../parts/draw.py page.js 2 --page "$1" "$2" "$3"; }
d .lap 0 laptop.png;d .lap 1 laptop-2.png;d .ph 0 phone.png;d .ph 1 phone-2.png
