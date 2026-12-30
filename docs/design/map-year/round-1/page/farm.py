"""The made-up farm's year for the drawing: farm.json and crates.json, read from the planner's own engine, packed small."""
import json, sys
NAMES = {'Tomato': 'Tomatoes', 'Tomato (Bush)': 'Bush tomatoes', 'Cherry tomato': 'Cherry tomatoes', 'Grape tomato': 'Grape tomatoes', 'Potato': 'Potatoes', 'Pepper': 'Peppers',
         'Asian eggplant': 'Eggplants', 'Eggplant': 'Eggplants', 'Radish': 'Radishes', 'Zinnia': 'Zinnias', 'Dahlia': 'Dahlias', 'Cucumber (trellised)': 'Cucumbers', 'Cucumber (Snack)': 'Snack cucumbers',
         'Raspberry (perennial stand)': 'Raspberries', 'Sunflower (single-stem)': 'Sunflowers', 'Shallot': 'Shallots', 'Anemone': 'Anemones', 'Snapdragon': 'Snapdragons', 'Scallion': 'Scallions', 'Pak Choi': 'Pak choi',
         'Carrot': 'Carrots', 'Beet': 'Beets', 'Strawflower': 'Strawflowers', 'Bean': 'Beans', 'Pea': 'Peas', 'Leek': 'Leeks', 'Onion': 'Onions', 'Turnip': 'Turnips', 'Bush bean': 'Bush beans', 'Blackberry': 'Blackberries', 'Pickling cucumber': 'Pickling cucumbers', 'Freesia': 'Freesias'}
farm, crates, keys = (json.load(open(f)) for f in sys.argv[1:4])
crops, seen = [], {}
def crop(n):
    n = NAMES.get(n) or NAMES.get(n.split(' (')[0], n.split(' (')[0])
    if n not in seen: seen[n] = len(crops); crops.append(n)
    return seen[n]
def planting(p, long):
    w = p.get('w') or {}
    first = p['p0'] if p['p0'] is not None else max(p['s'], p['e'] - 2)
    last = p['p1'] if p['p1'] is not None else p['e']
    long = long or 1
    return [crop(p['c']), p['s'], first, last, p['e'], *[round(v, 3) for v in (w.get('a0', 0) / long, min(1, w.get('a1', long) / long), w.get('x0', 0), w.get('x1', 1))]]
out = []
for g in farm['gardens']:
    G = {'n': g['name'], 'k': g['kind'], 'q': g['sheet'], 'b': []}
    if g['house']: G['h'] = 1
    if g['kind'] == 'beds':
        for b in g['beds']:
            G['b'].append({'n': b['n'] or b['called'], 'q': b['q'], 'l': int(b['level']), 'f': int(bool(b['flip'])), 'p': [planting(p, b['long']) for p in b['pl']]})
    elif g['kind'] == 'towers':   # each line of towers is one bar, a piece for every tower
        for at, x in enumerate(sorted({b['q'][0] for b in g['beds']})):
            line = sorted((b for b in g['beds'] if b['q'][0] == x), key=lambda b: b['q'][1])
            G['b'].append({'n': '', 'q': [g['sheet'][0] + 5 + at * 15.6, g['sheet'][1] + 5, 12.6, g['sheet'][3] - 10], 'l': 0, 'f': 0,
                           'p': [planting({**p, 'w': {'a0': i, 'a1': i + 1}}, len(line)) for i, b in enumerate(reversed(line)) for p in b['pl']]})
    else:                         # each crop's crates are one bar
        x, y, w, h = g['sheet']
        for i, (n, pl) in enumerate(sorted(crates['crates'])):
            wide, high = (w - 15) / 2, (h - 10 - 5 * 3.4) / 6
            G['b'].append({'n': NAMES.get(n, n.split(' (')[0]), 'q': [round(x + 5 + (i // 6) * (wide + 5), 1), round(y + 5 + (i % 6) * (high + 3.4), 1), round(wide, 1), round(high, 1)], 'l': 1, 'f': 0, 'p': [planting({**p, 'c': n}, 1) for p in pl]})
    out.append(G)
json.dump({'crops': crops, 'frost': [127, 290], **keys, 'gardens': out}, open('data.json', 'w'), ensure_ascii=False, separators=(',', ':'))
print(crops, sum(len(g['b']) for g in out if g['k'] == 'beds'))
