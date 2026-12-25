# why.sh <job id>: the lines of a GitHub part that did not pass
cd /home/claude/little-river-planner
gh api repos/loftyendeavors/little-river-planner/actions/jobs/$1/logs 2>/dev/null | sed 's/^[^ ]* //' | grep -aE "^[a-z0-9.-]+ ([0-9]+ of [0-9]+ \[.|NO RESULT)|\"ok\": false" | cut -c1-1300
