import re
from patch15 import rep
STEER = [
    (r"(’s|\bthe|\ba|\bno|\bNo|Not a|full-size) move\b", r"\1 steer"),
    (r"\bPast moves\b", "Past steers"), (r"\bMoves this season\b", "Steers this season"),
    (r"\bmoves to To do\b", "goes to To do"), (r"\(moves to Tasks\)", "(goes to Tasks)"), (r">Move to To do<", ">Put in To do<"), (r"'Move to To do'", "'Put in To do'"),
    (r"Dosatron that moves, the biggest first", "Dosatron that changes, the biggest first"), (r"bed EC moving", "bed EC changing"),
    (r"It moved the way the steer pointed", "It went the way the steer pointed"),
    (r"ppm moves of the elements", "ppm changes of the elements"),
]
def steer(s):
    for a, b in STEER: s = re.sub(a, b, s)
    return s
CSS = """
.lab{color:#66756d}
.kick{color:#66756d}
b[style*="font-size:15px"],b[style*="font-size:16px"]{font-size:17px!important;line-height:22px!important}
b[style*="font-size:14px"]{font-size:15.5px!important}
button.k,a.k{font-weight:700}
button.k.ink,a.k.ink{font-size:15px}
"""
GRP_MARK = '<span class="lab">{{q.when}} · {{q.why1}}</span>'
def scene_svg(expr, q='qg'):
    return (f'<svg viewBox="{{{{{expr}.vb}}}}" width="100%" role="img" aria-label="{{{{{expr}.label}}}}" style="display:block;overflow:visible;">'
      f'<sc-for list="{{{{{expr}.r}}}}" as="{q}" hint-placeholder-count="2"><rect x="{{{{{q}.x}}}}" y="{{{{{q}.y}}}}" width="{{{{{q}.w}}}}" height="{{{{{q}.h}}}}" rx="{{{{{q}.rx}}}}" fill="{{{{{q}.f}}}}" stroke="{{{{{q}.s}}}}" stroke-width="{{{{{q}.sw}}}}" stroke-dasharray="{{{{{q}.da}}}}" opacity="{{{{{q}.o}}}}"></rect></sc-for>'
      f'<sc-for list="{{{{{expr}.p}}}}" as="{q}" hint-placeholder-count="2"><path d="{{{{{q}.d}}}}" fill="{{{{{q}.f}}}}" stroke="{{{{{q}.s}}}}" stroke-width="{{{{{q}.sw}}}}" stroke-dasharray="{{{{{q}.da}}}}" stroke-linecap="{{{{{q}.cap}}}}" stroke-linejoin="round" opacity="{{{{{q}.o}}}}"></path></sc-for>'
      f'<sc-for list="{{{{{expr}.r2}}}}" as="{q}" hint-placeholder-count="1"><rect x="{{{{{q}.x}}}}" y="{{{{{q}.y}}}}" width="{{{{{q}.w}}}}" height="{{{{{q}.h}}}}" rx="{{{{{q}.rx}}}}" fill="{{{{{q}.f}}}}" stroke="{{{{{q}.s}}}}" stroke-width="{{{{{q}.sw}}}}" stroke-dasharray="{{{{{q}.da}}}}" opacity="{{{{{q}.o}}}}"></rect></sc-for>'
      f'<sc-for list="{{{{{expr}.c}}}}" as="{q}" hint-placeholder-count="1"><circle cx="{{{{{q}.x}}}}" cy="{{{{{q}.y}}}}" r="{{{{{q}.r}}}}" fill="{{{{{q}.f}}}}" stroke="{{{{{q}.s}}}}" stroke-width="{{{{{q}.sw}}}}"></circle></sc-for>'
      f'<sc-for list="{{{{{expr}.t}}}}" as="{q}" hint-placeholder-count="2"><text x="{{{{{q}.x}}}}" y="{{{{{q}.y}}}}" font-size="{{{{{q}.fs}}}}" font-weight="{{{{{q}.fw}}}}" fill="{{{{{q}.f}}}}" text-anchor="{{{{{q}.a}}}}" letter-spacing="{{{{{q}.ls}}}}">{{{{{q}.s}}}}</text></sc-for></svg>')
def patch16(name, s):
    s = steer(s)
    s = rep(s, '</helmet>', '<style>' + CSS + '</style>\n</helmet>')
    s = s.replace("=== 'hold' ? 'Hold' :", "=== 'hold' ? 'Keep' :").replace("word: 'Hold',", "word: 'Keep',").replace("'The ground: lowest '", "'Root zone: lowest '")
    if name == 'Water':
        s = rep(s, "nv.forEach((q, i) => { q.no = String(i + 1); }); const cv", "nv.forEach((q, i) => { q.no = String(i + 1); q.ap16 = q.grp ? grpEl16(q, 272) : S11(1, 1, ''); q.hasAp = !!q.grp; }); const cv")
        s = rep(s, GRP_MARK, GRP_MARK + '<sc-if value="{{q.hasAp}}" hint-placeholder-val="{{ false }}"><div style="margin-top:2px">' + scene_svg('q.ap16') + '</div></sc-if>')
    if name == 'PhoneWater' and GRP_MARK in s and "nv.forEach((q, i) => { q.no = String(i + 1); }); const open" in s:
        s = rep(s, "nv.forEach((q, i) => { q.no = String(i + 1); }); const open", "nv.forEach((q, i) => { q.no = String(i + 1); q.ap16 = q.grp ? grpEl16(q, 300) : S11(1, 1, ''); q.hasAp = !!q.grp; }); const open")
        s = rep(s, GRP_MARK, GRP_MARK + '<sc-if value="{{q.hasAp}}" hint-placeholder-val="{{ false }}"><div style="margin-top:2px">' + scene_svg('q.ap16') + '</div></sc-if>')
    return s
