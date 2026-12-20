"""The walk's two new checks on the phone: leaks in the drip, and turgor at midday."""
from kit import *

LEAF, LEAFD, LIMP = '#4f8a3c', '#2f6b2a', '#8a9a3c'


def leaflet(x, y, ang, ln, col, wd=0.62):
    """One leaflet as a pointed oval from (x, y) along angle ang (degrees, 0 = right, positive down)."""
    a = math.radians(ang)
    ex, ey = x + ln * math.cos(a), y + ln * math.sin(a)
    nx, ny = -math.sin(a) * ln * wd / 2, math.cos(a) * ln * wd / 2
    mx, my = x + (ex - x) * .45, y + (ey - y) * .45
    return ('<path d="M%.1f %.1f Q%.1f %.1f %.1f %.1f Q%.1f %.1f %.1f %.1f Z" fill="%s"></path>'
            '<path d="M%.1f %.1f L%.1f %.1f" stroke="rgba(255,255,255,.45)" stroke-width="1"></path>'
            % (x, y, mx + nx, my + ny, ex, ey, mx - nx, my - ny, x, y, col, x, y, ex - (ex - x) * .15, ey - (ey - y) * .15))


def compound(x, y, ang, ln, col, droop=0):
    """A tomato leaf: a stalk with three pairs of leaflets and a tip, bending by droop degrees along its length."""
    o, px, py, a = '', x, y, ang
    segs = 4
    pts = []
    for i in range(segs):
        a += droop / segs
        r = math.radians(a)
        nx_, ny_ = px + ln / segs * math.cos(r), py + ln / segs * math.sin(r)
        pts.append((px, py, nx_, ny_, a))
        px, py = nx_, ny_
    o += '<path d="M%.1f %.1f %s" fill="none" stroke="%s" stroke-width="2.4" stroke-linecap="round"></path>' % (x, y, ' '.join('L%.1f %.1f' % (p[2], p[3]) for p in pts), LEAFD)
    for i, (x0, y0, x1, y1, aa) in enumerate(pts[:3]):
        if i == 0:
            continue
        sz = ln * (0.46 - i * 0.05)
        o += leaflet(x1, y1, aa - 48 + droop * .3, sz, col)
        o += leaflet(x1, y1, aa + 48 + droop * .3, sz, col)
    o += leaflet(px, py, a, ln * 0.44, col)
    return o


def plant(state, w=104, h=120):
    W, H = 104, 120
    cx, base = W / 2, H - 8
    o = '<ellipse cx="%.1f" cy="%.1f" rx="30" ry="4" fill="#d9e2dc"></ellipse>' % (cx, base + 2)
    if state == 'firm':
        o += '<path d="M%.1f %.1f L%.1f %.1f" stroke="%s" stroke-width="4" stroke-linecap="round"></path>' % (cx, base, cx, 16, LEAFD)
        for yy, sgn, ln in ((92, -1, 38), (74, 1, 38), (56, -1, 32), (40, 1, 26)):
            o += compound(cx, yy, -90 + sgn * 58, ln, LEAF, droop=sgn * 14)
        o += leaflet(cx, 18, -90, 12, LEAF)
    elif state == 'flag':
        o += '<path d="M%.1f %.1f L%.1f %.1f" stroke="%s" stroke-width="4" stroke-linecap="round"></path>' % (cx, base, cx, 16, LEAFD)
        for yy, sgn, ln in ((86, -1, 36), (68, 1, 36), (50, -1, 30), (34, 1, 24)):
            o += compound(cx, yy, -90 + sgn * 112, ln, LEAF, droop=sgn * 34)
        o += leaflet(cx, 18, -90, 12, LEAF)
    else:
        o += '<path d="M%.1f %.1f L%.1f 46 Q%.1f 22 %.1f 34" fill="none" stroke="%s" stroke-width="4" stroke-linecap="round"></path>' % (cx, base, cx, cx + 4, cx + 22, LEAFD)
        for yy, sgn, ln in ((84, -1, 32), (68, 1, 32), (54, -1, 28)):
            o += compound(cx, yy, 90 + sgn * 30, ln, LIMP, droop=sgn * 12)
        o += compound(cx + 20, 36, 95, 22, LIMP, droop=6)
    return svg(W, H, o, width='%dpx' % w, label={'firm': 'A firm plant: leaves held out', 'flag': 'A plant flagging: leaves drooped', 'limp': 'A limp plant: tip bent over, leaves hanging'}[state])


def icon(kind, s=64):
    o = ''
    tape = '#2b3a33'
    if kind == 'split':
        o += '<rect x="4" y="30" width="56" height="8" rx="4" fill="%s"></rect>' % tape
        o += '<path d="M28 30 L34 30" stroke="#fff" stroke-width="3"></path>'
        for dx, dy in ((-8, -16), (0, -20), (8, -16)):
            o += '<path d="M31 27 L%d %d" stroke="%s" stroke-width="2.4" stroke-linecap="round"></path>' % (31 + dx, 27 + dy, BLUE)
    elif kind == 'fitting':
        o += '<rect x="2" y="30" width="24" height="8" rx="4" fill="%s"></rect><rect x="38" y="30" width="24" height="8" rx="4" fill="%s"></rect>' % (tape, tape)
        o += '<rect x="22" y="27" width="20" height="14" rx="3" fill="#7d8c84"></rect>'
        o += '<path d="M32 43 Q29 50 32 54 Q35 50 32 43 Z" fill="%s"></path><path d="M24 46 Q22 51 24 54 Q26 51 24 46 Z" fill="%s"></path>' % (BLUE, BLUE)
    elif kind == 'emitter':
        o += '<rect x="4" y="34" width="56" height="8" rx="4" fill="%s"></rect>' % tape
        o += '<rect x="27" y="30" width="10" height="6" rx="2" fill="#7d8c84"></rect>'
        o += '<path d="M32 29 Q30 12 22 6 M32 29 Q34 12 42 6 M32 29 L32 6" fill="none" stroke="%s" stroke-width="2.4" stroke-linecap="round"></path>' % BLUE
    else:
        o += '<rect x="26" y="6" width="12" height="52" rx="3" fill="#7d8c84"></rect>'
        for yy in (16, 34, 50):
            o += '<rect x="38" y="%d" width="22" height="6" rx="3" fill="%s"></rect>' % (yy, tape)
        o += '<path d="M24 28 Q18 34 22 38 Q27 34 24 28 Z" fill="%s"></path><path d="M20 42 Q15 48 18 51 Q22 48 20 42 Z" fill="%s"></path>' % (BLUE, BLUE)
    return svg(64, 64, o, {'split': 'Drip tape split, spraying', 'fitting': 'A fitting leaking', 'emitter': 'An emitter spraying', 'header': 'The header leaking'}[kind], width='%dpx' % s)


def stepcard(no, of, ttl, inner, why=None):
    dots = ''.join('<i style="flex:1;height:5px;border-radius:3px;background:%s"></i>' % (INK if i < no else '#c9d3cd') for i in range(of))
    w = ('<div style="padding:10px 12px;border-radius:12px;background:#fbefe7;font-size:13px;line-height:18px"><b style="color:%s">Asked because</b> %s</div>' % (DRY, why)) if why else ''
    return ('<div style="display:flex;gap:4px">%s</div>'
            '<div class="card" style="padding:16px 14px;border-radius:22px;display:flex;flex-direction:column;gap:12px">'
            '<div class="kick">Walk · House A · step %d of %d</div><b style="font-size:22px;line-height:27px">%s</b>%s%s</div>' % (dots, no, of, ttl, w, inner))


def choice(t, s='', on=False, pic=''):
    return ('<button style="display:flex;align-items:center;gap:12px;width:100%%;padding:12px 14px;border-radius:16px;text-align:left;background:%s;box-shadow:%s">%s'
            '<span style="flex:1;min-width:0"><b style="display:block;font-size:16px;line-height:20px">%s</b><span class="lab" style="font-size:13px">%s</span></span></button>'
            % ('#fff', '0 0 0 2.5px %s' % INK if on else 'inset 0 0 0 1.5px #c3ccc2', pic, t, s))


def bedgrid(sel=(3, 'Middle'), meter=(3, 'Middle')):
    cols = ['Door', 'Middle', 'Back']
    out = '<div style="display:grid;grid-template-columns:74px repeat(3,minmax(0,1fr));gap:6px;align-items:center">'
    out += '<span></span>' + ''.join('<span class="kick" style="text-align:center">%s</span>' % c for c in cols)
    for b in (1, 2, 3, 4):
        out += '<span style="font-size:13px;font-weight:700">Bed %d<span class="lab" style="display:block;font-weight:500">%s</span></span>' % (b, 'cherry' if b == 1 else 'full size')
        for c in cols:
            on = (b, c) == sel
            m = (b, c) == meter
            inside = ''
            if on:
                inside = '<span aria-hidden="true" style="font-size:16px;color:%s">💧</span>' % BLUE
            if m:
                inside += '<i title="meter" style="position:absolute;right:6px;top:6px;width:8px;height:8px;border-radius:4px;background:%s"></i>' % NEED
            out += ('<button style="position:relative;height:46px;border-radius:10px;display:flex;align-items:center;justify-content:center;background:%s;box-shadow:%s">%s</button>'
                    % ('#dfeaf6' if on else '#eef2ef', '0 0 0 2.5px %s' % INK if on else 'none', inside))
    out += '</div><div class="lab" style="display:flex;align-items:center;gap:6px;margin-top:2px"><i style="width:8px;height:8px;border-radius:4px;background:%s"></i>the meter that rose · door end is the house\u2019s south door</div>' % NEED
    return out


def photo(w=120, h=84):
    o = ('<rect width="%d" height="%d" rx="10" fill="#6b5a46"></rect><ellipse cx="62" cy="50" rx="34" ry="18" fill="#4a3d30"></ellipse>'
         '<rect x="0" y="36" width="%d" height="7" fill="#2b3a33"></rect><path d="M58 36 L66 36" stroke="#cfe0f3" stroke-width="3"></path>'
         '<path d="M62 34 L56 18 M62 34 L62 14 M62 34 L69 18" stroke="#cfe0f3" stroke-width="2" stroke-linecap="round"></path>' % (w, h, w))
    return svg(w, h, o, 'Photo: tape split in bed 3, spraying', width='%dpx' % w)


def boards():
    M = [('ask', 'Leak check'), ('where', 'Where'), ('kind', 'What kind'), ('todo', 'To do'), ('fixed', 'Fixed'), ('probs', 'In problems'), ('turgor', 'Midday'), ('roots', 'Limp + wet')]
    why_leak = 'House A full size used 141% of what its minutes allow, and bed 3\u2019s meter rose overnight with no run.'
    P = {}
    P['ask'] = stepcard(2, 8, 'Any leaks in the drip?', '<div class="lab" style="font-size:13px">Walk the tape in beds 2 to 4 and look along the header by the door. Wet mulch, a spray or a puddle.</div>'
                        + choice('No leak found', 'The card stays Likely and the tank\u2019s next fill decides') + choice('Found a leak', 'Where, what kind, a photo'), why_leak)
    P['where'] = stepcard(2, 8, 'Where is the leak?', bedgrid() + '<div style="font-size:14px;font-weight:700">Bed 3, middle</div>' + key('Next', ink=True, h=48, fs=16))
    kinds = [('split', 'Tape split'), ('fitting', 'Fitting'), ('emitter', 'Emitter'), ('header', 'Header')]
    kt = ''.join('<button style="width:calc(50%% - 5px);box-sizing:border-box;display:flex;flex-direction:column;align-items:center;gap:6px;padding:12px 8px;border-radius:16px;background:#fff;box-shadow:%s">%s<b style="font-size:14px">%s</b></button>'
                 % ('0 0 0 2.5px %s' % INK if k == 'split' else 'inset 0 0 0 1.5px #c3ccc2', icon(k), t) for k, t in kinds)
    P['kind'] = stepcard(2, 8, 'What kind of leak?', '<div style="display:flex;flex-wrap:wrap;gap:10px">%s</div>' % kt +
                         '<div style="display:flex;align-items:center;gap:12px;padding:10px;border-radius:14px;background:#f4f7f5">%s<span style="flex:1;min-width:0"><b style="display:block;font-size:14px">Photo added</b><span class="lab">Retake</span></span></div>' % photo()
                         + key('Add to To do', ink=True, h=48, fs=16))
    todo = lambda done: ('<div class="card" style="padding:14px;border-radius:22px;display:flex;flex-direction:column;gap:10px">'
                         '<div style="display:flex;align-items:center;gap:8px"><b style="font-size:17px;flex:1">To do</b>%s</div>'
                         '<div style="display:flex;gap:12px;align-items:flex-start">%s<span style="flex:1;min-width:0"><b style="display:block;font-size:16px;line-height:20px">Mend the drip tape</b><span style="font-size:13px;line-height:18px">House A, bed 3, middle · tape split</span>'
                         '<span class="lab" style="display:block;margin-top:2px">Found on the walk, Monday 8:40 am</span></span></div>%s</div>'
                         % (chip('Fixed', GREENP, IDEAL, IDEAL) if done else chip('Leak open', '#f6dccd', NEED, NEED), photo(96, 68),
                            ('<div style="padding:10px 12px;border-radius:12px;background:%s;font-size:13px;line-height:18px"><b style="color:%s">Fixed Monday 9:20 am.</b> House A full size counts its water again from today; autopilot sizes it again next Monday. The tank\u2019s next fill shows whether this was all of it.</div>' % (GREENP, IDEAL))
                            if done else ('<div style="font-size:13px;line-height:18px;color:#36453d">Until it\u2019s fixed, House A full size\u2019s water isn\u2019t counted and autopilot doesn\u2019t size it; it runs as approved.</div>' + key('Mark fixed', ink=True, h=48, fs=16))))
    P['todo'] = ('<div class="card" style="padding:14px;border-radius:22px;background:%s"><b style="font-size:16px">Leak found · Found</b><div class="lab" style="font-size:13px">The leak card on Water moves to Found and closes when it\u2019s mended.</div></div>' % '#fff') + todo(False)
    P['todo'] = P['todo'].replace('moves to Found', 'turns to Found')
    P['fixed'] = todo(True)
    groups = [('Pests', 'thrips, mites, whitefly'), ('Leaves', 'spots, yellowing, mildew'), ('Stem and fruit', 'end rot, cracking, roots'), ('Drip and water', 'leak, dry spot, puddle')]
    gt = ''.join('<button style="width:calc(50%% - 5px);box-sizing:border-box;padding:12px;border-radius:16px;text-align:left;background:#fff;box-shadow:%s"><b style="display:block;font-size:15px">%s</b><span class="lab">%s</span></button>'
                 % ('0 0 0 2.5px %s' % INK if g == 'Drip and water' else 'inset 0 0 0 1.5px #c3ccc2', g, s) for g, s in groups)
    opts = ''.join(choice(t, s, on=(t == 'Leak in the drip')) for t, s in [('Leak in the drip', 'Where, what kind, a photo'), ('Dry spot', 'A bed or part of one not wetting'), ('Puddle', 'Water standing after a run')])
    P['probs'] = stepcard(6, 8, 'Anything new?', '<div style="display:flex;flex-wrap:wrap;gap:10px">%s</div><div class="kick" style="margin-top:4px">Drip and water</div>%s' % (gt, opts)
                          + '<div class="lab">With no leak suspected, the leak check lives here, one press away.</div>')
    tg = (choice('Firm all day', 'Leaves held out at midday', pic=plant('firm', 78, 90)) + choice('Flag at midday, back by evening', 'Usual on a hot day', on=False, pic=plant('flag', 78, 90))
          + choice('Still limp by evening', 'Not back by 7 pm', on=False, pic=plant('limp', 78, 90)))
    P['turgor'] = stepcard(4, 8, 'At midday, how do the full-size plants hold up?', '<div class="lab" style="font-size:13px">The last three days. Look at the top third of the plant around 1 pm, then again near 7 pm.</div>' + tg,
                           'the house reached 88 °F on Saturday, and the balance and bed 2\u2019s meter disagree.')
    tg2 = (choice('Firm all day', '', pic=plant('firm', 60, 70)) + choice('Flag at midday, back by evening', '', pic=plant('flag', 60, 70)) + choice('Still limp by evening', '', on=True, pic=plant('limp', 60, 70)))
    res = ('<div class="card" style="padding:16px 14px;border-radius:22px;display:flex;flex-direction:column;gap:10px;box-shadow:0 0 0 2.5px %s">'
           '<div class="kick">What it means</div><b style="font-size:25px;line-height:30px;color:%s">Roots, not thirst</b>'
           '<div style="display:flex;gap:10px;flex-wrap:wrap">%s%s</div>'
           '<span style="font-size:14px;line-height:19px">Limp by evening with wet ground: the roots aren\u2019t taking water up. Too wet, or a root disease. More water would make it worse.</span>'
           '<div style="display:flex;flex-direction:column;gap:6px;padding:10px 12px;border-radius:12px;background:#f4f7f5;font-size:13px;line-height:18px">'
           '<span><b>Counts on the water side</b> · one reading toward less water. Skip a run while bed 2 stays Too wet.</span><span><b>To do</b> · pull one limp plant at the end of bed 2 and look at the roots: white and firm, or brown and soft.</span></div>'
           '%s<span class="lab">With a dry meter the same answer says thirst: Water today, as a one-off.</span></div>'
           % (INK, WET, chip('Bed 2 meter: Too wet', BWET, WET, WET), chip('three evenings', BWET, WET), key('Add the To do', ink=True, h=48, fs=16)))
    P['roots'] = stepcard(4, 8, 'At midday, how do the full-size plants hold up?', tg2) + res
    parts = ''.join(moment(k, '<div style="display:flex;flex-direction:column;gap:12px">%s</div>' % P[k], i == 0) for i, (k, _) in enumerate(M))
    body = phonebox('<div style="display:flex;align-items:baseline;gap:10px"><h1 style="margin:0;font-size:28px;line-height:34px;font-weight:700;letter-spacing:-.02em">Walk</h1><span class="lab" style="font-size:13px">Monday, July 5 · 8:40 am</span></div>'
                    + moments_bar(True) + parts, 1100)
    return [('PhoneWalk', board('The walk on the phone: leaks in the drip, and turgor at midday', 390, 1100, body, M, phone=True))]
