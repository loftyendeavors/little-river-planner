"""Deliberate faults in Scout's figure for a crop that is missing one. node (js/gaps.js): each must fail tests/gaps_test.cjs with an
assertion. page (the fields and Scout's line, js/cropview.js): each must fail a named line of tests/crop_gaps_check.py, half a minute a fault.
usage: python3 -I mutate_gaps.py <app> <faults-dir> <tests-dir> [node | join | page | list] [words…]"""
import json, os, re, shutil, subprocess, sys
from pathlib import Path

app, work, tests = (Path(x).resolve() for x in sys.argv[1:4])
FAULTS = [
    ("one relative of several is enough", "list.every(x => x === list[0])", "true"),
    ("the crop list stands over what the farm typed", "typed.length ? typed : have,", "have,"),
    ("a relative of another family counts", "|| family(x) === family(c)", "|| true"),
    ("sweet potato follows potato", "if (apart) return apart[1].toLowerCase();", ""),
    ("a relative is named that the farm doesn't grow", "grown(b.c.id) - grown(a.c.id)", "grown(a.c.id) - grown(b.c.id)"),
    ("a hardy crop's page gives a warm season", " && !HARDY.test(page)", ""),
    ("the first of two spans is taken", "spans.every(x => x.least === spans[0].least && x.most === spans[0].most)", "true"),
    ("the page of a variety nobody planted is read", "(planted.length ? planted : all)", "all"),
    ("two pages that share no week give a figure", "return lo > hi ? null :", "return"),
    ("a relative and a page that disagree pass as sure", "sure: !differ", "sure: true"),
    ("weeks are offered as days", "value: Math.round(mid * 7)", "value: Math.round(mid)"),
    ("a figure that stands is offered again", "HAS[field].value(eng, c) != null) return false", "false) return false"),
    ("a crop sown in the bed gets nursery days", "return D.raised(c) && !", "return !"),
    ("a perennial is asked for its season", "return !eng.isPerennial(c);", "return true;"),
    ("a refused figure comes back", "answer(eng.plan, o.crop, o.field).no !== o.value", "true"),
    ("another figure stays refused too", "answer(eng.plan, o.crop, o.field).no !== o.value", "answer(eng.plan, o.crop, o.field).no == null"),
    ("a stopped kind goes on", ".filter(field => !stopped(eng.plan, field))", ""),
    ("one refusal is enough to ask", ".no != null).length > 1", ".no != null).length > 0"),
    ("it asks again after an answer", "all[`ask|${field}`] == null && ", ""),
    ("a second refusal forgets the first", "{ ...kept(plan), ...change }", "{ ...change }"),
    ("a figure typed since still carries Scout's source", "a.took != null && a.took === HAS[field].value(eng, c)", "a.took != null"),
    ("the days are kept without their weeks", "({ gh: n / 7, startDays: n })", "({ startDays: n })"),
    ("a sowing date gained is no move", "'sow', 'start', 'first', 'last'", "'first', 'last'"),
    ("a double booking is not seen", "out.booked = pairs(after) - pairs(before);", ""),
    ("a dollar that moves is not seen", "worth(after) - worth(before)", "0"),
    ("the note of a figure changed by hand stays", "(was.took != null || was.left != null) ? D.settingsOps", "was.left != null ? D.settingsOps"),
    ("typing a figure takes a refusal back", "isObj(was) && (was.took != null || was.left != null) ?", "isObj(was) ?"),
    ("more drip lines than a bed can have are offered", "(field !== 'drip' || x.value <= most)", "true"),
    ("the days a new crop starts with pass for typed ones", "=== FRESH_WEEKS && own(eng, c).startDays == null", "=== -1"),
    ("a dahlia gets days without a word on seed or tuber", "!(TUBERS.test(c.name) && own(eng, c).plantingMaterial == null)", "true"),
    ("weeks of hardening off pass for weeks in the tray", "if (OTHER.test(said)) return false;", ""),
    ("a start of anything passes for sowing", "(?:s|ed|ing)?\\s+(?:seeds?|transplants|plants|indoors|inside)\\b/i", "/i"),
    ("a week before planting out passes for the time in the tray", "x.least >= LEAST_WEEKS", "x.least > 0"),
    ("weeks that no word calls sowing are enough", "spans.some(x => x.sown)", "spans.length"),
    ("any figure typed on the farm is asked about", "!(unsaid || far(have, best.value))", "false"),
    ("a figure left as it is is asked about again", "left !== o.have &&", "true &&"),
    ("the word to leave a figure outlives a change of it", "(was.took != null || was.left != null)", "was.took != null"),
    ("12 typed by the grower passes for the starting 12", "return leaveOps(eng.plan, { crop, field, have: n });", "return ownOps(eng.plan, crop, field);"),
    ("a figure left before it was saved is asked about once it is", "=== n) return [];", "=== NaN) return [];"),
    ("a figure typed on one device is asked about after Scout's was taken on another", "(took == null || far(o.have, o.value))", "true"),
    ("a span with its unit on both figures is read as the first", "(?:\\s*${UNIT}?\\s*(?:-", "(?:\\s*(?:-"),
    ("a page whose span holds the figure still asks", "(field === 'inRow' && page && page.holds(have))", "false"),
    ("a relative stands before the crop's own page", "field === 'inRow' && page && !listed ? page : near", "near || page"),
    ("a relative the page rules out gives its rows", "!page || page.holds(+x.inRow)", "true"),
    ("days sown in the bed pass for days after planting out", "D.raised(c) === D.raised(m.c)", "true"),
    ("days that count for nothing are asked about", "&& !p.varies && p.bed", "&& p.bed"),
    ("a relative at the starting figure is a source", "unsaid: (eng, c) => made(eng, c) && +own(eng, c)[key] === FRESH[key]", "unsaid: (eng, c) => made(eng, c) && +own(eng, c)[key] === FRESH[key] && c.id === 'x'"),
    ("the space between rows on a page passes for that between plants", "\\b(?:plant spacing|", "\\b(?:plant spacing|row spacing|"),
    ("a no to drip lines in one bed leaves the others asking", "answer(eng.plan, o.crop, 'drip').no !== o.value ? o : null", "o"),
    ("beds that differ give a count", "agree((eng.plan.plantings || [])", "(x => x[0] ?? null)((eng.plan.plantings || [])"),
]
JOIN = [
    ("the last answer taken away on one device takes the other's with it", "    'settings.scoutGaps': joinAnswers,\n", ""),
    ("half an answer is taken from each device", "    'settings.scoutGaps.*': joinGap,\n", ""),
    ("a figure kept loses its source to a refusal elsewhere", "m.took != null && isObj(t) && t.took == null ? m : t", "m.took == null ? m : t"),
]
PAGE = [
    ("a figure that moves a date goes with the others", "L.filter(o => o.sure && !movesOf(o).any)", "L.filter(o => o.sure)"),
    ("the second half of a double press saves", "restFoot(press())", "press()"),
    ("a figure emptied by hand is offered again", "(o ? G.refuseOps(plan, [o]) : own)", "own"),
    ("a Backspace too many refuses", "if (el.value || typing) return;", "if (el.value) return;"),
    ("the × drops the keyboard", "goField(m, field); refuse([o]);", "refuse([o]);"),
    ("what a figure moves is not said", "movesSaid(first)}`", "''}`"),
    ("a seller's page is not linked", "fromWords(gap.words, gap.url)", "gap.words"),
    ("a figure that looks wrong is asked about with nothing said of what it moves", ". ${movesSaid(odd)}`", "`"),
    ("Leave writes nothing", "G.leaveOps(App.state.plan, o)", "[]"),
    ("Scout's days go on waiting under the grower's own", "item.run && id.endsWith('|growing') && alone.log.some(x => x.id === id) || same(", "same("),
    ("an answer typed over Scout's waiting figure is lost where the plan already has that figure", "item.run && id.endsWith('|growing') && alone.log.some(x => x.id === id) || same(", "item.run || same("),
    ("a yield typed at Scout's waiting spacing is saved for the old one", "id.endsWith('|growing') && alone.log", "alone.log"),
    ("the figure typed again as it stands is no answer", "D.numberTyped(typed) === o.have) leaveIt(o)", "false) leaveIt(o)"),
    ("a crop taken away while its figure waits stops the page", "if (!m()) return null; const v", "const v"),
]
mode, words = (sys.argv[4] if len(sys.argv) > 4 else "node"), [w.lower() for w in sys.argv[5:]]
if mode == "list":
    print(json.dumps({"node": len(FAULTS), "join": len(JOIN), "page": len(PAGE)}))
    sys.exit()
rel = {"page": "js/cropview.js", "join": "js/merge.js"}.get(mode, "js/gaps.js")
chosen = [f for f in {"page": PAGE, "join": JOIN}.get(mode, FAULTS) if not words or any(w in f[0].lower() for w in words)]
source, caught, missed, broken = (app / rel).read_text(encoding="utf-8"), [], [], []
copy = work / f"gaps-{mode}"
work.mkdir(parents=True, exist_ok=True)
shutil.rmtree(copy, ignore_errors=True)
shutil.copytree(app, copy) if mode == "page" else shutil.copytree(app / "js", copy / "js")


def fails():
    """Does the check fail a line of its own? None: it gave no result."""
    if mode != "page":
        out = subprocess.run(["node", "--test", "--test-reporter=tap", str(tests / "gaps_test.cjs")], env={**os.environ, "LRF_APP": str(copy)}, capture_output=True, text=True).stdout
        return "ERR_ASSERTION" in out if re.search(r"^# pass [1-9]", out, re.M) else None
    out = subprocess.run(["python3", "-I", str(tests / "crop_gaps_check.py"), str(copy), str(work / "shots")], env={**os.environ, "STOP_AT_FAIL": "1"}, capture_output=True, text=True).stdout
    try:
        return any(name != "the check finished" for name in json.loads(out[out.rfind('{"passed"'):])["failed"])
    except ValueError:
        return None


if fails() is not False:
    print("with no fault in it the check fails already: nothing can be shown to be caught")
    chosen, broken = [], ["(the check fails with no fault in it)"]
for name, was, now in chosen:
    if source.count(was) != 1:
        broken.append(name)
        print("BROKEN  " + name, flush=True)
        continue
    (copy / rel).write_text(source.replace(was, now), encoding="utf-8")
    (caught if fails() else missed).append(name)
    print(("caught  " if name in caught else "MISSED  ") + name, flush=True)
print(json.dumps({"faults": len(chosen), "caught": len(caught), "missed": missed, "broken": broken}))
