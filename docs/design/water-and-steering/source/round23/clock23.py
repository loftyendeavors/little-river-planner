"""Round 23: the clock page after Hunter's touchscreen order (Home -> Zones -> a zone -> Run now / Stop; Status),
drawn in the module's own look. Laptop (ClockPage) and phone (PhoneClockPage)."""
from kit import *

ST175 = [(1, 'Orchard', 'Not steered', 39), (2, 'Orchard 2', 'Not steered', 39), (3, 'Behind Glass', 'Glass North', 8),
         (4, 'Side Glass', 'Glass East', 10), (5, 'Front Glass', 'Glass Front', 16), (6, 'Front Tomatoes & Flowers', 'Front Field North', 20),
         (7, 'Back Tomatoes, Peppers & Eggplant', 'Front Field South', 37), (8, 'Back Peppers', 'Front Field South', 37), (9, 'Front Cut Flowers', 'Front Field North', 20)]
ST205 = [(1, 'Berry Patch Large', 'Berry Patches', 13), (2, 'Berry Patch Small', 'Berry Patches', 13), (3, 'Hill Garden', 'Hill Garden', 15)]
STGH = [(1, 'House A full size', 'Beds 2 to 4', 14), (2, 'House A cherry', 'Bed 1', 14)]
CAP = {'175': 60, '205': 45, 'Greenhouse #2': 30}

# tile looks: (background, edge, number colour, state colour)
LOOK = {'next': ('#fff', 'inset 0 0 0 1.5px #d9e2dc', INK, SOFT), 'run': (BLUEP, 'inset 0 0 0 1.5px #9fbfe2', BLUED, BLUED),
        'none': (PALE, 'none', '#8a978f', MUTE), 'susp': (AMBERP, 'none', AMBER, AMBER), 'fault': ('#f6dccd', 'none', FAULT, FAULT),
        'wait': (PALE, 'none', SOFT, SOFT), 'sent': ('#fff', 'inset 0 0 0 1.5px #9fbfe2', BLUED, BLUED)}


def clock_of(k):
    if k == 'off':
        return '205'
    if k in ('hc', 'meter', 'meterzone'):
        return 'Greenhouse #2'
    return '175'


def pills(cur, k):
    ps = [('175', 'Online', GREENP, GREEN, GREEN), ('205', 'Offline', PALE, SOFT, '#9aa79f'), ('Greenhouse #2', 'Online', GREENP, GREEN, GREEN), ('Bags clock', 'Running', BLUEP, BLUED, BLUE)]
    if k == 'susp':
        ps[0] = ('175', 'Suspended', AMBERP, AMBER, AMBER)
    if k == 'hc':
        ps[2] = ('Greenhouse #2', 'Zone off', '#f6dccd', FAULT, FAULT)
    if k in ('running', 'meter', 'meterzone'):
        ps[0 if k == 'running' else 2] = (ps[0 if k == 'running' else 2][0], 'Running', BLUEP, BLUED, BLUE)
    out = ''
    for n, st, bg, fg, dot in ps:
        sel = n == cur
        out += ('<a href="#" style="display:inline-flex;align-items:center;gap:8px;height:38px;padding:0 12px;border-radius:12px;background:#fff;text-decoration:none;%s">'
                '<b style="font-size:14px">%s</b>%s</a>' % ('box-shadow:0 0 0 2.5px ' + INK if sel else 'box-shadow:0 1px 2px rgba(19,36,28,.08)', n, chip(st, bg, fg, dot)))
    return out


def bar(left, tot, w='100%', h=8, col=BLUE):
    return ('<div style="height:%dpx;border-radius:%dpx;background:#fff;box-shadow:inset 0 0 0 1px #b9cfe8;overflow:hidden;width:%s">'
            '<i style="display:block;height:100%%;width:%.0f%%;background:%s;border-radius:%dpx"></i></div>' % (h, h // 2, w, 100 * left / tot, col, h // 2))


# ---------------- what each moment shows ----------------

def tiles_of(k):
    """[(no, name, kind, line)] for the clock of moment k."""
    if clock_of(k) == '205':
        return [(1, 'Berry Patch Large', 'wait', 'Not heard · run by hand waiting'), (2, 'Berry Patch Small', 'wait', 'Not heard'), (3, 'Hill Garden', 'wait', 'Not heard · suspend waiting')]
    if clock_of(k) == 'Greenhouse #2':
        if k == 'hc':
            return [(1, 'House A full size', 'fault', 'Off · high current 12:01 pm'), (2, 'House A cherry', 'next', 'Next 12:14 pm · 14 min')]
        return [(1, 'House A full size', 'run', '9 min left · 3.4 gal a min'), (2, 'House A cherry', 'next', 'Next 12:14 pm · 14 min')]
    t, out = 360, []
    for no, n, z, mins in ST175:
        line = 'Sat %s · %d min' % (hm(t), mins)
        kind = 'next'
        if k == 'susp':
            kind, line = 'susp', 'Until Sunday'
        if no == 5 and k == 'sent':
            kind, line = 'sent', 'Starting · waiting for the clock'
        if no == 5 and k == 'running':
            kind, line = 'run', '14 min left of 15 min'
        out.append((no, n, kind, line))
        t += mins
    return out


def hm(m):
    h, mm = divmod(int(m), 60)
    return '%d%s %s' % (h % 12 or 12, '' if mm == 0 else ':%02d' % mm, 'am' if h < 12 else 'pm')


def tile(no, n, kind, line, sel=False, phone=False):
    bg, edge, nc, sc = LOOK[kind]
    ring = 'box-shadow:0 0 0 2.5px %s' % INK if sel else 'box-shadow:%s' % edge
    btn = {'next': ('Run', False), 'none': ('Run', False), 'run': ('Stop', True), 'sent': ('Cancel', False), 'susp': ('Resume', False), 'fault': ('Run 1 min to test', False), 'wait': ('Run', False)}[kind]
    extra = ''
    if kind == 'run':
        left, tot = (14, 15) if 'of 15' in line else (9, 14)
        extra = '<div style="margin-top:8px">%s</div>' % bar(left, tot)
    return ('<div class="tile tl" style="flex:0 0 calc(%s);box-sizing:border-box;display:flex;flex-direction:column;justify-content:space-between;min-height:%dpx;padding:%s;border-radius:16px;background:%s;%s;min-width:0">'
            '<span style="display:flex;align-items:baseline;gap:8px;min-width:0"><b style="font-size:%dpx;line-height:1;color:%s">%d</b><b style="font-size:%spx;line-height:19px;min-width:0">%s</b></span>'
            '<span style="font-size:13px;line-height:17px;font-weight:600;color:%s;margin-top:8px">%s</span>%s%s</div>'
            % ('50% - 5px' if phone else '33.333% - 6.67px', 88 if phone else 96, '11px 12px' if phone else '12px 14px', bg, ring, 22 if phone else 24, nc, no, 14.5 if phone else 15, n, sc, line, extra,
               '<div style="margin-top:10px">%s</div>' % key(btn[0], ink=btn[1], h=38, pad=12, fs=14, extra='width:100%')))


def home(k, phone=False):
    """Hunter's Home: the clock's state in one word, what is next, and the clock-wide keys."""
    c = clock_of(k)
    word, wc, sub, keys = 'Idle', INK, 'Next: Saturday, July 3, 6 am · 9 zones, 3 h 46 min', [('Suspend', False)]
    prog = ''
    if k == 'sent':
        word, wc, sub = 'Sending', SOFT, 'Run Front Glass 15 min · waiting for 175 to read it back'
        keys = [('Suspend', False, True)]
    if k == 'running':
        word, wc, sub = 'Running', BLUED, 'Front Glass · 14 min left of 15 min, by you · ends 10:58 am'
        keys = [('Stop', True), ('Suspend', False)]
        prog = '<div style="margin-top:10px;max-width:420px">%s</div>' % bar(14, 15, h=10)
    if k == 'susp':
        word, wc, sub = 'Suspended', AMBER, 'Until Sunday, July 4, 10:42 am, by you · skips 18 runs'
        keys = [('Resume', True)]
    if k == 'off':
        word, wc, sub = 'Offline', SOFT, 'Not heard since 5:12 am · runs what it read back Monday on its own'
        keys = [('Suspend', False)]
    if k == 'hc':
        word, wc, sub = 'Zone off', FAULT, 'House A full size stopped by the clock at 12:01 pm: high current'
        keys = [('Suspend', False)]
    if k in ('meter', 'meterzone'):
        word, wc, sub = 'Running', BLUED, 'House A full size · 9 min left of 14 min · 3.4 gal a min now'
        keys = [('Stop', True), ('Suspend', False)]
        prog = '<div style="margin-top:10px;max-width:420px">%s</div>' % bar(9, 14, h=10)
    ctl = {'175': 'Hunter HPC · 9 zones', '205': 'Hunter HPC · 3 zones', 'Greenhouse #2': 'Hunter HPC · 2 zones'}[c]
    read = {'off': 'Last heard 5:12 am', 'hc': 'Read 12:03 pm', 'meter': 'Read 12:05 pm', 'meterzone': 'Read 12:05 pm', 'running': 'Read 10:43 am'}.get(k, 'Read 10:42 am')
    ks = ''.join(key(t[0], ink=t[1], h=46 if phone else 44, pad=18, fs=15, off=len(t) > 2, extra='flex:1;min-width:0' if phone else 'min-width:120px') for t in keys)
    hd = ('<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap"><b style="font-size:%dpx;line-height:28px">%s</b>'
          '<span class="lab" style="font-size:13px">%s</span><span style="flex:1"></span><span class="lab">%s</span></div>' % (21 if phone else 22, c, ctl, read))
    st = ('<div style="margin-top:10px"><div style="font-size:%dpx;line-height:34px;font-weight:700;letter-spacing:-.02em;color:%s">%s</div>'
          '<div style="font-size:14px;line-height:19px;margin-top:2px;font-weight:500">%s</div>%s</div>' % (25 if phone else 30, wc, word, sub, prog))
    if phone:
        return card(hd + st + '<div style="display:flex;gap:10px;margin-top:14px">%s</div>' % ks, pad='16px', extra='border-radius:22px')
    return card('<div class="g1" style="display:grid;grid-template-columns:minmax(0,1fr) auto;gap:16px 24px;align-items:end">'
                '<div>%s%s</div><div style="display:flex;gap:10px;flex-wrap:wrap">%s</div></div>' % (hd, st, ks), pad='18px 24px')


def zones(k, phone=False):
    ts = tiles_of(k)
    sel = {'zone': 5, 'run': 5, 'sent': 5, 'running': 5, 'meterzone': 1, 'hc': 1}.get(k)
    cols = 2 if phone else 3
    grid = ''.join(tile(no, n, kd, ln, sel == no, phone) for no, n, kd, ln in ts)
    free = {'175': 'Stations 10 to 16 free', '205': 'Station 4 free', 'Greenhouse #2': 'Stations 3 and 4 free'}[clock_of(k)]
    leg = ('<div style="display:flex;flex-wrap:wrap;gap:6px 14px;margin-top:12px;font-size:12px;line-height:16px;color:%s">'
           '<span style="display:flex;align-items:center;gap:6px"><i style="width:12px;height:12px;border-radius:4px;background:#fff;box-shadow:inset 0 0 0 1.5px #c3ccc2"></i>Will run on Saturday</span>'
           '<span style="display:flex;align-items:center;gap:6px"><i style="width:12px;height:12px;border-radius:4px;background:%s"></i>Running</span>'
           '<span style="display:flex;align-items:center;gap:6px"><i style="width:12px;height:12px;border-radius:4px;background:%s"></i>Suspended</span>'
           '<span style="display:flex;align-items:center;gap:6px"><i style="width:12px;height:12px;border-radius:4px;background:%s"></i>Not running</span>'
           '<span>· %s</span></div>' % (SOFT, BLUE, '#e9c77f', '#d0d9d3', free))
    return card(title('Zones', 'Run, or press a zone for its run time') +
                '<div style="display:flex;flex-wrap:wrap;gap:10px;margin-top:12px">%s</div>%s' % (grid, leg),
                pad='16px' if phone else '18px 22px', extra='border-radius:22px' if phone else '')


def fact(a, b, c=INK):
    return ('<div style="display:flex;justify-content:space-between;gap:12px;padding:9px 0;border-top:1px solid %s;font-size:14px;line-height:19px">'
            '<span style="color:%s">%s</span><b style="text-align:right;color:%s">%s</b></div>' % (PALE, SOFT, a, c, b))


def scale(val, mx, w=330, phone=False):
    h = 40
    x0, x1 = 6, w - 8
    kx = (x1 - x0) / mx
    fs = 11 if phone else 10.5
    o = '<rect x="%d" y="6" width="%.1f" height="12" rx="6" fill="%s"></rect>' % (x0, x1 - x0, PALE)
    o += '<rect x="%d" y="6" width="%.1f" height="12" rx="6" fill="%s"></rect>' % (x0, max(12, val * kx), BLUE)
    step = 15 if mx >= 45 else 10
    for t in range(0, mx + 1, step):
        x = x0 + t * kx
        o += T(x, 34, '%d min' % t if t in (0, mx) else str(t), fs, 600, MUTE, 'start' if t == 0 else 'end' if t == mx else 'middle')
    return svg(w, h, o, 'Run time %d min against the zone\u2019s hard maximum of %d min' % (val, mx))


def zone_panel(k, phone=False):
    """Hunter's zone screen: name and number, Run now (Stop while it runs), run time, next run, water, current, schedule."""
    if k in ('meterzone',):
        no, n, z, cap = 1, 'House A full size', 'Beds 2 to 4 · Ideal at 61% of usable water', 30
        top = ('<div style="padding:12px 14px;border-radius:14px;background:%s"><div style="display:flex;align-items:baseline;justify-content:space-between;gap:8px">'
               '<b style="font-size:17px;color:%s">Running · 9 min left</b><span class="lab">of 14 min</span></div><div style="margin-top:8px">%s</div></div>' % (BLUEP, BLUED, bar(9, 14, h=10)))
        keys = key('Stop', ink=True, h=48, fs=16, extra='width:100%')
        facts = (fact('Flow now', '3.4 gal a min') + fact('Water today', '30.6 gal · measured') + fact('Next run', '2 pm · 14 min')
                 + fact('Schedule', 'This week · 14 min × 3 runs') + fact('Current', 'Normal'))
        note = '<div class="lab" style="margin-top:8px">Measured by the HC-075 flow meter. Without it this line says about 0.28 in, estimated.</div>'
        hd = '<div class="kick">Zone 1 · Greenhouse #2</div><b style="display:block;font-size:22px;line-height:28px;margin-top:2px">%s</b><div class="lab" style="font-size:13px">%s</div>' % (n, z)
        return hd + '<div style="margin-top:12px">%s</div><div style="margin-top:12px">%s</div><div style="margin-top:12px">%s</div>%s' % (top, keys, facts, note)
    if k == 'hc':
        hd = '<div class="kick">Zone 1 · Greenhouse #2</div><b style="display:block;font-size:22px;line-height:28px;margin-top:2px">House A full size</b><div class="lab" style="font-size:13px">Beds 2 to 4</div>'
        box = ('<div style="margin-top:12px;padding:12px 14px;border-radius:14px;background:#fbefe7"><b style="display:block;font-size:17px;color:%s">Off · high current</b>'
               '<div style="font-size:13px;line-height:18px;margin-top:4px;color:#36453d">The clock stopped it at 12:01 pm. A short in the valve wire or a failing solenoid, not a leak: no water is lost.</div></div>' % FAULT)
        keys = ('<div style="display:flex;flex-direction:column;gap:8px;margin-top:12px">%s%s</div>'
                % (key('Add a To do: check the valve', ink=True, h=46, fs=15, extra='width:100%'), key('Run 1 min to test', h=44, fs=15, extra='width:100%')))
        facts = fact('Next run', '2 pm · tries again') + fact('If it stops again', 'Stays off, on Needs you')
        return hd + box + keys + '<div style="margin-top:10px">%s</div>' % facts
    # Front Glass on 175
    hd = '<div class="kick">Zone 5 · 175</div><b style="display:block;font-size:22px;line-height:28px;margin-top:2px">Front Glass</b><div class="lab" style="font-size:13px">Glass Front · Ideal at 64% of usable water</div>'
    quick = ''.join('<span style="height:34px;padding:0 13px;border-radius:17px;display:inline-flex;align-items:center;font-size:13px;font-weight:700;%s">%d min</span>'
                    % ('background:%s;color:#fff' % INK if q == 15 else 'background:#fff;box-shadow:inset 0 0 0 1.5px #c3ccc2', q) for q in (5, 10, 15, 30))
    runtime = ('<div style="margin-top:14px"><div style="display:flex;align-items:center;justify-content:space-between;gap:10px"><span style="font-size:14px;color:%s">Run time</span>'
               '<span style="display:flex;align-items:center;gap:10px"><button class="step" aria-label="One minute less" style="text-align:center">−</button><b style="font-size:24px;line-height:30px;min-width:70px;text-align:center">15 min</b><button class="step" aria-label="One minute more" style="text-align:center">+</button></span></div>'
               '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:10px">%s</div><div style="margin-top:10px">%s</div>'
               '<div class="lab" style="margin-top:2px">Hard maximum 60 min a run · about 0.11 in</div></div>' % (SOFT, quick, scale(15, 60, 330 if phone else 320, phone)))
    if k == 'running':
        top = ('<div style="margin-top:12px;padding:12px 14px;border-radius:14px;background:%s"><div style="display:flex;align-items:baseline;justify-content:space-between;gap:8px">'
               '<b style="font-size:17px;color:%s">Running · 14 min left</b><span class="lab">of 15 min, by you</span></div><div style="margin-top:8px">%s</div></div>' % (BLUEP, BLUED, bar(14, 15, h=10)))
        keys = '<div style="margin-top:12px">%s</div>' % key('Stop', ink=True, h=48, fs=16, extra='width:100%')
        facts = fact('Started', '10:43 am, read back') + fact('Water today', '16 min + 1 min · about 0.12 in') + fact('Next run', 'Sat 7:36 am · 16 min')
        note = '<div class="lab" style="margin-top:8px">A run by hand is not a steer: the week stays as approved.</div>'
        return hd + top + keys + '<div style="margin-top:10px">%s</div>%s' % (facts, note)
    if k == 'sent':
        top = ('<div style="margin-top:12px;padding:12px 14px;border-radius:14px;background:#f4f7f5"><b style="display:block;font-size:17px">Sent 10:42 am · 15 min</b>'
               '<div class="lab" style="margin-top:2px">Shows as running once 175 reads it back, usually within a minute.</div></div>')
        keys = '<div style="margin-top:12px">%s</div>' % key('Cancel', h=46, fs=15, extra='width:100%')
        return hd + top + keys
    keys = ('<div style="display:flex;gap:10px;margin-top:14px">%s%s</div>' % (key('Run now · 15 min', ink=True, h=48, fs=16, extra='flex:1;min-width:0'), key('Suspend…', h=48, fs=15, extra='flex:none')))
    facts = fact('Next run', 'Sat 7:36 am · 16 min') + fact('Water today', '16 min · about 0.11 in') + fact('Schedule', 'This week · 16 min a day') + fact('Current', 'Normal')
    return hd + runtime + keys + '<div style="margin-top:12px">%s</div>' % facts


def suspend_panel(phone=False):
    opts = ''.join('<span style="height:38px;padding:0 14px;border-radius:19px;display:inline-flex;align-items:center;font-size:14px;font-weight:700;%s">%s</span>'
                   % ('background:%s;color:#fff' % INK if t == '2 days' else 'background:#fff;box-shadow:inset 0 0 0 1.5px #c3ccc2', t) for t in ('1 day', '2 days', '1 week', 'Pick a date'))
    return ('<div class="kick">Suspend · 175</div><b style="display:block;font-size:22px;line-height:28px;margin-top:2px">Every zone on 175</b>'
            '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">%s</div>'
            '<div style="margin-top:14px">%s%s</div>'
            '<div style="margin-top:12px;padding:12px 14px;border-radius:14px;background:#fbf3e3"><b style="display:block;font-size:15px;color:%s">Front Field South goes Too dry by Sunday evening</b>'
            '<span class="lab">The glass zones stay in Ideal.</span></div>'
            '<div style="display:flex;gap:10px;margin-top:14px">%s%s</div>'
            % (opts, fact('Until', 'Sunday, July 4, 10:42 am'), fact('Skips', '18 runs · 7 h 32 min'), AMBER,
               key('Suspend 2 days', ink=True, h=48, fs=16, extra='flex:1;min-width:0'), key('Cancel', h=48, fs=15, extra='flex:none')))


def status(k, phone=False):
    c = clock_of(k)
    rows = {
        '175': [('Connection', 'Online · last 10:42 am'), ('Schedule', 'This week, read back Mon 7:01 am'), ('Flow meter', 'None · minutes, not gallons'), ('Alerts', 'None today')],
        '205': [('Connection', 'Offline since 5:12 am'), ('Schedule', 'This week, read back Mon 7:01 am'), ('Flow meter', 'None · minutes, not gallons'), ('Alerts', 'Offline · on Needs you')],
        'Greenhouse #2': [('Connection', 'Online · last 12:03 pm'), ('Schedule', 'This week, read back Mon 7:01 am'), ('Flow meter', 'None · minutes, not gallons'), ('Alerts', 'High current, zone 1, 12:01 pm')],
    }[c]
    if k in ('meter', 'meterzone'):
        rows = [('Connection', 'Online · last 12:05 pm'), ('Schedule', 'This week, read back Mon 7:01 am'), ('Flow meter', 'HC-075 · measured'), ('Alerts', 'High flow and low flow on')]
    if k == 'susp':
        rows[1] = ('Schedule', 'Suspended until Sun 10:42 am')
    out = ''.join(fact(a, b, FAULT if (a == 'Alerts' and k == 'hc') else GREEN if (a == 'Flow meter' and 'HC-075' in b) else INK) for a, b in rows)
    return card(title('Status', 'Hunter HPC') + '<div style="margin-top:6px">%s</div>'
                '<div class="lab" style="margin-top:8px">A test account shows what would go and sends nothing. <a class="more" href="Clocks.dc.html" style="font-size:12px">Stations and hard maximums ›</a></div>' % out,
                pad='16px' if phone else '18px 22px', extra='border-radius:22px' if phone else '')


def waits(phone=False):
    rows = [('Run Berry Patch Large 20 min', 'Made Friday 9:58 am'), ('Suspend Hill Garden 1 day', 'Made Friday 9:10 am')]
    out = ''.join('<div style="display:flex;align-items:center;gap:10px;padding:10px 0;border-top:1px solid %s"><span style="flex:1;min-width:0"><b style="display:block;font-size:14.5px;line-height:19px">%s</b><span class="lab">%s</span></span>%s</div>'
                  % (PALE, a, b, key('Cancel', h=36, pad=12, fs=13)) for a, b in rows)
    return card(title('Waiting for 205', '2 · go when it\u2019s back') + '<div style="margin-top:8px">%s</div>' % out, pad='16px' if phone else '18px 22px', extra='border-radius:22px' if phone else '')


MOM = [('home', 'Home'), ('zone', 'A zone'), ('sent', 'Sent'), ('running', 'Running'), ('suspset', 'Suspend'), ('susp', 'Suspended'), ('off', '205 offline'), ('hc', 'High current'), ('meterzone', 'With a flow meter')]
PMOM = [('home', 'Home'), ('zone', 'A zone'), ('running', 'Running'), ('suspset', 'Suspend'), ('susp', 'Suspended'), ('off', '205 offline'), ('hc', 'High current'), ('meterzone', 'Flow meter')]


def panel_for(k, phone):
    if k == 'suspset':
        return suspend_panel(phone)
    if k in ('zone', 'sent', 'running', 'hc', 'meterzone'):
        return zone_panel(k, phone)
    return None


TLCSS = '<style>@media (max-width:760px){.tl{flex-basis:calc(50% - 5px)!important}}</style>'


def laptop_board():
    parts = ''
    for i, (k, _) in enumerate(MOM):
        c = clock_of(k)
        crumbs = '<div style="display:flex;flex-wrap:wrap;align-items:center;gap:10px 14px;margin-bottom:14px"><a class="more" href="Clocks.dc.html" style="font-size:14px">‹ Clocks</a>%s</div>' % pills(c, k)
        pn = panel_for(k, False)
        side = (card(pn, pad='18px 22px', extra='box-shadow:0 0 0 2.5px %s,0 10px 30px rgba(19,36,28,.08)' % INK) if pn else '') + ('<div style="height:20px"></div>' if pn else '') + status(k)
        if k == 'off':
            side = waits() + '<div style="height:20px"></div>' + side
        main = ('<div style="margin-bottom:20px">%s</div><div class="g1" style="display:grid;grid-template-columns:minmax(0,1fr) 400px;gap:20px;align-items:start">%s<div>%s</div></div>'
                % (home(k), zones(k), side))
        parts += moment(k, crumbs + main, i == 0)
    foot = ('<div class="lab" style="margin-top:14px">Follows the order of the clock in the shed: Home, Zones, a zone with Run now and its run time, Stop while it runs, Suspend, Status. '
            'Drawn in the planner\u2019s own look; no Hunter artwork. Clocks, stations and names are real (Hydrawise, Dec 16); times and the high-current spell are samples.</div>')
    body = TLCSS + laptop(water_head('Clocks', extra='<div style="flex:1"></div>' + moments_bar()) + parts + foot, 1300)
    return board('Water, a clock: Home, Zones, a zone, Status', 1440, 1300, body, MOM)


def phone_board():
    parts = ''
    for i, (k, _) in enumerate(PMOM):
        c = clock_of(k)
        inner = '<a class="more" href="PhoneClock.dc.html" style="font-size:14px">‹ Clocks</a>'
        pn = panel_for(k, True)
        if pn:
            # the zone or suspend sheet slides up over the page; the page dims behind it
            dim = '<div style="opacity:.4;pointer-events:none">%s</div>'
            inner += dim % home(k, True)
            inner += ('<div class="land" style="position:relative;z-index:2;margin:-96px -4px 0;background:#fff;border-radius:24px 24px 18px 18px;padding:18px 16px;box-shadow:0 -6px 30px rgba(19,36,28,.18),0 0 0 2.5px %s">'
                      '<i aria-hidden="true" style="display:block;width:40px;height:4px;border-radius:2px;background:#c3ccc2;margin:-6px auto 12px"></i>%s</div>' % (INK, pn))
            inner += dim % zones(k, True)
        else:
            inner += home(k, True)
            if k == 'off':
                inner += waits(True)
            inner += zones(k, True) + status(k, True)
        parts += moment(k, '<div style="display:flex;flex-direction:column;gap:12px">%s</div>' % inner, i == 0)
    body = phonebox('<div style="display:flex;align-items:baseline;gap:10px"><h1 style="margin:0;font-size:28px;line-height:34px;font-weight:700;letter-spacing:-.02em">Water</h1><span class="lab" style="font-size:13px">Friday, July 2 · 10:42 am</span></div>'
                    + moments_bar(True) + parts)
    return board('Water on the phone, a clock', 390, 1300, body, PMOM, phone=True)


def boards():
    return [('ClockPage', laptop_board()), ('PhoneClockPage', phone_board())]
