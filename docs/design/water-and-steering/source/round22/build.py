import sys, shutil, os
sys.path.insert(0, '/home/claude/r22/gen')
import clock
OUT = '/home/claude/r22/base'
open(f'{OUT}/ClockPage.dc.html', 'w').write(clock.laptop_board())
open(f'{OUT}/PhoneClockPage.dc.html', 'w').write(clock.phone_board())
for extra in sys.argv[1:]:
    mod = __import__(extra)
    for name, html in mod.boards():
        open(f'{OUT}/{name}.dc.html', 'w').write(html)
print('ok')
