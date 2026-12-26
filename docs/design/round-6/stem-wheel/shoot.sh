#!/bin/sh
# sh shoot.sh: the pictures of page.js, drawn with ../../parts
cd "$(dirname "$0")"
s(){ flock /tmp/chrome2.lock python3 ../../parts/draw.py page.js 2 --page "$1" "$2" "$3"; }
s .lap 0 laptop.png; s .lap 1 laptop-2.png; s .ph 0 phone.png; s .ph 1 phone-2.png
