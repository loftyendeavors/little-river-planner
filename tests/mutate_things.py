"""Deliberate faults for more than one thing sold from a crop: each is put into a copy of the app, and a line of things_test.cjs
that passes with no fault in it must then fail.
usage: python3 -I mutate_things.py <app> <scratch> <tests-dir> <plan.json> <dir of the build before> <backup.zip> [node | list] [words…]
env FROM=, TO= to run a part. node: seconds a fault. list: how many faults there are, and nothing else.
"""
import json, os, shutil, signal, subprocess, sys, time
from pathlib import Path
app, scratch, tests, plan, before, backup = [Path(x).resolve() for x in sys.argv[1:7]]
mode = sys.argv[7] if len(sys.argv) > 7 else "node"; words = [w.lower() for w in sys.argv[8:]]
def alone(cmd, timeout, env=None, cwd=None):
    """Runs one check in a process group of its own. When it is done or out of time, that group is stopped, and so is whatever it
    started and left behind (known by a mark put in its environment): its own browsers, and nobody else's."""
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
PN = "js/panels.js"
EN, FC, SU, AP, TH, HV, SR, IO, CSS = "js/engine.js", "js/forecast.js", "js/succession.js", "js/app.js", "js/things.js", "js/harvestview.js", "js/series.js", "js/planio.js", "css/app.css"
NODE = [
 # a plan nobody has touched
 ("the forecast of every plan is a hair off", FC, "const rate = y.units / picked.length,", "const rate = y.units * 1.0000001 / picked.length,"),
 ("a planting is counted once for every part it gives", FC, "variety.total += inYear; variety.worth += inYear * y.price; any = true;", "variety.total += inYear; variety.worth += inYear * y.price; any = true; counted++;"),
 # what counts
 ("a thing that still waits on a figure counts all the same", EN, "          if (t.waits.length) continue;\n", ""),
 ("no price is asked of a thing", EN, "          if (t.price == null) t.waits.push('price');\n", ""),
 ("no share is asked of a thing", EN, "if (from !== 'place' && t.share == null) t.waits.push('share');", "if (false) t.waits.push('share');"),
 ("what one weighs is not asked for", EN, "if (counted && t.weighs == null) t.waits.push('weighs');", "if (false) t.waits.push('weighs');"),
 ("a helper figure typed for another unit is read all the same", EN, "else if (t[t.way] == null || t.of !== own) t.waits.push(t.way);", "else if (t[t.way] == null) t.waits.push(t.way);"),
 ("two things on one place both count", EN, "else if (taken.has(t.place)) t.why = 'taken';", "else if (false) t.why = 'taken';"),
 ("shares that pass 100 both count", EN, "else if (sum[t.from] + t.share > 100 + 1e-9) t.why = 'over';", "else if (false) t.why = 'over';"),
 # a different thing from one place
 ("a thing sold from one place reaches every place", EN, "const there = list.find(t => t.from === 'place' && t.place === env);", "const there = list.find(t => t.from === 'place');"),
 ("the crop's own line keeps the plantings a place thing takes", EN, "if (there) return [own(there, 1)];", "if (there) return [{ ...y, thing: null, name: null }, own(there, 1)];"),
 ("what one weighs is left out of the amount", EN, "cut = weekly ? 1 : clamp(days / Math.max(1, nominal), 0, 1), k = t.counted ? t.weighs : 1;", "cut = weekly ? 1 : clamp(days / Math.max(1, nominal), 0, 1), k = 1;"),
 ("a planting with a yield of its own is given in parts too", EN, "(!y.own || t.from === 'harvest')", "true"),
 ("the harvest of a planting with a yield of its own is not sold by the second unit", EN, "(!y.own || t.from === 'harvest')", "!y.own"),
 ("the second price is said in the first unit the wrong way round", "js/cropdata.js", "return t.way === 'weighs' ? 1 / figure : figure;", "return t.way === 'weighs' ? figure : 1 / figure;"),
 ("the share sold is not taken off a thing", EN, "units: y.count * part * each * k * y.mk * cut * young, unit: t.unit,", "units: y.count * part * each * k * cut * young, unit: t.unit,"),
 # two things out of one bed
 ("a thing out of each bed takes the whole bed", EN, "for (const t of beds) parts.push(own(t, t.share / 100));", "for (const t of beds) parts.push(own(t, 1));"),
 ("the crop's own line is left whole beside a thing out of each bed", EN, "const bedLeft = 1 - beds.reduce((n, t) => n + t.share, 0) / 100,", "const bedLeft = 1,"),
 ("a week's picking is counted as a total", EN, "const each = weekly ? t.yield * days / 7 : t.yield,", "const each = t.yield,"),
 ("a thing's own harvest days are passed over", EN, "days = t.days ? Math.min(t.days, there) : there,", "days = there,"),
 ("a thing with harvest days of its own is picked to the planting's last day", EN, "last: addDays(start, Math.max(0, Math.min(days, r.harvestDays + ahead) - 1)), slice: part,", "last: r.last, slice: part,"),
 ("a thing is picked from the day after the planting's first picking", EN, "by: 'thing', keep: y.keep, first: start, last:", "by: 'thing', keep: y.keep, first: addDays(start, 1), last:"),
 # one harvest, packed two ways
 ("packed from the harvest, the amount is multiplied by what one holds", EN, "(t.way === 'weighs' ? t.weighs : 1 / t.holds)", "(t.way === 'weighs' ? t.weighs : t.holds)"),
 ("the share packed another way is not taken off the crop's own line", EN, "const parts = [{ ...y, units: source * Math.max(0, packLeft),", "const parts = [{ ...y, units: source,"),
 ("the share of the harvest is not applied to what is packed", EN, "units: source * t.share / 100 * (t.way", "units: source * (t.way"),
 ("a thing sold by weight is said to hold, not to weigh", EN, "t.way = from !== 'harvest' ? 'yield' : WEIGHED.includes(unit) && !WEIGHED.includes(own) ? 'weighs' : 'holds';", "t.way = from !== 'harvest' ? 'yield' : 'holds';"),
 # the forecast's rows
 ("a thing is added into a row keyed as the crop's own", FC, "key = p.cropId + '|' + y.unit + (y.thing ? '|' + y.thing : ''),", "key = p.cropId + '|' + y.unit,"),
 ("a thing's row is named as the crop", FC, "name: short(crop.name || r.c.name || 'Crop') + (y.thing ? ' · ' + y.name : ''),", "name: short(crop.name || r.c.name || 'Crop'),"),
 ("a thing is sold at the crop's price", FC, "const y = personal ? { ...part, price: 0 } : part;", "const y = personal ? { ...part, price: 0 } : { ...part, price: y0.price };"),
 ("a bouquet is counted among the stems", FC, "const inStems = row => !row.thing || /^(each|stems?)$/i.test(String(row.unit));", "const inStems = row => true;"),
 ("a crop that sells two things is two crops", FC, "const cropCount = rows => rows.filter(r => !r.thing).length + new Set(", "const cropCount = rows => rows.length + 0 * new Set("),
 ("glance drops crops under 0.1 units a day", FC, "const list = available(model, i0, i1, { all: true });", "const list = available(model, i0, i1);"),
 # plan to a weekly amount
 ("the weekly amount is sized by the crop's own line, whatever is asked", SU, "return parts.find(x => (x.thing || '') === (o.thing || '')) || null;", "return parts[0];"),
 ("the weekly amount of a thing is read from the planting whole", SU, "    const y = eng.yieldOf(p, r), parts = y && eng.soldOf ? eng.soldOf(p, r, y) : null;\n", "    const y = eng.yieldOf(p, r), parts = null;\n"),
 # a backup
 ("a backup loaded over the plan does not carry the list", IO, "      plan.assumptions = prev.assumptions; const n = figures(prev.assumptions);", "      const n = figures(prev.assumptions);"),
 # found by a reader of the build: each passed the checks as they then stood
 ("a thing's total is not cut where its planting's harvest is cut short", EN, "cut = weekly ? 1 : clamp(days / Math.max(1, nominal), 0, 1), k =", "cut = 1, k ="),
 ("a thing's own harvest days no longer rescale its total", EN, "nominal = t.days || Math.max(1, r.expectedHarvestDays + ahead),", "nominal = Math.max(1, r.expectedHarvestDays + ahead),"),
 ("a thing does not keep as its crop keeps", EN, "by: 'thing', keep: y.keep, first: start", "by: 'thing', keep: 0, first: start"),
 ("a planting of a variety sold by a unit of its own is given in parts", EN, "      if (v && sellVRule(v.id).unit) return null;\n", ""),
 ("a first thing left nothing is told as a yield that works out to nothing", FC, "if ((!y.set || !(y.units > 0)) && !(parts.length > 1 && y.set))", "if ((!y.set || !(y.units > 0)))"),
 # where a thing is listed, and the readings that take a planting whole
 ("a thing's row is grouped by its own unit, not as its crop is", FC, "group: groupOf(crop, y.thing ? eng.unitOf(crop) : y.unit, own),", "group: groupOf(crop, y.unit, own),"),
 ("read as one figure, a planting gives the crop's own line whatever it feeds", EN, "      if (!parts) return y;\n      const units = parts.reduce(", "      if (true) return y;\n      const units = parts.reduce("),
 ("what is packed does not say how", EN, "packed: { of: y.unit, share: t.share, way: t.way,", "packed0: { of: y.unit, share: t.share, way: t.way,"),
 ("a run of the crop's own line in a place a thing takes gives no reason", SU, "error: (!o.thing && ref.r && soldElse(eng, ref.p, ref.r)) ||", "error: (false) ||"),
 # a planting says which of the two it is grown for
 ("a planting said to be for the thing still gives both", EN, "if (only) return [own(only, 1)];", "if (only && false) return [own(only, 1)];"),
 ("a planting said to be for the thing gives it on its share only", EN, "if (only) return [own(only, 1)];", "if (only) return [own(only, only.share / 100)];"),
 ("a planting said to be for the crop alone is still shared out", EN, "const beds = g === 'first' ? [] : shared,", "const beds = shared,"),
 ("a word that names no thing is read as the crop alone", EN, "const beds = g === 'first' ? [] : shared,", "const beds = p.gives ? [] : shared,"),
]
if mode == "list": print(json.dumps({"node": len(NODE)})); sys.exit(0)
faults = NODE
if words: faults = [f for f in faults if any(w in f[0].lower() for w in words)]
def unfaulted(names, ran):
    """What the check does with no fault in it, which is looked at first. A line that fails then can catch nothing, and a check that gives no result can catch nothing at all."""
    if not ran: print("with no fault in it the check gives no result: nothing can be shown to be caught", flush=True); return None
    if names: print("with no fault in it the check already fails, so these lines catch nothing: " + "; ".join(names)[:700], flush=True)
    return set(names)
lo, hi = int(os.environ.get("FROM", "0")), int(os.environ.get("TO", str(len(faults))))
caught, missed, broken, tried = [], [], [], 0
for i, (name, rel, a, b) in [(-1, (None, None, None, None))] + list(enumerate(faults)):
    if name is not None and (i < lo or i >= hi): continue
    if name is None and not faults[lo:hi]: continue
    work = scratch / "mut-things"
    if work.exists(): shutil.rmtree(work)
    shutil.copytree(app, work, ignore=shutil.ignore_patterns("thumbs.json", "farm-map.jpg", "dev"))
    if name is not None:
        tried += 1
        text = (work / rel).read_text(encoding="utf-8")
        if text.count(a) != 1:
            broken.append(name); print(f"BROKEN  {name}  the text to change was found {text.count(a)} times", flush=True); continue
        (work / rel).write_text(text.replace(a, b), encoding="utf-8")
    if mode == "node":
        try: stdout, stderr = subprocess.run(["node", str(tests / "things_test.cjs"), str(work), str(plan), str(before / "js")], capture_output=True, text=True, timeout=300).stdout, ""
        except subprocess.TimeoutExpired: stdout, stderr = "", "timed out"
    else:
        # with a fault in it the check stops at the first line that fails: a fault is caught by one line. With none it runs to its end.
        stdout, stderr = alone([sys.executable, "-I", str(tests / "things_check.py"), str(work), str(scratch / "mut-shots"), str(before), str(backup)], 600, env={**os.environ, **({"STOP_AT_FAIL": "1"} if name is not None else {})})
    out = stdout.strip().split("\n")[-1] if stdout.strip() else ""
    try:
        d = json.loads(out); bad = [x["name"] if isinstance(x, dict) else str(x) for x in d.get("failed") or []]; ran = True
    except Exception:
        bad = ["no result: " + (stderr or stdout)[-200:]]; ran = False
    bad = [x for x in bad if not x.startswith("(the test stopped before its end")] or ([] if ran and mode == "node" and not d.get("failed") else bad)
    if name is None: already = unfaulted(bad if ran else [], ran); continue
    fails = len(bad) if ran else 0; bad = [x for x in bad if not ran or (already is not None and x not in already)]
    if bad and ran:
        caught.append(name); print(f"caught  {name}  ->  {len(bad)} failed, first: {str(bad[0])[:110]}", flush=True)
    else:
        missed.append(name); print(f"MISSED  {name}  {bad[:1] if bad or not fails else '(only what fails with no fault in it too)'}", flush=True)
print(json.dumps({"mode": mode, "faults": tried, "caught": len(caught), "missed": missed, "broken": broken}))
