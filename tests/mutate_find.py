"""Deliberate faults for Find (js/find.js): one card that finds anything in the plan and takes the grower there. The header's
control loses its hint or its round shape; a key opens Find where it should not or not at all; Esc, the "Esc" in the head or a press
outside does not close it or closes what is under it; the keys inside stop moving; what was picked lately is forgotten, kept too long
or stored; a planting's days are not the Map's, or it is shown on a day it is not in its bed; a Backspace after a jump removes it; a
match no longer forgives or forgives too much; a variety or crop named shows a few of its plantings in the wrong order; a jump goes
to the wrong place, hides what it went to or writes into the plan; the index waits or outlives a change; the look breaks a rule.
Each is put into a copy of the app folder, and a line of find_check.py that passed with no fault in it must fail.
usage: python3 -I mutate_find.py <app> <scratch> <tests-dir> [page | list] [words…]     env FROM=, TO= to run a part
page: against find_check.py (about a minute a fault).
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
FD, SD, CSS, AS, EN = "js/find.js", "js/seeds.js", "css/app.css", "js/assume.js", "js/engine.js"
PAGE = [
 ("the header's control loses its hint", FD, "button.title = `Find  ${mac ? '⌘K' : 'Ctrl K'}`;", "button.title = 'Search';"),
 ("the header's control is square", CSS, ".find-btn { border-radius: var(--corner-pill); color: var(--ink-2); }", ".find-btn { color: var(--ink-2); }"),
 ("Ctrl+K opens nothing", FD, "!e.shiftKey && e.key.toLowerCase() === 'k') { if (open())", "!e.shiftKey && e.key.toLowerCase() === 'j') { if (open())"),
 ("“/” opens Find from inside a box", FD, "if (e.key === '/' && !typing && ", "if (e.key === '/' && "),
 ("“/” on Seeds opens Find, not the page's search", FD, " && App.state.view !== 'seeds') { if (open())", ") { if (open())"),
 ("review of #128: Find opens over another sheet", FD, " && !document.querySelector('dialog[open]:not(.find)');", ";"),
 ("Esc does not give the focus back", FD, "if (back && to && document.contains(to) && typeof to.focus === 'function') to.focus({ preventScroll: true });", "if (back && document.activeElement) document.activeElement.blur();"),
 ("review of #128: one Esc closes Find and the calendar under it", FD, "    root.addEventListener('keydown', escape, true);\n", ""),
 ("review of #128: the “Esc” in the head does nothing", FD, "dataset: { hook: 'find-close' }, onclick: () => close(true) }", "dataset: { hook: 'find-close' } }"),
 ("review of #128: a press outside no longer closes Find", FD, "{ e.preventDefault(); close(true); } } });", "{ e.preventDefault(); } } });"),
 ("review of #128: Tab leaves the box", FD, "    else if (e.key === 'Tab') e.preventDefault();", ""),
 ("review of #128: ↑ from the first row stays there", FD, "(at + step + n) % n", "Math.max(0, Math.min(n - 1, at + step))"),
 ("review of #128: Home does nothing", FD, "    } else if (e.key === 'Home' && rows.length && !box.value) { e.preventDefault(); hand(0, true); }\n", "    }\n"),
 ("review of #128: the list is said to be open with nothing in it", FD, "box.setAttribute('aria-expanded', String(!!rows.length));", "box.setAttribute('aria-expanded', 'true');"),
 ("review of #128: the box does not say what can be found", FD, "placeholder: 'A bed, crop, variety, planting, month, garden or supplier'", "placeholder: 'Find a bed, crop, variety, planting or view'"),
 ("what was picked is not remembered", FD, "recent = [t, ...recent.filter(x => !(x.kind === t.kind && x.id === t.id))].slice(0, RECENT);", "recent = recent.slice(0, RECENT);"),
 ("review of #128: Recent holds six", FD, "const RECENT = 5;", "const RECENT = 6;"),
 ("what was picked is stored in the browser", FD, "recent = [t, ...recent.filter(x => !(x.kind === t.kind && x.id === t.id))].slice(0, RECENT);", "recent = [t, ...recent.filter(x => !(x.kind === t.kind && x.id === t.id))].slice(0, RECENT); try { localStorage.setItem('lrf-find', JSON.stringify(recent.map(x => x.kind + ' ' + x.id))); } catch (_) {}"),
 ("on open, what was picked is read back from the browser", FD, "    box.value = '';\n    opened = new Set();", "    try { const kept = JSON.parse(localStorage.getItem('lrf-find-kept') || 'null'); if (kept) recent = kept; localStorage.setItem('lrf-find-kept', JSON.stringify(recent)); } catch (_) {}\n    box.value = '';\n    opened = new Set();"),
 ("a planting is shown on the day in hand, in its bed or not", FD, "if (d && E.dayDiff(d, App.state.date) !== 0) App.setDate(d);\n    App.select", "App.select"),
 ("the day moves to the planting's first day even when it is in its bed already", FD, "    if (there(App.state.date)) return App.state.date;\n", ""),
 ("review 2 of #128: the guard after a jump has no end", FD, "const GUARD = 1500;", "const GUARD = 600000;"),
 ("review of #128: a Backspace straight after a jump removes the planting", FD, "      e.preventDefault(); e.stopImmediatePropagation();\n    };", "    };"),
 ("review of #128: the keyboard is not put on the card after a jump", FD, "held.focus({ preventScroll: true }); }", "}"),
 ("review of #128: a planting's days are its own field and last picking, not the Map's", FD, "({ from: eng.occupancyFrom(p, r), through: eng.shownThrough(p, r) })", "({ from: r.field, through: r.actualClear || r.last })"),
 ("review of #128: a tower cycle's last day is kept when the next cycle starts on it", EN, "      return next ? held : until;", "      return until;"),
 ("review of #128: a stand that stays planted is said to end", FD, "const when = stays ? (span.from <= lo ? 'Stays planted' : `From ${dated(span.from)} · stays planted`)", "const when = stays ? `From ${dated(span.from)}`"),
 ("review 2 of #128: a day in another year does not say its year", FD, "const dated = d => (d.getFullYear() === year ? day(d) : `${day(d)}, ${d.getFullYear()}`);", "const dated = d => day(d);"),
 ("review of #128: plantings stand earliest first, not from the day in hand", FD, "(owner ? 0 : b.s - a.s) || fromToday(a.t, b.t)", "(owner ? 0 : b.s - a.s) || a.t.date - b.t.date"),
 ("review of #128: a variety named lists eight of its plantings", FD, "        if (owner) limit = ALL;\n", ""),
 ("review 2 of #128: a variety named lists other varieties' plantings with its own", FD, "        if (owner) xs = xs.filter(x => mine(x) === 0);", ""),
 ("review of #128: no row opens the rest of a group cut short", FD, "      if (g.more) {   // the rest of a group", "      if (false) {   // the rest of a group"),
 ("review 2 of #128: the row that opens the rest opens nothing", FD, "go: () => { opened.add(g.kind);", "go: () => {"),
 ("review of #128: in a planting's row the variety leads, the bed and days under it", FD, "{ kinds: ['bed'], name: `${App.bedLabel(b)} · ${when}`, detail: App.cropLabel(p),", "{ kinds: ['bed'], name: App.cropLabel(p), detail: `${App.bedLabel(b)} · ${when}`,"),
 ("accents are not folded", FD, ".normalize('NFKD').replace(/[\\u0300-\\u036f]/g, '').toLowerCase()", ".toLowerCase()"),
 ("only the first word of a name is matched", FD, "for (const w of t.nameWords) { if (w === f) return 4;", "for (const w of t.nameWords.slice(0, 1)) { if (w === f) return 4;"),
 ("a plural is not forgiven", FD, "const forms = word.length > 3 && /s$/.test(word) ? [word, word.replace(/ies$/, 'y'), word.replace(/es$/, ''), word.slice(0, -1)] : [word];", "const forms = [word];"),
 ("Codex on #128: a plural in -ies is not forgiven", FD, "[word, word.replace(/ies$/, 'y'), word.replace(/es$/, ''), word.slice(0, -1)]", "[word, word.replace(/es$/, ''), word.slice(0, -1)]"),
 ("months are not matched", FD, "if (!best && t.months && f.length >= 3)", "if (false)"),
 ("a question's words must all match", FD, "if (!x && needed) { s = -1; break; }", "if (!x) { s = -1; break; }"),
 ("review of #128: a question word is passed over where a name holds it", FD, "PASS.includes(w) && !(names.has(w) && i > 0 && pairs.has(words[i - 1] + ' ' + w))", "PASS.includes(w)"),
 ("review 3 of #128: a letter some name holds is taken as that name wherever it stands (“where is a tomato” is House A's only)", FD, "PASS.includes(w) && !(names.has(w) && i > 0 && pairs.has(words[i - 1] + ' ' + w))", "PASS.includes(w) && !names.has(w)"),
 ("review 5 of #128: “go” and “open” are words to match (“go to bed 5” lists varieties that start with Go and no bed)", FD, "'show', 'find', 'go', 'open', 'get', 'see', 'my', 'and'];", "'show', 'find', 'my', 'and'];"),
 ("review 4 of #128: a question word passed over still adds to a row's rank (“take me to bed 14” opens a tower)", FD, "if (needed) s += x;", "s += x;"),
 ("review 4 of #128: a letter that stands where a name has it starts any word while it is the last typed (“show me house b” lists basil)", FD, "i === words.length - 1 && !(i > 0 && pairs.has(words[i - 1] + ' ' + w))", "i === words.length - 1"),
 ("review 3 of #128: every space answers to “bed” as much as a bed does (“bed 14” lists the towers first)", FD, "best = t.kinds[0] === f ? 2 : 1;", "best = 2;"),
 ("review 3 of #128: the views' names are made small with Water off to give the button room", CSS, "dialog.find { position: fixed;", "@media (min-width: 701px) and (max-width: 1340px) { .views button { font-size: var(--type-13); } }\ndialog.find { position: fixed;"),
 ("review 3 of #128: the header's buttons are drawn closer to give the button room", CSS, "dialog.find { position: fixed;", "@media (max-width: 1340px) { .top-actions { gap: var(--space-4); } }\ndialog.find { position: fixed;"),
 ("review 2 of #128: the word still typed starts a kind of place (“Amber B” finds every bed)", FD, "if (!best && t.kinds.includes(f)) best = t.kinds[0] === f ? 2 : 1;", "if (!best && t.kinds.some(k => k.startsWith(f))) best = 2;"),
 ("review of #128: a single figure among other words starts a number", FD, "(/\\d/.test(word) || !last)", "!last"),
 ("review of #128: the counts in a row's detail are matched", FD, "words: [...new Set(where.flatMap(wordsOf))],", "words: [...new Set([...where, show.detail || ''].flatMap(wordsOf))],"),
 ("review of #128: “harvest” does not find the Forecast", FD, "['harvest', ['harvest', 'revenue', 'picking']]", "['harvest', ['revenue', 'picking']]"),
 ("the whole name typed no longer ranks first", FD, "if (t.folded === whole) s += 100; else if (t.folded.startsWith(whole)) s += 50;", ""),
 ("a group's best row no longer orders the groups", FD, "return groups.sort((a, b) => b.best - a.best || ORDER[a.kind] - ORDER[b.kind]);", "return groups.sort((a, b) => ORDER[b.kind] - ORDER[a.kind]);"),
 ("a jump writes into the plan", FD, "    close(false);\n    t.go();", "    close(false);\n    App.state.plan.settings.lastFound = t.id;\n    t.go();"),
 ("a bed is shown on the Map but not picked", FD, "function goBed(id) { toMap(); root.LRFCard.openBedFromMap(id); }", "function goBed(id) { toMap(); }"),
 ("review of #128: a bench opens on the Map, which does not draw it", FD, "go: () => (bench ? goNursery(null) : goBed(b.id))", "go: () => goBed(b.id)"),
 ("review of #128: a planting on a bench opens on the Map", FD, "go: () => (bench ? goNursery(p) : goPlanting(p.id))", "go: () => goPlanting(p.id)"),
 ("a garden is not framed", FD, "requestAnimationFrame(() => requestAnimationFrame(() => root.LRFMap.fitGarden(id, true)));", ""),
 ("a crop opens the Assumptions list at its head, not its row", FD, "root.LRFAssume.setMode('harvest', 'list', id);", "root.LRFAssume.setMode('harvest', 'list');"),
 ("review 2 of #128: the list turns to all crops without a word", AS, "        UI.toast(`All crops shown: ${c.name} is not in the plan.`);", ""),
 ("review of #128: a crop not in the plan stays hidden under “My crops”", AS, "const listed = ui.mode === 'start' || (ui.mode === 'harvest' && way === 'list');", "const listed = ui.mode === 'start';"),
 ("a search on Seeds that hides the variety is kept", SD, "    else if (v && ui.query.trim() && !text(v).includes(ui.query.trim().toLowerCase())) { ui.query = ''; $('sdSearch').value = ''; }\n", ""),
 ("review of #128: a filter on Seeds that hides the variety is kept", SD, "    if (shown.some(x => !passes(m, x, ui.filter))) ui.filter = 'all';\n", ""),
 ("review of #128: a filter on Seeds is cleared though it hides nothing", SD, "    if (shown.some(x => !passes(m, x, ui.filter))) ui.filter = 'all';", "    ui.filter = 'all';"),
 ("a variety opens Seeds with nothing picked, so no card", SD, "select(v ? { type: 'variety', id: v.id } : null, !!v);", "select(null, !!v);"),
 ("Codex on #128: a supplier's varieties stay in their collapsed groups", SD, "    for (const x of shown) ui.closed.delete(x.cropId);\n", ""),
 ("review of #128: a supplier's list keeps Seeds' earlier scroll", SD, "    if (!v) requestAnimationFrame(() => requestAnimationFrame(() => { const el = $('sdScroll'); if (el) el.scrollTop = 0; }));\n", ""),
 ("Codex on #128: a press on a row goes nowhere", FD, "list.addEventListener('click', e => { const el = e.target.closest('[role=\"option\"]'); if (el) go(+el.dataset.at); });", ""),
 ("a supplier opens Seeds with an empty search", FD, "root.LRFSeeds.showFound({ query: name });", "root.LRFSeeds.showFound({ query: '' });"),
 ("Openings opens the Timeline without its list", FD, "root.LRFOpenings.open({ cropId: '' }); } }));", "} }));"),
 ("Water is listed while its tab is hidden", FD, "if (!tab || tab.hidden) continue;", "if (!tab) continue;"),
 ("the box does not name the row in hand", FD, "box.setAttribute('aria-activedescendant', el.id);", ""),
 ("Find opens on the phone", FD, "App.state.ready && !document.body.classList.contains('phone') &&", "App.state.ready &&"),
 ("the index outlives a change to the plan", FD, "App.on('plan', () => { index = null;", "App.on('plan', () => {"),
 ("review of #128: the index waits for Find to be built", FD, "    idle = root.requestIdleCallback ? root.requestIdleCallback(run, { timeout: 2000 }) : root.setTimeout(run, 200);\n", ""),
 ("orange on every row", CSS, ".find .find-row.on { background:", ".find .find-row { background:"),
 ("the backdrop is blurred", CSS, "dialog.find::backdrop { background: transparent; }", "dialog.find::backdrop { background: transparent; backdrop-filter: blur(4px); }"),
 ("a keystroke's results are slow", FD, "    const t0 = performance.now(), q = box.value;", "    const t0 = performance.now(), q = box.value; while (performance.now() - t0 < 60) { /* slow */ }"),
 ("a group runs long", FD, "const SHOWN = { view: 6, garden: 4, bed: 6, crop: 4, variety: 6, planting: 8, supplier: 3 };", "const SHOWN = { view: 60, garden: 40, bed: 60, crop: 40, variety: 60, planting: 80, supplier: 30 };"),
 ("nonsense says nothing", FD, "none.textContent = rows.length ? '' : `Nothing in the plan matches “${q.trim()}”.`;", "none.textContent = '';"),
 ("a single letter matches the detail too", FD, "if (best < 2 && !alone) for (const w of t.words)", "if (best < 2) for (const w of t.words)"),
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
