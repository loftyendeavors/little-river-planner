"""Deliberate faults for dates typed with the keyboard (UI.dateTyped: the map's date, a run's two dates on Successions, a waiting
planting's date): each is put into a copy of the app folder, and a line of typed_dates_check.py that passed with no fault in it
must fail.
usage: python3 -I mutate_typed.py <app> <scratch> <tests-dir> [page | list] [words…]     env FROM=, TO= to run a part
page: against typed_dates_check.py (about a quarter of a minute a fault).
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
UI, SU, SE, SR, PA, AH = "js/ui.js", "js/successions.js", "js/season.js", "js/series.js", "js/panels.js", "js/ahead.js"
PAGE = [
 ("a date is taken at every key, as it was", UI, "      if (!typing) { waiting = false; take(input.value); return; }\n", "      waiting = false; take(input.value); return;\n"),
 ("a date typed through waits until the field is left", UI, "      if (digits >= 8) done();\n", ""),
 ("Enter does not take a typed date", UI, "      if (e.key === 'Enter') { done(); return; }\n", "      if (e.key === 'Enter') return;\n"),
 ("leaving the field does not take a typed date", UI, "    input.addEventListener('blur', e => done(e.relatedTarget));\n", ""),
 ("the pointer moving off the field does not take a typed date", UI, "if (dateWaiting && e.target !== dateWaiting.input) dateWaiting.done();", "void e;"),
 ("an arrow key is not counted as typing", UI, "e.key.length === 1 || e.key.startsWith('Arrow') || ", "e.key.length === 1 || "),   # the whole of the date field's own test: the hint's test of an arrow (0.100) holds the shorter text too
 ("a date picked from the calendar waits like a typed one", UI, "      if (!typing) { waiting = false; take(input.value); return; }\n", ""),
 ("a press on the field after typing does not end the typing: a date then picked waits", UI, "    input.addEventListener('pointerdown', () => { typing = false; digits = 0; });", "    input.addEventListener('pointerdown', () => { digits = 0; });"),
 ("the focus is lost when the page is drawn again", UI, "      if (next) next.focus();\n", ""),
 ("leaving for another field that was drawn again leaves the focus nowhere", UI, "      const next = twin(to) || (here ? twin(input) : null);", "      const next = here ? twin(input) : null;"),
 ("the map's date is taken at every key", SE, "    UI.dateTyped($('datePick'), value => { const d = E.s2d(value); if (E.validDate(d)) App.setDate(d); else drawDate(); });", "    $('datePick').addEventListener('change', e => { const d = E.s2d(e.target.value); if (E.validDate(d)) App.setDate(d); else drawDate(); });"),
 ("a run's dates are taken at every key", SU, "UI.dateTyped(h('input', { type: 'date', id, value, dataset: data }), v => { if (E.validDate(E.s2d(v))) onset(v); else render(); });", "h('input', { type: 'date', id, value, dataset: data, onchange: e => { if (E.validDate(E.s2d(e.target.value))) onset(e.target.value); else render(); } });"),
 ("a planting's date in its panel is taken at every key (0.99)", PA, "UI.dateTyped(h('input', { type: 'date', id: 'fDate', value: p.date }), v => { const ed = edit.date(v); if (ed) set(...ed); else render(); })", "h('input', { type: 'date', id: 'fDate', value: p.date, onchange: e => { const ed = edit.date(e.target.value); if (ed) set(...ed); else render(); } })"),
 ("a crop's date in an opening is taken at every key (0.99)", AH, "const dateIn = UI.dateTyped(h('input', { type: 'date', id: 'ahDate', value: t.p.date, min: E.d2s(o.from), max: E.d2s(o.to) }), v => set({ date: E.validDate(E.s2d(v)) ? v : '' }));", "const dateIn = h('input', { type: 'date', id: 'ahDate', value: t.p.date, min: E.d2s(o.from), max: E.d2s(o.to), onchange: e => set({ date: E.validDate(E.s2d(e.target.value)) ? e.target.value : '' }) });"),
 ("a waiting planting's date is taken at every key", SR, "UI.dateTyped(h('input', { type: 'date', id: 'wtDate', value: w.date }), v => { if (E.validDate(E.s2d(v))) set({ date: v }, 'Change date'); else redraw(); })", "h('input', { type: 'date', id: 'wtDate', value: w.date, onchange: e => { if (E.validDate(E.s2d(e.target.value))) set({ date: e.target.value }, 'Change date'); else redraw(); } })"),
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
copy = scratch / "mutant-typed"; caught, missed, broken = [], [], []
for name, rel, was, new in ([(None, None, None, None)] if faults else []) + faults:
    if copy.exists(): shutil.rmtree(copy)
    shutil.copytree(app, copy, ignore=shutil.ignore_patterns("dev"))
    if name is not None:
        f = copy / rel; s = f.read_text(encoding="utf-8")
        if s.count(was) != 1 or was == new: broken.append((name, s.count(was))); print(f"BROKEN {name} :: the text to change is there {s.count(was)} times", flush=True); continue
        f.write_text(s.replace(was, new), encoding="utf-8")
    out = alone([sys.executable, "-I", str(tests / "typed_dates_check.py"), str(copy), str(scratch / "mutant-typed-shots")], 600)[0]
    try: d = json.loads(out[out.rfind('{"passed"'):]); names = [x["name"] if isinstance(x, dict) else str(x) for x in d["failed"]]; ran = True
    except Exception: names = []; ran = False; print("   no result: " + out[-300:].replace("\n", " "), flush=True)
    if name is None: already = unfaulted(names, ran); continue
    fails = len(names); names = [n for n in names if already is not None and n not in already]
    (caught if names else missed).append(name)
    print(("caught " if names else "MISSED ") + name + " :: " + ("; ".join(names[:2])[:200] if names or not fails else "(only what fails with no fault in it too)"), flush=True)
print(json.dumps({"mode": mode, "faults": len(faults), "caught": len(caught), "missed": missed, "broken": [b[0] for b in broken]}))
