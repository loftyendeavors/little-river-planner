#!/bin/sh
# push.sh "message" path...   commits only those paths, rebases on the Map chat's pushes, pushes
set -e; cd /home/claude/little-river-planner; m=$1; shift
git add -- "$@"; git commit -qm "$m" -- "$@"
for i in 1 2 3; do git fetch -q origin design/all-together; git rebase -q origin/design/all-together 2>/dev/null || git -c rebase.autoStash=true rebase -q origin/design/all-together; git push -q origin HEAD:design/all-together && break; done
git log -1 --format='%H %s'
