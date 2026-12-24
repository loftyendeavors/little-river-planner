"""Puts the data, font and pictures into page.html. python3 build.py <folder data.py wrote to>"""
import sys
o=sys.argv[1];r=lambda f:open(f'{o}/{f}').read()
s=open('page.html').read().replace('__CREST__',r('crest.svg')).replace('__FONT__',r('font.b64')).replace('__WATER__',r('water.uri')).replace('__DATA__',r('data.json'))
open('Phone-layout-round-3.html','w').write(s);print(len(s))
