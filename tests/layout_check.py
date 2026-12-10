"""Tablet and phone responsive layouts (#246): nine tabs on one row at 1280 and 1024 px, What changed reachable when the chip hides, Seeds horizontal scroll at 1024 px, and phone 390 px no horizontal overflow + >= 44 px touch targets.

usage: python3 -I layout_check.py <app-dir-or-built-site> <shots-dir> [backup.zip]     env: STOP_AT_FAIL=1
"""
import functools, http.server, json, os, sys, threading
from pathlib import Path
from playwright.sync_api import sync_playwright

target, shots = Path(sys.argv[1]), Path(sys.argv[2]); shots.mkdir(parents=True, exist_ok=True)
backup = sys.argv[3] if len(sys.argv) > 3 else None
STOP = os.environ.get("STOP_AT_FAIL") == "1"
REPO = Path(__file__).resolve().parent.parent


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass


server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(target)))
threading.Thread(target=server.serve_forever, daemon=True).start()
url = f"http://127.0.0.1:{server.server_address[1]}/index.html"
results, failed, errors = [], [], []


def check(name, ok, detail=None):
    results.append({"name": name, "ok": bool(ok), **({"detail": detail} if detail is not None and not ok else {})})
    if not ok:
        failed.append(name)
        if STOP:
            finish()


def finish():
    print(json.dumps({"passed": len(results) - len(failed), "of": len(results), "failed": failed, "details": [r for r in results if not r["ok"]][:12], "errors": errors[:6]}, default=str))
    sys.stdout.flush(); os._exit(1 if failed else 0)


def fake(y, m, d):
    return f"(() => {{ const R = Date, off = new R({y}, {m}, {d}, 10).getTime() - R.now(); class D extends R {{ constructor(...a) {{ if (a.length) super(...a); else super(R.now() + off); }} static now() {{ return R.now() + off; }} }} window.Date = D; }})();"


SHEET = (REPO / "css/fonts.css").read_text().replace("url(../fonts/", "url(https://fonts.gstatic.com/own/")


def own_faces(page):
    page.route("https://fonts.googleapis.com/**", lambda route: route.fulfill(status=200, content_type="text/css", body=SHEET))
    page.route("https://fonts.gstatic.com/own/*", lambda route: route.fulfill(status=200, content_type="font/woff2",
               headers={"access-control-allow-origin": "*"}, body=(REPO / "fonts" / route.request.url.rsplit("/", 1)[1]).read_bytes()))


HOOKS = """const hook = (name, within) => (within || document).querySelector(`[data-hook="${name}"]`);
const hooks = (name, within) => [...(within || document).querySelectorAll(`[data-hook="${name}"]`)];
const drawn = el => !!el && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden' && getComputedStyle(el).display !== 'none';"""

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])

    def open_page(width, height):
        ctx = browser.new_context(viewport={"width": width, "height": height}, color_scheme="light", service_workers="block")
        page = ctx.new_page()
        own_faces(page)
        page.add_init_script(fake(2027, 5, 9))
        page.add_init_script("try { localStorage.setItem('lrf.water', '1'); } catch (_) {}")
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" and "fonts.g" not in m.text and "ERR_" not in m.text and "Failed to load resource" not in m.text else None)
        page.goto(url); page.wait_for_function("window.LRFApp && LRFApp.state.ready", timeout=60000); page.wait_for_timeout(500)
        if backup and page.evaluate("LRFApp.isSample()"):
            page.set_input_files("#importFile", backup); page.wait_for_timeout(400)
            if page.locator("dialog[open] .btn.primary").count():
                page.locator("dialog[open] .btn.primary").click()
            page.wait_for_function("LRFApp.state.plan.plantings.length > 600 && !LRFApp.isSample()", timeout=60000)
        page.wait_for_function("/^Saved/.test((document.querySelector('[data-hook=\"save-state\"]') || {}).textContent || '')", timeout=60000)
        page.evaluate("async () => { await Promise.all([...document.fonts].map(f => f.load().catch(() => null))); await document.fonts.ready; await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); }")
        return ctx, page

    def tab_fit(page, width):
        page.set_viewport_size({"width": width, "height": 768 if width == 1024 else 900})
        page.wait_for_timeout(300)
        page.evaluate("async () => { await document.fonts.ready; await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); }")
        return page.evaluate("(() => {" + HOOKS + """
          const top = hook('top-bar'), nav = hook('views-nav'), chip = hook('build-chip');
          const tabs = hooks('view-tab', nav).filter(drawn);
          const nr = nav.getBoundingClientRect(), tr = top.getBoundingClientRect();
          const boxes = tabs.map(b => { const r = b.getBoundingClientRect(); return { text: b.textContent.trim(), top: r.top, left: r.left, right: r.right, lines: b.getClientRects().length, clip: b.scrollWidth > b.clientWidth + 1 }; });
          const tops = boxes.map(b => b.top);
          const oneRow = boxes.length === 9 && (Math.max(...tops) - Math.min(...tops) <= 2);
          const allWhole = boxes.every(b => b.lines === 1 && !b.clip && b.left >= nr.left - 0.5 && b.right <= nr.right + 0.5 && b.left >= 0 && b.right <= innerWidth + 0.5);
          const cr = chip ? chip.getBoundingClientRect() : null;
          return {
            count: boxes.length,
            oneRow,
            allWhole,
            navFit: nav.scrollWidth <= nav.clientWidth + 0.5,
            topFit: top.scrollWidth <= top.clientWidth + 1 && tr.right <= innerWidth + 1,
            chipVisible: !!cr && cr.width > 0 && drawn(chip),
            chipClear: !cr || cr.width === 0 || cr.right <= nr.left + 0.5,
            boxes
          };
        })()""")

    # ── 1280 and 1024 wide (desktop/tablet) ──
    ctx, page = open_page(1280, 900)
    fit1280 = tab_fit(page, 1280)
    check("at 1280 px all nine view tabs fit on one row inside the viewport with the build chip visible",
          fit1280["count"] == 9 and fit1280["oneRow"] and fit1280["allWhole"] and fit1280["navFit"] and fit1280["topFit"] and fit1280["chipVisible"] and fit1280["chipClear"], fit1280)
    page.screenshot(path=str(shots / "layout-1280.png"))

    fit1024 = tab_fit(page, 1024)
    check("at 1024 px all nine view tabs fit on one row inside the viewport without wrapping or clipping",
          fit1024["count"] == 9 and fit1024["oneRow"] and fit1024["allWhole"] and fit1024["navFit"] and fit1024["topFit"], fit1024)

    # What changed remains reachable via Save menu when build chip hides at <= 1180 px
    chip_hidden = not fit1024["chipVisible"]
    page.locator('[data-hook="save-open"]').click(); page.wait_for_timeout(200)
    open_btn_vis = page.evaluate("(() => {" + HOOKS + " return drawn(hook('changes-open')); })()")
    if open_btn_vis:
        page.locator('[data-hook="changes-open"]').click(); page.wait_for_timeout(300)
    wc = page.evaluate("(() => {" + HOOKS + """
      const d = document.querySelector('dialog[open]');
      return { open: !!d, lead: d ? drawn(hook('changes-lead', d)) : false, builds: d ? hooks('changes-build', d).length : 0 };
    })()""")
    if wc["open"]:
        page.keyboard.press("Escape"); page.wait_for_timeout(200)
    check("at 1024 px when the build chip hides, What changed opens from the Save menu",
          chip_hidden and open_btn_vis and wc["open"] and wc["lead"] and wc["builds"] >= 1, {"chipHidden": chip_hidden, "menuBtn": open_btn_vis, "dialog": wc})

    # the sheet's close puts focus back on a button that can be seen, and a newer build shows its dot on the Save menu's button
    back = page.evaluate("(() => { const a = document.activeElement; return { id: a && a.id, hook: a && a.dataset.hook }; })()")
    dot = page.evaluate("(() => { window.LRFChanges.ready(); const b = document.querySelector('[data-hook=\"save-open\"]'); const c = getComputedStyle(b, '::after'); return { content: c.content, w: c.width }; })()")
    check("at 1024 px closing What changed returns focus to the Save menu button, and a newer build shows its dot there",
          back["hook"] == "save-open" and dot["content"] not in ("none", "normal", "") and dot["w"] == "7px", {"focus": back, "dot": dot})

    # Seeds horizontal scroll at 1024 px
    page.locator('[data-hook="view-tab"][data-view-btn="seeds"]').click(); page.wait_for_timeout(500)
    page.evaluate("() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))")
    seeds1024 = page.evaluate("(() => {" + HOOKS + """
      const sc = hook('seeds-scroll'), tbl = hook('seeds-table');
      const sr = sc ? sc.getBoundingClientRect() : null, tr = tbl ? tbl.getBoundingClientRect() : null;
      return {
        overflowX: sc ? getComputedStyle(sc).overflowX : '',
        scrollInView: !!sr && sr.width > 0 && sr.left >= 0 && sr.right <= innerWidth + 1,
        tableDrawn: !!tr && tr.width > 0,
        pageScroll: document.documentElement.scrollWidth,
        vw: innerWidth
      };
    })()""")
    check("at 1024 px Seeds scroll container has overflow-x auto and the page does not overflow horizontally",
          seeds1024["overflowX"] == "auto" and seeds1024["scrollInView"] and seeds1024["tableDrawn"] and seeds1024["pageScroll"] <= 1024, seeds1024)
    page.screenshot(path=str(shots / "layout-1024-seeds.png"))
    ctx.close()

    # ── 390 wide (phone) ──
    ctx_p, page_p = open_page(390, 844)
    phone_overflow = page_p.evaluate("(() => {" + HOOKS + """
      const top = hook('top-bar'), tr = top.getBoundingClientRect();
      return {
        phone: document.body.classList.contains('phone'),
        scrollW: document.documentElement.scrollWidth,
        vw: innerWidth,
        topH: Math.round(tr.height),
        topFit: top.scrollWidth <= top.clientWidth + 1 && tr.right <= innerWidth + 1
      };
    })()""")
    check("at 390 px phone layout has no horizontal overflow and a compact header",
          phone_overflow["phone"] and phone_overflow["scrollW"] == 390 and phone_overflow["topH"] <= 60 and phone_overflow["topFit"], phone_overflow)

    targets = page_p.evaluate("(() => {" + HOOKS + """
      const checkHooks = ['undo-btn', 'save-state', 'save-open', 'full-planner', 'tasks-date', 'task-pick', 'tasks-more', 'tasks-week-date', 'tasks-mode', 'tasks-week-step', 'tasks-tab', 'tasks-day', 'tasks-tick'];
      const needWidth = new Set(['undo-btn', 'save-open', 'tasks-more', 'tasks-mode', 'tasks-week-step', 'tasks-tick']);
      const bad = [];
      let total = 0, ticks = 0;
      for (const name of checkHooks) {
        const els = hooks(name).filter(drawn);
        if (name === 'tasks-tick') ticks = els.length;
        for (const el of els) {
          total++;
          const r = el.getBoundingClientRect();
          if (r.height < 43.5 || (needWidth.has(name) && r.width < 43.5)) {
            bad.push({ hook: name, w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10, text: (el.textContent || '').trim().slice(0, 30) });
          }
        }
      }
      return { total, ticks, bad };
    })()""")
    page_p.locator('[data-hook="save-open"]').click(); page_p.wait_for_timeout(200)
    phone_menu_btn = page_p.evaluate("(() => {" + HOOKS + " return drawn(hook('changes-open')); })()")
    if phone_menu_btn:
        page_p.locator('[data-hook="changes-open"]').click(); page_p.wait_for_timeout(300)
    phone_wc = page_p.evaluate("(() => {" + HOOKS + """
      const d = document.querySelector('dialog[open]');
      return { open: !!d, lead: d ? drawn(hook('changes-lead', d)) : false, builds: d ? hooks('changes-build', d).length : 0 };
    })()""")
    if phone_wc["open"]:
        page_p.keyboard.press("Escape"); page_p.wait_for_timeout(200)
    check("at 390 px phone controls measure at least 44 px and What changed opens from the Save menu",
          targets["total"] >= 15 and targets["ticks"] >= 1 and not targets["bad"] and phone_menu_btn and phone_wc["open"] and phone_wc["lead"] and phone_wc["builds"] >= 1,
          {"targets": targets, "menuBtn": phone_menu_btn, "dialog": phone_wc})
    page_p.screenshot(path=str(shots / "layout-390-tasks.png"))
    ctx_p.close()

    check("no page or console errors across 1280, 1024, and 390 px", not errors, errors[:5])
    browser.close()

finish()
