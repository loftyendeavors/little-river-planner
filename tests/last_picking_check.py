"""Farm-wide last picking day (#555): setter, Undo, snapshot, backup, older build, and two-device sync."""
import functools
import http.server
import json
import os
import shutil
import sys
import threading
from pathlib import Path
from playwright.sync_api import sync_playwright

app, old = map(Path, sys.argv[1:3])
checks = {}
details = []


def check(name, ok, detail=None):
    checks[name] = bool(ok)
    if not ok and detail is not None:
        details.append({"name": name, "detail": detail})


def serve(directory):
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *args):
            pass

    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(directory)))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return f"http://127.0.0.1:{server.server_address[1]}/index.html"


def open_plan(page, url):
    page.goto(url)
    page.wait_for_function("window.LRFApp?.state.ready", timeout=60000)


def import_text(page, text):
    return page.evaluate(
        """text => LRFApp.importBackup(new File([text], 'Test backup.json', { type: 'application/json' }),
            { exact: true, asked: true, quiet: true })""",
        text,
    )


CAPTURE_SYNC_HOST = """Object.defineProperty(window, 'LRFSync', {
    configurable: true,
    set(api) {
      const create = api.create;
      api.create = host => { window.testSyncHost = host; return create(host); };
      Object.defineProperty(window, 'LRFSync', { value: api });
    }
});"""


TOMATO_STATE = """() => {
    const A = LRFApp, eng = A.state.engine, E = LRFEngine, year = A.planYear();
    const p = A.state.plan.plantings.find(q => {
      const r = eng.calc(q);
      return q.cropId === 'tomato' && r && eng.envOf(r.b) === 'heated' && r.harvestMode === 'season' && !q.harvestEnd && !q.harvestMode && !(q.hw > 0);
    });
    if (!p) return null;
    const r = eng.calc(p);
    const rem = eng.removalOf(p, r);
    const se = eng.seasonEndOf(p.cropId, 'heated', year);
    return {
      id: p.id,
      last: E.d2s(r.last),
      freeFrom: rem && rem.freeFrom ? E.d2s(rem.freeFrom) : null,
      seBy: se ? se.by : null,
      seDate: se ? E.d2s(se.date) : null,
      setting: A.state.plan.settings.lastPicking || null,
      read: A.lastPicking('heated')
    };
}"""


def run():
    with sync_playwright() as pw:
        chrome = "/usr/bin/google-chrome"
        browser = pw.chromium.launch(
            executable_path=chrome if os.path.exists(chrome) else shutil.which("chromium"),
            args=["--no-sandbox"],
        )
        page = browser.new_page(viewport={"width": 1280, "height": 900}, accept_downloads=True)
        page.set_default_timeout(10000)
        page.add_init_script(CAPTURE_SYNC_HOST)
        app_url = serve(app)
        open_plan(page, app_url)

        # 1. Baseline unset state and API exposure
        base = page.evaluate(TOMATO_STATE)
        year = page.evaluate("LRFApp.planYear()")
        check(
            "App offers lastPicking and setLastPicking, unset by default with heated tomato running to Dec 31",
            base
            and base["read"] is None
            and base["setting"] is None
            and base["last"] == f"{year}-12-31"
            and base["freeFrom"] == f"{year + 1}-01-08"
            and base["seBy"] == "year",
            base,
        )
        if not base:
            return

        # 2. Invalid input and unknown schema version refusals
        bad_key = page.evaluate("LRFApp.contentKey()")
        bad_results = page.evaluate(
            """async () => {
              const A = LRFApp;
              const r1 = await A.setLastPicking('nowhere', '11-25');
              const r2 = await A.setLastPicking('heated', '13-40');
              const r3 = await A.setLastPicking('heated', '02-30');
              const r4 = await A.setLastPicking('heated', '2027-11-25');
              const r5 = await A.setLastPicking('heated', null);
              return [r1, r2, r3, r4, r5];
            }"""
        )
        check(
            "invalid places, invalid dates, and clearing while already unset are refused or no-op without touching the plan",
            all(r is False for r in bad_results)
            and page.evaluate("LRFApp.contentKey()") == bad_key
            and page.evaluate("LRFApp.state.undo.length") == 0,
            bad_results,
        )

        # Unknown future schema version refusal
        v2_refused = page.evaluate(
            """async () => {
              const A = LRFApp;
              const before = A.state.plan.settings;
              const after = { ...before, lastPicking: { v: 2, heated: '11-25' } };
              A.commit('Future lastPicking', [{ kind: 'settings', before, after }], { unchecked: true });
              const ok = await A.setLastPicking('heated', '11-20');
              const kept = A.state.plan.settings.lastPicking;
              const read = A.lastPicking('heated');
              A.undo();
              return { ok, kept, read };
            }"""
        )
        check(
            "a newer versioned lastPicking setting is refused and never overwritten",
            v2_refused == {"ok": False, "kept": {"v": 2, "heated": "11-25"}, "read": None},
            v2_refused,
        )

        # 3. Pre-opt-in snapshot failure and concurrent-edit race
        page.evaluate(
            """() => {
              const add = LRFSnaps.add;
              LRFSnaps.add = (record, text) => {
                if (record.name !== 'Before setting last picking') return add(record, text);
                if (window.failSnapshot) throw new Error('Browser refused the snapshot');
                if (window.delaySnapshot) return new Promise(resolve => { window.releaseSnapshot = () => resolve(add(record, text)); });
                return add(record, text);
              };
              window.failSnapshot = true;
            }"""
        )
        key0 = page.evaluate("LRFApp.contentKey()")
        snap_fail = page.evaluate("LRFApp.setLastPicking('heated', '11-25')")
        check(
            "failed snapshot on first opt-in leaves the plan unchanged",
            snap_fail is False and page.evaluate("LRFApp.contentKey()") == key0 and page.evaluate("LRFApp.lastPicking('heated')") is None,
            snap_fail,
        )

        page.evaluate("window.failSnapshot = false; window.delaySnapshot = true")
        race = page.evaluate(
            """async () => {
              const A = LRFApp;
              window.releaseSnapshot = null;
              const pending = A.setLastPicking('heated', '11-25');
              for (let i = 0; i < 100 && !window.releaseSnapshot; i++) await new Promise(r => setTimeout(r, 20));
              if (!window.releaseSnapshot) {
                const ok = await pending;
                return { ok, noSnapshot: true, lp: A.lastPicking('heated') };
              }
              const before = A.state.plan.settings;
              const after = { ...before, houseKeeps: false };
              A.commit('Concurrent edit', [{ kind: 'settings', before, after }], { unchecked: true });
              await window.releaseSnapshot();
              const ok = await pending;
              return { ok, houseKeeps: A.state.plan.settings.houseKeeps, lp: A.lastPicking('heated') };
            }"""
        )
        check(
            "a concurrent edit during the opt-in snapshot is kept and setting lastPicking is refused",
            race == {"ok": False, "houseKeeps": False, "lp": None},
            race,
        )
        page.evaluate("window.delaySnapshot = false; if (LRFApp.state.plan.settings.houseKeeps === false) LRFApp.undo()")

        # 4. Setting heated last picking to Nov 25, snapshot kept, shape valid, and Undo / Redo
        ok_set = page.evaluate("LRFApp.setLastPicking('heated', '11-25')")
        after_set = page.evaluate(TOMATO_STATE)
        snap = page.evaluate(
            """async () => {
              const row = (await LRFSnaps.list()).find(r => r.name === 'Before setting last picking');
              return row ? { id: row.id, plan: JSON.parse(await LRFSnaps.text(row.id)) } : null;
            }"""
        )
        check(
            "first opt-in keeps a recoverable snapshot from before setting lastPicking",
            ok_set is True and snap is not None and "lastPicking" not in snap["plan"]["settings"],
            snap and list(snap["plan"]["settings"].keys()),
        )
        check(
            "setting heated to Nov 25 updates settings, tomato last picking (Nov 25), bed freeFrom (Dec 3) and seasonEndOf (farm)",
            after_set
            and after_set["setting"] == {"v": 1, "heated": "11-25"}
            and after_set["read"] == "11-25"
            and after_set["last"] == f"{year}-11-25"
            and after_set["freeFrom"] == f"{year}-12-03"
            and after_set["seBy"] == "farm"
            and after_set["seDate"] == f"{year}-11-25",
            after_set,
        )

        # Undo takes it back in one step; Redo puts it back
        page.evaluate("LRFApp.undo()")
        after_undo = page.evaluate(TOMATO_STATE)
        page.evaluate("LRFApp.redo()")
        after_redo = page.evaluate(TOMATO_STATE)
        check(
            "one Undo takes it back completely and Redo puts it back",
            after_undo["setting"] is None
            and after_undo["last"] == f"{year}-12-31"
            and after_undo["freeFrom"] == f"{year + 1}-01-08"
            and after_redo["setting"] == {"v": 1, "heated": "11-25"}
            and after_redo["last"] == f"{year}-11-25",
            {"undo": after_undo, "redo": after_redo},
        )

        # 5. Multi-place preservation and clearing deletes settings.lastPicking cleanly
        multi = page.evaluate(
            """async () => {
              const A = LRFApp;
              await A.setLastPicking('tunnel', '11-10');
              const both = JSON.parse(JSON.stringify(A.state.plan.settings.lastPicking));
              await A.setLastPicking('heated', null);
              const onlyTunnel = JSON.parse(JSON.stringify(A.state.plan.settings.lastPicking));
              await A.setLastPicking('tunnel', null);
              const hasKey = 'lastPicking' in A.state.plan.settings;
              A.undo(); A.undo(); A.undo();
              return { both, onlyTunnel, hasKey, restored: A.state.plan.settings.lastPicking };
            }"""
        )
        check(
            "setting and clearing one place preserves other places, and clearing the last removes settings.lastPicking",
            multi == {
                "both": {"v": 1, "tunnel": "11-10", "heated": "11-25"},
                "onlyTunnel": {"v": 1, "tunnel": "11-10"},
                "hasKey": False,
                "restored": {"v": 1, "heated": "11-25"},
            },
            multi,
        )

        # 6. Backup export/restore and snapshot restore
        with page.expect_download() as download:
            page.evaluate("LRFApp.exportBackup()")
        backup_text = download.value.path().read_text()

        fresh = browser.new_page()
        open_plan(fresh, app_url)
        opened = import_text(fresh, backup_text)
        restored_state = fresh.evaluate(TOMATO_STATE)
        check(
            "a downloaded backup restores settings.lastPicking and moved tomato dates",
            bool(opened)
            and restored_state["setting"] == {"v": 1, "heated": "11-25"}
            and restored_state["last"] == f"{year}-11-25"
            and restored_state["freeFrom"] == f"{year}-12-03",
            restored_state,
        )
        fresh.close()

        snap_set = page.evaluate(
            """async () => {
              const rec = await LRFApp.snapshot('With heated Nov 25', { quiet: true });
              await LRFApp.setLastPicking('heated', null);
              const cleared = LRFApp.lastPicking('heated');
              await LRFApp.restoreSnapshot({ ...rec, kind: 'snap', here: true }, { asked: true });
              return { cleared, restored: LRFApp.lastPicking('heated'), setting: LRFApp.state.plan.settings.lastPicking };
            }"""
        )
        check(
            "restoring a snapshot restores settings.lastPicking",
            snap_set == {"cleared": None, "restored": "11-25", "setting": {"v": 1, "heated": "11-25"}},
            snap_set,
        )

        # 7. Older build compatibility and two-device sync + Undo after sync
        prior_keep = browser.new_page()
        prior_keep.add_init_script(CAPTURE_SYNC_HOST)
        open_plan(prior_keep, serve(old))
        loaded_keep = import_text(prior_keep, backup_text)
        kept_text = prior_keep.evaluate(
            """async () => {
              const p = LRFApp.state.plan.plantings[0];
              LRFApp.updatePlanting(p.id, { note: 'Kept by older build' }, 'Note');
              return (await testSyncHost.payload()).text;
            }"""
        )
        kept_plan = json.loads(kept_text)
        check(
            "the older 0.112 build preserves settings.lastPicking when editing something else",
            bool(loaded_keep) and kept_plan["settings"].get("lastPicking") == {"v": 1, "heated": "11-25"},
            kept_plan["settings"].get("lastPicking"),
        )
        prior_keep.close()

        start = json.loads(backup_text)
        start["settings"].pop("lastPicking", None)
        start_text = json.dumps(start)

        prior = browser.new_page()
        prior.add_init_script(CAPTURE_SYNC_HOST)
        open_plan(prior, serve(old))
        loaded_old = import_text(prior, start_text)
        old_text = prior.evaluate(
            """async () => {
              const p = LRFApp.state.plan.plantings[0];
              LRFApp.updatePlanting(p.id, { note: 'Edited on older build' }, 'Note');
              return (await testSyncHost.payload()).text;
            }"""
        )
        prior.close()

        # Also prove an older build opens a plan without lastPicking, and our build opens an older build's plan cleanly
        opened_older = import_text(page, old_text)
        older_state = page.evaluate(TOMATO_STATE)
        check(
            "an older build's plan without settings.lastPicking opens cleanly with it unset",
            bool(loaded_old) and bool(opened_older) and older_state["setting"] is None and older_state["last"] == f"{year}-12-31",
            older_state,
        )

        # Two devices: this device sets lastPicking while the older device edited a planting note
        imported_start = import_text(page, start_text)
        did_set = page.evaluate("LRFApp.setLastPicking('heated', '11-25')")
        page.wait_for_function("testSyncHost.idle()")
        joined = page.evaluate(
            "([start, theirs]) => testSyncHost.join(start, theirs, { from: 'the other device' })",
            [start_text, old_text],
        )
        after_join = page.evaluate(
            """() => ({
              lp: LRFApp.state.plan.settings.lastPicking,
              note: LRFApp.state.plan.plantings[0].note,
              tomato: (""" + TOMATO_STATE + """)()
            })"""
        )
        check(
            "two-device join keeps both this device's lastPicking and the other device's edit",
            bool(imported_start)
            and did_set is True
            and joined["ok"]
            and after_join["lp"] == {"v": 1, "heated": "11-25"}
            and after_join["note"] == "Edited on older build"
            and after_join["tomato"]["last"] == f"{year}-11-25",
            {"joined": joined, "after": after_join},
        )
        page.evaluate("LRFApp.undo()")
        after_sync_undo = page.evaluate(
            """() => ({
              hasKey: 'lastPicking' in LRFApp.state.plan.settings,
              note: LRFApp.state.plan.plantings[0].note
            })"""
        )
        check(
            "Undo after sync takes back lastPicking while keeping the other device's edit",
            after_sync_undo == {"hasKey": False, "note": "Edited on older build"},
            after_sync_undo,
        )

        # 8. Temporary sample can set lastPicking without taking a snapshot
        sample = browser.new_page()
        sample.route("**/data/**", lambda route: route.abort())
        open_plan(sample, app_url)
        sample_res = sample.evaluate(
            """async () => {
              const ok = await LRFApp.setLastPicking('heated', '11-25');
              const snaps = await LRFSnaps.list();
              return { sample: LRFApp.isSample(), ok, read: LRFApp.lastPicking('heated'), snaps: snaps.length };
            }"""
        )
        check(
            "the temporary sample can set lastPicking without taking a snapshot",
            sample_res == {"sample": True, "ok": True, "read": "11-25", "snaps": 0},
            sample_res,
        )
        sample.close()
        browser.close()


try:
    run()
except Exception as error:
    check("the check finished", False, str(error))
    print(str(error), file=sys.stderr)

failed = [name for name, ok in checks.items() if not ok]
print(json.dumps({"passed": len(checks) - len(failed), "of": len(checks), "failed": failed, "details": details}))
sys.exit(bool(failed))
