# sh shoot.sh: figures, then laptop.png and phone.png, each frame alone at scale 2
cd "$(dirname "$0")" && node figures.cjs && for f in lap:laptop ph:phone; do flock /tmp/chrome.lock python3 ../../parts/draw.py page.js 2 --page .${f%%:*} 0 "$PWD/${f##*:}.png"; done
