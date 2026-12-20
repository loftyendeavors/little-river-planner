"""Round 23's board: what keep it covers, the one choice, the clock page against Hunter's order, leaks, the walk's pictures,
the flow meter, and each mismatch with round 21 that was fixed."""
from kit import *

LEAK = '#d92d20'


def sec(n, t, sub, inner):
    return ('<section style="margin-top:28px"><div style="display:flex;align-items:baseline;gap:10px;flex-wrap:wrap;margin-bottom:12px"><span class="lab" style="font-weight:700">%d</span>'
            '<h2 style="margin:0;font-size:22px;line-height:28px">%s</h2><span class="lab" style="font-size:13px">%s</span></div>%s</section>' % (n, t, sub, inner))


def pic(src, alt):
    return '<img src="pictures/%s" alt="%s" style="display:block;width:100%%;border-radius:14px;background:#e6ece8">' % (src, alt)


def li(items):
    return '<ul style="margin:8px 0 0;padding-left:18px;font-size:14px;line-height:20px">%s</ul>' % ''.join('<li style="margin:4px 0">%s</li>' % i for i in items)


def boards():
    keep = card('<div style="display:flex;align-items:center;gap:14px;flex-wrap:wrap"><b style="font-size:24px;line-height:30px">Keep it?</b>'
                '<span style="font-size:15px">It covers the clock page after Hunter\u2019s order with no dial, the shorter leak card with Why, the pulsing leak marker on the map, '
                'the walk\u2019s shorter steps with photographic tomato and leak pictures, the flow-meter version, and the leak red in the style standard.</span></div>', pad='18px 22px',
                extra='box-shadow:0 0 0 2.5px %s' % INK)
    choice = card(title('One choice: a leak red joins the style standard') +
                  '<div class="g1" style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:20px;margin-top:12px">'
                  '<div style="padding:14px 16px;border-radius:16px;box-shadow:0 0 0 2.5px %s"><div style="display:flex;align-items:center;gap:10px"><i style="width:26px;height:26px;border-radius:13px;background:%s;box-shadow:0 0 0 2.5px #fff,0 0 0 4px rgba(217,45,32,.3)"></i><b style="font-size:17px">A · True red, only for leaks (recommended)</b></div>'
                  '<div style="font-size:14px;line-height:20px;margin-top:8px">#d92d20 with a white drop. On the map it sits on orange Needs you beds and beside red-orange numbers, and still reads as its own thing: a different red, a drop not a number, and the only mark in motion.</div></div>'
                  '<div style="padding:14px 16px;border-radius:16px;box-shadow:inset 0 0 0 1.5px #c3ccc2"><div style="display:flex;align-items:center;gap:10px"><i style="width:26px;height:26px;border-radius:13px;background:%s"></i><b style="font-size:17px">B · Needs you\u2019s red-orange</b></div>'
                  '<div style="font-size:14px;line-height:20px;margin-top:8px">#c2410c, no new colour. On the map it melts into the orange beds and the numbered badges; only the pulse tells it apart, and under reduce motion nothing does.</div></div></div>'
                  % (INK, LEAK, NEED), pad='18px 22px')
    hunter = ('<div class="g1" style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.3fr);gap:20px;align-items:start">%s%s</div>' % (
        card(title('How it follows the clock in the shed') + li([
            '<b>Home</b>: the clock\u2019s state in one word, what\u2019s next, and the clock-wide keys (Stop, Suspend, Resume). Hunter\u2019s Home has Zones, Settings, Status.',
            '<b>Zones</b>: every zone as a tile with its state, like Hunter\u2019s zone summary, all nine at once instead of six a page.',
            '<b>A zone</b>: name and number, <b>Run now</b> with its run time, Stop in its place while it runs, next run, water today, current, schedule. Hunter\u2019s zone screen in the same order.',
            '<b>Status</b>: connection, schedule, flow meter, alerts. Hunter\u2019s Settings live on the Clocks tab (stations and hard maximums), one link away.',
            'Hunter\u2019s plain action words kept: Run now, Stop, Suspend, Resume, Status. "Hunter HPC" named only as a fact.',
            'Not used: Hunter\u2019s logo, artwork, icons, screenshots or colour scheme. Hunter shows a scheduled zone in green and a running one in blue; here green means Ideal, so a zone that will run is white, a running one blue, a suspended one amber.',
            'Kept from round 22: read back before shown as done, the hard maximum on every run, an offline clock holding what waits, High current as a wiring To do, a test account sending nothing.']), pad='18px 22px'),
        card(title('The 24-hour dial: dropped') + '<div style="font-size:14px;line-height:20px;margin-top:8px">Beside a Hunter-like layout the dial said nothing at a glance that the zone tiles and the Next line don\u2019t: every run on these clocks starts at 6 am, 5 am or set times, so the arcs were one blue block. It took the most room on the page. A run in progress still shows its minutes-left bar on the Home card and on its tile.</div>'
             '<div style="margin-top:12px">%s</div>' % pic('r23-ba-clock.webp', 'The clock page in round 22 with its dial, and in round 23 with Home, Zones tiles and Status'), pad='18px 22px')))
    clock_phone = card(title('Phone first: Home, then a zone sheet') + '<div style="margin-top:12px">%s</div>' % pic('r23-ba-clock-phone.webp', 'The phone clock page before and after'), pad='18px 22px')
    leaks = ('<div class="g1" style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:20px;align-items:start">%s%s</div>' % (
        card(title('The leak card: verdict and one picture') + li([
            'Leads with <b>Likely leak</b>, where it is (bed 3, middle), Possible → Likely → Found as three small marks, one figure (141% of what its minutes allow) and one line.',
            'One picture: the fills against the line. The four signs, the meter chart and how each line is set sit behind <b>Why</b>, one line a sign.',
            'One dark key: Check it on the walk. Not a leak and Why stay white.']) + '<div style="margin-top:12px">%s</div>' % pic('r23-ba-leaks.webp', 'The leaks board before and after'), pad='18px 22px'),
        card(title('On the map: a slow red pulse') + li([
            'Possible is a red ring; Likely is solid and pulses, a soft ring growing and fading every 2 s; Found is solid with square corners and still.',
            'The only thing in motion on the map at rest. With reduce motion it stays solid red.',
            'No line. Pointing at it or pressing it opens the leak card in the corner, like every map item. Drawn on Water, PhoneWater and TheMap.']) +
             '<div style="margin-top:12px">%s</div><div style="margin-top:10px">%s</div>' % (pic('r23-ba-map.webp', 'Water map before and after'), pic('r23-ba-map-phone.webp', 'PhoneWater and TheMap with the marker')), pad='18px 22px')))
    walk = ('<div class="g1" style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:20px;align-items:start">%s%s</div>' % (
        card(title('The turgor pictures, at the crop balance tomato\u2019s level') +
             '<div style="font-size:14px;line-height:20px;margin-top:8px">The same full-size tomato as the Spindly to Bullish strip, Balanced, rendered with the plant kit in the same framing and light: firm all day, flagged at midday, still limp by evening. Wilting changes only angles and tint, so every leaf stays itself. They read at 64 px on the phone.</div>'
             '<div style="margin-top:12px">%s</div>' % pic('r23-turgor-strip.webp', 'The tomato firm, flagging and limp'), pad='18px 22px'),
        card(title('The leak pictures, rendered the same way') +
             '<div style="font-size:14px;line-height:20px;margin-top:8px">Tape split, fitting, emitter and header, each a patch of bed soil seen from a crouch, in the plant kit\u2019s light: lay-flat tape, a green lock fitting, a button emitter, the header with its red tape valves, wet soil and a puddle. They replace round 22\u2019s flat icons and the drawn photo.</div>'
             '<div style="margin-top:12px">%s</div>' % pic('r23-leak-kinds.webp', 'Rendered tape split, fitting, emitter and header leaks'), pad='18px 22px')))
    walk2 = card(title('The walk: shorter titles, fewer words') + li([
        'Any leaks in the drip? → <b>Any leaks?</b> · Where is the leak? → <b>Where?</b> · What kind of leak? → <b>What kind?</b> · At midday, how do the full-size plants hold up? → <b>How do they hold up?</b>',
        'Asked because: one line. Choices: No leak / Found one. The result card: Roots, not thirst, one chip, two lines, one key.']) +
        '<div style="margin-top:12px">%s</div>' % pic('r23-ba-walk.webp', 'The walk before and after'), pad='18px 22px')
    meter = card(title('No flow meter today; ready for one') + li([
        'Every clock and leak screen works without one: Status says "None · minutes, not gallons"; the leak card says % of what its minutes allow, worked out.',
        'Once a meter is fitted on a clock (the HC-075 on Greenhouse #2 first): Status says "HC-075 · measured"; a running zone shows gallons a minute; water today says 30.6 gal, measured; the leak card leads with gallons over its minutes, measured, on a bar a day.',
        'Shown as the "With a flow meter" moment on ClockPage, PhoneClockPage and Leaks.']), pad='18px 22px')
    mism = card(title('Matched to round 21', 'checked side by side with R21.dc.html') + li([
        'Zones as a 7-column table with capital headers → tiles like Every zone, one figure and one line each, with a Run button on every tile (Stop while it runs).',
        'Status as five capital-labelled rows → label left, figure right, as on the fill table; four rows.',
        'The leak ladder as three big coloured boxes → three small marks in a line.',
        'Sign marks in Needs you\u2019s red-orange, so they read as numbers → leak red and Ideal green.',
        'The walk\u2019s emoji drop on the bed grid → a drawn drop; the meter dot in water blue, not Needs you orange.',
        'Asked because in Too dry\u2019s pale orange → leak red for a leak, amber for the heat check.',
        'Open, fixed and after cards with a kick, a figure and three lines → one figure and one line.',
        'Round 22\u2019s long notes under cards repeating the rule → cut; the rule is in PRODUCT.md and on Why.',
        'Card radius 20 px, card titles 17 px, state words 30 px (25 on the phone), keys 44 px on the laptop and 48 px on the phone, chart figures 10 and 10.5 px on white chips, units on every figure: all as R21.']), pad='18px 22px')
    checks = card(title('Checks') + li([
        'shoot.py at 1440 and 390 on ClockPage, PhoneClockPage, Leaks, PhoneWalk, Water, PhoneWater, TheMap and R23: no findings. Every moment shot and looked at by eye.',
        'Turgor thumbnails checked at 64 and 84 px. Not checked on a real phone.']), pad='18px 22px')
    inner = ('<h1 style="margin:0;font-size:30px;line-height:36px;letter-spacing:-.02em">Water and crop steering, round 23</h1>'
             '<div class="lab" style="font-size:14px;margin-top:4px">Polish of round 22: simple, graphical and very easy to use. Saturday, December 19, 2026.</div>'
             '<div style="margin-top:18px">%s</div><div style="margin-top:16px">%s</div>' % (keep, choice)
             + sec(1, 'The clock page', 'Hunter\u2019s order, the planner\u2019s look', hunter + '<div style="margin-top:20px">%s</div>' % clock_phone)
             + sec(2, 'Leaks', 'the card and the map', leaks)
             + sec(3, 'The walk', 'pictures and words', walk + '<div style="margin-top:20px">%s</div>' % walk2)
             + sec(4, 'The flow meter', 'none installed yet', meter)
             + sec(5, 'Matched to round 21', 'each mismatch fixed', mism)
             + sec(6, 'Checks', '', checks))
    body = laptop(inner, 1400)
    return [('R23', board('Water and crop steering, round 23', 1440, 1400, body))]
