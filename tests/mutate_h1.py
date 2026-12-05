"""Deliberate faults for the H1 stand-in collector and its planner import."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

app, repo, work, tests = map(Path, sys.argv[1:5])
mode, *terms = sys.argv[5:]
faults = {
    'node': [
        ('the Hydrawise provider sends a mutation', 'worker/lrf-h1-provider.js', 'query CollectorZones {', 'mutation CollectorZones {'),
        ('the first read reaches back a year', 'worker/lrf-h1-collector.js', 'FIRST_DAYS = 30', 'FIRST_DAYS = 365'),
        ('provider event identity drops the event ID', 'worker/lrf-h1-collector.js', "JSON.stringify([String(run.controller), String(run.providerId)])", "JSON.stringify([String(run.controller)])"),
        ('a null meter becomes a zero gallon reading', 'js/waterfeed.js', 'remote.meteredGallons != null && Number.isFinite(Number(remote.meteredGallons))', 'Number.isFinite(Number(remote.meteredGallons))'),
        ('a controller event cannot link to its typed run', 'js/waterfeed.js', "return { report: r, job: matchesJob || r.id };", "return { report: r, job: r.id };"),
        ('a controller run overlapping a typed run counts again', 'js/waterfeed.js', "job !== matchesJob && (book.review?.[report.id] !== 'same' || book.accepted?.[job] === report.id) && runsOverlap(r, report)", "false"),
        ('an unfinished controller run is saved with partial minutes', 'worker/lrf-h1-collector.js', "if (!validDate(run.endedAt) || ended > +now || ended < started) return null;", "if (false) return null;"),
        ('old controller runs stay in the collector answer', 'worker/lrf-h1-collector.js', ".filter(run => run.startedAt >= cutoff).sort", ".sort"),
        ('old controller snapshots are never pruned', 'worker/lrf-h1-collector.js', "if (expired.length) await bucket.delete(expired.map(o => o.key));", "if (false) await bucket.delete(expired.map(o => o.key));"),
        ('the controller answer ignores the caller cursor', 'worker/lrf-h1-collector.js', "since && snapshot.through ? queryFrom", "false ? queryFrom"),
        ('odd controller runs are left out of review', 'js/waterfeed.js', 'group.unsettled.length || group.overlap || group.odd', 'group.unsettled.length || group.overlap'),
    ],
    'page': [
        ('the first controller import skips its snapshot', 'js/app.js', 'if (out.added && !before.controllerSnapshotAt) {', 'if (false) {'),
        ('automatic controller runs can be removed by undo or redo', 'js/app.js', "    keepControllerHistory(before, out.book);", "    state.undo.push({ label:'Controller runs read', ops:[op] });"),
        ('taking back a controller run deletes the report identity', 'js/waterview.js', "    for(const r of group.reports) voids[r.id]=true;", "    current.reports = Object.fromEntries(Object.entries(current.reports).filter(([id]) => !group.reports.some(r => r.id === id))); "),
        ('an empty daily read changes the synced plan', 'js/waterfeed.js', "    const next = { ...book };\n    if (JSON.stringify(reports)", "    const next = { ...book, controller: { lastRead: payload.lastRead } };\n    if (JSON.stringify(reports)"),
        ('the page hides the never-read state', 'js/waterfeed.js', "return 'No controller read';", "return 'Last read 0 days ago';"),
    ],
}
if mode == 'list':
    print(json.dumps({key:len(value) for key,value in faults.items()}))
    raise SystemExit
selected = [fault for fault in faults[mode] if not terms or any(term.lower() in fault[0] for term in terms)]
selected = selected[int(os.environ.get('FROM', 0)):int(os.environ.get('TO', len(selected)))]
caught, missed, broken = [], [], []
work.mkdir(parents=True, exist_ok=True)
with tempfile.TemporaryDirectory(dir=work) as temporary:
    root = Path(temporary) / 'repo'
    shutil.copytree(app, root)
    for folder in ('worker', 'tools'):
        (root / folder).mkdir(exist_ok=True)
    for name in ('lrf-h1-provider.js', 'lrf-h1-collector.js'):
        shutil.copy2(repo / 'worker' / name, root / 'worker' / name)
    shutil.copy2(repo / 'tools/h1_collector_test.mjs', root / 'tools/h1_collector_test.mjs')
    (root / 'tests').mkdir(exist_ok=True)
    for name in ('water_feed_test.cjs', 'plan_shape.cjs'):
        shutil.copy2(tests / name, root / 'tests' / name)
    def run():
        if mode == 'node':
            one = subprocess.run(['node', str(root / 'tools/h1_collector_test.mjs')], cwd=root, capture_output=True, text=True, timeout=120)
            if one.returncode: return one
            return subprocess.run(['node', str(root / 'tests/water_feed_test.cjs')], cwd=root, capture_output=True, text=True, timeout=120)
        return subprocess.run(['python3', '-I', str(tests / 'controller_check.py'), str(root)], capture_output=True, text=True, timeout=180)
    baseline = run()
    if baseline.returncode:
        raise SystemExit('The unchanged check did not pass: ' + (baseline.stderr or baseline.stdout)[-600:])
    for name, filename, before, after in selected:
        path = root / filename
        original = path.read_text()
        if original.count(before) != 1:
            broken.append(name); print('BROKEN', name, flush=True); continue
        path.write_text(original.replace(before, after))
        try: result = run()
        finally: path.write_text(original)
        if result.returncode:
            caught.append(name); print('caught', name, flush=True)
        else:
            missed.append(name); print('MISSED', name, flush=True)
print(json.dumps({'faults':len(selected),'caught':len(caught),'missed':missed,'broken':broken}))
