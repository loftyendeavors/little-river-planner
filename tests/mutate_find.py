"""Deliberate faults for Find (js/find.js): one card that finds anything in the plan and takes the grower there. The header's
control loses its hint or its round shape, a key no longer opens Find or opens it where it should not, the focus is not given back,
what was picked lately is forgotten or stored, a planting is shown on a day it is not in its bed or moves the day when it need not,
its dates are not the engine's, a match no longer forgives accents, word order, plurals or a question, months are not matched, the
whole name no longer ranks first, a jump goes to the wrong place or writes into the plan, the index outlives a change, orange stands
on every row, the backdrop is blurred, a keystroke is slow, a group runs long, nonsense says nothing.
Each is put into a copy of the app folder, and a line of find_check.py that passed with no fault in it must fail.
usage: python3 -I mutate_find.py <app> <scratch> <tests-dir> [page | list] [words…]     env FROM=, TO= to run a part
page: against find_check.py (about forty seconds a fault).
list: how many faults there are, and nothing else.
"""
import json, os, shutil, signal, subprocess, sys, time
from pathlib import Path
app, scratch, tests = [Path(x).resolve() for x in sys.argv[1:4]]
mode = sys.argv[4] if len(sys.argv) > 4 else "page"; words = [w.lower() for w in sys.argv[5:]]
def alone(cmd, timeout, env=None, cwd=None):
    """Runs one check in a process group of its own. When it is done or out of time, that group is stopped, and so is whatever it
    started and left behind (known by a mark put in its environment): its own browsers and services, and nobody else's."""
    mark = "LRF_FAULT_RUN=%d.%d" % (os.getpid(), time.time_ns())
    p = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, cwd=cwd, env={**(env or os.environ), **dict([mark.split("=")])}, start_new_session=True)
    try: out, err = p.communicate(timeout=timeout)
    except subprocess.TimeoutExpired:
        os.killpg(p.pid, signal.SIGTERM)   # the browser's driver closes its browsers when it is asked to stop
        try: out, err = p.communicate(timeout=10)
        except subprocess.TimeoutExpired: os.killpg(p.pid, signal.SIGKILL); out, err = p.communicate()
        out += "\ntimed out"
    try: os.killpg(p.pid, signal.SIGKILL)
    except OSError: pass
    for pid in [x for x in (os.listdir("/proc") if os.path.isdir("/proc") else []) if x.isdigit()]:
        try:
            if mark.encode() in open("/proc/%s/environ" % pid, "rb").read().split(b"\0"): os.kill(int(pid), signal.SIGKILL)
        except OSError: pass
    return out, err
FD, SD, CSS = "js/find.js", "js/seeds.js", "css/app.css"
PAGE = [
 ("the header's control loses its hint", FD, "button.title = `Find  ${mac ? '⌘K' : 'Ctrl K'}`;", "button.title = 'Search';"),
 ("the header's control is square", CSS, ".find-btn { border-radius: var(--corner-pill); color: var(--ink-2); }", ".find-btn { color: var(--ink-2); }"),
 ("Ctrl+K opens nothing", FD, "!e.shiftKey && e.key.toLowerCase() === 'k') { if (open())", "!e.shiftKey && e.key.toLowerCase() === 'j') { if (open())"),
 ("“/” opens Find from inside a box", FD, "if (e.key === '/' && !typing && ", "if (e.key === '/' && "),
 ("“/” on Seeds opens Find, not the page's search", FD, " && App.state.view !== 'seeds') { if (open())", ") { if (open())"),
 ("Esc does not give the focus back", FD, "if (back && to && document.contains(to) && typeof to.focus === 'function') to.focus({ preventScroll: true });", "if (back && document.activeElement) document.activeElement.blur();"),
 ("what was picked is not remembered", FD, "recent = [key, ...recent.filter(k => k !== key)].slice(0, RECENT);", "recent = recent.slice(0, RECENT);"),
 ("what was picked is stored in the browser", FD, "recent = [key, ...recent.filter(k => k !== key)].slice(0, RECENT);", "recent = [key, ...recent.filter(k => k !== key)].slice(0, RECENT); try { localStorage.setItem('lrf-find', JSON.stringify(recent)); } catch (_) {}"),
 ("on open, what was picked is read back from the browser", FD, "    box.value = '';\n    card.showModal();", "    try { recent = JSON.parse(localStorage.getItem('lrf-find-kept') || 'null') || recent; localStorage.setItem('lrf-find-kept', JSON.stringify(recent)); } catch (_) {}\n    box.value = '';\n    card.showModal();"),
 ("a planting is shown on the day in hand, in its bed or not", FD, "if (d && E.dayDiff(d, App.state.date) !== 0) App.setDate(d);", ""),
 ("the day moves to the planting's first day even when it is in its bed already", FD, "    if (there(App.state.date)) return App.state.date;\n", ""),
 ("a planting's dates start at its sowing, not its day in the bed", FD, "? UI.span(r.field, end) :", "? UI.span(r.start, end) :"),
 ("plantings stand latest first", FD, "a.t.rank - b.t.rank || a.t.date - b.t.date", "a.t.rank - b.t.rank || b.t.date - a.t.date"),
 ("accents are not folded", FD, ".normalize('NFKD').replace(/[\\u0300-\\u036f]/g, '').toLowerCase()", ".toLowerCase()"),
 ("only the first word of a name is matched", FD, "for (const w of t.nameWords) { if (w === f) return 4;", "for (const w of t.nameWords.slice(0, 1)) { if (w === f) return 4;"),
 ("a plural is not forgiven", FD, "const forms = word.length > 3 && /s$/.test(word) ? [word, word.replace(/ies$/, 'y'), word.replace(/es$/, ''), word.slice(0, -1)] : [word];", "const forms = [word];"),
 ("Codex on #128: a plural in -ies is not forgiven", FD, "[word, word.replace(/ies$/, 'y'), word.replace(/es$/, ''), word.slice(0, -1)]", "[word, word.replace(/es$/, ''), word.slice(0, -1)]"),
 ("Codex on #128: a supplier's varieties stay in their collapsed groups", SD, "if (q) for (const x of App.state.plan.varieties || [])", "if (false) for (const x of App.state.plan.varieties || [])"),
 ("months are not matched", FD, "if (!best && t.months && f.length >= 3)", "if (false)"),
 ("a question's words must all match", FD, "if (!x && !(loose && PASS.has(w))) { s = -1; break; }", "if (!x) { s = -1; break; }"),
 ("the whole name typed no longer ranks first", FD, "if (t.folded === whole) s += 100; else if (t.folded.startsWith(whole)) s += 50;", ""),
 ("a group's best row no longer orders the groups", FD, "return groups.sort((a, b) => b.best - a.best || ORDER[a.kind] - ORDER[b.kind]);", "return groups.sort((a, b) => ORDER[b.kind] - ORDER[a.kind]);"),
 ("a jump writes into the plan", FD, "    close(false);\n    t.go();", "    close(false);\n    App.state.plan.settings.lastFound = key;\n    t.go();"),
 ("a bed is shown on the Map but not picked", FD, "function goBed(id) { toMap(); root.LRFCard.openBedFromMap(id); }", "function goBed(id) { toMap(); }"),
 ("a garden is not framed", FD, "requestAnimationFrame(() => requestAnimationFrame(() => root.LRFMap.fitGarden(id, true)));", ""),
 ("a crop opens the Assumptions list at its head, not its row", FD, "root.LRFAssume.setMode('harvest', 'list', id);", "root.LRFAssume.setMode('harvest', 'list');"),
 ("a search on Seeds that hides the variety is kept", SD, "ui.query = to.query || ''; $('sdSearch').value = ui.query; ui.filter", "ui.filter"),
 ("a variety opens Seeds with nothing picked, so no card", SD, "select(v ? { type: 'variety', id: v.id } : null, !!v);", "select(null, !!v);"),
 ("Codex on #128: a press on a row goes nowhere", FD, "list.addEventListener('click', e => { const el = e.target.closest('[role=\"option\"]'); if (el) go(+el.dataset.at); });", ""),
 ("a supplier opens Seeds with an empty search", FD, "root.LRFSeeds.showFound({ query: name });", "root.LRFSeeds.showFound({});"),
 ("Openings opens the Timeline without its list", FD, "root.LRFOpenings.open({ cropId: '' }); } }));", "} }));"),
 ("Water is listed while its tab is hidden", FD, "if (!tab || tab.hidden) continue;", "if (!tab) continue;"),
 ("the box does not name the row in hand", FD, "box.setAttribute('aria-activedescendant', el.id);", ""),
 ("Find opens on the phone", FD, "App.state.ready && !document.body.classList.contains('phone') &&", "App.state.ready &&"),
 ("the index outlives a change to the plan", FD, "App.on('plan', () => { index = null;", "App.on('plan', () => {"),
 ("orange on every row", CSS, ".find .find-row.on { background:", ".find .find-row { background:"),
 ("the backdrop is blurred", CSS, "dialog.find::backdrop { background: transparent; }", "dialog.find::backdrop { background: transparent; backdrop-filter: blur(4px); }"),
 ("a keystroke's results are slow", FD, "    const t0 = performance.now(), q = box.value;", "    const t0 = performance.now(), q = box.value; while (performance.now() - t0 < 60) { /* slow */ }"),
 ("a group runs long", FD, "const SHOWN = { view: 6, garden: 4, bed: 6, crop: 4, variety: 6, planting: 8, supplier: 3 };", "const SHOWN = { view: 60, garden: 40, bed: 60, crop: 40, variety: 60, planting: 80, supplier: 30 };"),
 ("nonsense says nothing", FD, "none.textContent = rows.length ? '' : `Nothing in the plan matches “${q.trim()}”.`;", "none.textContent = '';"),
 ("a single letter matches the detail too", FD, "if (best < 2 && f.length > 1) for (const w of t.words)", "if (best < 2) for (const w of t.words)"),
]
if mode == "list": print(json.dumps({"page": len(PAGE)})); sys.exit(0)
faults = PAGE
if words: faults = [f for f in faults if any(w in f[0].lower() for w in words)]
faults = faults[int(os.environ.get("FROM", "0")):int(os.environ.get("TO", "999"))]
def unfaulted(names, ran):
    """What the check does with no fault in it, which is looked at first. A line that fails then can catch nothing, and a check that gives no result can catch nothing at all."""
    if not ran: print("with no fault in it the check gives no result: nothing can be shown to be caught", flush=True); return None
    if names: print("with no fault in it the check already fails, so these lines catch nothing: " + "; ".join(names)[:700], flush=True)
    return set(names)
copy = scratch / "mutant-find"; caught, missed, broken = [], [], []
for name, rel, was, new in ([(None, None, None, None)] if faults else []) + faults:
    if copy.exists(): shutil.rmtree(copy)
    shutil.copytree(app, copy, ignore=shutil.ignore_patterns("dev"))
    if name is not None:
        f = copy / rel; s = f.read_text(encoding="utf-8")
        if s.count(was) != 1 or was == new: broken.append((name, s.count(was))); print(f"BROKEN {name} :: the text to change is there {s.count(was)} times", flush=True); continue
        f.write_text(s.replace(was, new), encoding="utf-8")
    out = alone([sys.executable, "-I", str(tests / "find_check.py"), str(copy), str(scratch / "mutant-find-shots")], 600)[0]
    try: d = json.loads(out[out.rfind('{"passed"'):]); names = [x["name"] if isinstance(x, dict) else str(x) for x in d["failed"]]; ran = True
    except Exception: names = []; ran = False; print("   no result: " + out[-300:].replace("\n", " "), flush=True)
    if name is None: already = unfaulted(names, ran); continue
    fails = len(names); names = [n for n in names if already is not None and n not in already]
    (caught if names else missed).append(name)
    print(("caught " if names else "MISSED ") + name + " :: " + ("; ".join(names[:2])[:200] if names or not fails else "(only what fails with no fault in it too)"), flush=True)
print(json.dumps({"mode": mode, "faults": len(faults), "caught": len(caught), "missed": missed, "broken": [b[0] for b in broken]}))
