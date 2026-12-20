"""Round 23: leaks, simplified to round 21's density. The card leads with its verdict and one picture; the signs and how
each line is set sit behind Why. The map marker (Possible / Likely / Found) and the small change once a flow meter is fitted."""
from kit import *
import leaks as L22

LEAK, LEAKD, LEAKP = '#d92d20', '#b42318', '#fdecea'
L22.NEED = LEAK


def marker(state, size=26):
    """The map marker, drawn as on the map: hollow ring Possible, solid Likely (pulses), solid square-cornered Found."""
    r = '50%' if state != 'found' else '8px'
    if state == 'possible':
        bg, sh, dc = '#fff', 'inset 0 0 0 2.5px %s,0 0 0 2px #fff,0 2px 5px rgba(19,36,28,.3)' % LEAK, LEAK
    else:
        bg, sh, dc = LEAK, '0 0 0 2.5px #fff,0 2px 5px rgba(19,36,28,.35)', '#fff'
    pulse = ''
    if state == 'likely':
        pulse = '<i aria-hidden="true" style="position:absolute;inset:-7px;border-radius:50%%;background:%s;opacity:.22"></i>' % LEAK
    return ('<span style="position:relative;flex:none;display:inline-flex;align-items:center;justify-content:center;width:%dpx;height:%dpx;border-radius:%s;background:%s;box-shadow:%s">%s'
            '<svg viewBox="0 0 12 14" width="%d" height="%d" aria-hidden="true" style="position:relative"><path d="M6 0.6C6 0.6 1 6.4 1 9.2A5 5 0 0 0 11 9.2C11 6.4 6 0.6 6 0.6Z" fill="%s"></path></svg></span>'
            % (size, size, r, bg, sh, pulse, size // 2, size // 2 + 2, dc))


def steps(on='likely'):
    """Possible → Likely → Found as three small marks, the one now in bold."""
    out = ''
    for i, (k, t) in enumerate((('possible', 'Possible'), ('likely', 'Likely'), ('found', 'Found'))):
        b = k == on
        out += ('<span style="display:inline-flex;align-items:center;gap:6px;opacity:%s">%s<span style="font-size:13px;font-weight:%s;color:%s">%s</span></span>'
                % ('1' if b else '.55', marker(k, 18), 700 if b else 600, LEAKD if b else SOFT, t))
        if i < 2:
            out += '<span aria-hidden="true" style="width:18px;height:2px;border-radius:1px;background:#c3ccc2"></span>'
    return '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">%s</div>' % out


def needs_you():
    item = lambda n, t, s, act, mk: ('<div style="display:flex;flex-wrap:wrap;align-items:center;gap:10px 12px;padding:12px 0;border-top:1px solid %s">'
                                     '<span style="flex:none;width:22px;height:22px;border-radius:11px;background:%s;color:#fff;font-size:12px;font-weight:700;display:flex;align-items:center;justify-content:center">%d</span>'
                                     '%s<span style="flex:1 1 180px;min-width:0"><b style="display:block;font-size:15px;line-height:19px">%s</b><span class="lab">%s</span></span>%s</div>' % (PALE, NEED, n, mk, t, s, act))
    return card(title('Needs you', 'one press each') +
                '<div style="margin-top:8px">%s%s</div>' % (
                    item(1, 'Likely leak · House A full size', 'Bed 3, middle', key('Check it on the walk', ink=True, h=40, pad=14, fs=14), marker('likely', 22)),
                    item(2, 'Zone off · House A full size', 'High current, 12:01 pm · not a leak', key('Add a To do', h=40, pad=14, fs=14), '')),
                pad='18px 22px')


def on_map():
    leg = ''.join('<span style="display:flex;align-items:center;gap:8px">%s<span><b style="display:block;font-size:14px;line-height:18px">%s</b><span class="lab">%s</span></span></span>' % (marker(k), t, s)
                  for k, t, s in (('possible', 'Possible', 'a ring'), ('likely', 'Likely', 'pulses every 2 s'), ('found', 'Found', 'solid, square')))
    return card(title('On the map', 'the only thing in motion') +
                '<img src="pictures/r23-map-leak.webp" alt="The Water map with a red leak marker pulsing on House A bed 3, middle, and its card in the corner" style="display:block;width:100%%;border-radius:12px;margin-top:12px">'
                '<div style="display:flex;flex-wrap:wrap;gap:12px 22px;margin-top:12px">%s</div>'
                '<div class="lab" style="margin-top:10px">No line is drawn. Point at it or press it for the leak card in the corner. With reduce motion the ring stays still.</div>' % leg,
                pad='18px 22px')


def leak_card(k):
    meter = k == 'meter'
    if meter:
        big, unit, line = "+47 gal", "more than its minutes allow since Tuesday", "Measured by the flow meter on Greenhouse #2"
        pic = meter_bars()
        ptitle = 'Water used each day · measured by the HC-075'
    else:
        big, unit, line = '141%', 'of what its minutes allow', 'Tank A emptied two days early · line 125%'
        pic = L22.tank_chart(520, 220)
        ptitle = 'Stock drawn at each fill, as % of what the minutes allow'
    head = ('<div class="kick">House A full size · bed 3, middle</div>'
            '<div style="display:flex;align-items:center;gap:12px;margin-top:4px">%s<b style="font-size:30px;line-height:36px;letter-spacing:-.02em;color:%s">Likely leak</b></div>'
            '<div style="margin-top:10px">%s</div>'
            '<div style="display:flex;align-items:baseline;gap:8px;margin-top:16px"><b style="font-size:32px;line-height:36px;letter-spacing:-.02em">%s</b><span class="lab" style="font-size:13px">%s</span></div>'
            '<div style="font-size:14px;line-height:19px;margin-top:2px">%s</div>'
            '<div style="font-size:14px;line-height:19px;margin-top:2px">Bed 3\u2019s meter rose 12 points overnight with no run.</div>'
            % (marker('likely', 30), LEAKD, steps('likely'), big, unit, line))
    keys = ('<div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:18px">%s%s%s</div>'
            '<div class="lab" style="margin-top:10px">Until it\u2019s checked nothing is cut: the zone runs as approved.</div>'
            % (key('Check it on the walk', ink=True, h=44, pad=18, fs=15), key('Not a leak', h=44, pad=16, fs=15), key('Why', h=44, pad=16, fs=15, extra='box-shadow:0 0 0 2.5px %s' % INK if k == 'why' else '')))
    left = head + keys
    right = pic if not meter else '<div class="lab" style="font-weight:600;margin-bottom:6px">%s</div>%s' % (ptitle, pic)
    if meter:
        right += '<div class="lab" style="margin-top:6px">With a meter the card says measured gallons; without one it says % of the minutes, estimated.</div>'
    body = '<div class="g1" style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.1fr);gap:28px;align-items:center">%s<div>%s</div></div>' % ('<div>%s</div>' % left, right)
    if k == 'why':
        body += why()
    return card(body, pad='22px 26px', extra='box-shadow:0 0 0 2.5px %s,0 10px 30px rgba(19,36,28,.08)' % LEAKP)


def meter_bars(w=520, h=220):
    days = [('Fri', 30.4, 30.6), ('Sat', 31.0, 30.6), ('Sun', 29.9, 30.6), ('Mon', 30.8, 30.6), ('Tue', 38.2, 30.6), ('Wed', 44.1, 30.6), ('Thu', 46.0, 30.6), ('Fri', 41.3, 30.6)]
    Lx, R, Tp, B = 46, w - 70, 16, h - 30
    y = lambda v: B - v / 50 * (B - Tp)
    bw = (R - Lx) / len(days)
    o = ''
    for v in (0, 10, 20, 30, 40, 50):
        o += '<line x1="%d" y1="%.1f" x2="%d" y2="%.1f" stroke="%s" stroke-width="1"></line>' % (Lx, y(v), R, y(v), HAIR)
        o += T(Lx - 6, y(v) + 3.5, '%d gal' % v if v in (0, 50) else str(v), 10, 600, MUTE, 'end')
    for i, (d, v, a) in enumerate(days):
        x = Lx + i * bw + bw * .2
        over = v > a * 1.25
        o += '<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" rx="4" fill="%s"></rect>' % (x, y(v), bw * .6, B - y(v), LEAK if over else BLUE)
        o += T(x + bw * .3, y(v) - 5, '%.0f' % v, 10, 700, LEAKD if over else BLUED, 'middle')
        o += T(x + bw * .3, B + 15, d, 10, 600, MUTE, 'middle')
    o += '<line x1="%d" y1="%.1f" x2="%d" y2="%.1f" stroke="%s" stroke-width="2"></line>' % (Lx, y(30.6), R, y(30.6), INK)
    o += T(R + 6, y(30.6) + 3.5, 'Its minutes', 10, 700, INK)
    o += T(R + 6, y(30.6) + 15.5, '30.6 gal', 10, 600, MUTE)
    return svg(w, h, o, width='%dpx' % w, style='max-width:100%', label='Gallons a day measured on House A full size against the 30.6 gal its minutes allow; from Tuesday it used 38 to 46 gal')


def why():
    sign = lambda ok, t, s, line: ('<div style="display:grid;grid-template-columns:24px minmax(0,1fr) minmax(0,1fr);gap:10px;align-items:start;padding:10px 0;border-top:1px solid %s">'
                                   '<span style="width:22px;height:22px;border-radius:11px;background:%s;color:#fff;font-size:12px;font-weight:700;display:flex;align-items:center;justify-content:center">%s</span>'
                                   '<span><b style="display:block;font-size:14.5px;line-height:19px">%s</b><span class="lab">%s</span></span><span class="lab" style="font-size:13px">%s</span></div>'
                                   % (PALE, IDEAL if ok else LEAK, '✓' if ok else '!', t, s, line))
    rows = (sign(False, 'More than its minutes allow', 'Tank A at 141%', 'Line 125%, or wider where its own fills scatter; 150% until 6 fills')
            + sign(False, 'Rise with no run', 'Bed 3 middle, +12 points', 'Line 8 points in 6 h, no run 2 h before, no rain')
            + sign(True, 'Run with no rise', 'Every run rose its meters', 'Line a third of its usual rise, twice running')
            + sign(True, 'Less than its minutes allow', 'Not seen', 'Line 75%: a blockage, a closed valve, a stalled Dosatron'))
    return ('<div class="land" style="margin-top:20px;padding-top:18px;border-top:1.5px solid %s"><div class="g1" style="display:grid;grid-template-columns:minmax(0,1.2fr) minmax(0,1fr);gap:28px;align-items:start">'
            '<div><b style="font-size:17px">Why: two signs agree</b><div style="margin-top:8px">%s</div>'
            '<div class="lab" style="margin-top:10px">Each line is learned from this zone\u2019s own record, so ordinary scatter never raises a card. High current is never a leak.</div></div>'
            '<div>%s</div></div></div>'
            % (HAIR, rows, L22.meter_chart(460, 220)))


def after_strip():
    one = lambda t, chipt, cbg, cfg, big, s, mk: card(
        '<div style="display:flex;align-items:center;gap:8px">%s<b style="font-size:16px;flex:1">%s</b>%s</div>'
        '<b style="display:block;font-size:24px;line-height:30px;margin-top:10px">%s</b><div class="lab" style="margin-top:2px">%s</div>'
        % (mk, t, chip(chipt, cbg, cfg), big, s), pad='16px 18px')
    return ('<div class="g1" style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px">%s%s%s</div>' % (
        one('House A full size', 'Leak open', LEAKP, LEAKD, 'Not counted', 'Its inches leave the balance; it runs as approved', marker('found', 22)),
        one('House A full size', 'Fixed', GREENP, GREEN, '0.31 in since 9:20 am', 'Counts again from the fix; sized next Monday', ''),
        one('House A full size', 'Ideal', GREENP, GREEN, '1.10 in a week', 'The next fill drew 101% of its minutes', '')))


MOM = [('card', 'The leak card'), ('why', 'Why'), ('meter', 'With a flow meter'), ('after', 'Open, fixed, after')]


def boards():
    parts = ''
    for i, (k, _) in enumerate(MOM):
        top = '<div class="g1" style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:20px;align-items:start;margin-bottom:20px"><div>%s</div><div>%s</div></div>' % (needs_you(), on_map())
        body = after_strip() if k == 'after' else leak_card(k)
        parts += moment(k, top + body, i == 0)
    foot = ('<div class="lab" style="margin-top:14px">Fills, levels and readings are samples on his farm. No clock has a flow meter today, so gallons are worked out from minutes and tape; '
            '"With a flow meter" shows the card once one is fitted on Greenhouse #2.</div>')
    body = laptop(water_head('This week', extra='<div style="flex:1"></div>' + moments_bar()) + parts + foot, 1300)
    return [('Leaks', board('Water: a leak, on Needs you, the map and its card', 1440, 1300, body, MOM))]
