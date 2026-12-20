"""Round 23: the walk's leak check and midday check on the phone, shorter and with photographic pictures
(the turgor tomato from the crop balance strip; the leak kinds rendered in the same light)."""
from kit import *
import walk as W22

DROP = '<svg viewBox="0 0 12 14" width="14" height="16" aria-hidden="true"><path d="M6 0.6C6 0.6 1 6.4 1 9.2A5 5 0 0 0 11 9.2C11 6.4 6 0.6 6 0.6Z" fill="%s"></path></svg>'
LEAK, LEAKD, LEAKP = '#d92d20', '#b42318', '#fdecea'


def img(src, w, h, r=12, alt=''):
    return '<img src="pictures/%s" alt="%s" width="%d" height="%d" style="display:block;flex:none;width:%dpx;height:%dpx;object-fit:cover;border-radius:%dpx">' % (src, alt, w, h, w, h, r)


def stepcard(no, of, ttl, inner, why=None, bg=LEAKP):
    dots = ''.join('<i style="flex:1;height:5px;border-radius:3px;background:%s"></i>' % (INK if i < no else '#c9d3cd') for i in range(of))
    w = ('<div style="padding:10px 12px;border-radius:12px;background:%s;font-size:13px;line-height:18px">%s</div>' % (bg, why)) if why else ''
    return ('<div style="display:flex;gap:4px">%s</div>'
            '<div class="card" style="padding:16px 14px;border-radius:22px;display:flex;flex-direction:column;gap:12px">'
            '<div class="kick">House A · step %d of %d</div><b style="font-size:24px;line-height:29px;letter-spacing:-.01em">%s</b>%s%s</div>' % (dots, no, of, ttl, w, inner))


def choice(t, s='', on=False, pic=''):
    return ('<button style="display:flex;align-items:center;gap:12px;width:100%%;padding:%s;border-radius:16px;text-align:left;background:#fff;box-shadow:%s">%s'
            '<span style="flex:1;min-width:0"><b style="display:block;font-size:16px;line-height:20px">%s</b>%s</span></button>'
            % ('8px 12px 8px 8px' if pic else '13px 14px', '0 0 0 2.5px %s' % INK if on else 'inset 0 0 0 1.5px #c3ccc2', pic, t, '<span class="lab" style="font-size:13px">%s</span>' % s if s else ''))


def bedgrid(sel=(3, 'Middle'), meter=(3, 'Middle')):
    cols = ['Door', 'Middle', 'Back']
    out = '<div style="display:grid;grid-template-columns:62px minmax(0,1fr) minmax(0,1fr) minmax(0,1fr);gap:6px;align-items:center">'
    out += '<span></span>' + ''.join('<span class="kick" style="text-align:center">%s</span>' % c for c in cols)
    for b in (1, 2, 3, 4):
        out += '<span style="font-size:14px;font-weight:700">Bed %d</span>' % b
        for c in cols:
            on = (b, c) == sel
            inside = DROP % LEAK if on else ''
            if (b, c) == meter:
                inside += '<i style="position:absolute;right:6px;top:6px;width:8px;height:8px;border-radius:4px;background:%s"></i>' % BLUED
            out += ('<button style="position:relative;height:44px;border-radius:10px;display:flex;align-items:center;justify-content:center;background:%s;box-shadow:%s">%s</button>'
                    % (LEAKP if on else '#eef2ef', '0 0 0 2.5px %s' % INK if on else 'none', inside))
    out += ('</div><div class="lab" style="display:flex;align-items:center;gap:6px;margin-top:2px"><i style="width:8px;height:8px;border-radius:4px;background:%s"></i>the meter that rose · bed 1 is cherry</div>' % BLUED)
    return out


KINDS = [('tape', 'Tape split'), ('fitting', 'Fitting'), ('emitter', 'Emitter'), ('header', 'Header')]


def kind_tiles(sel='tape'):
    return '<div style="display:flex;flex-wrap:wrap;gap:10px">%s</div>' % ''.join(
        '<button style="width:calc(50%% - 5px);box-sizing:border-box;padding:6px 6px 9px;border-radius:16px;background:#fff;box-shadow:%s;display:flex;flex-direction:column;gap:7px">'
        '<img src="pictures/r23-leak-%s.webp" alt="%s" style="display:block;width:100%%;aspect-ratio:1;object-fit:cover;border-radius:11px"><b style="font-size:15px;text-align:center">%s</b></button>'
        % ('0 0 0 2.5px %s' % INK if k == sel else 'inset 0 0 0 1.5px #c3ccc2', k, 'A ' + t.lower() + ', spraying', t) for k, t in KINDS)


TURG = [('firm', 'Firm all day', 'Held out at 1 pm'), ('mid', 'Flagged, back by evening', 'Limp at 1 pm, firm by 7 pm'), ('limp', 'Still limp by evening', 'Not back by 7 pm')]


def turgor_choices(on=None, size=84):
    return ''.join(choice(t, s, on=(k == on), pic=img('r23-turgor-%s.webp' % k, size, size, 12, t)) for k, t, s in TURG)


M = [('ask', 'Leak check'), ('where', 'Where'), ('kind', 'What kind'), ('todo', 'To do'), ('fixed', 'Fixed'), ('probs', 'Anything new'), ('turgor', 'Midday'), ('roots', 'Limp + wet')]


def todo(done):
    head = '<div style="display:flex;align-items:center;gap:8px"><b style="font-size:17px;flex:1">To do</b>%s</div>' % (chip('Fixed', GREENP, IDEAL, IDEAL) if done else chip('Leak found', LEAKP, LEAKD, LEAK))
    row = ('<div style="display:flex;gap:12px;align-items:center">%s<span style="flex:1;min-width:0"><b style="display:block;font-size:16px;line-height:20px">Mend the tape</b>'
           '<span style="font-size:13px;line-height:18px">Bed 3, middle · tape split</span><span class="lab" style="display:block">Monday 8:40 am</span></span></div>' % img('r23-photo-tape.webp', 104, 74, 10, 'Photo from the walk: the split tape spraying'))
    if done:
        tail = ('<div style="padding:10px 12px;border-radius:12px;background:%s;font-size:13px;line-height:18px"><b style="color:%s">Fixed 9:20 am.</b> Its water counts again from now.</div>' % (GREENP, IDEAL))
    else:
        tail = '<div class="lab" style="font-size:13px">Until it\u2019s mended its water isn\u2019t counted. It runs as approved.</div>' + key('Mark fixed', ink=True, h=48, fs=16)
    return '<div class="card" style="padding:16px 14px;border-radius:22px;display:flex;flex-direction:column;gap:12px">%s%s%s</div>' % (head, row, tail)


def boards():
    P = {}
    why = '<b style="color:%s">Asked because</b> Tank A drew 141%% and bed 3\u2019s meter rose overnight.' % LEAKD
    P['ask'] = stepcard(2, 8, 'Any leaks?', '<div class="lab" style="font-size:13px">Beds 2 to 4 and the header by the door: wet mulch, a spray, a puddle.</div>'
                        + choice('No leak', 'The next fill decides') + choice('Found one', 'Where, what kind, a photo'), why)
    P['where'] = stepcard(2, 8, 'Where?', bedgrid() + key('Next · bed 3, middle', ink=True, h=48, fs=16))
    P['kind'] = stepcard(2, 8, 'What kind?', kind_tiles() + '<div style="display:flex;align-items:center;gap:12px">%s<span style="flex:1;min-width:0"><b style="display:block;font-size:14.5px">Photo added</b><span class="lab">Retake</span></span></div>'
                         % img('r23-photo-tape.webp', 84, 60, 10, 'Photo from the walk') + key('Add to To do', ink=True, h=48, fs=16))
    P['todo'] = todo(False)
    P['fixed'] = todo(True)
    groups = [('Pests', 'thrips, mites'), ('Leaves', 'spots, mildew'), ('Stem and fruit', 'end rot, cracks'), ('Drip and water', 'leak, dry spot')]
    gt = ''.join('<button style="width:calc(50%% - 5px);box-sizing:border-box;padding:12px;border-radius:16px;text-align:left;background:#fff;box-shadow:%s"><b style="display:block;font-size:15px">%s</b><span class="lab">%s</span></button>'
                 % ('0 0 0 2.5px %s' % INK if g == 'Drip and water' else 'inset 0 0 0 1.5px #c3ccc2', g, s) for g, s in groups)
    opts = ''.join(choice(t, s, on=(t == 'Leak')) for t, s in [('Leak', 'Where, what kind, a photo'), ('Dry spot', 'Not wetting'), ('Puddle', 'Standing after a run')])
    P['probs'] = stepcard(6, 8, 'Anything new?', '<div style="display:flex;flex-wrap:wrap;gap:10px">%s</div><div class="kick" style="margin-top:2px">Drip and water</div>%s' % (gt, opts))
    why2 = '<b style="color:%s">Asked because</b> the house hit 88 °F Saturday, and bed 2\u2019s meter disagrees with the balance.' % AMBER
    P['turgor'] = stepcard(4, 8, 'How do they hold up?', '<div class="lab" style="font-size:13px">Full size, the last three days. The top third, at 1 pm and 7 pm.</div>' + turgor_choices(), why2, '#fbf3e3')
    res = ('<div class="card land" style="padding:16px 14px;border-radius:22px;display:flex;flex-direction:column;gap:10px;box-shadow:0 0 0 2.5px %s">'
           '<div class="kick">What it means</div><b style="font-size:25px;line-height:30px;color:%s">Roots, not thirst</b>'
           '<div style="display:flex;gap:8px;flex-wrap:wrap">%s</div>'
           '<span style="font-size:14px;line-height:19px">Limp with wet ground: the roots aren\u2019t taking water up. More water makes it worse.</span>'
           '<span style="font-size:13px;line-height:18px;color:#36453d"><b style="color:%s">Less water, one reading</b> · skip a run while bed 2 stays Too wet.</span>'
           '%s</div>'
           % (INK, WET, chip('Bed 2 meter: Too wet', BWET, WET, WET), INK, key('Add a To do: look at the roots', ink=True, h=48, fs=15)))
    P['roots'] = stepcard(4, 8, 'How do they hold up?', turgor_choices('limp', 64)) + res
    parts = ''.join(moment(k, '<div style="display:flex;flex-direction:column;gap:12px">%s</div>' % P[k], i == 0) for i, (k, _) in enumerate(M))
    body = phonebox('<div style="display:flex;align-items:baseline;gap:10px"><h1 style="margin:0;font-size:28px;line-height:34px;font-weight:700;letter-spacing:-.02em">Walk</h1><span class="lab" style="font-size:13px">Monday, July 5 · 8:40 am</span></div>'
                    + moments_bar(True) + parts, 1100)
    return [('PhoneWalk', board('The walk on the phone: a leak check and the midday check', 390, 1100, body, M, phone=True))]
