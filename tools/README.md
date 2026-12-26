Scratch tools of the shared parts' build. Copy them to `/home/claude/tools`; they expect the repository in
`/home/claude/little-river-planner`, `sh tests/setup.sh` run once, and `design/all-together` unpacked in `/home/claude/drawing`.

- `sync.sh`: the repository's code into the test app folder. Run it before a check or a picture.
- `shoot.py <app> <out> <WxH,…> <view,…> [script]`: pictures of pages, with the planner's own typeface.
- `bar.py <app> <out.png> <widths>`: the bar in eight states, with what it measures.
- `beside.py <app> <out.png>`: the bar beside its drawing. The phone's part is still to add.
- `lane.sh <log> <checks…>`: browser checks one after another. `ci.sh <sha>`, `why.sh <job>`: what GitHub says, and why.
- `phone.py <app> <out.png> [WxH] [states]`: the phone's frame in thirteen states, and what is under 48 by 48. `states.py`: first run, practice, Scout's round, a sheet.
- `beside_phone.py <app> <out.png>`: the phone's bar, head and More beside their drawing, the laptop's bar under them. It reads the drawings unpacked in `/home/claude/scratch`.
- `laptop-rest.js`: the two laptop measurements of #1393, started in his planner's tab. `phone-rest.html`: the phone's test, also a page of his at https://claude.ai/artifact/DiCo66My9TQP9YEo6PKmSG
