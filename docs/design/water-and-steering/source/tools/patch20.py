"""Round 20's page patches (the Feed page's Dosatron, cards, fill and record; plain words for readings)."""
import re
from patch15 import rep
D14 = open('/home/claude/r21/dosa/d14.svgpart').read().strip()
OLD_DOSA = re.compile(r'<defs>\s*<linearGradient id="dbody".*?<path d="M8 148h58l-4 56H12z" fill="url\(#dtank\)" stroke="#a9b5ae" stroke-width="1"></path>', re.S)
WORDS = [("'Inputs agree'", "'Readings agree'"), (', inputs agree', ', readings agree'), ('(inputs agree)', '(readings agree)'), ("agree: 'inputs agree'", "agree: 'readings agree'"),
         ("one: 'one input'", "one: 'one reading'"), ('One input backs it', 'One reading backs it'), ('one input backs it', 'one reading backs it'), ("'One input · '", "'One reading · '"),
         ('The inputs disagree.', 'The readings disagree.'), ('the inputs agree.', 'the readings agree.'), ("'inputs disagree'", "'readings disagree'"),
         ('>Inputs agree<', '>Readings agree<'), ('>One input<', '>One reading<'), ('of 8 inputs<', 'of 8 readings<'),
         ("daysS: 'calcium runs out Sunday; 5-11-26 lasts 10'", "daysS: 'to the next fill: the calcium nitrate tank runs out Sunday, the 5-11-26 tank lasts 10 days'")]
CARD_OLD = '<b style="font-size:17px;line-height:22px">{{c.n}}</b>\n<span style="flex:1"></span>'
CARD_NEW = '<b style="font-size:17px;line-height:22px">{{c.n}}</b><span style="font-size:12.5px;line-height:16px;color:#5d6c64">{{c.mix}}</span>\n<span style="flex:1"></span>'
FILL_OLD = '<sc-for list="{{d.fill}}" as="w" hint-placeholder-count="2"><div style="display:flex;justify-content:space-between;gap:12px;padding:8px 0;border-top:1px solid #eef2ef;font-size:14px;color:{{w.c}}"><span style="font-weight:{{w.fw}}">{{w.t}}</span><b style="text-align:right;white-space:nowrap">{{w.v}}</b></div></sc-for>'
TD = 'padding:8px 0;border-top:1px solid #eef2ef;color:{{w.c}}'
FILL_NEW = ('<div style="display:grid;grid-template-columns:62px minmax(0,1fr) auto auto;gap:0;font-size:14px;line-height:19px;margin-top:6px">'
            '<span class="lab" style="padding:2px 0 6px">Tank</span><span class="lab" style="padding:2px 14px 6px 0">Product</span><span class="lab" style="padding:2px 14px 6px 0;text-align:right">Water to add</span><span class="lab" style="padding:2px 0 6px;text-align:right">Weight</span>'
            f'<sc-for list="{{{{d.fill}}}}" as="w" hint-placeholder-count="2"><span style="{TD};font-weight:{{{{w.fw}}}}">{{{{w.tk}}}}</span><span style="{TD};padding-right:14px;font-weight:{{{{w.fw}}}}">{{{{w.pr}}}}</span>'
            f'<span style="{TD};padding-right:14px;text-align:right;white-space:nowrap">{{{{w.gal}}}}</span><b style="{TD};text-align:right;white-space:nowrap">{{{{w.v}}}}</b></sc-for></div>')
REC_OLD = '<sc-for list="{{rx.rows}}" as="r" hint-placeholder-count="4"><div style="padding:9px 0;border-top:1px solid #eef2ef;font-size:13px;line-height:18px"><div style="display:flex;gap:8px;align-items:center"><b style="width:56px;flex:none">{{r.d}}</b><span class="chip" style="background:{{r.bg}};color:{{r.fg}};height:22px">{{r.who}}</span></div><div style="margin-top:3px">{{r.t}}</div><sc-if value="{{r.hasS}}" hint-placeholder-val="{{ true }}"><div class="lab">{{r.s}}</div></sc-if></div></sc-for>'
RD = 'padding:10px 0;border-top:1px solid #eef2ef'
REC_NEW = ('<div style="display:grid;grid-template-columns:60px minmax(0,1fr) auto;gap:0;font-size:13px;line-height:18px">'
           '<span class="lab" style="padding:0 0 6px">Date</span><span class="lab" style="padding:0 0 6px">Recipe, or what was suggested</span><span class="lab" style="padding:0 0 6px;text-align:right">Outcome</span>'
           f'<sc-for list="{{{{rx.rows}}}}" as="r" hint-placeholder-count="4"><b style="{RD}">{{{{r.d}}}}</b><div style="{RD};min-width:0;padding-right:4px"><div>{{{{r.t}}}}</div><sc-if value="{{{{r.hasS}}}}" hint-placeholder-val="{{{{ true }}}}"><div class="lab" style="margin-top:2px">{{{{r.s}}}}</div></sc-if></div>'
           f'<div style="{RD};padding-left:12px;text-align:right"><span class="chip" style="background:{{{{r.bg}}}};color:{{{{r.fg}}}};height:22px;white-space:nowrap">{{{{r.who}}}}</span></div></sc-for></div>')
def patch20(name, s):
    for a, b in WORDS: s = s.replace(a, b)
    s = re.sub(r'\bOne input\b', 'One reading', s); s = re.sub(r'\bone input\b', 'one reading', s); s = s.replace("' inputs'", "' readings'")
    if name in ('Feed', 'PhoneFeed'):
        s, k = OLD_DOSA.subn(D14, s); assert k == 2, (name, k)
        s = s.replace("if (!x.set) return ['Set its strength', '#4c5e54'];", "if (!x.set) return ['Strength not set · set it in Equipment', '#4c5e54'];")
    if name == 'Feed':
        s = rep(s, CARD_OLD, CARD_NEW)
        s = rep(s, "big: daysOf(id, x), bigS: x.plan ? 'not fitted' : 'days left',",
                "big: big20(daysOf(id, x), x), bigS: x.plan ? 'not fitted' : daysOf(id, x) === '0' ? 'fill it' : 'to the next fill', mix: x.plan ? 'Two tanks in line, when the tunnel runs' : x.mix + (x.set ? ' · 1:' + x.ratio : ' · strength not set'),")
        s = rep(s, "if (id === 'A') return ['Potassium falling · any change comes at its fill, about July 15', '#13241c'];", "if (id === 'A') return ['Potassium falling · a new recipe comes at its fill, about July 15', '#13241c'];")
        s = rep(s, "  const pilot = PILOT[id]", "  fill = fill.map(fmtFill20);\n  const pilot = PILOT[id]")
        s = rep(s, "(a === 'acc' ? 'This fill, new recipe' : a === 'den' ? 'This fill, same recipe' : 'This fill, weights') : 'Next fill, weights'",
                "(a === 'acc' ? 'What goes in: the new recipe' : a === 'den' ? 'What goes in: the same recipe' : 'What goes in the tanks') : 'Next fill: what goes in'")
        s = rep(s, '<span class="lab">levels: {{d.lvlT}}</span>', '<span class="lab">tanks now {{d.lvlT}}</span>')
        s = rep(s, FILL_OLD, FILL_NEW)
        s = rep(s, "rows: rr.map(r => ({ ...r, hasS: !!r.s, bg: WHO[r.who][0], fg: WHO[r.who][1] })), mem", "rows: rr.map(r => ({ ...r, hasS: !!r.s, bg: WHO[r.who][0], fg: WHO[r.who][1] })).map(rec20), mem")
        s = rep(s, REC_OLD, REC_NEW)
        s = rep(s, "'left on this week’s water'", "'to the next fill, on this week’s water'")
        s = rep(s, '<span class="lab">heading · press for why</span>', '<span class="lab">readings · press for why</span>')
        s = rep(s, "lbT: s.lb ? 'Hide pounds' : 'Pounds this week with the water'", "lbT: s.lb ? 'Hide pounds' : 'Pounds of each element this week, by crop'")
        s = rep(s, '<div class="kick" style="margin-bottom:8px">3 · The recipe record</div>', '<div class="kick" style="margin-bottom:8px">3 · Recipe record</div>')
    return s
