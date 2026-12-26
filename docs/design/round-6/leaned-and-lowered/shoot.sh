#!/bin/sh
# sh shoot.sh: laptop.png, phone.png, phone-2.png of page.js with ../../parts. sh shoot.sh photo: photo-laptop.png and photo-phone.png
cd "$(dirname "$0")"
d(){ flock /tmp/chrome2.lock python3 ../../parts/draw.py "$1" 2 --page "$2" "$3" "$4"; }
if [ "$1" = photo ];then cp page.css with-photo.css;d with-photo.js .lap 0 photo-laptop.png;d with-photo.js .ph 0 photo-phone.png;rm with-photo.css
else d page.js .lap 0 laptop.png;d page.js .ph 0 phone.png;d page.js .ph 1 phone-2.png;fi
