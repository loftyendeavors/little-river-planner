"""Deliberate faults for a task ticked on the Tasks page (recorded at once, then its row folds, then the list is drawn again):
each is put into a copy of the app folder, and a line of tick_check.py that passed with no fault in it must fail.
usage: python3 -I mutate_tick.py <app> <scratch> <tests-dir> [page | list] [words…]     env FROM=, TO= to run a part
page: against tick_check.py (about a quarter of a minute a fault).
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
SV = "js/sowview.js"
HOLD = "    if (completion && (!completion.engine || completion.engine === App.state.engine)) return;"
REPEAT = """    if (completion && completion.rows.has(key)) {
      if (act === 'tick') waitToCollapse(holdCompletion());
      return;
    }"""
END = "fold.collapsing = root.setTimeout(() => { if (completion === fold) render(); }, 300);"
TICK = [
 ("the work is recorded after the row has folded, as it was", SV, "    try { recorded = finishTick(t, date); }", "    try { recorded = true; root.setTimeout(() => finishTick(t, date), 780); }"),
 ("the list is drawn again at once, so the row never folds", SV, HOLD, ""),
 ("the list is not drawn again when the row has folded", SV, END, END.replace("render()", "cancelCompletion()")),
 ("the list stays held after the fold", SV, END, END.replace("render()", "refresh()")),
]
RAPID = [
 ("the second press is lost while a different row folds", SV, REPEAT, "    if (completion) return;"),
 ("repeating the same press takes the work back", SV, REPEAT, "    if (completion && completion.rows.has(key)) { takeBack(byKey(key)); return; }"),
 ("a repeated press leaves the old deadline to move the rows", SV, "      if (act === 'tick') waitToCollapse(holdCompletion());", ""),
 ("a new tick redraws early and moves the targets down the list", SV, "    if (completion && act !== 'tick' && act !== 'fold') render();", "    if (completion && act !== 'fold') render();"),
 ("reduced motion redraws on every tick and moves the remaining targets", SV, "    if (!row || !row.isConnected) { finishTick(t, date); render(); return; }", "    if (!row || !row.isConnected || calm()) { finishTick(t, date); render(); return; }"),
 ("an interrupted collapse keeps moving the rows", SV, "      if (previous.collapsing !== null) {", "      if (false) {"),
 ("a stale open row reverses the work already recorded", SV, "    if (key && (!t || isOpen(t) !== wasOpen)) return;", "    if (key && !t) return;"),
 ("a superseded timer starts a collapse", SV, "      if (completion !== fold) return;\n", ""),
 ("a superseded collapse redraws the list", SV, END, END.replace("if (completion === fold) ", "")),
 ("Undo waits for the recorded row's fold", SV, HOLD, "    if (completion) return;"),
]
PAGE = [("tick_check.py", *fault) for fault in TICK] + [("rapid_tick_check.py", *fault) for fault in RAPID]
if mode == "list": print(json.dumps({"page": len(PAGE)})); sys.exit(0)
faults = PAGE
if words: faults = [f for f in faults if any(w in f[1].lower() for w in words)]
faults = faults[int(os.environ.get("FROM", "0")):int(os.environ.get("TO", "999"))]
def unfaulted(names, ran):
    """What the check does with no fault in it, which is looked at first. A line that fails then can catch nothing, and a check that gives no result can catch nothing at all."""
    if not ran: print("with no fault in it the check gives no result: nothing can be shown to be caught", flush=True); return None
    if names: print("with no fault in it the check already fails, so these lines catch nothing: " + "; ".join(names)[:700], flush=True)
    return set(names)
copy = scratch / "mutant-tick"; caught, missed, broken, baseline = [], [], [], {}
clean = [(script, None, None, None, None) for script in dict.fromkeys(f[0] for f in faults)]
for script, name, rel, was, new in clean + faults:
    if copy.exists(): shutil.rmtree(copy)
    shutil.copytree(app, copy, ignore=shutil.ignore_patterns("dev"))
    if name is not None:
        f = copy / rel; s = f.read_text(encoding="utf-8")
        if s.count(was) != 1 or was == new: broken.append((name, s.count(was))); print(f"BROKEN {name} :: the text to change is there {s.count(was)} times", flush=True); continue
        f.write_text(s.replace(was, new), encoding="utf-8")
    out = alone([sys.executable, "-I", str(tests / script), str(copy), str(scratch / "mutant-tick-shots")], 600)[0]
    try: d = json.loads(out[out.rfind('{"passed"'):]); names = [x["name"] if isinstance(x, dict) else str(x) for x in d["failed"]]; ran = True
    except Exception: names = []; ran = False; print("   no result: " + out[-300:].replace("\n", " "), flush=True)
    if name is None: baseline[script] = unfaulted(names, ran); continue
    already = baseline[script]
    fails = len(names); names = [n for n in names if already is not None and n not in already]
    (caught if names else missed).append(name)
    print(("caught " if names else "MISSED ") + name + " :: " + ("; ".join(names[:2])[:200] if names or not fails else "(only what fails with no fault in it too)"), flush=True)
print(json.dumps({"mode": mode, "faults": len(faults), "caught": len(caught), "missed": missed, "broken": [b[0] for b in broken]}))
