"""Deliberate faults for Loose ends, the one list for what needs the grower (DESIGN.md, rule 4): each is put into a copy of the app
folder, and a line of loose_check.py that passed with no fault in it must fail.
usage: python3 -I mutate_loose.py <app> <scratch> <tests-dir> [page | list] [words…]     env FROM=, TO= to run a part
page: against loose_check.py (about half a minute a fault).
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
PN, SE, SP, LE, CSS, SR, AP, BC, CV = "js/panels.js", "js/seeds.js", "js/seedpage.js", "js/looseends.js", "css/app.css", "js/series.js", "js/appplace.js", "js/barcard.js", "js/cropview.js"
PAGE = [
 ("what can wait is counted with what needs the grower", PN, "n + (r.kind === 'needs' ? r.n : 0)", "n + r.n"),
 ("the count is in ink, not in its own colour", CSS, "/* a newer plan came with this copy of the page */", ".np-bar #settleBadge > b { background: var(--ink); }"),
 ("every thing that needs the grower is named at once", LE, "const MOST = 3;", "const MOST = 9;"),
 ("every key on the card is green", LE, "look: main ? 'go' : null", "look: 'go'"),
 ("ground booked twice is listed with what can wait", PN, "{ key: 'ground', kind: 'needs',", "{ key: 'ground', kind: 'minute',"),
 ("the rows of Crop data open it where it was", "js/cropview.js", "    ui.show = 'check';\n    ui.query = '';", "    ui.query = '';"),
 ("the crops with no price are no row of Loose ends", "js/cropview.js", "open0 ? row0('yields'", "false ? row0('yields'"),
 ("Escape leaves the list open", BC, "    e.stopPropagation();\n    back();", "    e.stopPropagation();"),
 ("a click elsewhere leaves the list open", BC, "    document.addEventListener('pointerdown', outside, true);\n", ""),
 ("seed no row can count is listed with what can wait, and not counted", SE, "{ key: 'lots', kind: 'needs',", "{ key: 'lots', kind: 'minute',"),
 ("seed no line can count is said over the list with nothing chosen", SP, "const strays = () => (ui.filter === 'open' && !ui.query.trim() ? m.unlisted.length : 0);", "const strays = () => m.unlisted.length;"),
 ("seed on order is no choice of the Seed list", SP, "['ordered', 'On order', x => x.r.onOrder > 0], ", ""),
 ("the choice for seed on order lists what is short of seed or plants", SP, "['ordered', 'On order', x => x.r.onOrder > 0]", "['ordered', 'On order', x => x.r.short > 0]"),
 ("the row for supplier days opens Seeds with no filter pressed", SE, "App.setView('seeds'); ui.filter = 'open'; ui.tab = 'list'; select(null);", "App.setView('seeds'); ui.tab = 'list'; select(null);"),
 ("the button stays in the header when nothing needs the grower", PN, "    badge.hidden = !n;\n", "    badge.hidden = !looseRows.length;\n"),
 ("the list stays open when the last thing that needed the grower is settled", PN, "Ends.draw(looseRows);   // the last answer stays in sight with its Undo\n      else Ends.close();\n", "Ends.draw(looseRows);\n"),
 ("with nothing that needs the grower the list can still be opened", PN, "    if (from === $('settleBadge') ? !needsYou(looseRows) : !looseRows.length) return;", "    if (!looseRows.length) return;"),
 ("a lot whose variety is gone has no way to be removed", SP, "ways = [{ words: 'Remove this lot', act: 'remove',", "ways = []; void [{ words: 'Remove this lot', act: 'remove',"),
 ("“Remove this lot” removes nothing", SP, "if (App.editStock(done, (lib, ctx) => SL.deleteLot(lib, u.lot.id, ctx), was)) toast(done", "if (App.editStock(done, lib => lib, was)) toast(done"),
 ("a lot removed offers no Undo", SP, "was)) toast(done, { label: 'Undo', run: App.undo }); } }];", "was)) toast(done); } }];"),
 # #256: the count is worked out when the page is at rest, once for a run of edits; the list is worked out before it opens
 ("the count is worked out inside every edit again", PN, "    if (!settleSoon) settleSoon = idle(drawSettle);\n", "    drawSettle();\n"),
 ("each edit of a run asks for a count of its own", PN, "    if (!settleSoon) settleSoon = idle(drawSettle);\n", "    idle(drawSettle);\n"),
 ("the count is never worked out at rest", PN, "    if (!settleSoon) settleSoon = idle(drawSettle);\n", "    if (!settleSoon) settleSoon = { cancel() {} };\n"),
 ("the list opens on the count from before the edit", PN, "    if (settleSoon) drawSettle();\n    if (!looseWhole) {", "    if (!looseWhole) {"),
 ("the checks are told the count is drawn while it is still to come", PN, "    if (settleSoon || settleDone !== settleAsked) return;", "    if (false) return;"),
 ("the list holds only what needs the grower when it is opened", PN, "    if (!looseWhole) {\n      looseRows = looseEnds();", "    if (false) {\n      looseRows = looseEnds();"),
 # a planting with no bed: the key is the answer
 ("two plantings that wait are offered the same bed", SR, "openFor(eng, w, named)", "openFor(eng, w)"),
 ("a bed is offered on a day that is past", SR, " && !S.pastSowings(eng, [x.p], E.d2s(new Date())).length", ""),
 ("a bed is offered that takes more plants than it had", SR, " && x.r.plants === w.wait.plants", ""),
 ("a field planting is offered a bed in a house", SR, "x.garden.type === garden.type && ", ""),
 ("the bed it was taken out of is offered first", SR, "(x.bed.id === left.id ? 2 :", "(x.bed.id === left.id ? -1 :"),
 ("a bed of another length is offered", SR, "Math.abs(x.r.physicalLength - had) < 0.5", "true"),
 ("the plants it had are forgotten on the way to waiting", AP, "from: bed.id, plants: r.plants }", "from: bed.id }"),
 ("a bed half taken meanwhile gets half of it", SR, "{}, 'whole', true)", "{}, 'free', true)"),
 ("an answer given on the card is picked and said in a message as well", AP, "      if (said) return p;\n", ""),
 ("what was answered does not say so", LE, "if (last) out.push(givenEl(last));", ""),
 ("the card goes when its last question is answered", PN, " || Ends.answered()) Ends.draw", ") Ends.draw"),
 ("the phone's key does not name the bed", SR, "`Plant it in ${short}`", "'Plant it there'"),
 # two crops booked into one bed: the key puts the later one on the first clear day
 ("booked ground: the key is given where another planting has to move too", PN, "!o || o.also.length || Rails", "!o || Rails"),
 ("booked ground: a planting with work recorded on it is moved", PN, "Rails.fixed(eng, { p: g.late, r: g.r }) || ", ""),
 ("booked ground: two crops booked for the same time are answered as a matter of days", PN, " || g.early.some(x => +g.from <= +x.r.first)", ""),
 ("booked ground: the later day may be picked for fewer days and give less", PN, "if (!r || r.harvestDays !== g.r.harvestDays || r.plants !== g.r.plants || !was !== !now || (now && now.units < was.units - 1e-6)) return null;", "if (!r) return null;"),
 ("booked ground: the later day may be one the planner warns of", PN, "r.frostCut || eng.dateWarnings(p, r).length || S.seasonTrouble(eng, p, r) || S.past", "S.past"),
 ("booked ground: the later day may have its sowing in the past", PN, " || S.pastSowings(eng, [p], today).length", ""),
 ("booked ground: the press gives another day than its key said", PN, "!!now && now.date === a.date && App", "!!now && App"),
 ("booked ground: plants set out are told to be sown", PN, "verb = !trays && eng.startedFrom(g.late, g.r.c) === 'seed' ? 'Sow' : 'Plant'", "verb = 'Sow'"),
 ("booked ground: the key opens the bed's card and answers nothing", PN, "answer: groundAnswer(x), ", ""),
 ("a price: a crop with a planting's or a variety's own price is answered as one", CV, "return own ? null : { name: m.hc", "return { name: m.hc"),
 ("a price: a crop that sells as another product too is answered as one", CV, "m.lines.length || m.units.some(u => u.thing)) return null;", "false) return null;"),
 ("a price: yes is given to a price that has changed since", CV, "!!now && now.said === q.said && App", "!!now && App"),
 ("a price: one typed and not saved is not looked for", CV, "waiting = () => wait.items.size > 0 || wait.busy > 0;", "waiting = () => false;"),
 ("a price: the crop that brings least is asked first", CV, "L.find(onePrice)", "L.findLast(onePrice)"),
 ("a price: yes says it in a message as well", CV, "App.setLooked(m.id, true, '', true)", "App.setLooked(m.id, true, '')"),
 ("a price: a double click answers the next one too", LE, "e => e.detail > 1 || give(r, x)", "() => give(r, x)"),
 ("a price: what was answered stands with what needs the grower", LE, "last && last.r.kind === 'minute'", "false"),
 ("the day picking ends is asked by nobody", CV, "'Crop figures that want a look', look), question }", "'Crop figures that want a look', look) }"),
 ("a day of another year is taken", CV, "E.validDate(date) && date.getFullYear() === year", "E.validDate(date)"),
 ("the day picking ends is set for one crop alone", CV, "await setFarmEnd(md);", "await setEnd(L[0], L[0].places.find(p => p.env === 'heated'), md);"),
 ("the window names only the crops that are asked about", CV, "endMoves(input.value.slice(5))", "new Set(endAsked(crops().list).map(m => m.id))"),
 ("the window sets another day than the one typed", CV, "const md = input.value.slice(5);", "const md = E.d2s(D.thanksgiving(year)).slice(5);"),
 ("the words of the row open nothing", LE, "dataset: { show: r.key }, onclick: () => go(x.open)", "dataset: { show: r.key }, onclick() {}"),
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
copy = scratch / "mutant-loose"; caught, missed, broken = [], [], []
for name, rel, was, new in ([(None, None, None, None)] if faults else []) + faults:
    if copy.exists(): shutil.rmtree(copy)
    shutil.copytree(app, copy, ignore=shutil.ignore_patterns("dev"))
    if name is not None:
        f = copy / rel; s = f.read_text(encoding="utf-8")
        if s.count(was) != 1 or was == new: broken.append((name, s.count(was))); print(f"BROKEN {name} :: the text to change is there {s.count(was)} times", flush=True); continue
        f.write_text(s.replace(was, new), encoding="utf-8")
    out = alone([sys.executable, "-I", str(tests / "loose_check.py"), str(copy), str(scratch / "mutant-loose-shots"), str(app.parent / "backup.zip")], 600)[0]
    try: d = json.loads(out[out.rfind('{"passed"'):]); names = [x["name"] if isinstance(x, dict) else str(x) for x in d["failed"]]; ran = True
    except Exception: names = []; ran = False; print("   no result: " + out[-300:].replace("\n", " "), flush=True)
    if name is None: already = unfaulted(names, ran); continue
    fails = len(names); names = [n for n in names if already is not None and n not in already]
    (caught if names else missed).append(name)
    print(("caught " if names else "MISSED ") + name + " :: " + ("; ".join(names[:2])[:200] if names or not fails else "(only what fails with no fault in it too)"), flush=True)
print(json.dumps({"mode": mode, "faults": len(faults), "caught": len(caught), "missed": missed, "broken": [b[0] for b in broken]}))
