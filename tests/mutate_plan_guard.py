"""Deliberate faults in the plan guard (js/planshape.js and the join's use of it), one at a time. Each must make a named line of
tests/plan_guard_test.cjs fail where it passed with no fault in it. The check skipped at start-up is a fault of the set maint
(maint_check.py, in a browser).
  node   a hold rule weakened; the check skipped at the join; a note made to hold; the join's notes no longer counted; the join with no planshape.js joining anyway;
         part B: a name that is an object let through; the text rule reaching a key not typed as text; a javascript: address or a crossed outline no longer noted; the seed tables
         linking any address with a host; the gate letting a held plan open. The gate skipped at each way in is a fault of the set
         maint (maint_check.py, section 5)

usage: python3 -I mutate_plan_guard.py <app-dir> <scratch-dir> <tests-dir> <plan.json> <js of the build before> [node | list] [words...]
       env FROM=, TO= to run a part
"""
import json, os, shutil, subprocess, sys
app, scratch, tests, plan, old = sys.argv[1:6]
mode = sys.argv[6] if len(sys.argv) > 6 else 'node'; words = [w.lower() for w in sys.argv[7:]]
PS, MG = 'js/planshape.js', 'js/merge.js'

# (what the fault is, the file, the text as it is, the text as the fault has it, words of the line that must fail)
NODE = [
  ('a hold rule weakened: an id twice is let through', PS, "if (!isObj(x) || !usable(x.id) || seen.has(x.id)) return null;", "if (!isObj(x) || !usable(x.id)) return null;", 'a planting’s id twice is held'),
  ('a hold rule weakened: seed lots are no longer held to their ids', PS, "['seedInventory.lots', 'seed lots', inv ? inv.lots : undefined], ", "", 'a seed lot’s id twice is held'),
  ('the check skipped at the join', MG, "return Shape ? Shape.why(plan) : 'cannot be checked (js/planshape.js is not loaded)';", "return '';", 'the join refuses a plan with a planting’s id twice'),
  ('a promise of no number of weeks is let by without a word', PS, "Number.isInteger(n) && n >= 0 && n <= 53)", "true)", 'no number of weeks is noted'),
  ('a note holds the plan', PS, "const out = [], note = (where, what) => out.push({ level: 'note', where, what });", "const out = [], note = (where, what) => out.push({ level: 'hold', where, what });", 'a planting in a bed that is not there: noted, nothing held'),
  ('without js/planshape.js the join joins anyway', MG, " : 'cannot be checked (js/planshape.js is not loaded)';", " : '';", 'the join without js/planshape.js refuses every join'),
  ('the join no longer counts what it notes', MG, "    if (Shape) Shape.record('join', Shape.notes(r.plan));\n", "", 'the join: a planting in a bed that is not there is joined, with a note'),
  # part B (#187, with #220)
  ('a name that is an object is let through', PS, "      if (bad) out.push({ level: 'hold'", "      if (false) out.push({ level: 'hold'", 'a garden’s name that is an object is held'),
  ('the text rule reaches a key the plan’s shape does not type as text', PS, "plantings: ['note'], crops:", "plantings: ['note', 'name'], crops:", 'only where tests/plan_shape.cjs types that key as text'),
  ('a javascript: page address is no longer noted', PS, "given(v.url) && !webPage(v.url)) note(", "given(v.url) && false) note(", 'a variety’s page address that is javascript:'),
  ('a traced ground whose sides cross is no longer noted', PS, "geo ? geo.outlineFault(line) : ''", "''", 'whose sides cross'),
  ('the seed tables link any address with a host again', 'js/seedlib.js', "return /^https?:$/.test(u.protocol) ? u.hostname", "return true ? u.hostname", 'the seed tables link a variety’s page only'),
  ('the gate lets a held plan open', PS, "return { ok: !held.length, why:", "return { ok: true, why:", 'the gate: a held plan may not open'),
  ('plantings waiting to be placed are no longer held by the text rule', PS, "of [...lists, ...WAITING.map(", "of [...lists, ...[].map(", 'a planting waiting to be placed is held to a planting'),
  ('seed lots are no longer held by the text rule', PS, "'seedInventory.lots': ['name', 'note', 'supplier', 'unit', 'lotNumber', 'storageNote']", "'seedInventory.lots': []", 'only where tests/plan_shape.cjs types that key as text'),
  ('feed injectors with duplicate or missing ids are let through', PS, "      if (!idsOf(list)) {\n        out.push({ level: 'hold', where, what: 'has feed injectors that are not records with ids, each id once' });\n        continue;\n      }", "      if (false) {\n        out.push({ level: 'hold', where, what: 'has feed injectors that are not records with ids, each id once' });\n        continue;\n      }", 'feedInjectors with duplicate ids, missing ids, or non-text name are held'),
  ('a feed injector whose name is an object is let through', PS, "      if (badInj) {\n        out.push({ level: 'hold', where: `${where}.${usable(badInj.id) ? badInj.id : list.indexOf(badInj)}.name`, what: 'has feed injectors with a name or a note that is not text' });\n      }", "      if (false) {\n        out.push({ level: 'hold', where: `${where}.${usable(badInj.id) ? badInj.id : list.indexOf(badInj)}.name`, what: 'has feed injectors with a name or a note that is not text' });\n      }", 'feedInjectors with duplicate ids, missing ids, or non-text name are held'),
  ('a feed injector strength outside 0 to 10 goes unnoted', PS, "        if (badStrength) {\n          note(at + '.strength', `an injector strength outside 0 to 10 mS/cm (${inj.strength})`);\n        }", "        if (false) {\n          note(at + '.strength', `an injector strength outside 0 to 10 mS/cm (${inj.strength})`);\n        }", 'feedInjectors out-of-range strength'),
  ('lab reports with duplicate or missing ids are let through', PS, "      if (!idsOf(list)) {\n        out.push({ level: 'hold', where, what: 'has lab reports that are not records with ids, each id once' });\n        continue;\n      }", "      if (false) {\n        out.push({ level: 'hold', where, what: 'has lab reports that are not records with ids, each id once' });\n        continue;\n      }", 'labReports with duplicate or missing ids or non-text sampleName are held'),
  ('a lab report whose sampleName is an object is let through', PS, "      if (badLab) {\n        out.push({ level: 'hold', where: `${where}.${usable(badLab.id) ? badLab.id : list.indexOf(badLab)}.${badLabKey(badLab)}`, what: 'has lab reports with a name or a note that is not text' });\n      }", "      if (false) {\n        out.push({ level: 'hold', where: `${where}.${usable(badLab.id) ? badLab.id : list.indexOf(badLab)}.${badLabKey(badLab)}`, what: 'has lab reports with a name or a note that is not text' });\n      }", 'labReports with duplicate or missing ids or non-text sampleName are held'),
  ('out-of-range lab figures go unnoted', PS, "          if (typeof val !== 'number' || (Number.isFinite(val) && (val < min || val > max))) {\n            note(`${at}.${key}`, `a lab ${label} (${val})`);\n          }", "          if (false) {\n            note(`${at}.${key}`, `a lab ${label} (${val})`);\n          }", 'labReports out-of-range figures'),
  ('a lab report whose date is an object is let through', PS, "      const badLabKey = r => ['sampleName', 'labNumber', 'date'].find(k => r[k] !== null && typeof r[k] === 'object');", "      const badLabKey = r => ['sampleName', 'labNumber'].find(k => r[k] !== null && typeof r[k] === 'object');", 'labReports with duplicate or missing ids or non-text sampleName are held'),
  ('fertility checks with duplicate or missing ids are let through', PS, "      if (!idsOf(list)) {\n        out.push({ level: 'hold', where, what: 'has fertility checks that are not records with ids, each id once' });\n        continue;\n      }", "      if (false) {\n        out.push({ level: 'hold', where, what: 'has fertility checks that are not records with ids, each id once' });\n        continue;\n      }", 'fertilityChecks with duplicate or missing ids or non-text fields and non-map cropTargets are held'),
  ('a crop target whose label is an object is let through', PS, "      const badTargetKey = t => ['id', 'label', 'cropId', 'method', 'judgedBy', 'source'].find(k => t[k] !== null && typeof t[k] === 'object');", "      const badTargetKey = t => ['id', 'cropId', 'method', 'judgedBy', 'source'].find(k => t[k] !== null && typeof t[k] === 'object');", 'fertilityChecks with duplicate or missing ids or non-text fields and non-map cropTargets are held'),
  ('crop target reversed or out-of-range root zone EC goes unnoted', PS, "        for (const [k, label] of [['feedMin', 'feed EC floor'], ['feedMax', 'feed EC ceiling'], ['rootMin', 'root zone EC floor'], ['rootMax', 'root zone EC ceiling']]) {", "        for (const [k, label] of [['feedMin', 'feed EC floor'], ['feedMax', 'feed EC ceiling']]) {", 'cropTargets and fertilityChecks out-of-range figures, reversed bounds'),
  # #402: DOM element builder safety, sales/saleItems guard, and extended text guards
  ('LRFUI.build lets innerHTML through again', 'js/ui.js', "      if (BAD_PROP.has(low)) continue;", "      if (false) continue;", 'LRFUI.h and LRFUI.s block HTML sink props'),
  ('LRFUI.build sets string on* attributes again', 'js/ui.js', "      if (low.startsWith('on')) {\n        if (typeof value === 'function') el.addEventListener(low.slice(2), value);\n        continue;\n      }", "      if (low.startsWith('on') && typeof value === 'function') {\n        el.addEventListener(low.slice(2), value);\n        continue;\n      }", 'LRFUI.h and LRFUI.s block HTML sink props'),
  ('LRFUI.build lets javascript: and svg data: URLs through again', 'js/ui.js', "      if (URL_ATTR.has(low) && !safeUrl(value)) continue;", "      if (false) continue;", 'LRFUI.h and LRFUI.s block HTML sink props'),
  ('sales with duplicate or missing ids are let through', PS, "      if (!idsOf(list)) {\n        out.push({ level: 'hold', where, what: 'has sales that are not records with ids, each id once' });\n        continue;\n      }", "      if (false) {\n        out.push({ level: 'hold', where, what: 'has sales that are not records with ids, each id once' });\n        continue;\n      }", 'sales and saleItems with duplicate or missing ids'),
  ('saleItems with duplicate or missing ids are let through', PS, "      if (!idsOf(list)) {\n        out.push({ level: 'hold', where, what: 'has sale items that are not records with ids, each id once' });\n        continue;\n      }", "      if (false) {\n        out.push({ level: 'hold', where, what: 'has sale items that are not records with ids, each id once' });\n        continue;\n      }", 'sales and saleItems with duplicate or missing ids'),
  ('sales bad date, crop, amount or price go unnoted', PS, "        if (!r.gone && given(r.cropId) && !crops.has(r.cropId)) {\n          note(`${at}.cropId`, `a sale names a crop that is not there (${r.cropId})`);\n        }", "        if (false) {\n          note(`${at}.cropId`, `a sale names a crop that is not there (${r.cropId})`);\n        }", 'sales with bad date, negative amount or price, or unknown crop are noted'),
  ('liveTrayPlans row name object is let through', PS, "          const badRow = tp.rows.find(r => isObj(r) && isNonTextObj(r.name));", "          const badRow = null;", 'non-text objects in settings.farm, buyFrom, nursery, liveTrayPlans'),
  # #1387: how a garden stands on the Map
  ('a place on the Map outside its bounds is taken as it is', PS, "if (typeof value === 'number' && value >= lo && value <= hi) on[part] = value;", "if (value !== '') on[part] = value;", 'whose long is 39: noted, left out'),
  ('one wrong part loses the whole place on the Map', PS, "return { on: Object.keys(on).length ? on : null, wrong };", "return { on: wrong.length ? null : on, wrong };", 'whose name is'),
  # #450: bed growing media
  ('a bed growing medium that is an object is let through', PS, "      const badMedia = plan.beds.find(x => isObj(x) && isNonTextObj(x.media));", "      const badMedia = null;", 'a bed growing medium that is an object or list is held'),
  ('an unknown bed growing medium goes unnoted', PS, "      if (given(b.media) && !(typeof b.media === 'number' && !Number.isFinite(b.media)) && !BED_MEDIA.includes(b.media)) {", "      if (false) {", 'unknown bed growing medium is noted'),
]
if mode == 'list': print(json.dumps({'node': len(NODE)})); sys.exit(0)

def failed_lines(out):
    i = out.rfind('{"passed"')
    if i < 0: return None
    try: return [str(x) for x in json.loads(out[i:].split('\n')[0])['failed']]
    except Exception: return None
def copy():
    work = os.path.join(scratch, 'fault'); shutil.rmtree(work, ignore_errors=True)
    shutil.copytree(os.path.join(app, 'js'), os.path.join(work, 'js'))
    shutil.copytree(os.path.join(app, 'data'), os.path.join(work, 'data'))
    os.makedirs(os.path.join(work, 'tests'), exist_ok=True)
    shutil.copy(os.path.join(tests, 'plan_guard_test.cjs'), os.path.join(work, 'tests', 'plan_guard_test.cjs'))
    shutil.copy(os.path.join(tests, 'plan_shape.cjs'), os.path.join(work, 'tests', 'plan_shape.cjs'))   # the plan's written shape, which the text rule is held to
    return work
def run(work):
    try: out = subprocess.run(['node', os.path.join(work, 'tests', 'plan_guard_test.cjs'), work, plan, old], capture_output=True, text=True, timeout=300).stdout
    except subprocess.TimeoutExpired: out = ''
    return failed_lines(out)
STOPS = ('(the test stopped',)   # a check that only stops has named no line: that is not a catch

faults = [f for f in NODE if not words or any(w in f[0].lower() for w in words)]
faults = faults[int(os.environ.get('FROM', '0')):int(os.environ.get('TO', '999'))]
caught, missed, broken, already = [], [], [], None
if faults:
    names = run(copy())
    if names is None: print('with no fault in it the check gives no report: nothing can be shown to be caught', flush=True)
    else:
        already = set(names)
        if names: print('with no fault in it the check already fails, so these lines catch nothing: ' + '; '.join(names)[:700], flush=True)
for n, (what, file, now, fault, line) in enumerate(faults):
    work = copy(); path = os.path.join(work, file); src = open(path, encoding='utf-8').read()
    if src.count(now) != 1:
        broken.append(what); print('BROKEN %d: %s -> the text to change is there %d times' % (n, what, src.count(now)), flush=True); continue
    open(path, 'w', encoding='utf-8').write(src.replace(now, fault))
    names = run(work) or []
    hit = [x for x in names if line.lower() in x.lower() and already is not None and x not in already and not x.startswith(STOPS)]
    (caught if hit else missed).append(what)
    print(('caught ' if hit else 'MISSED ') + '%d: %s -> ' % (n, what) + (hit[0][:140] if hit else 'failed lines: %s' % names[:4]), flush=True)
print(json.dumps({'mode': mode, 'faults': len(caught) + len(missed) + len(broken), 'caught': len(caught), 'missed': missed, 'broken': broken}, ensure_ascii=False))
