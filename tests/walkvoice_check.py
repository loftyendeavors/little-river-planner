"""The farm walk by voice (#1217): Houses A and B walked by answering Scout, with a stand-in for her voice and for the microphone,
and by pressing. Both leave the same record. On the made-up farm, June 28, on a phone."""
import functools
import http.server
import json
import re
import sys
import threading
from pathlib import Path

from playwright.sync_api import sync_playwright

APP, SHOTS = Path(sys.argv[1]), Path(sys.argv[2]) if len(sys.argv) > 2 else None
A, B, DAY = 'g-house-a', 'g-house-b', '2027-06-28'
passed, failed, details, errors = [], [], [], []


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=str(APP)))
threading.Thread(target=server.serve_forever, daemon=True).start()


def check(label, ok, detail=None):
    (passed if ok else failed).append(label)
    if not ok:
        details.append({'check': label, 'saw': detail})


# Her voice says nothing and is done when the check says so; what the grower says is handed in. `quiet` is no signal and no speech on the phone.
STAND_IN = """quiet => {
  const s = { base: 'https://lrf-plan-sync.example.workers.dev', key: 'k' }, sync = LRFApp.sync();
  LRFApp.linkService = () => s;
  LRFApp.sync = () => ({ ...sync, riverEnabled: () => true });
  LRFRiverWalk.state = async () => 'unavailable';
  localStorage.setItem('lrf-scout-clips', 'yes');
  const film = window._film = [], lines = window._lines = [];
  const says = (s, text, done) => { const one = { text, stopped: false, done }; film.push(one); return () => { one.stopped = true; }; };
  window.LRFScoutVoice = {
    wake() {}, warm() {}, canHear: () => !quiet, say: says, record(s, texts) { window._recorded = texts; },
    sayParts: (s, parts, done) => says(s, parts.map(p => p.text).join(' '), done),
    hear(s, on) { const line = { on, off: false }; lines.push(line); queueMicrotask(on.began); return Object.assign(() => { if (!line.off) { line.off = true; on.ended(undefined, false); } }, { finish() {} }); }
  };
  if (quiet) LRFRiverWalk.canRecord = () => false;
  LRFClimateView.walkDays = () => null;
}"""
FOUND = """() => LRFApp.saveWaterFeed(LRFWalkLog.problem({}, 'g-house-a', '2027-06-21', { id: 'lm-1', code: 'leafMold', places: [{ bedId: 'house-a-3', spot: 'middle' }], severity: 'few', at: '2027-06-21T12:00:00.000Z' }), 'Leaf mold found last Monday')"""
# A tank that emptied faster than the runs drew, and a bed that stayed wet: a leak to look for, plants to look at at noon, and a meter to test by hand.
LEAKING = """() => {
  const at = (day, hour) => new Date(Date.UTC(2027, 4, day, hour)).toISOString(), gardenId = 'g-house-a', bedId = 'house-a-3';
  const east = { id: 'east', name: 'Full size', gardenId, beds: [bedId, 'house-a-2'], rate: 1 }, p = { id: 'p', gardenId, bedId, spot: 'middle', gateway: 'Barn', channel: 'soil_ch1', startAt: at(1, 6) }, reports = {};
  for (let day = 1; day <= 7; day++) {
    const id = 'fill' + day;
    reports[id] = { id, job: id, kind: 'refill', at: at(day, 9), entered: at(day, 9), tankId: 'd', gallons: 20, ratio: 50, remainder: day === 7 ? 18.59 : 19 };
    if (day < 7) reports['r' + day] = LRFWaterFeed.run(east, { id: 'r' + day, status: 'Completed', at: at(day, 12), entered: at(day, 13), elapsed: 50, planned: 50 });
  }
  const read = (id, day, hour, pctUsable) => ({ ...p, id, at: at(day, hour), kind: 'soilmoisture', pctUsable });
  LRFApp.saveWaterFeed({ zones: { east }, reports, fedBy: { ['garden:' + gardenId]: 'd' }, dosatrons: { d: { id: 'd', name: 'Tank', ratio: 50, tanks: { a: { gallons: 20 } } } }, probePlacements: { p },
    soil: Object.fromEntries([read('a', 8, 12, 50), read('b', 8, 17, 62), read('wet1', 10, 23, 103), read('wet2', 11, 23, 102), read('wet', 12, 23, 105)].map(x => [x.id, x])) }, 'A fill and the bed meter');
}"""
# A walk's record with the time of each answer and each find's own id left out: the two walks are made at different times.
RECORD = """day => Object.fromEntries(['g-house-a', 'g-house-b'].map(id => {
  const row = LRFWalkLog.walks(LRFApp.state.plan.lrfNext.waterFeed, id).find(w => w.date === day);
  const bare = x => Array.isArray(x) ? x.map(bare) : x && typeof x === 'object'
    ? Object.fromEntries(Object.entries(x).filter(([k]) => !['at', 'id', 'sentAt', 'savedAt'].includes(k)).sort(([a], [b]) => a < b ? -1 : 1).map(([k, v]) => [k === (x[k]?.id || 0) ? 'row' : k, bare(v)])) : x;
  const out = bare(row || {});
  out.jobsLeft = LRFWalkLog.tasks(LRFApp.state.plan.lrfNext.waterFeed).filter(t => t.gardenId === id && !t.done).map(t => t.text).sort();
  if (!row) return [id, {}];
  if (row?.problems) out.problems = Object.values(row.problems).map(bare).sort((a, b) => a.code < b.code ? -1 : 1);
  return [id, out];
}))"""

# The Monday after a week that was hot: last week's move is to be judged, the flowers are asked about, and a meter is tested by hand.
ASKED = """() => {
  const K = LRFWalkLog, F = LRFCore, W = LRFFarmWeek, eng = LRFApp.state.engine;
  let b = {};
  for (const o of F.units(eng, 'g-house-a', '2027-06-21').climate.occupants) {
    const crop = F.moveCropOf(eng, o);
    if (crop) b = K.plant(b, 'g-house-a', '2027-06-21', { plantingId: o.plantingId, varietyId: o.varietyId, headScale: crop === 'tomato' ? 1 : 0, at: '2027-06-21T12:00:00.000Z' });
  }
  b = LRFAdviceLog.intendWeek(b, 'g-house-a', '2027-06-21', { mode: 'lean', at: '2027-06-21T14:00:00.000Z', move: { kind: 'move', first: { id: 'drier', lever: 'water' }, lead: { crop: 'tomato', dir: 1 } } });
  const { weekOpts, walkAsks } = W;
  W.weekOpts = (...a) => ({ ...weekOpts(...a), houseAir: { 'g-house-a': { days: Array.from({ length: 7 }, (_, i) => ({ date: '2027-06-' + (22 + i), highF: 92 })) } } });
  W.walkAsks = (...a) => ({ ...walkAsks(...a), ...(a[1] === 'g-house-a' ? { soil: { bedId: 'house-a-3', spot: 'middle' } } : {}) });
  LRFApp.saveWaterFeed(b, 'Last Monday');
}"""

# Three problems of last Monday, one of them photographed and left without a name.
THREE = """() => {
  const add = (b, id, code, bedId, more) => LRFWalkLog.problem(b, 'g-house-a', '2027-06-21', { id, code, places: [{ bedId, spot: 'middle' }], severity: 'few', at: '2027-06-21T12:00:00.000Z', ...more });
  LRFApp.saveWaterFeed(add(add(add({}, 'mold', 'leafMold', 'house-a-3'), 'spots', 'septoria', 'house-a-4'), 'what', 'unknown', 'house-a-1', { photos: ['walk-1111'] }), 'Three finds last Monday');
}"""

# Scout has looked at the photos of the one without a name.
GUESSED = """() => {
  const at = '2027-06-28T12:00:00.000Z', names = ['leafMold', 'lateBlight'].map(code => ({ code, likely: 'less likely', why: 'Seen.' }));
  LRFApp.saveWaterFeed(LRFWalkLog.suggest(LRFApp.state.plan.lrfNext.waterFeed, 'g-house-a', '2027-06-21', { find: 'what', state: 'answered', askedAt: at, at, names, check: 'Look again.' }), 'Scout looked');
}"""
# Two samples are back from the lab: a leaf for its figures, and one for its name.
SAMPLES = """() => {
  const K = LRFWalkLog, at = '2027-06-21T12:00:00.000Z', find = (b, id, code, kind) => K.sample(K.problem(b, 'g-house-a', '2027-06-21', { id, code, places: [{ bedId: 'house-a-3', spot: 'middle' }], severity: 'few', at }), 'g-house-a', '2027-06-21', { find: id, kind, at });
  LRFApp.saveWaterFeed(find(find({}, 'leaf-1', 'kDef', 'tissue'), 'mold-1', 'leafMold', 'disease'), 'Two samples sent');
}"""


class Phone:
    def __init__(self, browser, day=DAY, before=FOUND, quiet=False, size=(390, 844)):
        self.day = day
        self.page = browser.new_page(viewport={'width': size[0], 'height': size[1]}, is_mobile=True, has_touch=True, timezone_id='America/New_York', reduced_motion='reduce')
        self.page.on('pageerror', lambda e: errors.append(str(e)))
        self.page.set_default_timeout(5000)
        self.page.clock.set_fixed_time(day + 'T13:00:00Z')
        self.page.goto(f'http://127.0.0.1:{server.server_port}/')
        self.page.wait_for_function('window.LRFApp?.state.ready')
        self.page.evaluate(STAND_IN, quiet)
        self.page.evaluate(before)
        self.page.evaluate('LRFWalkView.open()')
        self.walk = self.page.locator('[data-hook="walk"]')

    def at(self):
        page = self.walk.locator('.np-walk-page:not([data-gone])').last
        return page.get_attribute('data-page') or page.get_attribute('data-kind')

    def press(self, sel):
        self.page.wait_for_timeout(320)      # a page that has just come takes no press
        self.walk.locator(f'.np-walk-page:not([data-gone]) :is({sel})' if '>>' not in sel and ':text' not in sel else sel).first.click()

    def house(self, gid):
        self.press(f'[data-garden="{gid}"] [data-hook="walk-house"]')

    def says(self):
        """All she says until it is the grower's turn, or until she waits for a press."""
        self.page.wait_for_function('window._film.length && !window._film.at(-1).heard')
        return self.page.evaluate("""async () => {
          const all = [], soon = () => new Promise(r => setTimeout(r, 30));
          for (await soon(); _film.at(-1) && !_film.at(-1).heard; await soon()) { const one = _film.at(-1); one.heard = true; all.push(one.text); one.done(true); }
          return all.join(' / ');
        }""")

    def say(self, text):
        """The grower answers, once she listens."""
        self.page.wait_for_function('window._lines.length && !window._lines.at(-1).off')
        self.page.evaluate("text => { const l = _lines.at(-1); l.off = true; l.on.ended(undefined, true); l.on.heard(text, false); }", text)

    def start(self):
        self.press('[data-hook="walk-crest"]')
        return self.says()

    def bar(self):
        return self.page.locator('#pguide').inner_text()

    def record(self):
        return self.page.evaluate(RECORD, self.day)

    def ring(self):
        """A press on her: she stops talking, and listens."""
        self.page.evaluate("() => { _film.at(-1).heard = true; }")
        self.page.locator('#pguide .sg-ring').click()

    def fits(self):
        """Every key of the page and of her bar can be pressed: none under her bar, none off the screen."""
        return self.walk.evaluate("""d => { const bar = document.getElementById('pguide').getBoundingClientRect(), keys = [...d.querySelectorAll('.np-walk-keys button, .np-walk-top button, .np-scale button')].filter(k => k.offsetWidth);
          return keys.length > 2 && d.scrollWidth <= d.clientWidth + 1 && Math.abs(bar.bottom - innerHeight) < 1 && keys.every(k => { const r = k.getBoundingClientRect(); return r.top >= 0 && r.bottom <= bar.top + 1 && r.left >= -1 && r.right <= innerWidth + 1; }); }""")

    def talk(self, *lines):
        """Each thing said, and what she answers."""
        out = []
        for line in lines:
            self.say(line)
            out.append(self.says())
        return out

    def shot(self, name):
        if SHOTS:
            self.page.wait_for_timeout(300)
            self.page.screenshot(path=str(SHOTS / f'walkvoice-{name}.png'))


# June 28 in House A, said. What is not clear, what is taken back and what is put right leaves no trace in the record.
SAID_A = ['um the thing with the hose', 'balanced', 'no, lush', 'curled and pale', '12', '15', 'scratch that', '13', '15', 'balanced', 'what’s lush?', 'better',
          'septoria on bed 2 at the back, patches', 'thrips', 'a few', 'bed 3', 'the door', 'no, bed 4', 'nothing', 'beds one and two', 'yes', 'yes']
SAID_B = ['yes', 'balanced', 'lean', 'none', 'yes', 'no']


def word(v):
    return f'[data-word="{v}"]'


NEXT = '[data-hook="walk-next"]'


def spot(bed, part):
    return f'button[data-bed="{bed}"][data-spot="{part}"]'


# The same answers, pressed.
PRESSED_A = [word(1), NEXT, word('curl'), word('pale'), NEXT, 12, 13, 15, NEXT, word(0), NEXT, word('better'), NEXT,
             '[data-group="leaves"]', '[data-problem="septoria"]', NEXT, word('patches'), NEXT, spot('house-a-2', 'back'), NEXT,
             '[data-group="pests"]', '[data-problem="thrips"]', NEXT, word('few'), NEXT, spot('house-a-4', 'door'), NEXT, NEXT,
             '[data-hook="walk-lower-some"]', *[f'[data-hook="walk-lower-row"] >> nth={n}' for n in range(4)], NEXT, NEXT, NEXT]
PRESSED_B = [NEXT, word(0), NEXT, word(-1), NEXT, NEXT, NEXT]


def by_thumb(phone, steps):
    for step in steps:
        if isinstance(step, int):
            if not phone.walk.locator('.np-walk-field input').is_visible():
                phone.press('button:text-is("Type it")')
            phone.walk.locator('.np-walk-field input').fill(str(step))
            phone.press(NEXT)                # the size typed, and then its plant done
            step = NEXT
        if 'data-spot' in step:              # a finger also marks where in that part of the bed it came down; the keyboard, as a word said, marks the part
            phone.page.wait_for_timeout(320)
            phone.walk.locator(step).press('Enter')
        else:
            phone.press(step)
    phone.page.wait_for_timeout(100)


house_b = []                                 # what she says all through House B, when nothing was put right before it


def two_houses(chrome):
    said, pressed = Phone(chrome), Phone(chrome)
    said.house(A)
    first = said.start()
    heard = said.talk(*SAID_A, *SAID_B)
    house_b.extend(heard[len(SAID_A):])
    said.shot('end')
    pressed.house(A)
    by_thumb(pressed, PRESSED_A + PRESSED_B)
    a, b = said.record(), pressed.record()
    check('Houses A and B walked on June 28 by voice and by thumb leave the same record', a == b and len(a[A]['problems']) == 2 and 'finish' in a[A]['pages'] and 'finish' in a[B]['pages'], {'voice': a, 'thumb': b, 'heard': heard})
    check('She asks the first question at once, says each answer back in the next breath, and the whole house before it is saved',
          first.startswith('How do the full-size tomatoes look?') and heard[1].startswith('Balanced. ') and heard[2].startswith('Lush. ') and 'House A. The full-size tomatoes are lush, with curled tops and pale flowers, and the stem is thirteen.' in heard[-8]
          and 'septoria leaf spot in bed two' in heard[-8] and heard[-8].endswith('Shall I save it?'), heard)
    check('She stops at a word, and the bar is put away', said.page.locator('#pguide').is_hidden() and not said.page.evaluate("document.body.classList.contains('walk-voice')"))
    said.page.close()
    pressed.page.close()


def every_page(chrome):
    phone = Phone(chrome)
    left = phone.page.evaluate("LRFWalkView.names().filter(n => !LRFWalkTalk.PAGES.includes(n) || !LRFWalkVoice.PAGES.includes(n))")
    check('Every page of the walk has its spoken question, and takes a spoken answer', left == [], left)
    # what isn't clear changes nothing: asked again twice, shorter, and then she waits
    phone.house(A)
    phone.start()
    before, heard = phone.record(), phone.talk('the quick brown fox', 'yes and no', 'maybe tomorrow')
    check('What is not clear is asked again, and after three misses she waits; nothing is kept of it',
          heard[0].startswith('Sorry') and heard[1].startswith('Sorry') and 'I’ll wait' in heard[2] and phone.page.evaluate('_lines.at(-1).off') and phone.record() == before == {A: {}, B: {}}, heard)
    # a press at any point, and she goes on from the page it leads to
    phone.press(word(-2))
    phone.press(NEXT)
    mixed = phone.says()
    phone.ring()
    mixed += ' / ' + ' / '.join(phone.talk('go back', 'scratch that', 'lush', 'none', 'skip', 'balanced', 'gone', 'nothing'))
    # she waits when she is told to, whatever is pressed meanwhile, and goes on at the page that is open then
    phone.page.locator('[data-hook="guide-pause"]').click()
    films = phone.page.evaluate('_film.length')
    phone.press('[data-hook="walk-back"]')
    phone.page.wait_for_timeout(120)
    quiet = phone.page.evaluate('_film.length') == films
    phone.page.locator('[data-hook="guide-go"]').click()
    back = phone.says()
    check('Told to wait she says nothing, and Go on asks what the page then asks', quiet and back.startswith('Did you see anything new?') and phone.at() == 'new', [quiet, back])
    phone.talk('nothing')
    check('Voice and thumb take turns', phone.at() == 'lowered' and 'finish' not in phone.record()[A]['pages'], mixed)
    # she is stopped in the middle of saying the house back: a yes to what was not heard to its end saves nothing
    phone.say('yes')
    phone.page.wait_for_function("_film.at(-1).text.includes('No move')")
    phone.page.evaluate("_film.at(-1).done(true)")
    phone.page.wait_for_function("_film.at(-1).text.includes('Shall I save it')")
    phone.ring()
    phone.say('yes')
    early = phone.says()
    unsaved = 'finish' not in phone.record()[A]['pages']
    phone.say('yes')
    phone.says()
    check('Only a yes to what she has said to its end saves the house', unsaved and 'Shall I save it' in early and 'finish' in phone.record()[A]['pages'], early)
    phone.page.close()


def nothing_unsaid(chrome):
    """What was not said is not kept, and what was kept is not changed by words that mean something else."""
    phone = Phone(chrome, before=THREE)
    phone.house(A)
    phone.start()
    record = lambda: phone.record()[A]
    skipped = phone.talk('next')[0]
    check('"Next" does not keep the answer a page is drawn with', phone.at() == 'look:tomato' and 'needs an answer' in skipped and not record(), skipped)
    phone.talk('thrips in bed 2', 'lush', 'none', 'skip', 'balanced')
    heard = phone.talk('almost gone', 'gone', 'No, it’s worse')
    check('A problem that is almost gone is asked again, and "No, it’s worse" is said of the one that is asked about', 'Sorry' in heard[0] and heard[2].startswith('Worse. You had something unnamed'), heard)
    phone.press('button:text-is("Name it")')
    named = phone.says()
    guesses = Phone(chrome, before=f"() => {{ ({THREE})(); ({GUESSED})(); }}")
    guesses.press('[data-garden="g-house-a"] [data-hook="walk-name"]')
    asked = guesses.start()
    guesses.say('leaf mold')
    guesses.page.wait_for_timeout(300)
    taken = [x.get('namedBy') for x in guesses.page.evaluate("LRFWalkLog.walks(LRFApp.state.plan.lrfNext.waterFeed, 'g-house-a').flatMap(w => Object.values(w.problems || {}))") if x['code'] == 'leafMold']
    check('Scout’s guesses are asked about aloud, late blight with a word of the lab, and the one that is said is the name', 'Have a lab confirm' in asked and 'scout' in taken, [asked, taken])
    guesses.page.close()
    check('A problem said earlier is not given to last week’s photos as their name', named.startswith('What is it?') and phone.at().startswith('names:'), named)
    heard = phone.talk('leave it unknown', 'better', 'a few', 'south', 'Actually, I see aphids too, in bed 3', 'a few', 'south', 'nothing')
    finds = lambda: sorted((x['code'], [(s['bedId'], s['spot']) for s in x['places']]) for x in record()['problems'])
    two = [('aphids', [('house-a-3', 'door')]), ('thrips', [('house-a-2', 'door')])]
    check('A second problem is put down beside the first', finds() == two, [heard, record()])
    heard = phone.talk('No, the aphids are in bed 4')
    two[0] = ('aphids', [('house-a-4', 'door')])
    check('A problem named again with another bed is put right, and not in both beds', finds() == two, [heard, record()])
    heard = phone.talk('blisters', 'There’s gray mold too', 'the stems', 'a few', 'bed 1', 'south', 'a few', 'bed 1', 'south', 'nothing')
    two = sorted([*two, ('edema', [('house-a-1', 'door')]), ('grayMold', [('house-a-1', 'door')])])
    check('A second problem said while the first is being put down waits for it', finds() == two and phone.at() == 'lowered', [heard, record()])
    heard = phone.talk('whitefly in bed 1', 'a few', 'south', 'nothing')
    two = [*two, ('whitefly', [('house-a-1', 'door')])]
    check('A problem said after the problems’ page is put down at once, and the walk comes back', finds() == two and phone.at() == 'lowered', [heard, record()])
    phone.press(NEXT)
    phone.says()
    row = phone.talk('scratch that', 'next')[1]
    check('"Next" does not lower the rows', 'needs an answer' in row and phone.at() == 'lowered', row)
    phone.talk('yes')
    heard = phone.talk('cherries lean', 'none')
    check('A crop changed at the end brings the week’s move up again', 'No move' in heard[1] and heard[1].endswith('Shall I save it?'), heard)
    heard = phone.talk('yes', 'scratch that')
    check('A save that was taken back is said again, and waits for its own yes', heard[0].startswith('House A is done') and 'The cherries are lean' in heard[1] and heard[1].endswith('Shall I save it?') and 'finish' not in record()['pages'], heard)
    heard = phone.talk('yes', *SAID_B)
    check('House B is asked about whole after House A was put right', heard[1:] == house_b, [heard, house_b])
    phone.page.close()
    phone = Phone(chrome)
    phone.house(A)
    by_thumb(phone, [NEXT, NEXT, word('better'), NEXT, NEXT])
    heard = [phone.at(), phone.start(), *phone.talk('thrips in bed 2', 'a few', 'south', 'nothing')]
    check('A problem is put down as well where she came along after the problems’ page', heard[0] == 'lowered' and phone.at() == 'lowered' and [x['code'] for x in phone.record()[A]['problems']] == ['thrips'], heard)
    heard = phone.talk('thrips in bed 3, south, a few', 'nothing', 'No, the thrips are in bed 4')
    places = [(s['bedId'], s['spot']) for x in phone.record()[A]['problems'] for s in x['places']]
    check('Only the last place of a problem is put right', sorted(places) == [('house-a-2', 'door'), ('house-a-4', 'door')], [heard, places])
    heard = phone.talk('a leak in bed 3')
    check('Where no valve waters a bed she says so, and goes on', 'No valve waters these beds yet' in heard[0] and phone.at() == 'new', heard)
    phone.page.close()


def put_right(chrome):
    """A problem or a leak that is down already: said again it is moved, said beside another it is added, however it was put down."""
    def down(phone):
        row = phone.record()[A]
        leaks = phone.page.evaluate("day => LRFWalkLog.walks(LRFApp.state.plan.lrfNext.waterFeed, 'g-house-a').filter(w => w.date === day).flatMap(w => Object.values(w.leaks || {}))", phone.day)
        return sorted([(x['code'], s['bedId'][-1], s['spot']) for x in row.get('problems', []) for s in x['places']]
                      + [('leak', x['bedId'][-1], x['spot'], x['kind']) for x in leaks if x['result'] == 'found'])

    def walk(label, want, *said, thumb=None, then=(), before=FOUND, day=DAY):
        phone = Phone(chrome, before=before, day=day)
        phone.house(A)
        heard = [phone.start(), *phone.talk(*said)]
        for sel in thumb or ():
            phone.press(sel)
            if sel == NEXT:
                heard.append(phone.says())
        heard += phone.talk(*then)
        got = down(phone)
        check(label, got == sorted(want), [got, phone.at(), heard[-7:]])
        phone.page.close()
        return heard

    spot = lambda bed: f'button[data-bed="house-a-{bed}"][data-spot="door"]'
    new = ('lush', 'none', 'skip', 'balanced', 'better')
    walk('"Beds 3 and 4" put right are two beds, and not another problem', [('thrips', '3', 'door'), ('thrips', '4', 'door')], *new, 'thrips in bed 2, south, a few', 'No, the thrips are in beds 3 and 4')
    walk('"More" adds a place', [('thrips', '2', 'door'), ('thrips', '4', 'door')], *new, 'thrips in bed 2, south, a few', 'Actually, more thrips in bed 4', 'a few', 'south')
    walk('"Also in bed 4", with no name, adds a place', [('thrips', '2', 'door'), ('thrips', '4', 'door')], *new, 'thrips in bed 2, south, a few', 'Actually, they’re also in bed 4', 'south')
    walk('and so it does said twice', [('thrips', '2', 'door'), ('thrips', '4', 'door')], *new, 'thrips in bed 2, south, a few', 'I said, also in bed 4', 'south')
    walk('and said without "actually"', [('thrips', '2', 'door'), ('thrips', '4', 'door')], *new, 'thrips in bed 2, south, a few', 'also in bed 4', 'south')
    walk('"No, bed too" is bed 2', [('thrips', '2', 'door')], *new, 'thrips in bed 3, south, a few', 'No, bed too')
    walk('A problem said early is put right before it is put down', [('thrips', '3', 'door')], 'lush', 'I see thrips in bed 2, south, a few', 'No, the thrips are in bed 3', *new[1:])
    walk('and with the bed alone', [('thrips', '4', 'door')], 'lush', 'I see thrips in bed 2, south, a few', 'No, bed 3', 'No, bed 4', *new[1:])
    walk('and by its name', [('aphids', '2', 'door')], 'lush', 'I see thrips in bed 2, south, a few', 'No, aphids', *new[1:])
    walk('and stands in two beds where that was said', [('thrips', '2', 'door'), ('thrips', '3', 'door')], 'lush', 'I see thrips in bed 2, south, a few', 'also in bed 3, south', *new[1:])
    rows = walk('"No, they’re in bed 4" after the problems’ page is no row lowered', [('thrips', '2', 'door')], *new, 'thrips in bed 2, south, a few', 'nothing', 'No, they’re in bed 4')
    check('and is asked again', rows[-1].startswith('Sorry'), rows[-1])
    walk('"Everywhere" is all of the bed that was named, as the answer to how much', [('thrips', '2', spot) for spot in ('door', 'middle', 'back')], *new, 'thrips in bed 2', 'everywhere')
    walk('and as the answer to which end', [('thrips', '2', spot) for spot in ('door', 'middle', 'back')], *new, 'thrips in bed 2', 'a few', 'all over')
    walk('and so is "everywhere but the south end"', [('thrips', '2', 'middle'), ('thrips', '2', 'back')], *new, 'thrips in bed 2', 'a few', 'everywhere but the south end')
    walk('A bed that is too dry is not one more place', [('thrips', '2', 'door')], *new, 'thrips in bed 2, south, a few', 'the south end of bed 4 is too dry')
    walk('nor with "actually" before it', [('thrips', '2', 'door')], *new, 'thrips in bed 2, south, a few', 'Actually, the south end of bed 4 is too dry')
    walk('"I also found some in bed 4" adds a place', [('thrips', '2', 'door'), ('thrips', '4', 'door')], *new, 'thrips in bed 2, south, a few', 'Actually, I also found some in bed 4', 'south')
    walk('A crop’s word put right leaves the problem that is down where it is', [('thrips', '2', 'door')], *new, 'thrips in bed 2, south, a few', 'Actually, the cherries are lush', 'none', 'nothing')
    looks = walk('A crop’s word put right leaves the problem that waits where it is', [('thrips', '2', 'door')], *new[:3], 'I see thrips in bed 2, south, a few', 'Actually, the cherries are lush', 'none', 'better')
    check('and is taken', any(x.startswith('Lush.') for x in looks[4:]), looks)
    walk('and before its place is whole as well', [('thrips', '2', 'door'), ('thrips', '4', 'door')], *new, 'thrips in bed 2', 'a few', 'also in bed 4', 'south')
    walk('A problem moved twice stands only where it was said last', [('aphids', '2', 'door')], *new, 'aphids in bed 3, south, a few', 'nothing', 'No, the aphids are in bed 4', 'No, the aphids are in bed 2')
    walk('and with the bed alone as well', [('aphids', '1', 'door')], *new, 'aphids in bed 3, south, a few', 'nothing', 'No, the aphids are in bed 4', 'No, bed 2', 'No, bed 1')
    walk('A place is put right after a crop was looked at again', [('aphids', '4', 'door')], *new, 'aphids in bed 3, south, a few', 'nothing', 'yes', 'cherries lean', 'none', 'No, the aphids are in bed 4')
    walk('A problem placed by thumb stands beside the next one said', [('aphids', '2', 'door'), ('thrips', '3', 'door')], *new, 'thrips', 'a few', thumb=[spot(3), NEXT], then=['Actually, I see aphids too, in bed 2', 'a few', 'south'])
    walk('A problem placed by thumb is put right by its name', [('aphids', '4', 'door')], *new, 'aphids', 'a few', thumb=[spot(3), NEXT], then=['nothing', 'No, the aphids are in bed 4'])
    several = walk('With several places and none of them said, all stand, and she says so', [('aphids', '1', 'door'), ('aphids', '3', 'door'), ('aphids', '4', 'door')], *new, 'aphids', 'a few', thumb=[spot(1), spot(3), NEXT],
                   then=['nothing', 'No, the aphids are in bed 4', 'a few', 'south'])
    check('What stands beside a place put right is said', any('stands as well' in x for x in several), several[-3:])
    walk('A problem saved before is put right while another is being put down, and both are kept', [('aphids', '1', 'door'), ('thrips', '4', 'door')], *new, 'thrips in bed 2, south, a few', 'aphids', 'No, the thrips are in bed 4', 'a few', 'bed 1, south')
    wet = {'before': LEAKING, 'day': '2027-05-13'}
    first = ('lush', 'none', 'skip', 'balanced')
    leak = ('leak', '3', 'door', 'tape')
    walk('A leak put down with the problems is put right', [leak], *first, 'no leak', 'firm', 'dry', 'there’s a leak in bed 2, south', 'the tape', 'No, bed 3', **wet)
    walk('and its kind as well', [('leak', '2', 'door', 'fitting')], *first, 'no leak', 'firm', 'dry', 'there’s a leak in bed 2, south', 'the tape', 'No, a fitting', **wet)
    walk('A leak named again later is moved, and does not stand twice', [leak], *first, 'a leak in bed 2, south, the tape', 'firm', 'No, the leak is in bed 3', **wet)
    walk('One more leak is another one', [('leak', '2', 'door', 'tape'), leak], *first, 'a leak in bed 2, south, the tape', 'firm', 'Actually, one more leak in bed 3', 'south', 'the tape', **wet)
    walk('A leak moved twice stands only where it was said last', [('leak', '3', 'middle', 'tape')], *first, 'a leak in bed 2, south, the tape', 'firm', 'No, the leak is in bed 3', 'No, the leak is in the middle', **wet)
    walk('The kind of a leak is put right later', [('leak', '2', 'door', 'fitting')], *first, 'a leak in bed 2, south, the tape', 'firm', 'No, the leak in bed 2 is a fitting', **wet)
    walk('and without its bed', [('leak', '2', 'door', 'fitting')], *first, 'a leak in bed 2, south, the tape', 'firm', 'No, the leak is a fitting', **wet)
    walk('and without a "no"', [('leak', '2', 'door', 'fitting')], *first, 'a leak in bed 2, south, the tape', 'the leak is a fitting', 'firm', **wet)
    walk('A leaking emitter is another leak', [('leak', '2', 'door', 'tape'), ('leak', '3', 'door', 'emitter')], *first, 'a leak in bed 2, south, the tape', 'firm', 'a leaking emitter', 'bed 3, south', 'an emitter', **wet)
    walk('A leak moved twice before the problems’ page stands once', [('leak', '3', 'back', 'tape')], *first, 'a leak in bed 2, south, the tape', 'firm', 'dry', 'No, the leak is in bed 3', 'No, the leak is in the north', **wet)
    walk('A leak that was moved can be moved again, and taken back whole', [('leak', '2', 'door', 'tape')], *first, 'a leak in bed 2, south, the tape', 'firm', 'No, the leak is in bed 3', 'No, the leak is in the middle', 'scratch that', 'scratch that', **wet)
    walk('A leak in two beds is asked about', [leak], *first, 'no leak', 'firm', 'dry', 'a leak in beds 2 and 3, south', 'bed 3', 'the tape', **wet)


def by_thumb_beside_her(chrome):
    phone = Phone(chrome)
    phone.house(A)
    phone.start()
    phone.talk('lush', 'none', '12', '13')
    phone.press(NEXT)                        # the third stem, by thumb
    middle = phone.says()
    check('The third stem pressed by thumb is said back, and she goes on', middle.startswith('The middle one is'), middle)
    phone.page.close()


def small_and_quiet(chrome):
    phone = Phone(chrome, quiet=True, size=(360, 640))
    phone.house(A)
    said = [phone.start()]
    fits = [phone.fits()]
    for step in (word(1), NEXT, word('curl'), NEXT):
        phone.press(step)
        if step == NEXT:
            said.append(phone.says())
            fits.append(phone.fits())
    phone.shot('small')
    check('With no signal and no speech on the phone she says so once, goes on asking, and the answers are pressed',
          'press the answers' in said[0] and 'How do the full-size tomatoes look?' in said[0] and all('press the answers' not in x for x in said[1:]) and 'three stems' in said[2]
          and phone.page.evaluate('_lines.length') == 0 and phone.record()[A]['plants'], said)
    check('At 360 by 640 no key stands under her bar', all(fits), fits)
    phone.page.close()


def the_rest(chrome):
    """The pages a plain Monday doesn't have."""
    phone = Phone(chrome, before=ASKED)
    phone.house(A)
    heard = [phone.start(), *phone.talk('lush', 'skip', 'balanced', 'dry', 'nothing', 'yes', 'partly', 'setting', 'other ways', 'fewer leaves', 'add a job', 'fix the door latch', 'yes', 'yes')]
    kept = phone.record()[A]
    check('The soil, last week’s move, the flowers, another way and a job of the grower’s own are answered by voice',
          [r['feel'] for r in kept['soil'].values()] == ['dry'] and kept['picks']['worked']['answer'] == 'partly' and [r['answer'] for r in kept['set'].values()] == ['setting']
          and 'fewer leaves' in heard[10].lower() and 'Fix the door latch' in kept['jobsLeft'] and 'finish' in kept['pages'], [heard, kept])
    phone.page.close()
    phone = Phone(chrome, day='2027-05-13', before=LEAKING)
    phone.house(A)
    heard = [phone.start(), *phone.talk('lush', 'none', 'Actually, I see aphids', 'skip', 'balanced', 'No, aphids here', 'a leak in bed 2 by the door, the tape', 'no, bed 3', 'Actually, I see mites in bed 2', 'Actually, there’s another leak in bed 2', 'flagged')]
    kept = phone.record()[A]
    check('A problem said after "actually" or "no" leaves the answer before it as it was, and comes up where problems are put down',
          {r['headScale'] for r in kept['plants'].values()} == {0, 1} and 'aphids' in heard[-1].lower() and not any('undefined' in x for x in heard), [heard, kept])
    check('A leak is put down with its bed, its end and its kind, and put right; the plants at noon are answered',
          [(r['bedId'], r['spot'], r['kind']) for r in kept['leaks'].values() if r['result'] == 'found'] == [('house-a-3', 'door', 'tape')] and [r['answer'] for r in kept['turgor'].values()] == ['flagged'], [heard, kept])
    phone.page.close()
    phone = Phone(chrome, day='2027-07-01', before=SAMPLES)
    phone.press('[data-hook="walk-lab"] >> nth=0')
    heard = [phone.start(), *phone.talk('low')]
    phone.press('[data-hook="walk-lab"] >> nth=1')
    heard += [phone.says(), *phone.talk('septoria')]
    kept = phone.page.evaluate("LRFWalkLog.walks(LRFApp.state.plan.lrfNext.waterFeed, 'g-house-a').flatMap(w => Object.values(w.samples || {}).map(s => [s.kind, Boolean(s.answer || s.testId)]))")
    named = phone.page.evaluate("Object.values(LRFWalkLog.walks(LRFApp.state.plan.lrfNext.waterFeed, 'g-house-a')[0].problems).map(p => p.code)")
    check('The lab’s two answers are said', sorted(kept) == [['disease', True], ['tissue', True]] and 'septoria' in named, [heard, kept, named])
    phone.page.close()


with sync_playwright() as pw:
    try:
        browser = pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        for part in (two_houses, every_page, nothing_unsaid, put_right, by_thumb_beside_her, small_and_quiet, the_rest):
            try:
                part(browser)
            except Exception as err:      # one part that stops is told by name, and the others still run
                check(f'{part.__name__} runs to its end', False, str(err)[:900])
        check('No errors on the page', not errors, errors)
    finally:
        browser.close()
        server.shutdown()
print(json.dumps({'passed': len(passed), 'of': len(passed) + len(failed), 'failed': failed, 'details': details}, ensure_ascii=False, indent=None))
