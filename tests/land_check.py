"""The land chart (js/landchart.js): what is drawn says what the figures say, at a laptop's width and a phone's.

usage: python3 -I land_check.py <app-dir>
"""
import functools, http.server, json, os, sys, threading
from playwright.sync_api import sync_playwright

results, failed, errors = [], [], []
def check(name, ok, detail=None):
    results.append({"name": name, "ok": bool(ok), **({"detail": detail} if detail is not None and not ok else {})})
    if not ok: failed.append(name)
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=sys.argv[1]))
threading.Thread(target=server.serve_forever, daemon=True).start()

# a night of two houses and outside, an hour at a time: sharp turns, outside silent for three hours, three marks within an hour of each other
DRAW = """wide => {
  const out = [45, 43, 43, 42, 39, 36, 39, 39, null, null, null, 36, 36, 36, 35, 34, 38], house = [55, 52, 50, 51, 50, 52, 51, 52, 51, 52, 52, 52, 52, 52, 52, 52, 52];
  const hours = out.map((v, i) => 17 + i), points = list => list.map((v, i) => [17 + i, v]);
  const el = LRFParts.land({ label: 'A night', from: 16.2, to: 33.8, low: 27, at: [31.5, 32.5], sheets: [{ points: points(house) }, { points: points(out) }], scale: [[32, '32°'], [50, '50°']],
    pins: [{ x: 32, sheet: 1, name: 'Outside', figure: '34°', look: 'strong' }, { x: 32, name: 'House', figure: '52°' }, { x: 33, name: 'At the end', figure: '52°' }, { x: 26, sheet: 1, name: 'Silent', figure: '37°', look: 'strong' }],
    places: hours.map(x => [x, `${x} h`]), rows: [{ sheet: 0, name: 'House', cells: points(house).map(([x, v]) => [x, `${v}°`]) }, { sheet: 1, name: 'Outside', cells: points(out).filter(p => p[1] != null).map(([x, v]) => [x, `${v}°`]) }] });
  const host = document.createElement('div'); host.className = 'np'; host.style.cssText = `position: fixed; z-index: 99; left: 0; top: 0; width: ${wide}px`;
  document.getElementById('landTry')?.remove(); host.id = 'landTry'; host.append(el); document.body.append(host);
}"""
READ = """() => {
  const host = document.getElementById('landTry'), box = e => e.getBoundingClientRect(), view = box(host.querySelector('.np-land-view')), seen = e => getComputedStyle(e).visibility === 'visible';
  const edges = [...host.querySelectorAll('.np-land-view g[data-tone]')].map(g => [...g.querySelectorAll('.np-land-edge')].map(p => Array.from({ length: 1501 }, (_, i) => p.getPointAtLength(p.getTotalLength() * i / 1500)).map(q => [q.x, q.y])));
  const cells = [...host.querySelectorAll('.np-land-row')].map(r => [...r.querySelectorAll('[data-x]')].filter(seen).map(c => { const b = box(c); return { x: +c.dataset.x, left: b.left, right: b.right, off: (b.left + b.right) / 2 - view.left - (c.dataset.x - 16.2) / 17.6 * view.width }; }));
  const pins = [...host.querySelectorAll('.np-land-pin')].filter(seen).map(p => { const b = box(p); return { words: p.textContent, left: b.left - view.left, top: b.top - view.top, right: b.right - view.left, bottom: b.bottom - view.top }; });
  return { edges, cells, pins, wide: view.width, tall: view.height, over: host.scrollWidth - host.clientWidth };
}"""
HOUSE = [55, 52, 50, 51, 50, 52, 51, 52, 51, 52, 52, 52, 52, 52, 52, 52, 52]
OUT = [45, 43, 43, 42, 39, 36, 39, 39, None, None, None, 36, 36, 36, 35, 34, 38]

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
    page = browser.new_context(viewport={"width": 1280, "height": 800}).new_page()
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.context.route(lambda u: not u.startswith("http://127.0.0.1"), lambda r: r.abort())
    page.goto(f"http://127.0.0.1:{server.server_address[1]}/index.html")
    page.wait_for_function("window.LRFApp && LRFApp.state.ready")
    page.evaluate("document.fonts.ready")
    for wide in (780, 334):
        page.evaluate(DRAW, wide)
        page.wait_for_function("document.querySelector('#landTry .np-land-pin').style.left")
        page.wait_for_timeout(100)
        got, at = page.evaluate(READ), f"{wide} wide: "
        high = 27 + (55 - 27) * 200 / (200 - 48)
        place = lambda i, v: ((17 + i - 16.2) / 17.6 * 600, 200 - (v - 27) / (high - 27) * 200)
        off, past = [], []
        for edges, figures in zip(got["edges"], (HOUSE, OUT)):
            way = [q for e in edges for q in e]
            for i, v in enumerate(figures):
                if v is None: continue
                x, y = place(i, v)
                near = min((q[0] - x) ** 2 + (q[1] - y) ** 2 for q in way) ** 0.5
                if near > 1: off.append([i, v, round(near, 1)])
                if i + 1 < len(figures) and figures[i + 1] is not None:
                    x2, y2 = place(i + 1, figures[i + 1])
                    past += [[i, round(q[1], 1)] for q in way if x <= q[0] <= x2 and not min(y, y2) - 0.2 <= q[1] <= max(y, y2) + 0.2]
        check(at + "each hill goes through every reading, and never higher or lower than the two beside it", not off and not past, [off[:4], past[:4]])
        gap = [q for e in got["edges"][1] for q in e if place(7, 0)[0] + 1 < q[0] < place(11, 0)[0] - 1]
        check(at + "where a sensor was silent its hill stops, and nothing is guessed", len(got["edges"][1]) == 2 and not gap, len(gap))
        # the last one may give way by the little that would stick out at the side
        check(at + "a mark on an hour with no reading is left out", not any(m["words"].startswith("Silent") for m in got["pins"]), got["pins"])
        check(at + "every figure stands straight under its hour", all(abs(c["off"]) < 1 for r in got["cells"] for c in r if c["x"] != 33), got["cells"][0][:4])
        check(at + "no two figures touch, and the hour that matters keeps its own", all(b["left"] - a["right"] > 2 for r in got["cells"] for a, b in zip(r, r[1:]))
              and all(any(c["x"] == 32 for c in r) for r in got["cells"]), got["cells"][0][:4])
        pins = got["pins"]
        clear = all(a["right"] <= b["left"] or b["right"] <= a["left"] or a["bottom"] <= b["top"] or b["bottom"] <= a["top"] for i, a in enumerate(pins) for b in pins[i + 1:])
        check(at + "the marks are clear of each other and inside the chart, the strong one among them", clear and any(m["words"] == "Outside34°" for m in pins)
              and all(m["left"] >= 0 and m["top"] >= 0 and m["right"] <= got["wide"] and m["bottom"] <= got["tall"] for m in pins), pins)
        check(at + "nothing sticks out at the side", got["over"] <= 0, got["over"])
    # every reading under its line, and under the lowest step of the scale: both have to stay in sight
    inside = page.evaluate("""() => {
      const el = LRFParts.land({ label: 'Dry', from: 0, to: 4, sheets: [{ tone: 'water', points: [[1, 10], [2, 10], [3, 10]] }], line: { at: 30, words: 'Dry line 30%', note: 'an estimate' }, scale: [[20, '20%'], [40, '40%']] });
      document.querySelector('#landTry').replaceChildren(el);
      const view = el.querySelector('.np-land-view').getBoundingClientRect();
      return ['.np-land-mark', '.np-land-said', '.np-land-scale span:last-child'].map(s => el.querySelector(s).getBoundingClientRect().top - view.top);
    }""")
    check("a line over every reading, its words and the top of the scale stay in sight", all(y >= 0 for y in inside), inside)
    browser.close()
check("no error was written", not errors, errors[:5])
print(json.dumps({"passed": len(results) - len(failed), "of": len(results), "failed": failed, "details": [r for r in results if not r["ok"]][:12]}, default=str))
sys.stdout.flush(); os._exit(1 if failed else 0)
