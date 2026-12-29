"""Deliberate faults of the Dosatron record (#416): each is put into a copy of the app, and the line named for it has to fail.

  python3 -I mutate_dosatrons.py <app> <work> <tests> <plan.json> list | node | page [words…]

node: the record, what it feeds, its refills and empty marks, its shape, guard and join (dosatrons_test.cjs). page: its two screens (dosatron_check.py).
A fault names the first words of the line that has to fail.
"""

import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

app, work, tests, plan = map(Path, sys.argv[1:5])
mode, *terms = sys.argv[5:]
faults = {
    "node": [
        ("a new recipe forgets what the leftover holds", "dosatrons.js", "(now[id] || 0) * holds - (was[id] || 0) * left", "(now[id] || 0) * (holds - left)", "a recipe said yes to is weighed"),
        ("a fill weighs the new recipe and the Dosatron keeps the old", "dosatrons.js", "Object.keys(rates).length ? withRecipe(d, rates) : d", "d", "a recipe said yes to is weighed"),
        ("only the fill that brought a recipe in keeps it", "dosatrons.js", "next || (broughtIn(book, d, slot) ? rateOf(d, slot) : null)", "next", "the fill that brought a recipe in is taken back"),
        ("a yes outlives the formula it was given over", "dosatrons.js", " || !underOne(yes, d)) return null", ") return null", "a yes given over one formula"),
        ("a fill's recipe stands over a formula chosen since", "dosatrons.js", " && underOne(r, d)).at(-1)", ").at(-1)", "a recipe that came in with a fill stands"),
        ("a fill's recipe is written on the Dosatron with the next change", "dosatrons.js", "theirs ? { ...fields, recipe: had.recipe } : fields", "fields", "a fill taken back takes its recipe back also"),
        ("a leftover too strong for the new recipe is topped up", "dosatrons.js", "if (lb < -0.0005) throw", "if (false) throw", "less of a product over leftover stock"),
        ("a yes waits for ever", "dosatrons.js", "since > YES_DAYS * DAY || ", "", "a no, a yes taken back"),
        ("a Dosatron off autopilot still takes the new recipe", "dosatrons.js", "isPair(d) && d.autopilot !== false ? adviceLog()", "isPair(d) ? adviceLog()", "a no, a yes taken back"),
        ("a fill taken back leaves the new recipe standing", "dosatrons.js", "W.groups(book, 'refill').map(g => g.chosen).filter(r => r.mix)", "W.values(book.reports).filter(r => r.mix)", "a fill taken back takes its recipe back with it"),
        ("a pair mixes at two ratios", "dosatrons.js", "gallons: d.tanks[slot].gallons, ratio: d.ratio, beds: [],", "gallons: d.tanks[slot].gallons, ratio: slot === 'a' ? d.ratio : 200, beds: [],",
         "a pair holds one ratio"),
        ("half a pair's strength is given as the whole", "dosatrons.js", "parts.some(p => p?.[key] == null) ? null : parts.reduce((total, p) => total + p[key], 0)", "parts.every(p => p?.[key] == null) ? null : parts.reduce((total, p) => total + (p?.[key] ?? 0), 0)",
         "a tank whose mix is not said"),
        ("nobody's word reads as plain water", "dosatrons.js", "if (said === '') return", "if (!said) return", "nobody has said is not plain water"),
        ("the garden's entry stands over the bed's", "dosatrons.js", "[place('bed', bed?.id), place('garden', bed?.gardenId)]", "[place('garden', bed?.gardenId), place('bed', bed?.id)]",
         "a garden on a Dosatron feeds its beds"),
        ("a Dosatron taken away leaves its places pointing at it", "dosatrons.js", ".filter(([, d]) => d !== id)", "", "a Dosatron taken away"),
        ("topping up is weighed as a whole tank", "dosatrons.js", "t.gallons - kept)", "t.gallons)", "a full mix is 5 lb"),
        ("a pair's refill is one tank's", "dosatrons.js", "opts.slots || tanksOf(d).map(t => t.slot);", "opts.slots || ['a'];", "one press refills a pair"),
        ("both tanks of a pair share one id", "dosatrons.js", "(slot === 'a' ? id : `${id}:${slot}`)", "id", "one press refills a pair"),
        ("each phone's empty mark is a job of its own", "dosatrons.js", "JSON.stringify(['empty', W.cycle(book, t.id)])", "JSON.stringify(['empty', opts.id])", "two phones marking"),
        ("a pair with one tank empty says nothing", "dosatrons.js", "return states.length === 2 && states.includes('empty')", "return states.length === 2 && false", "one tank of a pair empty"),
        ("what is left is made up as none", "dosatrons.js", "left: left ?? null }", "left: left ?? 0 }", "a refill with nobody"),
        ("a part fill stands as a full tank", "dosatrons.js", "holds: cents(byDays + put), left: null", "holds: size, left: null", "15 gallons on 2.4"),
        ("a tank part full is said to last as long as a full one", "dosatrons.js", "Math.round(usual * share)", "Math.round(usual)", "15 gallons on 2.4"),
        ("what the days say was left is written down as seen", "dosatrons.js", "Object.assign(row, { remainder: null, added: now.added })", "Object.assign(row, { added: now.added })", "what only the days say"),
        ("a guess is learned from", "dosatrons.js", "if (next.remainder == null || ", "if (", "a fill with nobody saying"),
        ("a tank tipped out for another mix is a tank used up", "dosatrons.js", "if (!was || !now || !alike(was, now)) return null;\n    const used", "const used", "a tank tipped out"),
        ("a fill written down without its fertilizers is read as if it had them", "dosatrons.js", "if (!fill.items || !next.items) return null;", "", "fills written down without their fertilizers"),
        ("what goes in a tank marked empty is on top of a guess", "dosatrons.js", "if (ranOut) return { holds: put, left: 0 };", "", "10 gallons in a tank marked empty"),
        ("a part fill counts as a full one when it runs out", "dosatrons.js", "* (t.gallons / used)", "* 1", "a part fill that runs out"),
        ("only a tank marked empty says how long one lasts", "dosatrons.js", "next ? usedBy(next, f, held) : null", "null", "12 gallons used in 9 days"),
        ("more water than the days left room for is a tank over its line", "dosatrons.js", "byDays == null || put + byDays > size + 0.005", "byDays == null", "more water than the days"),
        ("a tank that stood the winter is learned from", "dosatrons.js", " || next.at.slice(0, 4) !== fill.at.slice(0, 4)", "", "a second fill the same day"),
        ("a correction the same day is learned from", "dosatrons.js", "!(time(next) - time(fill) >= DAY)", "false", "a second fill the same day"),
        ("a Dosatron is joined half from each side", "merge.js", "    'lrfNext.waterFeed.dosatrons.*',", "", "a ratio changed here and a tank there"),
        ("a place fed by a Dosatron that is gone is not noted", "planshape.js", "} else if (id !== '' && !isObj(dosatrons[id])) {", "} else if (false) {", "a ratio that is no number"),
        ("a Dosatron's line that is an object is let through", "planshape.js", "        if (isObj(d) && isNonTextObj(d.also)) {", "        if (false) {", "a Dosatron’s line that is an object"),
        ("a new scale keeps the old pounds", "dosatrons.js", "[id, lb * d.ratio / 200]", "[id, lb]", "at 1:100 the weights halve"),
        ("a formula's calcium is another's", "dosatrons.js", "a: { [CALCIUM]: 1.075 }", "a: { [CALCIUM]: 1 }", "each formula gives"),
        ("potassium nitrate goes in at the calcium's weight", "dosatrons.js", "b: { [NITRATE]: 0.48 }", "b: { [NITRATE]: 0.65 }", "calcium nitrate with potassium nitrate"),
        ("a mix that will not dissolve is not said", "dosatrons.js", "reduce((sum, lb) => sum + lb, 0) > most", "reduce((sum, lb) => sum + lb, 0) > most * 10", "5-11-26 at 1:500"),
        ("one bed moved takes its garden with it", "dosatrons.js", "bedIds.includes(b.id) ? dosatronId : now(b)", "dosatronId", "one house on two Dosatrons"),
        ("a bed taken back to not said is still fed by its garden", "dosatrons.js", "if ([...want.values()].includes(null)) delete fedBy[key];", "", "one bed taken back"),
        ("a shared Dosatron's refills count to one of its gardens", "dosatrons.js", "ids.size === 1 ? [...ids][0] : ''", "[...ids][0] || ''", "a Dosatron that feeds one garden"),
        ("a dose is given with no test", "dosatrons.js", "if (!Number.isFinite(ppm)) return none('untested');", "", "no test, no word"),
        ("a base is dosed as an acid", "dosatrons.js", "if (d.ph.way === 'up') return none('raise');", "", "no test, no word"),
        ("the acid brings the water to nothing, not to 100 ppm", "dosatrons.js", "ACID_OZ * (ppm - TARGET) / 50", "ACID_OZ * ppm / 50", "200 ppm alkalinity"),
        ("too much acid for the Dosatron is not said", "dosatrons.js", "strong: share > MOST_ACID", "strong: false", "over 5% acid"),
        ("the pH tank takes the feed's scale", "dosatrons.js", "gallons: d.ph.gallons, ratio: d.ph.ratio,", "gallons: d.ph.gallons, ratio: d.ratio,", "the pH tank’s scale"),
        ("a watering through a pair carries one tank", "dosatrons.js", "for (const t of tanks) for (const [id, x]", "for (const t of tanks.slice(0, 1)) for (const [id, x]", "a watering through a pair"),
        ("the scale a tank was mixed for is forgotten", "dosatrons.js", "return { ...row, ratio: t.ratio, pair: isPair(d) };", "return { ...row, pair: isPair(d) };", "one press refills a pair"),
        ("an acid with no dose is put on the order", "dosatrons.js", "lb == null ? null : W.snapshot", "W.snapshot", "one full mix of every tank"),
        ("a pair's second tank is a feed of its own, counted twice beside a watering", "dosatrons.js", ".replace(/:b$/, '')", "", "a pair’s two mixes and the waterings"),
        ("a pH tank counts as a feed", "dosatrons.js", "/:ph$/.test(tid || '') ? ''", "false ? ''", "a pair’s two mixes and the waterings"),
        ("a tank's share of the nitrogen goes by its size", "dosatrons.js", "[t.slot, strength(book, d, t.slot).n]", "[t.slot, strength(book, d, t.slot).n * t.gallons]", "with the calcium out 21%"),
        ("a second fill in one minute joins the first", "dosatrons.js", "job: jobOf(book, t.id, opts.at)", "job: W.occurrence(book, t.id, opts.at, W.nextJob(book, W.cycle(book, t.id)))", "filled, emptied and filled again"),
        ("old stock is topped up with the new mix", "dosatrons.js", "if (opts.left?.[slot] !== 0 && oldMix(book, d, slot) && !ranOut)", "if (false)", "old stock is not topped up"),
        ("a topped up tank is as weak as what went in", "dosatrons.js", "fill.gallons - (fill.remainder || 0)", "fill.gallons", "topped up, the stock"),
        ("an empty tank still feeds", "dosatrons.js", "standing(book, d, at).filter(t => !t.empty), products", "standing(book, d, at), products", "a watering takes nothing"),
        ("a late watering goes by today's stock", "dosatrons.js", "const by = at ? Date.parse(at) + 59999 : Infinity", "const by = Infinity", "a watering written down late"),
        ("a tank no longer in line still feeds", "dosatrons.js", "last.fill.pair && (x.slot !== 'b' || time(x.fill) > singleAt)", "true", "one tank made a pair"),
        ("a tank whose refill is taken back is out of line", "dosatrons.js", "last.fill.pair && (x.slot !== 'b' || time(x.fill) > singleAt)", "time(x.fill) === time(last.fill)", "one tank’s refill taken back"),
        ("a pair made one tank and emptied is half full", "dosatrons.js", "...(isPair(d) ? [] : ['a'])", "", "one tank made a pair"),
        ("a fill is said to have lasted no time", "dosatrons.js", "time(e) > time(f) && (!next", "time(e) >= time(f) && (!next", "a tank marked empty and filled"),
        ("two waters' tests are joined as one", "dosatrons.js", "waters: { ...book?.waters, [key]:", "waters: { [key]:", "well and town water"),
        ("a full tank is weighed as zero instead of refused", "dosatrons.js", "    if (kept >= t.gallons) {\n      throw Error('This tank is already full, so there is nothing to mix.');\n    }", "    if (false) {\n      throw Error('This tank is already full, so there is nothing to mix.');\n    }", "a full tank cannot be weighed"),
        ("a full tank can be refilled with zero fresh stock", "dosatrons.js", "        if (kept >= t.gallons) {\n          throw Error('This tank is already full, so there is nothing to mix.');\n        }", "        if (false) {\n          throw Error('This tank is already full, so there is nothing to mix.');\n        }", "a full tank is refused on refill"),
        ("a saved zero-fresh refill turns stock strength to zero", "dosatrons.js", "    if (!(fresh > 0)) {\n      return null;\n    }", "    if (!(fresh > 0)) {\n      return { ratio: fill.ratio, items: Object.fromEntries(Object.entries(fill.items).map(([id, x]) => [id, { ...x, lb: 0 }])) };\n    }", "a saved zero-fresh refill report"),
        ("pair to single tank and back resurrects pre-single-tank tank B stock", "dosatrons.js", "(x.slot !== 'b' || time(x.fill) > singleAt)", "true", "converting pair to single tank and back"),
        ("a later single-tank refill erases tank B on an earlier watering", "dosatrons.js", "fills('a').filter(r => !r.pair)", "marks(book, 'refill', tankId(d.id, 'a')).filter(r => !r.pair)", "converting pair to single tank and back"),
        ("an unplaced Dosatron guesses a default map point instead of null", "dosatrons.js",
         "    if (raw == null || raw === '') {\n      return null;\n    }",
         "    if (raw == null || raw === '') {\n      return { x: 0, y: 0 };\n    }",
         "an unplaced Dosatron reads as unknown"),
        ("a Dosatron map point drops its coordinates on save", "dosatrons.js",
         "      at: mapPoint(fields?.at) };",
         "      at: null };",
         "an unplaced Dosatron reads as unknown"),
        ("a Dosatron map point accepts non-finite coordinates", "dosatrons.js",
         "    if (!Number.isFinite(x) || !Number.isFinite(y)) {\n      throw Error('Enter a map point with finite x and y coordinates.');\n    }",
         "    if (false) {\n      throw Error('Enter a map point with finite x and y coordinates.');\n    }",
         "a Dosatron map point that is not finite x and y is refused"),
        ("elements() leaves label P2O5 unconverted instead of elemental P", "dosatrons.js",
         "const P2O5_TO_P = 0.436;", "const P2O5_TO_P = 1;",
         "elements() converts label P and K to elements"),
        ("elements() leaves label K2O unconverted instead of elemental K", "dosatrons.js",
         "const K2O_TO_K = 0.830;", "const K2O_TO_K = 1;",
         "elements() converts label P and K to elements"),
        ("elements() uses potassium nitrate K2O instead of 38.2% elemental K", "dosatrons.js",
         "[NITRATE]: { K: 38.2, Ca: 0, Mg: 0, S: 0 },", "[NITRATE]: { K: 46, Ca: 0, Mg: 0, S: 0 },",
         "elements() gives elemental N, P, K, Ca, Mg and S"),
        ("elements() uses wrong calcium share for calcium nitrate", "dosatrons.js",
         "[CALCIUM]: { Ca: 19, Mg: 0, S: 0 },", "[CALCIUM]: { Ca: 15.5, Mg: 0, S: 0 },",
         "elements() gives elemental N, P, K, Ca, Mg and S"),
        ("elements() drops Epsom salt magnesium", "dosatrons.js",
         "[EPSOM]: { Ca: 0, Mg: 9.8, S: 12.9 }", "[EPSOM]: { Ca: 0, Mg: 0, S: 12.9 }",
         "elements() gives elemental N, P, K, Ca, Mg and S"),
        ("elements() treats unknown Ca on blended fertilizers as zero instead of null", "dosatrons.js",
         "Ca: known ? known.Ca : null,", "Ca: known ? known.Ca : 0,",
         "elements() converts label P and K to elements"),
        ("elements() drops unknown product names", "dosatrons.js",
         "unknown.add(pid);", "",
         "elements() converts label P and K to elements"),
        ("elements() gives half a pair when one tank mix is not said", "dosatrons.js",
         "mixes.some(m => !m)", "mixes.every(m => !m)",
         "elements() returns null when any tank mix is not said"),
        ("mixOf ignores a pair's custom recipe", "dosatrons.js",
         "const src = !isPair(d) ? null : d.recipe ? d.recipe[slot] : FORMULAS[d.formula]?.[slot];",
         "const src = !isPair(d) ? null : FORMULAS[d.formula]?.[slot];",
         "a pair recipe overrides its formula"),
        ("dosatron() drops a pair's custom recipe", "dosatrons.js",
         "recipe: cleanRecipe(fields?.recipe, book),", "recipe: null,",
         "a pair recipe overrides its formula"),
        ("a pair recipe accepts negative pounds", "dosatrons.js",
         "        if (lb < 0) {\n          throw Error(`Pounds a gallon for ${p.name} cannot be under zero.`);\n        }",
         "        if (false) {\n          throw Error(`Pounds a gallon for ${p.name} cannot be under zero.`);\n        }",
         "a pair recipe refuses negative pounds"),
        ("a pair recipe accepts a product nobody has", "dosatrons.js",
         "        if (!p) {\n          throw Error(`Choose a saved fertilizer for the recipe (${pid} is not saved).`);\n        }",
         "        if (false) {\n          throw Error(`Choose a saved fertilizer for the recipe (${pid} is not saved).`);\n        }",
         "a pair recipe refuses negative pounds"),
        ("a pair recipe allows a phosphate product in tank A", "dosatrons.js",
         "    if ((p?.p != null && !blank(p.p) && Number(p.p) > 0) || /phosphat|phosphor|\\bmkp\\b|\\bkh2po4\\b/i.test(label)) {",
         "    if (false) {",
         "a pair recipe refuses negative pounds"),
        ("a pair recipe allows a sulfate product in tank A", "dosatrons.js",
         "    if (pid === EPSOM || pid === ACID || (own(KNOWN_ELEMENTS, pid) && KNOWN_ELEMENTS[pid].S > 0) || /sulfat|sulphat|sulfuric|sulphuric|epsom|\\bmgso4\\b|\\bk2so4\\b/i.test(label)) {",
         "    if (false) {",
         "a pair recipe refuses negative pounds"),
        ("baseRecipe() does not mark missing soilK as assumed", "dosatrons.js",
         "      assumed,\n", "      assumed: false,\n",
         "baseRecipe() matches the UVM House A table"),
        ("baseRecipe() forgets to subtract potassium nitrate's N from calcium nitrate", "dosatrons.js",
         "const nRem = Math.max(0, targetN - nFromKno3);", "const nRem = targetN;",
         "baseRecipe() matches the UVM House A table"),
        ("baseRecipe() uses medium K2O:N ratio for low soil potassium", "dosatrons.js",
         "    low: 600 / 300,", "    low: 400 / 300,",
         "baseRecipe() matches the UVM House A table"),
        ("baseRecipe() drops lacks list", "dosatrons.js",
         "      lacks: [...LACKS_NITRATES]", "      lacks: []",
         "baseRecipe() matches the UVM House A table"),
        ("baseRecipe() does not scale pounds a gallon to ratio", "dosatrons.js",
         "[id, lb * r / USUAL_RATIO]", "[id, lb]",
         "baseRecipe() matches the UVM House A table"),
        ("ppmFor() omits 7 days per week from water volume", "dosatrons.js",
         "(water * 7 * SQM_PER_1000_SQFT)", "(water * SQM_PER_1000_SQFT)",
         "ppmFor() divides weekly nitrogen need by daily water"),
    ],
    "page": [
        ("stock of another mix is topped up without a word", "feedview.js", "const holdsOldMix = tank => tank.state !== 'empty' && !!tank.oldRatio;", "const holdsOldMix = () => false;", "Over stock of another mix"),
        ("the gallons set are not what is written down", "tanksview.js", "F.fill(m, [t.slot], how)", "F.fill(m, [t.slot], {})", "Tank 2 may go first"),
        ("a scale typed for one watering is not what it is worked out at", "gardenwaterview.js", "...(card.ratio === '' ? {} : { ratio: card.ratio })", "", "A scale typed in stands"),
        ("a tank marked empty since is empty for the watering before it", "gardenwaterview.js", "offer(book, source, new Date(start).toISOString())", "offer(book, source, new Date(now).toISOString())", "A tank marked empty just now"),
        ("feed is offered from a Dosatron with no mix", "gardenwaterview.js", "    } catch {\n      return '';", "    } catch {\n      return 'feed';", "A Dosatron with no mix set"),
        ("gallons left for minutes are saved as metered", "gardenwaterview.js", "gallons: by === 'gallons' ? card.gallons : ''", "gallons: card.gallons", "Gallons typed and then left"),
        ("another start time keeps the stock of today", "gardenwater.js", "said.feed.treated ?? null, said.at);", "said.feed.treated ?? null);", "With the calcium out a watering now"),
        ("a press is over when the finger lifts", "dosatronview.js", "document.addEventListener('pointerup', () => pressLasts(400), true);", "document.addEventListener('pointerup', pressOver, true);", "A name typed and a garden pressed at once"),
        ("a garden with one bed on this Dosatron cannot be pressed on", "dosatronview.js", "on.every(x => !x || x === d.id)", "on.every(x => !x)", "Pressing a garden with one bed"),
        ("a watering is written down at the set-up's mix", "dosatrons.js", "if (filled.length) return filled.filter", "if (false) return filled.filter", "A watering is written down at the 50 ppm"),
        ("a pair is two feeds in the season's figures", "waterview.js", "tank:D.feedOf(g.chosen.tankId)", "tank:g.chosen.tankId", "A pair filled twice"),
        ("an acid refill counts as a tank mix", "waterview.js", "filter(g=>D.feedOf(g.chosen.tankId) && ", "filter(g=>", "A pair filled twice"),
        ("a box left by a press is saved in the middle of it", "dosatronview.js", "const afterPress = act => (pressing ? ", "const afterPress = act => (false ? ", "A name typed and a garden pressed at once"),
        ("a garden on another Dosatron is moved without asking", "dosatronview.js", "if (on.every(x => !x || x === d.id)) return feed(", "if (true) return feed(", "Pressing a garden another Dosatron feeds"),
        ("the focus is lost each time the card is drawn", "waterview.js", "      held();\n", "", "At 1:100 the pounds halve"),
        ("the pounds stay where they were as the gallons are set", "tanksview.js", "rows.replaceChildren(...weights(m, t, water)", "rows.replaceChildren(...weights(m, t, usual)", "The pounds follow the gallons"),
        ("Undo leaves the mark standing", "feedview.js", "return App.saveWaterFeed(after, label, undo);", "return App.saveWaterFeed(after, label, after);", "Undo takes the empty mark back"),
        ("Undo on one tank takes back whatever came last", "feedview.js", "if (undoes(label)) {", "if (true) {", "Undo on the tank filled first"),
        ("a pair goes by its first tank", "dosatronview.js", ".sort((x, y) => (x.days - x.day) - (y.days - y.day))[0]", "[0]", "Today goes by the tank"),
        ("the names lie on one another", "dosatronview.js", "const spot = spots.find(free);", "const spot = spots[0];", "At 1280 wide"),
        ("a suggested product is weighed before it is said yes to", "tanksview.js", "added(m, m.acceptedSuggestion, t).map", "added(m, m.acceptedSuggestion || m.pendingSuggestion, t).map", "A suggested product is asked beside the fill"),
    ],
}
if mode == "list":
    print(json.dumps({k: len(v) for k, v in faults.items()}))
    sys.exit()

selected = [f for f in faults[mode] if not terms or any(t.lower() in f[0] for t in terms)]
selected = selected[int(os.environ.get("FROM", 0)):int(os.environ.get("TO", len(selected)))]
missed, broken, caught = [], [], []
work.mkdir(parents=True, exist_ok=True)
with tempfile.TemporaryDirectory(dir=work) as tmp:
    copy = Path(tmp) / "app"
    shutil.copytree(app, copy)
    if mode == "node":
        (copy / "tests").mkdir()
        check = copy / "tests/dosatrons_test.cjs"
        shutil.copy2(tests / check.name, check)
        shutil.copy2(tests / "plan_shape.cjs", copy / "tests/plan_shape.cjs")
        command = ["node", str(check), str(copy), str(plan)]
    else:
        command = ["python3", "-I", str(tests / "dosatron_check.py"), str(copy)]

    def run():
        result = subprocess.run(command, capture_output=True, text=True, timeout=600)
        last = (result.stdout.strip().splitlines() or [""])[-1]
        try: return result, json.loads(last[last.index("{"):])
        except Exception: return result, None

    baseline, said = run()
    if baseline.returncode or not said or said.get("failed") or said.get("passed") != said.get("of"):
        raise SystemExit("The unchanged check did not pass: " + (baseline.stderr or baseline.stdout)[-400:])

    for name, filename, before, after, line in selected:
        path = copy / "js" / filename
        original = path.read_text()
        if original.count(before) != 1:
            broken.append(name)
            print("BROKEN", name, flush=True)
            continue
        path.write_text(original.replace(before, after))
        try:
            result, said = run()
        finally:
            path.write_text(original)
        found = bool(said) and any(label.startswith(line) for label in said.get("failed", []))
        (caught if found else missed).append(name)
        print("caught" if found else "MISSED", name, flush=True)
        if not found:
            print((result.stderr or result.stdout)[-500:], flush=True)
print(json.dumps({"faults": len(selected), "caught": len(caught), "missed": missed, "broken": broken}))
