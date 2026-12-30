"""Deliberate faults for counting the seed by voice: what a sentence is taken for (js/counttalk.js) and what is then written down (js/countvoice.js,
and the saving in js/seedcount.js). Each is put into a copy of the app folder, and the check must then fail.
usage: python3 -I mutate_countvoice.py <app> <scratch> <tests-dir> [node | page | list] [words…]     env FROM=, TO= to run a part
  node  against counttalk_test.cjs (under a second each)
  page  against the part of countvoice_check.py named with the fault (about ten seconds each)
"""
import json, os, shutil, subprocess, sys
from pathlib import Path
app, scratch, tests = [Path(x).resolve() for x in sys.argv[1:4]]
mode = sys.argv[4] if len(sys.argv) > 4 else "node"; words = [w.lower() for w in sys.argv[5:]]
TALK, VOICE, PAGE_JS = "js/counttalk.js", "js/countvoice.js", "js/seedcount.js"
NODE = [
 ("a word nobody knows is passed over", TALK, "        else return null;\n      }", "        else t = t.replace(/^[^ ]+/, '');\n      }"),
 ("almost empty is empty", TALK, "if (says.near) return { ...got, near: true };", "if (says.near) { t = t.slice(long).trim(); continue; }"),
 ("ounces are read as seeds", TALK, "() => ({ heavy: true })", "m => ({ number: Number((/\\d+/.exec(m[0]) || [1])[0]) })"),
 ("a year is a number of seeds", TALK, "m => ({ year: Number(m[1]) })],\n    ['seeds'", "m => ({ number: Number(m[1]) })],\n    ['seeds'"),
 ("two amounts for one packet, and the last one counts", TALK, "if (slot !== 'left' || !(got.number != null && kind === 'left')) return null;", ""),
 ("if Pink Button is Pink Button", TALK, "|| turns(name)) continue;", ") continue;"),
 ("the amount is kept from a sentence turned round", TALK, "? null : { do: 'name', ...s };", "? { do: 'name', ...s } : { do: 'name', ...s };"),
 ("of two names alike, the first is taken", TALK, "const near = top.score >= 0.999 ? all.filter(x => x.score >= 0.999) : all.filter(x => x.score > top.score - APART);", "const near = [top];"),
 ("of two suppliers, the first is taken", TALK, "return one && told.length === 1 ? { one: told[0] } : { of };", "return { one: told[0] || of[0] };"),
 ("a counted packet is meant as well as the open one", TALK, "const open = one ? rows.filter(r => !r.counted) : rows,", "const open = rows,"),
 ("a hundred and thirty is a hundred", TALK, "          n += more[0];\n", ""),
 ("more than it came with is saved unasked", TALK, "quantity > p.size * p.packs && !s.sure ?", "false ?"),
 ("the unopened packets are left out", TALK, "(full ?? 0) + (level ?? (s.all ? 1 : 0))", "level ?? (s.all ? 1 : 0)"),
 ("one full of two is all there is", TALK, "return full >= p.packs ? far(SL.packetsHold(p, full)) : { ask: 'open' };", "return far(SL.packetsHold(p, full));"),
 ("a packet that isn't entered is saved with no size", TALK, "return { ask: v.lot ? 'seeds' : 'size' };", "return { quantity: 0 };"),
 ("no year said after a year leaves the year", TALK, "if ('noYear' in now) delete old.year;", ""),
 ("a new amount is added to the old one", TALK, "for (const k of HOW) delete old[k];", ";"),
 ("an empty open packet takes the unopened ones with it", TALK, "if (page === 'open') delete now.all;", ";"),
 ("a number after another packet's name is the year she asked for", TALK, "page = other ? '' : q.page,", "page = q.page,"),
 ("a year said with half is the size of a packet", TALK, "(page === 'size' && alone && s.grams == null ?", "(page === 'size' ?"),
 ("twenty of 2025 is taken for 25 of 2020", TALK, "if (year && two(i + k) && ", "if (false && "),
 ("three quarters cut short is three seeds", TALK, "!s.seeds && n <= 3 ?", "!s.seeds && n === 1 ?"),
 ("the other supplier's packet is the one she asked about", TALK, "!rows.some(r => r.key === q.row.key)", "!all.some(r => r.key === q.row.key)"),
 ("both empty is only the open one", TALK, "    if (page === 'open' && s.them) return null; ", "    "),
 ("the sums of a part sound like the whole", TALK, "' so far' : ''", "'' : ''"),
]
PAGE = [
 ("the year said with the amount is lost", "one_record", PAGE_JS, "SL.countLot(lib, r.lot.id, { quantity, ...when }, ctx)", "SL.countLot(lib, r.lot.id, { quantity }, ctx)"),
 ("the size said of a new packet is lost", "one_record", VOICE, "Page().save(row.key, { quantity, size, year, noYear })", "Page().save(row.key, { quantity, year, noYear })"),
 ("a sentence she didn't get answers the open question", "unclear", VOICE, "    if (!h) return page === 'name' ? unknown() : miss();\n", "    if (!h) return one(on.q.row, { level: 0 });\n"),
 ("she never waits", "unclear", VOICE, "if (++on.misses < MISSES)", "if (++on.misses < 99)"),
 ("a name not on the list is asked for ever", "unclear", VOICE, "if (['name', 'maybe'].includes(on.q.page)) {", "if (false) {"),
 ("no, half counts the next packet", "put_right", VOICE, "if (h.named || !(empty || unopened)) return fix(h);", ""),
 ("a correction goes to the packet before the last", "the_packet_meant", VOICE, "amount: follows ? amount : null", "amount: amount || null"),
 ("the other supplier's packet is the same one", "the_packet_meant", VOICE, "!h.rows.some(v => v.key === last.key)", "!h.rows.some(v => v.name === last.row.name)"),
 ("no, none empties the packet before", "the_packet_meant", VOICE, "if (h.named || !(empty || unopened)) return fix(h);", "return fix(h);"),
 ("no, one full is the answer where the packet before had several", "the_packet_meant", VOICE, "on.last?.row.packet?.packs > 1;", "false;"),
 ("sorry, half goes to the last packet for ever", "the_packet_meant", VOICE, "if (h.fix && on.fresh && page", "if (h.fix && on.last && page"),
 ("another packet named takes the amount of the one before", "the_packet_meant", VOICE, "const carried = page === 'maybe' || page === 'name' || (page === 'which' && h.rows.every(r => of.some(v => v.key === r.key)));", "const carried = true;"),
 ("the size that is typed is asked again", "by_thumb", VOICE, "if (q.page === 'size' && Page().size(q.row.key)) return one(", "if (false) return one("),
 ("the number pad ends her wait", "by_thumb", VOICE, "if (held) return paused ? undefined : on.ctl.wait();", "if (held) return on.ctl.wait();"),
 ("a year missing of an older packet is asked with no name", "an_older_year", TALK, "return q.just ? fixed", "return true ? fixed"),
 ("a press while she asks for the microphone", "asked_first", VOICE, "    if (!on.ready) return;                            //", "    //"),
 ("the wrong packet keeps its count", "put_right", VOICE, "if (!takeBack() || (amount && !takeBack())) return;", ""),
 ("only the year of the wrong packet is taken back", "the_packet_meant", VOICE, "if (!takeBack() || (amount && !takeBack())) return;", "if (!takeBack()) return;"),
 ("the unopened packets are forgotten where the open one is asked again", "the_packet_meant", VOICE, "['full', 'year', 'noYear', 'size'].filter", "['year', 'noYear', 'size'].filter"),
 ("a press on another packet drops what was said of this one", "the_packet_meant", VOICE, "if (keys.includes(on.q?.row?.key)) Object.assign(", "if (keys.length) Object.assign("),
 ("a packet said again whole is refused where its year is asked", "the_packet_meant", VOICE, "(page === 'year' ? !says(h) : ", "(page === 'year' || "),
 ("a yes takes back what was pressed since", "the_packet_meant", VOICE, "    if (!on.last || App.state.undo.at(-1) !== on.last.step) {", "    if (false) {"),
 ("a no after what's short is said of the last packet", "the_packet_meant", VOICE, "  function notNow() {\n    on.fresh = false; ", "  function notNow() {\n"),
 ("Undo takes back what was changed elsewhere", "put_right", PAGE_JS, "if (step !== top() || !App.undo({ forStep: step, quiet: true })) return 'later';", "if (!App.undo({ quiet: true })) return 'later';"),
 ("she goes on asking the packet that was pressed", "by_thumb", VOICE, "    const { keys } = changed(() => {});\n", "    const keys = [];\n"),
 ("she listens over the number pad", "by_thumb", VOICE, "if (held) return paused ? undefined : on.ctl.wait();", "if (held) return;"),
 ("closing the page leaves the microphone open", "by_thumb", PAGE_JS, "Voice()?.close();", ";"),
 ("the open one is never asked", "to_the_end", VOICE, "if (!got.ask) return save(row, { ...s, size: got.size }, got.quantity);", "if (!got.ask || got.ask === 'open') return save(row, { ...s, size: got.size }, got.quantity ?? 100);"),
 ("the count never ends", "to_the_end", VOICE, "    if (open) return askRow(open);\n    end();", "    return askRow(open || rows[0]);"),
 ("a helper's phone can count", "not_for_everybody", VOICE, "can: () => !App.crew && Boolean", "can: () => Boolean"),
]
if mode == "list": print(json.dumps({"node": len(NODE), "page": len(PAGE)})); sys.exit(0)
faults = [f for f in (PAGE if mode == "page" else [(n, "", *rest) for n, *rest in NODE]) if not words or any(w in f[0].lower() for w in words)]
faults = faults[int(os.environ.get("FROM", "0")):int(os.environ.get("TO", "999"))]
copy = scratch / f"mutant-countvoice-{mode}{os.environ.get('FROM', '')}"; caught, missed, broken = [], [], []
def run(*parts):
    """The lines that fail, or None when the check gives no result."""
    cmd = ["node", str(tests / "counttalk_test.cjs"), str(copy)] if mode != "page" else ["python3", "-I", str(tests / "countvoice_check.py"), str(copy), "", *parts]
    try: out = subprocess.run(cmd, capture_output=True, text=True, timeout=200).stdout
    except subprocess.TimeoutExpired: return None
    try: return json.loads(out[out.rfind('{"passed"'):])["failed"]
    except Exception: return None
if copy.exists(): shutil.rmtree(copy)
shutil.copytree(app, copy, ignore=shutil.ignore_patterns("dev"))
base = run(*sorted({f[1] for f in faults}))
if base is None or base: raise SystemExit("The unchanged check did not pass: " + json.dumps(base)[:400])
for name, part, rel, was, new in faults:
    f = copy / rel; s = f.read_text(encoding="utf-8")
    if s.count(was) < 1 or (s.count(was) > 1 and was != "Voice()?.close();"): broken.append(name); print(f"BROKEN {name} :: the text to change is there {s.count(was)} times", flush=True); continue
    f.write_text(s.replace(was, new), encoding="utf-8"); said = run(*[p for p in [part] if p]); f.write_text(s, encoding="utf-8")
    (caught if said else missed).append(name)
    print(("caught " if said else "MISSED ") + name + " :: " + ("; ".join(said[:2])[:160] if said else "no result" if said is None else "nothing failed"), flush=True)
print(json.dumps({"mode": mode, "faults": len(faults), "caught": len(caught), "missed": missed, "broken": broken}))
