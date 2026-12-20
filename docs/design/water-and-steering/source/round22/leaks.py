"""Leak inference on Water (laptop): Needs you, the zone's leak card, how the line is set, a leak open."""
from kit import *

FILLS = [('Apr 12', 97), ('Apr 19', 104), ('Apr 26', 92), ('May 3', 108), ('May 10', 101), ('May 17', 95), ('May 24', 110),
         ('May 31', 99), ('Jun 7', 103), ('Jun 14', 90), ('Jun 21', 106), ('Jun 24', 100), ('Jun 28', 98), ('Jul 1', 141)]
LINE = 125


def tank_chart(w=480, h=230):
    L, R, Tp, B = 46, w - 70, 18, h - 34
    y = lambda v: B - (v - 60) / (160 - 60) * (B - Tp)
    x = lambda i: L + 12 + i * (R - L - 24) / (len(FILLS) - 1)
    o = ''
    o += '<rect x="%d" y="%.1f" width="%d" height="%.1f" fill="%s"></rect>' % (L, y(110), R - L, y(90) - y(110), BIDEAL)
    for v in (60, 80, 100, 120, 140, 160):
        o += '<line x1="%d" y1="%.1f" x2="%d" y2="%.1f" stroke="%s" stroke-width="1"></line>' % (L, y(v), R, y(v), HAIR if v != 100 else '#b9c5bd')
        o += T(L - 6, y(v) + 3.5, '%d%%' % v, 10, 600, MUTE, 'end')
    o += '<line x1="%d" y1="%.1f" x2="%d" y2="%.1f" stroke="%s" stroke-width="2"></line>' % (L, y(LINE), R, y(LINE), AMBER)
    o += T(R + 6, y(LINE) + 3.5, 'Line 125%', 10, 700, AMBER)
    o += T(R + 6, y(100) + 3.5, 'Usual', 10, 600, IDEAL)
    o += T(R + 6, y(100) + 15.5, '90 to 110%', 10, 600, IDEAL)
    for i, (d, v) in enumerate(FILLS):
        last = i == len(FILLS) - 1
        o += '<circle cx="%.1f" cy="%.1f" r="%s" fill="%s" stroke="#fff" stroke-width="1.5"></circle>' % (x(i), y(v), 7 if last else 4.5, NEED if last else INK)
        if i % 3 == 0 or last:
            o += T(x(i), B + 16, d, 10, 600, MUTE, 'middle')
    o += T(x(len(FILLS) - 1) - 12, y(141) + 4, '141% · Jul 1', 11, 700, NEED, 'end', chipbg='#fff')
    o += T(L, 10, 'Stock drawn, as % of what the minutes allow, at each fill', 10, 600, MUTE)
    return svg(w, h, o, width='%dpx' % w, style='max-width:100%', label='Dosatron A: stock drawn at each fill against what the minutes allow; the July 1 fill at 141%, over the 125% line')


def meter_chart(w=480, h=230):
    L, R, Tp, B = 46, w - 70, 18, h - 52
    hrs = 52
    x = lambda t: L + t / hrs * (R - L)
    y = lambda v: B - (v - 40) / (100 - 40) * (B - Tp)
    lv, pts = 74.0, []
    runs = []
    for t10 in range(0, hrs * 10 + 1):
        t = t10 / 10
        hod = (6 + t) % 24
        day = 8 <= hod < 19
        lv -= (0.5 if day else 0.12) / 10
        for rh in (9, 12, 14):
            if rh <= hod < rh + 1:
                lv += 4.2 / 10
        if 41 <= t < 46:
            lv += 2.4 / 10
        pts.append((x(t), y(min(99, lv))))
        if t10 % 10 == 0 and int(hod) in (9, 12, 14) and abs(hod - int(hod)) < .01:
            runs.append(t)
    o = '<rect x="%d" y="%.1f" width="%d" height="%.1f" fill="%s"></rect>' % (L, y(100), R - L, y(68) - y(100), BIDEAL)
    o += '<rect x="%d" y="%.1f" width="%d" height="%.1f" fill="%s"></rect>' % (L, y(60), R - L, y(40) - y(60), BDRY)
    o += '<rect x="%.1f" y="%d" width="%.1f" height="%.1f" fill="%s" opacity=".85"></rect>' % (x(41), Tp, x(46) - x(41), B - Tp, AMBERP)
    for v in (40, 60, 80, 100):
        o += '<line x1="%d" y1="%.1f" x2="%d" y2="%.1f" stroke="%s" stroke-width="1"></line>' % (L, y(v), R, y(v), HAIR)
        o += T(L - 6, y(v) + 3.5, '%d%%' % v, 10, 600, MUTE, 'end')
    o += T(R + 6, y(84) + 3.5, 'Ideal', 10, 700, IDEAL)
    o += T(R + 6, y(50) + 3.5, 'Too dry', 10, 700, DRY)
    o += '<path d="M%s" fill="none" stroke="%s" stroke-width="2.6" stroke-linejoin="round"></path>' % (' L'.join('%.1f %.1f' % p for p in pts), INK)
    o += T(x(43.5), Tp + 13, '+12 points', 11, 700, AMBER, 'middle', chipbg='#fff')
    o += T(x(43.5), Tp + 28, 'no run, no rain', 10, 600, AMBER, 'middle', chipbg='#fff')
    # runs row and rain row
    ry = B + 12
    o += T(L - 6, ry + 4, 'Runs', 10, 600, MUTE, 'end')
    for t in runs:
        o += '<rect x="%.1f" y="%.1f" width="%.1f" height="9" rx="2" fill="%s"></rect>' % (x(t), ry - 4, max(3, x(t + 14 / 60) - x(t)), BLUE)
    o += T(L - 6, ry + 18, 'Rain', 10, 600, MUTE, 'end')
    o += T(L + 4, ry + 18, 'none · under cover', 10, 600, MUTE)
    for t, lab in ((18, 'Wed midnight'), (42, 'Thu midnight')):
        o += '<line x1="%.1f" y1="%d" x2="%.1f" y2="%.1f" stroke="#b9c5bd" stroke-width="1"></line>' % (x(t), Tp, x(t), B)
        o += T(x(t), B + 34, lab, 10, 600, MUTE, 'middle')
    o += T(L, 10, 'Bed 3, middle meter · % of usable water · Wed 6 am to Fri 10 am', 10, 600, MUTE)
    return svg(w, h, o, width='%dpx' % w, style='max-width:100%', label='Bed 3 middle meter over two days: it rose 12 points between 11 pm and 4 am with no run and no rain')


def ladder(on='Likely'):
    steps = [('Possible', 'One sign past its line', '#f6e3bf', AMBER), ('Likely', 'Two signs agree, or one far past its line', '#f1d3b3', DRY), ('Found', 'The walk found it', '#f6dccd', NEED)]
    out = ''
    for i, (a, b, bg, fg) in enumerate(steps):
        ring = ';box-shadow:0 0 0 2.5px %s' % INK if a == on else ';opacity:.75'
        out += ('<div style="flex:1;min-width:150px;padding:12px 14px;border-radius:14px;background:%s%s"><b style="font-size:16px;color:%s">%s</b><div style="font-size:13px;line-height:17px;color:#36453d;margin-top:2px">%s</div></div>' % (bg, ring, fg, a, b))
        if i < 2:
            out += '<span aria-hidden="true" style="align-self:center;font-weight:700;color:%s">→</span>' % MUTE
    return '<div style="display:flex;gap:8px;flex-wrap:wrap">%s</div>' % out


def sign_row(ok, t, s):
    mark = ('<span style="flex:none;width:22px;height:22px;border-radius:11px;background:%s;color:#fff;font-size:12px;font-weight:700;display:flex;align-items:center;justify-content:center">%s</span>'
            % ((IDEAL, '✓') if ok else (NEED, '!')))
    return ('<div style="display:flex;gap:10px;align-items:flex-start;padding:10px 0;border-top:1px solid %s">%s<span style="min-width:0"><b style="display:block;font-size:14px;line-height:18px">%s</b><span class="lab">%s</span></span></div>' % (PALE, mark, t, s))


def boards():
    sec = lambda n, t, s: '<div style="display:flex;align-items:baseline;gap:10px;margin:28px 0 12px"><span class="kick">%s</span><b style="font-size:20px">%s</b><span class="lab">%s</span></div>' % (n, t, s)
    # 1 Needs you
    needs = ('<div class="card" style="padding:20px 24px"><div style="display:flex;flex-wrap:wrap;align-items:center;gap:6px 12px"><b style="font-size:18px">Needs you</b>'
             '<span style="min-width:24px;height:24px;padding:0 8px;box-sizing:border-box;border-radius:12px;display:inline-flex;align-items:center;justify-content:center;font-size:13px;font-weight:700;background:%s;color:#fff">2</span>'
             '<span class="lab">One press each. Left alone, the week runs as approved.</span></div>'
             '<div class="g1" style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin-top:14px">' % NEED)
    items = [('1', 'House A full size', 'Likely leak', DRY, '#fbefe7', 'Used 141% of what its minutes allow since the June 24 fill, and bed 3\u2019s meter rose 12 points overnight with no run.', 'Check it on the walk', True),
             ('2', 'Greenhouse #2', 'Zone off: high current', FAULT, '#f4f7f5', 'The clock stopped House A full size at 12:01 pm. A wire or the solenoid, not a leak.', 'Add a To do', False)]
    for no, z, st, c, bg, line, k, ink in items:
        needs += ('<div style="border-radius:16px;background:%s;padding:14px 16px;display:flex;flex-direction:column;gap:8px">'
                  '<div style="display:flex;gap:8px;align-items:center"><span style="flex:none;width:22px;height:22px;border-radius:11px;background:%s;color:#fff;font-size:12px;font-weight:700;display:flex;align-items:center;justify-content:center">%s</span><b style="font-size:15px">%s</b><span style="flex:1"></span><b style="font-size:13px;color:%s">%s</b></div>'
                  '<span style="font-size:13px;line-height:18px;color:#36453d">%s</span><div style="display:flex;gap:8px">%s%s</div></div>'
                  % (bg, NEED, no, z, c, st, line, key(k, ink=ink, h=40, fs=14), key('Why', h=40, fs=14)))
    needs += '</div></div>'
    # 2 the leak card
    lc = ('<div class="card" style="padding:20px 24px">'
          '<div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px"><span class="kick">House A full size · zone 1 on Greenhouse #2</span></div>'
          '<div style="display:flex;flex-wrap:wrap;align-items:baseline;gap:8px 14px;margin-top:4px"><b style="font-size:30px;line-height:36px;color:%s">Likely leak</b><span style="font-size:15px;font-weight:600">More water passed than its minutes allow</span></div>'
          '<div style="margin-top:14px">%s</div>'
          '<div class="g1" style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr) 300px;gap:24px;margin-top:18px;align-items:start">'
          '<div><b style="font-size:17px">Tank A emptied two days early</b><div class="lab" style="font-size:13px;margin:2px 0 8px">Since the June 24 fill its minutes allow 14.5 gal of stock; 20.4 gal was drawn. Tank A feeds both House A zones, so the tank tells the house, not the bed.</div>%s</div>'
          '<div><b style="font-size:17px">Bed 3\u2019s meter rose overnight</b><div class="lab" style="font-size:13px;margin:2px 0 8px">Thursday 11 pm to Friday 4 am, with no run in the 2 hours before and no rain. Water reached bed 3 from somewhere: a valve not closing, or a leak upstream.</div>%s</div>'
          '<div><b style="font-size:17px">The signs</b>%s%s%s%s'
          '<div style="display:flex;flex-direction:column;gap:8px;margin-top:14px">%s%s</div>'
          '<div class="lab" style="margin-top:10px">Until it\u2019s checked nothing is cut: the zone runs as approved. Not a leak teaches the line.</div></div>'
          '</div></div>' % (DRY, ladder(), tank_chart(), meter_chart(),
                            sign_row(False, 'More than its minutes allow', 'Tank A at 141%, line 125%'),
                            sign_row(False, 'Rise with no run', 'Bed 3 middle, +12 points'),
                            sign_row(True, 'Run with no rise', 'Every run rose its meters'),
                            sign_row(True, 'High current', 'None on this valve'),
                            key('Check it on the walk', ink=True, h=46, fs=15), key('Not a leak', h=46, fs=15)))
    # 3 how the line is set
    rules = [('More than its minutes allow', 'At each Dosatron fill: stock drawn ÷ the stock its zones\u2019 minutes should have drawn, from each bed\u2019s tape rate and the ratio.',
              'Line: 125%, or higher where a zone\u2019s fills scatter more (the middle of its fills + 3 × their usual spread). Learned from its own fills; until 6 fills, 150% and the card says estimated.'),
             ('Less than its minutes allow', 'The same sum the other way: a blocked line, a closed hand valve, a Dosatron that stalled.', 'Line: 75%, or lower where its fills scatter more. Asks for a check on the walk too.'),
             ('Rise with no run', 'A meter rising while its zone is off and no rain counted: a valve that doesn\u2019t close, or water from a leak nearby.', 'Line: 8 points of usable water or more within 6 hours, no run in the 2 hours before.'),
             ('Run with no rise', 'A run of 10 min or more with almost nothing under it on a meter that always rises: a break or a blockage before the bed.', 'Line: under a third of that meter\u2019s usual rise for that length of run, twice running.'),
             ('High current', 'Hydrawise\u2019s own alert: the clock found too much current on a valve wire and turned the zone off.', 'Not a leak, never a leak card: a To do to check the solenoid and wire.')]
    rr = ''.join('<div class="g1" style="display:grid;grid-template-columns:240px minmax(0,1.3fr) minmax(0,1fr);gap:16px;padding:12px 0;border-top:1px solid %s"><b style="font-size:15px">%s</b><span style="font-size:13.5px;line-height:19px;color:#36453d">%s</span><span style="font-size:13.5px;line-height:19px">%s</span></div>' % (PALE, a, b, c) for a, b, c in rules)
    how = card(title('What it watches, and where each line sits') +
               '<div class="lab" style="margin-top:4px">Every line sits above the model\u2019s own error for that zone: tape output changes with pressure and age, so a zone\u2019s usual spread is learned from its own record before anything is flagged. A bucket test or a flow meter narrows it.</div>'
               '<div class="g1 hidem" style="display:grid;grid-template-columns:240px minmax(0,1.3fr) minmax(0,1fr);gap:16px;margin-top:14px"><span class="kick">Sign</span><span class="kick">What it reads</span><span class="kick">Its line</span></div>' + rr)
    # 4 a leak open
    def tile(state, stc, stbg, inches, ap, foot):
        return ('<div class="card" style="padding:16px 18px;display:flex;flex-direction:column;gap:10px">'
                '<div style="display:flex;align-items:center;gap:8px"><b style="font-size:17px;flex:1">House A full size</b>%s</div>'
                '<div><div class="kick">Water in, this week</div><b style="font-size:24px;line-height:30px">%s</b></div>'
                '<div style="font-size:13px;line-height:18px"><b>Autopilot</b> · %s</div><div class="lab">%s</div></div>' % (chip(state, stbg, stc), inches, ap, foot))
    open_ = ('<div class="g1" style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px">%s%s%s</div>'
             % (tile('Leak open · bed 3', NEED, '#f6dccd', 'Not counted', 'not sized on this zone. It runs as approved, 14 min × 3 runs.', 'Found on the walk Monday 8:40 am: tape split, bed 3 middle. To do: mend it.'),
                tile('Fixed', IDEAL, GREENP, '0.31 in since 9:20 am', 'sizes it again from next Monday.', 'Fixed Monday 9:20 am. The tank\u2019s next fill shows whether the leak was all of it.'),
                tile('Ideal', IDEAL, GREENP, '1.10 in a week', 'No change needed · 14 min × 3 runs.', 'Tank A\u2019s fill on July 8 drew 101% of what its minutes allow.')))
    open_note = '<div class="lab" style="margin-top:10px">While a leak is open the zone\u2019s inches say so and are left out of the balance, its meters still show, and autopilot doesn\u2019t size it: it keeps running its approved schedule, as a week with no approval does.</div>'
    body = laptop(water_head('This week') +
                  sec('1', 'On Water', 'A suspected leak is a Needs you item; its action is a check on the walk.') + needs +
                  sec('2', 'The leak card', 'Pressed from Needs you or the zone. Each sign drawn with its scale; how sure, in three words.') + lc +
                  sec('3', 'How the line is set', 'Learned from his own record, so ordinary scatter never raises a card.') + how +
                  sec('4', 'While a leak is open, fixed, and after', 'The zone\u2019s card at each step.') + open_ + open_note +
                  '<div class="lab" style="margin-top:18px">Fills, levels and meter readings are samples on his farm. No clock has a flow meter today, so gallons are worked out from minutes and tape, never measured; the flow meter is on the round 22 board as a decision.</div>', 1700)
    return [('Leaks', board('Water, leaks: what is watched, the leak card, the line, a leak open', 1440, 1700, body))]
