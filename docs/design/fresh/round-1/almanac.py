"""python3 build.py: almanac-press-it.html, one self-contained page."""
import json,os
import pic
H=pic.H;rd=pic.rd;use=['cuke','mellow','contessa','goldstar','chameleon','gatsbi']
cut={k:pic.b64(f'pics/{k}.webp','image/webp') for k in use}
font='@font-face{font-family:BG;font-weight:200 800;font-stretch:75% 100%;src:url('+pic.b64('../../../../fonts/bricolage-grotesque-latin-standard-normal.woff2','font/woff2')+')}'
b=rd('b.js');b=b[:b.index('const sheetB=')];b=b.replace('const B_lap=','const B_lap0=')
js=f'const CUT={json.dumps(cut)};\n{rd("day.js")}\n{rd("season.js")}\n{b}\n{rd("almanac.js")}'
open('almanac-press-it.html','w',encoding='utf8').write(f'<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>The almanac, to press</title><style>{font}*{{box-sizing:border-box;margin:0;padding:0}}.lap{{width:1707px;height:842px;position:relative}}{rd("b.css")}{rd("almanac.css")}</style></head><body><script>{js}</script></body></html>')
print(os.path.getsize('almanac-press-it.html')//1024,'KB')
