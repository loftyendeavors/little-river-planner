"""Accessibility sweep (axe-core, WCAG 2.1 A and AA) over the planner on the made-up farm (#265).

Reads every visible page main has today at 1280 and 390 wide, plus the bed card and the Save menu open,
using vendored axe-core (tests/vendor/axe.min.js). Lists findings by page and rule, and compares against
the first findings of Dec 9, 2026 (gone, still there, new).

Findings do not fail the run: exit code is 0 whenever the sweep completes without a page or runner error,
and 1 only when the page, a screen, or axe-core itself fails to run.

usage:
  python3 -I tests/a11y_check.py <app-dir-or-built-site> [backup.zip] [--summary <md>] [--json <json>]
"""
import argparse
import functools
import http.server
import json
import os
import sys
import threading
from pathlib import Path
from playwright.sync_api import sync_playwright
sys.path.insert(0, str(Path(__file__).resolve().parent))
from pages import save_menu, full_planner

REPO = Path(__file__).resolve().parent.parent
AXE_PATH = REPO / "tests" / "vendor" / "axe.min.js"

# Mid-season date matching screens_check.py and layout_check.py so every screen has live farm data.
FAKE_DATE = (
    "(() => {"
    " const R = Date;"
    " const off = new R(2027, 5, 9, 10).getTime() - R.now();"
    " class D extends R {"
    "   constructor(...a) { if (a.length) super(...a); else super(R.now() + off); }"
    "   static now() { return R.now() + off; }"
    " }"
    " window.Date = D;"
    "})();"
)

WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]

# First findings recorded on issue #265 on Dec 9, 2026 (main bf11643, axe-core 4.10.3, WCAG 2.1 A and AA).
DEC9_BASELINE = {
    "nested-interactive": {
        "impact": "serious",
        "elements": 51,
        "where": "Crop library rows (.lib-row[role=\"button\"]) on Map, Timeline, bed card, Save menu at 1280",
    },
    "aria-prohibited-attr": {
        "impact": "serious",
        "elements": 15,
        "where": "Timeline openings (div[data-opening]) at 1280",
    },
}


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def start_server(target_dir):
    handler = functools.partial(QuietHandler, directory=str(target_dir))
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    port = server.server_address[1]
    return server, f"http://127.0.0.1:{port}/index.html"


def route_own_fonts(page):
    fonts_css = REPO / "css" / "fonts.css"
    if not fonts_css.exists():
        return
    sheet = fonts_css.read_text(encoding="utf-8").replace(
        "url(../fonts/",
        "url(https://fonts.gstatic.com/own/",
    )

    def serve_css(route):
        route.fulfill(status=200, content_type="text/css", body=sheet)

    def serve_woff2(route):
        filename = route.request.url.rsplit("/", 1)[1]
        font_file = REPO / "fonts" / filename
        if font_file.exists():
            route.fulfill(
                status=200,
                content_type="font/woff2",
                headers={"access-control-allow-origin": "*"},
                body=font_file.read_bytes(),
            )
        else:
            route.abort()

    page.route("https://fonts.googleapis.com/**", serve_css)
    page.route("https://fonts.gstatic.com/own/*", serve_woff2)


def wait_settled(page):
    page.evaluate(
        """async () => {
            await Promise.all([...document.fonts].map(f => f.load().catch(() => null)));
            await document.fonts.ready;
            await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
        }"""
    )


def open_planner(browser, url, width, height, phone, backup, errors):
    ctx = browser.new_context(
        viewport={"width": width, "height": height},
        color_scheme="light",
        service_workers="block",
        is_mobile=phone,
        has_touch=phone,
    )
    page = ctx.new_page()
    route_own_fonts(page)
    page.add_init_script(FAKE_DATE)
    page.on("pageerror", lambda err: errors.append(f"{width}px pageerror: {err}"))

    def on_console(msg):
        if msg.type != "error":
            return
        text = msg.text
        if "fonts.g" in text or "ERR_" in text or "Failed to load resource" in text:
            return
        errors.append(f"{width}px console.error: {text}")

    page.on("console", on_console)
    page.goto(url, timeout=60000)
    page.wait_for_function("window.LRFApp && LRFApp.state.ready", timeout=60000)
    page.wait_for_timeout(500)

    if backup and page.evaluate("LRFApp.isSample()"):
        page.set_input_files("#importFile", str(backup))
        page.wait_for_timeout(400)
        if page.locator("dialog[open] .btn.primary").count():
            page.locator("dialog[open] .btn.primary").click()
        page.wait_for_function(
            "LRFApp.state.plan.plantings.length > 600 && !LRFApp.isSample()",
            timeout=60000,
        )
        page.wait_for_timeout(800)

    page.wait_for_function(
        "/^Saved/.test((document.querySelector('[data-hook=\"save-state\"]') || {}).textContent || '')",
        timeout=60000,
    )
    wait_settled(page)
    return ctx, page


def run_axe_on(page, axe_js):
    if not page.evaluate("() => Boolean(window.axe)"):
        page.add_script_tag(content=axe_js)
    return page.evaluate(
        """async (tags) => {
            const res = await axe.run(document, {
                runOnly: { type: 'tag', values: tags }
            });
            return {
                version: axe.version,
                violations: res.violations.map(v => ({
                    id: v.id,
                    impact: v.impact || 'unknown',
                    help: v.help,
                    count: v.nodes.length,
                    samples: v.nodes.slice(0, 3).map(n => ({
                        target: n.target,
                        html: (n.html || '').slice(0, 180),
                        summary: (n.failureSummary || '').replace(/\\s+/g, ' ').trim().slice(0, 220)
                    }))
                }))
            };
        }""",
        WCAG_TAGS,
    )


def discover_tabs(page):
    return page.evaluate(
        """() => [...document.querySelectorAll('[data-hook="view-tab"]')]
            .filter(btn => !btn.hidden)
            .map(btn => ({
                view: btn.dataset.viewBtn,
                name: btn.textContent.trim()
            }))"""
    )


def audit_screen(page, axe_js, width, label, view, screens):
    wait_settled(page)
    raw = run_axe_on(page, axe_js)
    entry = {
        "width": width,
        "screen": label,
        "view": view,
        "violations": raw["violations"],
    }
    screens.append(entry)
    return raw["version"]


def open_bed_card(page, errors, width):
    bed_id = page.evaluate(
        """() => {
            LRFApp.select(null);
            LRFApp.setView('timeline');
            const plan = LRFApp.state.plan;
            const eng = LRFApp.state.engine;
            const shows = LRFApp.shows(eng);
            const visibleSoil = id => {
                const b = eng.bedOf(id);
                return Boolean(b && eng.isSoilBed(b) && shows.bed(b) && shows.garden(eng.gardenOf(b)));
            };
            const planted = plan.plantings.find(p => p.bedId && visibleSoil(p.bedId));
            const fallback = plan.beds.find(b => visibleSoil(b.id)) || plan.beds[0];
            const id = planted ? planted.bedId : (fallback && fallback.id);
            if (id) {
                LRFApp.select({ type: 'bed', id });
            }
            return id || null;
        }"""
    )
    page.wait_for_timeout(500)
    visible = page.evaluate(
        """() => {
            const el = document.querySelector('[data-hook="card"]');
            return Boolean(el && el.getClientRects().length > 0);
        }"""
    )
    if not bed_id or not visible:
        errors.append(f"{width}px Bed card did not open (bed_id={bed_id}, visible={visible})")
        return False
    return True


def open_save_menu(page, errors, width, label):
    save_menu(page)
    page.wait_for_timeout(300)
    opened = page.evaluate("() => { const m = document.getElementById('dataMenu'); return Boolean(m && !m.hidden); }")
    if not opened:
        errors.append(f"{width}px {label} did not open")
        return False
    return True


def close_save_menu(page):
    page.keyboard.press("Escape")
    page.wait_for_timeout(200)
    page.evaluate(
        """() => {
            const m = document.getElementById('dataMenu');
            const btn = document.querySelector('[data-hook="save-open"]');
            if (m) m.hidden = true;
            if (btn) btn.setAttribute('aria-expanded', 'false');
        }"""
    )


def summarize_results(axe_version, screens, errors):
    by_rule = {}
    total_elements = 0
    for sc in screens:
        for v in sc["violations"]:
            rid = v["id"]
            total_elements += v["count"]
            bucket = by_rule.setdefault(
                rid,
                {
                    "id": rid,
                    "impact": v["impact"],
                    "help": v["help"],
                    "elements": 0,
                    "screens": [],
                    "sample": v["samples"][0] if v["samples"] else None,
                },
            )
            bucket["elements"] += v["count"]
            bucket["screens"].append(
                {
                    "width": sc["width"],
                    "screen": sc["screen"],
                    "count": v["count"],
                }
            )

    comparison = []
    all_rules = list(DEC9_BASELINE.keys()) + [r for r in sorted(by_rule.keys()) if r not in DEC9_BASELINE]
    for rid in all_rules:
        was = DEC9_BASELINE.get(rid)
        now = by_rule.get(rid)
        if was and not now:
            status = "gone"
        elif was and now:
            status = "still there"
        else:
            status = "new"
        comparison.append(
            {
                "rule": rid,
                "status": status,
                "impact": (now or was)["impact"],
                "dec9_elements": was["elements"] if was else 0,
                "dec9_where": was["where"] if was else "—",
                "now_elements": now["elements"] if now else 0,
                "now_screens": [f"{s['screen']} @{s['width']} ({s['count']})" for s in now["screens"]] if now else [],
                "sample": now["sample"] if now else None,
            }
        )

    return {
        "axe_version": axe_version,
        "tags": WCAG_TAGS,
        "screens_checked": len(screens),
        "screens_with_findings": sum(1 for s in screens if s["violations"]),
        "rules_triggered": len(by_rule),
        "total_elements": total_elements,
        "comparison": comparison,
        "by_rule": list(by_rule.values()),
        "screens": screens,
        "errors": errors,
    }


def md_escape(text):
    return str(text).replace("|", "\\|").replace("\n", " ").strip()


def render_markdown(report):
    lines = []
    lines.append(f"## Accessibility sweep (axe-core {report['axe_version']}, WCAG 2.1 A and AA)")
    lines.append("")
    lines.append(
        f"Checked **{report['screens_checked']} screens** on the made-up farm "
        f"(every visible page at 1280 and 390 wide, plus the bed card and Save menu open). "
        f"Findings: **{report['rules_triggered']} rule(s)** across "
        f"**{report['screens_with_findings']} screen(s)** ({report['total_elements']} element hits). "
        f"Informational only; never blocks a merge."
    )
    lines.append("")

    lines.append("### Compared with Dec 9 first findings (axe-core 4.10.3, main `bf11643`)")
    lines.append("")
    lines.append("| Status | Rule | Impact | Dec 9 | Now |")
    lines.append("|---|---|---|---|---|")
    for row in report["comparison"]:
        dec9_cell = f"{row['dec9_elements']} ({md_escape(row['dec9_where'])})" if row["dec9_elements"] else "not reported"
        now_cell = (
            f"{row['now_elements']}: " + ", ".join(md_escape(s) for s in row["now_screens"])
            if row["now_elements"]
            else "0"
        )
        lines.append(
            f"| **{row['status']}** | `{row['rule']}` | {row['impact']} | {dec9_cell} | {now_cell} |"
        )
    lines.append("")

    lines.append("### Findings by page and rule")
    lines.append("")
    finding_rows = []
    clean_screens = []
    for sc in report["screens"]:
        if not sc["violations"]:
            clean_screens.append(f"{sc['screen']} ({sc['width']})")
            continue
        for v in sc["violations"]:
            sample = v["samples"][0] if v["samples"] else {}
            target = ", ".join(sample.get("target") or [])
            summary = sample.get("summary") or v["help"]
            finding_rows.append(
                f"| {sc['width']} | {md_escape(sc['screen'])} | `{v['id']}` | {v['impact']} | {v['count']} | "
                f"`{md_escape(target)}` — {md_escape(summary)} |"
            )

    if finding_rows:
        lines.append("| Width | Screen | Rule | Impact | Elements | Sample |")
        lines.append("|---:|---|---|---|---:|---|")
        lines.extend(finding_rows)
    else:
        lines.append("No WCAG 2.1 A or AA violations found on any screen.")
    lines.append("")

    if clean_screens:
        lines.append("**Screens with 0 findings:** " + ", ".join(clean_screens) + ".")
        lines.append("")

    if report["errors"]:
        lines.append("### Runner or page errors")
        lines.append("")
        for err in report["errors"]:
            lines.append(f"- {err}")
        lines.append("")

    return "\n".join(lines)


def main():
    parser = argparse.ArgumentParser(description="Run axe-core accessibility sweep over the planner.")
    parser.add_argument("target", help="App folder or built site directory")
    parser.add_argument("backup", nargs="?", default=None, help="Optional backup.zip for built site")
    parser.add_argument("--summary", help="Write Markdown summary to this file (appends if file exists)")
    parser.add_argument("--json", dest="json_out", help="Write full JSON report to this file")
    parser.add_argument("--print-summary", action="store_true", help="Print Markdown summary to stdout instead of JSON")
    args = parser.parse_args()

    if not AXE_PATH.exists():
        print(f"Missing vendored axe-core at {AXE_PATH}", file=sys.stderr)
        sys.exit(1)

    axe_js = AXE_PATH.read_text(encoding="utf-8")
    target_dir = Path(args.target).resolve()
    backup_path = Path(args.backup).resolve() if args.backup else None

    server, url = start_server(target_dir)
    screens = []
    errors = []
    axe_version = "unknown"

    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch(
                executable_path="/usr/bin/google-chrome",
                args=["--no-sandbox"],
            )
            try:
                # ── 1280 wide (desktop): every visible view, plus Bed card and Save menu ──
                ctx, page = open_planner(browser, url, 1280, 900, False, backup_path, errors)
                try:
                    tabs = discover_tabs(page)
                    if not tabs:
                        errors.append("1280px no visible view tabs found")
                    for tab in tabs:
                        page.evaluate(
                            "(v) => { LRFApp.select(null); LRFApp.setView(v); }",
                            tab["view"],
                        )
                        page.wait_for_timeout(500)
                        actual = page.evaluate("() => LRFApp.state.view")
                        if actual != tab["view"]:
                            errors.append(f"1280px expected view {tab['view']}, got {actual}")
                            continue
                        axe_version = audit_screen(page, axe_js, 1280, tab["name"], tab["view"], screens)

                    if open_bed_card(page, errors, 1280):
                        axe_version = audit_screen(page, axe_js, 1280, "Bed card", "map", screens)
                        page.evaluate("() => LRFApp.select(null)")
                        page.wait_for_timeout(300)

                    if open_save_menu(page, errors, 1280, "Save menu"):
                        axe_version = audit_screen(page, axe_js, 1280, "Save menu", "map", screens)
                        close_save_menu(page)
                finally:
                    ctx.close()

                # ── 390 wide (phone): native phone Tasks + Save menu, then Full planner for remaining views + Bed card ──
                ctx, page = open_planner(browser, url, 390, 844, True, backup_path, errors)
                try:
                    tabs_390 = discover_tabs(page)
                    phone_active = page.evaluate("() => document.body.classList.contains('phone')")
                    if not phone_active:
                        errors.append("390px expected phone mode (body.phone) on initial load")

                    axe_version = audit_screen(page, axe_js, 390, "Tasks (phone)", "sow", screens)

                    if open_save_menu(page, errors, 390, "Save menu (phone)"):
                        axe_version = audit_screen(page, axe_js, 390, "Save menu (phone)", "sow", screens)
                        close_save_menu(page)

                    page.click('#phoneBar [data-place="more"]')
                    page.wait_for_timeout(300)
                    axe_version = audit_screen(page, axe_js, 390, "More (phone)", "sow", screens)
                    full_planner(page)
                    page.wait_for_timeout(400)

                    for tab in tabs_390:
                        if tab["view"] == "sow":
                            continue
                        page.evaluate(
                            "(v) => { LRFApp.select(null); LRFApp.setView(v); }",
                            tab["view"],
                        )
                        page.wait_for_timeout(500)
                        actual = page.evaluate("() => LRFApp.state.view")
                        if actual != tab["view"]:
                            errors.append(f"390px expected view {tab['view']}, got {actual}")
                            continue
                        axe_version = audit_screen(page, axe_js, 390, tab["name"], tab["view"], screens)

                    if open_bed_card(page, errors, 390):
                        axe_version = audit_screen(page, axe_js, 390, "Bed card", "map", screens)
                        page.evaluate("() => LRFApp.select(null)")
                finally:
                    ctx.close()
            finally:
                browser.close()
    finally:
        server.shutdown()

    report = summarize_results(axe_version, screens, errors)
    markdown = render_markdown(report)

    if args.json_out:
        out_path = Path(args.json_out)
        out_path.parent.mkdir(parents=True, exist_ok=True)
        out_path.write_text(json.dumps(report, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    if args.summary:
        sum_path = Path(args.summary)
        sum_path.parent.mkdir(parents=True, exist_ok=True)
        with sum_path.open("a", encoding="utf-8") as handle:
            handle.write(markdown + "\n")

    if args.print_summary:
        print(markdown)
    else:
        print(json.dumps(report, ensure_ascii=False))

    sys.stdout.flush()
    os._exit(1 if errors else 0)


if __name__ == "__main__":
    main()
