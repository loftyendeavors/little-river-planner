"""Browser storage running out (#223): the page warns once as the stored plan nears the room a browser gives a site, and when
a save is refused for room, the save indicator and a message name the cause and the way out, once.
usage: python3 -I storage_room_check.py <app-dir>
"""
import functools
import http.server
import json
import os
import socket
import subprocess
import sys
import threading
import time

from playwright.sync_api import sync_playwright

TESTS_DIR = os.path.dirname(os.path.abspath(__file__))
REPO_DIR = os.path.dirname(TESTS_DIR)
sys.path.insert(0, TESTS_DIR)
import plan_store


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


target = sys.argv[1]
server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=target))
threading.Thread(target=server.serve_forever, daemon=True).start()
url = f"http://127.0.0.1:{server.server_address[1]}/index.html"
failed = []
count = 0


def check(name, ok, detail=None):
    global count
    count += 1
    if not ok:
        failed.append(name)
        print(f"FAIL {name}: {detail}", file=sys.stderr)


# every message the page shows, in order, kept by a stand-in beside the real one
WATCH = """() => {
  window.said = [];
  const host = document.getElementById('toast');
  new MutationObserver(() => { const t = host.querySelector('span'); if (t && window.said[window.said.length - 1] !== t.textContent) window.said.push(t.textContent); }).observe(host, { childList: true, subtree: true });
}"""
EDIT = "pct => LRFApp.setWeeklyOverplanting(pct)"


REFUSE = plan_store.refuse_js(quota=True)
# the line that answers a change, on the bed card or in the side panel, whichever is showing
NOTE_LINE = """() => {
  const line = [...document.querySelectorAll('.card-said, .insp-saved')].find(el => el.offsetParent && /·/.test(el.textContent));
  return line && { state: line.dataset.state, text: line.textContent, undo: !!line.querySelector('button'), where: line.className };
}"""


def change_note(page, kind, note):
    """A note typed on a planting while its bed, or the planting itself, is open; then the line that answers it."""
    page.evaluate("""([kind, note]) => {
      const plan = LRFApp.state.plan, planting = plan.plantings.find(p => p.bedId && !p.liveTray && plan.beds.some(b => b.id === p.bedId));
      LRFApp.select({ type: kind, id: kind === 'bed' ? planting.bedId : planting.id });
      window.notedPlanting = planting.id;
    }""", [kind, note])
    page.wait_for_timeout(500)
    page.evaluate("note => LRFApp.updatePlanting(window.notedPlanting, { note })", note)
    saved(page)
    return page.evaluate(NOTE_LINE) or {"state": None, "text": "", "undo": False}


def saved(page):
    page.wait_for_function("!LRFApp.state.saving && document.getElementById('saveState') && !/Saving/.test(document.getElementById('saveState').textContent)")
    page.wait_for_timeout(1200)


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
    context = browser.new_context(viewport={"width": int(os.environ.get("WIDTH", 1280)), "height": 1000})
    page = context.new_page()
    page.set_default_timeout(20000)
    try:
        page.goto(url)
        page.wait_for_function("window.LRFApp && LRFApp.state.ready")
        page.evaluate(WATCH)
        page.evaluate(EDIT, 5)
        saved(page)
        check("a plan of ordinary size gives no warning", not any("close to full" in s for s in page.evaluate("window.said")), page.evaluate("window.said"))

        # the plan grown past the warning's mark (2,000,000 characters), then saved twice
        page.evaluate("() => { LRFApp.state.plan.settings.padding = 'x'.repeat(2100000); }")
        page.evaluate(EDIT, 6)
        saved(page)
        page.evaluate(EDIT, 7)
        saved(page)
        warned = [s for s in page.evaluate("window.said") if "close to full" in s]
        check("a plan past the mark is warned of once in a session", len(warned) == 1, page.evaluate("window.said"))
        check("the warning says what to do", bool(warned) and "Download a copy" in warned[0] and "folder" in warned[0])
        page.evaluate("() => { delete LRFApp.state.plan.settings.padding; }")

        # the browser refuses the plan for room, twice
        counted = plan_store.read_count(page)
        copy_before_full = plan_store.wait_for_copy(page, expected_n=counted, timeout=5.0)
        page.evaluate(REFUSE)
        page.evaluate(EDIT, 8)
        saved(page)
        label = page.evaluate("document.getElementById('saveState').textContent")
        title = page.evaluate("document.getElementById('saveState').title || (document.getElementById('saveState').querySelector('[title]') || {}).title || ''")
        check("a save refused for room says the browser is full", "Browser full" in label, label)
        check("and its detail names the way out", "Download a backup" in title, title)
        page.evaluate(EDIT, 9)
        saved(page)
        full = [s for s in page.evaluate("window.said") if "no room left" in s]
        check("the message that the browser is full is shown once", len(full) == 1, page.evaluate("window.said"))
        check("a save that failed is not counted as one", plan_store.read_count(page) == counted, [counted, plan_store.read_count(page)])

        # while saving fails, the bed card does not call a change saved; once a save goes through it does (#592)
        card = change_note(page, "bed", "a note the browser has no room for")
        check("with the browser full, the bed card does not call a change saved", card["state"] == "unsaved" and not card["text"].startswith("Saved") and card["undo"], card)
        copy_while_full = plan_store.read_copy(page)
        check("a save in the small store that is refused leaves the second copy as it was",
              copy_before_full.get("exists") is True and copy_before_full.get("record") is not None and copy_while_full == copy_before_full,
              {"before": (copy_before_full.get("record") or {}).get("n"), "during": (copy_while_full.get("record") or {}).get("n")})
        page.evaluate(plan_store.allow_js())
        page.evaluate("() => { document.getElementById('saveState').click(); }")
        page.wait_for_function("!/not saved/.test(document.getElementById('saveState').textContent)")
        page.wait_for_timeout(300)
        again = page.evaluate(NOTE_LINE)
        check("once a save goes through, the same line calls the change saved", bool(again) and again["state"] == "saved" and again["text"].startswith("Saved"), again)
        count_after_retry = plan_store.read_count(page)
        copy_after_retry = plan_store.wait_for_copy(page, expected_n=count_after_retry, timeout=5.0)
        rec_after_retry = copy_after_retry.get("record") or {}
        check("once a save goes through, the second copy matches the stored plan again",
              count_after_retry is not None and rec_after_retry.get("n") == int(count_after_retry) and rec_after_retry.get("text") == plan_store.read_text(page),
              {"count": count_after_retry, "copy_n": rec_after_retry.get("n"), "same_text": rec_after_retry.get("text") == plan_store.read_text(page)})

        # a plan whose seed log holds two whole copies of a lot in each line (an older build's) is slimmed as it is opened and
        # stored so: the counts as they were, the stored plan shorter (#223)
        page.evaluate(plan_store.allow_js())
        page.reload()
        page.wait_for_function("window.LRFApp && LRFApp.state.ready")
        opened = page.evaluate(f"""(async () => {{
          // start-up may still be fetching the stock; loadInventory then answers at once, so wait for the stock itself
          const stocked = () => {{ const i = LRFApp.state.plan.seedInventory || LRFApp.inventoryNow(); return !!(i && i.adjustments && i.adjustments.length); }};
          if (LRFApp.loadInventory) await LRFApp.loadInventory();
          for (let waited = 0; !stocked() && waited < 15000; waited += 50) await new Promise(r => setTimeout(r, 50));
          const plan = JSON.parse(JSON.stringify(LRFApp.state.plan)), inv = plan.seedInventory = JSON.parse(JSON.stringify(plan.seedInventory || LRFApp.inventoryNow()));
          if (!inv || !inv.adjustments || !inv.adjustments.length) return {{ none: true }};
          inv.adjustments = inv.adjustments.map(e => {{ const lot = inv.lots.find(l => l.id === e.lotId) || {{}}; return {{ ...e, before: e.before ? {{ ...lot, quantity: e.before.quantity, audit: 'x'.repeat(300) }} : null, after: {{ ...lot, quantity: (e.after || lot).quantity, audit: 'x'.repeat(300) }} }}; }});
          delete plan.lrfNext;
          const wide = JSON.stringify(inv).length, counts = JSON.stringify(inv.lots.map(l => [l.id, l.quantity]));
          await LRFApp.importBackup(new File([JSON.stringify(plan)], 'older.json', {{ type: 'application/json' }}), {{ asked: true }});
          await new Promise(r => setTimeout(r, 1500));
          const now = LRFApp.state.plan.seedInventory, stored = JSON.parse(await {plan_store.READ_TEXT_JS}() || '{{}}').seedInventory || {{}};
          return {{ wide, slim: JSON.stringify(now).length, storedSlim: JSON.stringify(stored).length, same: JSON.stringify(now.lots.map(l => [l.id, l.quantity])) === counts,
            lines: now.adjustments.every(e => !e.after || Object.keys(e.after).length <= 3) }};
        }})()""")
        check("a plan opened with an older, whole-copy seed log is slimmed: counts as they were, every line short", bool(opened.get("same") and opened.get("lines")) and (opened.get("slim") or 10 ** 9) < (opened.get("wide") or 0) * 0.6, opened)
        check("and stored slimmed", (opened.get("storedSlim") or 10 ** 9) < (opened.get("wide") or 0) * 0.6, opened)

        # a backup opened while the browser is full: the last word names the cause and keeps the way out in reach
        page.evaluate(REFUSE)
        offer = page.evaluate("""async () => {
          const plan = JSON.parse(JSON.stringify(LRFApp.state.plan));
          delete plan.lrfNext;
          await LRFApp.importBackup(new File([JSON.stringify(plan)], 'mine.json', { type: 'application/json' }), { asked: true });
          await new Promise(r => setTimeout(r, 800));
          const host = document.getElementById('toast');
          return { text: host.textContent, buttons: [...host.querySelectorAll('button')].map(b => b.textContent) };
        }""")
        check("a backup opened while the browser is full ends on the cause, with a copy to download beside it", "no room left" in offer["text"] and "Download a copy" in offer["buttons"], offer)
        # the side panel, for who has the card switched off
        beside = browser.new_context(viewport={"width": int(os.environ.get("WIDTH", 1280)), "height": 1000})
        beside.add_init_script("try { localStorage.setItem('lrf.tryCard', '0'); } catch (_) {}")
        page = beside.new_page()
        page.set_default_timeout(20000)
        page.goto(url)
        page.wait_for_function("window.LRFApp && LRFApp.state.ready")
        page.evaluate(REFUSE)
        page.evaluate("LRFApp.setView('timeline')")   # the panel stands beside the Timeline
        panel = change_note(page, "planting", "a note the browser has no room for")
        check("nor does the side panel", "insp-saved" in panel.get("where", "") and panel["state"] == "unsaved" and not panel["text"].startswith("Saved") and panel["undo"], panel)
        beside.close()

        # #644: adding a photo while a plan save is pending or failing never flips the header to Saved
        photos_ctx = browser.new_context(viewport={"width": int(os.environ.get("WIDTH", 1280)), "height": 1000})
        photos_page = photos_ctx.new_page()
        photos_page.set_default_timeout(20000)
        photos_page.goto(url)
        photos_page.wait_for_function("window.LRFApp && LRFApp.state.ready")
        photos_page.wait_for_function("document.getElementById('saveState').dataset.state === 'saved'")

        pending_res = photos_page.evaluate("""async () => {
          const v = LRFApp.state.plan.varieties.find(x => x && x.active !== false && !x.deleted && !LRFThumbs.get(x.id));
          const p = LRFApp.state.plan.plantings.find(x => x && !x.liveTray);
          if (!v || !p) return { none: true };
          const c = document.createElement('canvas'); c.width = c.height = 8;
          c.getContext('2d').fillRect(0, 0, 8, 8);
          const uri = c.toDataURL('image/jpeg');
          const file = new File([JSON.stringify({ [v.id]: uri })], 'pending-thumb.json', { type: 'application/json' });
          LRFApp.updatePlanting(p.id, { note: 'pending-check' });
          const el = document.getElementById('saveState');
          const before = { state: el.dataset.state, text: el.textContent };
          await LRFApp.addPhotos([file]);
          return { before, state: el.dataset.state, text: el.textContent };
        }""")
        check("adding a photo while a plan save is pending does not flip the header to Saved",
              not pending_res.get("none")
              and pending_res.get("before", {}).get("state") == "pending"
              and pending_res.get("state") == "pending"
              and "Saved" not in (pending_res.get("text") or ""),
              pending_res)
        saved(photos_page)

        photos_page.evaluate(REFUSE)
        full_photo_res = photos_page.evaluate("""async () => {
          const p = LRFApp.state.plan.plantings.find(x => !x.liveTray && !(x.done && Object.keys(x.done).length) && LRFApp.sowingOf(x));
          if (!p) return { none: true };
          LRFApp.recordSowing(p.id, { date: LRFApp.today() });
          await new Promise(r => setTimeout(r, 1100));
          const el = document.getElementById('saveState');
          const before = { state: el.dataset.state, text: el.textContent };
          const seenStates = [el.dataset.state];
          const obs = new MutationObserver(() => seenStates.push(el.dataset.state));
          obs.observe(el, { attributes: true, attributeFilter: ['data-state'], childList: true, subtree: true });
          const c = document.createElement('canvas'); c.width = 40; c.height = 30;
          c.getContext('2d').fillRect(0, 0, 40, 30);
          const png = await new Promise(r => c.toBlob(r, 'image/png'));
          await LRFApp.addPhotos([new File([png], 'farm.png', { type: 'image/png' })]);
          await new Promise(r => setTimeout(r, 200));
          const at200 = { state: el.dataset.state, text: el.textContent };
          const host = document.getElementById('toast');
          const toast = { text: host.textContent || '', buttons: [...host.querySelectorAll('button')].map(b => b.textContent) };
          await new Promise(r => setTimeout(r, 900));
          obs.disconnect();
          const at1100 = { state: el.dataset.state, text: el.textContent };
          return { before, seenStates, at200, at1100, toast };
        }""")
        check("adding a farm photo while the browser is full never flips the header to Saved",
              not full_photo_res.get("none")
              and full_photo_res.get("before", {}).get("state") == "error"
              and "saved" not in (full_photo_res.get("seenStates") or [])
              and full_photo_res.get("at200", {}).get("state") == "error"
              and "Browser full" in (full_photo_res.get("at200", {}).get("text") or "")
              and full_photo_res.get("at1100", {}).get("state") == "error"
              and "Browser full" in (full_photo_res.get("at1100", {}).get("text") or "")
              and "no room left" in (full_photo_res.get("toast", {}).get("text") or "")
              and "Download a copy" in (full_photo_res.get("toast", {}).get("buttons") or []),
              full_photo_res)
        photos_ctx.close()

        # #644: when IndexedDB blobs throws QuotaExceededError, farm photos and variety photos are not called saved/added and leave no dangling state
        blobs_ctx = browser.new_context(viewport={"width": int(os.environ.get("WIDTH", 1280)), "height": 1000})
        blobs_page = blobs_ctx.new_page()
        blobs_page.set_default_timeout(20000)
        blobs_page.goto(url)
        # a page reads its small photos a moment after it is ready; the made-up farm ships some, so any at all means they are in
        photos_in = "window.LRFApp && LRFApp.state.ready && LRFThumbs.count() > 0"
        blobs_page.wait_for_function(photos_in)
        blobs_page.wait_for_function("document.getElementById('saveState').dataset.state === 'saved'")

        blobs_res = blobs_page.evaluate("""async () => {
          const origPut = IDBObjectStore.prototype.put;
          IDBObjectStore.prototype.put = function (...args) {
            if (this.name === 'blobs') throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
            return origPut.apply(this, args);
          };
          const readToast = () => {
            const host = document.getElementById('toast');
            return { text: host.textContent || '', buttons: [...host.querySelectorAll('button')].map(b => b.textContent) };
          };
          try {
            const c = document.createElement('canvas'); c.width = 40; c.height = 30;
            c.getContext('2d').fillRect(0, 0, 40, 30);
            const png = await new Promise(r => c.toBlob(r, 'image/png'));
            const mapOut = await LRFApp.addPhotos([new File([png], 'full-farm.png', { type: 'image/png' })]);
            const mapToast = readToast();
            const mapNote = !!(LRFApp.state.plan.lrfNext && LRFApp.state.plan.lrfNext.mapImage);

            const unused = LRFApp.state.plan.varieties.filter(x => x && x.active !== false && !x.deleted && !LRFThumbs.get(x.id));
            if (unused.length < 2) return { none: true };
            const [v1, v2] = unused;
            const uri = c.toDataURL('image/jpeg');

            const thumbOut = await LRFApp.addPhotos([new File([JSON.stringify({ [v1.id]: uri })], 'full-thumb.json', { type: 'application/json' })]);
            const thumbToast = readToast();
            const hasV1 = !!LRFThumbs.get(v1.id);

            document.getElementById('toast').replaceChildren();
            const keepRes = await LRFApp.keepThumb(v2.id, uri);
            const keepToast = readToast();
            const hasV2 = !!LRFThumbs.get(v2.id);

            return { mapOut, mapToast, mapNote, v1Id: v1.id, thumbOut, thumbToast, hasV1, v2Id: v2.id, keepRes, keepToast, hasV2 };
          } finally {
            IDBObjectStore.prototype.put = origPut;
          }
        }""")
        blobs_page.wait_for_timeout(1000)
        blobs_page.reload()
        blobs_page.wait_for_function(photos_in)
        reloaded = blobs_page.evaluate("""([v1Id, v2Id]) => ({
          mapNote: !!(LRFApp.state.plan.lrfNext && LRFApp.state.plan.lrfNext.mapImage),
          hasV1: !!LRFThumbs.get(v1Id),
          hasV2: !!LRFThumbs.get(v2Id),
        })""", [blobs_res.get("v1Id", ""), blobs_res.get("v2Id", "")])
        check("a farm photo refused for room is not called set and leaves no dangling mapImage",
              not blobs_res.get("none")
              and blobs_res.get("mapOut", {}).get("map", {}).get("kept") is False
              and not blobs_res.get("mapNote")
              and not reloaded.get("mapNote")
              and "The farm photo is set" not in (blobs_res.get("mapToast", {}).get("text") or "")
              and "could not be saved" in (blobs_res.get("mapToast", {}).get("text") or "")
              and "no room left" in (blobs_res.get("mapToast", {}).get("text") or "")
              and "Download a copy" in (blobs_res.get("mapToast", {}).get("buttons") or []),
              {"during": blobs_res.get("mapToast"), "mapOut": blobs_res.get("mapOut"), "mapNote": blobs_res.get("mapNote"), "reloaded": reloaded})
        check("a variety photo refused for room via addPhotos is not called added and is not kept in memory",
              not blobs_res.get("none")
              and blobs_res.get("thumbOut", {}).get("added") == 0
              and blobs_res.get("thumbOut", {}).get("notKept") == 1
              and not blobs_res.get("hasV1")
              and not reloaded.get("hasV1")
              and "added" not in (blobs_res.get("thumbToast", {}).get("text") or "")
              and "could not be saved" in (blobs_res.get("thumbToast", {}).get("text") or "")
              and "no room left" in (blobs_res.get("thumbToast", {}).get("text") or "")
              and "Download a copy" in (blobs_res.get("thumbToast", {}).get("buttons") or []),
              {"during": blobs_res.get("thumbToast"), "thumbOut": blobs_res.get("thumbOut"), "hasV1": blobs_res.get("hasV1"), "reloaded": reloaded})
        check("keepThumb refused for room warns plainly with Backup and does not keep the photo in memory",
              not blobs_res.get("none")
              and blobs_res.get("keepRes") is False
              and not blobs_res.get("hasV2")
              and not reloaded.get("hasV2")
              and "could not be saved" in (blobs_res.get("keepToast", {}).get("text") or "")
              and "no room left" in (blobs_res.get("keepToast", {}).get("text") or "")
              and "Download a copy" in (blobs_res.get("keepToast", {}).get("buttons") or []),
              {"during": blobs_res.get("keepToast"), "keepRes": blobs_res.get("keepRes"), "hasV2": blobs_res.get("hasV2"), "reloaded": reloaded})

        # overlapping keepThumb calls serialize writes so neither photo is lost
        overlap = blobs_page.evaluate("""async ([v1Id, v2Id]) => {
          const c = document.createElement('canvas'); c.width = c.height = 8;
          c.getContext('2d').fillRect(0, 0, 8, 8);
          const uri = c.toDataURL('image/jpeg');
          const [r1, r2] = await Promise.all([LRFApp.keepThumb(v1Id, uri), LRFApp.keepThumb(v2Id, uri)]);
          return { r1, r2, mem1: !!LRFThumbs.get(v1Id), mem2: !!LRFThumbs.get(v2Id) };
        }""", [blobs_res.get("v1Id", ""), blobs_res.get("v2Id", "")])
        both = """([v1Id, v2Id]) => ({ has1: !!LRFThumbs.get(v1Id), has2: !!LRFThumbs.get(v2Id) })"""
        pair = [blobs_res.get("v1Id", ""), blobs_res.get("v2Id", "")]

        def photos_after_reload(page):
            page.goto(url)
            page.wait_for_function(photos_in)
            return page.evaluate(both, pair)

        overlap_reloaded = photos_after_reload(blobs_page)
        check("overlapping keepThumb calls keep both photos in memory and after reload",
              overlap.get("r1") is True and overlap.get("r2") is True
              and overlap.get("mem1") and overlap.get("mem2")
              and overlap_reloaded.get("has1") and overlap_reloaded.get("has2"),
              {"overlap": overlap, "reloaded": overlap_reloaded})

        # a photo added while the stored ones are still being read: the page reads them late here, as a slow computer does
        blobs_page.evaluate("id => LRFApp.keepThumb(id, null)", pair[1])
        def slow_page():
            page = blobs_ctx.new_page()
            page.set_default_timeout(20000)
            page.add_init_script("""
              const get = IDBObjectStore.prototype.get;
              IDBObjectStore.prototype.get = function (key) {
                const real = get.call(this, key);
                if (key !== 'thumbs') return real;
                window.readingPhotos = true;
                return {
                  get result() { return real.result; }, get error() { return real.error; },
                  set onsuccess(run) { real.onsuccess = () => setTimeout(() => { window.readingPhotos = false; run(); }, 800); },
                  set onerror(run) { real.onerror = run; },
                };
              };
            """)
            page.goto(url)
            page.wait_for_function("window.LRFApp && LRFApp.state.ready && window.readingPhotos")
            return page

        slow = slow_page()
        early = slow.evaluate("""async id => {
          const c = document.createElement('canvas'); c.width = c.height = 8;
          c.getContext('2d').fillRect(0, 0, 8, 8);
          const during = window.readingPhotos;
          return { during, kept: await LRFApp.keepThumb(id, c.toDataURL('image/jpeg')) };
        }""", pair[1])
        slow.close()
        early_reloaded = photos_after_reload(blobs_page)
        check("a photo added while the stored photos are still being read does not lose them",
              early == {"during": True, "kept": True} and early_reloaded.get("has1") and early_reloaded.get("has2"),
              {"early": early, "reloaded": early_reloaded})

        # a file with the plan only, opened in that same moment: it brings no photos, so the ones here stay
        blobs_page.goto("about:blank")   # one window at a time holds the plan, and only that one may open a file
        slow = slow_page()
        opened = slow.evaluate("""async () => {
          const plan = JSON.parse(JSON.stringify(LRFApp.state.plan));
          delete plan.lrfNext;
          const during = window.readingPhotos;
          return { during, opened: await LRFApp.importBackup(new File([JSON.stringify(plan)], 'mine.json', { type: 'application/json' }), { asked: true }) };
        }""")
        slow.close()
        opened_reloaded = photos_after_reload(blobs_page)
        check("a plan-only file opened while the stored photos are still being read keeps them",
              opened == {"during": True, "opened": True} and opened_reloaded.get("has1") and opened_reloaded.get("has2"),
              {"opened": opened, "reloaded": opened_reloaded})
        blobs_ctx.close()

        # a farm that saves itself: a plan past the small store's room goes to the database, with the browser's own limit on both
        own_ctx = browser.new_context(viewport={"width": int(os.environ.get("WIDTH", 1280)), "height": 1000}, accept_downloads=True)
        own_ctx.add_init_script("if (!localStorage.getItem('lrf-next:sync')) localStorage.setItem('lrf-next:sync', JSON.stringify({ itself: 1 }));")
        own = own_ctx.new_page()
        own.set_default_timeout(20000)
        own.goto(url)
        own.wait_for_function("window.LRFApp && LRFApp.state.ready")
        own.evaluate(WATCH)
        kept = "!LRFApp.state.saving && document.getElementById('saveState').dataset.state !== 'pending' && document.getElementById('saveState').dataset.state !== 'saving'"
        bar = "(() => { const s = document.getElementById('saveState'); return { shown: !s.hidden && s.getBoundingClientRect().height > 0, state: s.dataset.state, key: (s.querySelector('.np-said-key') || {}).textContent || '' }; })()"
        own.evaluate("() => { LRFApp.state.plan.settings.padding = 'x'.repeat(6000000); }")
        own.evaluate(EDIT, 11)
        own.wait_for_timeout(1500)
        own.wait_for_function(kept)
        quiet = [own.evaluate(bar)["shown"], [x for x in own.evaluate("window.said") if "room" in x or "full" in x]]
        own.reload()
        own.wait_for_function("window.LRFApp && LRFApp.state.ready")
        again = own.evaluate("[(LRFApp.state.plan.settings.padding || '').length, LRFApp.weeklyOverplanting(), (localStorage.getItem('lrf-next:plan') || '').length < 500, !document.querySelector('dialog[open]')]")
        check("a farm that saves itself: a plan of 6 million characters is there after a reload, and nothing is said of the browser's room",
              quiet == [False, []] and again == [6000000, 11, True, True], [quiet, again])

        own.goto(url + "?practice=2027-05-03")
        own.wait_for_function("window.LRFApp && LRFApp.state.ready")
        copied = own.evaluate("[(LRFApp.state.plan.settings.padding || '').length, LRFApp.weeklyOverplanting()]")
        check("a practice copy of a plan that size opens with that plan", copied == [6000000, 11], copied)
        own.goto(url)
        own.wait_for_function("window.LRFApp && LRFApp.state.ready")

        # neither store has room: one line with one key, which tries again and then puts a file in Downloads
        own.evaluate("""() => {
          const put = IDBObjectStore.prototype.put;
          window.roomAgain = () => { IDBObjectStore.prototype.put = put; };
          IDBObjectStore.prototype.put = function (...a) { if (this.name === 'plan') throw new DOMException('no room', 'QuotaExceededError'); return put.apply(this, a); };
        }""")
        own.evaluate(EDIT, 12)
        own.wait_for_function(f"{bar}.state === 'error'")
        orange = own.evaluate(bar)
        files = []
        own.on("download", lambda d: files.append(d))
        own.click("#saveState")
        for _ in range(100):
            if files:
                break
            own.wait_for_timeout(100)
        held = json.loads(open(files[0].path(), "rb").read()) if files else {}
        still = own.evaluate(bar)
        own.evaluate("() => { window.roomAgain(); LRFApp.retrySave(); }")
        own.wait_for_function(f"!{bar}.shown")
        check("with no room in either there is one line with one key: it puts a file in Downloads while it can't save, and saves once it can",
              orange["shown"] and bool(orange["key"]) and still["shown"] and held.get("settings", {}).get("weeklyOverplanting", {}).get("pct") == 12, [orange, still, len(files)])
        own_ctx.close()

        # memory backend: farm and variety photos still show for the session, with an unsaved warning and unsaved header
        mem_ctx = browser.new_context(viewport={"width": int(os.environ.get("WIDTH", 1280)), "height": 1000})
        mem_ctx.add_init_script("Storage.prototype.setItem = function() { throw new DOMException('blocked', 'SecurityError'); };")
        mem_page = mem_ctx.new_page()
        mem_page.set_default_timeout(20000)
        mem_page.goto(url)
        mem_page.wait_for_function("window.LRFApp && LRFApp.state.ready")
        mem_res = mem_page.evaluate("""async () => {
          const c = document.createElement('canvas'); c.width = 40; c.height = 30;
          c.getContext('2d').fillRect(0, 0, 40, 30);
          const png = await new Promise(r => c.toBlob(r, 'image/png'));
          const mapOut = await LRFApp.addPhotos([new File([png], 'mem-farm.png', { type: 'image/png' })]);
          const mapToast = document.getElementById('toast').textContent || '';
          const mapShown = LRFApp.state.mapImageUrl.startsWith('blob:');
          const mapNote = !!(LRFApp.state.plan.lrfNext && LRFApp.state.plan.lrfNext.mapImage);
          const el = document.getElementById('saveState');
          const saveState = { state: el.dataset.state, text: el.textContent };
          const v = LRFApp.state.plan.varieties.find(x => x && x.active !== false && !x.deleted && !LRFThumbs.get(x.id));
          if (!v) return { none: true };
          const thumbOut = await LRFApp.addPhotos([new File([JSON.stringify({ [v.id]: c.toDataURL('image/jpeg') })], 'mem-thumb.json', { type: 'application/json' })]);
          const thumbToast = document.getElementById('toast').textContent || '';
          return { backend: LRFApp.storage(), mapOut, mapToast, mapShown, mapNote, saveState, thumbOut, thumbToast, hasThumb: !!LRFThumbs.get(v.id) };
        }""")
        check("in memory mode, farm and variety photos show for the session with an unsaved warning and unsaved header",
              not mem_res.get("none")
              and mem_res.get("backend") == "memory"
              and mem_res.get("mapShown") is True
              and mem_res.get("mapNote") is False
              and mem_res.get("saveState", {}).get("state") == "unsaved"
              and "nowhere to keep" in (mem_res.get("mapToast") or "")
              and mem_res.get("hasThumb") is True
              and "nowhere to keep" in (mem_res.get("thumbToast") or ""),
              mem_res)
        mem_ctx.close()

        # #645: Save now while the browser is full never claims the plan is saved in this browser
        sync_sock = socket.socket()
        sync_sock.bind(("127.0.0.1", 0))
        sync_port = sync_sock.getsockname()[1]
        sync_sock.close()
        sync_url = f"http://127.0.0.1:{sync_port}"
        sync_key = "two words twice two words twice"
        sync_proc = subprocess.Popen(
            ["node", os.path.join(REPO_DIR, "tools", "sync_dev_server.mjs"), str(sync_port), sync_key],
            env={**os.environ, "LRF_SYNC_DEV": "1"},
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        try:
            for _ in range(50):
                try:
                    probe = socket.create_connection(("127.0.0.1", sync_port), timeout=0.2)
                    probe.close()
                    break
                except OSError:
                    time.sleep(0.1)

            sn_ctx = browser.new_context(viewport={"width": int(os.environ.get("WIDTH", 1280)), "height": 1000})
            sn_page = sn_ctx.new_page()
            sn_page.set_default_timeout(20000)
            sn_page.goto(url)
            sn_page.wait_for_function("window.LRFApp && LRFApp.state.ready")
            sn_page.wait_for_function("document.getElementById('saveState').dataset.state === 'saved'")
            sn_page.evaluate("([u, k]) => LRFApp.sync().connect(u, k, 'Laptop')", [sync_url, sync_key])
            sn_page.wait_for_function("LRFApp.syncInfo().status === 'in-step'", timeout=20000)

            count_before_sn = plan_store.read_count(sn_page)
            sn_page.evaluate(REFUSE)
            online_full = sn_page.evaluate("""async () => {
              const p = LRFApp.state.plan.plantings.find(x => x && !x.liveTray);
              if (!p) return { none: true };
              LRFApp.updatePlanting(p.id, { note: 'save-now-online-full' });
              const ret = await LRFApp.saveNow();
              const host = document.getElementById('toast');
              const el = document.getElementById('saveState');
              return {
                ret,
                syncStatus: LRFApp.syncInfo().status,
                saveState: { state: el.dataset.state, text: el.textContent },
                toast: { text: host.textContent || '', buttons: [...host.querySelectorAll('button')].map(b => b.textContent) },
              };
            }""")
            check("saveNow while full with cloud reachable names that the browser has no room left and offers Backup",
                  not online_full.get("none")
                  and online_full.get("ret", {}).get("cloud") is True
                  and online_full.get("ret", {}).get("local") is False
                  and online_full.get("saveState", {}).get("state") == "error"
                  and "Browser full" in (online_full.get("saveState", {}).get("text") or "")
                  and "Saved to the cloud" in (online_full.get("toast", {}).get("text") or "")
                  and "no room left" in (online_full.get("toast", {}).get("text") or "")
                  and "not saved here" in (online_full.get("toast", {}).get("text") or "")
                  and "Download a copy" in (online_full.get("toast", {}).get("buttons") or []),
                  online_full)

            # Take sync service offline while browser storage is still full
            sync_proc.terminate()
            sync_proc.wait(timeout=5)
            sync_proc = None

            offline_full = sn_page.evaluate("""async () => {
              const p = LRFApp.state.plan.plantings.find(x => x && !x.liveTray);
              if (!p) return { none: true };
              const note = 'save-now-offline-full-note';
              LRFApp.updatePlanting(p.id, { note });
              const ret = await LRFApp.saveNow();
              const host = document.getElementById('toast');
              const el = document.getElementById('saveState');
              return {
                ret,
                syncStatus: LRFApp.syncInfo().status,
                saveState: { state: el.dataset.state, text: el.textContent },
                toast: { text: host.textContent || '', buttons: [...host.querySelectorAll('button')].map(b => b.textContent) },
              };
            }""")
            stored_offline_full = plan_store.read_text(sn_page) or ""
            count_after_sn = plan_store.read_count(sn_page)
            check("saveNow while full and offline warns plainly with Backup and never says saved in this browser",
                  not offline_full.get("none")
                  and offline_full.get("ret", {}).get("cloud") is False
                  and offline_full.get("ret", {}).get("local") is False
                  and offline_full.get("syncStatus") == "waiting"
                  and "save-now-offline-full-note" not in stored_offline_full
                  and count_after_sn == count_before_sn
                  and offline_full.get("saveState", {}).get("state") == "error"
                  and "Browser full" in (offline_full.get("saveState", {}).get("text") or "")
                  and "saved in this browser" not in (offline_full.get("toast", {}).get("text") or "").lower()
                  and "Not saved" in (offline_full.get("toast", {}).get("text") or "")
                  and "no room left" in (offline_full.get("toast", {}).get("text") or "")
                  and "cloud could not be reached" in (offline_full.get("toast", {}).get("text") or "").lower()
                  and "Download a copy" in (offline_full.get("toast", {}).get("buttons") or []),
                  {"offline": offline_full, "countBefore": count_before_sn, "countAfter": count_after_sn})

            # Once storage room is freed while still offline, Save now truthfully reports saved in this browser
            sn_page.evaluate(plan_store.allow_js())
            offline_ok = sn_page.evaluate("""async () => {
              const ret = await LRFApp.saveNow();
              const host = document.getElementById('toast');
              return {
                ret,
                toast: host.textContent || '',
              };
            }""")
            stored_offline_ok = plan_store.read_text(sn_page) or ""
            check("once room is freed while offline, saveNow saves locally and says saved in this browser",
                  offline_ok.get("ret", {}).get("local") is True
                  and "save-now-offline-full-note" in stored_offline_ok
                  and "The plan is saved in this browser" in (offline_ok.get("toast") or ""),
                  offline_ok)
            sn_ctx.close()
        finally:
            if sync_proc is not None:
                sync_proc.terminate()
                sync_proc.wait(timeout=5)

        # #645 folder branch: Save now with a connected folder while browser storage is full
        folder_ctx = browser.new_context(viewport={"width": int(os.environ.get("WIDTH", 1280)), "height": 1000})
        folder_page = folder_ctx.new_page()
        folder_page.set_default_timeout(20000)
        folder_page.goto(url)
        folder_page.wait_for_function("window.LRFApp && LRFApp.state.ready")
        folder_page.wait_for_function("document.getElementById('saveState').dataset.state === 'saved'")
        folder_page.evaluate("""async () => {
          const root = await navigator.storage.getDirectory();
          const dir = await root.getDirectoryHandle('SaveNowFullFolder', { create: true });
          await LRFFolder.use(dir, { keep: false });
          await LRFApp.saveToFolder();
        }""")
        folder_page.evaluate(REFUSE)
        folder_saved = folder_page.evaluate("""async () => {
          const p = LRFApp.state.plan.plantings.find(x => x && !x.liveTray);
          if (!p) return { none: true };
          LRFApp.updatePlanting(p.id, { note: 'folder-full-check' });
          const done = await LRFApp.saveNow();
          const host = document.getElementById('toast');
          const el = document.getElementById('saveState');
          return {
            done,
            saveState: { state: el.dataset.state, text: el.textContent },
            toast: { text: host.textContent || '', buttons: [...host.querySelectorAll('button')].map(b => b.textContent) },
          };
        }""")
        check("saveNow to a connected folder while the browser is full says the browser has no room left and offers Backup",
              not folder_saved.get("none")
              and bool(folder_saved.get("done", {}).get("saved"))
              and folder_saved.get("saveState", {}).get("state") == "error"
              and "Browser full" in (folder_saved.get("saveState", {}).get("text") or "")
              and "Saved to the folder" in (folder_saved.get("toast", {}).get("text") or "")
              and "no room left" in (folder_saved.get("toast", {}).get("text") or "")
              and "not saved here" in (folder_saved.get("toast", {}).get("text") or "")
              and "Download a copy" in (folder_saved.get("toast", {}).get("buttons") or []),
              folder_saved)

        folder_both_fail = folder_page.evaluate("""async () => {
          const realSave = LRFFolder.save;
          LRFFolder.save = async () => ({ error: 'Disk full' });
          try {
            const done = await LRFApp.saveNow();
            const host = document.getElementById('toast');
            return {
              done,
              toast: { text: host.textContent || '', buttons: [...host.querySelectorAll('button')].map(b => b.textContent) },
            };
          } finally {
            LRFFolder.save = realSave;
          }
        }""")
        check("saveNow when both folder write and browser storage fail warns Not saved with Backup",
              not folder_both_fail.get("done", {}).get("saved")
              and "Not saved" in (folder_both_fail.get("toast", {}).get("text") or "")
              and "Disk full" in (folder_both_fail.get("toast", {}).get("text") or "")
              and "no room left" in (folder_both_fail.get("toast", {}).get("text") or "")
              and "Download a copy" in (folder_both_fail.get("toast", {}).get("buttons") or []),
              folder_both_fail)
        folder_ctx.close()

    except Exception as error:
        failed.append(f"stopped: {error}")
        print(error, file=sys.stderr)
    finally:
        browser.close()
        server.shutdown()

print(json.dumps({"passed": count - len([f for f in failed if not f.startswith("stopped")]), "of": count, "failed": failed}))
sys.exit(1 if failed else 0)
