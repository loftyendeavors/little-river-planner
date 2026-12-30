"""Browser storage running out (#223): each fault takes out a part of the warning or of the full-browser message, and the
check must fail on its own line."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys

app, scratch, tests = map(Path, sys.argv[1:4])
faults = [
    ("page", "the warning is given at every save", "appsave.js",
     "      roomSaid = true;\n", "",
     "a plan past the mark is warned of once in a session"),
    ("page", "the warning is never given", "appsave.js",
     "      if (info.state !== 'saved' || info.backend !== 'device' || roomSaid || !(info.size > shared.store.room)) return;", "      return;",
     "a plan past the mark is warned of once in a session"),
    ("page", "the full-browser message is shown at every failed save", "appsave.js",
     "        if (fullSaid) return;\n", "",
     "the message that the browser is full is shown once"),
    ("page", "a plan opened with a whole-copy seed log is not slimmed", "app.js",
     "    const seedInventory = SL.slimLog(plan.seedInventory);", "    const seedInventory = null;",
     "a plan opened with an older, whole-copy seed log is slimmed"),
    ("page", "the save indicator does not say the browser is full", "appsave.js",
     "error: shared.store && info.detail === shared.store.full ? 'Browser full · not saved · click to retry' : 'Save failed · click to retry'", "error: 'Save failed · click to retry'",
     "a save refused for room says the browser is full"),
    ("page", "the bed card calls a change saved while saving fails", "card.js",
     "h('b', last.stored ? 'Saved' : 'Changed, not saved')", "h('b', 'Saved')",
     "with the browser full, the bed card does not call a change saved"),
    ("page", "the side panel calls a change saved while saving fails", "panels.js",
     "h('b', last.stored ? 'Saved' : 'Changed, not saved')", "h('b', 'Saved')",
     "nor does the side panel"),
    ("page", "the card is not told that saving fails or works again", "app.js",
     "        emit('stored');\n", "",
     "once a save goes through, the same line calls the change saved"),
    ("page", "a backup opened while the browser is full ends on a message without the cause", "appsave.js",
     "if (shared.store.failing === shared.store.full) {", "if (false) {",
     "a backup opened while the browser is full ends on the cause, with Backup beside it"),
    ("page", "a save that failed is counted as one", "store.js",
     "        if (count !== from) uncount(before, from);\n", "",
     "a save that failed is not counted as one"),
    ("page", "adding a photo while a plan save is pending flips the header to Saved", "appsave.js",
     "      if (st.pending) return { backend: st.backend, state: 'pending' };", "      if (false) return { backend: st.backend, state: 'pending' };",
     "adding a photo while a plan save is pending does not flip the header to Saved"),
    ("page", "adding a photo while the browser is full flips the header off Browser full", "appsave.js",
     "      if (st.failing) return { backend: st.backend, state: 'error', detail: st.failing };", "      if (false) return { backend: st.backend, state: 'error', detail: st.failing };",
     "adding a farm photo while the browser is full never flips the header to Saved"),
    ("page", "a farm photo refused for room still claims set and writes mapImage", "appwork.js",
     "        if (!kept) {\n          return { kept: false, memory: false, full, same: false, known: !!(ref && ref.sha256), shape: null };",
     "        if (false) {\n          return { kept: false, memory: false, full, same: false, known: !!(ref && ref.sha256), shape: null };",
     "a farm photo refused for room is not called set and leaves no dangling mapImage"),
    ("page", "a variety photo refused for room via addPhotos still claims added", "appwork.js",
     "          return { added: 0, notKept: count, session: 0, full: saved.full, had, strange };",
     "          return { added: count, notKept: 0, session: 0, full: false, had, strange };",
     "a variety photo refused for room via addPhotos is not called added and is not kept in memory"),
    ("page", "keepThumb refused for room stays silent and keeps the photo in memory", "appwork.js",
     "        if (!saved.ok) {\n          if (saved.memory) {\n            const merged = { ...state.keptThumbs };",
     "        if (false) {\n          if (saved.memory) {\n            const merged = { ...state.keptThumbs };",
     "keepThumb refused for room warns plainly with Backup and does not keep the photo in memory"),
    ("page", "overlapping keepThumb calls race and drop a photo", "appwork.js",
     "      const job = thumbSaveQueue.then(run, run);",
     "      const job = Promise.resolve().then(run);",
     "overlapping keepThumb calls keep both photos in memory and after reload"),
    ("page", "the stored photos are read outside the queue that writes them", "appwork.js",
     "      photosRead = queueThumbWrite(async () => {",
     "      photosRead = (run => run())(async () => {",
     "a photo added while the stored photos are still being read does not lose them"),
    ("page", "memory mode shows Saving instead of unsaved after addPhotos", "appsave.js",
     "      if (st.backend === 'memory') return { backend: 'memory', state: 'unsaved' };",
     "      if (false) return { backend: 'memory', state: 'unsaved' };",
     "in memory mode, farm and variety photos show for the session with an unsaved warning and unsaved header"),
    ("page", "saveNow while full and offline claims the plan is saved in this browser", "appsave.js",
     "          if (localSaved) {\n            toast('The cloud could not be reached. The plan is saved in this browser and is sent when there is a connection.');",
     "          if (true) {\n            toast('The cloud could not be reached. The plan is saved in this browser and is sent when there is a connection.');",
     "saveNow while full and offline warns plainly with Backup and never says saved in this browser"),
    ("page", "saveNow while full with cloud reachable hides the local browser-full failure", "appsave.js",
     "          if (localSaved) {\n            toast(`Saved to the cloud at ${clock(c.savedAt)}`);",
     "          if (true) {\n            toast(`Saved to the cloud at ${clock(c.savedAt)}`);",
     "saveNow while full with cloud reachable names that the browser has no room left and offers Backup"),
    ("page", "saveNow to a folder while full hides the local browser-full failure", "appsave.js",
     "        if (localSaved) {\n          toast(`Saved to the folder “${f.name}” at ${clock(done.savedAt)}`);",
     "        if (true) {\n          toast(`Saved to the folder “${f.name}” at ${clock(done.savedAt)}`);",
     "saveNow to a connected folder while the browser is full says the browser has no room left and offers Backup"),
    ("page", "saveNow when both folder and browser storage fail omits Not saved with Backup", "appsave.js",
     "      } else if (!localSaved) {\n        const whyFolder =",
     "      } else if (false) {\n        const whyFolder =",
     "saveNow when both folder write and browser storage fail warns Not saved with Backup"),
    ("page", "itself: the store is not told which farm this is", "app.js",
     "{ itself: save.savesItself }", "{}",
     "a farm that saves itself: a plan of 6 million characters"),
    ("page", "itself: the browser's room is spoken of all the same", "appsave.js",
     "      if (!shared.store || savesItself()) return;", "      if (!shared.store) return;",
     "a farm that saves itself: a plan of 6 million characters"),
    ("page", "itself: a practice copy does not find the plan in the database", "putaway.js",
     "  const plan = () => record('lrf-next-plan', 'plan', 'current');", "  const plan = () => Promise.resolve(null);",
     "a practice copy of a plan that size"),
    ("page", "itself: the key that can't save gives no file", "appsave.js",
     "        if (await exportBackup()) toast('This device", "        if (false) toast('This device",
     "with no room in either there is one line with one key"),
]
mode = sys.argv[4]
if mode == "list":
    print(json.dumps({"page": len(faults)}))
    sys.exit(0)
selected = [f for f in faults if f[0] == mode and all(word in f[1] for word in sys.argv[5:])]
selected = selected[int(os.environ.get("FROM", 0)):int(os.environ.get("TO", len(selected)))]


def run(target):
    process = subprocess.run([sys.executable, "-I", tests / "storage_room_check.py", target], capture_output=True, text=True, timeout=300)
    return process.returncode, process.stdout + process.stderr


report = {"faults": len(selected), "caught": 0, "missed": [], "broken": []}
code, output = run(app)
if code:
    print(output)
    report["broken"].append("the check failed without a fault")
else:
    for index, (_, name, script, old, new, expected) in enumerate(selected):
        target = scratch / str(index)
        shutil.copytree(app, target, dirs_exist_ok=True)
        file = target / "js" / script
        source = file.read_text()
        if source.count(old) != 1:
            report["broken"].append(name)
            print("BROKEN", name)
            continue
        file.write_text(source.replace(old, new, 1))
        code, output = run(target)
        missed = code == 0 or not any(line.startswith(("FAIL " + expected, expected + ":")) for line in output.splitlines())
        if missed:
            report["missed"].append(name)
            print("MISSED", name, output[-1000:])
        else:
            report["caught"] += 1
            print("caught", name)
print(json.dumps(report))
sys.exit(0 if report["caught"] == report["faults"] and not report["missed"] and not report["broken"] else 1)
