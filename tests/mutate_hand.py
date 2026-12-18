"""Deliberate faults for the crop carried from the library onto the Map (the grower, Dec 3): it is put down once a drop or a click
has planted it, Shift-click keeps it, and the map names it with Done while it is carried. Each is put into a copy of the app folder,
and a line of hand_check.py that passed with no fault in it must fail.
usage: python3 -I mutate_hand.py <app> <scratch> <tests-dir> [page | list] [words…]     env FROM=, TO= to run a part
page: against hand_check.py (about half a minute a fault). Run it with WIDTH=1080: the card lies over the map only below 1200.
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
AP, PL, MP, PN, DR, CSS = "js/app.js", "js/appplace.js", "js/map.js", "js/panels.js", "js/drag.js", "css/app.css"
PAGE = [
 ("a drop leaves the crop carried (the grower's case)", DR, "t.bedId, t.date, { along: t.along, across: t.across, putDown: true });", "t.bedId, t.date, { along: t.along, across: t.across });"),
 ("a click on the map plants and leaves the crop carried", MP, "putDown: !e.shiftKey }", "putDown: false }"),
 ("a Shift-click puts the crop down as well", MP, "putDown: !e.shiftKey }", "putDown: true }"),
 ("a shared bed leaves the crop carried once a way is chosen", PL, ".then(p => { if (p) down(); });", ".then(() => {});"),
 ("a shared bed puts the crop down even when Shift is held", PL, "const { putDown, ...at } = aim, down = () => { if (putDown && state.armed", "const { putDown, ...at } = aim, down = () => { if (state.armed"),
 ("nothing is ever put down after it is planted", PL, "if (putDown && state.armed && !payload.plantingId && !payload.waitingId) arm(null);", "if (false) arm(null);"),
 ("the map does not name the carried crop", PN, "    for (const kind of ['armed', 'view', 'mixing', 'plan']) App.on(kind, drawHand);\n", ""),
 ("the pill has no Done", PN, "      h('button.btn.primary', { type: 'button', dataset: { hook: 'hand-done' }", "      h('button.btn.primary', { type: 'button', hidden: true, dataset: { hook: 'hand-done' }"),
 ("Done on the map puts nothing down", PN, "onclick: () => App.arm(null) }, 'Done'));\n    placePills();", "onclick: () => {} }, 'Done'));\n    placePills();"),
 ("the pills stand over the map's foot, as before", CSS, ".mix-pill, .hand-pill { bottom: 80px; }\n.hand-pill.over { bottom: 130px; }\n", ".mix-pill { bottom: 14px; }\n"),
 ("the Planting pill sits on the mixing pill when both stand", CSS, ".hand-pill.over { bottom: 130px; }\n", ""),
 ("switching to the card leaves Done where it stood with classic Details", PN, "redraw() { render(); if (App.state.view === 'map') placeSoon(); }", "redraw: render"),
 ("the opening Details panel covers Done until it settles", PN, "      if (el === details && style.position === 'fixed' && App.state.sel) left = document.documentElement.clientWidth - el.offsetWidth - (parseFloat(style.right) || 0);\n", ""),
 ("the pills ignore a card over the map, which lies over Done (at 1080 or under, or the card under 1200)", PN, "    if (!view || !pills.length) return;\n    const v = view", "    if (!view || !pills.length || true) return;\n    const v = view"),
 ("the pointer is no cross while a crop is carried", CSS, "body.armed #map, body.armed #map * { cursor: crosshair; }", "body.armed #map * { cursor: crosshair; }"),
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
copy = scratch / "mutant-hand"; caught, missed, broken = [], [], []
for name, rel, was, new in ([(None, None, None, None)] if faults else []) + faults:
    if copy.exists(): shutil.rmtree(copy)
    shutil.copytree(app, copy, ignore=shutil.ignore_patterns("dev"))
    if name is not None:
        f = copy / rel; s = f.read_text(encoding="utf-8")
        if s.count(was) != 1 or was == new: broken.append((name, s.count(was))); print(f"BROKEN {name} :: the text to change is there {s.count(was)} times", flush=True); continue
        f.write_text(s.replace(was, new), encoding="utf-8")
    out = alone([sys.executable, "-I", str(tests / "hand_check.py"), str(copy), str(scratch / "mutant-hand-shots")], 600)[0]
    try: d = json.loads(out[out.rfind('{"passed"'):]); names = [x["name"] if isinstance(x, dict) else str(x) for x in d["failed"]]; ran = True
    except Exception: names = []; ran = False; print("   no result: " + out[-300:].replace("\n", " "), flush=True)
    if name is None: already = unfaulted(names, ran); continue
    fails = len(names); names = [n for n in names if already is not None and n not in already]
    (caught if names else missed).append(name)
    print(("caught " if names else "MISSED ") + name + " :: " + ("; ".join(names[:2])[:200] if names or not fails else "(only what fails with no fault in it too)"), flush=True)
print(json.dumps({"mode": mode, "faults": len(faults), "caught": len(caught), "missed": missed, "broken": [b[0] for b in broken]}))
