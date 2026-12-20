"""Round 22's board: the two decisions, the walk rules, and what keep it covers."""
from kit import *
import clock


def hunter_mock():
    """Option A, drawn generically: a touchscreen's home keys and six zone tiles a page."""
    o = '<rect x="0" y="0" width="300" height="190" rx="14" fill="#1e2a33"></rect>'
    for i, t in enumerate(('Zones', 'Settings', 'Status')):
        o += '<rect x="%d" y="14" width="84" height="30" rx="8" fill="#33424d"></rect>' % (14 + i * 92)
        o += T(56 + i * 92, 34, t, 11, 700, '#e8eef2', 'middle')
    tiles = [('1', '#3a9a5b'), ('2', '#3a9a5b'), ('3', '#2f78c4'), ('4', '#3a9a5b'), ('5', '#56636d'), ('6', '#3a9a5b')]
    for i, (n, c) in enumerate(tiles):
        x, y = 14 + (i % 3) * 92, 56 + (i // 3) * 58
        o += '<rect x="%d" y="%d" width="84" height="50" rx="8" fill="%s"></rect>' % (x, y, c)
        o += T(x + 10, y + 20, 'Zone ' + n, 11, 700, '#fff')
        o += T(x + 10, y + 38, 'Running' if c == '#2f78c4' else 'Off' if c == '#56636d' else 'Scheduled', 10.5, 600, 'rgba(255,255,255,.85)')
    o += T(150, 182, 'Page 1 of 3', 10.5, 600, '#9fb0bc', 'middle')
    return svg(300, 190, o, 'Option A: a touchscreen look, three home keys and six zone tiles a page', width='300px', style='max-width:100%')


def ours_mock():
    S = clock.m_state('running')
    d = dial(S['runs'], S['now'], '14 min', BLUE, 'left', '', size=150, prog=(14, 15), labels=False)
    rows = ''.join('<div style="display:flex;justify-content:space-between;gap:8px;padding:5px 0;border-top:1px solid %s;font-size:12px"><b>%s</b><span style="color:%s;font-weight:700">%s</span></div>' % (PALE, n, c, st)
                   for n, st, c in [('4 · Side Glass', 'Ran 7:26 am', SOFT), ('5 · Front Glass', 'Running', BLUED), ('6 · Front Tomatoes', 'Ran 7:52 am', SOFT)])
    return ('<div style="width:300px;max-width:100%%;box-sizing:border-box;padding:10px 12px;border-radius:14px;background:#fff;box-shadow:inset 0 0 0 1.5px %s">'
            '<div style="display:flex;gap:10px;align-items:center"><div style="flex:none">%s</div><div style="flex:1;display:flex;flex-direction:column;gap:6px">%s%s%s</div></div>%s</div>'
            % (HAIR, d, key('Run a zone', h=30, pad=8, fs=12), key('Stop', ink=True, h=30, pad=8, fs=12), key('Suspend', h=30, pad=8, fs=12), rows))


def boards():
    sec = lambda n, t, s: '<div style="display:flex;align-items:baseline;gap:10px;margin:26px 0 12px;flex-wrap:wrap"><span class="kick">%s</span><b style="font-size:20px">%s</b><span class="lab">%s</span></div>' % (n, t, s)
    opt = lambda tag, ttl, pic, pros, rec: ('<div class="card" style="padding:18px 20px;display:flex;flex-direction:column;gap:12px;%s">'
                                           '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap"><b style="font-size:17px">%s</b>%s</div>%s<div style="font-size:13.5px;line-height:19px;color:#36453d">%s</div></div>'
                                           % ('box-shadow:0 0 0 2.5px %s' % INK if rec else '', tag + ' · ' + ttl, chip('Recommended', GREENP, GREEN, GREEN) if rec else '', pic, pros))
    d1 = ('<div class="g1" style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px;align-items:start">%s%s</div>'
          % (opt('A', 'Hunter\u2019s own look', hunter_mock(), 'The touchscreen copied: three home keys, six zone tiles a page in green and blue. Familiar at the shed. On 175\u2019s 9 zones (16 stations) it pages, and its colours clash with the module\u2019s, where blue means water and green means Ideal.', False),
             opt('B', 'Hunter\u2019s structure, the module\u2019s look', ours_mock(), 'The same words and actions as the touchscreen, Zones, Run, Stop, Suspend, Resume and Status, so what he does at the shed matches the phone. Every zone in one list, the day as a dial with its scale, colours from the style standard. Drawn on ClockPage and PhoneClockPage.', True)))
    rows = [('Greenhouse #2', 'House A, 2 valves', 'about 2.5 gpm, both House A zones', 'HC-075-FLOW (¾ in)', '1st', 'The crop that matters most; Tank A shares its two zones, so only a meter tells them apart. Measured gallons replace the worked-out rate and the March bucket test.'),
            ('175', '9 zones on 16 stations', 'each Front Field zone a few gpm; the orchard to be checked', 'HC-075-FLOW if every zone stays under 15 gpm; HC-100-FLOW (1 in) if the orchard runs more', '2nd', 'The most ground, and a split under mulch outdoors is the hardest to see.'),
            ('Bags clock', 'House B bags, planned', 'short runs of 3 min', 'HC-075-FLOW, fitted with the clock', 'with it', 'Bag runs pass little water; the ¾ in meter counts 0.1 gal a pulse, the 1 in only whole gallons.'),
            ('205', 'Berries and Hill Garden', 'small', 'HC-075-FLOW', 'last', 'The least at stake.')]
    tr = ''.join('<div class="g1" style="display:grid;grid-template-columns:130px 150px minmax(0,1fr) minmax(0,1.1fr) 60px minmax(0,1.5fr);gap:14px;padding:11px 0;border-top:1px solid %s;font-size:13.5px;line-height:19px">'
                 '<b>%s</b><span>%s</span><span>%s</span><b>%s</b><b style="color:%s">%s</b><span style="color:#36453d">%s</span></div>' % (PALE, a, b, c, d, GREEN, e, f) for a, b, c, d, e, f in rows)
    hdr = ('<div class="g1 hidem" style="display:grid;grid-template-columns:130px 150px minmax(0,1fr) minmax(0,1.1fr) 60px minmax(0,1.5fr);gap:14px;margin-top:12px">'
           + ''.join('<span class="kick">%s</span>' % t for t in ['Clock', 'Zones', 'Flow a zone', 'Meter', 'Order', 'Why']) + '</div>')
    facts = [('What Hydrawise adds', 'High flow and Low flow for a zone against its last run, by a % he sets; High flow leak when water flows with no zone on; a zone can be suspended on high flow; flow reported by zone. Flow is judged when a run ends, not during it.'),
             ('What the planner gains', 'Gallons for every run, so inches are measured, not worked out from tape. A leak shows within one run, not at the next tank fill, and the line can sit far tighter.'),
             ('Plan', 'Flow and current monitoring are in the free Home plan. The Home plan\u2019s limit of 3 clocks, not the meter, is what calls for Enthusiast when a fourth clock comes.'),
             ('Price and fitting', 'Hunter publishes no price (its page says ask a distributor); US dealers list the HC-075-FLOW at about $140 to $220. One per clock, on its supply before the valves, wired to the HPC with shielded 18 AWG wire up to 1,000 ft; a wireless kit where wire can\u2019t run. Rated 0.22 to 15 gpm for the ¾ in, 0.3 to 30 gpm for the 1 in.')]
    ft = ''.join('<div style="padding:12px 14px;border-radius:14px;background:#f4f7f5"><b style="font-size:14px">%s</b><div style="font-size:13px;line-height:18px;color:#36453d;margin-top:3px">%s</div></div>' % (a, b) for a, b in facts)
    d2 = card('<div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px"><b style="font-size:20px">Recommended: yes, one HC-075-FLOW on Greenhouse #2 first</b>%s</div>'
              '<div class="lab" style="margin-top:4px">Then 175, the bags clock as it goes in, 205 last. Without one, the leak card works from tanks and meters, days later and less sure.</div>' % chip('Recommended', GREENP, GREEN, GREEN)
              + hdr + tr + '<div class="g1" style="display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin-top:14px">%s</div>' % ft)
    # the walk rules
    tq = [('Firm all day', 'No reading of its own: it agrees with the balance.', 'No reading of its own.'),
          ('Flag at midday, back by evening', 'Usual on a hot day: No change. On a mild day, one reading toward more water.', 'Agrees: Water by today.'),
          ('Still limp by evening', 'Roots, not thirst: a To do to look at the roots, one reading toward less water. Never more water.', 'Thirst: Water today, as a one-off.')]
    trr = ''.join('<div class="g1" style="display:grid;grid-template-columns:240px minmax(0,1fr) minmax(0,1fr);gap:14px;padding:11px 0;border-top:1px solid %s;font-size:13.5px;line-height:19px"><b>%s</b><span>%s</span><span>%s</span></div>' % (PALE, a, b, c) for a, b, c in tq)
    walk = ('<div class="g1" style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.6fr);gap:16px;align-items:start">%s%s</div>' % (
        card(title('Any leaks in the drip?') + '<div style="font-size:13.5px;line-height:19px;margin-top:8px;display:flex;flex-direction:column;gap:8px">'
             '<span><b>Asked</b> always after a suspected leak, on that house, with the reason above it.</span><span><b>Otherwise</b> one press away in Anything new?, under Drip and water (leak, dry spot, puddle).</span>'
             '<span><b>Found</b> where on the bed grid, what kind (tape split, fitting, emitter, header), a photo, then a To do; Mark fixed is one press.</span>'
             '<span><b>While open</b> the zone\u2019s inches say so and leave the balance; autopilot doesn\u2019t size it, and it runs as approved.</span></div>'),
        card(title('At midday, how do the plants hold up?', 'one question a crop') + '<div style="font-size:13.5px;line-height:19px;margin-top:8px"><b>Asked</b> for a crop only when it can change the week: the house passed 85 °F in the last 3 days, a dry-back steer is on, the balance and a meter disagree by a band or more, or a leak or a run with no rise is open on its zone.</div>'
             '<div class="g1 hidem" style="display:grid;grid-template-columns:240px minmax(0,1fr) minmax(0,1fr);gap:14px;margin-top:12px"><span class="kick">Answer</span><span class="kick">Meter Ideal or wetter</span><span class="kick">Meter Getting dry or drier</span></div>' + trr
             + '<div class="lab" style="margin-top:8px">It counts on the water side the way the squeeze test does: where it and a meter agree, they overrule the balance for that week.</div>')))
    keep = ['The clock page, one per clock (ClockPage, PhoneClockPage): its day as a dial, the HPC\u2019s actions, Status, every zone in one list; your commands go straight to the clock and show as done only once read back; a run never past its hard maximum; an offline clock holds what waits; a test account sends nothing.',
            'The Clocks tab as its entry: Open the clock, with runs by hand and suspends moved onto the clock page (Clocks and PhoneClock change; before and after sent).',
            'Leak inference (Leaks): the four signs and High current kept apart, the lines learned from his record, Possible · Likely · Found, Needs you with Check it on the walk, a leak open, fixed and after.',
            'The walk\u2019s leak check and midday check (PhoneWalk), with the asking rules above.',
            'Decision 1: option B. Decision 2: the flow meter, as recommended.']
    kp = card(title('Keep it? covers') + '<ol style="margin:10px 0 0;padding-left:20px;font-size:14px;line-height:20px;display:flex;flex-direction:column;gap:6px">%s</ol>' % ''.join('<li>%s</li>' % k for k in keep))
    body = laptop('<div style="display:flex;flex-wrap:wrap;align-items:baseline;gap:10px 16px"><h1 style="margin:0;font-size:30px;line-height:36px;font-weight:700;letter-spacing:-.02em">Water and crop steering, round 22</h1><span class="lab" style="font-size:14px">The clock page, leaks, and two walk checks · Saturday, December 19, 2026</span></div>'
                  + sec('Decision 1', 'How close to Hunter\u2019s look', 'The touchscreen\u2019s structure is kept either way: Zones, Run, Stop, Suspend, Status.') + d1
                  + sec('Decision 2', 'A flow meter on the clocks', 'Checked at Hunter\u2019s and Hydrawise\u2019s own pages, Dec 19.') + d2
                  + sec('Rules', 'The two walk checks', 'Asked only where the answer changes the week or gives a job.') + walk
                  + sec('Keep', 'What keep it covers', '') + kp, 1500)
    return [('R22', board('Water and crop steering, round 22: decisions and what keep it covers', 1440, 1500, body))]
