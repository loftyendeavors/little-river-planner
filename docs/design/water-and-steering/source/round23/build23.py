import sys
sys.path.insert(0, '/home/claude/r23/gen')
OUT = '/home/claude/r23/base'
for modname in sys.argv[1:]:
    mod = __import__(modname)
    for name, html in mod.boards():
        open(f'{OUT}/{name}.dc.html', 'w').write(html)
        print('wrote', name)
