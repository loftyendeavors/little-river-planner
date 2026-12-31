"""The weekly look in the engine every iPhone browser uses, Playwright WebKit (#265, #1726): every page of the bar at 1024 wide, every
place of the phone's bar at 390, and three desktop checks run again in this engine. Every page gets a result: one that can't be reached
is a failed row, and the walk goes on.

Exit 1: a page not reached, empty, wider than the screen or with an error, or a check that fails or gives no result.

usage:
  python3 -I tests/weekly_webkit.py <app-dir> [--summary <md>] [--json <json>]
  ENGINE=chromium runs the same walk in Chrome, to try a change to it where WebKit is not installed.
"""
import argparse
import json
import os
import subprocess
import sys
import tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright
sys.path.insert(0, str(Path(__file__).resolve().parent))
from a11y_check import discover_tabs, md_escape, open_bed_card, open_planner, start_server
from pages import go, more

REPO = Path(__file__).resolve().parent.parent
ENGINE = os.environ.get("ENGINE", "webkit")
PLACES = ("today", "map", "nursery", "houses", "field", "harvest", "more")   # the phone's bar: one that is not on the made-up farm's fails
SUITES = (("today-first", "tests/today_first_check.py", {"WIDTH": "1024"}),
          ("map", "tools/map_check.py", {"WIDTHS": "1024"}),
          ("forecast", "tests/forecast_check.py", {"WIDTH": "1024"}))

# Runs an existing Chrome check in WebKit without editing it. WebKit has no clipboard permissions to grant, so no check can read the
# clipboard back: what the planner writes to it is kept for readText. The real clipboard is tried by the checks in Chrome.
CLIPBOARD = """(() => { const c = navigator.clipboard; if (!c) return; let last = '';
  c.writeText = async text => { last = String(text); };
  c.readText = async () => last; })();"""

SHIM = r"""
import runpy, sys
import playwright.sync_api as api

real = api.sync_playwright

class Proxy:
    def __init__(self, of):
        self.of = of
    def __getattr__(self, name):
        return getattr(self.of, name)

class Context(Proxy):
    def grant_permissions(self, permissions, **how):
        kept = [p for p in permissions if not p.startswith("clipboard-")]
        if kept:
            self.of.grant_permissions(kept, **how)

class Browser(Proxy):
    def new_context(self, **how):
        made = self.of.new_context(**how)
        made.add_init_script(CLIPBOARD)
        return Context(made)

class Engine(Proxy):
    def launch(self, **how):
        return Browser(self.of.launch(headless=how.get("headless", True)))

class Playwright(Proxy):
    @property
    def chromium(self):
        return Engine(self.of.webkit)

class Running:
    def __init__(self):
        self.of = real()
    def __enter__(self):
        return Playwright(self.of.__enter__())
    def __exit__(self, *why):
        return self.of.__exit__(*why)

api.sync_playwright = Running
CLIPBOARD = sys.argv[1]
sys.argv = sys.argv[2:]
runpy.run_path(sys.argv[0], run_name="__main__")
"""

DRAWN = """sel => { const el = document.querySelector(sel), r = el && el.getBoundingClientRect();
  return !!r && r.width > 0 && r.height > 0 && (el.innerText.trim().length > 0 || el.querySelectorAll('svg *').length > 0); }"""


def look(page, rows, errors, screen, press, sel=None):
    """Press to a page, wait until it is drawn, and write its row. sel: what holds the page, where it is not the view's own."""
    width = page.viewport_size["width"]
    why, over = "", 0
    try:
        press()
        view = page.evaluate("LRFApp.state.view")
        holds = sel or ("#mapPage" if view == "map" else ".view-" + view)   # the Map is a page of its own, outside the views
        page.wait_for_function(DRAWN, arg=holds, timeout=15000)
        page.evaluate("new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))")
        over = page.evaluate("""([sel, width]) => { const r = document.querySelector(sel).getBoundingClientRect();
            return Math.max(0, Math.round(document.documentElement.scrollWidth - width), Math.round(r.right - width), Math.round(-r.left)); }""", [holds, width])
        if over > 1:
            why = f"{over}px wider than the screen"
    except Exception as err:  # noqa: BLE001 — a page that fails is a row, not the end of the walk
        why = str(err).strip().split("\n")[0][:200] or type(err).__name__
    if errors:   # every error is written once: one from the opening of the planner goes on the first page
        why = "; ".join(([why] if why else []) + errors)[:300]
        errors.clear()
    rows.append({"width": width, "screen": screen, "ok": not why, "why": why})


def wide(browser, url, rows, errors):
    ctx, page = open_planner(browser, url, 1024, 768, False, None, errors)
    tabs = discover_tabs(page)
    if not tabs:
        rows.append({"width": 1024, "screen": "The bar", "ok": False, "why": "no page in it"})
    for tab in tabs:
        def press():
            go(page, tab["view"])
            page.wait_for_function("v => LRFApp.state.view === v", arg=tab["view"], timeout=5000)
        look(page, rows, errors, tab["name"], press)

    def card():
        if not open_bed_card(page, errors, 1024):
            raise AssertionError("the card did not open")
    look(page, rows, errors, "Bed card (floating)", card, '[data-hook="card"]')
    ctx.close()


def phone(browser, url, rows, errors):
    ctx, page = open_planner(browser, url, 390, 844, True, None, errors)
    for place in PLACES:
        key = f'#phoneBar [data-place="{place}"]'

        def press():
            page.click(key, timeout=5000)
            page.wait_for_selector(key + '[aria-current="page"]', timeout=5000)
        name = place.capitalize()
        look(page, rows, errors, name, press, "#morePage" if place == "more" else None)
        if place == "more" or not page.locator(key + '[aria-current="page"]').count():
            continue
        # the place's other pages, in the drawer over the bar: views, or a page's own parts
        beside = page.evaluate("""() => [...document.querySelectorAll('#pageDrawer [data-page]')]
            .filter(b => b.checkVisibility({ visibilityProperty: true })).map(b => [b.dataset.page, b.textContent.trim(), b.getAttribute('aria-current')])""")
        for entry, label, current in beside:
            if current:
                continue

            def part():
                go(page, entry)
                page.wait_for_selector(f'#pageDrawer [data-page="{entry}"][aria-current="page"]', timeout=5000)
            look(page, rows, errors, f"{name}: {label}", part)
    look(page, rows, errors, "More: Forecast", lambda: more(page, "more-forecast"))
    ctx.close()


def suite(name, script, app, extra):
    """One Chrome check run again in this engine; its last line says how it went."""
    command = [sys.executable, "-I"] + (["-c", SHIM, CLIPBOARD] if ENGINE == "webkit" else []) + [str(REPO / script), str(app), tempfile.mkdtemp()]
    try:
        run = subprocess.run(command, capture_output=True, text=True, env={**os.environ, **extra}, timeout=600)
        out = run.stdout + "\n" + run.stderr
        code = run.returncode
    except subprocess.TimeoutExpired:
        out, code = "no end after 600 s", 124
    said = None
    at = out.rfind('{"passed"')
    if at >= 0:
        try:
            said = json.loads(out[at:].splitlines()[0])
        except ValueError:
            said = None
    failed = said.get("failed", []) if said else ["no result"]
    if said and code and not failed:
        failed = [f"ended with {code}"]
    return {"name": name, "passed": said and said.get("passed"), "of": said and said.get("of"), "failed": failed,
            "said": [line for line in out.splitlines() if line.startswith("FAIL ")][:8] or ([] if said else [out.strip()[-600:]])}


def markdown(version, rows, suites):
    good = sum(1 for r in rows if r["ok"])
    lines = [f"## Safari engine (Playwright {ENGINE} {version})", "",
             f"The made-up farm. **{good} of {len(rows)} pages** drawn and fitting; "
             f"**{sum(1 for s in suites if not s['failed'])} of {len(suites)} checks** passed.", "",
             "| Width | Page | Result |", "|---:|---|---|"]
    lines += [f"| {r['width']} | {md_escape(r['screen'])} | {'ok' if r['ok'] else 'FAIL: ' + md_escape(r['why'])} |" for r in rows]
    lines += ["", "| Check at 1024 | Passed | Of | Failed |", "|---|---:|---:|---|"]
    lines += [f"| `{s['name']}` | {s['passed']} | {s['of']} | {md_escape('; '.join(s['failed'])) or 'none'} |" for s in suites]
    for s in suites:
        if s["failed"] and s["said"]:
            lines += ["", f"`{s['name']}`:"] + [f"- {md_escape(line)[:400]}" for line in s["said"]]
    return "\n".join(lines) + "\n"


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("app", help="App folder or built site directory")
    parser.add_argument("--summary", help="Append the Markdown summary to this file")
    parser.add_argument("--json", dest="json_out", help="Write the results to this file")
    args = parser.parse_args()
    app = Path(args.app).resolve()
    server, url = start_server(app)
    rows, errors = [], []
    with sync_playwright() as pw:
        browser = pw.webkit.launch() if ENGINE == "webkit" else pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
        version = browser.version
        for width, walk in ((1024, wide), (390, phone)):
            try:
                walk(browser, url, rows, errors)
            except Exception as err:  # noqa: BLE001 — the planner did not open at all at this width
                errors.insert(0, str(err).split("\n")[0])
            if errors:   # the planner did not open, or an error came after the last page
                rows.append({"width": width, "screen": "The walk", "ok": False, "why": "; ".join(errors)[:300]})
                errors.clear()
        browser.close()
    server.shutdown()
    suites = [suite(name, script, app, extra) for name, script, extra in SUITES]
    text = markdown(version, rows, suites)
    print(text)
    if args.summary:
        with open(args.summary, "a", encoding="utf-8") as handle:
            handle.write(text)
    if args.json_out:
        Path(args.json_out).write_text(json.dumps({"version": version, "pages": rows, "suites": suites}, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    sys.exit(0 if all(r["ok"] for r in rows) and not any(s["failed"] for s in suites) else 1)


if __name__ == "__main__":
    main()
