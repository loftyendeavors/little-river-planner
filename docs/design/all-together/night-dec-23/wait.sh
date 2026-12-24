#!/bin/sh
# waits until a new board line, or $1 seconds; prints progress and new boards
S=/home/claude/shared; touch $S/.seen; n=$(wc -l < $S/.seen); e=$(( $(date +%s) + ${1:-540} ))
while [ $(wc -l < $S/progress/boards) -le $n ] && [ $(date +%s) -lt $e ]; do sleep 5; done
echo "NEW:"; tail -n +$((n+1)) $S/progress/boards; cp $S/progress/boards $S/.seen
echo "PROGRESS:"; for f in $S/progress/*; do b=$(basename $f); [ $b != boards ] && echo "$b $(tail -1 $f) ($(( ($(date +%s)-$(stat -c %Y $f))/60 )) min)"; done; date +%s%3N
