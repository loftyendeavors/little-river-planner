"""Deliberate faults of the fertilizer shelf: each is put into a copy of the app, and the line named for it has to fail.

  python3 -I mutate_fertshelf.py <app> <work> <tests> <plan.json> list | node | page [words…]

node: the bags a weight makes, the fills it holds, what to buy by which day and what is written down (fertshelf_test.cjs).
page: buying, counting, spreading and taking back on the page (fertshelf_check.py). A fault names the first words of the line that has to fail.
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
        ("a started bag is drawn full", "fertshelf.js", "+ HAIR), open = lb - full * product.bag > Math.max(HAIR, product.bag * 0.01);", "+ HAIR), open = false;", "62 lb of a 25 lb feed"),
        ("a crumb left by the sums is a started bag", "fertshelf.js", "const full = Math.floor(Math.max(0, lb) / product.bag + HAIR)", "const full = Math.floor(Math.max(0, lb) / product.bag)", "a weight that is whole bags"),
        ("seven bags stand in one row", "fertshelf.js", "front = drawn > ROW ? Math.ceil(drawn / 2) : drawn;", "front = drawn;", "from six bags on"),
        ("two kinds share a color", "fertshelf.js", "if (Object.values(out).includes(tone)) waiting.push(product);", "if (false) waiting.push(product);", "each kind has a color"),
        ("a tank topped up counts as a whole one used", "dosatrons.js", "const used = held - next.remainder;", "const used = held;", "a tank topped up"),
        ("the day a tank ran out is passed over", "dosatrons.js", "const used = out ? held :", "const used = false ? held :", "a tank marked empty"),
        ("fills are laid out on empty beds", "fertshelf.js", "const spans = beds.length ? standing(eng, beds, day, end) : [];", "const spans = beds.length ? [[day, end]] : [];", "no fill is laid out"),
        ("a fill is counted before the last one ends", "fertshelf.js", "level.state === 'full' && level.days !== null ? plus(farmDay(level.at), level.days) : day;", "day;", "the fills to come run"),
        ("the fill it can't make counts as covered", "fertshelf.js", "if (out === null && need <= lb + HAIR) covered++;", "if (out === null && need - fill.lb < lb) covered++;", "at 19.6 lb a fill"),
        ("the bags to buy are rounded down", "fertshelf.js", "Math.ceil(packs - HAIR)", "Math.floor(packs)", "with 6 fills to come"),
        ("a shelf nobody counted is an empty one", "fertshelf.js", "stock.balance === null ? 'count' :", "", "a feed with no count"),
        ("a fill of no known weight is passed over", "fertshelf.js", "|| stock.uncertain ||", "||", "a shelf below nothing"),
        ("a tank filled once gives a day", "fertshelf.js", "row.missing = 'pace';", "row.missing = '';", "a tank filled once"),
        ("a delivery saved twice counts twice", "fertshelf.js", "if (there?.reports.some(", "if (false && there?.reports.some(", "the same delivery"),
        ("a pH tank is looked up as a feed", "fertshelf.js", "id = tank.id.split(':')[0]", "id = D.feedOf(tank.id)", "a dosed pH tank stands"),
        ("acid with no dose is called spread by hand", "fertshelf.js", "undosed.length && product.id === D.ACID ? 'dose'", "false ? 'dose'", "acid whose dose waits"),
        ("water that needs no acid is called untested", "fertshelf.js", "['water', 'untested'].includes(", "['water', 'untested', 'low'].includes(", "acid whose dose waits"),
        ("a kind no recipe names is called spread by hand", "fertshelf.js", "&& !spread(product.id) ? 'recipe' : 'hand'", "&& false ? 'recipe' : 'hand'", "with no recipe a kind says so"),
    ],
    "page": [
        ("plus starts at one bag", "fertshelfview.js", "const first = delivery && x.buy || undefined;", "const first = undefined;", "One press of +"),
        ("a delivery is saved as a count", "fertshelfview.js", "S.stockRow(v.book, x.product, f.mode, {", "S.stockRow(v.book, x.product, 'count', {", "One press of +"),
        ("an entry taken back stays", "fertshelfview.js", "v.ctx.save(G.without(v.book, group), 'Taken back')", "v.ctx.save(v.book, 'Taken back')", "A count taken back"),
        ("the beds left out are lost", "fertshelfview.js", "beds: f.beds && f.beds.length < beds.length ? f.beds : [], lb: f.lb }", "beds: [], lb: f.lb }", "Pounds spread are kept"),
        ("either report keeps the first", "fertshelfview.js", "G.accept(v.book, group, q.id)", "G.accept(v.book, group, group.reports[0].id)", "Two reports of one delivery"),
        ("an entry has the time the page was drawn", "fertshelfview.js", "if (f.day === 'today') return new Date().toISOString();", "if (f.day === 'today') return (f.drawn ||= new Date().toISOString());", "Entries on a page left open"),
        ("the order keeps the fills it opened with", "fertshelfview.js", "fillsOf = tank => plan.fills[tank.id] ??", "fillsOf = tank => plan.fills[tank.id] ??=", "The order follows"),
        ("an open page writes old figures over new ones", "fertshelfview.js", "if (draft.id && JSON.stringify(before) !== draft.was) throw", "if (false) throw", "Figures put right on another device"),
        ("bags typed at one weight are saved at another", "fertshelfview.js", "else if (x && f.bags !== '' && f.per !== x.product.bag)", "else if (false)", "Bags typed before their weight"),
        ("bags typed for a kind that is gone go to the next one", "fertshelfview.js", "if (f.id && x?.id !== f.id &&", "if (false &&", "Bags typed for a kind that is gone"),
        ("a new bag weight is not saved", "fertshelfview.js", "...W.product(draft.id || App.uid(), draft) };", "...W.product(draft.id || App.uid(), { ...draft, bag: x?.product.bag ?? draft.bag }) };", "A bag weight put right"),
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
        check = copy / "tests/fertshelf_test.cjs"
        shutil.copy2(tests / check.name, check)
        command = ["node", str(check), str(copy), str(plan)]
    else:
        command = ["python3", "-I", str(tests / "fertshelf_check.py"), str(copy)]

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
