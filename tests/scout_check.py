"""Scout's test questions (tests/scout/questions.js) on the made-up farm, asked in the real bar with no AI connected.

Those Scout settles on the device must be right. Those that need the AI are only checked here for what must hold without it:
nothing is saved, no Confirm is offered, and nothing is made up. They are scored against the live model by hand
(tests/scout/README.md). ALL=1 prints every question with what Scout said."""
import datetime
import functools
import http.server
import json
import os
import pathlib
import sys
import threading
from playwright.sync_api import sync_playwright


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=sys.argv[1]))
threading.Thread(target=server.serve_forever, daemon=True).start()
LATE_STAY = "(() => { let own; Object.defineProperty(window, 'LRFTodayMissed', { configurable: true, get: () => own, set: x => { own = x; x.wait = 1e4; } }); })();"   # every late sowing stays in the lists, for the checks of the late jobs' own workings; what leaves them after two weeks is today_check.py's
SEEN = """() => {
  const planned = (() => { const e = LRFApp.state.engine, b = e.plan.beds.find(b => e.gardenOf(b)?.name === 'House A' && String(b.bed) === '2'),
    r = e.cropsAt(b.id, LRFEngine.s2d('2027-06-27'))[0], y = e.yieldOf(r.planting, r); return (e.soldOf(r.planting, r, y) || [y])[0].units; })();
  const stock = {};
  for (const name of ['Sable Sprite', 'Zephyr Glow']) {
    const s = LRFFind.river.call('seed_stock', { variety: name }).summary[0];
    stock[name] = { onHand: s.onHand, onOrder: s.onOrder, need: s.next?.need, short: s.next?.short, day: s.next?.day };
  }
  const tasks = LRFSowView.tasks().filter(t => ['open', 'part'].includes(t.state))
    .map(t => ({ due: t.due, half: t.half, sow: !!t.sow, title: t.title, crop: t.line.crop?.name || '', variety: t.line.variety?.name || '' }));
  window.facts = LRFScoutQuestions.facts(LRFApp.state.engine, LRFEngine, { tasks, stock, planned, more: window.scoutFacts });
  return LRFScoutQuestions.list.map(q => ({ id: q.id, by: q.by, ask: LRFScoutQuestions.asked(q, facts), beside: LRFScoutQuestions.beside(q, facts) }));
}"""
passed, failed, waiting = 0, [], []
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
    page = browser.new_page(viewport={"width": 1440, "height": 840}, timezone_id="America/New_York")
    page.add_init_script(LATE_STAY)
    page.clock.set_fixed_time(datetime.datetime(2027, 6, 27, 16, tzinfo=datetime.timezone.utc))
    page.goto(f"http://127.0.0.1:{server.server_port}/index.html")
    page.wait_for_function("window.LRFApp?.state.ready")
    page.evaluate("LRFApp.setDate(LRFEngine.s2d('2027-06-27'))")
    page.evaluate("LRFApp.loadInventory()")
    page.wait_for_function("!document.getElementById('settleBadge').hidden")
    page.add_script_tag(path=str(pathlib.Path(__file__).parent / "scout" / "questions.js"))
    for q in page.evaluate(SEEN):
        if not page.is_visible("#pinput"):
            page.keyboard.press("Alt+k")
        before = page.evaluate("[JSON.stringify(LRFApp.state.plan, (k, v) => k === 'waterFeed' ? LRFForecastLog.without(v) || undefined : v), LRFApp.state.undo.length]")
        page.fill("#pinput", q["ask"])
        page.press("#pinput", "Enter")
        page.wait_for_function("!document.querySelector('#pbody').textContent.match(/Checking|Reading the houses/)")
        text = page.locator("#pbody").inner_text() if page.is_visible("#pbody") else ""
        saved = page.evaluate("[JSON.stringify(LRFApp.state.plan, (k, v) => k === 'waterFeed' ? LRFForecastLog.without(v) || undefined : v), LRFApp.state.undo.length]") != before
        confirm = page.locator("#pbody .river-confirm").count() > 0
        if q["by"] == "ai":
            waiting.append(q["id"])
            got = {"ok": not saved and not confirm, "why": ["it was saved, or a change was offered"]}
        else:
            got = page.evaluate("([id, s]) => LRFScoutQuestions.judge(LRFScoutQuestions.list.find(q => q.id === id), s, facts)",
                                [q["id"], {"text": text, "confirm": confirm, "saved": saved, "records": None, "asked": q["ask"]}])
        if got["ok"]:
            passed += 1
        else:
            failed.append([q["id"], q["ask"], got["why"], text[:300]])
        if os.environ.get("ALL"):
            print(("ok   " if got["ok"] else "FAIL ") + q["by"].ljust(8) + q["ask"] + "\n       " + text.replace("\n", " | ")[:260] + ("" if got["ok"] else "\n       -> " + "; ".join(got["why"])))
        if page.is_visible("#pinput"):
            page.keyboard.press("Escape")
    # The look-ups the AI may ask for. Each reads the plan and changes nothing; a figure is sent only where the plan holds one.
    reads = page.evaluate("""async () => {
      const before = JSON.stringify(LRFApp.state.plan, (k, v) => k === 'waterFeed' ? LRFForecastLog.without(v) || undefined : v), R = LRFScoutReads.read, today = '2027-06-27';
      const tomato = await R({ kind: 'crop', name: 'tomatoes', day: today });
      const rows = LRFApp.state.engine.plan.plantings.map(p => ({ p, ...LRFApp.state.engine.calc(p) }))
        .filter(r => r.c && /^tomato/i.test(r.c.name) && r.last >= LRFEngine.s2d(today));
      const spacings = new Set(rows.map(r => r.inRow ?? r.c.inRow));
      return {
        mixed: new Set(rows.map(r => r.c.name)).size > 1,
        name: tomato.name, inRow: tomato.inRowInches ?? null, spacings: spacings.size, one: [...spacings][0],
        bed: !!(await R({ kind: 'bed', name: 'House A bed 2', day: today })).plantings?.length,
        gap: !!(await R({ kind: 'crop', name: 'Okra', day: today })).gap,
        // a variety said with its crop, the way a grower says it, is that variety; with another crop it is nobody's
        lost: await (async () => {
          const eng = LRFApp.state.engine, out = [], seen = new Set();
          for (const r of LRFApp.state.engine.plan.plantings.map(p => ({ p, ...eng.calc(p) })).filter(r => r.c && r.last >= LRFEngine.s2d(today))) {
            const v = eng.variety(r.p.varietyId), word = r.c.name.split(' (')[0].toLowerCase();
            if (!v || seen.has(v.id)) continue;
            seen.add(v.id);
            for (const said of [v.name + ' ' + word, word + ' ' + v.name]) {
              const got = await R({ kind: 'crop', name: said, day: today });
              if (got.gap || !got.name.startsWith(v.name + ' (')) out.push(said);
            }
          }
          return { tried: seen.size, out };
        })(),
        seed: (await R({ kind: 'stock', name: 'Sable Sprite lettuce', day: '' })).rows?.[0]?.onHand,
        misheard: (await R({ kind: 'crop', name: 'Sable Sprit lettuce', day: today })).near ?? [],
        other: !!(await R({ kind: 'crop', name: 'Sable Sprite tomato', day: today })).gap,
        same: JSON.stringify(LRFApp.state.plan, (k, v) => k === 'waterFeed' ? LRFForecastLog.without(v) || undefined : v) === before };
    }""")
    for name, ok in [("two crops of one name are both named", not reads["mixed"] or "," in reads["name"]),
                     ("a spacing is sent only where every planting shares it", reads["inRow"] == (reads["one"] if reads["spacings"] == 1 else None)),
                     ("a bed is read", reads["bed"]), ("a crop not in the plan is a gap", reads["gap"]),
                     ("a variety said with its crop is found, either way round", reads["lost"]["tried"] > 20 and not reads["lost"]["out"]),
                     ("its seed is found the same way", reads["seed"] == 25),
                     ("a misheard variety said with its crop is offered back", "Sable Sprite" in reads["misheard"]),
                     ("a variety said with another crop is a gap", reads["other"]),
                     ("a look-up changes nothing", reads["same"])]:
        if ok:
            passed += 1
        else:
            failed.append([name, "", [json.dumps(reads)], ""])
    browser.close()
server.shutdown()
print(json.dumps({"passed": passed, "of": passed + len(failed), "failed": [f[0] for f in failed], "needs the AI": len(waiting), "details": failed}, ensure_ascii=False))
