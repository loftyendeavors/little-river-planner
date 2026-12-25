#!/bin/sh
# sh shoot.sh: laptop.png, phone.png, phone-2.png of page.js with ../../parts
cd "$(dirname "$0")"
flock /tmp/chrome2.lock python3 ../../parts/draw.py page.js 2 --page .lap 0 laptop.png
flock /tmp/chrome2.lock python3 ../../parts/draw.py page.js 2 --page .ph 0 phone.png
flock /tmp/chrome2.lock python3 ../../parts/draw.py page.js 2 --page .ph 1 phone-2.png
