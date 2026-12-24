"""Put one fault at a time into the example app and require its named check to fail."""
import json, os, shutil, subprocess, sys
from pathlib import Path

app, scratch, check, old = map(Path, sys.argv[1:5])
mode, *words = sys.argv[5:]
faults = [
    ('no pre-opt-in snapshot', 'js/app.js', "if (!setting && !isSample()) {\n      const kept = await snapshot('Before setting weekly overplanting'",
     "if (false) {\n      const kept = await snapshot('Before setting weekly overplanting'",
     'failed snapshot leaves the plan and field unchanged'),
    ('require a snapshot on the temporary sample', 'js/app.js', 'if (!setting && !isSample()) {',
     'if (!setting) {', 'the temporary sample can set overplanting from blank to 10% without a snapshot'),
    ('ignore a concurrent edit', 'js/app.js', "if (state.plan !== plan) return refuse('The plan changed while its snapshot was being kept.",
     "if (false) return refuse('The plan changed while its snapshot was being kept.",
     'a concurrent edit during the snapshot is kept and the opt-in is refused'),
    ('ignore the plan default in a new draft', 'js/successions.js', 'D.margin = focus?.margin ?? App.weeklyOverplanting() ?? 0;',
     'D.margin = 0;', 'the solver targets 110 heads'),
    ('re-read the default at Choose a crop', 'js/successions.js', 'seed({ cropId: e.target.value }); render();',
     'D.margin = App.weeklyOverplanting() ?? 0; seed({ cropId: e.target.value }); render();',
     'a draft already open at Choose a crop keeps its starting 10%'),
    ('re-read the default when switching crops', 'js/successions.js', '    Object.assign(D, { cropId: id,',
     '    D.margin = App.weeklyOverplanting() ?? 0;\n    Object.assign(D, { cropId: id,',
     'switching crops in an open draft keeps its original 10%'),
    ('re-read the plan default when solving an existing draft', 'js/successions.js', 'margin: +D.margin || 0',
     'margin: App.weeklyOverplanting() ?? 0', 'a saved succession records 10% and its plantings'),
    ('omit the setting from backup and sync files', 'js/planio.js',
     "if (key !== 'lrfNext') plan[key] = value;",
     "if (key !== 'lrfNext') plan[key] = key === 'settings' ? { ...value, weeklyOverplanting: undefined } : value;",
     'a downloaded backup restores the percentage and saved run'),
    ('join a percentage by field instead of with its version', 'js/merge.js', "'settings.weeklyOverplanting', ",
     '', 'sync takes a conflicting percentage and its version together'),
]

if mode == 'list':
    print(json.dumps({'page': len(faults)}))
    sys.exit()

def run(directory):
    result = subprocess.run([sys.executable, '-I', str(check), str(directory), str(old)],
                            capture_output=True, text=True, timeout=120)
    lines = result.stdout.splitlines()
    return json.loads(lines[-1]) if lines else {'failed': [result.stderr]}

selected = [(i, fault) for i, fault in enumerate(faults) if all(word.lower() in fault[0].lower() for word in words)]
selected = selected[int(os.getenv('FROM', '0')):int(os.getenv('TO', str(len(selected))))]
base = run(app)
if base['failed']:
    print('The check fails without faults: ' + '; '.join(base['failed']), flush=True)

caught, missed, broken = [], [], []
for i, (name, file, original, fault, line) in selected:
    work = scratch / f'fault-{i}'
    shutil.rmtree(work, ignore_errors=True)
    shutil.copytree(app, work)
    source = work / file
    contents = source.read_text()
    if contents.count(original) != 1:
        print(f'BROKEN {i}: {name}', flush=True)
        broken.append(name)
        continue
    source.write_text(contents.replace(original, fault))
    result = run(work)
    if line in result['failed'] and line not in base['failed']:
        caught.append(name)
        print(f'caught {i}: {name} -> {line}', flush=True)
    else:
        missed.append(name)
        print(f'MISSED {i}: {name} -> {result["failed"]}', flush=True)

print(json.dumps({'mode': mode, 'faults': len(selected), 'caught': len(caught), 'missed': missed, 'broken': broken}))
