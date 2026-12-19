"""The clock as its own control page: laptop (ClockPage) and phone (PhoneClockPage)."""
from kit import *

ST175 = [  # no, name, zone, minutes this week a day, longest run
    (1, 'Orchard', 'Not steered', 39, 60), (2, 'Orchard 2', 'Not steered', 39, 60), (3, 'Behind Glass', 'Glass North', 8, 60),
    (4, 'Side Glass', 'Glass East', 10, 60), (5, 'Front Glass', 'Glass Front', 16, 60), (6, 'Front Tomatoes & Flowers', 'Front Field North', 20, 60),
    (7, 'Back Tomatoes, Peppers & Eggplant', 'Front Field South', 37, 60), (8, 'Back Peppers', 'Front Field South', 37, 60), (9, 'Front Cut Flowers', 'Front Field North', 20, 60)]
ST205 = [(1, 'Berry Patch Large', 'Berry Patches', 13, 45), (2, 'Berry Patch Small', 'Berry Patches', 13, 45), (3, 'Hill Garden', 'Hill Garden', 15, 45)]
STGH = [(1, 'House A full size', 'Beds 2 to 4', '14 min × 3 runs', 30), (2, 'House A cherry', 'Bed 1', '14 min × 3 runs', 30)]
NOW = 10 * 60 + 42


def hm(m):
    h, mm = divmod(int(m), 60)
    return '%d%s %s' % (h % 12 or 12, '' if mm == 0 else ':%02d' % mm, 'am' if h < 12 else 'pm')


def seq175():
    t, out = 360, []
    for no, n, z, mins, cap in ST175:
        out.append((no, t, t + mins))
        t += mins
    return out


RUN175 = seq175()  # 6 am to 9:46 am


def clock_pills(on):
    ps = [('175', 'Online', GREENP, GREEN, GREEN), ('205', 'Offline', PALE, SOFT, '#9aa79f'), ('Greenhouse #2', 'Online', GREENP, GREEN, GREEN), ('Bags clock', 'Running', BLUEP, BLUED, BLUE)]
    out = ''
    for n, st, bg, fg, dot in ps:
        if n == on[0]:
            st, bg, fg, dot = on[1:]
        sel = n == on[0]
        out += ('<span style="display:inline-flex;align-items:center;gap:8px;height:40px;padding:0 14px;border-radius:12px;background:#fff;%s">'
                '<b style="font-size:15px">%s</b>%s</span>' % ('box-shadow:0 0 0 2.5px ' + INK if sel else 'box-shadow:0 1px 2px rgba(19,36,28,.08)', n, chip(st, bg, fg, dot)))
    return '<div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center">%s</div>' % out


# ---------------- per-moment content ----------------

def m_state(k):
    """Everything the page shows for one moment."""
    S = {}
    if k in ('now', 'run', 'sent', 'running', 'suspset', 'susp'):
        S['clock'] = '175'
        S['sub'] = 'Hunter HPC · 16 stations, 9 in use · runs 6 am daily'
        S['stations'] = ST175
        runs = [(m0, m1, 'ran') for _, m0, m1 in RUN175]
        S['pill'] = ('175', 'Online', GREENP, GREEN, GREEN)
        S['read'] = 'Read 10:42 am'
        S['now'] = NOW
        S['lines'] = [('Now', 'Nothing running'), ('Next', 'Saturday, July 3 · 6 am · 9 zones, 3 h 46 min'), ('Today', '9 of 9 ran from 6 am, all read back')]
        S['word'], S['wordc'], S['dsub'], S['dsub2'] = 'Idle', INK, 'Next 6 am Saturday', 'Today 9 of 9 ran'
        S['keys'] = ('run', 'stop-off', 'susp')
        S['rows'] = {no: ('Ran', '%s · %d min' % (hm(m0), m1 - m0), 'Sat %s' % hm(m0), None) for no, m0, m1 in RUN175}
        if k == 'sent':
            runs.append((NOW, NOW + 15, 'later'))
            S['word'], S['wordc'], S['dsub'], S['dsub2'] = 'Sending', SOFT, 'Front Glass · 15 min', 'Waiting for the clock'
            S['lines'] = [('Now', 'Sent 10:42 am: run Front Glass 15 min. Waiting for 175 to read it back.'), ('Next', 'Saturday, July 3 · 6 am'), ('Today', '9 of 9 ran from 6 am, all read back')]
            S['rows'][5] = ('Starting', 'waiting for the clock', 'Sat 7:36 am', 'sent')
            S['keys'] = ('run-off', 'stop-off', 'susp-off')
        if k == 'running':
            S['now'] = NOW + 1
            runs.append((NOW + 1, NOW + 2, 'run'))
            runs.append((NOW + 2, NOW + 16, 'later'))
            S['word'], S['wordc'], S['dsub'], S['dsub2'] = '14 min left', BLUE, 'Front Glass', 'of 15 min · ends 10:58 am'
            S['lines'] = [('Now', 'Running Front Glass · 14 min left of 15 min, by you'), ('Read back', '10:43 am · the clock started it at 10:43 am'), ('Next', 'Saturday, July 3 · 6 am')]
            S['rows'][5] = ('Running', '14 min left · by you', 'Sat 7:36 am', 'run')
            S['prog'] = (14, 15)
            S['read'] = 'Read 10:43 am'
            S['keys'] = ('run', 'stop', 'susp')
        if k in ('suspset', 'susp'):
            S['lines'][1] = ('Next', 'Saturday, July 3 · 6 am · 9 zones, 3 h 46 min')
        if k == 'susp':
            S['susp'] = (NOW, 1440)
            S['pill'] = ('175', 'Suspended', AMBERP, AMBER, AMBER)
            S['word'], S['wordc'], S['dsub'], S['dsub2'] = 'Suspended', AMBER, 'until Sunday, July 4', '10:42 am'
            S['lines'] = [('Now', 'Suspended until Sunday, July 4, 10:42 am, by you · read back 10:42 am'), ('Skips', 'Saturday and Sunday 6 am: 18 zone runs, 7 h 32 min'), ('Next', 'Monday, July 5 · 6 am, as approved')]
            S['keys'] = ('run', 'stop-off', 'resume')
            S['rows'] = {no: ('Suspended', 'until Sunday', 'Mon %s' % hm(m0), 'susp') for no, m0, _ in RUN175}
        S['runs'] = runs
    elif k == 'off':
        S['clock'] = '205'
        S['sub'] = 'Hunter HPC · 4 stations, 3 in use · runs 5 am daily'
        S['stations'] = ST205
        S['pill'] = ('205', 'Offline', PALE, SOFT, '#9aa79f')
        S['read'] = 'Last heard 5:12 am'
        S['now'] = 5 * 60 + 12
        S['runs'] = [(300, 312, 'ran'), (312, 313, 'run'), (313, 326, 'unheard'), (326, 339, 'unheard'), (339, 354, 'unheard')]
        S['word'], S['wordc'], S['dsub'], S['dsub2'] = 'Offline', SOFT, 'since 5:12 am', 'Runs what it read back Monday'
        S['lines'] = [('Now', 'Not heard since 5:12 am, a minute into Berry Patch Large'), ('Runs', 'what it read back Monday, on its own'), ('Waiting', '2 changes go when it\u2019s back, however late')]
        S['keys'] = ('run-wait', 'stop-off', 'susp-wait')
        S['rows'] = {1: ('Not heard', 'run by hand waiting', 'Saturday', 'wait'), 2: ('Not heard', 'due 5:13 am', 'Saturday', None), 3: ('Not heard', 'suspend waiting', 'Saturday', 'wait')}
        S['stopped'] = True
    elif k == 'hc':
        S['clock'] = 'Greenhouse #2'
        S['sub'] = 'Hunter HPC · 4 stations, 2 in use · runs 9 am, noon, 2 pm'
        S['stations'] = STGH
        S['pill'] = ('Greenhouse #2', 'Zone off', '#f6dccd', FAULT, FAULT)
        S['read'] = 'Read 12:03 pm'
        S['now'] = 12 * 60 + 3
        S['runs'] = [(540, 554, 'ran'), (554, 568, 'ran'), (720, 721, 'fault'), (721, 735, 'later'), (840, 854, 'later'), (854, 868, 'later')]
        S['word'], S['wordc'], S['dsub'], S['dsub2'] = 'Zone off', FAULT, 'House A full size', 'high current, 12:01 pm'
        S['lines'] = [('Now', 'House A full size turned off by the clock at 12:01 pm: high current'), ('What it is', 'The valve\u2019s wire or its solenoid, not a leak: no water is lost'), ('Next', 'House A cherry at 12:14 pm, then both at 2 pm')]
        S['keys'] = ('run', 'stop-off', 'susp')
        S['rows'] = {1: ('Off', 'high current 12:01 pm', '2 pm, tries again', 'fault'), 2: ('Next', '12:14 pm · 14 min', '2 pm', None)}
    return S


ROWC = {None: (SOFT, PALE), 'sent': (SOFT, PALE), 'run': (BLUED, BLUEP), 'susp': (AMBER, AMBERP), 'wait': (SOFT, PALE), 'fault': (FAULT, '#f6dccd')}


def keys_row(ks, phone=False, quiet=False):
    h = 48 if phone else 46
    lab = {'run': ('Run a zone', True), 'run-off': ('Run a zone', False), 'run-wait': ('Run a zone', False), 'stop': ('Stop', True), 'stop-off': ('Stop', False),
           'susp': ('Suspend', False), 'susp-off': ('Suspend', False), 'susp-wait': ('Suspend', False), 'resume': ('Resume', True)}
    out = ''
    has_ink = any(k in ('stop', 'resume') for k in ks) or quiet
    for k in ks:
        t, ink = lab[k]
        if k == 'run' and has_ink:
            ink = False
        out += key(t, ink=ink, h=h, pad=18, fs=15, off=k.endswith('-off'), extra='flex:1;min-width:0' if phone else 'min-width:128px')
    return '<div style="display:flex;gap:10px;flex-wrap:wrap">%s</div>' % out


def face(S, k, phone=False):
    d = dial(S['runs'], S['now'], S['word'], S['wordc'], S['dsub'], S['dsub2'], size=300 if not phone else 290, stopped=S.get('stopped'), susp=S.get('susp'), phone=phone, prog=S.get('prog'))
    lines = ''.join('<div style="display:grid;grid-template-columns:%s minmax(0,1fr);gap:10px;padding:10px 0;border-top:1px solid %s;font-size:14px;line-height:19px">'
                    '<span class="kick" style="padding-top:2px">%s</span><span style="font-weight:%s">%s</span></div>' % ('86px' if not phone else '74px', PALE, a, 700 if i == 0 else 500, b)
                    for i, (a, b) in enumerate(S['lines']))
    note = ''
    if k == 'off':
        note = '<div class="lab" style="margin-top:10px">Run and Suspend still work: they wait for 205 and go when it\u2019s back. Nothing shows as done before the clock reads it back.</div>'
    if k == 'hc':
        note = ('<div style="margin-top:12px;padding:12px 14px;border-radius:14px;background:#fbefe7;display:flex;flex-direction:column;gap:10px">'
                '<b style="font-size:15px">Check the valve on House A full size</b><span style="font-size:13px;line-height:18px;color:#36453d">The clock measures the current on each valve wire and stops a zone when it is too high: a short in the wire or a failing solenoid. The 2 pm run tries again; if it stops again, the zone stays off and Needs you says so.</span>'
                '<div style="display:flex;gap:8px;flex-wrap:wrap">%s%s</div></div>' % (key('Add a To do: check the solenoid and wire', ink=True, h=42, fs=14, extra='flex:1 1 auto' if phone else ''), key('Run 1 min to test', h=42, fs=14, extra='flex:1 1 auto' if phone else '')))
    if k == 'sent':
        note = '<div class="lab" style="margin-top:10px">Your own command goes straight to the clock. It shows as running once 175 reads it back, usually within a minute.</div>'
    if k == 'running':
        note = '<div class="lab" style="margin-top:10px">A run by hand is not a steer: this week stays as approved, and the run counts in Glass Front\u2019s water today.</div>'
    if k == 'susp':
        note = ('<div style="margin-top:12px;padding:12px 14px;border-radius:14px;background:#fbf3e3;font-size:13px;line-height:18px;color:#36453d">'
                '<b style="color:%s">Front Field South reaches Getting dry Saturday evening and Too dry by Sunday evening.</b> Glass East, Glass Front and Glass North stay in Ideal.</div>' % AMBER)
    hd = ('<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap"><b style="font-size:%s;line-height:30px">%s</b>%s<span style="flex:1"></span><span class="lab">%s</span></div>'
          % ('22px' if not phone else '21px', S['clock'], chip(*S['pill'][1:]), S['read']))
    if phone:
        return card(hd + '<div style="margin:6px 0 4px">%s</div>' % d + keys_row(S['keys'], True, quiet=k in ('hc', 'run')) + '<div style="margin-top:12px">%s</div>' % lines + note, pad='14px', extra='border-radius:22px')
    right = '%s<div style="margin-top:16px">%s</div>%s' % (keys_row(S['keys'], quiet=k == 'hc'), lines, note)
    if k == 'run':
        right = '<div style="padding:16px 18px;border-radius:16px;box-shadow:0 0 0 2.5px %s">%s</div>' % (INK, run_sheet(bare=True))
    if k == 'suspset':
        right = '<div style="padding:16px 18px;border-radius:16px;box-shadow:0 0 0 2.5px %s">%s</div>' % (INK, susp_sheet(bare=True))
    return card(hd + '<div class="lab" style="font-size:13px;margin-top:2px">%s</div>' % S['sub'] +
                '<div class="g1" style="display:grid;grid-template-columns:320px minmax(0,1fr);gap:28px;align-items:center;margin-top:12px"><div>%s</div><div>%s</div></div>'
                % (d, right), pad='20px 24px')


def status_card(S, k):
    rows = {
        '175': [('Connection', 'Online · read every minute · last 10:42 am'), ('Controller', 'Hunter HPC, 16 stations · 9 in use, 10 to 16 free'), ('Schedule', 'This week, approved Monday 7 am · read back 7:01 am'), ('Sensors', 'None. No flow meter, so water is counted in minutes, not gallons'), ('Alerts', 'High current watches every valve wire · none today')],
        '205': [('Connection', 'Offline since 5:12 am · checked every minute'), ('Controller', 'Hunter HPC, 4 stations · 3 in use, 4 free'), ('Schedule', 'This week, approved Monday 7 am · read back 7:01 am'), ('Sensors', 'None'), ('Alerts', 'Offline since 5:12 am · on Needs you')],
        'Greenhouse #2': [('Connection', 'Online · read every minute · last 12:03 pm'), ('Controller', 'Hunter HPC, 4 stations · 2 in use'), ('Schedule', 'This week, approved Monday 7 am · read back 7:01 am'), ('Sensors', 'None. No flow meter'), ('Alerts', 'High current on station 1 at 12:01 pm')],
    }[S['clock']]
    if k == 'susp':
        rows[2] = ('Schedule', 'Suspended until Sunday, July 4, 10:42 am · the approved week resumes after')
    out = ''.join('<div style="padding:10px 0;border-top:1px solid %s"><div class="kick">%s</div><div style="font-size:14px;line-height:19px;margin-top:2px;color:%s">%s</div></div>'
                  % (PALE, a, FAULT if (a == 'Alerts' and k == 'hc') else INK, b) for a, b in rows)
    test = '<div class="lab" style="margin-top:10px">On a test account every key shows what would go, and nothing is sent.</div>'
    return card(title('Status') + '<div style="margin-top:8px">%s</div>%s' % (out, test), pad='18px 22px')


def zones_card(S, k, phone=False):
    head = title('Zones', '%d in use' % len(S['stations']))
    rows = ''
    for no, n, z, mins, cap in S['stations']:
        st, det, nxt, kind = S['rows'].get(no, ('', '', '', None))
        fg, bg = ROWC[kind]
        if kind is None and st == 'Ran':
            fg, bg = SOFT, PALE
        if st == 'Next':
            fg, bg = GREEN, GREENP
        if kind == 'run':
            act = key('Stop', ink=True, h=38, pad=14, fs=13)
        elif kind == 'susp':
            act = ''
        elif kind == 'sent':
            act = key('Run…', h=38, pad=14, fs=13, off=True)
        elif k == 'off':
            act = key('Run…', h=38, pad=14, fs=13) + key('Suspend…', h=38, pad=14, fs=13)
        else:
            act = key('Run…', h=38, pad=14, fs=13) + ('' if phone else key('Suspend…', h=38, pad=14, fs=13))
        sel = (k == 'run' and no == 5)
        if phone:
            rows += ('<div style="display:flex;align-items:center;gap:10px;padding:11px 0;border-top:1px solid %s%s">'
                     '<span style="flex:1;min-width:0"><b style="display:block;font-size:15px;line-height:19px">%s</b><span style="font-size:13px;font-weight:600;color:%s">%s</span> <span class="lab">· %s</span></span>%s</div>'
                     % (PALE, ';background:#f4f7f5;margin:0 -14px;padding:11px 14px' if sel else '', n, fg, st, det, act if kind in ('run', 'susp') else key('Run…', h=38, pad=14, fs=13, off=kind == 'sent')))
            continue
        rows += ('<div class="zr" style="display:grid;grid-template-columns:36px minmax(0,2.2fr) minmax(0,1.6fr) 110px 120px minmax(0,1fr) 190px;gap:12px;align-items:center;padding:11px 0;border-top:1px solid %s%s">'
                 '<span style="font-size:16px;font-weight:700;color:#4c5e54">%d</span>'
                 '<span style="min-width:0"><b style="display:block;font-size:15px;line-height:19px">%s</b><span class="lab">%s</span></span>'
                 '<span style="min-width:0">%s <span class="lab" style="display:block;margin-top:2px">%s</span></span>'
                 '<span class="zx"><b>%s</b><span class="lab" style="display:block">a day, this week</span></span>'
                 '<span class="zx"><b>%d min</b><span class="lab" style="display:block">longest run</span></span>'
                 '<span class="lab zx" style="font-size:13px">Next: %s</span>'
                 '<span class="za" style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap">%s</span></div>'
                 % (PALE, ';background:#f4f7f5;border-radius:12px;padding:11px 10px;margin:0 -10px' if sel else '', no, n, z, chip(st, bg, fg), det, mins if isinstance(mins, str) else '%d min' % mins, cap, nxt, act))
    hdr = ''
    if not phone:
        hdr = ('<div class="hidem" style="display:grid;grid-template-columns:36px minmax(0,2.2fr) minmax(0,1.6fr) 110px 120px minmax(0,1fr) 190px;gap:12px;margin-top:12px;padding-bottom:6px">'
               + ''.join('<span class="kick">%s</span>' % t for t in ['No.', 'Zone', 'Now', 'This week', 'Hard maximum', 'Next', '']) + '</div>')
    free = {'175': 'Stations 10 to 16 free.', '205': 'Station 4 free.', 'Greenhouse #2': 'Stations 3 and 4 free.'}[S['clock']]
    return card(head + hdr + '<div style="%s">%s</div><div class="lab" style="margin-top:10px">%s</div>' % ('' if not phone else 'margin-top:8px', rows, free), pad='18px 22px' if not phone else '14px', extra='' if not phone else 'border-radius:22px')


def run_sheet(phone=False, bare=False):
    bar = scale_bar(15, 60, w=520 if not phone else 330, phone=phone)
    quick = ''.join('<span style="height:34px;padding:0 14px;border-radius:17px;display:inline-flex;align-items:center;font-size:13px;font-weight:700;%s">%d min</span>'
                    % ('background:%s;color:#fff' % INK if q == 15 else 'background:#fff;box-shadow:inset 0 0 0 1.5px #c3ccc2', q) for q in (5, 10, 15, 30))
    inner = ('<div class="kick">Run a zone</div>'
             '<button style="margin-top:6px;width:100%%;display:flex;align-items:center;gap:10px;padding:10px 14px;border-radius:12px;box-shadow:inset 0 0 0 1.5px #c3ccc2;background:#fff"><span style="flex:1;min-width:0"><b style="display:block;font-size:18px;line-height:23px">5 · Front Glass</b><span class="lab">zone Glass Front, Ideal at 64%% of usable water</span></span><span aria-hidden="true" style="font-size:16px;font-weight:700">⌄</span></button>'
             '<div style="display:flex;align-items:center;gap:12px;margin-top:14px;flex-wrap:wrap"><button class="step" style="text-align:center" aria-label="One minute less">−</button><b style="min-width:84px;text-align:center;font-size:26px;line-height:32px">15 min</b><button class="step" style="text-align:center" aria-label="One minute more">+</button>'
             '<span style="display:flex;gap:6px;flex-wrap:wrap">%s</span></div>'
             '<div style="margin-top:14px">%s</div>'
             '<div class="lab" style="margin-top:2px">Never past its hard maximum, 60 min a run. About 0.11 in on Glass Front.</div>'
             '<div style="display:flex;gap:10px;margin-top:16px;flex-wrap:wrap">%s%s</div>'
             '<div class="lab" style="margin-top:12px">Goes straight to the clock, read back before it shows as running. Not a steer: this week stays as approved.</div>'
             % (quick, bar, key('Run 15 min', ink=True, h=46, pad=22, fs=15, extra='flex:1' if phone else ''), key('Cancel', h=46, pad=20, fs=15)))
    if bare:
        return '<div class="land">%s</div>' % inner
    return '<div class="card land" style="padding:18px 20px;box-shadow:0 0 0 2.5px %s,0 10px 30px rgba(19,36,28,.12);%s">%s</div>' % (INK, 'border-radius:22px' if phone else '', inner)


def susp_sheet(phone=False, bare=False):
    days = ''.join('<span style="height:34px;padding:0 13px;border-radius:17px;display:inline-flex;align-items:center;font-size:13px;font-weight:700;%s">%s</span>'
                   % ('background:%s;color:#fff' % INK if d == '2 days' else 'background:#fff;box-shadow:inset 0 0 0 1.5px #c3ccc2', d) for d in ('1 day', '2 days', '3 days', '7 days'))
    inner = ('<div class="kick">Suspend · 175</div><b style="display:block;font-size:20px;line-height:26px;margin-top:4px">Suspend every zone on 175</b>'
             '<div style="display:flex;align-items:center;gap:12px;margin-top:14px;flex-wrap:wrap"><button class="step" style="text-align:center" aria-label="One day fewer">−</button><b style="min-width:84px;text-align:center;font-size:26px;line-height:32px">2 days</b><button class="step" style="text-align:center" aria-label="One day more">+</button><span style="display:flex;gap:6px;flex-wrap:wrap">%s</span></div>'
             '<div style="margin-top:14px;display:grid;grid-template-columns:%s;gap:10px">'
             '<div style="padding:12px 14px;border-radius:14px;background:#f4f7f5"><div class="kick">Until</div><b style="font-size:17px">Sunday, July 4, 10:42 am</b></div>'
             '<div style="padding:12px 14px;border-radius:14px;background:#f4f7f5"><div class="kick">Skips</div><b style="font-size:17px">Saturday and Sunday 6 am · 18 zone runs</b></div></div>'
             '<div style="margin-top:10px;font-size:13px;line-height:18px;color:#36453d"><b style="color:%s">Front Field South reaches Getting dry Saturday evening and Too dry by Sunday evening.</b> Glass East, Glass Front and Glass North stay in Ideal.</div>'
             '<div style="display:flex;gap:10px;margin-top:16px;flex-wrap:wrap">%s%s</div>'
             '<div class="lab" style="margin-top:12px">To suspend one zone, use Suspend on its row. The approved week resumes when the suspension ends.</div>'
             % (days, '1fr' if phone else '1fr 1fr', AMBER, key('Suspend 2 days', ink=True, h=46, pad=22, fs=15, extra='flex:1' if phone else ''), key('Cancel', h=46, pad=20, fs=15)))
    if bare:
        return '<div class="land">%s</div>' % inner
    return '<div class="card land" style="padding:18px 20px;box-shadow:0 0 0 2.5px %s,0 10px 30px rgba(19,36,28,.12);%s">%s</div>' % (INK, 'border-radius:22px' if phone else '', inner)


def waits_card(phone=False):
    items = [('II', 'Suspend Hill Garden 1 day', 'Meant for Saturday · made Friday 9:10 am'), ('▶', 'Run Berry Patch Large 20 min', 'Meant for 10 am · made Friday 9:58 am')]
    rows = ''.join('<div style="display:flex;align-items:center;gap:12px;padding:11px 0;border-top:1px solid %s"><span aria-hidden="true" style="flex:none;width:24px;height:24px;border-radius:12px;background:#fff;box-shadow:inset 0 0 0 1.5px #c3ccc2;font-size:11px;font-weight:700;display:flex;align-items:center;justify-content:center">%s</span>'
                   '<span style="flex:1;min-width:0"><b style="display:block;font-size:14px;line-height:18px">%s</b><span class="lab">%s · waiting for 205</span></span>%s</div>' % (PALE, a, b, c, key('Cancel', h=38, pad=12, fs=13)) for a, b, c in items)
    return card(title('Waiting for 205 · 2', 'goes when it\u2019s back, however late') + '<div style="margin-top:8px">%s</div>' % rows +
                '<div class="lab" style="padding-top:10px;border-top:1px solid %s">Each change shows when it was meant for and when it went, read back from the clock.</div>' % PALE,
                pad='18px 22px' if not phone else '14px', extra='' if not phone else 'border-radius:22px')


MOMENTS = [('now', 'Now'), ('run', 'Run a zone'), ('sent', 'Sent'), ('running', 'Running'), ('suspset', 'Suspend'), ('susp', 'Suspended'), ('off', '205 offline'), ('hc', 'High current')]


def laptop_board():
    parts = ''
    for i, (k, _) in enumerate(MOMENTS):
        S = m_state(k)
        crumbs = ('<div style="display:flex;flex-wrap:wrap;align-items:center;gap:10px 16px;margin-bottom:14px"><a class="more" href="Clocks.dc.html" style="font-size:14px">‹ Clocks</a>%s</div>' % clock_pills(S['pill']))
        top = ''
        main = ('<div class="g1" style="display:grid;grid-template-columns:minmax(0,2.3fr) minmax(0,1fr);gap:20px;align-items:start;margin-bottom:20px">%s%s</div>' % (face(S, k), status_card(S, k)))
        extra = waits_card() if k == 'off' else ''
        if extra:
            extra = '<div style="margin-bottom:20px">%s</div>' % extra
        parts += moment(k, crumbs + top + main + extra + zones_card(S, k), i == 0)
    foot = ('<div class="lab" style="margin-top:14px">Clocks, stations and their names are real (Hydrawise, Dec 16). The dial is the clock\u2019s day from midnight to midnight: blue for runs that ran, bright blue for one running, pale for runs to come; the hand is now. '
            'Times, hard maximums and the high-current spell are samples. Hunter\u2019s own words for its actions are kept: Run, Stop, Suspend, Resume, Status.</div>')
    body = laptop(water_head('Clocks', extra='<div style="flex:1"></div>' + moments_bar()) + parts + foot, 1500)
    return board('Water, a clock: its state now and its controls', 1440, 1500, body, MOMENTS)


PMOM = [('now', 'Now'), ('run', 'Run'), ('running', 'Running'), ('susp', 'Suspended'), ('off', '205 offline'), ('hc', 'High current')]


def phone_board():
    parts = ''
    for i, (k, _) in enumerate(PMOM):
        S = m_state(k)
        hd = '<a class="more" href="PhoneClock.dc.html" style="font-size:14px">‹ Clocks</a>'
        inner = hd
        if k == 'run':
            inner += run_sheet(True)
        inner += face(S, k, True)
        if k == 'off':
            inner += waits_card(True)
        inner += zones_card(S, k, True)
        parts += moment(k, '<div style="display:flex;flex-direction:column;gap:12px">%s</div>' % inner, i == 0)
    body = phonebox('<div style="display:flex;align-items:baseline;gap:10px"><h1 style="margin:0;font-size:28px;line-height:34px;font-weight:700;letter-spacing:-.02em">Water</h1><span class="lab" style="font-size:13px">Friday, July 2 · 10:42 am</span></div>'
                    + moments_bar(True) + parts)
    return board('Water on the phone, a clock', 390, 1500, body, PMOM, phone=True)
