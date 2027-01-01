"""Deliberate faults of the sign-in page and of People and Devices (#1796). Each is put into a copy of the app folder, or of the service, and the
line of signin_check.py named beside it must fail. "end" is the check stopping where the fault stands.
usage: python3 -I mutate_signin.py <app> <repo> <scratch> <tests-dir> [page | list] [words…]     env FROM=, TO= to run a part
"""
import json, os, shutil, subprocess, sys
from pathlib import Path
app, repo, scratch, tests = [Path(x).resolve() for x in sys.argv[1:5]]
mode = sys.argv[5] if len(sys.argv) > 5 else "page"; words = [w.lower() for w in sys.argv[6:]]
P, F, Q, S, M, W = "js/signin.js", "js/peoplepage.js", "js/qr.js", "js/sync.js", "js/main.js", "worker/lrf-plan-sync.js"
END = "came to its end"
FAULTS = [
 ("the page asks before the service takes sign-ins", P, "return (await asking()).open ? open() : null;", "return open();", END),
 ("the passphrase loses its way in", P, "    if (plain) return null;\n", "", "the passphrase still"),
 ("Google's answer to somebody else's asking is taken", P, "kept && kept.state === asked.get('state') && asked.get('code')", "asked.get('code')", "not asked for here"),
 ("the answer stays in the address", P, "    root.history.replaceState(null, '', pathname);\n", "", "leaves the address"),
 ("the mail's link opens the farm with no press", P, "} else if (came.mailed) mailed(came.mailed);", "} else if (came.mailed) { mailed(came.mailed); page.el.querySelector('[data-hook=signin-mailed]').click(); }", END),
 ("numbers that were wrong stay in the box", P, "        }, error => {\n          box.value = '';", "        }, error => {", "wrong numbers"),
 ("a device signed out from elsewhere goes on", P, "if (out()) open({ closed: true });\n      else if", "if (false) open({ closed: true });\n      else if", "closes the farm"),
 ("a closed page has a way back", P, "function open({ closed = false, back = false } = {}) {", "function open({ closed = false, back = closed } = {}) {", "no key opens it"),
 ("another farm opens over the one a closed phone holds", S, "if (cfg.out && !sameHome && host.mode() !== 'sample') throw", "if (false) throw", "is not opened over"),
 ("a signed-out device opens a practice copy", "js/putaway.js", " && !shutOut();", ";", "a practice copy"),
 ("a signed-out device saves its plan to a file", P, "      e.stopPropagation();\n      if ((e.ctrlKey", "      if ((e.ctrlKey", "the save key"),
 ("an invitation to another farm is used before the closed one is named", P, "(out() && App.syncInfo().url !== base)", "false", "before it is used"),
 ("a helper's invitation is used where a plan is held", P, "(who.kind !== 'farm' || ", "(", "is not spent"),
 ("a second window goes on after the sign-out", P, "if (told && told.out) root", "if (false) root", "in the second window"),
 ("a link pressed where the page is open is not heard", P, "if (page) meet();", "if (page) return;", "is open already"),
 ("a new farm is made with no terms", P, "else if (!TERMS.version) notYet();", "", "no terms to agree to"),
 ("a grower's link is used up with no terms to agree to", P, "    if (!TERMS.version) {\n      notYet();\n      return;\n    }\n", "", "is not used up"),
 ("the link is forgotten on the way to Google", P, "    write('localStorage', GIFT, link);\n", "", "still has the invitation"),
 ("a paused farm is said to be no farm", P, "if (paused !== undefined) {", "if (false) {", "on a new device too"),
 ("of two farms the first is opened", P, "if (farms.length > 1 || (farms.length && pass && TERMS.version)) await which(farms, pass);\n    else if", "if", "still offered it beside"),
 ("a sign-in that ran out shuts the farm away", P, "open({ back: true })", "open()", END),
 ("a sign-in that ran out is not asked for", P, "else if (ranOut()) {", "else if (false) {", "has run out"),
 ("somebody can be invited to a farm with no owner", F, "if (!got.me.id) {   //", "if (false) {   //", "knows its owner"),
 ("everybody sees who is on the farm", F, "      people ? part('People'", "      true ? part('People'", END),
 ("the square does not say which pattern was laid over it", Q, "      say(mask);\n    };\n    let best", "      say(0);\n    };\n    let best", "read as the link"),
 ("a helper's jobs wait for the owner's next look", S, "          keep({ crewSent: null });\n          await lookNow();\n", "", "the jobs are up"),
 ("the planner under the page can be reached", P, "    el.showModal();\n    /** No graphics", "    el.show();\n    /** No graphics", END),
 ("signing out leaves the farm open to this device's sign-in", S, "        if (here) await devices.out(here.id);\n", "", "signs itself out"),
 ("signing out does not wait for the last change", S, "await run('change');\n      try {", "await 0;\n      try {", "a moment before"),
 ("a paused farm can be signed out of", P, " && App.syncInfo().paused === null;", ";", "would not open"),
 ("signing out shuts the only door", P, "      if (safe) await sync().signOut();", "      if (true) await sync().signOut();", END),
 ("a farm that opened is not told whose it is", P, "    remember().then(offer);\n", "", END),
]
if mode == "list": print(json.dumps({"page": len(FAULTS)})); sys.exit(0)
faults = [f for f in FAULTS if not words or any(w in f[0].lower() for w in words)]
faults = faults[int(os.environ.get("FROM", "0")):int(os.environ.get("TO", "999"))]
copy = scratch / f"mutant-signin-{os.environ.get('FROM', '0')}"
if copy.exists(): shutil.rmtree(copy)
shutil.copytree(app, copy, ignore=shutil.ignore_patterns("dev"))
def run():
    out = subprocess.run([sys.executable, "-I", str(tests / "signin_check.py"), str(copy), str(repo)], capture_output=True, text=True, timeout=500)
    try: return json.loads(out.stdout.strip().splitlines()[-1])
    except Exception: return None
base = run()
if not base or base["failed"]: raise SystemExit("The unchanged check did not pass: " + json.dumps(base)[:400])
caught, missed, broken = [], [], []
for name, file, was, new, line in faults:
    text = (copy / file).read_text(encoding="utf-8")
    if text.count(was) != 1: broken.append(name); print("BROKEN", name, "count=", text.count(was), flush=True); continue
    (copy / file).write_text(text.replace(was, new), encoding="utf-8")
    said = run(); found = bool(said) and any(line in f for f in said["failed"])
    (caught if found else missed).append(name); print("caught" if found else "MISSED", name, "" if found else json.dumps(said)[:700], flush=True)
    (copy / file).write_text(text, encoding="utf-8")
print(json.dumps({"set": "signin", "mode": mode, "faults": len(faults), "caught": len(caught), "missed": missed, "broken": broken}, ensure_ascii=False))
sys.exit(1 if missed or broken else 0)
