"""Round 22 drawing kit: the module's look (STYLE.md) as small Python helpers that write
design-canvas boards (*.dc.html) with the same header, classes and runtime as the kept boards."""
import math, html

HEAD = open('/home/claude/r22/gen/head.html').read()
INK, SOFT, MUTE, HAIR, PALE = '#13241c', '#5d6c64', '#66756d', '#d9e2dc', '#eef2ef'
GREEN, GREENP = '#15803d', '#e3f1e7'
DRY, GDRY, IDEAL, WET = '#b4471a', '#a8650f', '#15803d', '#1f5a99'
BDRY, BIDEAL, BWET = '#f1d3b3', '#cfe8d6', '#cfe0f3'
AMBER, AMBERP = '#a8650f', '#f6e3bf'
VIOLET, VIOLETP = '#6b4fa0', '#efeaf7'
NEED = '#c2410c'
BLUE, BLUED, BLUEP = '#3f7fc0', '#1d4f8a', '#cfe0f3'
FAULT = '#b4471a'
FONT = "font-family:'Instrument Sans',system-ui,sans-serif"


def esc(t):
    return html.escape(t, quote=False)


def board(title, w, h, body, moments=None, phone=False):
    """A whole board. moments: list of (key, label); body uses {{is_key}} and {{moments}}."""
    head = HEAD.replace(HEAD[HEAD.find('<title>'):HEAD.find('</title>') + 8], '<title>' + esc(title) + '</title>')
    ms = moments or [('one', 'One')]
    keys = ', '.join("['%s', %s]" % (k, repr(t)) for k, t in ms)
    flags = ', '.join("is_%s: s.m === '%s'" % (k, k) for k, _ in ms)
    script = ("<script type=\"text/x-dc\" data-dc-script data-props='{\"$preview\": {\"width\": %d, \"height\": %d}}'>\n"
              "class Component extends DCLogic {\n state = { m: '%s' };\n renderVals() {\n  const s = this.state, set = o => this.setState(o);\n"
              "  return { %s,\n   moments: [%s].map(([k, t]) => ({ t, onA: s.m === k ? 'true' : 'false', bg: s.m === k ? '#fff' : 'transparent', sh: s.m === k ? '0 1px 3px rgba(19,36,28,.2)' : 'none', go: () => set({ m: k }) })) };\n }\n}\n</script>\n</body>\n</html>\n"
              ) % (w, h, ms[0][0], flags, keys)
    return head + '\n' + body + '\n</x-dc>\n' + script


def moment(key, inner, first=False):
    return '<sc-if value="{{is_%s}}" hint-placeholder-val="{{ %s }}">%s</sc-if>' % (key, 'true' if first else 'false', inner)


def moments_bar(phone=False):
    if phone:
        return ('<div style="display:flex;flex-wrap:wrap;gap:4px;padding:4px;border-radius:14px;box-shadow:inset 0 0 0 1.5px #b9c5bd">'
                '<sc-for list="{{moments}}" as="m" hint-placeholder-count="4"><button onClick="{{m.go}}" aria-pressed="{{m.onA}}" '
                'style="flex:1 0 auto;height:30px;padding:0 9px;border-radius:10px;font-size:12px;font-weight:700;text-align:center;background:{{m.bg}};box-shadow:{{m.sh}}">{{m.t}}</button></sc-for></div>')
    return ('<span style="display:inline-flex;flex-wrap:wrap;align-items:center;gap:8px;padding:4px 4px 4px 12px;border-radius:14px;box-shadow:inset 0 0 0 1.5px #b9c5bd">'
            '<span class="lab" style="font-weight:600">Drawing, show:</span><sc-for list="{{moments}}" as="m" hint-placeholder-count="5">'
            '<button onClick="{{m.go}}" aria-pressed="{{m.onA}}" style="height:30px;padding:0 12px;border-radius:10px;font-size:13px;font-weight:700;background:{{m.bg}};box-shadow:{{m.sh}}">{{m.t}}</button></sc-for></span>')


RESP = ('<style>@media (max-width:760px){.g1{grid-template-columns:minmax(0,1fr)!important}.g1>*{min-width:0}.hidem{display:none!important}'
        '.zr{grid-template-columns:28px minmax(0,1fr) auto!important}.zr>.zx{display:none!important}.zr>.za{grid-column:2/-1;justify-content:flex-start!important}}</style>')


def laptop(inner, minh=1200):
    return RESP + ('<div style="box-sizing:border-box;background:#e6ece8;color:%s;%s;font-size:15px;line-height:20px;min-height:%dpx;padding:20px 28px 36px">%s</div>'
            % (INK, FONT, minh, inner))


def phonebox(inner, minh=840):
    return ('<div style="box-sizing:border-box;background:#e6ece8;color:%s;%s;font-size:15px;line-height:20px;width:390px;max-width:100%%;min-height:%dpx;padding:16px 14px 28px;display:flex;flex-direction:column;gap:12px">%s</div>'
            % (INK, FONT, minh, inner))


def water_head(tab='Clocks', when='Friday, July 2', at='10:42 am', extra=''):
    tabs = ''.join('<span class="tab on">%s</span>' % t if t == tab else '<a class="tab" href="%s">%s</a>' % (hrefs[t], t)
                   for t in ['This week', 'Feed', 'Clocks'])
    return ('<div style="display:flex;flex-wrap:wrap;align-items:center;gap:10px 16px;margin-bottom:16px">'
            '<h1 style="margin:0;font-size:30px;line-height:36px;font-weight:700;letter-spacing:-.02em">Water</h1>'
            '<div style="display:flex;flex-wrap:wrap;gap:4px;padding:4px;border-radius:14px;background:#d6ded8">%s</div>'
            '<span style="color:#4c5e54"><b style="color:%s">%s</b> · %s</span>%s</div>' % (tabs, INK, when, at, extra))


hrefs = {'This week': 'Water.dc.html', 'Feed': 'Feed.dc.html', 'Clocks': 'Clocks.dc.html'}


def chip(t, bg, fg, dot=None):
    d = '<i style="width:7px;height:7px;border-radius:4px;background:%s"></i>' % dot if dot else ''
    return '<span class="chip" style="background:%s;color:%s">%s%s</span>' % (bg, fg, d, t)


def key(t, ink=False, h=40, pad=14, fs=14, off=False, href=None, extra=''):
    cls = 'k' + (' ink' if ink else '') + (' off' if off else '')
    st = 'height:%dpx;padding:0 %dpx;font-size:%dpx;display:inline-flex;align-items:center;justify-content:center;white-space:nowrap;%s' % (h, pad, fs, extra)
    if href:
        return '<a class="%s" href="%s" style="%stext-decoration:none">%s</a>' % (cls, href, st, t)
    return '<button class="%s" style="%s">%s</button>' % (cls, st, t)


def card(inner, pad='18px 22px', extra=''):
    return '<div class="card" style="padding:%s;%s">%s</div>' % (pad, extra, inner)


def title(t, sub=None, size=17):
    s = '<span class="lab" style="font-size:13px">· %s</span>' % sub if sub else ''
    return '<div style="display:flex;flex-wrap:wrap;align-items:baseline;gap:4px 8px"><b style="font-size:%dpx;line-height:22px">%s</b>%s</div>' % (size, t, s)


# ---------- SVG helpers ----------

def T(x, y, s, fs=10, fw=600, f=SOFT, a='start', chipbg=None, cw=None):
    """Text; with chipbg a small white chip behind it so no line runs through."""
    out = ''
    if chipbg:
        w = cw if cw else len(s) * fs * 0.56 + 8
        x0 = x - (w / 2 if a == 'middle' else w - 4 if a == 'end' else 4)
        out += '<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" rx="4" fill="%s"></rect>' % (x0, y - fs * 0.95, w, fs * 1.35, chipbg)
    return out + '<text x="%.1f" y="%.1f" font-size="%s" font-weight="%s" fill="%s" text-anchor="%s">%s</text>' % (x, y, fs, fw, f, a, esc(s))


def svg(w, h, inner, label='', width='100%', style=''):
    return '<svg viewBox="0 0 %d %d" width="%s" role="img" aria-label="%s" style="display:block;overflow:visible;%s">%s</svg>' % (w, h, width, esc(label), style, inner)


def polar(cx, cy, r, m):
    """Minute of the day on a 24-hour dial with noon at the top."""
    a = (m - 720) / 1440 * 2 * math.pi - math.pi / 2
    return cx + r * math.cos(a), cy + r * math.sin(a)


def arc(cx, cy, r, m0, m1, color, wdt, cap='butt', op=1):
    if m1 - m0 < 0.5:
        m1 = m0 + 0.5
    x0, y0 = polar(cx, cy, r, m0)
    x1, y1 = polar(cx, cy, r, m1)
    large = 1 if (m1 - m0) > 720 else 0
    return '<path d="M%.2f %.2f A%.2f %.2f 0 %d 1 %.2f %.2f" fill="none" stroke="%s" stroke-width="%s" stroke-linecap="%s" opacity="%s"></path>' % (x0, y0, r, r, large, x1, y1, color, wdt, cap, op)


def dial(runs, now, word, wordc, sub, sub2='', size=300, stopped=False, susp=None, phone=False, prog=None, labels=True):
    """The clock's day as a 24-hour dial: runs as arcs, now as a hand. runs: (m0, m1, kind)."""
    W = size
    cx = cy = W / 2
    r = W / 2 - (46 if labels else 12)
    rw = 16 if not phone else 15
    o = '<circle cx="%.1f" cy="%.1f" r="%.1f" fill="none" stroke="%s" stroke-width="%d"></circle>' % (cx, cy, r, PALE, rw)
    if susp:
        o += arc(cx, cy, r, susp[0], susp[1], AMBERP, rw)
    col = {'ran': BLUED, 'run': BLUE, 'later': '#a9c6e6', 'unheard': '#c9d3cd', 'fault': FAULT}
    for m0, m1, k in runs:
        o += arc(cx, cy, r, m0, m1, col[k], rw)
    # hour ticks and the scale
    for hh in range(24):
        m = hh * 60
        big = hh % 6 == 0
        x0, y0 = polar(cx, cy, r + rw / 2 + 3, m)
        x1, y1 = polar(cx, cy, r + rw / 2 + (9 if big else 5), m)
        o += '<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="%s"></line>' % (x0, y0, x1, y1, '#9aa79f' if big else '#c3ccc2', 1.6 if big else 1)
    fs = 11 if phone else 10.5
    for m, lab, an, dr in ([] if not labels else [(720, 'noon', 'middle', 17), (1080, '6 pm', 'start', 13), (0, '12 am', 'middle', 19), (360, '6 am', 'end', 13)]):
        x, y = polar(cx, cy, r + rw / 2 + dr, m)
        o += T(x, y + 4, lab, fs, 600, MUTE, an)
    # now hand
    hx, hy = polar(cx, cy, r + rw / 2 + 1, now)
    ix, iy = polar(cx, cy, r - rw / 2 - 6, now)
    hc = '#9aa79f' if stopped else INK
    o += '<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="3" stroke-linecap="round"></line>' % (ix, iy, hx, hy, hc)
    o += '<circle cx="%.1f" cy="%.1f" r="5" fill="%s" stroke="#fff" stroke-width="2"></circle>' % (hx, hy, hc)
    if prog:  # the run in progress as an inner ring: blue for the minutes left
        ri = r - rw / 2 - 12
        o += '<circle cx="%.1f" cy="%.1f" r="%.1f" fill="none" stroke="%s" stroke-width="6"></circle>' % (cx, cy, ri, PALE)
        left, tot = prog
        a0 = (tot - left) / tot
        p0 = (cx + ri * math.sin(a0 * 2 * math.pi), cy - ri * math.cos(a0 * 2 * math.pi))
        o += '<path d="M%.2f %.2f A%.2f %.2f 0 %d 1 %.2f %.2f" fill="none" stroke="%s" stroke-width="6" stroke-linecap="round"></path>' % (p0[0], p0[1], ri, ri, 1 if left / tot > .5 else 0, cx - 0.01, cy - ri, BLUE)
    # centre words
    o += T(cx, cy - (6 if labels else 2), word, (24 if not phone else 22) if labels else 18, 700, wordc, 'middle')
    o += T(cx, cy + (16 if labels else 16), sub, 13 if labels else 11, 600, INK, 'middle')
    if sub2:
        o += T(cx, cy + 34, sub2, 11.5 if phone else 11, 500, MUTE, 'middle')
    return svg(W, W, o, 'The clock\u2019s day, midnight to midnight: runs as blue arcs, now as the hand', width='%dpx' % W if not phone else '100%', style='max-width:%dpx;margin:0 auto' % W)


def scale_bar(val, mx, w=420, phone=False, label='Run length'):
    """A run against the zone's longest run, drawn to scale with its ticks."""
    h = 46
    x0, x1 = 6, w - 8
    k = (x1 - x0) / mx
    fs = 11 if phone else 10.5
    o = '<rect x="%d" y="8" width="%.1f" height="14" rx="7" fill="%s"></rect>' % (x0, x1 - x0, PALE)
    o += '<rect x="%d" y="8" width="%.1f" height="14" rx="7" fill="%s"></rect>' % (x0, max(14, val * k), BLUE)
    step = 15 if mx >= 45 else 5
    for t in range(0, mx + 1, step):
        x = x0 + t * k
        o += '<line x1="%.1f" y1="25" x2="%.1f" y2="30" stroke="#9aa79f" stroke-width="1"></line>' % (x, x)
        o += T(x, 42, '%d min' % t if t in (0, mx) else str(t), fs, 600, MUTE, 'start' if t == 0 else 'end' if t == mx else 'middle')
    return svg(w, h, o, '%s %d min of a longest run of %d min' % (label, val, mx))
