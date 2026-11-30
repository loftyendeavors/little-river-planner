"""Deliberate faults for a plan started from nothing ("Start a new plan…" on the first screen): each is put into a copy of the
app folder, and a line of start_plan_check.py (page) or of start_plan_test.cjs (node) that passed with no fault in it must fail.
usage: python3 -I mutate_start.py <app> <scratch> <tests-dir> [page | node | list] [words…]     env FROM=, TO= to run a part
page: against start_plan_check.py (about a quarter of a minute a fault). node: against start_plan_test.cjs (a second).
list: how many faults there are of each kind, and nothing else.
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
AP, MN, IO, FD, IX = "js/app.js", "js/main.js", "js/planio.js", "js/farmdates.js", "index.html"
PAGE = [
 ("the first screen does not offer it", MN, "  $('firstStart').addEventListener('click', startDialog);\n", ""),
 ("it is offered where a stored plan could not be opened", AP, "canStartPlan: () => isSample() && !state.unreadable && !elsewhere()", "canStartPlan: () => isSample() && !elsewhere()"),
 ("a plan is started where the stored one could not be opened", AP, "    if (!isSample() || state.unreadable) return refuse('A plan is already in this browser.", "    if (!isSample()) return refuse('A plan is already in this browser."),
 ("it is offered on a device set up for Cloud sync", AP, " && !elsewhere() && !cloudMayHoldPlan(),", " && !elsewhere(),"),
 ("a plan is started on a device set up for Cloud sync", AP, "    if (cloudMayHoldPlan()) return refuse('This device is connected to Cloud sync.", "    if (false) return refuse('This device is connected to Cloud sync."),
 ("a device whose cloud holds no plan can never start one", AP, "return !!c.configured && c.status !== 'empty'; }", "return !!c.configured; }"),
 ("it is offered in a second window", AP, "canStartPlan: () => isSample() && !state.unreadable && !elsewhere() && ", "canStartPlan: () => isSample() && !state.unreadable && "),
 ("a day typed for a frost is lost when the year lacks it", MN, "const d = typed.get(el); if (d) el.value = `${y}-${d}`; } });", "const d = md(el); if (d) el.value = `${y}-${d}`; } });"),
 ("it is offered on the phone's page", MN, "    $('firstStart').hidden = !App.canStartPlan() || document.body.classList.contains('phone');", "    $('firstStart').hidden = !App.canStartPlan();"),
 ("it does not come back when the window is wide again", MN, "  root.addEventListener('resize', () => root.setTimeout(firstRun, 0));", "  void 0;"),
 ("Enter in a field does nothing", MN, "go = h('button.btn.primary', { type: 'submit', dataset: { hook: 'start-go' } }, 'Start the plan');", "go = h('button.btn.primary', { type: 'button', onclick: () => form.requestSubmit(), dataset: { hook: 'start-go' } }, 'Start the plan');\n    name.addEventListener('keydown', e => { if (e.key === 'Enter') e.preventDefault(); });"),
 ("the frosts stay in the year first offered", MN, "for (const el of [last, first]) { const d = typed.get(el); if (d) el.value = `${y}-${d}`; } });", "void y; });"),
 ("frosts that leave no season are refused in words about other dates", AP, "    if (FD.check(dates).length) return { ok: false, key: 'frostFirst', why: 'The two frosts are too close together, or too near the year’s end, for a season of field planting.' };", "    if (FD.check(dates).length) return { ok: false, key: 'frostFirst', why: FD.check(dates)[0].text };"),
 ("a plan can be started with no name", AP, "    if (!farm) return { ok: false, key: 'farm', why: 'Give the farm a name.' };\n", ""),
 ("frosts out of order are not refused", AP, "    if (!(dates.frostLast < dates.frostFirst)) return { ok: false, key: 'frostFirst', why: 'The first fall frost has to come after the last spring frost.' };\n    // the field dates are worked, not typed: where they make no season, that is said of the frosts, which were\n    if (FD.check(dates).length) return", "    if (false) return"),
 ("the dates worked from the frosts are not said", MN, "says.textContent = c.ok ? `Cool-season crops from", "says.textContent = c.ok && false ? `Cool-season crops from"),
 ("the year offered is always the year to come", IO, "(today || new Date()).getMonth() >= 9 ? 1 : 0", "1"),
 ("the farm's name is not kept", IO, "...start.dates, farm: start.farm, year: start.year }", "...start.dates, year: start.year }"),
 ("the year typed is not kept", IO, "...start.dates, farm: start.farm, year: start.year }", "...start.dates, farm: start.farm }"),
 ("only the two frosts are written: the field dates stay the built-in ones", IO, "...JSON.parse(JSON.stringify(lib.defaults)), ...start.dates, farm:", "...JSON.parse(JSON.stringify(lib.defaults)), frostLast: start.dates.frostLast, frostFirst: start.dates.frostFirst, farm:"),
 ("the new plan keeps the sample's ground", IO, "      v: 3, gardens: [], beds: [], plantings: [], crops: [],", "      v: 3, gardens: JSON.parse(JSON.stringify(lib.sampleGardens)), beds: JSON.parse(JSON.stringify(lib.sampleBeds)), plantings: [], crops: [],"),
 ("the layout is not opened", MN, "{ dialog.close(); if (root.LRFMapEdit) root.LRFMapEdit.open(); }", "{ dialog.close(); }"),
 ("the window stays open over the new plan", MN, "{ dialog.close(); if (root.LRFMapEdit) root.LRFMapEdit.open(); }", "{ if (root.LRFMapEdit) root.LRFMapEdit.open(); }"),
 ("the plan is said to be loaded from a file", AP, "    core.lrfNext = extra.fresh ? {", "    core.lrfNext = extra.fresh && false ? {"),
 ("the page does not say what to do first", AP, "    toast(kept ? `${start.farm}, ${start.year}: the plan is started and kept in this browser. Press New garden… and drag a block on the map.`", "    toast(kept ? `${start.farm}, ${start.year}: the plan is started and kept in this browser.`"),
 ("a plan that could not be written is said to be kept", AP, "    if (kept) try { await store.saveNow(state.plan); } catch (_) { kept = false; }\n", ""),
 ("a backup's file is named as before for every farm", AP, "return `${farm || (name ? 'farm' : 'little-river')}-plan`; };", "return 'little-river-plan'; };"),
 ("a plan is started over one already in the browser", AP, "    if (!isSample() || state.unreadable) return refuse('A plan is already in this browser. Download a backup of it before starting another.');\n", ""),
]
NODE = [
 ("the field dates are the built-in ones whatever the frosts", FD, "at = E.addDays(day(out[base[f.key]]), apart(builtIn, defaults[base[f.key]]));", "at = day(builtIn);"),
 ("outdoor planting ends by the last spring frost", FD, "lastOutdoorField: 'frostFirst' };", "lastOutdoorField: 'frostLast' };"),
 ("a date worked past the year's end is no day", FD, "out[f.key] = at.getFullYear() === Y ? E.d2s(at).slice(5) : (at.getFullYear() < Y ? '01-01' : '12-31');", "out[f.key] = E.d2s(at).slice(5) + (at.getFullYear() === Y ? '' : '-x');"),
 ("a frost that is no day is worked from all the same", FD, "    if (!real(frostLast) || !real(frostFirst) || !real(defaults.frostLast) || !real(defaults.frostFirst)) return null;\n", "    if (!real(defaults.frostLast) || !real(defaults.frostFirst)) return null;\n"),
 ("the dates are worked in one fixed year whatever the plan's", FD, "Y = Number.isInteger(year) ? year : 2001;", "Y = 2001;"),
 ("Feb 29 is taken for a day of any year", FD, "real = md => validMonthDay(md) && E.validDate(day(md)) && E.d2s(day(md)) === `${Y}-${md}`,", "real = md => validMonthDay(md),"),
 ("the empty plan is given the sample's mark", IO, "settings: { ...JSON.parse(JSON.stringify(lib.defaults)), ...start.dates, farm: start.farm, year: start.year }, cropUnits: {}, salesMix: {}, products: []\n    };\n  }\n  /** The year", "settings: { ...JSON.parse(JSON.stringify(lib.defaults)), ...start.dates, farm: start.farm, year: start.year }, cropUnits: {}, salesMix: {}, products: [], lrfNext: { sample: true }\n    };\n  }\n  /** The year"),
 ("October is still this year", IO, "getMonth() >= 9 ? 1 : 0", "getMonth() >= 10 ? 1 : 0"),
]
if mode == "list": print(json.dumps({"page": len(PAGE), "node": len(NODE)})); sys.exit(0)
faults = NODE if mode == "node" else PAGE
if words: faults = [f for f in faults if any(w in f[0].lower() for w in words)]
faults = faults[int(os.environ.get("FROM", "0")):int(os.environ.get("TO", "999"))]
def unfaulted(names, ran):
    """What the check does with no fault in it, which is looked at first. A line that fails then can catch nothing, and a check that gives no result can catch nothing at all."""
    if not ran: print("with no fault in it the check gives no result: nothing can be shown to be caught", flush=True); return None
    if names: print("with no fault in it the check already fails, so these lines catch nothing: " + "; ".join(names)[:700], flush=True)
    return set(names)
STOPS = ("(the test stopped", "the check ran to its end")   # a check that only stops has named no line: that is not a catch
copy = scratch / "mutant-start"; caught, missed, broken = [], [], []
for name, rel, was, new in ([(None, None, None, None)] if faults else []) + faults:
    if copy.exists(): shutil.rmtree(copy)
    shutil.copytree(app, copy, ignore=shutil.ignore_patterns("dev"))
    if name is not None:
        f = copy / rel; s = f.read_text(encoding="utf-8")
        if s.count(was) != 1 or was == new: broken.append((name, s.count(was))); print(f"BROKEN {name} :: the text to change is there {s.count(was)} times", flush=True); continue
        f.write_text(s.replace(was, new), encoding="utf-8")
    cmd = ["node", str(tests / "start_plan_test.cjs"), str(copy)] if mode == "node" else [sys.executable, "-I", str(tests / "start_plan_check.py"), str(copy), str(scratch / "mutant-start-shots")]
    out = alone(cmd, 600)[0]
    try: d = json.loads(out[out.rfind('{"passed"'):]); names = [x["name"] if isinstance(x, dict) else str(x) for x in d["failed"]]; ran = True
    except Exception: names = []; ran = False; print("   no result: " + out[-300:].replace("\n", " "), flush=True)
    if name is None: already = unfaulted(names, ran); continue
    fails = len(names); names = [n for n in names if already is not None and n not in already and not n.startswith(STOPS)]
    (caught if names else missed).append(name)
    print(("caught " if names else "MISSED ") + name + " :: " + ("; ".join(names[:2])[:200] if names or not fails else "(only what fails with no fault in it too)"), flush=True)
print(json.dumps({"mode": mode, "faults": len(faults), "caught": len(caught), "missed": missed, "broken": [b[0] for b in broken]}))
