"""Deliberate faults for Scout "what needs me" (#1158): engine warning day/side fields, river.js varietyId
resolution, and all four kinds (late jobs, seed short, early plantings, summer open beds) plus settle
order, crop-group grouping, missing counts, and the 28-day orange ring rule.
usage: python3 -I mutate_scoutneeds.py <app> <scratch> <tests-dir> <plan.json> [node | list] [words…]
"""
import json, os, shutil, subprocess, sys
from pathlib import Path

app, scratch, tests, plan = [Path(x).resolve() for x in sys.argv[1:5]]
mode = sys.argv[5] if len(sys.argv) > 5 else "node"
words = [w.lower() for w in sys.argv[6:]]
EN = "js/engine.js"
RV = "js/river.js"
SN = "js/scoutneeds.js"

NODE = [
    # Engine warning day/side fields (Rule 3)
    (
        "early field warning drops its day field",
        EN,
        "if (early) out.push({ k: 'field', side: 'early', day: d2s(firstFieldDate(r.c, r.b, year, p, true)), t: early });",
        "if (early) out.push({ k: 'field', side: 'early', t: early });",
    ),
    (
        "late outdoor field warning drops its day field",
        EN,
        "out.push({ k: 'field', side: 'late', day: d2s(lastOutdoor), t:",
        "out.push({ k: 'field', side: 'late', t:",
    ),
    (
        "spring frost warning drops its day field",
        EN,
        "if (exposed < spring) out.push({ k: 'frost', side: 'spring', day: d2s(spring), ...(coverAdvance > 0 ? { covered: true } : {}), t:",
        "if (exposed < spring) out.push({ k: 'frost', side: 'spring', ...(coverAdvance > 0 ? { covered: true } : {}), t:",
    ),
    (
        "covered spring frost warning omits covered flag",
        EN,
        "...(coverAdvance > 0 ? { covered: true } : {}),",
        "",
    ),
    (
        "fall frost-cut warning drops its day field",
        EN,
        "out.push({ k: 'frost', side: 'fall', day: d2s(fc.day), t:",
        "out.push({ k: 'frost', side: 'fall', t:",
    ),
    (
        "fall harvest-past-frost warning drops its day field",
        EN,
        "if (r.last > fall) out.push({ k: 'frost', side: 'fall', day: d2s(fall), t:",
        "if (r.last > fall) out.push({ k: 'frost', side: 'fall', t:",
    ),
    # River varietyId lookup (Rule 4)
    (
        "river.read ignores varietyId and falls back to name",
        RV,
        "if (Object.hasOwn(args, 'varietyId')) {",
        "if (false && Object.hasOwn(args, 'varietyId')) {",
    ),
    (
        "river.validate accepts empty seed_stock args",
        RV,
        "if (name !== destination.name && !Object.hasOwn(args, 'variety') && !Object.hasOwn(args, 'varietyId')) return false;",
        "if (false) return false;",
    ),
    # Kind 1: late jobs
    (
        "kind 1 (late jobs): late jobs are omitted from the list",
        SN,
        "const lateJobs = openJobs.filter(t => !t.before && t.due < today);",
        "const lateJobs = [];",
    ),
    (
        "kind 1 (late jobs): prior-year unrecorded jobs are miscounted as late",
        SN,
        "const lateJobs = openJobs.filter(t => !t.before && t.due < today);",
        "const lateJobs = openJobs.filter(t => t.due < today);",
    ),
    # Settle count
    (
        "settle spots are dropped from the list",
        SN,
        "const spots = Number.isFinite(settleCount) && settleCount > 0 ? Math.round(settleCount) : 0;",
        "const spots = 0;",
    ),
    # Kind 2: seed shortages
    (
        "kind 2 (seed short): seed shortages are omitted",
        SN,
        "if (!s || !s.next || s.next.unknown || !(s.next.short > 0)) continue;",
        "if (true) continue;",
    ),
    (
        "kind 2 (seed short): seed shortage is not sorted by day with early beds",
        SN,
        "String(a.day).localeCompare(String(b.day)) ||",
        "0 ||",
    ),
    (
        "kind 2 (seed short): missing seed inventory does not flag missing.seeds",
        SN,
        "return { items: [], unavailable: true };",
        "return { items: [], unavailable: false };",
    ),
    # Kind 3: early plantings
    (
        "kind 3 (early beds): early plantings are omitted",
        SN,
        "if (!hits.length) return null;",
        "if (true) return null;",
    ),
    (
        "kind 3 (early beds): already-planted bed is still warned as going in early",
        SN,
        "if (planted) continue;",
        "if (false) continue;",
    ),
    (
        "kind 3 (early beds): different crop groups in same garden are merged into one line",
        SN,
        "const key = `${group}|${unit}|${r.g.id}|${info.to}|${info.day}`;",
        "const key = `${unit}|${r.g.id}|${info.to}|${info.day}`;",
    ),
    (
        "kind 3 (early beds): cherry tomato and trellised tomato fail to group as tomato",
        SN,
        "if (FAMILY_NOUNS.includes(tail)) return tail;",
        "if (false) return tail;",
    ),
    (
        "kind 3 (early beds): sweet potato collapses into potato",
        SN,
        "if (DISTINCT_CROPS.has(phrase)) return phrase;",
        "if (false) return phrase;",
    ),
    # Kind 4: summer open beds
    (
        "kind 4 (summer open beds): 5-day step overstates 26-day gap as 30 days",
        SN,
        "for (let d = new Date(startAt); d <= z; d = E.addDays(d, 1)) {\n        const t = +d;\n        const held = spans.some(s => t >= s[0] && t <= s[1]);\n        if (!held) {\n          if (!run) start = d;\n          run += 1;",
        "for (let d = new Date(startAt); d <= z; d = E.addDays(d, 5)) {\n        const t = +d;\n        const held = spans.some(s => t >= s[0] && t <= s[1]);\n        if (!held) {\n          if (!run) start = d;\n          run += 5;",
    ),
    (
        "kind 4 (summer open beds): summer open beds are omitted",
        SN,
        "if (best >= GAP_MIN_DAYS) out.push({ b, days: best, from, full: +startAt <= +a && best >= fullDays });",
        "if (false) out.push({ b, days: best, from, full: +startAt <= +a && best >= fullDays });",
    ),
    (
        "kind 4 (summer open beds): summer open beds wrongly light the orange ring",
        SN,
        "kind: 'gaps',\n        hot: false,",
        "kind: 'gaps',\n        hot: true,",
    ),
    # Orange ring 28-day boundary (Rule 6)
    (
        "orange ring window is 30 days instead of 28",
        SN,
        "const HOT_DAYS = 28;",
        "const HOT_DAYS = 30;",
    ),
    (
        "orange ring window is 27 days instead of 28",
        SN,
        "const HOT_DAYS = 28;",
        "const HOT_DAYS = 27;",
    ),
]

if mode == "list":
    print(json.dumps({"node": len(NODE)}))
    sys.exit(0)

faults = NODE
if words:
    faults = [f for f in faults if any(w in f[0].lower() for w in words)]
faults = faults[int(os.environ.get("FROM", "0")) : int(os.environ.get("TO", "999"))]
copy = scratch / "mutant-scoutneeds"
caught, missed, broken = [], [], []
already = None

for name, rel, was, new in ([(None, None, None, None)] if faults else []) + faults:
    if copy.exists():
        shutil.rmtree(copy)
    shutil.copytree(app / "js", copy / "js")
    if (app / "data").exists():
        shutil.copytree(app / "data", copy / "data", ignore=shutil.ignore_patterns("thumbs.json", "farm-map.jpg"))
    if name is not None:
        f = copy / rel
        s = f.read_text(encoding="utf-8")
        if s.count(was) != 1 or was == new:
            broken.append(name)
            print(f"BROKEN {name} :: the text to change is there {s.count(was)} times", flush=True)
            continue
        f.write_text(s.replace(was, new), encoding="utf-8")
    cmd = ["node", str(tests / "scoutneeds_test.cjs"), str(copy), str(plan)]
    if os.environ.get("OLD"):
        cmd.append(os.environ["OLD"])
    try:
        out = subprocess.run(cmd, capture_output=True, text=True, timeout=180).stdout
    except subprocess.TimeoutExpired:
        out = "timed out"
    try:
        d = json.loads(out[out.rfind('{"passed"') :])
        names = [str(x) for x in d["failed"]]
        ran = True
    except Exception:
        names = []
        ran = False
        print("   no result: " + out[-300:].replace("\n", " "), flush=True)
    names = [n for n in names if n != "(the test stopped before its end)"]
    if name is None:
        if not ran:
            print("with no fault in it the check gives no result: nothing can be shown to be caught", flush=True)
        elif names:
            print("with no fault in it the check already fails, so these lines catch nothing: " + "; ".join(names)[:700], flush=True)
        already = set(names) if ran else None
        continue
    fails = len(names)
    names = [n for n in names if already is not None and n not in already]
    (caught if names else missed).append(name)
    print(
        ("caught " if names else "MISSED ")
        + name
        + " :: "
        + ("; ".join(names[:2])[:200] if names or not fails else "(only what fails with no fault in it too)"),
        flush=True,
    )

print(json.dumps({"mode": mode, "faults": len(faults), "caught": len(caught), "missed": missed, "broken": broken}))
