"""Round 21's page patches (the word sheet, the seal, small type on the phone, the crop balance words) and the R21 board."""
import re
from patch15 import rep
from patch18 import sc, G, WRAP, page, H2, cardS, head_model

# one way to say each thing, on every board (the word sheet on the R21 board lists them)
ALL = [
    ("const f1 = x => (Math.round(x * 100) / 100).toFixed(2).replace(/^0/, '');", "const f1 = x => (Math.round(x * 100) / 100).toFixed(2);"),   # 0.47 in, never .47
    ("(m / z.runs) + ' min × ' + z.runs : (skip", "(m / z.runs) + ' min × ' + z.runs + ' runs' : (skip"),                             # 4 min × 10 runs
    ("(z.now / z.runs) + ' min × ' + z.runs : z.skip", "(z.now / z.runs) + ' min × ' + z.runs + ' runs' : z.skip"),
    ("word: dir === 'hold' ? 'Keep'", "word: dir === 'hold' ? 'No change'"), ("=== 'hold' ? 'Keep' :", "=== 'hold' ? 'No change' :"),
    ("word: 'Keep', fig: 'same next week'", "word: 'No change', fig: 'same next week'"), ("u.word = 'Keep'", "u.word = 'No change'"),
    ("keep: 'Keeps' }", "keep: 'No change' }"), ("Keeps stay plain.", "No change stays plain."), ("Keeps.' }", "No change.' }"),
    ("const udSay = u => ({ word: u.word,", "const udSay = u => ({ word: u.word + (u.basis === 'one' && !/one reading/.test(u.word) ? ' · one reading' : ''),"),
    ("q.udW = w.word + (u.basis === 'one' ? ' · one reading' : '');", "q.udW = w.word;"),
    (": inputs agree", ": readings agree"), ("'Pointing at a zone that keeps'", "'Pointing at a zone with no change'"),
    ("The week ahead is the arrow on the chart.", "The forecast is the arrow above the chart."),
    ("flowers 4 in. below the tip", "flowers 4 in below the tip"),
    ("(+p.rain).toFixed(2).replace(/^0/, '')", "(+p.rain).toFixed(2) + ' in'"), ("(+p.rain).toFixed(1).replace(/^0/, '')", "(+p.rain).toFixed(1) + ' in'"),
    ("z.ch === 'keep' ? 'Keeps' :", "z.ch === 'keep' ? 'No change' :"),
    ("Equipment keeps setting a Dosatron up.", "A Dosatron is set up in Equipment."),
]
# the crop balance (his notes from 4:32 pm): Spindly · Lean · Balanced · Lush · Bullish
BALANCE = [("v >= .75 ? 'Slightly bullish' : v >= .25 ? 'Nearer right' : v > -.25 ? 'Right' : v > -.75 ? 'A little lean' : 'Lean'",
            "v >= .75 ? 'Bullish' : v >= .25 ? 'Lush' : v > -.25 ? 'Balanced' : v > -.75 ? 'Lean' : 'Spindly'"),
           (">Nearer right</div><span class=\"lab\">slightly bullish", ">Lush</div><span class=\"lab\">bullish"),
           ('font-size:26px;margin-top:4px">Right<', 'font-size:26px;margin-top:4px">Balanced<'),
           ("<span>Lean</span><span>Right</span><span>Bullish</span>", "<span>Spindly</span><span>Balanced</span><span>Bullish</span>"),
           ("Full size slightly bullish,", "Full size bullish,"), ("moved toward right", "moved toward balanced")]
TIME = re.compile(r"\b(\d{1,2}):00 (am|pm)\b")          # 6 am, 12 pm: minutes only when they are not :00

# Water: the Needs you cards keep their own height (no empty card under a short one)
NEEDGRID_OLD = '<div class="kick" style="margin:18px 0 10px">This week</div>\n<div style="display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px">'
NEEDGRID_NEW = '<div class="kick" style="margin:18px 0 10px">This week</div>\n<div style="display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;align-items:start">'

# "keeps" (meaning no change) gone from every path a state could show
KEEPS = [("last week’s schedule keeps running, Thursday off included", "last week’s schedule runs again, Thursday off included"),
                 ("say: 'Autopilot keeps ' + minsWord", "say: 'Autopilot: no change, ' + minsWord"),
                 ("return z.n + ' keeps: ' + minsWord", "return z.n + ': no change, ' + minsWord"),
                 ("ap.kind === 'keep' ? 'keeps ' + minsWord", "ap.kind === 'keep' ? 'no change, ' + minsWord"),
                 ("z.now === z.last ? 'keeps ' + minsWord", "z.now === z.last ? 'no change, ' + minsWord"),
                 ("why:'Cherry looks right. It keeps its water:", "why:'Cherry looks right. Its water stays as it is:")]
KEEPS += [("It keeps running last week’s schedule.", "It runs last week’s schedule."), ("It keeps running what it read back Monday.", "It runs what it read back Monday."), ("205 keeps running last week’s schedule", "205 runs last week’s schedule"), ("Its own valve keeps it out of the full-size w", "On its own valve, it stays out of the full-size w"), ("Cherry keeps its water on its own valve.", "Cherry’s water stays as it is, on its own valve.")]
NOTEST = [("'Inputs agree' : a.basis === 'thin' ? (a.ar === '?' ? 'Readings disagree' : 'One input') : 'Nothing measured'", "'Readings agree' : a.basis === 'thin' ? (a.ar === '?' ? 'Readings disagree' : 'One reading') : 'No test'"), ("none: 'Nothing measured' }", "none: 'No test' }"), ("'One reading') : 'Nothing measured';", "'One reading') : 'No test';")]

def patch21(name, s):
    for a, b in ALL: s = s.replace(a, b)
    s = TIME.sub(r"\1 \2", s)
    for a, b in BALANCE: s = s.replace(a, b)
    for a, b in KEEPS + NOTEST: s = s.replace(a, b)
    if name == 'PhoneHouse':
        s = s.replace("min × 3' + (z.skip", "min × 3 runs' + (z.skip").replace(">Walk done 8:31<", ">Walk done 8:31 am<")
    if name == 'Water':
        s = rep(s, "</i>205 offline since 5:12 am · {{waitN}} waiting</a>", "</i><span>205 offline since 5:12 am · {{waitN}} waiting</span></a>")
        s = rep(s, NEEDGRID_OLD, NEEDGRID_NEW)
    if name == 'Feed':
        s = rep(s, "daysOf(id, x) === '0' ? 'fill it' : 'to the next fill'", "daysOf(id, x) === '0' ? 'is the fill day' : 'to the next fill'")
    if name in ('Feed', 'PhoneFeed'):
        s = s.replace("'Potassium falling · a new recipe comes at its fill, about July 15'", "'Potassium falling · new recipe at the July 15 fill'")
        s = s.replace("t: 'Calcium nitrate 1.075 · 5-11-26 1.625'", "t: 'Calcium nitrate 1.075 lb · 5-11-26 1.625'")
        s = s.replace("'Backed by: ' + g.backs", "'Backed by: ' + g.backs.charAt(0).toLowerCase() + g.backs.slice(1)")
        # the tank level inside a small Dosatron drawing: big enough to read (10.5 px and up), or left to the words
        def lv(svg_w, fs):
            nonlocal s
            i = 0
            while True:
                i = s.find(f'<svg viewBox="0 0 74 206" width="{svg_w}"', i)
                if i < 0: return
                j = s.index('</svg>', i); blk = s[i:j]
                blk = re.sub(r'<text x="37" y="186" text-anchor="middle" font-size="1[34]" font-weight="700" fill="#13241c">\{\{u\.lv\}\}</text>',
                             '' if fs == 0 else f'<text x="37" y="190" text-anchor="middle" font-size="{fs}" font-weight="700" fill="#13241c">{{{{u.lv}}}}</text>', blk)
                s = s[:i] + blk + s[j:]; i = i + len(blk)
        if name == 'PhoneFeed':
            s = rep(s, "A: ['Potassium falling · change at its fill, July 15', '#13241c']", "A: ['Potassium falling · new recipe at the July 15 fill', '#13241c']")
            s = rep(s, "big: x.plan ? '—' : id === 'B' ? (s.filled ? '28' : '0') : String(x.days),", "big: x.plan ? '—' : id === 'B' ? (s.filled ? '28' : 'Today') : String(x.days), bigU: id === 'B' && !s.filled ? '' : 'days',")
            s = rep(s, '{{c.big}}</b><span class="lab" style="font-size:11px">days</span>', '{{c.big}}</b><span class="lab" style="font-size:11px">{{c.bigU}}</span>')
            s = rep(s, 'style="flex:1;height:36px;border-radius:9px;font-size:13px;font-weight:700;background:{{p.bg}};box-shadow:{{p.sh}}">{{p.t}}</button>', 'style="flex:1;height:36px;border-radius:9px;font-size:13px;font-weight:700;text-align:center;background:{{p.bg}};box-shadow:{{p.sh}}">{{p.t}}</button>')
        if name == 'Feed': lv('46', 21)
        else: lv('22', 0); lv('40', 20)
    return s

R21COMP = r"""
class Component extends DCLogic {
 state = {};
 renderVals() {
  const nar = typeof window !== 'undefined' && window.innerWidth < 760, NW = nar ? 330 : 0, Z = id => ZONES.find(z => z.id === id);
  const a1 = Z('a1'), a2 = Z('a2'), b1 = Z('b1'), ffs = Z('o1');
  const grp = { zs: ZONES.filter(z => OFF15[z.id] && z.kind === 'out') };
  return {
   za1: rootCard14(a1, NW || 640, nar ? 360 : 380, { mon: true }), zb1: rootCard14(b1, NW || 640, nar ? 360 : 380, { mon: true }),
   zfs: rootCard14(ffs, NW || 640, nar ? 360 : 380, {}), zP: rootCard14(a2, 340, 360, { mon: true }),
   apWeek: apEl21(a2, NW || 640, { mon: true }), apBag: apEl21(b1, NW || 640, { mon: true }), apOne: apEl21(ffs, NW || 640, {}), apOneP: apEl21(ffs, 330, {}),
   wkMon: weekEl17(ZONES, NW || 1340, 'mon'), wkMonP: weekEl17(ZONES, 340, 'mon'),
   fA: feedEl21('A', NW || 640, { fold: false }), fA470: feedEl21('A', 470, { fold: false }), fA470f: feedEl21('A', 470, { fold: true }), fBP: feedEl21('B', 340, { fold: false }), fBPf: feedEl21('B', 340, { fold: true }),
   cGrp: grpEl16(grp, nar ? 290 : 590), cGrpN: grpEl16(grp, 290),
   t0: todoMeter20(NW || 900, 0), t0P: todoMeter20(340, 0), met: meterCard20(NW || 960), metP: meterCard20(340), sheet: scaleSheet20(NW || 700),
   season: seasonEl20(a1, NW || 1340, nar ? 380 : 340), seasonP: seasonEl20(a1, 340, 380)
  };
 }
}
"""

WORDS = [('Minutes', '42 min · 42 min a day · +60 min · 3 min × 10 runs (a bag zone) · 14 min × 3 runs (a house)', '42 → 36 (no unit), 4×10, 3 × 10'),
         ('Inches', '0.18 in · 0.18 in a day · 1.10 in a week', '.18 in, +.47 in a week'),
         ('Feed', '154 ppm · +14 ppm · 1.25 lb · 17.6 gal · 1.075 lb a gallon of stock', 'figures with no unit'),
         ('Moisture', '62% of usable water · sensor reads 18%', ''),
         ('Times', '6 am · 10:42 am · 12 pm · Saturday 6 am', '6:00 am, 12:00 pm, 8:31 (no am)'),
         ('Dates', 'Friday, July 2 (page dates) · July 2 · March 14 · Sat June 26 (a range) · Fri 10:42 am (a short slot)', 'Mar 14, Jun 15'),
         ('Capitals', 'Sentence case for titles, chips and keys: “Approve the week”, “Mark refill point”, “Too dry”', ''),
         ('“·”', 'Only between two short facts on one line: “Monday’s week · Approve”; a sentence uses commas', ''),
         ('No change', 'No change · No change needed · No change this week: 36 min a day', 'Keep, Keeps, keeps'),
         ('Readings', 'One reading · Readings agree · Readings disagree · Based on one reading', 'input, inputs agree'),
         ('Forecast', 'forecast (the arrow above a chart)', 'ahead'),
         ('Meters', 'Mark full · Mark refill point · Full · marked · Meter scale', 'That’s full, scale ›'),
         ('Crop balance', 'Spindly · Lean · Balanced · Lush · Bullish: one word a step, the slider shows where in it', 'Right, Nearer right, A little lean, Slightly bullish, Almost balanced'),
         ('Feed cards', '13 days to the next fill · Today is the fill day · Strength not set · set it in Equipment', 'days left, Today fill it, 0 days')]
TYPE = [('Page title', '30 px bold'), ('Card title', '17 px bold'), ('Lead figure', '21 to 32 px bold'), ('State word', '30 px bold (phone 25)'),
        ('Labels and keys', '12.5 to 15 px'), ('Chart figures and scales', '10 px on the laptop, 10.5 px on the phone, nothing smaller'), ('Notes', '12 to 13 px, muted')]


def board_r21(head, model):
    wt = ''.join(f'<tr><td style="padding:7px 14px 7px 0;border-top:1px solid #eef2ef;font-weight:700;white-space:nowrap;vertical-align:top">{a}</td><td style="padding:7px 14px 7px 0;border-top:1px solid #eef2ef">{b}</td><td style="padding:7px 0;border-top:1px solid #eef2ef;color:#8a6a1f">{c}</td></tr>' for a, b, c in WORDS)
    tt = ''.join(f'<tr><td style="padding:6px 14px 6px 0;border-top:1px solid #eef2ef;font-weight:700">{a}</td><td style="padding:6px 0;border-top:1px solid #eef2ef">{b}</td></tr>' for a, b in TYPE)
    body = f'''<div style="{WRAP}">
<div><div class="kick">Water and crop steering · round 21 · December 19, 2026</div><h1 style="margin:4px 0 0;font-size:36px;line-height:42px;letter-spacing:-.02em">The polish: ready to hand to the build</h1>
<div class="lab" style="font-size:15px;line-height:21px;margin-top:6px;max-width:1100px">Round 20 as kept, made consistent and finished: one word sheet, one set of type sizes, the seal said in words, day bars to scale, autopilot’s zone card closed up, Feed’s small aims readable. No new features and no decision reopened. The pages themselves are sent beside this board as before and after pictures.</div></div>

{H2('1', 'The word sheet', 'one way to write each thing, on every board')}
<div class="card" style="padding:18px 24px"><table class="gone" style="border-collapse:collapse;font-size:14px;line-height:19px;width:100%"><tr><th class="lab" style="text-align:left;padding:0 14px 8px 0">Kind</th><th class="lab" style="text-align:left;padding:0 14px 8px 0">Written as</th><th class="lab" style="text-align:left;padding:0 0 8px">Gone</th></tr>{wt}</table>
<div class="lab" style="font-size:13px;margin-top:10px">Your answer to this round’s question is in it: the Needs you numbers (1, 2, 3) stay on the cards and the map; the small orange “1” on a badge is gone, and the words “one reading” say it beside the badge.</div></div>
<div class="card" style="padding:18px 24px;max-width:760px"><b style="font-size:17px">Type sizes</b><table style="border-collapse:collapse;font-size:14px;line-height:19px;width:100%;margin-top:6px">{tt}</table></div>

{H2('2', 'The zone charts', 'day bars to scale, the scale on chips, the right-hand column in two groups')}
<div style="{G.format(560)};align-items:start">
{cardS('House A · zone 1 · beds 2 to 4 · Monday June 28', 'Full size: the steer week', 'za1', 'Each day’s bar is drawn from zero against the zone’s hard maximum a day (“max 90 min a day” on the top line), its minutes over it: a short bar is a short run, and “off” sits on the line. The % figures sit on small white chips, clear of the line.')}
{cardS('House B · bags clock · zone 1', 'Cucumbers', 'zb1', 'The right-hand column: the clock’s setting (4 min a run, 10 runs a day), a gap, then the inches.')}
{cardS('Friday July 2', 'Front Field South', 'zfs')}
<div style="max-width:390px">{cardS('The phone · House A cherry', '', 'zP', 'On the phone the figures are 10.5 px, and only where the minutes change.')}</div></div>

{H2('3', 'Autopilot on a zone, at zone-card width', 'the strip under the figure, the key beside it')}
<div style="{G.format(560)};align-items:start">
{cardS('House A cherry · Monday', '', 'apWeek', 'Round 20 left the bottom left empty, with the strip floating top right. Now: the figure, then where Sunday lands on the strip and the key on one bottom row.')}
{cardS('House B cucumbers · Monday', '', 'apBag')}
{cardS('Front Field South · Friday, held at its max', '', 'apOne', '“(wanted 66 min)”: the unit on every figure.')}
<div style="max-width:390px">{cardS('The phone', '', 'apOneP')}</div></div>

{H2('4', 'The farm rows', 'the key over the strips drawn, not typed')}
{cardS('Monday 7 am', '', 'wkMon', '“Root zone: now → Sunday”: the hollow and solid dots and the arrow are drawn in the chart’s own marks (the typed ○ ● fell back to another font).')}
<div style="max-width:390px">{cardS('The phone', '', 'wkMonP')}</div>

{H2('5', 'Feed on one ppm axis', 'small aims you can see; one picture or two')}
<div style="max-width:760px">
{cardS('House A pair · the July 15 fill', '', 'fA', 'Phosphorus and magnesium aim at 40–60 ppm: on a 300 ppm axis that was a sliver. Every aim band is now at least 9 px tall, centred on its range, so you can see where it sits.')}
</div>
<div style="display:flex;align-items:baseline;gap:12px;flex-wrap:wrap;margin-top:8px"><h3 style="margin:0;font-size:19px;line-height:25px">“What’s in the water”: beside the chart, or folded into it?</h3><span class="lab" style="font-size:14px">the Feed page’s 470 column and the phone</span></div>
<div style="{G.format(470)};align-items:start">
<div class="card" style="padding:16px 18px;display:flex;flex-direction:column;gap:10px;min-width:0"><b style="font-size:17px">A · As kept: two pictures</b>{sc('fA470')}<div style="font-size:13.5px;line-height:19px;color:#36453d">The chart says ppm after the fill; the panel beside it says ppm now (N 117 beside 127 after the fill) and what the readings say. Two figures for each element, side by side, read as a mistake.</div></div>
<div class="card" style="padding:16px 18px;display:flex;flex-direction:column;gap:10px;min-width:0;box-shadow:0 0 0 2.5px #13241c"><div style="display:flex;align-items:center;gap:8px"><b style="font-size:17px;flex:1">B · Folded: one picture</b><span class="chip" style="height:22px;padding:0 9px;border-radius:11px;background:#13241c;color:#fff;font-size:11.5px;font-weight:700;display:inline-flex;align-items:center">Recommended</span></div>{sc('fA470f')}<div style="font-size:13.5px;line-height:19px;color:#36453d">Under each element: its ppm now and what the readings say (rising, steady, falling, readings disagree). The chart is then the whole story, and the page’s section 2 becomes the press-for-why list behind it.</div></div>
<div style="max-width:390px">{cardS('A on the phone', '', 'fBP')}</div><div style="max-width:390px">{cardS('B on the phone', '', 'fBPf')}</div></div>

{H2('6', 'Needs you’s grouped card', 'a row a zone, the minutes in one column, Sunday’s range under')}
<div style="display:flex;flex-wrap:wrap;gap:20px;align-items:start"><div style="width:360px;max-width:100%">{cardS('As on the Water page', '', 'cGrpN')}</div><div style="width:660px;max-width:100%">{cardS('Wider', '', 'cGrp')}</div></div>

{H2('7', 'Meters in March, the meter card, the scale', 'dates in full; the histories on chips')}
<div style="max-width:960px">{cardS('Before March · from the soil table', '', 't0')}</div>
<div style="max-width:390px">{cardS('The phone', '', 't0P')}</div>
<div class="card" style="padding:16px;min-width:0;max-width:1000px;box-sizing:border-box">{sc('met')}</div>
<div style="{G.format(330)};align-items:start"><div class="card" style="padding:12px;max-width:390px;box-sizing:border-box">{sc('metP')}</div><div class="card" style="padding:12px;min-width:0">{sc('sheet')}</div></div>

{H2('8', 'The season', 'House A full size, from planting to today')}
{cardS('', '', 'season')}
<div style="max-width:390px">{cardS('The phone', '', 'seasonP')}</div>

{H2('9', 'Keep it?', 'what “it” covers, and one choice')}
<div class="card" style="padding:18px 24px"><ol style="margin:0;padding-left:20px;display:flex;flex-direction:column;gap:7px;font-size:14px;line-height:20px;color:#36453d">
<li><b>The word sheet and type sizes</b> above, applied on all 17 pages and this board.</li>
<li><b>“One reading” in words</b> in place of the orange “1” seal; the Needs you numbers stay.</li>
<li><b>The crop balance words</b> Spindly · Lean · Balanced · Lush · Bullish (your notes from 4:32 pm).</li>
<li><b>The zone charts:</b> day bars to scale with their minutes over them, the % scale on chips, the right-hand column in two groups.</li>
<li><b>Autopilot on a zone</b> at zone-card width, and the units in “(wanted 66 min)”.</li>
<li><b>Feed:</b> aim bands at least 9 px; the tank level readable inside the small Dosatron drawings.</li>
<li><b>The farm rows’ key</b> drawn; the pages’ small fixes (shown in the before and after pictures): Needs you cards at their own height, “No test”, “no change” everywhere, the season’s counts in the chart’s order.</li><li><b>One choice, Feed:</b> “What’s in the water” folded into the chart (B, recommended) or beside it as kept (A).</li></ol></div>
</div>
'''
    return page(head, model, R21COMP, 'Round 21: the polish', body, 9000)

def extra_boards21(OUT, SRC, AP14, R15):
    head, model = head_model(SRC, AP14, R15)
    for a, b in ALL + KEEPS + NOTEST + BALANCE: model = model.replace(a, b)
    model = TIME.sub(r"\1 \2", model)
    open(f'{OUT}/R21.dc.html', 'w').write(board_r21(head, model))
