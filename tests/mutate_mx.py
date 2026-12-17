"""Deliberate faults for previews 0.35 and 0.36 (the bed panel build, stage c: mixed beds): each is put into a copy, and a named check must fail.
usage: python3 -I mutate_mx.py <app> <scratch> <tests-dir> [page | list] [words…]     env FROM=, TO= to run a part
page: against mixed_check.py (about a minute each). list: how many faults there are, and nothing else.
(The node mode ran mixed_test.cjs, the proof of one past build. That proof is retired, tests/what_changed.cjs with the build’s file under tests/builds does its work, and the mode is taken out.)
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
AP, PL, PN, MP, RL, SR, MN, EN = "js/app.js", "js/appplace.js", "js/panels.js", "js/map.js", "js/rails.js", "js/series.js", "js/main.js", "js/engine.js"
LABEL = os.environ.get("LRF_LABEL") or "(LRF_LABEL is not set)"; OTHER = LABEL[:-1] + ("0" if LABEL[-1] != "0" else "1")   # the build's label, as tests/env.sh reads it from the page's own script, and one that is not it
RECORDED = ("    if (recorded(o.p)) return 'recorded';\n", "")
TOWAIT = ("    if (by === 'replace') ops.push(waitingOp([...waiting(), ...way.waiting]));\n", "")
MAP_PLAN_ORDER = (
    "    App.on('plan', () => {\n      if (App.state.view !== 'map') {\n        mapStale = true;\n        return;\n      }\n      build();\n    });\n    App.on('view', () => {\n      if (App.state.view !== 'map') return;\n      if (mapStale) {\n        ensureBuilt();\n      } else if (paintStale || ghostsStale) {\n        paintStale = false;\n        ghostsStale = false;\n        if (!seasonOn()) paint();\n        else paintSelection();\n      } else if (selStale) {\n        paintSelection();\n        scheduleLabels();\n      }\n      if (legendStale) fitLegend();\n    });\n    // after the map is built again, not before: building draws every bed afresh, and the bed being mixed must keep its outline\n    App.on('plan', drawMixing);",
    "    App.on('plan', drawMixing);\n    App.on('plan', () => {\n      if (App.state.view !== 'map') {\n        mapStale = true;\n        return;\n      }\n      build();\n    });\n    App.on('view', () => {\n      if (App.state.view !== 'map') return;\n      if (mapStale) {\n        ensureBuilt();\n      } else if (paintStale || ghostsStale) {\n        paintStale = false;\n        ghostsStale = false;\n        if (!seasonOn()) paint();\n        else paintSelection();\n      } else if (selStale) {\n        paintSelection();\n        scheduleLabels();\n      }\n      if (legendStale) fitLegend();\n    });\n    // after the map is built again, not before: building draws every bed afresh, and the bed being mixed must keep its outline\n   ",
)
PAGE = [
 ("a held bed is refused as before, with no question", PL, "if (res.state === 'blocked' && res.why === 'held' && asksToShare(payload) && !at.noSwap && bed && eng.isSoilBed(bed)) {", "if (false) {"),
 ("the question opens in the middle of the page, over the bed", PL, "const el = state.view === 'map' ? document.querySelector(`#mapBeds [data-bed=", "const el = false ? document.querySelector(`#mapBeds [data-bed="),
 ("the drop plants at once, without asking", PL, "      by = await askShare(sh, payload);\n", "      by = 'length';\n"),
 ("the × splits the bed", PL, "title: 'Close. Nothing is planted.', onclick: () => done(null) }", "title: 'Close. Nothing is planted.', onclick: () => done('length') }"),
 ("Escape leaves the question open", PL, "const onKey = e => { if (e.key === 'Escape') { e.stopPropagation(); done(null); } };", "const onKey = e => { if (false) { e.stopPropagation(); done(null); } };"),
 ("a click elsewhere leaves the question open", PL, "      setTimeout(() => { if (asking === done) root.addEventListener('pointerdown', onAway, true); }, 0);\n", ""),
 ("the question does not say who holds the bed", PL, "h('b', `${bedLabel(bed)} is held by ${n === 1 ? cropLabel(first.p) : `${cropLabel(first.p)} and ${n - 1} more`}`)", "h('b', `${bedLabel(bed)} is held`)"),
 ("the question does not say what the plants come to", PL, "return list.length ? ` ${plantsSaid(list[0])}${list.length > 1 ? `, and ${list.length - 1} more likewise` : ''}.` : '';", "return '';"),
 ("the rows way is filed as the length way", PL, "way('rows', 'Split the rows', lines.rows)", "way('length', 'Split the rows', lines.rows)"),
 ("a split does not begin the mixing", PL, "    setMixing(by === 'replace' ? null : { bedId: bed.id, by });", "    setMixing(null);"),
 ("a replacement begins the mixing", PL, "    setMixing(by === 'replace' ? null : { bedId: bed.id, by });", "    setMixing({ bedId: bed.id, by });"),
 ("the question is asked on every drop", PL, "let by = state.mixing && state.mixing.bedId === target.bedId && sh[state.mixing.by] ? state.mixing.by : null;", "let by = null;"),
 ("the newcomer is not selected", PL, "      select({ type: 'planting', id: way.p.id });\n      toast(by === 'replace'", "      toast(by === 'replace'"),
 ("a split says nothing of the season's worth", PL, "`, as each of the ${n} has` : ''} · ${worthSaid(was, now)}`", "`, as each of the ${n} has` : ''}`"),
 ("the hint does not say a drop will split again", PL, "res.text = way ? (state.mixing.by === 'rows'", "res.text = false ? (state.mixing.by === 'rows'"),
 ("the pill is never drawn", MP, "    App.on('plan', drawMixing); App.on('mixing', drawMixing); App.on('date', drawMixing); App.on('view', drawMixing);\n", ""),
 ("Done does nothing", MP, "onclick: () => App.endMixing() }, 'Done')", "onclick: () => {} }, 'Done')"),
 ("the bed stays outlined after Done", MP, "    for (const el of document.querySelectorAll('#mapBeds .bed[data-mixing]')) el.removeAttribute('data-mixing');", "    void 0;"),
 ("Escape does not end the mixing", PL, "if (e.key === 'Escape' && state.mixing && !asking &&", "if (false && state.mixing && !asking &&"),
 ("selecting another bed keeps the mixing going", PL, "if (!inBed) setMixing(null); });", "});"),
 ("the line between two shares does not move", MP, "res = Rails.slide(App.state.engine, cur.p, gesture.edge,", "res = Rails.stretch(App.state.engine, cur.p, gesture.edge,"),
 ("the tip does not say what the neighbour keeps", MP, "res.other ? h('span.tip-spec', { id: 'tipOther' }", "false ? h('span.tip-spec', { id: 'tipOther' }"),
 ("the moved line is two steps", MP, "(res.ops ? App.commit(label, res.ops)", "(res.ops ? (App.commit('Move the line between, one', [res.ops[0]], { unchecked: true }), App.commit(label, [res.ops[1]], { unchecked: true }))"),
 ("the panel does not list who shares the bed", PN, "        eng.isSoilBed(bed) ? matesBox(eng, p) : null,\n", ""),
 ("“Make them equal” does nothing", PN, "title: 'Each takes an equal share of the bed. Plant counts follow the feet; no date changes.', onclick: () => App.equalShares(p.id) }", "title: 'Each takes an equal share of the bed. Plant counts follow the feet; no date changes.', onclick: () => {} }"),
 ("equal shares that are equal already are written again", PL, "    if (!res.ops.length) { toast('They already have equal shares.'); return false; }\n", "    if (!res.ops.length) { commit('Equal shares', [{ before: p, after: { ...p } }], { unchecked: true }); return false; }\n"),
 ("“Send to To place” removes the planting", PL, "    ops.push(waitingOp([...waiting(), w]));\n", ""),
 ("the ones left do not take up its ground", PL, "      if (others.length >= 2) { const res = Rails.equalize(without, others.map(x => x.p.id)); if (res.ops) ops.push(...res.ops); }", "      if (false) { const res = Rails.equalize(without, others.map(x => x.p.id)); if (res.ops) ops.push(...res.ops); }"),
 ("“Several varieties” is not offered", PN, "canMix && !several ? h('button.btn.quiet.small', { type: 'button', id: 'fSeveral'", "false ? h('button.btn.quiet.small', { type: 'button', id: 'fSeveral'"),
 ("the planting's own variety can be unticked", PN, "checked: here || there || several.picked.has(v.id), disabled: here || there,", "checked: here || there || several.picked.has(v.id), disabled: there,"),
 ("the bed is divided as soon as a box is ticked", PN, "onchange: e => { if (e.target.checked) several.picked.add(v.id); else several.picked.delete(v.id); redraw(); } });", "onchange: e => { if (e.target.checked) { several.picked.add(v.id); App.addVarieties(p.id, [v.id], by); } else several.picked.delete(v.id); redraw(); } });"),
 ("it does not say what the plants come to before dividing", PN, " ${r.c.vname || r.c.name} goes from ${num(plan.plants[0])} plants to ${num(plan.plants[1])}.", ""),
 ("By rows divides along the bed", PN, "plan = picked.length ? App.planVarieties(p.id, picked, by) : null;", "plan = picked.length ? App.planVarieties(p.id, picked, 'length') : null;"),
 ("Cancel divides the bed", PN, "id: 'mixCancel', onclick: () => { several = null; again(); } }", "id: 'mixCancel', onclick: () => { App.addVarieties(p.id, [...several.picked], several.by); several = null; again(); } }"),
 ("the added varieties get the day the map is on", PL, "const d = { ...p0, id: uid(), varietyId };", "const d = { ...p0, id: uid(), varietyId, date: E.d2s(state.date) };"),
 ("what is in the bed already is not shown", PN, "inBed = new Set(mates.filter(x => x.p.cropId === p.cropId).map(x => x.p.varietyId || ''))", "inBed = new Set()"),
 ("what is replaced is removed outright", PL, *TOWAIT),
 ("the waiting planting's panel gives the wrong reason", SR, "wait.why ? h('p.help', { id: 'wtWhy' }, wait.from ?", "wait.why ? h('p.help', { id: 'wtWhy' }, false ?"),
 ("a planting with recorded work is split or replaced", RL, *RECORDED),
 ("a planting no longer trades places", PL, "payload.plantingId && !at.noSwap) res = Rails.swap(eng, payload, at) || res;", "payload.plantingId && !at.noSwap && false) res = Rails.swap(eng, payload, at) || res;"),
 # Not a fault any more: "on the Timeline the drop is not asked" (the question kept to the Map at the place it is put). Since the question
 # is asked only of a crop brought from the library onto the Map, which is decided earlier, that second test changes nothing.
 ("the label is another build's", "js/built.js", 'label: "' + LABEL + '",', 'label: "' + OTHER + '",'),   # the label is written in js/built.js (tools/shared.cjs)
 ("the outline is drawn before the map is built again, as 0.35 went live", MP, *MAP_PLAN_ORDER),
 ("the outline is lost on the second drop", MP, "    App.on('plan', drawMixing); App.on('mixing', drawMixing);", "    App.on('mixing', drawMixing);"),
 ("a bed booked twice is called a shared bed", PN, "const twice = eng.conflicts(p, eng.calc(p)).some(o => !o.rest);", "const twice = false;"),
 ("sharing a bed that is booked twice does not say it is settled", PL, "${settled > 0 ? ' · that ground is no longer booked twice' : ''}", ""),
 # projected revenue everywhere: the old words put back on a screen, caught by the line that reads the new ones
 ("words: a split's answer says the season’s worth again", "js/app.js", "const worthSaid = (was, now) => Math.abs(now - was) >= 0.5 ? `projected revenue goes from ${dollars(was)} to ${dollars(now)}` : `projected revenue stays ${dollars(now)}`;", "const worthSaid = (was, now) => Math.abs(now - was) >= 0.5 ? `the season’s worth goes from ${dollars(was)} to ${dollars(now)}` : `the season’s worth stays ${dollars(now)}`;"),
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
copy = scratch / "mutant"; caught, missed, broken = [], [], []
for name, rel, was, new in ([(None, None, None, None)] if faults else []) + faults:
    if copy.exists(): shutil.rmtree(copy)
    shutil.copytree(app, copy, ignore=shutil.ignore_patterns("dev"))
    if name is not None:
        f = copy / rel; s = f.read_text(encoding="utf-8")
        if s.count(was) != 1: broken.append((name, s.count(was))); print(f"BROKEN {name} :: the text to change is there {s.count(was)} times", flush=True); continue
        f.write_text(s.replace(was, new), encoding="utf-8")
    out = alone([sys.executable, "-I", str(tests / "mixed_check.py"), str(copy), str(scratch / "mutant-shots")], 400, env={**os.environ, "STOP_AT_FAIL": "1"})[0]
    try: d = json.loads(out[out.rfind('{"passed"'):]); names = [x["name"] if isinstance(x, dict) else str(x) for x in d["failed"]]; ran = True
    except Exception: names = []; ran = False; print("   no result: " + out[-300:].replace("\n", " "), flush=True)
    if name is None: already = unfaulted(names, ran); continue
    fails = len(names); names = [n for n in names if already is not None and n not in already]
    (caught if names else missed).append(name)
    print(("caught " if names else "MISSED ") + name + " :: " + ("; ".join(names[:2])[:190] if names or not fails else "(only what fails with no fault in it too)"), flush=True)
print(json.dumps({"mode": mode, "faults": len(faults), "caught": len(caught), "missed": missed, "broken": [b[0] for b in broken]}))
