"""Tablet and phone responsive layouts (#246): ten tabs on one row at 1280 and 1024 px, What changed reachable when the chip hides, Seeds horizontal scroll at 1024 px, and phone 390 px no horizontal overflow + >= 44 px touch targets.

usage: python3 -I layout_check.py <app-dir-or-built-site> <shots-dir> [backup.zip]     env: STOP_AT_FAIL=1
"""
import functools, http.server, json, os, sys, threading
from pathlib import Path
from playwright.sync_api import sync_playwright
sys.path.insert(0, str(Path(__file__).resolve().parent))
from pages import go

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
          const oneRow = boxes.length === 10 && (Math.max(...tops) - Math.min(...tops) <= 2);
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
    check("at 1280 px all ten view tabs fit on one row inside the viewport with the build chip visible",
          fit1280["count"] == 10 and fit1280["oneRow"] and fit1280["allWhole"] and fit1280["navFit"] and fit1280["topFit"] and fit1280["chipVisible"] and fit1280["chipClear"], fit1280)
    page.screenshot(path=str(shots / "layout-1280.png"))

    fit1024 = tab_fit(page, 1024)
    check("at 1024 px all ten view tabs fit on one row inside the viewport without wrapping or clipping",
          fit1024["count"] == 10 and fit1024["oneRow"] and fit1024["allWhole"] and fit1024["navFit"] and fit1024["topFit"], fit1024)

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
    go(page, 'seeds'); page.wait_for_timeout(500)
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

    # ── #914: at 390 px in phone mode, the save pill fits Sample plan and Saved · cloud whole and truncates long labels with ellipsis ──
    save_pill = page_p.evaluate("(() => {" + HOOKS + """
      const st = hook('save-state'), top = hook('top-bar'), openBtn = hook('save-open'), sb = document.getElementById('settleBadge');
      const prevNodes = [...st.childNodes].map(n => n.cloneNode(true));
      const prevHidden = sb ? sb.hidden : null;
      const measure = (text, hideSettle) => {
        if (sb) sb.hidden = hideSettle;
        st.textContent = text;
        const cs = getComputedStyle(st), sr = st.getBoundingClientRect(), tr = top.getBoundingClientRect(), or = openBtn.getBoundingClientRect();
        return {
          text,
          display: cs.display,
          overflowX: cs.overflowX,
          textOverflow: cs.textOverflow,
          clientW: st.clientWidth,
          scrollW: st.scrollWidth,
          whole: st.scrollWidth <= st.clientWidth + 1,
          h: Math.round(sr.height * 10) / 10,
          openW: Math.round(or.width * 10) / 10,
          topFit: top.scrollWidth <= top.clientWidth + 1 && tr.right <= innerWidth + 1,
          pageW: document.documentElement.scrollWidth
        };
      };
      const out = {
        sample: measure('Sample plan', true),
        cloud: measure('Saved · cloud', true),
        cloudTime: measure('Saved · cloud 2:29 PM', true),
        long: measure('Not saving · stored plan unreadable', true),
        savedWithSettle: measure('Saved', false)
      };
      if (sb && prevHidden !== null) sb.hidden = prevHidden;
      st.replaceChildren(...prevNodes);
      return out;
    })()""")
    check("at 390 px in phone mode, the header save pill displays Sample plan and Saved · cloud without clipping and uses block ellipsis for long status",
          all(m["display"] in ("block", "inline-block") and m["overflowX"] == "hidden" and m["textOverflow"] == "ellipsis"
              and m["h"] >= 43.5 and m["openW"] >= 43.5 and m["topFit"] and m["pageW"] == 390
              for m in save_pill.values())
          and save_pill["sample"]["whole"] and save_pill["cloud"]["whole"] and save_pill["cloudTime"]["whole"] and save_pill["savedWithSettle"]["whole"],
          save_pill)

    # ── #659: Bed and planting cards use full height on phone portrait & short landscape; desktop stays above mapBar ──
    def open_bed_and_planting(pg, view="map"):
        if pg.locator('[data-hook="full-planner"]').is_visible():
            pg.locator('[data-hook="full-planner"]').click()
            pg.wait_for_timeout(300)
        pg.evaluate(f"LRFApp.setView({json.dumps(view)})")
        pg.wait_for_timeout(300)
        pg.evaluate("""() => {
          const plan = LRFApp.state.plan;
          const eng = LRFApp.state.engine;
          const bed = plan.beds.find(b => b.active !== false && eng.isSoilBed(b) && plan.plantings.filter(p => p.bedId === b.id).length >= 4);
          if (bed) LRFApp.select({ type: 'bed', id: bed.id });
        }""")
        pg.wait_for_timeout(300)
        bed_m = pg.evaluate("(() => {" + HOOKS + """
          const card = hook('card');
          const r = card ? card.getBoundingClientRect() : null;
          const rows = card ? hooks('gc-cell', card).filter(el => {
            const cr = el.getBoundingClientRect();
            return cr.height > 0 && r && cr.top >= r.top - 1 && cr.bottom <= r.bottom + 1;
          }).length : 0;
          const bar = document.getElementById('mapBar');
          const br = bar && !bar.hidden ? bar.getBoundingClientRect() : null;
          return {
            found: !!r,
            h: r ? Math.round(r.height) : 0,
            bottom: r ? Math.round(r.bottom) : 0,
            vh: innerHeight,
            visibleFigures: rows,
            barTop: br ? Math.round(br.top) : null
          };
        })()""")
        p_m = pg.evaluate("(() => {" + HOOKS + """
          const card = hook('card');
          const r = card ? card.getBoundingClientRect() : null;
          const inputs = card ? [...card.querySelectorAll('button.gc-cell')].filter(el => {
            const ir = el.getBoundingClientRect();
            return ir.height > 0 && r && ir.top >= r.top - 1 && ir.bottom <= r.bottom + 1;
          }).length : 0;
          return { found: !!r, h: r ? Math.round(r.height) : 0, bottom: r ? Math.round(r.bottom) : 0, vh: innerHeight, visibleButtons: inputs };
        })()""")
        said_m = None
        if pg.locator('[data-hook="card-more"]').count():   # a change whose answer is said: For personal use, in the card's ⋯
            pg.locator('[data-hook="card-more"]').click()
            pg.locator('[data-hook="card-menu-item"][data-act="use"]').click()
            pg.wait_for_timeout(300)
            said_m = pg.evaluate("(() => {" + HOOKS + """
              const s = hook('card-said');
              const sr = s && drawn(s) ? s.getBoundingClientRect() : null;
              const card = hook('card');
              const inputs = card ? [...card.querySelectorAll('button.gc-cell')].map(el => el.getBoundingClientRect()).filter(r => r.height > 0) : [];
              const covers = !!(sr && inputs.some(ir => ir.top < sr.bottom && Math.min(ir.bottom, card.getBoundingClientRect().bottom) > Math.max(sr.top, ir.top) && ir.left < sr.right && ir.right > sr.left));
              return { drawn: !!sr, inVp: !!sr && sr.top >= 0 && sr.bottom <= innerHeight + 1, covers };
            })()""")
            pg.evaluate("LRFApp.undo()")
            pg.wait_for_timeout(200)
        return bed_m, p_m, said_m

    bed390_map, p390_map, said390_map = open_bed_and_planting(page_p, "map")
    check("at 390x844 on Map, a pressed bed's card uses full height with visible figures that can be pressed, and a visible answer strip",
          bed390_map["h"] >= 500 and bed390_map["bottom"] <= 844 and bed390_map["visibleFigures"] >= 1 and
          p390_map["h"] >= 500 and p390_map["visibleButtons"] >= 2 and
          bool(said390_map) and said390_map["drawn"] and said390_map["inVp"] and not said390_map["covers"],
          {"bed": bed390_map, "planting": p390_map, "said": said390_map})

    bed390_tl, p390_tl, said390_tl = open_bed_and_planting(page_p, "timeline")
    check("at 390x844 on Timeline, a pressed bed's card uses full height with visible figures that can be pressed",
          bed390_tl["h"] >= 500 and bed390_tl["bottom"] <= 844 and bed390_tl["visibleFigures"] >= 1 and
          p390_tl["h"] >= 500 and p390_tl["visibleButtons"] >= 2 and
          bool(said390_tl) and said390_tl["drawn"] and said390_tl["inVp"] and not said390_tl["covers"],
          {"bed": bed390_tl, "planting": p390_tl, "said": said390_tl})

    # ── #914: at 390 px in Full planner, a multi-line Undo toast uses a bounded corner radius and never clips its text ──
    page_p.evaluate("""() => {
      LRFApp.select(null);
      LRFApp.setView('harvest');
      LRFUI.toast('Carrots sown today · Bed 4 · 250 seeds off stock · harvest moves to Feb 28 · check nursery trays for the next succession', { label: 'Undo', run: () => {} });
    }""")
    page_p.wait_for_timeout(200)
    full_toast = page_p.evaluate("(() => {" + HOOKS + """
      const t = hook('toast');
      if (!t || !drawn(t)) return { shown: false };
      const cs = getComputedStyle(t), tr = t.getBoundingClientRect();
      const sp = t.querySelector('span'), sr = sp ? sp.getBoundingClientRect() : null;
      const radii = [cs.borderTopLeftRadius, cs.borderTopRightRadius, cs.borderBottomLeftRadius, cs.borderBottomRightRadius].map(v => parseFloat(v) || 0);
      const maxR = Math.max(...radii);
      const effR = Math.min(maxR, tr.width / 2, tr.height / 2);
      const cornerInset = y => {
        const dy = Math.max(0, effR - y);
        return effR > 0 ? effR - Math.sqrt(Math.max(0, effR * effR - dy * dy)) : 0;
      };
      const topInset = sr ? Math.max(0, sr.top - tr.top) : 0;
      const botInset = sr ? Math.max(0, tr.bottom - sr.bottom) : 0;
      const leftPad = sr ? sr.left - tr.left : 0;
      const rightPad = sr ? tr.right - sr.right : 0;
      const needX = Math.max(cornerInset(topInset), cornerInset(botInset));
      const res = {
        phone: document.body.classList.contains('phone'),
        shown: t.classList.contains('show'),
        w: Math.round(tr.width),
        h: Math.round(tr.height),
        spanH: sr ? Math.round(sr.height) : 0,
        left: Math.round(tr.left),
        right: Math.round(tr.right),
        maxR,
        leftPad: Math.round(leftPad * 10) / 10,
        rightPad: Math.round(rightPad * 10) / 10,
        needX: Math.round(needX * 10) / 10,
        clear: !!sr && leftPad >= needX - 0.5 && rightPad >= needX - 0.5
      };
      t.classList.remove('show');
      try { if (t.matches(':popover-open')) t.hidePopover(); } catch (_) {}
      return res;
    })()""")
    check("at 390x844 in Full planner, a multi-line Undo toast has a bounded corner radius and clears its text cleanly",
          not full_toast.get("phone") and full_toast.get("shown") and full_toast["h"] >= 48 and full_toast["spanH"] >= 30
          and full_toast["maxR"] <= 24 and full_toast["left"] >= 0 and full_toast["right"] <= 391 and full_toast["clear"],
          full_toast)

    page_p.set_viewport_size({"width": 430, "height": 932}); page_p.wait_for_timeout(300)
    bed430, p430, _ = open_bed_and_planting(page_p, "map")
    check("at 430x932 on Map, Bed and Planting cards use full height with visible plantings",
          bed430["h"] >= 600 and bed430["bottom"] <= 932 and bed430["visibleFigures"] >= 2 and p430["h"] >= 600,
          {"bed": bed430, "planting": p430})

    page_p.set_viewport_size({"width": 844, "height": 390}); page_p.wait_for_timeout(300)
    bed844, p844, _ = open_bed_and_planting(page_p, "map")
    check("at 844x390 landscape on Map, Bed and Planting cards extend to the viewport foot instead of crushing to 160 px",
          bed844["h"] > 200 and bed844["bottom"] <= 390 and p844["h"] > 200,
          {"bed": bed844, "planting": p844})

    page_p.set_viewport_size({"width": 1280, "height": 900}); page_p.wait_for_timeout(300)
    bed1280, _, _ = open_bed_and_planting(page_p, "map")
    check("at 1280x900 desktop on Map, the floating Bed card stays above the map footer bar",
          bed1280["found"] and bed1280["barTop"] is not None and bed1280["bottom"] <= bed1280["barTop"] + 1,
          bed1280)

    # Desktop non-regression (#226 / #658): opening Record a harvest on desktop keeps an active toast visible at top
    page_p.evaluate("LRFApp.setView('sow')")
    page_p.wait_for_timeout(250)
    page_p.evaluate("LRFUI.toast('Desktop harvest check')")
    page_p.locator('[data-hook="task-pick"]').click()
    page_p.wait_for_timeout(200)
    desk_toast = page_p.evaluate("(() => {" + HOOKS + """
      const dlg = document.querySelector('dialog.pick-sheet[open]');
      const t = document.getElementById('toast');
      const tr = t && drawn(t) ? t.getBoundingClientRect() : null;
      return { phone: document.body.classList.contains('phone'), dlg: !!dlg, shown: !!tr && tr.width > 0 && tr.height > 0 && t.classList.contains('show') };
    })()""")
    if desk_toast["dlg"]:
        page_p.keyboard.press("Escape"); page_p.wait_for_timeout(150)
    check("at 1280x900 desktop opening Record a harvest keeps an active toast visible (#226)",
          not desk_toast["phone"] and desk_toast["dlg"] and desk_toast["shown"], desk_toast)

    ctx_p.close()

    # ── #658: on a phone (390x844 and 430x932), a toast never covers Record harvest, Close, Culls, or Recorded on this day ──
    PICK_CLEAR = "(() => {" + HOOKS + """
      const dlg = document.querySelector('dialog.pick-sheet[open]');
      if (!dlg) return { open: false };
      const t = document.getElementById('toast');
      const tr = t && drawn(t) && t.classList.contains('show') ? t.getBoundingClientRect() : null;
      const ov = el => {
        if (!el || !tr || tr.width <= 0 || tr.height <= 0) return 0;
        const r = el.getBoundingClientRect();
        const x = Math.max(0, Math.min(r.right, tr.right) - Math.max(r.left, tr.left));
        const y = Math.max(0, Math.min(r.bottom, tr.bottom) - Math.max(r.top, tr.top));
        const a = r.width * r.height;
        return a > 0 ? Math.round((x * y / a) * 100) : 0;
      };
      const hitOk = el => {
        if (!el) return false;
        const r = el.getBoundingClientRect();
        if (r.width <= 0 || r.height <= 0) return false;
        const h = document.elementFromPoint(Math.round(r.left + r.width / 2), Math.round(r.top + r.height / 2));
        return !!h && (el.contains(h) || h.closest('dialog.pick-sheet') === dlg);
      };
      const closeBtn = [...dlg.querySelectorAll('.dialog-actions button')].find(b => b.textContent.trim() === 'Close');
      const saveBtn = hook('pick-save', dlg);
      const culls = dlg.querySelector('input[aria-label="Cull quantity"]');
      const histHead = dlg.querySelector('h3');
      const histRow = histHead ? histHead.nextElementSibling : null;
      return {
        open: true,
        toastDrawn: !!tr && tr.width > 0 && tr.height > 0,
        closeOv: ov(closeBtn),
        saveOv: ov(saveBtn),
        cullsOv: ov(culls),
        histOv: Math.max(ov(histHead), ov(histRow)),
        closeHit: hitOk(closeBtn),
        saveHit: hitOk(saveBtn),
        cullsHit: hitOk(culls)
      };
    })()"""

    for (pw_w, pw_h) in ((390, 844), (430, 932)):
        ctx_h, pg_h = open_page(pw_w, pw_h)
        pg_h.wait_for_function("() => !!LRFApp.state.plan.seedInventory || LRFApp.state.inventoryRead === 'ready'", timeout=20000)
        # Flow 1: tick a Field task (raises two-button toast), then immediately open Record harvest…
        pg_h.locator('#tkTabs [data-half="field"]').click()
        pg_h.wait_for_timeout(200)
        pg_h.locator('.tk-list[data-half="field"] [data-hook="tasks-tick"]').first.click()
        pg_h.wait_for_timeout(250)
        had_tick_toast = pg_h.evaluate("(() => { const t = document.getElementById('toast'); return !!t && t.classList.contains('show'); })()")
        pg_h.locator('[data-hook="task-pick"]').click()
        pg_h.wait_for_timeout(250)
        after_tick = pg_h.evaluate(PICK_CLEAR)
        # Also verify a toast raised while Record a harvest is already open stays clear
        pg_h.evaluate("LRFUI.toast('Background notice', [{ label: 'Undo', run: () => {} }, { label: 'More', run: () => {} }])")
        pg_h.wait_for_timeout(150)
        during_open = pg_h.evaluate(PICK_CLEAR)
        pg_h.locator('dialog.pick-sheet .dialog-actions button', has_text="Close").click()
        pg_h.wait_for_timeout(200)
        pg_h.evaluate("LRFApp.undo()")
        pg_h.wait_for_timeout(200)
        check(f"at {pw_w}x{pw_h} on a phone, opening Record a harvest right after ticking a Field task has 0% toast overlap",
              had_tick_toast and after_tick["open"] and not after_tick["toastDrawn"]
              and after_tick["closeOv"] == 0 and after_tick["saveOv"] == 0 and after_tick["cullsOv"] == 0
              and after_tick["closeHit"] and after_tick["saveHit"] and after_tick["cullsHit"]
              and during_open["open"] and not during_open["toastDrawn"] and during_open["closeOv"] == 0 and during_open["saveOv"] == 0,
              {"hadTickToast": had_tick_toast, "afterTick": after_tick, "duringOpen": during_open})

        # Flow 2: record 5 lb marketable, immediately reopen Record harvest… within 9 s, check 0% overlap, and save 3 lb on one tap
        pg_h.locator('[data-hook="task-pick"]').click()
        pg_h.wait_for_timeout(200)
        pg_h.locator('dialog.pick-sheet input[aria-label="Marketable quantity"]').fill("5")
        pg_h.locator('[data-hook="pick-save"]').click()
        pg_h.wait_for_timeout(250)
        first_toast = pg_h.evaluate("(() => { const t = document.getElementById('toast'); return !!t && t.classList.contains('show') && /Harvest recorded/.test(t.textContent); })()")
        pg_h.locator('[data-hook="task-pick"]').click()
        pg_h.wait_for_timeout(250)
        reopen = pg_h.evaluate(PICK_CLEAR)
        pg_h.locator('dialog.pick-sheet input[aria-label="Marketable quantity"]').fill("3")
        pg_h.locator('[data-hook="pick-save"]').click()
        pg_h.wait_for_timeout(250)
        saved = pg_h.evaluate("""() => {
          const dlg = document.querySelector('dialog.pick-sheet[open]');
          const entries = LRFApp.harvestEntries().filter(x => x.date === LRFApp.today());
          const t = document.getElementById('toast');
          return {
            closed: !dlg,
            count: entries.length,
            amounts: entries.map(x => x.marketable),
            toastAfter: !!t && t.classList.contains('show') && /Harvest recorded/.test(t.textContent)
          };
        }""")
        pg_h.evaluate("LRFApp.undo(); LRFApp.undo();")
        pg_h.wait_for_timeout(150)
        check(f"at {pw_w}x{pw_h} on a phone, back-to-back harvest recording has 0% toast overlap and saves the second pick on one tap",
              first_toast and reopen["open"] and not reopen["toastDrawn"]
              and reopen["closeOv"] == 0 and reopen["saveOv"] == 0 and reopen["cullsOv"] == 0 and reopen["histOv"] == 0
              and reopen["closeHit"] and reopen["saveHit"] and reopen["cullsHit"]
              and saved["closed"] and saved["count"] == 2 and saved["amounts"] == [5, 3] and saved["toastAfter"],
              {"firstToast": first_toast, "reopen": reopen, "saved": saved})
        ctx_h.close()

    check("no page or console errors across 1280, 1024, and 390 px", not errors, errors[:5])
    browser.close()

finish()
