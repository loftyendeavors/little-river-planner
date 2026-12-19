#!/usr/bin/env python3
"""Build boards: 20 (round 20 as kept) or 21 (adds r21.js + patch21 and the R21 board)."""
import os, sys, shutil
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from patch15 import patch15, BOARDS
from patch16 import patch16
from patch17 import patch17
from patch18 import patch18
from patch20 import patch20
SRC = '/home/claude/r21/canvas'; W = '/home/claude/r21/work'
mode = sys.argv[1] if len(sys.argv) > 1 else '20'
OUT = f'/home/claude/r21/build{mode}'
os.makedirs(OUT, exist_ok=True)
shutil.copy(f'{SRC}/support.js', f'{OUT}/support.js')
if os.path.exists(f'{OUT}/_blob'): shutil.rmtree(f'{OUT}/_blob')
shutil.copytree(f'{SRC}/_blob', f'{OUT}/_blob')
AP14 = open(f'{W}/ap14.js').read()
CH = ['r15', 'r16', 'r17', 'r18', 'r19', 'r20'] + (['r21'] if mode == '21' else [])
R15 = '\n'.join(open(f'{W}/{f}.js').read() for f in CH)
if mode == '21':
    from patch21 import patch21, extra_boards21
for b in BOARDS:
    s = patch20(b, patch18(b, patch17(b, patch16(b, patch15(b, open(f'{SRC}/{b}.dc.html').read(), AP14, R15)))))
    if mode == '21': s = patch21(b, s)
    open(f'{OUT}/{b}.dc.html', 'w').write(s)
if mode == '21': extra_boards21(OUT, SRC, AP14, R15)
print('built', OUT)
