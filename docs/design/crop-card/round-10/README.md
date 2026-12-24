# Crop card, design round 10 (Dec 22, 2026)

A drawing, not a build: no pull request, nothing in the app changes until the owner says "keep it". It lives on this branch so the next session can fetch it (an archive kept as text in the project could not be unpacked).

    git fetch origin main && sh tests/setup.sh            # needs full history: git fetch --unshallow origin main
    mkdir -p /home/claude/kit && cp docs/design/crop-card/round-10/* /home/claude/kit/
    # the plan is not kept here: the project doc claude/crop-card-preview-plan-2026-12-22.cjs, written out once as plan.cjs
    node /home/claude/kit/plan.cjs "$PWD" /tmp/lrf-work/app/data/plan.json /home/claude/kit
    sh /home/claude/kit/build.sh                          # /tmp/cc/Crop-card-round-10.html
    cd /home/claude/kit && python3 acts.py                # 66 lines: every pull and typed figure, and its Undo
    python3 fits.py                                       # every planting's card: how many fit a 1707 x 860 window
    python3 phone.py                                      # a drip line pulled by touch at 390 wide

    python3 steps.py                                      # Scout's moves, the steps panel, its figures not cut off
    python3 motion.py                                     # what moves, frame by frame, and nothing with reduced motion
    python3 final.py                                      # the picture that is sent
    python3 states.py /tmp/cc/states.png [phone]          # nine states of the card side by side

`cropcard.js` is the card, `cropcard.css` goes at the end of `css/app.css`, `patch.py` wires it into `js/card.js`, `js/mapedit.js` (bed tops in Edit layout) and `index.html`.

## Build from this

**His word, Dec 22, 2026, 4:18 pm: "I think this the one to build."** `look.png` and `look-phone.png` show the card's states on the made-up farm. To make them again, or to press the drawing yourself, no plan of the owner's is needed (the project doc named above cannot be opened from the repository):

    sh tests/setup.sh && D=docs/design/crop-card/round-10 && O=/tmp/cc/app && mkdir -p $O/data
    node tools/app_folder.cjs "$PWD" $O && cp /tmp/lrf-work/app/data/* $O/data/ && python3 -I $D/patch.py $O $D
    node tools/build_offline.cjs $O /tmp/lrf-work/scratch/node_modules/@fontsource-variable /tmp/cc/look.html "crop card round 10"
    mkdir -p /tmp/cc/out && python3 $D/look.py /tmp/cc/look.html /tmp/cc/out

Two faults of the drawing not to carry over: a neighbouring crop's name runs under this planting's hatching (the shared bed in `look.png`), and two short neighbours cut each other's names (Containers).
