"""python3 build.py [folder] -> index.html, the board that opens from a link and saves its ratings (artifact database, collection `ratings`)."""
import re,os,sys,base64,glob
here=os.path.dirname(os.path.abspath(__file__));out=sys.argv[1] if len(sys.argv)>1 else '/home/claude/b3/out'
r=lambda f:open(os.path.join(here,f),encoding='utf8').read()
face=re.search(r'@font-face\{font-family:"IS"[^}]*\}',r('../rating-board-1/UI-rating-board-1.html')).group(0)
pics={os.path.basename(p)[:-5]:'data:image/webp;base64,'+base64.b64encode(open(p,'rb').read()).decode() for p in sorted(glob.glob(os.path.join(here,'pictures','*.webp')))}
js=''.join(r(f+'.js') for f in('kit','w1'))+'{'+r('link.js')+'}'
used={k for k in pics if re.search(r"['`%]"+k+r"['`%]",js)}
data='const I={'+',\n'.join(f'"{k}":"{v}"' for k,v in pics.items() if k in used)+'};\n'
os.makedirs(out,exist_ok=True)
open(out+'/index.html','w',encoding='utf8').write(f'''<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Planner pages to rate</title><meta name="claude:search" content="A board of still drawings of a farm planner's working pages, in five questions, one at a time: how full a list is, the calendar bar, a table with many columns, counting seed, and entering one figure. Each drawing is rated 1 to 5 with an optional note, and the ratings are saved."><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><style>{face}
{r('style.css')}</style></head><body>
<header class="top"><h1>Planner pages to rate</h1><p>Tasks, Nursery and Seeds, five questions. Every drawing is a still picture, so just look: nothing in it needs pressing. 1 is no, 5 is build this. Your ratings save as you press. Five more questions follow, drawn from what you say here.</p></header><nav class="jump" id="jump" aria-label="Questions"></nav><p class="count"></p><main id="all"></main>
<div class="dock"><span class="n" id="state" role="status"></span><button class="q" id="copy">Copy</button><button id="next"></button></div>
<div class="out" role="dialog" aria-label="Your ratings"><p style="margin-bottom:10px;font-weight:600"></p><textarea readonly></textarea><button id="shut">Close</button></div>
<script>{data}{js}</script></body></html>''')
print(out,os.path.getsize(out+'/index.html'))
