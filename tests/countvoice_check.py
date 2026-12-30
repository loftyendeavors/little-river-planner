"""The seed count by voice (#1262, js/countvoice.js): packets said to Scout with a stand-in for her voice and for the microphone, on the
made-up farm on a phone, and the same packets pressed. Both leave the same record.

usage: python3 -I countvoice_check.py <app-dir> [<folder for pictures> | '' [part ...]]
"""
import functools
import http.server
import json
import sys
import threading
from pathlib import Path

from playwright.sync_api import sync_playwright

APP, SHOTS, ONLY = Path(sys.argv[1]), Path(sys.argv[2]) if sys.argv[2:3] not in ([], ['']) else None, sys.argv[3:]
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
}"""
# The packets of the drawing, on varieties the made-up farm still sows, and no others: { name: key }
STOCK = """() => {
  const eng = LRFApp.state.engine, rows = LRFSeedLib.countList(eng, LRFApp.inventoryNow(), { today: LRFApp.today(), year: LRFApp.planYear() }).rows.filter(r => r.need && r.unit === 'seeds');
  const kinds = [...new Map(rows.map(r => [r.stockKey, r])).values()], [pink, red, two, star, ...rest] = kinds;
  const names = { pink: ['Pink Button', pink], red: ['Red Button', red], two: ['Cucumber Snack F1', two], star: ['Mellow Star', star] };
  const ops = Object.values(names).map(([name, r]) => { const before = LRFApp.state.plan.varieties.find(v => v.id === r.variety.id); return { kind: 'variety', before, after: { ...before, name } }; });
  const lots = [], lot = (id, r, more) => lots.push({ id, key: r.stockKey, name: '', unit: 'seeds', status: 'usable', usable: true, createdAt: '2026-11-0' + (lots.length + 1) + 'T12:00:00.000Z', updatedAt: '2026-11-01T12:00:00.000Z', ...more });
  lot('pink', pink, { quantity: 5600, packSize: 5600, packs: 1, purchaseWeightG: 28, packLabel: '1 oz', supplier: 'Johnny’s Selected Seeds' });
  lot('red', red, { quantity: 5600, packSize: 5600, packs: 1, supplier: 'Johnny’s Selected Seeds', year: 2026 });
  lot('two', two, { quantity: 100, packSize: 50, packs: 2, year: 2026 });
  lot('starj', star, { quantity: 250, packSize: 250, packs: 1, supplier: 'Johnny’s Selected Seeds', year: 2026 });
  lot('start', star, { quantity: 500, packSize: 100, packs: 5, supplier: 'Territorial Seed Company', year: 2026 });
  ops.push({ kind: 'inventory', before: LRFApp.state.plan.seedInventory || null, after: { ...LRFSeedLib.emptyInventory(), lots } });
  LRFApp.commit('the packets of the drawing', ops, { unchecked: true });
}"""
LIST = """() => { const l = LRFSeedLib.countList(LRFApp.state.engine, LRFApp.inventoryNow(), { today: LRFApp.today(), year: LRFApp.planYear() });
  return { counted: l.counted, rows: l.rows.map(r => ({ key: r.key, name: r.name, crop: r.crop.name, q: r.lot && r.lot.quantity, year: r.lot && r.lot.year, size: r.packet && r.packet.size, counted: r.counted, asksYear: r.asksYear, noYear: !!(r.mark && r.mark.noYear), toSow: r.toSow, short: r.short })) }; }"""


class Phone:
    def __init__(self, browser, quiet=False, size=(390, 844), phone=True, stock=STOCK):
        self.page = browser.new_page(viewport={'width': size[0], 'height': size[1]}, is_mobile=phone, has_touch=phone, timezone_id='America/New_York', reduced_motion='reduce', device_scale_factor=2 if SHOTS else 1)
        self.page.on('pageerror', lambda e: errors.append(str(e)))
        self.page.set_default_timeout(30000)     # the whole planner has to load first, on a machine that may be busy
        self.page.clock.set_fixed_time('2026-12-30T13:00:00Z')
        self.page.route(lambda u: not u.startswith('http://127.0.0.1'), lambda r: r.abort())
        self.page.goto(f'http://127.0.0.1:{server.server_port}/')
        self.page.wait_for_function('window.LRFApp?.state.ready')
        self.page.evaluate('Promise.race([LRFPanels.settled(), new Promise(r => setTimeout(r, 5000))])')
        self.page.wait_for_function('!LRFApp.stockBlock()')
        self.page.evaluate(STAND_IN, quiet)
        if stock:
            self.page.evaluate(stock)
        self.page.evaluate('LRFSeedCount.open()')
        self.page.wait_for_selector('#countPage [data-row]')
        self.page.set_default_timeout(8000)

    def row(self, key):
        return next((r for r in self.page.evaluate(LIST)['rows'] if r['key'] == key), None)

    def shot(self, name):
        if SHOTS:
            SHOTS.mkdir(parents=True, exist_ok=True)
            self.page.screenshot(path=str(SHOTS / f'{name}.png'))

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

    def talk(self, *lines):
        """Each thing said, and what she answers."""
        out = []
        for line in lines:
            self.say(line)
            out.append(self.says())
        return out

    def start(self):
        self.page.click('[data-hook="count-scout"]')
        return self.says()

    def asks(self):
        return self.page.locator('#pguide .sg-ask').inner_text()

    def kept(self):
        """What stands in the farm's stock: every lot, and every mark of this count, without the hour it was written."""
        return self.page.evaluate("""() => { const i = LRFApp.state.plan.seedInventory, key = new Map(i.lots.map(l => [l.id, l.key]));
          return { lots: i.lots.map(({ key, quantity, unit, packSize, packs, year, supplier, status, about }) => JSON.stringify([key, quantity, unit, packSize || 0, packs || 1, year || null, supplier || '', status, about || false])).sort(),
            marks: Object.values(i.counts || {}).flatMap(c => Object.entries(c.rows || c.marks || c)).map(([id, m]) => JSON.stringify([key.get(id) || id, m && m.was, Boolean(m && m.noYear)])).sort() }; }""")

    def steps(self):
        return self.page.evaluate('LRFApp.state.undo.length')

    def press(self, selector):
        self.page.click(selector)

    def outlined(self):
        return self.page.evaluate("[...document.querySelectorAll('#countPage [data-at]')].map(x => x.dataset.row)")

    def fits(self):
        """What of her bar and of the page stands wrong: a key under 44 px, anything off the side or cut, or the packet she asks about behind her bar."""
        return self.page.evaluate("""() => {
          const wrong = [], seen = el => el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden', box = el => el.getBoundingClientRect(), bar = document.getElementById('pguide');
          for (const b of document.querySelectorAll('#pguide button, #countPage .np-count-foot button')) if (seen(b)) {
            const r = box(b);
            if (r.height < 43.5 || r.width < 43.5) wrong.push(`${b.textContent.trim() || b.getAttribute('aria-label')} is ${Math.round(r.width)} by ${Math.round(r.height)}`);
            if (r.left < -0.5 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5) wrong.push(`${b.textContent.trim()} is off the screen`);
            if (b.textContent.trim() && b.scrollWidth > b.clientWidth + 1) wrong.push(`${b.textContent.trim()} is cut`);
          }
          if (document.documentElement.scrollWidth > innerWidth) wrong.push('the page scrolls sideways');
          const at = document.querySelector('#countPage [data-at]');
          if (at && seen(bar) && box(at).right > box(bar).left && box(at).top + 40 > box(bar).top) wrong.push('the packet is behind her bar');
          return wrong;
        }""")


# The rest of the made-up farm's seed is counted already, so that a count is through in a few packets.
FEW = """() => LRFApp.editStock('the rest', (lib, ctx) => LRFSeedLib.countList(LRFApp.state.engine, lib, { today: LRFApp.today(), year: LRFApp.planYear() }).rows
  .filter(r => !['pink', 'red', 'two', 'starj', 'start'].includes(r.key)).reduce((all, r) => r.lot ? LRFSeedLib.countLot(all, r.lot.id, { quantity: Number(r.lot.quantity), noYear: true }, ctx) : LRFSeedLib.countNone(all, r.key, ctx), lib), 'the rest')"""


# ── the checks ──
def one_record(chrome):
    phone, thumb = Phone(chrome), Phone(chrome)
    bare = phone.page.evaluate(LIST)['rows']
    new = next(r for r in bare if r['q'] is None and r['toSow'])
    first = phone.start()
    before = phone.steps()
    heard = phone.talk('Pink Button, a quarter, 2025', 'Red Button, none', 'Cucumber Snack, one full and a half', 'Mellow Star from Johnny’s, half')
    check('Each packet said is one step for Undo', phone.steps() == before + 4, phone.steps() - before)
    said, pressed = lambda key: f'[data-row="{key}"] [data-pics] [data-value="{{}}"]', thumb.press
    pressed(said('pink').format('0.25'))
    pressed('[data-row="pink"] [aria-label*="ear"] [data-value="2025"]')
    pressed(said('red').format('0'))
    pressed('[data-row="two"] [aria-label="Unopened packets"] [data-value="1"]')
    pressed(said('two').format('0.5'))
    pressed(said('starj').format('0.5'))
    check('She says each packet back with whether it is enough', heard[0].startswith('Pink Button, a quarter, twenty twenty-five.') and heard[1].startswith('Red Button, none.') and 'Cucumber Snack F1, seventy-five.' in heard[2] and 'Mellow Star, Johnny’s, half.' in heard[3], [first, heard])
    check('A packet said and the same packet pressed leave the same record', phone.kept() == thumb.kept(), [phone.kept(), thumb.kept()])
    heard = phone.talk(new['name'] + ', packet of 250, half, can’t tell')
    row = next(r for r in phone.page.evaluate(LIST)['rows'] if r['name'] == new['name'] and r['q'] is not None)
    check('A packet nobody had entered is entered with its size', [row['q'], row['size']] == [125, 250] and row['counted'] and row['noYear'], [heard, row])
    phone.page.close()
    thumb.page.close()


def unclear(chrome):
    phone = Phone(chrome)
    phone.start()
    before = phone.kept()
    heard = phone.talk('what time is it', 'half of them are for Tom', 'the phone is ringing')
    check('What she doesn’t understand changes nothing, and after the third time she waits', phone.kept() == before and 'didn’t get that' in heard[0] and 'I’ll wait' in heard[2] and phone.page.evaluate('_lines.at(-1).off'), heard)
    phone.press('#pguide .sg-ring')
    heard = ['', *phone.talk('Pink Button, almost full', 'two ounces', 'isn’t half', '9,000')]
    check('An amount that can’t be put down as it was said is asked for, and not rounded', phone.kept() == before and 'nearest quarter' in heard[1] and 'grams' in heard[2] and 'more than it came with' in heard[4], heard)
    heard = phone.talk('no', 'undo', 'Quicksilver, half', 'Quicksilver')
    check('A name that isn’t on the list is asked once more, and then left to the thumb', phone.kept() == before and 'Which packet' in heard[2] and 'by hand' in heard[3], heard)
    heard = phone.talk('Mellow Star, three quarters')
    check('Two packets of one variety are asked between, both outlined', phone.kept() == before and phone.asks() == 'Johnny’s or Territorial?' and set(phone.outlined()) == {'starj', 'start'}, [heard, phone.outlined()])
    phone.page.wait_for_timeout(650)
    phone.press('[data-hook="guide-yes"]')
    check('The packet that is pressed gets the amount that was said', phone.row('starj')['q'] == 187 and phone.row('start')['q'] == 500, phone.row('starj'))
    phone.page.close()


def put_right(chrome):
    phone = Phone(chrome)
    phone.start()
    before = phone.kept()
    heard = phone.talk('Red Button, a quarter', 'no, half')
    check('"No, half" puts the last packet right', phone.row('red')['q'] == 2800 and 'half' in heard[1].lower(), heard)
    heard = phone.talk('undo')
    check('"Undo" takes the packet back whole, and asks it again', phone.kept() == before and 'Taken back' in heard[0] and phone.outlined() == ['red'], [heard, phone.outlined()])
    heard = phone.talk('Red Button, a quarter', 'no, Pink Button')
    check('Another name after "no" is asked about before the last one is taken back', phone.row('red')['q'] == 1400 and 'take back' in heard[1].lower(), heard)
    heard = phone.talk('yes', 'half', '2025')
    check('It was the wrong packet: the first is as it was, and the second is counted', phone.row('red')['q'] == 5600 and not phone.row('red')['counted'] and phone.row('pink')['q'] == 2800 and phone.row('pink')['year'] == 2025, heard)
    phone.press('[data-row="red"] [data-pics] [data-value="0.5"]')
    heard = [phone.says()]
    phone.page.evaluate("LRFApp.editStock('elsewhere', (lib, ctx) => LRFSeedLib.countLot(lib, 'start', { year: 2025 }, ctx), 'x')")
    heard.append(phone.says())
    now = phone.kept()
    heard += phone.talk('undo')
    check('What was changed somewhere else since is not taken back', phone.kept() == now and 'no longer the last change' in heard[-1], heard)
    phone.page.close()


def the_packet_meant(chrome):
    """An amount, a year and a correction stay with the packet they were said of."""
    def stand(phone, *keys):
        return [[phone.row(k)['q'], phone.row(k)['year'], phone.row(k)['counted']] for k in keys]
    phone = Phone(chrome)
    phone.start()
    heard = phone.talk('Red Button, a quarter')
    phone.press('[data-row="pink"] [data-pics] [data-value="0.5"]')
    heard += [phone.says(), *phone.talk('2025', 'no, three quarters')]
    check('Of a packet pressed and its year said, "no, three quarters" puts that one right', stand(phone, 'red', 'pink') == [[1400, 2026, True], [4200, 2025, True]], [heard, stand(phone, 'red', 'pink')])
    phone.page.close()
    phone = Phone(chrome)
    phone.start()
    phone.press('[data-row="pink"] [data-pics] [data-value="0.5"]')
    heard = [phone.says(), *phone.talk('2025', 'no, three quarters')]
    check('The same where nothing was said before it', stand(phone, 'pink') == [[4200, 2025, True]], [heard, stand(phone, 'pink')])
    heard = phone.talk('no, 2024', 'no, none')
    check('"No, 2024" changes the year alone, and "no, none", which could be either packet, changes nothing', stand(phone, 'pink', 'red') == [[4200, 2024, True], [5600, 2026, False]], [heard, stand(phone, 'pink', 'red')])
    heard = phone.talk('Red Button, half', 'no, none')
    check('"No, none" to how many are unopened is said of that packet', stand(phone, 'red', 'two') == [[2800, 2026, True], [100, 2026, False]] and phone.asks() == 'The open one?', [heard, stand(phone, 'red', 'two')])
    heard = phone.talk('empty')
    check('An empty open packet with none unopened leaves none', stand(phone, 'two') == [[0, 2026, True]], heard)
    heard = phone.talk('Mellow Star from Johnny’s, half', 'no, Mellow Star from Territorial')
    check('The other supplier’s packet is another packet', 'take back' in heard[1].lower(), heard)
    heard = phone.talk('yes', 'two', 'half')
    check('It is counted in the place of the first', stand(phone, 'starj', 'start') == [[250, 2026, False], [250, 2026, True]], [heard, stand(phone, 'starj', 'start')])
    phone.page.close()
    phone = Phone(chrome)
    phone.start()
    heard = phone.talk('Mellow Star, half, 2025', 'Red Button')
    check('A name in the place of an answer takes nothing with it', stand(phone, 'red') == [[5600, 2026, False]], [heard, stand(phone, 'red')])
    heard = phone.talk('a quarter', 'what’s short', 'no', 'no, half', 'undo', 'one', 'almost empty', 'none')
    check('After "what’s short?" a "no" is said of the next packet, and an open packet nearly empty leaves the unopened one', stand(phone, 'red', 'two') == [[1400, 2026, True], [50, 2026, True]], [heard, stand(phone, 'red', 'two')])
    phone.page.close()
    phone = Phone(chrome)
    phone.page.evaluate(FEW)
    phone.start()
    heard = phone.talk('skip', 'skip', 'Mellow Star from Territorial, 175 seeds')
    said = phone.asks()
    heard += [said, *phone.talk('no, 1 full and a quarter')]
    check('"No, one full" where she asks for unopened ones is written on neither packet, and she says how to put the last one right', stand(phone, 'two', 'start') == [[100, 2026, False], [175, 2026, True]] and phone.asks() == said, [heard, stand(phone, 'two', 'start')])
    phone.page.close()
    phone = Phone(chrome)
    phone.start()
    heard = phone.talk('Pink Button, half', 'Pink Button, a quarter, 2025')
    again = stand(phone, 'pink')
    heard += phone.talk('no, Red Button', 'yes')
    check('A packet said again whole, where its year was asked, is taken, and taken back whole', again + stand(phone, 'pink') == [[1400, 2025, True], [2800, None, False]], [heard, again, stand(phone, 'pink')])
    heard = phone.talk('undo', 'undo', 'Pink Button, half', '2025', 'no, Red Button', 'yes')
    check('A packet and its year said after it are taken back together', stand(phone, 'pink') == [[5600, None, False]], [heard, stand(phone, 'pink')])
    heard = phone.talk('Cucumber Snack, one full')
    phone.press('[data-hook="guide-pause"]')
    phone.press('[data-row="red"] [data-pics] [data-value="0.5"]')
    phone.press('[data-hook="guide-go"]')
    heard += [phone.says(), *phone.talk('none')]
    check('A press on another packet while she waits leaves the open question as it was', stand(phone, 'red', 'two') == [[2800, 2026, True], [50, 2026, True]], [heard, stand(phone, 'red', 'two')])
    phone.page.close()
    phone = Phone(chrome)
    phone.start()
    heard = phone.talk('Pink Button, half, 2025', 'no, Mellow Star from Johnny’s')
    phone.press('[data-hook="guide-pause"]')
    phone.press('[data-row="red"] [data-pics] [data-value="0.25"]')
    phone.press('[data-hook="guide-go"]')
    heard += [phone.says(), *phone.talk('yes')]
    check('A yes to taking a packet back takes back no other one, pressed since', stand(phone, 'red', 'pink') == [[1400, 2026, True], [2800, 2025, True]], [heard, stand(phone, 'red', 'pink')])
    phone.page.close()
    phone = Phone(chrome)
    phone.start()
    phone.talk('Red Button')
    heard = phone.talk('a quarter', 'what time is it', 'Sorry, half')
    check('Once she has asked again, "sorry, half" is the answer to what she asked', stand(phone, 'red') == [[1400, 2026, True]], [heard, stand(phone, 'red')])
    phone.page.close()


def an_older_year(chrome):
    phone = Phone(chrome)
    phone.page.evaluate(FEW)
    phone.start()
    heard = phone.talk('Pink Button, half')
    first = phone.asks()
    heard += phone.talk('Red Button, half', 'Cucumber Snack, both unopened', 'Mellow Star from Johnny’s, full', 'Mellow Star from Territorial, none', 'none')
    check('A year asked right after its packet needs no name, and one asked later says whose it is', first == 'What year?' and phone.asks() == 'Pink Button, what year?' and 'Pink Button, what year?' in heard[-1], [first, phone.asks(), heard])
    phone.page.close()


def by_thumb(chrome):
    """The page and she follow each other."""
    phone = Phone(chrome)
    phone.start()
    phone.press('[data-row="red"] [data-pics] [data-value="0.5"]')
    heard = [phone.says()]
    check('A packet pressed while she listens is counted once, and she goes on from there', phone.row('red')['q'] == 2800 and phone.outlined() not in ([], ['red']), [heard, phone.outlined()])
    phone.talk('Red Button')
    phone.page.wait_for_timeout(650)                 # a key that has just changed its words takes no press meant for the last one
    phone.press('[data-hook="guide-yes"]')
    phone.page.wait_for_selector('.np-pad')
    quiet = phone.page.evaluate('[_lines.at(-1).off, getComputedStyle(document.getElementById("pguide")).visibility]')
    for c in '90':
        phone.press(f'.np-pad button:text-is("{c}")')
    phone.press('#countPage [data-look="go"]')
    heard = phone.says()
    check('Over the number pad she is quiet, and goes on once the figure is typed', quiet == [True, 'hidden'] and phone.row('red')['q'] == 90 and heard, [quiet, heard, phone.row('red')])
    new = next(r for r in phone.page.evaluate(LIST)['rows'] if r['q'] is None and r['toSow'])
    heard = phone.talk(new['name'] + ', half')
    phone.page.wait_for_timeout(650)
    phone.press('[data-hook="guide-yes"]')
    for c in '250':
        phone.press(f'.np-pad button:text-is("{c}")')
    phone.press('#countPage [data-look="go"]')
    heard.append(phone.says())
    row = next(r for r in phone.page.evaluate(LIST)['rows'] if r['name'] == new['name'])
    check('A full packet’s size that is typed goes with the amount that was said', [row['q'], row['size']] == [125, 250], [heard, row])
    phone.talk('Red Button, 75')
    phone.press('[data-hook="guide-pause"]')
    phone.press('[data-row="red"] .np-row-head >> nth=0')
    phone.press('[data-row="red"] .np-box')
    phone.press('#countPage [aria-label="Back to the list"]')
    check('Opening the number pad doesn’t end her wait', phone.page.evaluate('document.getElementById("pguide").dataset.mode') == 'paused')
    before = phone.kept()
    phone.page.evaluate("_lines.at(-1).on.heard('Pink Button, none', false)")
    check('While she waits nothing is heard', phone.kept() == before and phone.page.evaluate('_lines.at(-1).off'), phone.kept())
    phone.press('[data-hook="guide-go"]')
    phone.says()
    phone.press('#countPage [aria-label="Close"]')
    phone.page.wait_for_timeout(200)
    check('Closing the page lets the microphone go and takes her bar away', phone.page.evaluate('[LRFCountVoice.on(), _lines.at(-1).off, document.body.classList.contains("count-voice")]') == [False, True, False])
    phone.page.close()


def to_the_end(chrome):
    phone = Phone(chrome)
    phone.page.evaluate(FEW)
    heard = [phone.start(), *phone.talk('three quarters, 2025', 'skip', 'both unopened', 'full', 'what’s short')]
    check('Asked what is short in the middle, she says how much is counted and "so far"', 'so far' in heard[-1] and 'counted.' in heard[-1], heard)
    heard = phone.talk('no', 'one', 'half')
    rows = {r['key']: r for r in phone.page.evaluate(LIST)['rows']}
    check('A packet of five is asked how many are unopened, then the open one', rows['start']['q'] == 150 and rows['start']['counted'], [heard, rows['start']])
    heard += phone.talk('Red Button, full')
    all_in = phone.page.evaluate(LIST)
    check('The last packet ends the count, with what is short', all_in['counted'] == len(all_in['rows']) and 'That’s all of them.' in heard[-1] and 'short' in heard[-1], heard)
    phone.shot('end')
    phone.page.wait_for_timeout(650)                 # a key that has just changed its words takes no press meant for the last one
    phone.press('[data-hook="guide-yes"]')
    phone.page.wait_for_timeout(300)
    check('Her green key opens the order sheet, and she is gone', phone.page.evaluate('!LRFCountVoice.on() && document.getElementById("countPage").hidden'))
    phone.page.close()


def without_ears(chrome):
    phone = Phone(chrome, quiet=True, size=(360, 640))
    heard = [phone.start()]
    phone.press('[data-row="pink"] [data-pics] [data-value="0.5"]')
    heard.append(phone.says())
    check('With no signal and no speech on the phone she says so once, and keeps up with what is pressed',
          'can’t hear you' in heard[0] and 'can’t hear you' not in heard[1] and phone.page.evaluate('_lines.length') == 0 and phone.row('pink')['q'] == 2800, heard)
    phone.page.close()


def every_size(chrome):
    for size in ((320, 568), (360, 740), (390, 844), (740, 360), (820, 1180)):
        phone = Phone(chrome, size=size)
        wrong = phone.fits()
        phone.start()
        for line in ('', 'Mellow Star, half', 'Johnny’s', 'Pink Button, half', 'stop'):
            if line:
                phone.talk(line)
            wrong += [f'{line}: {x}' for x in phone.fits()]
            phone.shot(f'{size[0]}-{line[:6].strip()}')
        check(f'At {size[0]} by {size[1]} every key can be pressed and her packet is in sight', not wrong, wrong)
        phone.page.close()


def asked_first(chrome):
    """A phone where the microphone has never been allowed."""
    phone = Phone(chrome)
    phone.page.evaluate("LRFRiverBar.hearing = async () => 'ask'")
    phone.press('[data-hook="count-scout"]')
    phone.page.wait_for_timeout(200)
    ask = phone.asks()
    phone.press('[data-row="red"] [data-pics] [data-value="0.5"]')
    phone.page.wait_for_timeout(650)
    still = phone.asks()
    phone.press('[data-hook="guide-yes"]')
    heard = phone.says()
    check('A packet pressed while she asks for the microphone leaves that question open, and she goes on after it', ask == still and phone.row('red')['q'] == 2800 and phone.page.evaluate('_lines.length') == 1 and 'can’t hear' not in heard, [ask, still, heard])
    phone.page.close()


def not_for_everybody(chrome):
    phone = Phone(chrome)
    keys = phone.page.evaluate("""() => {
      const key = () => { LRFSeedCount.close(); LRFSeedCount.open(); return document.querySelectorAll('[data-hook="count-scout"]').length; }, was = LRFApp.crew;
      const own = key();
      LRFApp.crew = { line: () => null };
      const helper = key();
      LRFApp.crew = was;
      return [own, helper];
    }""")
    check('A helper’s phone has no key for her here', keys == [1, 0], keys)
    phone.page.close()


with sync_playwright() as pw:
    try:
        browser = pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        for part in (one_record, unclear, put_right, the_packet_meant, an_older_year, by_thumb, to_the_end, without_ears, every_size, asked_first, not_for_everybody):
            if ONLY and part.__name__ not in ONLY:
                continue
            try:
                part(browser)
            except Exception as err:      # one part that stops is told by name, and the others still run
                check(f'{part.__name__} runs to its end', False, str(err)[:900])
        check('No errors on the page', not errors, errors)
    finally:
        browser.close()
        server.shutdown()
print(json.dumps({'passed': len(passed), 'of': len(passed) + len(failed), 'failed': failed, 'details': details}, ensure_ascii=False, indent=None))
