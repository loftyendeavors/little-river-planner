# lane.sh <log> <check> ... : browser checks one after another, their lines kept in one log
cd /home/claude/little-river-planner; log=$1; shift; : > $log
for c in "$@"; do sh tests/b.sh $c 2>&1 | cut -c1-1800 >> $log; done; echo DONE >> $log
