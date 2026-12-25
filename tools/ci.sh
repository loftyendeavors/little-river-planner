# ci.sh <sha>: what GitHub's checks say of a commit, only what is not a success
cd /home/claude/little-river-planner
gh api "repos/loftyendeavors/little-river-planner/commits/$1/check-runs?per_page=100" --jq '.check_runs[] | "\(.status) \(.conclusion) \(.name) \(.id)"' 2>/dev/null | grep -v "skipped" | awk '$2=="success"{n++;next}{print}END{print n" passed"}'
gh api "repos/loftyendeavors/little-river-planner/commits/$1/status" --jq '.statuses[] | "status: \(.context) \(.state) \(.description)"' 2>/dev/null
