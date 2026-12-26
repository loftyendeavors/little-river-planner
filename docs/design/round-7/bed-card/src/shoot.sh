export PAGE="file:///home/claude/shop/bed-card/m/The Map - press it.html"
W='1707 842 2'
flock /tmp/chrome.lock python3 m/app/shot.py "$@" 2>&1 | grep -E "ERR|CON|FAIL|png"
