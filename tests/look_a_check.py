"""The look (preview 0.40) in a real browser: a bar on the Timeline in the colour of its crop, its harvest in full; what is selected seen on
any colour; small grey text and white-on-orange dark enough to read. It only looks: at its end the plan is the plan it began with.
(The Map's own look is held by the drawing it was built from, newmap_check.py.)
usage: python3 -I look_a_check.py <app-dir-or-built-site> <shots-dir> [backup.zip]     env: WIDTH=1707, STOP_AT_FAIL=1
"""
import functools, http.server, json, os, sys, threading
from pathlib import Path
from playwright.sync_api import sync_playwright
target, shots = Path(sys.argv[1]), Path(sys.argv[2]); shots.mkdir(parents=True, exist_ok=True)
backup = sys.argv[3] if len(sys.argv) > 3 else None
WIDTH = int(os.environ.get("WIDTH", "1280")); STOP = os.environ.get("STOP_AT_FAIL") == "1"
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(target)))
threading.Thread(target=server.serve_forever, daemon=True).start()
url = f"http://127.0.0.1:{server.server_address[1]}/index.html"
results, failed, errors = [], [], []
def finish():
    print(json.dumps({"passed": len(results) - len(failed), "of": len(results), "failed": failed, "details": [r for r in results if not r["ok"]][:12], "errors": errors[:6]}, default=str))
    sys.stdout.flush(); os._exit(1 if failed else 0)
def check(name, ok, detail=None):
    results.append({"name": name, "ok": bool(ok), **({"detail": detail} if detail is not None and not ok else {})})
    if not ok:
        failed.append(name)
        if STOP: finish()
PRE = ("const A = LRFApp, S = A.state, $ = id => document.getElementById(id), eng = S.engine, q = (s, root) => [...(root || document).querySelectorAll(s)];"
       # any colour the page can name, as the three numbers it is painted with
       "const px = (() => { const c = document.createElement('canvas'); c.width = c.height = 1; const x = c.getContext('2d', { willReadFrequently: true }); return (colour, under) => { x.clearRect(0, 0, 1, 1); if (under) { x.fillStyle = under; x.fillRect(0, 0, 1, 1); } x.fillStyle = colour; x.fillRect(0, 0, 1, 1); return [...x.getImageData(0, 0, 1, 1).data]; }; })();"
       "const lum = ([r, g, b]) => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };"
       "const contrast = (a, b) => { const x = lum(a), y = lum(b); return +((Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)).toFixed(2); };"
       "const token = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();")
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    ctx = browser.new_context(viewport={"width": WIDTH, "height": 900}, color_scheme="light")
    page = ctx.new_page()
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" and "fonts.g" not in m.text and "ERR_" not in m.text and "Failed to load resource" not in m.text else None)
    page.goto(url); page.wait_for_function("window.LRFApp && LRFApp.state.ready"); page.wait_for_timeout(900)
    if backup and page.evaluate("LRFApp.isSample()"):
        page.set_input_files("#importFile", backup); page.wait_for_timeout(400)
        if page.locator("dialog[open] .btn.primary").count(): page.locator("dialog[open] .btn.primary").click()
        page.wait_for_function("LRFApp.state.plan.plantings.length > 600 && !LRFApp.isSample()", timeout=60000); page.wait_for_timeout(6000)
    page.evaluate("LRFApp.state.undo.length = 0")
    def js(body):
        try: return page.evaluate("(() => { " + PRE + " " + body + " })()")
        except Exception as e:
            errors.append(str(e)[:300]); return None
    def wait(ms=400): page.wait_for_timeout(ms)
    start = js("return { key: A.contentKey(), n: S.plan.plantings.length };") or {}
    js("""A.setDate(new Date(A.planYear(), 5, 15));
      for (const bed of S.plan.beds) { if (!eng.isSoilBed(bed)) continue; const r = eng.bedStatus(bed, S.date).crops[0]; if (r) { A.select({ type: 'planting', id: r.planting.id }); break; } }""")
    js("A.setView('timeline'); LRFPanels.openLibrary();"); wait(900)   # the library's own look is read here too
    bar = js("""const b = document.querySelector('#tlBody .np-tl-bar.sel'); if (!b) return null; const s = getComputedStyle(b).boxShadow; return { shadow: s, white: s.indexOf('rgb(255, 255, 255)'), ring: s.lastIndexOf('rgb('), dark: lum(px(s.slice(s.lastIndexOf('rgb('), s.indexOf(')', s.lastIndexOf('rgb(')) + 1))) };""")
    check("on the Timeline the selected bar has a white line between it and its dark outline", bar is not None and 0 <= bar["white"] < bar["ring"] and bar["dark"] < 0.05, bar)
    bars = js("""const all = q('#tlBody .np-tl-bar[data-planting]'), bad = [], seen = new Set(); for (const b of all) { const p = eng.planting(b.dataset.planting), r = p && eng.calc(p); if (r && r.ct) continue; /* a flower in crates has a color of its own in that space: tests/step2a_check.py */ const want = r && eng.cropColor(r.c), got = b.style.cssText.replace(/\\s/g, ''); if (!want || !got.includes(LRFTimeline.hueOf(want))) bad.push([b.dataset.planting, want, got]); else seen.add(want); }
      const shown = q('#tlBody .np-tl-bar[data-planting]').find(b => b.querySelector('.ph-grow') && b.querySelector('.ph-pick')), own = c => { const i = document.createElement('i'); i.style.background = 'var(--np-' + c + ')'; shown.append(i); const v = lum(px(getComputedStyle(i).backgroundColor)); i.remove(); return v; };
      return { bars: all.length, bad: bad.slice(0, 4), colours: seen.size, growLighter: shown ? own('grow') > own('pick') : null };""") or {}
    check("every bar on the Timeline takes its crop’s own hue: its growing part a lighter tint, its harvest the stronger", bars.get("bars", 0) >= 50 and not bars.get("bad") and bars.get("colours", 0) >= 6 and bars.get("growLighter") is True, bars)
    page.screenshot(path=str(shots / f"look-timeline-{WIDTH}.png"))
    # ── small text that can be read ──
    ink = js("""const muted = px(token('--muted')), deep = px(token('--flag-deep')), out = { onSurface: contrast(muted, px(token('--surface'))), onPaper: contrast(muted, px(token('--paper'))), onWhite: contrast(muted, [255, 255, 255]), whiteOnDeep: contrast(px(token('--flag-ink')), deep), whiteOnFlag: contrast([255, 255, 255], px(token('--flag'))) };
      let faint = 0, sound = 0; const walk = rules => { for (const r of rules) { if (r.cssRules && r.type !== 1) { if (!r.media || !/dark/.test(r.media.mediaText)) walk(r.cssRules); continue; } if (!r.style || /dark/.test(r.selectorText || '')) continue; const bg = (r.style.getPropertyValue('background') || r.style.getPropertyValue('background-color')).trim(), fg = r.style.getPropertyValue('color').trim(); if (fg === 'var(--flag-ink)') { if (bg === 'var(--flag)') faint++; else if (bg === 'var(--flag-deep)') sound++; } } };
      for (const sheet of document.styleSheets) { try { walk(sheet.cssRules); } catch (_) {} }
      out.faint = faint; out.sound = sound; const more = document.querySelector('#libList .lib-more'); out.more = more ? contrast(px(getComputedStyle(more).color), px(token('--surface'))) : null; return out;""") or {}
    check("small grey text has contrast of 4.5 or more on every ground it stands on", ink.get("onSurface", 0) >= 4.5 and ink.get("onPaper", 0) >= 4.5 and ink.get("onWhite", 0) >= 4.5, ink)
    check("white text never stands on the bright orange, where it is too faint: wherever it stands on orange, it is the deeper one, at 4.5 or more", ink.get("whiteOnDeep", 0) >= 4.5 and ink.get("faint") == 0 and ink.get("sound", 0) > 0 and ink.get("whiteOnFlag", 9) < 4.5, ink)
    check("the mark that opens a crop’s varieties in the library is seen before the pointer is on its row", (ink.get("more") or 0) >= 4.5, ink)
    tiles = js("""const out = { n: 0, low: [] }; for (const t of q('.thumb.none')) { const s = t.querySelector('span'); if (!s || !t.offsetWidth) continue; out.n++; const bg = px(getComputedStyle(t).backgroundColor, '#fff'), c = contrast(px(getComputedStyle(s).color, '#fff'), bg); if (c < 3) out.low.push([s.textContent, c]); } out.low = out.low.slice(0, 5); return out;""") or {}
    check("a crop with no picture has a letter that stands off its tile (3 to 1 or more, as large bold letters need)", tiles.get("n", 0) >= 1 and not tiles.get("low"), tiles)

    end = js("return { key: A.contentKey(), undo: S.undo.length, n: S.plan.plantings.length };") or {}
    check("looking changed nothing: the same plan, nothing to undo", end.get("key") == start.get("key") and end.get("undo") == 0 and end.get("n") == start.get("n"), [start, end])
    check("no error on the page", not errors, errors[:4])
    page.screenshot(path=str(shots / f"look-{WIDTH}.png"))
    finish()
