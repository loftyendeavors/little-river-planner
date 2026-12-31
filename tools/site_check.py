"""The installable site: starts empty, takes a backup, keeps plan and photo, opens with no connection,
reloads straight to the newest build across A -> B -> C deploys (or at once when offline), and updates
incrementally by fetching only changed, missing or damaged files.
usage:
  python3 -I site_check.py <site-dir> <backup.zip> [screenshot.png]
  python3 -I site_check.py --faults <site-dir>
"""
import functools, gzip, hashlib, http.server, json, re, shutil, sys, tempfile, threading, time
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
sys.path.insert(0, str(Path(__file__).resolve().parent.parent / 'tests'))
from pages import go


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


# four scripts the checks change, take away or damage: on the packed site (tools/pack.cjs) a pack stands for each
STANDS = {name: f"js/{name}.js" for name in ("ui", "find", "guide", "rails")}
if len(sys.argv) > 1 and (packs := sorted(Path(sys.argv[1]).glob("js/pack-" + "[0-9a-f]" * 6 + ".js"))):
    STANDS = {name: f"js/{pack.name}" for name, pack in zip(STANDS, packs)}


def make_abc_server(site_dir, delay_c_sw=0.0, delay_c_built=0.0, hang_c=False):
    """Serves three distinct builds (A, B, C) behind one address using <site-dir>'s own built scripts and sw.js."""
    orig_built = (site_dir / "js/built.js").read_text(encoding="utf-8")
    orig_sw = (site_dir / "sw.js").read_text(encoding="utf-8")
    m_ver = re.search(r"const CACHE = 'lrf-([0-9a-f]+)';", orig_sw)
    m_lbl = re.search(r'label:\s*"([^"]+)"', orig_built)
    if not m_ver or not m_lbl:
        raise RuntimeError("site_check: could not read version or label from sw.js / js/built.js")
    orig_ver = m_ver.group(1)
    orig_label = m_lbl.group(1)
    orig_built_hash = hashlib.sha256(orig_built.encode("utf-8")).hexdigest()
    builds = {}
    for tag, label, ver in (
        ("A", "0.901", "aaaaaaaa0001"),
        ("B", "0.902", "bbbbbbbb0002"),
        ("C", "0.903", "cccccccc0003"),
    ):
        built_bytes = orig_built.replace(f'label: "{orig_label}"', f'label: "{label}"', 1).encode("utf-8")
        built_hash = hashlib.sha256(built_bytes).hexdigest()
        sw_text = orig_sw.replace(orig_ver, ver)
        if orig_built_hash in sw_text:
            sw_text = sw_text.replace(orig_built_hash, built_hash, 1)
        builds[tag] = {
            "label": label,
            "ver": ver,
            "built": built_bytes,
            "sw": sw_text.encode("utf-8"),
        }
    state = {"build": "A", "release": threading.Event()}

    class AbcHandler(http.server.SimpleHTTPRequestHandler):
        def __init__(self, *args, **kwargs):
            super().__init__(*args, directory=str(site_dir), **kwargs)

        def log_message(self, *args):
            pass

        def end_headers(self):
            self.send_header("Cache-Control", "no-store")
            super().end_headers()

        def do_GET(self):
            p = urlparse(self.path).path
            tag = state["build"]
            cur = builds[tag]
            if tag == "C" and p == "/sw.js":
                if hang_c:
                    state["release"].wait(timeout=15)
                    return
                if delay_c_sw > 0:
                    time.sleep(delay_c_sw)
            if tag == "C" and p == "/js/built.js" and delay_c_built > 0:
                time.sleep(delay_c_built)
            if p == "/js/built.js":
                data = cur["built"]
                try:
                    self.send_response(200)
                    self.send_header("Content-Type", "application/javascript; charset=utf-8")
                    self.send_header("Content-Length", str(len(data)))
                    self.end_headers()
                    self.wfile.write(data)
                except OSError:
                    pass
                return
            if p == "/sw.js":
                data = cur["sw"]
                try:
                    self.send_response(200)
                    self.send_header("Content-Type", "application/javascript; charset=utf-8")
                    self.send_header("Content-Length", str(len(data)))
                    self.end_headers()
                    self.wfile.write(data)
                except OSError:
                    pass
                return
            try:
                super().do_GET()
            except OSError:
                pass

    class QuietServer(http.server.ThreadingHTTPServer):
        def handle_error(self, request, client_address):
            exc = sys.exc_info()[1]
            if isinstance(exc, OSError):
                return
            super().handle_error(request, client_address)

    srv = QuietServer(("127.0.0.1", 0), AbcHandler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, state, f"http://127.0.0.1:{srv.server_address[1]}/index.html"


def stop_abc_server(srv, state):
    state["release"].set()
    srv.shutdown()
    srv.server_close()


def wait_app_ready(page, timeout=20000):
    page.wait_for_function("window.LRFApp && LRFApp.state.ready", timeout=timeout)
    page.wait_for_timeout(400)


def install_update_spy(page):
    """Counts ServiceWorkerRegistration.prototype.update calls in sessionStorage without changing its behaviour."""
    page.evaluate(
        """() => {
          sessionStorage.setItem('__lrf_upd', '0');
          if (!ServiceWorkerRegistration.prototype.__lrfSpied) {
            const orig = ServiceWorkerRegistration.prototype.update;
            ServiceWorkerRegistration.prototype.update = function () {
              const n = Number(sessionStorage.getItem('__lrf_upd') || '0') + 1;
              sessionStorage.setItem('__lrf_upd', String(n));
              return orig.apply(this, arguments);
            };
            ServiceWorkerRegistration.prototype.__lrfSpied = true;
          }
        }"""
    )


def prime_a_then_b(page, url, state, navs):
    """Opens build A, lets A take control, deploys B, and waits for the update notice without reloading."""
    page.goto(url)
    wait_app_ready(page)
    page.wait_for_function(
        "navigator.serviceWorker.controller && navigator.serviceWorker.controller.state === 'activated'",
        timeout=20000,
    )
    start_label = page.evaluate("LRFBuilt.label")
    navs.clear()
    state["build"] = "B"
    page.evaluate("navigator.serviceWorker.getRegistration().then(r => r.update())")
    page.wait_for_function(
        "(document.getElementById('buildChip') && document.getElementById('buildChip').dataset.newer === '1'"
        " && navigator.serviceWorker.controller && navigator.serviceWorker.controller.state === 'activated')"
        " || (window.LRFBuilt && LRFBuilt.label === '0.902')",
        timeout=20000,
    )
    page.wait_for_timeout(300)
    still_a = page.evaluate("LRFBuilt.label")
    bg_navs = len(navs)
    return start_label, still_a, bg_navs


def run_reload_checks(browser, site_dir, errors):
    """Verifies #501: A -> B -> C reload via both buttons, double-press/loop guards, offline reload, and hung-update cap."""
    out = {}

    # 1. A -> B -> C via toast Reload button
    srv, state, url = make_abc_server(site_dir, delay_c_built=0.2)
    ctx = browser.new_context(viewport={"width": 1480, "height": 900})
    page = ctx.new_page()
    page.on("pageerror", lambda e: errors.append(f"toast_abc: {e}"))
    navs = []
    page.on("domcontentloaded", lambda opened: navs.append(opened.url))   # a page loaded; the planner's own steps for Back load nothing
    try:
        start_lbl, still_a, bg_navs = prime_a_then_b(page, url, state, navs)
        if still_a != "0.901" or bg_navs != 0:
            out["toast_abc"] = {"start": start_lbl, "stillA": still_a, "bgNavs": bg_navs, "ok": False}
        else:
            state["build"] = "C"
            navs.clear()
            btn = page.locator('#toast [data-hook="toast-action"]')
            btn.wait_for(state="visible", timeout=5000)
            with page.expect_navigation(timeout=15000):
                btn.click()
            wait_app_ready(page)
            page.wait_for_timeout(800)
            after_lbl = page.evaluate("LRFBuilt.label")
            newer_dot = page.evaluate("!!(document.getElementById('buildChip') && document.getElementById('buildChip').dataset.newer)")
            caches_now = page.evaluate("caches.keys()")
            out["toast_abc"] = {
                "start": start_lbl,
                "stillA": still_a,
                "bgNavs": bg_navs,
                "after": after_lbl,
                "navs": len(navs),
                "newerDot": newer_dot,
                "caches": caches_now,
                "ok": (
                    start_lbl == "0.901"
                    and still_a == "0.901"
                    and bg_navs == 0
                    and after_lbl == "0.903"
                    and len(navs) == 1
                    and not newer_dot
                    and caches_now == ["lrf-cccccccc0003"]
                ),
            }
    except Exception as exc:
        out["toast_abc"] = {"error": str(exc), "ok": False}
    finally:
        ctx.close()
        stop_abc_server(srv, state)

    # 2. A -> B -> C via What changed Reload button + pressing twice + no reload loop
    srv, state, url = make_abc_server(site_dir, delay_c_sw=0.35, delay_c_built=0.15)
    ctx = browser.new_context(viewport={"width": 1480, "height": 900})
    page = ctx.new_page()
    page.on("pageerror", lambda e: errors.append(f"changes_abc: {e}"))
    navs = []
    page.on("domcontentloaded", lambda opened: navs.append(opened.url))   # a page loaded; the planner's own steps for Back load nothing
    try:
        start_lbl, still_a, bg_navs = prime_a_then_b(page, url, state, navs)
        if still_a != "0.901" or bg_navs != 0:
            out["changes_abc"] = {"start": start_lbl, "stillA": still_a, "bgNavs": bg_navs, "ok": False, "once": False}
        else:
            state["build"] = "C"
            install_update_spy(page)
            page.click('[data-hook="setup-had"]')   # a browser with no plan opens on a new farm's setup, which stands over the bar
            page.click("#dataBtn"); page.click("#buildChip")
            btn = page.locator('[data-hook="changes-newer"] button')
            btn.wait_for(state="visible", timeout=5000)
            navs.clear()
            with page.expect_navigation(timeout=15000):
                btn.click()
                disabled_after = btn.is_disabled()
                page.evaluate("() => { if (window.LRFPwa && window.LRFPwa.reload) window.LRFPwa.reload(); }")
            wait_app_ready(page)
            page.wait_for_timeout(800)
            after_lbl = page.evaluate("LRFBuilt.label")
            upd_calls = int(page.evaluate("sessionStorage.getItem('__lrf_upd') || '0'"))
            newer_dot = page.evaluate("!!(document.getElementById('buildChip') && document.getElementById('buildChip').dataset.newer)")
            out["changes_abc"] = {
                "start": start_lbl,
                "stillA": still_a,
                "bgNavs": bg_navs,
                "after": after_lbl,
                "disabledAfterClick": disabled_after,
                "updateCalls": upd_calls,
                "navs": len(navs),
                "newerDot": newer_dot,
                "ok": (
                    start_lbl == "0.901"
                    and still_a == "0.901"
                    and bg_navs == 0
                    and after_lbl == "0.903"
                    and len(navs) == 1
                    and not newer_dot
                ),
                "once": disabled_after and upd_calls == 1 and len(navs) == 1,
            }
    except Exception as exc:
        out["changes_abc"] = {"error": str(exc), "ok": False, "once": False}
    finally:
        ctx.close()
        stop_abc_server(srv, state)

    # 3. Offline Reload: with no connection, reloads at once onto the cached copy (B) without calling reg.update()
    srv, state, url = make_abc_server(site_dir)
    ctx = browser.new_context(viewport={"width": 1480, "height": 900})
    page = ctx.new_page()
    page.on("pageerror", lambda e: errors.append(f"offline_reload: {e}"))
    navs = []
    page.on("domcontentloaded", lambda opened: navs.append(opened.url))   # a page loaded; the planner's own steps for Back load nothing
    try:
        start_lbl, still_a, bg_navs = prime_a_then_b(page, url, state, navs)
        if still_a != "0.901" or bg_navs != 0:
            out["offline_reload"] = {"start": start_lbl, "stillA": still_a, "bgNavs": bg_navs, "ok": False}
        else:
            state["build"] = "C"
            ctx.set_offline(True)
            online_flag = page.evaluate("navigator.onLine")
            install_update_spy(page)
            btn = page.locator('#toast [data-hook="toast-action"]')
            btn.wait_for(state="visible", timeout=5000)
            navs.clear()
            t0 = time.monotonic()
            with page.expect_navigation(timeout=10000):
                btn.click()
            wait_app_ready(page)
            elapsed = round(time.monotonic() - t0, 3)
            page.wait_for_timeout(500)
            after_lbl = page.evaluate("LRFBuilt.label")
            upd_calls = int(page.evaluate("sessionStorage.getItem('__lrf_upd') || '0'"))
            out["offline_reload"] = {
                "start": start_lbl,
                "stillA": still_a,
                "bgNavs": bg_navs,
                "online": online_flag,
                "after": after_lbl,
                "elapsed": elapsed,
                "updateCalls": upd_calls,
                "navs": len(navs),
                "ok": (
                    start_lbl == "0.901"
                    and still_a == "0.901"
                    and bg_navs == 0
                    and online_flag is False
                    and after_lbl == "0.902"
                    and elapsed < 3.0
                    and upd_calls == 0
                    and len(navs) == 1
                ),
            }
    except Exception as exc:
        out["offline_reload"] = {"error": str(exc), "ok": False}
    finally:
        ctx.close()
        stop_abc_server(srv, state)

    # 4. Hung update: online, /sw.js never answers -> still reloads onto cached B within a few seconds
    srv, state, url = make_abc_server(site_dir, hang_c=True)
    ctx = browser.new_context(viewport={"width": 1480, "height": 900})
    page = ctx.new_page()
    page.on("pageerror", lambda e: errors.append(f"hung_update: {e}"))
    navs = []
    page.on("domcontentloaded", lambda opened: navs.append(opened.url))   # a page loaded; the planner's own steps for Back load nothing
    try:
        start_lbl, still_a, bg_navs = prime_a_then_b(page, url, state, navs)
        if still_a != "0.901" or bg_navs != 0:
            out["hung_update"] = {"start": start_lbl, "stillA": still_a, "bgNavs": bg_navs, "ok": False}
        else:
            state["build"] = "C"
            btn = page.locator('#toast [data-hook="toast-action"]')
            btn.wait_for(state="visible", timeout=5000)
            navs.clear()
            t0 = time.monotonic()
            with page.expect_navigation(timeout=10000):
                btn.click()
            wait_app_ready(page)
            elapsed = round(time.monotonic() - t0, 3)
            page.wait_for_timeout(500)
            after_lbl = page.evaluate("LRFBuilt.label")
            out["hung_update"] = {
                "start": start_lbl,
                "stillA": still_a,
                "bgNavs": bg_navs,
                "after": after_lbl,
                "elapsed": elapsed,
                "navs": len(navs),
                "ok": (
                    start_lbl == "0.901"
                    and still_a == "0.901"
                    and bg_navs == 0
                    and after_lbl == "0.902"
                    and 4.5 <= elapsed <= 9.5
                    and len(navs) == 1
                ),
            }
    except Exception as exc:
        out["hung_update"] = {"error": str(exc), "ok": False}
    finally:
        ctx.close()
        stop_abc_server(srv, state)

    return out


def reload_summary(res):
    return {
        "toast Reload on A-B-C opens C": bool(res.get("toast_abc", {}).get("ok")),
        "What changed Reload on A-B-C opens C": bool(res.get("changes_abc", {}).get("ok")),
        "pressing Reload twice runs one update and one reload": bool(res.get("changes_abc", {}).get("once")),
        "offline Reload opens cached copy at once": bool(res.get("offline_reload", {}).get("ok")),
        "hung update still reloads within cap": bool(res.get("hung_update", {}).get("ok")),
    }


def make_inc_server(site_dir, use_gzip=True):
    """Serves two builds (A and B) differing by one script (js/ui.js), js/built.js and sw.js, recording every request."""
    orig_built = (site_dir / "js/built.js").read_text(encoding="utf-8")
    orig_ui = (site_dir / STANDS["ui"]).read_text(encoding="utf-8")
    orig_sw = (site_dir / "sw.js").read_text(encoding="utf-8")
    m_ver = re.search(r"const CACHE = 'lrf-([0-9a-f]+)';", orig_sw)
    m_lbl = re.search(r'label:\s*"([^"]+)"', orig_built)
    m_files = re.search(r"const FILES = (\[.*?\]);", orig_sw)
    if not m_ver or not m_lbl or not m_files:
        raise RuntimeError("site_check: could not read version, label or FILES from sw.js / js/built.js")
    orig_ver = m_ver.group(1)
    orig_label = m_lbl.group(1)
    files_count = len(json.loads(m_files.group(1)))
    orig_built_hash = hashlib.sha256(orig_built.encode("utf-8")).hexdigest()
    orig_ui_hash = hashlib.sha256(orig_ui.encode("utf-8")).hexdigest()
    builds = {}
    for tag, label, ver in (
        ("A", "0.911", "111111110001"),
        ("B", "0.912", "222222220002"),
    ):
        built_bytes = orig_built.replace(f'label: "{orig_label}"', f'label: "{label}"', 1).encode("utf-8")
        ui_bytes = (orig_ui + f"\nwindow.__lrfBuildTag = '{tag}';\n").encode("utf-8")
        sw_text = orig_sw.replace(orig_ver, ver)
        sw_text = sw_text.replace(orig_built_hash, hashlib.sha256(built_bytes).hexdigest(), 1)
        sw_text = sw_text.replace(orig_ui_hash, hashlib.sha256(ui_bytes).hexdigest(), 1)
        builds[tag] = {
            "label": label,
            "ver": ver,
            "built": built_bytes,
            "ui": ui_bytes,
            "sw": sw_text.encode("utf-8"),
        }
    lock = threading.Lock()
    state = {
        "build": "A",
        "reqs": [],
        "fail_b_built": False,
        "hold_b_built": False,
        "b_built_arrived": threading.Event(),
        "release_b": threading.Event(),
        "files_count": files_count,
        "builds": builds,
    }

    class IncHandler(http.server.SimpleHTTPRequestHandler):
        def __init__(self, *args, **kwargs):
            super().__init__(*args, directory=str(site_dir), **kwargs)

        def log_message(self, *args):
            pass

        def send_bytes(self, data, ctype, compress=False):
            body = data
            gzipped = False
            if compress and use_gzip and "gzip" in self.headers.get("Accept-Encoding", ""):
                body = gzip.compress(data)
                gzipped = True
            try:
                self.send_response(200)
                self.send_header("Content-Type", ctype)
                if gzipped:
                    self.send_header("Content-Encoding", "gzip")
                    self.send_header("Vary", "Accept-Encoding")
                self.send_header("Cache-Control", "no-store")
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)
            except OSError:
                pass

        def do_GET(self):
            with lock:
                state["reqs"].append(self.path)
            p = urlparse(self.path).path
            tag = state["build"]
            cur = builds[tag]
            if tag == "B" and p == "/js/built.js":
                if state["fail_b_built"]:
                    try:
                        self.send_response(500)
                        self.send_header("Content-Type", "text/plain")
                        self.send_header("Content-Length", "11")
                        self.end_headers()
                        self.wfile.write(b"failed half")
                    except OSError:
                        pass
                    return
                if state["hold_b_built"]:
                    state["b_built_arrived"].set()
                    state["release_b"].wait(timeout=15)
            if p == "/js/built.js":
                self.send_bytes(cur["built"], "application/javascript; charset=utf-8", compress=True)
                return
            if p == "/" + STANDS["ui"]:
                self.send_bytes(cur["ui"], "application/javascript; charset=utf-8", compress=True)
                return
            if p == "/sw.js":
                self.send_bytes(cur["sw"], "application/javascript; charset=utf-8", compress=False)
                return
            rel = p.lstrip("/") or "index.html"
            fp = site_dir / rel
            if fp.is_file():
                ctype = self.guess_type(str(fp))
                compress = fp.suffix in (".js", ".html", ".css", ".webmanifest")
                self.send_bytes(fp.read_bytes(), ctype, compress=compress)
                return
            try:
                super().do_GET()
            except OSError:
                pass

    class QuietServer(http.server.ThreadingHTTPServer):
        def handle_error(self, request, client_address):
            exc = sys.exc_info()[1]
            if isinstance(exc, OSError):
                return
            super().handle_error(request, client_address)

    srv = QuietServer(("127.0.0.1", 0), IncHandler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, state, lock, f"http://127.0.0.1:{srv.server_address[1]}/index.html"


def stop_inc_server(srv, state):
    state["release_b"].set()
    srv.shutdown()
    srv.server_close()


def take_reqs(state, lock):
    with lock:
        got = list(state["reqs"])
        state["reqs"].clear()
    return got


def open_build_a(page, url):
    page.goto(url)
    wait_app_ready(page)
    page.wait_for_function(
        "navigator.serviceWorker.controller && navigator.serviceWorker.controller.state === 'activated'",
        timeout=20000,
    )
    page.wait_for_timeout(300)


def run_incremental_checks(browser, site_dir, errors):
    """Verifies #266 part 1: first visit, changed-only fetches, failed halfway, missing/damaged cache, two tabs, and offline reopen."""
    out = {}
    ver_a = "111111110001"
    ver_b = "222222220002"
    cache_a = f"lrf-{ver_a}"
    cache_b = f"lrf-{ver_b}"
    want_changed = sorted(["/sw.js", f"/js/built.js?v={ver_b}", f"/{STANDS['ui']}?v={ver_b}"])

    # 1. First visit + incremental update (1 script + built.js changed) + offline reopen
    srv, state, lock, url = make_inc_server(site_dir, use_gzip=True)
    ctx = browser.new_context(viewport={"width": 1480, "height": 900})
    page = ctx.new_page()
    case_errs = []
    page.on("pageerror", lambda e: (case_errs.append(str(e)), errors.append(f"inc_only_changed: {e}")))
    try:
        open_build_a(page, url)
        first_reqs = take_reqs(state, lock)
        first_sw_fetches = [r for r in first_reqs if f"?v={ver_a}" in r]
        cache_a_count = page.evaluate(f"caches.open('{cache_a}').then(c => c.keys()).then(k => k.length)")
        lbl_a = page.evaluate("LRFBuilt.label")
        tag_a = page.evaluate("window.__lrfBuildTag")
        state["build"] = "B"
        page.evaluate("navigator.serviceWorker.getRegistration().then(r => r.update())")
        page.wait_for_function(
            "document.getElementById('buildChip') && document.getElementById('buildChip').dataset.newer === '1'"
            " && navigator.serviceWorker.controller && navigator.serviceWorker.controller.state === 'activated'",
            timeout=20000,
        )
        page.wait_for_timeout(300)
        update_reqs = sorted(take_reqs(state, lock))
        caches_after = page.evaluate("caches.keys()")
        cache_b_count = page.evaluate(f"caches.open('{cache_b}').then(c => c.keys()).then(k => k.length)")
        ctx.set_offline(True)
        page.reload()
        wait_app_ready(page)
        lbl_b = page.evaluate("LRFBuilt.label")
        tag_b = page.evaluate("window.__lrfBuildTag")
        fonts_b = page.evaluate("Promise.all([...document.fonts].map(f => f.load())).then(fs => fs.filter(f => f.status === 'loaded').length)")
        out["only_changed"] = {
            "firstSwFetches": len(first_sw_fetches),
            "filesCount": state["files_count"],
            "cacheACount": cache_a_count,
            "lblA": lbl_a,
            "tagA": tag_a,
            "updateReqs": update_reqs,
            "cachesAfter": caches_after,
            "cacheBCount": cache_b_count,
            "lblB": lbl_b,
            "tagB": tag_b,
            "fontsB": fonts_b,
            "errors": case_errs,
            "first_ok": (
                len(first_sw_fetches) == state["files_count"]
                and cache_a_count == state["files_count"]
                and lbl_a == "0.911"
                and tag_a == "A"
            ),
            "ok": (
                update_reqs == want_changed
                and caches_after == [cache_b]
                and cache_b_count == state["files_count"]
                and lbl_b == "0.912"
                and tag_b == "B"
                and fonts_b >= 3
                and not case_errs
            ),
        }
    except Exception as exc:
        out["only_changed"] = {"error": str(exc), "first_ok": False, "ok": False}
    finally:
        ctx.close()
        stop_inc_server(srv, state)

    # 2. Failed download half way: old cache intact, partial cache deleted, opens old build offline, recovers on retry
    srv, state, lock, url = make_inc_server(site_dir, use_gzip=True)
    ctx = browser.new_context(viewport={"width": 1480, "height": 900})
    page = ctx.new_page()
    case_errs = []
    page.on("pageerror", lambda e: (case_errs.append(str(e)), errors.append(f"inc_failed_halfway: {e}")))
    try:
        open_build_a(page, url)
        take_reqs(state, lock)
        state["build"] = "B"
        state["fail_b_built"] = True
        fail_state = page.evaluate(
            """async () => {
              const reg = await navigator.serviceWorker.getRegistration();
              return await new Promise((resolve, reject) => {
                const timer = setTimeout(() => reject(new Error('timeout waiting for failed install')), 15000);
                const watch = w => {
                  if (!w) return;
                  const onState = () => {
                    if (w.state === 'redundant' || w.state === 'activated') {
                      clearTimeout(timer);
                      resolve(w.state);
                    }
                  };
                  w.addEventListener('statechange', onState);
                  onState();
                };
                reg.addEventListener('updatefound', () => watch(reg.installing), { once: true });
                reg.update().catch(err => { clearTimeout(timer); reject(err); });
              });
            }"""
        )
        page.wait_for_timeout(300)
        caches_after_fail = page.evaluate("caches.keys()")
        cache_a_after_fail = page.evaluate(f"caches.open('{cache_a}').then(c => c.keys()).then(k => k.length)")
        newer_after_fail = page.evaluate("!!(document.getElementById('buildChip') && document.getElementById('buildChip').dataset.newer)")
        ctx.set_offline(True)
        page.reload()
        wait_app_ready(page)
        offline_lbl_a = page.evaluate("LRFBuilt.label")
        offline_tag_a = page.evaluate("window.__lrfBuildTag")
        # Back online and server healthy -> retry succeeds incrementally and opens B offline
        ctx.set_offline(False)
        state["fail_b_built"] = False
        take_reqs(state, lock)
        page.evaluate("navigator.serviceWorker.getRegistration().then(r => r.update())")
        page.wait_for_function(
            "document.getElementById('buildChip') && document.getElementById('buildChip').dataset.newer === '1'"
            " && navigator.serviceWorker.controller && navigator.serviceWorker.controller.state === 'activated'",
            timeout=20000,
        )
        page.wait_for_timeout(300)
        retry_reqs = sorted(take_reqs(state, lock))
        ctx.set_offline(True)
        page.reload()
        wait_app_ready(page)
        recovered_lbl = page.evaluate("LRFBuilt.label")
        recovered_tag = page.evaluate("window.__lrfBuildTag")
        out["failed_halfway"] = {
            "failState": fail_state,
            "cachesAfterFail": caches_after_fail,
            "cacheAAfterFail": cache_a_after_fail,
            "newerAfterFail": newer_after_fail,
            "offlineLblA": offline_lbl_a,
            "offlineTagA": offline_tag_a,
            "retryReqs": retry_reqs,
            "recoveredLbl": recovered_lbl,
            "recoveredTag": recovered_tag,
            "errors": case_errs,
            "ok": (
                fail_state == "redundant"
                and caches_after_fail == [cache_a]
                and cache_a_after_fail == state["files_count"]
                and not newer_after_fail
                and offline_lbl_a == "0.911"
                and offline_tag_a == "A"
                and retry_reqs == want_changed
                and recovered_lbl == "0.912"
                and recovered_tag == "B"
                and not case_errs
            ),
        }
    except Exception as exc:
        out["failed_halfway"] = {"error": str(exc), "ok": False}
    finally:
        ctx.close()
        stop_inc_server(srv, state)

    # 3. Missing or damaged cached file: missing, corrupt bytes and non-200 entries are re-fetched; healthy files reused
    srv, state, lock, url = make_inc_server(site_dir, use_gzip=True)
    ctx = browser.new_context(viewport={"width": 1480, "height": 900})
    page = ctx.new_page()
    case_errs = []
    page.on("pageerror", lambda e: (case_errs.append(str(e)), errors.append(f"inc_damaged: {e}")))
    try:
        open_build_a(page, url)
        page.evaluate(
            f"""async () => {{
              const c = await caches.open('{cache_a}');
              await c.delete(new Request('{STANDS["find"]}'));
              await c.put(new Request('{STANDS["guide"]}'), new Response('/* damaged */', {{
                status: 200,
                headers: {{ 'Content-Type': 'application/javascript; charset=utf-8' }}
              }}));
              const rails = await c.match(new Request('{STANDS["rails"]}'));
              const railsBuf = await rails.arrayBuffer();
              await c.put(new Request('{STANDS["rails"]}'), new Response(railsBuf, {{
                status: 500,
                headers: {{ 'Content-Type': 'application/javascript; charset=utf-8' }}
              }}));
            }}"""
        )
        take_reqs(state, lock)
        state["build"] = "B"
        page.evaluate("navigator.serviceWorker.getRegistration().then(r => r.update())")
        page.wait_for_function(
            "document.getElementById('buildChip') && document.getElementById('buildChip').dataset.newer === '1'"
            " && navigator.serviceWorker.controller && navigator.serviceWorker.controller.state === 'activated'",
            timeout=20000,
        )
        page.wait_for_timeout(300)
        dmg_reqs = sorted(take_reqs(state, lock))
        want_dmg = sorted([
            "/sw.js",
            f"/js/built.js?v={ver_b}",
            f"/{STANDS['find']}?v={ver_b}",
            f"/{STANDS['guide']}?v={ver_b}",
            f"/{STANDS['rails']}?v={ver_b}",
            f"/{STANDS['ui']}?v={ver_b}",
        ])
        ctx.set_offline(True)
        page.reload()
        wait_app_ready(page)
        repaired = page.evaluate(
            "({ label: LRFBuilt.label, tag: window.__lrfBuildTag, find: typeof window.LRFFind === 'object', guide: typeof window.LRFGuide === 'object', rails: typeof window.LRFRails === 'object' })"
        )
        out["missing_or_damaged"] = {
            "dmgReqs": dmg_reqs,
            "repaired": repaired,
            "errors": case_errs,
            "ok": (
                dmg_reqs == want_dmg
                and repaired.get("label") == "0.912"
                and repaired.get("tag") == "B"
                and repaired.get("find") is True
                and repaired.get("guide") is True
                and repaired.get("rails") is True
                and not case_errs
            ),
        }
    except Exception as exc:
        out["missing_or_damaged"] = {"error": str(exc), "ok": False}
    finally:
        ctx.close()
        stop_inc_server(srv, state)

    # 4. Two tabs open on the old build: mid-install reload gets pure A; post-install both tabs stay alive; offline reload opens B
    srv, state, lock, url = make_inc_server(site_dir, use_gzip=True)
    ctx = browser.new_context(viewport={"width": 1480, "height": 900})
    tab1 = ctx.new_page()
    tab2 = ctx.new_page()
    case_errs = []
    tab1.on("pageerror", lambda e: (case_errs.append(f"t1: {e}"), errors.append(f"inc_two_tabs_t1: {e}")))
    tab2.on("pageerror", lambda e: (case_errs.append(f"t2: {e}"), errors.append(f"inc_two_tabs_t2: {e}")))
    try:
        open_build_a(tab1, url)
        open_build_a(tab2, url)
        take_reqs(state, lock)
        state["build"] = "B"
        state["hold_b_built"] = True
        tab1.evaluate("void navigator.serviceWorker.getRegistration().then(r => r.update())")
        mid_arrived = state["b_built_arrived"].wait(timeout=10)
        cache_a_mid = tab2.evaluate(f"caches.open('{cache_a}').then(c => c.keys()).then(k => k.length)")
        tab2.reload()
        wait_app_ready(tab2)
        mid_t2 = tab2.evaluate("({ label: LRFBuilt.label, tag: window.__lrfBuildTag })")
        state["release_b"].set()
        for tab in (tab1, tab2):
            tab.wait_for_function(
                "document.getElementById('buildChip') && document.getElementById('buildChip').dataset.newer === '1'"
                " && navigator.serviceWorker.controller && navigator.serviceWorker.controller.state === 'activated'",
                timeout=20000,
            )
        tab1.wait_for_timeout(300)
        before_reload_t1 = tab1.evaluate("({ label: LRFBuilt.label, tag: window.__lrfBuildTag })")
        before_reload_t2 = tab2.evaluate("({ label: LRFBuilt.label, tag: window.__lrfBuildTag })")
        tab1.reload()
        wait_app_ready(tab1)
        after_t1 = tab1.evaluate("({ label: LRFBuilt.label, tag: window.__lrfBuildTag })")
        still_t2 = tab2.evaluate("({ label: LRFBuilt.label, tag: window.__lrfBuildTag })")
        ctx.set_offline(True)
        tab2.reload()
        wait_app_ready(tab2)
        offline_t2 = tab2.evaluate("({ label: LRFBuilt.label, tag: window.__lrfBuildTag })")
        out["two_tabs"] = {
            "midArrived": mid_arrived,
            "cacheAMid": cache_a_mid,
            "midT2": mid_t2,
            "beforeReloadT1": before_reload_t1,
            "beforeReloadT2": before_reload_t2,
            "afterT1": after_t1,
            "stillT2": still_t2,
            "offlineT2": offline_t2,
            "errors": case_errs,
            "ok": (
                mid_arrived is True
                and cache_a_mid == state["files_count"]
                and mid_t2 == {"label": "0.911", "tag": "A"}
                and before_reload_t1 == {"label": "0.911", "tag": "A"}
                and before_reload_t2 == {"label": "0.911", "tag": "A"}
                and after_t1 == {"label": "0.912", "tag": "B"}
                and still_t2 == {"label": "0.911", "tag": "A"}
                and offline_t2 == {"label": "0.912", "tag": "B"}
                and not case_errs
            ),
        }
    except Exception as exc:
        out["two_tabs"] = {"error": str(exc), "ok": False}
    finally:
        ctx.close()
        stop_inc_server(srv, state)

    return out


def incremental_summary(res):
    return {
        "first visit caches every file of the build": bool(res.get("only_changed", {}).get("first_ok")),
        "update fetches only changed scripts and opens offline": bool(res.get("only_changed", {}).get("ok")),
        "failed download half way keeps old offline build intact": bool(res.get("failed_halfway", {}).get("ok")),
        "missing or damaged cached file is fetched fresh": bool(res.get("missing_or_damaged", {}).get("ok")),
        "two tabs open on old build stay intact through update and offline reload": bool(res.get("two_tabs", {}).get("ok")),
    }


def run_faults(site_dir):
    """Deliberate faults proving each reload-update and incremental-cache check catches the fault it guards against."""
    faults = [
        (
            "reload",
            "toast Reload skips update check",
            "js/pwa.js",
            "{ label: 'Reload', run: reloadNewest }",
            "{ label: 'Reload', run: () => location.reload() }",
            "toast Reload on A-B-C opens C",
        ),
        (
            "reload",
            "What changed Reload skips update check",
            "js/changes.js",
            "onclick: reloadNow",
            "onclick: () => root.location.reload()",
            "What changed Reload on A-B-C opens C",
        ),
        (
            "reload",
            "pressing Reload twice runs update twice",
            "js/pwa.js",
            "    if (reloading) return;\n    reloading = true;",
            "    reloading = true;",
            "pressing Reload twice runs one update and one reload",
        ),
        (
            "reload",
            "What changed Reload stays enabled after press",
            "js/changes.js",
            "    if (ev && ev.currentTarget) ev.currentTarget.disabled = true;",
            "    /* disabled guard dropped */",
            "pressing Reload twice runs one update and one reload",
        ),
        (
            "reload",
            "offline Reload still asks for an update",
            "js/pwa.js",
            "    if (navigator.onLine === false) {",
            "    if (false) {",
            "offline Reload opens cached copy at once",
        ),
        (
            "reload",
            "background controllerchange reloads unasked (loop guard dropped)",
            "js/pwa.js",
            "    if (reloading) {",
            "    if (hadCopy) {",
            "toast Reload on A-B-C opens C",
        ),
        (
            "reload",
            "hung update has no wait cap",
            "js/pwa.js",
            "    reloadTimer = setTimeout(finishReload, WAIT_MS);",
            "    /* wait cap dropped */",
            "hung update still reloads within cap",
        ),
        (
            "incremental",
            "incremental update re-fetches every file",
            "sw.js",
            "  if (!oldCaches.length || !hash || !self.crypto || !self.crypto.subtle) return null;",
            "  return null;",
            "update fetches only changed scripts and opens offline",
        ),
        (
            "incremental",
            "damaged cached file copied without checking hash",
            "sw.js",
            "      if (await digest(buf) === hash) return copy;",
            "      if (buf) return copy;",
            "missing or damaged cached file is fetched fresh",
        ),
        (
            "incremental",
            "failed install leaves half-built cache behind",
            "sw.js",
            "    await caches.delete(CACHE).catch(() => {});",
            "    /* cleanup dropped */",
            "failed download half way keeps old offline build intact",
        ),
    ]
    caught, missed, broken = [], [], []
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
        try:
            base_errors = []
            base = {
                **reload_summary(run_reload_checks(browser, site_dir, base_errors)),
                **incremental_summary(run_incremental_checks(browser, site_dir, base_errors)),
            }
            base_bad = [k for k, v in base.items() if not v]
            if base_bad or base_errors:
                print(json.dumps({"faults": len(faults), "caught": 0, "missed": [f[1] for f in faults], "broken": [f"unfaulted failed: {base_bad} {base_errors}"]}))
                sys.exit(1)
            for suite, name, rel, was, new, must_fail in faults:
                with tempfile.TemporaryDirectory(prefix="lrf-site-fault-") as td:
                    copy = Path(td) / "site"
                    shutil.copytree(
                        site_dir,
                        copy,
                        ignore=shutil.ignore_patterns(".git", "tests", "tools", "worker", "node_modules", ".github", ".agents"),
                    )
                    target = copy / rel
                    text = target.read_text(encoding="utf-8")
                    if text.count(was) != 1 or was == new:
                        broken.append(name)
                        print(f"BROKEN {name} :: matched {text.count(was)} times", flush=True)
                        continue
                    target.write_text(text.replace(was, new, 1), encoding="utf-8")
                    f_errors = []
                    if suite == "reload":
                        res = reload_summary(run_reload_checks(browser, copy, f_errors))
                    else:
                        res = incremental_summary(run_incremental_checks(browser, copy, f_errors))
                    if not res.get(must_fail):
                        caught.append(name)
                        print(f"caught {name} :: {must_fail}", flush=True)
                    else:
                        missed.append(name)
                        print(f"MISSED {name} :: {must_fail} still passed ({res})", flush=True)
        finally:
            browser.close()
    result = {"faults": len(faults), "caught": len(caught), "missed": missed, "broken": broken}
    print(json.dumps(result))
    sys.exit(0 if len(caught) == len(faults) and not missed and not broken else 1)


if len(sys.argv) >= 3 and sys.argv[1] == "--faults":
    run_faults(Path(sys.argv[2]))

site, backup = Path(sys.argv[1]), sys.argv[2]
server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(site)))
threading.Thread(target=server.serve_forever, daemon=True).start()
url = f"http://127.0.0.1:{server.server_address[1]}/index.html"
out, errors = {}, []
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    context = browser.new_context(viewport={"width": 1480, "height": 900})
    page = context.new_page()
    page.on("pageerror", lambda e: errors.append(str(e)))
    ready = lambda: (page.wait_for_function("window.LRFApp && LRFApp.state.ready", timeout=20000), page.wait_for_timeout(700))
    js = lambda expr: page.evaluate(f"(() => {{ const A = LRFApp, S = A.state; return {expr}; }})()")
    page.goto(url); ready()
    out["first"] = js("({sample: A.isSample(), plantings: S.plan.plantings.length, welcome: !!document.querySelector('.welcome'), strip: !document.getElementById('firstRun').hidden && /No plan of yours is in this browser/.test(document.getElementById('firstRun').textContent), fonts: [...document.fonts].filter(f => f.status === 'loaded').map(f => f.family).sort().join(','), manifest: !!document.querySelector('link[rel=manifest]')})")
    page.set_input_files("#importFile", backup)
    page.wait_for_timeout(3500)
    try: page.wait_for_function("LRFThumbs.count() >= 100 && /Saved/.test(document.getElementById('saveState').textContent)", timeout=90000)   # variety photos are read after the plan is shown
    except Exception: pass
    out["photos"] = page.evaluate("({thumbs: LRFThumbs.count(), withPhoto: LRFApp.state.plan.varieties.filter(v => v.photo && v.photo.sha256).length, bytes: JSON.stringify(LRFThumbs.all()).length})")
    out["imported"] = js("({plantings: S.plan.plantings.length, attic: S.plan.lrfNext.attic, image: !!(S.plan.lrfNext.mapImage), stripGone: document.getElementById('firstRun').hidden, save: document.getElementById('saveState').textContent, toast: document.querySelector('#toast span').textContent})")
    page.evaluate("navigator.serviceWorker.ready.then(() => true)")
    page.wait_for_timeout(1500)
    out["worker"] = page.evaluate("navigator.serviceWorker.getRegistration().then(r => !!(r && r.active))")
    page.reload(); ready(); page.wait_for_timeout(800)
    out["reloaded"] = js("({plantings: S.plan.plantings.length, photo: (document.getElementById('mapPhoto').getAttribute('href') || '').slice(0, 5), shown: document.getElementById('mapPhoto').style.display !== 'none', varieties: S.plan.varieties.length})")
    context.set_offline(True)
    page.reload(); ready(); page.wait_for_timeout(800)
    out["offline"] = js("({plantings: S.plan.plantings.length, photo: (document.getElementById('mapPhoto').getAttribute('href') || '').slice(0, 5), beds: LRFMapPage.lay().gardens.reduce((n, g) => n + g.beds.length + (g.holds || []).length, 0), fonts: [...document.fonts].filter(f => f.status === 'loaded').length})")
    out["export"] = page.evaluate("(async () => { const A = LRFApp; try { const IO = LRFPlanIO; return 'ok'; } catch (e) { return String(e); } })()")
    go(page, 'seeds'); page.wait_for_timeout(500)
    out["seeds_offline"] = page.evaluate("""(async () => { const A = LRFApp, S = A.state, v = S.plan.varieties.find(v => v.url && v.catalogDtm), rec = await A.varietyRecord(v.id);
      const r = LRFReader.readPasted('Days To Maturity\\n55 days\\nDAYS TO MATURITY: From transplanting.', 'https://www.johnnyseeds.com/x-1.html', 'Offline Test');
      await A.loadInventory(); await new Promise(r => setTimeout(r, 400));
      return {thumbs: LRFThumbs.count(), photosShown: document.querySelectorAll('#sdBody [data-variety] .thumb img').length, stock: Object.keys(A.stockNow()).length, stockInPlan: !!S.plan.seedInventory, rows: document.querySelectorAll('#sdBody [data-variety]').length, live: S.plan.varieties.filter(v => v.active !== false && !v.deleted).length, need: LRFSeedLib.required(S.engine).rows.length, savedPageText: !!(rec && rec.catalogSourceText), pasted: r.facts.maturity.min, basis: r.facts.maturityBasis}; })()""")
    # a packet entered on a variety's card, with the network still off, is kept on this device
    row = js("(() => { const st = LRFApp.stockNow(), r = LRFSeedLib.required(LRFApp.state.engine).rows.find(r => r.variety && r.unit === 'seeds' && r.toSow > 60 && !st[r.key]); return r.variety.id; })()")
    line = f'#sdBody [data-variety="{row}"] .np-sd-name'
    page.click(line); page.fill("#scLotAmount", "40"); page.click('[data-hook="seed-lot-add"]'); page.wait_for_timeout(900)
    page.reload(); page.wait_for_function("window.LRFApp && LRFApp.state.ready"); page.wait_for_timeout(700)
    go(page, 'seeds'); page.wait_for_timeout(500)
    page.click(line); page.wait_for_selector('#sdPanel [data-hook="seed-card"]')
    out["stock_kept_offline"] = js(f"({{onHand: (LRFApp.stockNow()['v:{row}|seeds'] || {{}}).onHand, shown: document.querySelector('[data-hook=\"seed-card-stock\"]').textContent, save: document.getElementById('saveState').textContent}})")
    # vendor sizes come from the backup's own lists; a sowing recorded with the network still off draws that lot down
    out["sizes_offline"] = js("({sized: [...document.querySelectorAll('#sdBody .c-buy')].filter(c => / of /.test(c.textContent)).length, shippedLists: Object.keys(S.packsBase).length})")
    # on the variety's card its plantings stand a day at a time (js/seedcard.js)
    page.locator('#sdPanel [data-hook="seed-day-open"]').first.click(); page.wait_for_selector("#sdPanel [data-sowfor]")
    page.locator("#sdPanel [data-sowfor]").first.click(); page.wait_for_selector("#sdPanel .sow")
    used = page.evaluate("+document.querySelector('#sdPanel [data-sow=\"quantity\"]').value")
    page.click('#sdPanel [data-sow="record"]'); page.wait_for_timeout(1200)
    page.reload(); page.wait_for_function("window.LRFApp && LRFApp.state.ready"); page.wait_for_timeout(700)
    out["sowing_kept_offline"] = js(f"(() => {{ const p = S.plan.plantings.find(p => p.done && p.workflow && p.workflow.seedUse), lot = S.plan.seedInventory.lots.find(l => l.key === 'v:{row}' && !l.deleted); return {{used: {used}, offStock: p ? p.workflow.seedUse.filter(u => u.lotId).reduce((n, u) => n + u.quantity, 0) : null, lotNow: lot.quantity, useLines: S.plan.seedInventory.adjustments.filter(a => a.kind === 'use').length}}; }})()")
    if len(sys.argv) > 3:
        page.screenshot(path=sys.argv[3])
    context.close()
    out["reload"] = run_reload_checks(browser, site, errors)
    out["incremental"] = run_incremental_checks(browser, site, errors)
    browser.close()
server.shutdown()
out["errors"] = errors
print(json.dumps(out, indent=1))
summary = {
    "no-plan strip at first sight": out["first"].get("strip"),
    "gone once a plan is loaded": out["imported"].get("stripGone"),
    **reload_summary(out["reload"]),
    **incremental_summary(out["incremental"]),
    "errors": len(errors),
}
print(json.dumps(summary))
