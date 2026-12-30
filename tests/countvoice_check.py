"""The seed count by voice (#1262, js/countvoice.js): packets said to Scout with a stand-in for her voice and for the microphone, on the
made-up farm on a phone, and the same packets pressed. Both leave the same record.

usage: python3 -I countvoice_check.py <app-dir> [<folder for pictures>]
"""
import functools
import http.server
import json
import os
import sys
import threading
from pathlib import Path

from playwright.sync_api import sync_playwright

APP, SHOTS = Path(sys.argv[1]), Path(sys.argv[2]) if len(sys.argv) > 2 else None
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
  return { counted: l.counted, rows: l.rows.map(r => ({ key: r.key, name: r.name, crop: r.crop.name, q: r.lot && r.lot.quantity, year: r.lot && r.lot.year, about: r.lot && r.lot.about, counted: r.counted, asksYear: r.asksYear, noYear: !!(r.mark && r.mark.noYear), toSow: r.toSow, short: r.short })) }; }"""


class Phone:
    def __init__(self, browser, quiet=False, size=(390, 844), phone=True, stock=STOCK):
        self.page = browser.new_page(viewport={'width': size[0], 'height': size[1]}, is_mobile=phone, has_touch=phone, timezone_id='America/New_York', reduced_motion='reduce', device_scale_factor=2 if SHOTS else 1)
        self.page.on('pageerror', lambda e: errors.append(str(e)))
        self.page.set_default_timeout(5000)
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
