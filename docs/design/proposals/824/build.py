import json,re
# Makes drawing.html from a capture of the real Climate page (page.json) and the new parts (parts.js).   python3 build.py
from pathlib import Path
HERE=Path(__file__).resolve().parent; ROOT=HERE.parents[3]
cap=json.load(open(HERE/'page.json'))
css=(ROOT/'css/app.css').read_text(); extra=(HERE/'season.css').read_text(); more=''   # season.css: the Season page's own styles, until it is in css/app.css
import base64
fonts='@font-face{font-family:"Instrument Sans";font-weight:400 700;font-stretch:75% 100%;src:url(data:font/woff2;base64,'+base64.b64encode(open(ROOT/'fonts/instrument-sans-latin-standard-normal.woff2','rb').read()).decode()+')}'
own='''
.phone .lit .cl-pick{display:grid;grid-template-columns:repeat(3,auto);width:100%}.phone .lit .cl-pick button{padding-inline:4px}
.phone .cl-pick.four{display:grid;grid-template-columns:1fr 1fr}

[data-page]{display:contents}
[data-page][hidden]{display:none!important}
.sw{width:14px;height:14px;border-radius:4px;box-shadow:inset 0 0 0 1px rgb(19 36 28/.3);margin-right:6px;display:inline-block;vertical-align:-2px}
.cl-gear-b.mine[aria-expanded=true]{box-shadow:0 0 0 2px var(--ink)}
.cl-gear .cl-gear-e{gap:var(--space-8)}
.hand2{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:var(--space-12) var(--space-24);align-items:start}
.cl-gear-e .lit{display:grid;gap:var(--space-8);padding:var(--space-12);border-radius:var(--corner-12);background:#fff;box-shadow:inset 0 0 0 1px var(--line-soft);align-content:start}
.pair .cl-set-v{color:var(--ink);font-size:var(--type-15)}
.cl-units.two .cl-unit>header{gap:var(--space-8)}.cl-units.two .cl-unit-n{white-space:nowrap}
.pair{display:inline-flex;align-items:center;gap:var(--space-8);color:var(--muted);font-size:var(--type-13)}
.dates.cs{width:100%;margin:var(--space-8) 0 0;display:grid;gap:0}.dates-h{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:var(--space-8)}
.dr{display:grid;grid-template-columns:200px minmax(0,1fr);gap:var(--space-16);align-items:center;padding:var(--space-8) 0;border-top:1px solid var(--line-soft)}.dates-h+.dr{border-top:0}
.dr .cs-nt b{font-size:var(--type-15)}.dr .cs-nt>span{font-size:var(--type-13)}
.dot{display:inline-block;width:10px;height:10px;border-radius:3px;margin:0 4px 0 10px}.dot.was{background:#c3cec7}.dot.now{background:#15803d}
.cl-units.two{grid-template-columns:repeat(2,minmax(0,1fr))}.cl-gear-e .cl-unit{background:#fff}.sub{display:block;margin:var(--space-12) 0 0}
.effs{display:grid;gap:var(--space-12);color:var(--muted)}.effs .cs-eff{grid-template-columns:18px minmax(0,1fr);justify-content:start;white-space:normal;color:var(--ink-2)}.cs-eff,.lit{--go:#15803d;--cost:#a8650f}.effs .cs-eff b,.effs .cs-eff.more b{font-size:var(--type-18)}
.lit .cs-im .cs-eff.more b{font-size:var(--type-24)}.lit .cs-im{color:var(--ink-2)}
.drawn .cl-gear-e .btn.primary{margin:0}
.stamp{position:fixed;z-index:99;left:50%;bottom:8px;transform:translateX(-50%);padding:5px 12px;border-radius:99px;background:#13241c;color:#fff;font:500 12px 'Instrument Sans',system-ui;white-space:nowrap;pointer-events:none}
@container clhouse (max-width:640px){.hand2{grid-template-columns:minmax(0,1fr)}}
.phone .hand2{grid-template-columns:minmax(0,1fr)}.phone .dr{grid-template-columns:minmax(0,1fr);gap:var(--space-4)}.phone .cl-units.two{grid-template-columns:repeat(2,minmax(0,1fr))}.phone .cl-gear-e{padding:var(--space-12)}
.phone .cl-units.two .cl-unit>header{grid-template-columns:minmax(0,1fr);justify-items:start}
'''
E=json.load(open(HERE/'roof.json'))
js=open(HERE/'parts.js').read().replace('__HOUSE__','0').replace('__PROF__',json.dumps(E))
pages=''.join(f'<div data-page="{k}" hidden>{v["html"]}</div>' for k,v in cap.items())
out=f'<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Doors and shade cloth on the Climate page</title><style>{fonts}\n{css}\n{extra}\n{more}\n{own}</style></head><body>{pages}<div class="stamp">Drawing: only doors, shade cloth and bug screen press</div><script>{js}</script></body></html>'
open(HERE/'drawing.html','w').write(out); print(len(out))
