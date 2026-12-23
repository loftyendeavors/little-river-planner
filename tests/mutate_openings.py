"""Deliberate faults for Openings (js/openings.js): every opening on the farm in one list. The list loses the beds with nothing
planned, re-ranks what fits, says an amount wrong, sorts or filters wrongly, plants something other than the panel would, keeps a
choice in the plan, forgets where it was left, loses its way back, the Forecast's link opens on no crop or on a week that is no
short week, Undo does not undo or is reached by a double-click, the openings where nothing fits lead or say "too short" again,
the crop outlives Done, and a start of a name several crops share is wiped.
Each is put into a copy of the app folder, and a line of openings_check.py that passed with no fault in it must fail.
usage: python3 -I mutate_openings.py <app> <scratch> <tests-dir> [page | list] [words…]     env FROM=, TO= to run a part
page: against openings_check.py (about forty seconds a fault).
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
OP, AH, HV, SU = "js/openings.js", "js/ahead.js", "js/harvestview.js", "js/succession.js"
PAGE = [
 ("the list leaves out the beds with nothing planned this season", OP, "all: S.openings(eng, { empty: true }),", "all: S.openings(eng),"),
 ("what fits is ranked again, not in the panel's own order", OP, "if (!k.fits.has(o.id)) k.fits.set(o.id, A().fitsIn(k.eng, o));", "if (!k.fits.has(o.id)) k.fits.set(o.id, A().fitsIn(k.eng, o).slice().reverse());"),
 ("a crop's amount is not the panel's", OP, "(a => /\\d$/.test(a) ? a + ' each' : a)(F.amount(t.units, t.unit,", "(a => /\\d$/.test(a) ? a + ' each' : a)(F.amount(t.units * 1.1, t.unit,"),
 ("longest first goes by days alone, not days × feet", OP, "out.sort((a, b) => size(b.o) - size(a.o));", "out.sort((a, b) => b.o.days - a.o.days);"),
 ("the kind of ground is not filtered", OP, "      if (!here) continue;\n", ""),
 ("Plant puts the crop in a week after the day the panel would", OP, "const p = A().plant(o, t, crop, { page: true });", "const p = A().plant(o, { ...t, p: { ...t.p, date: E.d2s(E.addDays(E.s2d(t.p.date), 7)) } }, crop, { page: true });"),
 ("a choice of the list is kept in the plan", OP, "const savePrefs = () => { try { root.localStorage.setItem(", "const savePrefs = () => { try { (App.state.plan.lrfNext || (App.state.plan.lrfNext = {})).openings = view.kind; root.localStorage.setItem("),
 ("the list forgets where it was left", OP, "    view.scroll = list.scrollTop;\n", "    view.scroll = 0;\n"),
 ("the opening's panel has no way back to the list", AH, "const back = sel.fromOpenings && root.LRFOpenings ? host.querySelector('#ahToBed') : null;", "const back = null;"),
 ("the Forecast's link opens the list on every crop", HV, "root.LRFOpenings.open({ cropId: row.cropId, week:", "root.LRFOpenings.open({ week:"),
 ("#748: the Forecast's link drops the week that was clicked", HV, "cropId: row.cropId, week: {", "cropId: row.cropId, was: {"),
 ("#748: openings that add nothing in the week stay on its list", OP, "fit = week ? weekFit(o, view.cropId, week) : cropFit(o, view.cropId);", "fit = week ? (weekFit(o, view.cropId, week) || cropFit(o, view.cropId)) : cropFit(o, view.cropId);"),
 ("#748: the week's list keeps the general order, not what each adds", OP, "if (week.ranked) out.sort((a, b) => b.adds - a.adds);", ""),
 ("#748: a row's figure for the week is its whole season's", OP, "k.adds.set(key, w.grain === 'day' ? F.shown(n) : F.sendShown(n, w.unit));", "k.adds.set(key, n > 0 ? fit.units : 0);"),
 ("#748: a week asked as commercial counts a personal bed", SU, "const use = options.use === 'commercial' || options.use === 'personal' ? options.use : 'all';", "const use = 'all';"),
 ("#748: with nothing marked for personal use, a bed marked personal still supplies a week", HV, "target > 0 ? 'commercial' : model().personal ? shownModel().use : 'commercial' }", "target > 0 ? 'commercial' : shownModel().use }"),
 ("#748: Show all dates keeps the week", OP, "onclick: () => set({ week: null }) }, 'Show all dates')", "onclick: () => set({}) }, 'Show all dates')"),
 ("Codex on #121: text that names no crop leaves the box saying it while the list stays on the old crop", OP, "if (v && !c) { input.value = crop ? crop.name : ''; input.select(); note.hidden = true; return; }", "if (v && !c) return;"),
 ("a crop typed by the start of its name is not taken", OP, "(starts.length === 1 ? starts[0] : null)", "null"),
 ("Codex on #121: the row pressed again keeps the crop looked at before", OP, "pick: cropId ? { cropId, varietyId: '', date: '', ft: '' } : null, all: false });", "pick: cropId ? { cropId, varietyId: '', date: '', ft: '' } : O.pick, all: false });"),
 ("a row where nothing fits says it is too short again", OP, "return k.mine ? 'No crop fits here, on your crop list or in the library.' : 'No crop in the library fits here.';", "return k.mine ? 'Too short for anything on your crop list.' : 'Too short for any crop in the library.';"),
 ("a row where nothing on the list fits blames the list though the library has none either", OP, "if (k.mine && k.lib.get(o.id)) return 'Nothing on your crop list fits here.';", "if (k.mine) return 'Nothing on your crop list fits here.';"),
 ("the list opens on every opening, those where nothing fits among them", OP, "scroll: 0, all: false };", "scroll: 0, all: true };"),
 ("the head counts every opening as one where something fits", OP, "if (here) { total++; if (any) fitting++; }", "if (here) { total++; fitting++; }"),
 ("a double-click on Plant reaches the Undo that comes under it", OP, "if (Date.now() - ans.made < SETTLE) return; ", ""),
 ("the crop chosen stays after Done", OP, "button.addEventListener('click', () => open({ cropId: '' }));", "button.addEventListener('click', () => open());"),
 ("a start several crops share is wiped from the box", OP, "if (v && !c && starts.length > 1) { note.textContent = 'Several crops start so: pick one'; note.hidden = false; return; }", ""),
 ("the Forecast's link stands on any week with nothing picked, before the season too", HV, "return F.gaps(shownModel(), [row]).some(g => g.i0 <= col.i0 && col.i1 <= g.i1);", "return true;"),
 ("Undo on the row takes nothing back", OP, "answer = null; App.undo({ quiet: true }); } }, 'Undo')", "answer = null; App.emit('plan'); } }, 'Undo')"),
 ("#1214: a date before today is offered", SU, "const minSow = options.today ? parseToday(options.today) : null;", "const minSow = null;"),
 ("#1214: transplant nursery lead time is ignored against today", SU, "if (minSow) {\n      const start = r.sow || r.field;", "if (minSow) {\n      const start = r.field;"),
 ("#1214: the summer note is dropped", SU, "if (summer) base.summer = summer;", ""),
 ("#1214: week mode uses each opening's default date instead of searching", OP, "fit = week ? weekFit(o, view.cropId, week) : cropFit(o, view.cropId);", "fit = cropFit(o, view.cropId);"),
 ("#1214: remaining shortfall is dropped when a target or buyer demand is known", OP, "if (gap && gap.short > 0) {", "if (false && gap && gap.short > 0) {"),
 ("#1214: untracked seed stock is reported as short", SU, "if (hasUntracked) return info;", "if (false && hasUntracked) return info;"),
 ("#1214: confirmed seed short warning is dropped", OP, "if (st.state === 'short') {", "if (false && st.state === 'short') {"),
 ("#1214: Plant from a Forecast week stays in Openings instead of returning to Forecast", OP, "if (view.week) {", "if (false && view.week) {"),
 ("#1214: On the map opens Timeline instead of Map", OP, "if (App.state.view !== 'map') App.setView('map');", "if (App.state.view !== 'timeline') App.setView('timeline');"),
 ("#1214: buyer demand uses Forecast's personal or all view instead of commercial", HV, "target > 0 ? 'commercial' : model().personal ? shownModel().use : 'commercial'", "model().personal ? shownModel().use : 'commercial'"),
 ("#1214: still short rounds existing and added supply separately instead of combining raw supply", OP, "const after = roundWeek(gap.haveRaw + (t.addsRaw || 0), w);", "const after = gap.have + adds;"),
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
copy = scratch / "mutant-openings"; caught, missed, broken = [], [], []
for name, rel, was, new in ([(None, None, None, None)] if faults else []) + faults:
    if copy.exists(): shutil.rmtree(copy)
    shutil.copytree(app, copy, ignore=shutil.ignore_patterns("dev"))
    if name is not None:
        f = copy / rel; s = f.read_text(encoding="utf-8")
        if s.count(was) != 1 or was == new: broken.append((name, s.count(was))); print(f"BROKEN {name} :: the text to change is there {s.count(was)} times", flush=True); continue
        f.write_text(s.replace(was, new), encoding="utf-8")
    out = alone([sys.executable, "-I", str(tests / "openings_check.py"), str(copy), str(scratch / "mutant-openings-shots")], 600)[0]
    try: d = json.loads(out[out.rfind('{"passed"'):]); names = [x["name"] if isinstance(x, dict) else str(x) for x in d["failed"]]; ran = True
    except Exception: names = []; ran = False; print("   no result: " + out[-300:].replace("\n", " "), flush=True)
    if name is None: already = unfaulted(names, ran); continue
    fails = len(names); names = [n for n in names if already is not None and n not in already]
    (caught if names else missed).append(name)
    print(("caught " if names else "MISSED ") + name + " :: " + ("; ".join(names[:2])[:200] if names or not fails else "(only what fails with no fault in it too)"), flush=True)
print(json.dumps({"mode": mode, "faults": len(faults), "caught": len(caught), "missed": missed, "broken": [b[0] for b in broken]}))
