"""Deliberate faults of what is told of a guest (#1927). node: put into the service and run against tools/sync_worker_test.mjs (seconds each). page: put into the app and run
against guests_check.py, or guestspage_check.py where the fault is of the Guests page (half a minute each). The line named beside a fault must fail.
usage: python3 -I mutate_guests.py <app> <repo> <scratch> <tests-dir> [node | page | list] [words…]     env FROM=, TO= to run a part
"""
import json, os, shutil, subprocess, sys
from pathlib import Path
app, repo, scratch, tests = [Path(x).resolve() for x in sys.argv[1:5]]
mode = sys.argv[5] if len(sys.argv) > 5 else "node"; words = [w.lower() for w in sys.argv[6:]]
W, G, C, P = "worker/lrf-plan-sync.js", "js/guestlog.js", "css/page-guests.css", "js/guestspage.js"
NODE = [
 ("anyone's farm is recorded", W, "const mine = GROWER.slug.test(scope.slug || '') && !!device && (await signinOwner(scope, bucket, device)).owner && (await growersRead(env)).state.people.some(p => p.farm === scope.slug);", "const mine = !!device;", "neither is the owner’s own farm"),
 ("whoever a guest lets in is recorded", W, "!!device && (await signinOwner(scope, bucket, device)).owner && (await growersRead(env))", "!!device && (await growersRead(env))", "whoever a guest lets in"),
 ("a batch sent twice counts twice", W, "    if (was.got.includes(sent.batch)) return json(200, { ok: true }, origin);\n", "", "sent twice counts once"),
 ("two devices at once write over each other", W, "if (await signinPut(env.PLAN, key, { ...guestTake(was, sent.events, now), got: [...was.got, sent.batch].slice(-GUEST.batches) }, etag))", "if ((await env.PLAN.put(key, JSON.stringify({ ...guestTake(was, sent.events, now), got: [...was.got, sent.batch].slice(-GUEST.batches) }))) || etag)", "at once lose nothing"),
 ("any words pass for a page", W, "word = v => (typeof v === 'string' && /^[a-z]{2,20}$/.test(v) ? v : '')", "word = v => (typeof v === 'string' ? v : '')", "nothing else is taken"),
 ("any step is taken", W, "one.k === 'step' && GUEST.steps.includes(v)", "one.k === 'step' && v", "nothing else is taken"),
 ("a question is kept whole, however long", W, "text: text(one.v, GUEST.ask)", "text: one.v", "nothing else is taken"),
 ("errors are kept without end", W, "text: text(one.v, GUEST.error) }].slice(-GUEST.keep);", "text: text(one.v, GUEST.error) }];", "nothing else is taken"),
 ("a long batch is taken in part", W, " || sent.events.length > GUEST.most", "", "refused whole"),
 ("an error goes on ending the visit", W, "    log.stopped = false;   // they went on after it\n", "", "until the guest opens another page"),
 ("a question takes the error back", W, "      log.asks = [...log.asks, { at, page, text: text(one.v, GUEST.ask) }].slice(-GUEST.keep);\n      continue;", "      log.asks = [...log.asks, { at, page, text: text(one.v, GUEST.ask) }].slice(-GUEST.keep);", "until the guest opens another page"),
 ("any day is taken", W, " && Math.abs(Date.parse(one.v) / 1000 - at) < 2 * 86400", "", "no day far from now"),
 ("a day is counted each time it comes", W, "[...new Set([...(log.days || []), one.v])]", "[...(log.days || []), one.v]", "no day far from now"),
 ("a guest reads the record", W, "return json(200, { guest: mine, ...(mine", "return json(200, { guest: mine, log: await guestSaid(env, scope.slug), ...(mine", "a guest reads nobody"),
]
PAGE = [
 ("a menu opened low goes under the strip", "js/ui.js", "return root.innerHeight - (strip ? strip.offsetHeight : 0);", "return root.innerHeight;", "a menu opened low"),
 ("the same words sent again count twice", G, "send(words.batch, ", "send(App.uid(), ", "though the first answer was lost"),
 ("what the service could not take is dropped", G, " && !(error.detail && error.detail.status >= 500)", "", "could not take them at first"),
 ("what happened during a pause is dropped", G, " && error.kind !== 'paused'", "", "while the farm was paused"),
 ("an error is told each time it comes", G, "    if (text === wrong) return;\n", "", "over and over is told once"),
 ("the strip lies over the page", C, " height: calc(100% - var(--np-guest));", "", "room of its own"),
 ("what stands fixed goes under the strip", C, " transform: translateZ(0); }\n.np-guest-strip", " }\n.np-guest-strip", "room of its own"),
 ("an error is told with what it quotes", G, ".replace(/“.*”|\".*\"|`.*`/g, '…')", "", "without what it quotes"),
 ("time goes on with nobody there", G, "if (setup() && Date.now() - touched < IDLE)", "if (setup())", "nobody at it"),
 ("words are lost when they can't be sent", G, "      go.disabled = true;\n", "      go.disabled = true;\n      typed = '';\n", "still in the box"),
 ("every farm is told of, and has the strip", G, "    if (!FARM.test(url || '') || out) {\n      if (guest) be(null);\n      return;\n    }\n", "    if (url) {\n      be({ url, by: '' });\n      return;\n    }\n", "the owner’s own planner"),
 ("the pages are not counted", G, "      add('page', page = App.state.view, '');\n", "      page = App.state.view;\n", "pages opened are counted"),
 ("the day is not told", G, "    if (today !== day) add('day', day = today, '');\n", "", "the day by the guest"),
 ("a setup left for days is not stuck", P, "const STUCK = 2 * DAY;", "const STUCK = 200 * DAY;", "is named and comes first"),
 ("an error that ended the visit is not stuck", P, "if (log.stopped && wrong) return { rank: 0,", "if (log.stopped && !wrong) return { rank: 0,", "is named and comes first"),
 ("a paused farm counts as stuck", P, "    if (row.paused) return", "    if (row.paused && !log) return", "is named and comes first"),
 ("every line is orange", P, "'data-stuck': x.stuck ? '' : null", "'data-stuck': ''", "only the stuck ones are in orange"),
 ("a question goes in as markup", P, "q ? h('q', q.text) : null", "q ? Object.assign(h('q'), { innerHTML: q.text }) : null", "shown as it was written"),
 ("a link is shut off with no question", P, "      sure = row.id;\n      draw('[data-mark=\"off\"]');\n", "      list().cancel(row.id).then(answer => {\n        take(answer);\n        draw();\n      });\n", "the check came to its end"),
 ("days long ago count as this week", P, " < 6.5).length", " < 65).length", "each line says where they stand"),
 ("every farm has the page", P, "|| /\\/f\\//.test(url)) return false;", ") return false;\n    if (/\\/f\\//.test(url)) return true;", "a guest is not offered"),
]
if mode == "list": print(json.dumps({"node": len(NODE), "page": len(PAGE)})); sys.exit(0)
faults = [f for f in (NODE if mode == "node" else PAGE) if not words or any(w in f[0].lower() for w in words)]
faults = faults[int(os.environ.get("FROM", "0")):int(os.environ.get("TO", "999"))]
copy = scratch / f"mutant-guests-{mode}-{os.environ.get('FROM', '0')}"
if copy.exists(): shutil.rmtree(copy)
if mode == "page": shutil.copytree(app, copy, ignore=shutil.ignore_patterns("dev"))
else:
    for part in ("worker", "tools", "js"): shutil.copytree(repo / part, copy / part, ignore=shutil.ignore_patterns("reader", "*.py"))
def run(file=G):
    if mode == "node":
        out = subprocess.run(["node", str(copy / "tools" / "sync_worker_test.mjs")], capture_output=True, text=True, timeout=180).stdout
        return {"failed": [l[5:] for l in out.splitlines() if l.startswith("FAIL")]} if " passed" in out else None
    out = subprocess.run([sys.executable, "-I", str(tests / ("guestspage_check.py" if file == P else "guests_check.py")), str(copy), str(repo)], capture_output=True, text=True, timeout=500)
    try: return json.loads(out.stdout.strip().splitlines()[-1])
    except Exception: return None
for base in [run()] + ([run(P)] if mode == "page" else []):
    if not base or base["failed"]: raise SystemExit("The unchanged check did not pass: " + json.dumps(base)[:400])
caught, missed, broken = [], [], []
for name, file, was, new, line in faults:
    text = (copy / file).read_text(encoding="utf-8")
    if text.count(was) != 1: broken.append(name); print("BROKEN", name, "count=", text.count(was), flush=True); continue
    (copy / file).write_text(text.replace(was, new), encoding="utf-8")
    said = run(file); found = bool(said) and any(line in f for f in said["failed"])
    (caught if found else missed).append(name); print("caught" if found else "MISSED", name, "" if found else json.dumps(said)[:500], flush=True)
    (copy / file).write_text(text, encoding="utf-8")
print(json.dumps({"set": "guests", "mode": mode, "faults": len(faults), "caught": len(caught), "missed": missed, "broken": broken}, ensure_ascii=False))
sys.exit(1 if missed or broken else 0)
