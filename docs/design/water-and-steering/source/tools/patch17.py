import re
from patch15 import rep
from patch16 import scene_svg, steer, CSS
CUKE_NARROW = "@media (max-width:760px){div[style*='display:flex'],span[style*='display:flex']{flex-wrap:wrap!important}.card,.card *{min-width:0!important;overflow-wrap:anywhere}[style*='grid-template-columns']{grid-template-columns:minmax(0,1fr)!important}.card{max-width:100%;box-sizing:border-box}}"
NAR = "typeof window !== 'undefined' && window.innerWidth < 760"
def balanced(s, i, tag):
    depth = 0
    for m in re.finditer(r'<' + tag + r'\b|</' + tag + r'>', s[i:]):
        depth += 1 if m.group(0).startswith('<' + tag) else -1
        if depth == 0: return i + m.end()
    raise SystemExit('unbalanced ' + tag)
def add_return(s, extra):
    i = s.index('class Component extends DCLogic'); j = s.rindex('\n  return {', i) + 1
    return s[:j + 10] + ' ' + extra + ', ' + s[j + 10:]
def patch17(name, s):
    if name == 'Water':
        mark = '<div class="card" style="padding:20px 24px;margin-top:20px">\n<div style="display:flex;flex-wrap:wrap;align-items:baseline;gap:6px 12px;margin-bottom:4px"><b style="font-size:18px">Every zone</b>'
        card = '<div class="card" style="padding:16px;margin-top:20px">' + scene_svg('wk17', 'qw17') + '</div>\n'
        s = rep(s, mark, card + mark)
        s = add_return(s, "wk17: weekEl17(ZONES, " + NAR + " ? 340 : 1340, 'fri')")
    if name == 'Feed':
        i = s.index('<sc-if value="{{d.sgOn}}"'); e = balanced(s, i, 'sc-if')
        new = ('<sc-if value="{{d.sgOn}}" hint-placeholder-val="{{ false }}"><div class="land" style="display:flex;flex-direction:column;gap:8px">'
               + scene_svg('d.fe17', 'qf17') + '<div class="lab" style="font-size:13px;line-height:18px">{{d.sg.why}}</div></div></sc-if>')
        s = s[:i] + new + s[e:]
        s = rep(s, "sgU: SUGG[id] ? badge11(udFeed(id), 58) : S11(1, 1),", "sgU: SUGG[id] ? badge11(udFeed(id), 58) : S11(1, 1), fe17: SUGG[id] ? feedEl17(id, (" + NAR + ") ? 330 : 470, { st: a }) : S11(1, 1),")
    if name == 'PhoneFeed':
        i = s.index('<div class="card land" style="padding:14px;border-radius:22px;outline:2px dashed #c98a3d')
        e = balanced(s, i, 'div')
        s = s[:i] + '<div class="card land" style="padding:12px;border-radius:22px;display:flex;flex-direction:column;gap:8px">' + scene_svg('fe17', 'qf17') + '</div>' + s[e:]
        s = add_return(s, "fe17: feedEl17('B', 330, { st: s.a })")
    if name == 'HouseCuke':
        s = rep(s, '</helmet>', '<style>' + CUKE_NARROW + '</style>\n</helmet>')
    return s
