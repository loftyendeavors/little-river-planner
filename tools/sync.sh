# the repository's code into the test app folder, with the typefaces beside it for pictures
cd /home/claude/little-river-planner && cp js/*.js /tmp/lrf-work/app/js/ 2>/dev/null; rm -f /tmp/lrf-work/app/js/pwa.js
node tools/app_folder.cjs . /tmp/lrf-work/app >/dev/null && cp -r fonts /tmp/lrf-work/app/ 
