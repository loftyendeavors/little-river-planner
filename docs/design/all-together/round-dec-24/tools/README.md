# Two small tools for the chat that checks the boards
- `python3 cut.py board.png name [columns]` writes the whole board and its full-size pieces to `/tmp/look/`, to look at with your own eyes.
- `sh push.sh "message" path...` commits only those paths, rebases on the Map chat's pushes, and pushes to `design/all-together`. It expects the clone at `/home/claude/little-river-planner`.
