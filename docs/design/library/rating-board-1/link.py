"""python3 link.py -> /tmp/board-link/index.html, the board that opens from a link and saves its ratings."""
import re,os
s=open('UI-rating-board-1.html',encoding='utf8').read();r=lambda f:open(f,encoding='utf8').read()
faces=''.join(re.findall(r'@font-face\{[^}]*\}',s));data=s[s.index('<script>const I=')+8:s.index('const RM=')]
css=r('style.css')+'''
html{color-scheme:light}.top{padding-top:calc(24px + env(safe-area-inset-top,0px))}[hidden]{display:none!important}.grp{padding-top:20px}
.jump button{flex:none;background:#e6eae7;border-radius:99px;padding:0 16px;height:44px;font-weight:550;font-size:15px;white-space:nowrap}.jump button.on{background:#14532d;color:#fff}
.count{max-width:1240px;margin:0 auto;padding:0 20px;color:#43524a}.dock{justify-content:space-between}.dock .n{flex:1;min-width:0;font-weight:500;font-size:14px;line-height:1.3}.dock button{white-space:nowrap;font-size:15px;padding:0 14px}@media(min-width:1000px){.dock{padding-left:max(20px,calc(50vw - 600px));padding-right:max(20px,calc(50vw - 600px))}}'''
os.makedirs('/tmp/board-link',exist_ok=True)
open('/tmp/board-link/index.html','w',encoding='utf8').write(f'''<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Planner designs to rate</title><meta name="claude:search" content="A board of 56 working interface designs for a farm planner, in ten questions, one at a time: the Today page, color, lettering, charts, laptop pages, finishing a job, moving between pages, setting a temperature, the bottom bar and the send key. Each design is pressed or dragged, then rated 1 to 5 with an optional note, and the ratings are saved."><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><style>{faces}{css}</style></head><body>
<header class="top"><h1>Planner designs to rate</h1><p>Ten short questions. In each, the first design is what you have now. Give every design a number: 1 is no, 5 is build this. Your ratings save as you press.</p></header><nav class="jump" id="jump" aria-label="Questions"></nav><p class="count"></p><main id="all"></main>
<div class="dock"><span class="n" id="state" role="status"></span><button class="q" id="copy">Copy</button><button id="next"></button></div>
<div class="out" role="dialog" aria-label="Your ratings"><p style="margin-bottom:10px;font-weight:600"></p><textarea readonly></textarea><button id="shut">Close</button></div>
<script>{data}{''.join(r(f+'.js') for f in('core','a','d','g','link'))}</script></body></html>''')
