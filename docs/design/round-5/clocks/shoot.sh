#!/bin/sh
# sh shoot.sh: laptop.png, -2, -3 and phone.png, -2, -3 of clocks.js with ../../parts
cd "$(dirname "$0")"
for i in 0 1 2; do s=$([ $i = 0 ] || echo "-$((i+1))")
flock /tmp/chrome2.lock python3 ../../parts/draw.py clocks.js 2 --page .lap $i laptop$s.png
flock /tmp/chrome2.lock python3 ../../parts/draw.py clocks.js 2 --page .ph $i phone$s.png; done
