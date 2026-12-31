"""Deliberate faults for making a garden and changing one (#1413): the words, the block, the draft and the one step it is saved as
(js/gardenblock.js, js/layoutdraft.js, and what the engine and the forecast say of a bed off the ground), held by gardenmaker_test.cjs; and what
waits, what is asked, what is saved and what another device does meanwhile (js/mapedit.js, js/layoutpanel.js, js/gardenmaker.js), held by
gardenmaker_check.py. Each is put into a copy of the app, and a line that passed with no fault in it must fail.
usage: python3 -I mutate_gardenmaker.py <app> <scratch> <tests-dir> <plan.json> <repo> [node | page | list] [words…]     env FROM=, TO= to run a part
node: seconds a fault, four side by side. page: under two minutes a fault. list: how many faults each mode has, and nothing else.
"""
import json, os, shutil, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
app, scratch, tests, plan, repo = [Path(x).resolve() for x in sys.argv[1:6]]
mode = sys.argv[6] if len(sys.argv) > 6 else "node"
words = [w.lower() for w in sys.argv[7:]]
BLOCK, DRAFT, EDIT, PANEL, MAKER = "js/gardenblock.js", "js/layoutdraft.js", "js/mapedit.js", "js/layoutpanel.js", "js/gardenmaker.js"
NODE = [
 # the words
 ("inches are read as feet", BLOCK, "inch: 1 / 12, inches: 1 / 12", "inch: 1, inches: 1"),
 ("a line half understood gives the half it knows", BLOCK, "else if (word) return no(`“${word}” isn’t something this line knows. Say it like this: ${EXAMPLE}.`);", "else if (word) continue;"),
 ("the last of two figures for one thing is taken", BLOCK, "if (spec[name] != null && spec[name] !== value) twice = name;", ""),
 ("a bed of any width is taken", BLOCK, "for (const name of FIGURES) if (spec[name] != null && !within(name, spec[name])) return no(limit(name));", ""),
 # the block
 ("a path is counted for every bed", BLOCK, "beds * w + (beds - 1) * path", "beds * (w + path)"),
 ("the paths count as beds in the square feet", BLOCK, "sqft: beds * w * l", "sqft: tidy(beds * w + (beds - 1) * path) * l"),
 ("the beds are laid with no paths", BLOCK, "step = spec.w + spec.path", "step = spec.w"),
 ("the block doesn't lie about its middle", BLOCK, "(i * step + spec.w / 2 - wide / 2) * k", "(i * step + spec.w / 2) * k"),
 ("a wider bed takes the path beside it", BLOCK, "far = flip ? Math.min(far, from) : Math.max(far, from + b[now]);", "far = flip ? Math.min(far, from) : Math.max(far, from + b[hi] - b[lo]);"),
 # one step
 ("the records as they were are written again", DRAFT, "if (!before || !same(before, after)) op(before, after);", "op(before, after);"),
 ("a bed put back where it stood is moved by a hair", DRAFT, "after = settled(before, x);", "after = x;"),
 ("the tops of the farm are left out of the step", DRAFT, "for (const kind of ['map', 'settings']) if", "for (const kind of ['map']) if"),
 ("the plan is written while the draft waits", DRAFT, "const next = { ...draft.want, gardens: draft.want.gardens.slice(), beds: draft.want.beds.slice() };", "const next = { ...draft.want, gardens: draft.want.gardens, beds: draft.want.beds };"),
 # beds taken out
 ("a sown crop doesn't hold its bed", DRAFT, "return { how: until ? 'held' : live.length ? 'ask'", "return { how: live.length ? 'ask'"),
 ("only a sowing or a planting that was ticked says a crop is sown", "js/engine.js", "DONE_KINDS.some(k => k !== 'amend' && doneOf(p, k)) || !!firstPart(p) || !!harvestedOn(p);", "['sow', 'field'].some(k => doneOf(p, k)) || !!harvestedOn(p);"),
 ("a pick doesn't say that a crop was sown", "js/engine.js", "!!firstPart(p) || !!harvestedOn(p);", "!!firstPart(p);"),
 ("a stand from before the plan doesn't hold its bed", "js/engine.js", "return p.established === true || DONE_KINDS.some(", "return DONE_KINDS.some("),
 ("a bed is let go on the day of its last pick", DRAFT, "through !== Infinity && through < day", "through !== Infinity && through <= day"),
 ("a crop already over still holds its bed", DRAFT, "if (through !== Infinity && through < day) continue;", ""),
 ("today, as the page has it in words, is no day", DRAFT, "typeof x === 'string' ? E.s2d(x) : x", "x"),
 ("the bed is held until its first crop is over", DRAFT, "until && until > through ? until : through", "until && until < through ? until : through"),
 ("plantings move without the grower's word", DRAFT, "if (!one.places || !draft.move.includes(one.gardenId)) {", "if (!one.places) {"),
 ("the beds asked about go whatever the answer", DRAFT, "else if (x.how === 'ask') into(ask, gardenId, id, x);", "else if (x.how === 'ask') gone.push(id);"),
 ("two plantings are given one place", DRAFT, "work = { ...work, plantings: work.plantings.map(q => (q.id === p.id ? found.after : q)) };", ""),
 ("a planting is offered a bed that goes too", DRAFT, "filter(b => !avoid.has(b.id) && ", "filter(b => "),
 ("a crop is cut to fit the bed it goes to", DRAFT, "keeps = q => q && Math.abs(q.physicalLength - long) < 0.01;", "keeps = q => !!q;"),
 ("a longer bed is no place for a crop", DRAFT, "if (!eng.isSoilBed(bed) || p.bedLayout || long > eng.capOf(bed)) return null;", "return null;"),
 ("a crop to sell goes to a bed of the grower's own use", DRAFT, " && Fore.useOf(eng, { ...p, bedId: b.id }).use === Fore.useOf(eng, p).use", ""),
 ("crates off the ground filled nothing", "js/nursery.js", "if (!r.ct || !(r.len > 0) || eng.offGround(p, r)) continue;", "if (!r.ct || !(r.len > 0) || r.b.active === false) continue;"),
 ("a bench taken out takes its batches along", "js/trays.js", "|| !r.c.micro || eng.offGround(p, r)) continue;", "|| !r.c.micro || r.b.active === false) continue;"),
 ("where plantings go isn't told", DRAFT, "      moved.push(one);\n", ""),
 ("a bed off the ground takes its season's revenue with it", "js/engine.js", "(r.b.active === false && !begun(p))", "r.b.active === false"),
 ("what grew in a bed goes with it", DRAFT, "else (x.how === 'over' ? over : gone).push(id);", "else gone.push(id);"),
 ("a garden with no bed left stays, with nothing in it", DRAFT, "|| beds.some(b => b.gardenId === g.id));\n    return { plan", "|| true);\n    return { plan"),
 ("a change that only holds beds is counted to be saved", DRAFT, "add(g.id, what, { parts, counts: real })", "add(g.id, what, { parts })"),
 # what lies on what
 ("beds on other beds are not found", DRAFT, "if (y === x || !Geo.overlaps(x.at, y.at, slack)) continue;", "continue;"),
 # one line taken back
 ("a garden made longer is said to be moved", DRAFT, "far = go && !pinned && (", "far = go && ("),
 ("a line taken back takes the name with it", DRAFT, "withFields(b, byId(base.beds, b.id), fields.bed) : b", "byId(base.beds, b.id) : b"),
 ("a line of beds taken out leaves them out", DRAFT, "out: lie ? draft.out.filter(id => !mine.has(id)) : draft.out", "out: draft.out"),
 # the plan changed underneath
 ("whole old records are written over the other device's", DRAFT, "return withFields(now, mine, fields.filter(f => !alike(was[f], mine[f], f)));", "return mine;"),
 ("the other device's change wins over what waits here", DRAFT, "return withFields(now, mine, fields.filter(f => !alike(was[f], mine[f], f)));", "return now;"),
 ("a ground made larger is taken for a garden moved", DRAFT, "if (!go || (Math.hypot(go.x, go.y) < HERE && Math.abs(go.by) < 0.02)) return null;", "if (!go) return null;"),
 ("a ground made larger here stays where the garden was", DRAFT, "if (go && go.theirs && !alike(was.ground, g.ground, 'ground'))", "if (false)"),
 ("a garden moved here leaves the ground drawn there behind", DRAFT, "if (go && go.mine && alike(moved(was.ground, go.mine), g.ground, 'ground'))", "if (false)"),
 ("a bed the other device took out is put back", DRAFT, "if (mine && (draft.out.includes(id) || differs(was, mine, FIELDS.bed))) lost.push(", "if (mine) beds.push(mine);\n        if (mine && (draft.out.includes(id) || differs(was, mine, FIELDS.bed))) lost.push("),
 ("a bed the other device took off the ground is changed without a word", DRAFT, "if (was && (!theirs || (theirs.active === false && was.active !== false))) {", "if (was && !theirs) {"),
 ("a garden the other device took out goes without a word", DRAFT, "if (changed) lost.push({ name: g.name, why: 'gone' });", ""),
 ("a garden moved there and changed here lies in two places", DRAFT, "if (theirs || mine) motions.set(g.id, { theirs, mine: theirs ? null : mine });", ""),
 ("beds taken out are forgotten when the plan changes", DRAFT, "out: draft.out.filter(stands)", "out: []"),
]
PAGE = [
 ("a change is written as it is made", EDIT, "    S.past.push({ label, draft: S.draft });\n    if (S.past.length > 100)", "    App.commit(label, now.ops);\n    S.past.push({ label, draft: S.draft });\n    if (S.past.length > 100)"),
 ("Cancel keeps what waited", EDIT, "    const was = S.draft, past = S.past, n = S.now.lines.length;\n    if (!n) return;", "    return;"),
 ("Save writes each garden as a step of its own", EDIT, "const done = App.commit(many ? `Layout: ${lines.length} changes` : words(lines[0]).title, ops);", "const done = ops.every(op => App.commit('Layout', [op], { unchecked: true }));"),
 ("the page doesn't say until when a sown crop holds its bed", PANEL, "until the last pick on ${said(x.until)}.", "for now."),
 ("a sown crop's beds are offered a move", PANEL, "h('div', stay(x.ids)));\n  /** The beds that plantings can go to", "h('div', key('Move them there', () => Edit.moveThem(x.gardenId), { hook: 'move-there' }), stay(x.ids)));\n  /** The beds that plantings can go to"),
 ("beds that stay have no edge", EDIT, "for (const { ids } of [...S.now.held, ...S.now.ask]) {", "for (const { ids } of []) {"),
 ("beds typed longer lie on another garden", EDIT, "bad = clash(after, false, false, true);\n    if (bad) {", "bad = clash(after, false, false, true);\n    if (false) {"),
 ("the page is left without a question", EDIT, "if (!S.on || !(waiting() || making())) return false;", "return false;"),
 ("staying asks again for each press", EDIT, "    if (asking) return true;\n", ""),
 ("another device's change throws away what waits", EDIT, "const { draft, lost } = Draft.rebase(S.draft, now)", "const { draft, lost } = { draft: Draft.start(now), lost: [] }"),
 ("another device's change is not looked at", EDIT, "const { draft, lost } = Draft.rebase(S.draft, now)", "const { draft, lost } = { draft: { ...S.draft, base: now }, lost: [] }"),
 ("nothing is said of a garden taken out elsewhere", EDIT, "S.notes = notes.length ? notes : S.notes;", ""),
 ("on a phone the place pressed is not where it lies", MAKER, "set({ at: { ...G.at, x, y }, laid: true }, 'Lay it there');", "set({ laid: true }, 'Lay it there');"),
 ("a garden made on a phone is not saved", MAKER, "if (!App.commit(`Make ${garden.name}`, ops)) {", "if (App.commit(`Make ${garden.name}`, []) === undefined) {"),
]
if mode == "list":
    print(json.dumps({"node": len(NODE), "page": len(PAGE)}))
    sys.exit(0)
faults = NODE if mode == "node" else PAGE
if words:
    faults = [f for f in faults if any(w in f[0].lower() for w in words)]
faults = faults[int(os.environ.get("FROM", "0")):int(os.environ.get("TO", "999"))]
END = ("the test ran to its end", "the check ran to its end")   # a run that only stops has named no line: that is not a catch


def run(i, fault):
    """The lines that fail with this fault in a copy of its own (None: no result), and what to say of it."""
    name, rel, was, new = fault
    copy = scratch / f"mutant-gardenmaker-{mode}-{i}"
    if copy.exists():
        shutil.rmtree(copy)
    if mode == "node":
        shutil.copytree(app / "js", copy / "js")
    else:
        shutil.copytree(app, copy, ignore=shutil.ignore_patterns("dev"))
    try:
        if name is not None:
            f = copy / rel
            s = f.read_text(encoding="utf-8")
            if s.count(was) != 1 or was == new:
                return "broken", f"the text to change is there {s.count(was)} times"
            f.write_text(s.replace(was, new), encoding="utf-8")
        cmd = ["node", str(tests / "gardenmaker_test.cjs"), str(copy), str(plan)] if mode == "node" else [sys.executable, "-I", str(tests / "gardenmaker_check.py"), str(copy), str(plan), str(repo)]
        try:
            out = subprocess.run(cmd, capture_output=True, text=True, timeout=300).stdout
            d = json.loads(out[out.rfind('{"passed"'):])
        except (subprocess.TimeoutExpired, ValueError):
            return "nothing", ""
        return "ran", [x["name"] if isinstance(x, dict) else x for x in d["failed"]]
    finally:
        shutil.rmtree(copy, ignore_errors=True)


caught, missed, broken = [], [], []
how, already = run("none", (None, None, None, None)) if faults else ("ran", [])
if how != "ran":
    print("with no fault in it the check gives no result: nothing can be shown to be caught", flush=True)
elif already:
    print("with no fault in it the check already fails, so these lines catch nothing: " + "; ".join(already)[:700], flush=True)
with ThreadPoolExecutor(4 if mode == "node" else 1) as pool:
    for fault, (did, lines) in zip(faults, pool.map(lambda x: run(*x), enumerate(faults))):
        if did == "broken":
            broken.append(fault[0])
            print(f"BROKEN {fault[0]} :: {lines}", flush=True)
            continue
        new = [n for n in lines if n not in END and n not in already] if did == "ran" and how == "ran" else []
        (caught if new else missed).append(fault[0])
        print(("caught " if new else "MISSED ") + fault[0] + " :: " + ("; ".join(new[:2])[:220] or (did if did != "ran" else "(no line of its own)")), flush=True)
print(json.dumps({"mode": mode, "faults": len(faults), "caught": len(caught), "missed": missed, "broken": broken}))
