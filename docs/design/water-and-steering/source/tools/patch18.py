from patch15 import rep
from patch16 import scene_svg, steer, CSS
MARKUP = [
    ("bd: x.plan ? '1.5px dashed #9aa79f'", "bd: x.plan ? '1.5px solid #d3dbd6'"),
    ("bd: off ? '1.5px dashed ' + CL[k]", "bd: off ? '1.5px solid ' + CL[k]"),
    ("abd: '1.5px dashed ' + c", "abd: '1.5px solid ' + c"),
    ("outline: '2px dashed #d9894f'", "outline: '2px solid #f1cba6'"),
    ("outline: '2px dashed #c98a3d'", "outline: '2px solid #ecd0a2'"),
    ('border:1.5px dashed #1d3f73', 'border:1.5px solid #1d3f73'),
    ('border:1.5px dashed #c2410c', 'border:1.5px solid #c2410c'),
    ('outline:1.5px dashed #c98a3d', 'outline:1.5px solid #e6c48f'),
    ('outline:1.5px dashed #d9894f', 'outline:1.5px solid #efc19a'),
    ('border:2.5px dashed {{o.c}}', 'border:2.5px solid {{o.c}}'),
    ('stroke="#c9b48a" stroke-width="2" stroke-dasharray="6 4"', 'stroke="#d8c7a3" stroke-width="1.5"'),
    ('fill="none" stroke="#9aa79f" stroke-width="2" stroke-dasharray="6 5"', 'fill="#f3f7f9" stroke="#c3ccc6" stroke-width="1.5"'),
    ('Two beds, dashed: a sample until you draw them on the Map.', 'Two beds, pale: a sample until you draw them on the Map.'),
    ('Solid arrow: inputs agree. Dashed: one input. ?: they disagree.', 'Filled: inputs agree. Outlined with a 1: one input. ?: they disagree.'),
    ('Water in the root zone each evening; dashed: this week as planned', 'Water in the root zone each evening; the arrow: this week as planned'),
    ('The week ahead is dashed on the chart.', 'The week ahead is the arrow on the chart.'),
    ('The rest of the week is dashed: the newest forecast.', 'The rest of the week is the arrow: the newest forecast.'),
    ('Dashed: the rest of the week as approved (with any one-off added).', 'The arrow: the rest of the week as approved (with any one-off added).'),
]
def patch18(name, s):
    for a, b in MARKUP: s = s.replace(a, b)
    return s
H2 = lambda n, t, sub: f'<div style="display:flex;align-items:baseline;gap:12px;flex-wrap:wrap;margin-top:22px"><h2 style="margin:0;font-size:24px;line-height:30px">{n} · {t}</h2><span class="lab" style="font-size:14px">{sub}</span></div>'
G = 'display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,{0}px),1fr));gap:20px'
CNT = [0]
def sc(expr):
    CNT[0] += 1
    return scene_svg(expr, f'qr{CNT[0]}')
def cardS(kick, title, expr, note='', pad='20px 22px', extra=''):
    return (f'<div class="card" style="padding:{pad};display:flex;flex-direction:column;gap:10px;min-width:0">'
            + (f'<div class="kick">{kick}</div>' if kick else '') + (f'<b style="font-size:17px">{title}</b>' if title else '')
            + sc(expr) + extra + (f'<div class="lab" style="font-size:13px;line-height:18px">{note}</div>' if note else '') + '</div>')
def page(head, model, comp, title, body, h):
    return head.replace('<title>Round 14: the root zone, aim for Ideal</title>', f'<title>{title}</title>') + steer(body) + '</x-dc>\n<script type="text/x-dc" data-dc-script data-props=\'{"$preview": {"width": 1440, "height": ' + str(h) + '}}\'>\n' + model + comp + '\n</script>\n</body>\n</html>\n'
WRAP = "font-family:'Instrument Sans',system-ui,sans-serif;color:#13241c;background:#e6ece8;padding:28px 28px 40px;box-sizing:border-box;display:flex;flex-direction:column;gap:18px;max-width:1440px"
def head_model(SRC, AP14, R15):
    M = open(f'{SRC}/Main.dc.html').read()
    head = M[:M.index('<div style="font-family:')].replace('</helmet>', '<style>' + CSS + '</style>\n</helmet>')
    sc_i = M.index('<script type="text/x-dc" data-dc-script'); sc_open_end = M.index('>', sc_i) + 1
    MARK = '// ==== round 14 roll-out end ===='
    model = M[sc_open_end:M.index('class Component extends DCLogic')].replace(MARK, MARK + '\n' + AP14 + '\n' + R15 + '\n').replace('gap7(z)', 'gapW15(z)')
    return head, model
