"""Deliberate faults for the Crop data page (js/cropdata.js, js/cropview.js, js/things.js, js/appassume.js, js/card.js): each is put
into a copy of the app folder, and a line of cropdata_check.py (or, for the faults in what waits for Save, cropsave_check.py) that
passed with no fault in it must fail.
usage: python3 -I mutate_cropdata.py <app> <scratch> <tests-dir> [page | save | list] [words…]     env FROM=, TO= to run a part, WIDTH=
page: one to three minutes a fault, less where the check stops early. save: under a minute a fault. list: how many faults there are, and nothing else.
"""
import json, os, shutil, subprocess, sys
from pathlib import Path
app, scratch, tests = [Path(x).resolve() for x in sys.argv[1:4]]
mode = sys.argv[4] if len(sys.argv) > 4 else "page"; words = [w.lower() for w in sys.argv[5:]]
scratch.mkdir(parents=True, exist_ok=True)
CD, CV, TH, AA, KD = "js/cropdata.js", "js/cropview.js", "js/things.js", "js/appassume.js", "js/card.js"
PAGE = [
 ("days typed are kept as if every crop counted from transplanting", CD, "let keep = Math.max(1, Math.round(bed + (eng.timingFor(cropId, vId, env).off || 0)));", "return bed; let keep = 1;"),
 ("counting from transplanting is left not set when it is picked", CV, "{ from: v || null }", "{ from: v === 'transplant' ? null : v || null }"),
 ("a variety's yield is written to every place it grows in", CV, "App.setYield('varieties', v.id, envs, n == null ? null : n / k", "App.setYield('varieties', v.id, places, n == null ? null : n / k"),
 ("a variety's yield is read in its crop's unit", CV, "k: D.sellable(hv, env) ? 100 : 1 }));", "k: m.main.sellable ? 100 : 1 }));"),
 ("a crop with no variety has no box for its days", CV, "subhead : null, unnamed, h('p', 'None yet.", "subhead : null, h('p', 'None yet."),
 ("opening a crop ticks its price", CV, "    if (ui.cur !== id) { ui.every = false;", "    if (id !== 'farm') App.setLooked(id, true, 'looked at');\n    if (ui.cur !== id) { ui.every = false;"),
 ("a price typed is not confirmed", CV, "{ price: n, looked: n != null }", "{ price: n }"),
 ("a range typed is read as its first figure", CD, "const numberTyped = text => (", "const numberTyped = text => /^[\\d.]+\\s*-/.test(text) ? parseFloat(text) : ("),
 ("a step is answered in a toast as well as on the page", "js/ui.js", "    if (answerers.some(answer => answer(message, actions))) return;", "    answerers.some(answer => answer(message, actions));"),
 ("the way back from a planting's crop forgets the planting", CV, "    App.setView(view);\n    App.select(sel);", "    App.setView(view);\n    App.select(null);"),
 ("a product with figures missing is said to be in the forecast", TH, "h('p', t.counts ?", "h('p', t.counts || t.waits.length ?"),
 ("a crop is turned by its stated harvest days, however long it is picked", CD, "tidy(sum.amount / next.each)", "tidy(sum.amount / sum.each * (weekly ? 7 / stated : stated / 7))"),
 ("turned back, a figure stands where the default did", CD, "const same = kind === 'crops'", "const same = kind === 'none'"),
 ("the first unit's share is written as the second's", TH, "setShare(m, two, 100 - n)", "setShare(m, two, n)"),
 ("a share pressed is not the share saved", TH, "|share`, n)]);", "|share`, n / 2)]);"),
 ("a second unit is added at the first one's price", AA, "const id = 't-' + uid(), record = { id, n:", "const id = 't-' + uid(), record = { price: hc.price.value, id, n:"),
 ("another unit leaves the price confirmed", AA, "record.unit || before.unit.fallback)) unconfirmPrice(record);", "record.unit || before.unit.fallback)) record.looked = record.looked;"),
 ("another unit leaves a typed price confirmed", AA, "if (record.price != null) record.looked = 0;", "if (false && record.price != null) record.looked = 0;"),
 ("priceConfirmed counts any typed price as confirmed after a unit change", CD, "hc.price.mine != null && hc.looked !== 0", "hc.price.mine != null"),
 ("another unit on a second product leaves a typed crop price confirmed", AA, "unconfirmPrice(record);   // looked at in the unit it was then sold by", "delete record.looked;   // looked at in the unit it was then sold by"),
 ("the last picking menu opens again once a day is picked", CV, "menuQuiet = !picked && !wasOpen;", "menuQuiet = false;"),
 ("pressing the last picking field again does not open its menu", CV, "if (!menu) openMenu();", "if (!menu && false) openMenu();"),
]
SAVE = [
 ("each waiting figure is worked out on the plan, not on the one before", AA, "        now.plan = withOps(now.plan, ops, 'do');", ""),
 ("a change that arrives while the window asks is written over", AA, "      if (options.together && state.plan !== basePlan) return 'moved';", ""),
 ("a change that arrives while a figure waits takes the figure away", CV, "if (!wait.saving) follow(); schedule();", "if (!wait.saving) letGo(); schedule();"),
 ("a figure that waits hides that the plan has another now", CV, "if (news.length) say(", "if (false) say("),
 ("another crop drops what waits without asking", CV, "    if (!wait.asking) askLeave(go, stay);\n    return false;", "    letGo(); go();\n    return true;"),
 ("another page is opened with figures waiting and nothing asked", "js/app.js", "if (leaving && view !== state.view", "if (false && view !== state.view"),
 ("Cancel saves", CV, "key('Cancel', letGo,", "key('Cancel', () => saveAll(),"),
 ("confirming the others marks no year", AA, "'looked', planYear()), n = cropIds.length", "'looked', true), n = cropIds.length"),
]
if mode == "list": print(json.dumps({"page": len(PAGE), "save": len(SAVE)})); sys.exit(0)
script = "cropsave_check.py" if mode == "save" else "cropdata_check.py"
faults = [f for f in (SAVE if mode == "save" else PAGE) if not words or any(w in f[0].lower() for w in words)]
faults = faults[int(os.environ.get("FROM", "0")):int(os.environ.get("TO", "999"))]
copy = scratch / "mutant-cropdata"; caught, missed, broken = [], [], []
already = None
for name, rel, was, new in ([(None, None, None, None)] if faults else []) + faults:
    if copy.exists(): shutil.rmtree(copy)
    shutil.copytree(app, copy, ignore=shutil.ignore_patterns("dev"))
    if name is not None:
        f = copy / rel; s = f.read_text(encoding="utf-8")
        if s.count(was) != 1 or was == new: broken.append(name); print(f"BROKEN {name} :: the text to change is there {s.count(was)} times", flush=True); continue
        f.write_text(s.replace(was, new), encoding="utf-8")
    env = {**os.environ, **({"STOP_AT_FAIL": "1"} if name is not None else {})}
    try: out = subprocess.run(["python3", "-I", str(tests / script), str(copy), str(scratch / "shots-cropdata")], capture_output=True, text=True, timeout=600, env=env).stdout
    except subprocess.TimeoutExpired: out = "timed out"
    try: names = [str(x) for x in json.loads(out[out.rfind('{"passed"'):].splitlines()[0])["failed"]]; ran = True
    except Exception: names = []; ran = False; print("   no result: " + out[-300:].replace("\n", " "), flush=True)
    if name is None:
        if not ran: print("with no fault in it the check gives no result: nothing can be shown to be caught", flush=True)
        elif names: print("with no fault in it the check already fails, so these lines catch nothing: " + "; ".join(names)[:700], flush=True)
        already = set(names) if ran else None
        continue
    names = [n for n in names if already is not None and n not in already]
    (caught if names else missed).append(name)
    print(("caught " if names else "MISSED ") + name + " :: " + "; ".join(names[:2])[:200], flush=True)
print(json.dumps({"mode": mode, "faults": len(faults), "caught": len(caught), "missed": missed, "broken": broken}))
