#!/bin/sh
# sh shoot.sh: every picture of page.js with ../../parts
cd "$(dirname "$0")"; D="flock /tmp/chrome.lock python3 ../../parts/draw.py page.js 2 --page"
[ -n "$1" ] || $D .lap 0 laptop.png
i=0; for n in phone phone-2 phone-3 phone-4 phone-5 phone-6 phone-7; do case " ${*:-$n} " in *" $n "*) $D .ph $i $n.png;; esac; i=$((i+1)); done
