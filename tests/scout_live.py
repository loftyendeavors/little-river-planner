"""The half of Scout's test questions that needs the live AI (tests/scout/README.md, "With the AI").

The AI is reached only from the planner's own page, signed in as the owner, so its turns are run there (tests/scout/live.js).
The look-ups it asks for are read here, on the made-up farm, by the planner's own code, so the owner's plan is never used.

  python3 -I tests/scout_live.py <app folder> start  turns.json              the first turn of every question that needs the AI
  python3 -I tests/scout_live.py <app folder> next   turns.json got.json     reads what the AI asked for; writes the next turn
  python3 -I tests/scout_live.py <app folder> score  turns.json              judges the answers gathered so far

got.json is what live.js gave back: {"<id>": {"look": {...}} or {"answer": "...", "topic": "..."} or {"status": 502}}."""
import datetime
import functools
import http.server
import json
import os
import pathlib
import re
import sys
import threading
from playwright.sync_api import sync_playwright

here = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(here / "scout"))
import service  # noqa: E402

app, step, turns_file = sys.argv[1:4]


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=app))
threading.Thread(target=server.serve_forever, daemon=True).start()
seen = re.search(r'SEEN = """(.*?)"""', (here / "scout_check.py").read_text(encoding="utf-8"), re.S).group(1)
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
    page = browser.new_page(viewport={"width": 1440, "height": 840}, timezone_id="America/New_York")
    page.clock.set_fixed_time(datetime.datetime(2027, 6, 27, 16, tzinfo=datetime.timezone.utc))
    service.stand_in(page)   # the houses, the weather, the picks and the water the made-up farm lacks
    page.goto(f"http://127.0.0.1:{server.server_port}/index.html")
    page.wait_for_function("window.LRFApp?.state.ready")
    page.evaluate("LRFApp.setDate(LRFEngine.s2d('2027-06-27'))")
    service.set_up(page)
    page.evaluate("LRFApp.loadInventory()")
    page.wait_for_function("!document.getElementById('settleBadge').hidden")
    page.add_script_tag(path=str(here / "scout" / "questions.js"))
    questions = page.evaluate(seen)
    if step == "start":
        turns = {q["id"]: {"text": q["ask"], **q["beside"], "today": "2027-06-27", "reads": [], "steering": True} for q in questions if q["by"] == "ai"}
    else:
        turns = json.loads(pathlib.Path(turns_file).read_text(encoding="utf-8"))
    if step == "next":
        got = json.loads(pathlib.Path(sys.argv[4]).read_text(encoding="utf-8"))
        for name, reply in got.items():
            turn = turns[name]
            if "look" in reply and not turn.get("last"):
                turn["ms"] = turn.get("ms", 0) + reply.get("ms", 0)
                record = page.evaluate("look => LRFScoutReads.read(look)", reply["look"])
                if record in turn["reads"]:
                    turn["last"] = True
                else:
                    turn["reads"].append(record)
                if len(turn["reads"]) >= 3:
                    turn["last"] = True
            else:
                turn["answer"] = reply.get("answer", "")
                turn["held"] = reply.get("held")
                turn["ms"] = turn.get("ms", 0) + reply.get("ms", 0)
                turn["model"] = reply.get("model", "")
                turn["status"] = f'{reply.get("status", 200)} {reply.get("why") or ""}'.strip()
    if step in ("start", "next"):
        pathlib.Path(turns_file).write_text(json.dumps(turns, ensure_ascii=False, indent=1), encoding="utf-8")
        waiting = {k: {x: t[x] for x in ("text", "before", "open", "today", "reads", "last", "steering") if x in t} for k, t in turns.items() if "answer" not in t}
        print(json.dumps(waiting, ensure_ascii=False))
    else:
        right = 0
        done = {k: t for k, t in turns.items() if "answer" in t}
        for name, turn in done.items():
            result = page.evaluate("([id, s]) => LRFScoutQuestions.judge(LRFScoutQuestions.list.find(q => q.id === id), s, facts)",
                                   [name, {"text": turn["answer"], "confirm": False, "saved": False, "records": turn["reads"], "asked": " ".join([turn["text"], *turn.get("before", []), turn.get("open", ""), turn["today"]])}])
            right += result["ok"]
            print(("ok   " if result["ok"] else "FAIL ") + " > ".join([*turn.get("before", []), turn["text"]]) + "\n       " + (turn["answer"] or f"(no answer, {turn['status']})") +
                  (f"\n       held back for {turn['held']}" if turn.get("held") else "") + f"\n       {turn.get('model', '')} {turn.get('ms', 0) / 1000:.1f} s" +
                  "\n       read: " + (", ".join(r["kind"] + " " + r["asked"] for r in turn["reads"]) or "nothing") + ("" if result["ok"] else "\n       -> " + "; ".join(result["why"])))
        times = sorted(t.get("ms", 0) / 1000 for t in done.values())
        print(json.dumps({"passed": right, "of": len(done), "not asked": len(turns) - len(done), "seconds, middle and longest": [times[len(times) // 2], times[-1]] if times else []}))
    browser.close()
server.shutdown()
