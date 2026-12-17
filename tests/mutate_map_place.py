"""Deliberate faults for issue #596: the Map keeps its day, zoom/place and picked bed when a plan of the same farm
and year arrives by sync, clears a removed bed selection, and still resets for backups, snapshots, new plans, other
years, or other farms. Each fault is put into a copy of the app folder, and a named line of map_place_check.py must fail.

usage: python3 -I mutate_map_place.py <app-dir> <repo-dir> <scratch-dir> <tests-dir> [page | list] [words...]
"""
import json
import os
import shutil
import signal
import subprocess
import sys
import time
from pathlib import Path

app, repo, scratch, tests = [Path(x).resolve() for x in sys.argv[1:5]]
mode = sys.argv[5] if len(sys.argv) > 5 else 'page'
words = [w.lower() for w in sys.argv[6:]]


def alone(cmd, timeout, env=None, cwd=None):
    """Runs one check in a process group of its own so stray browsers/services cannot outlive it."""
    mark = 'LRF_FAULT_RUN=%d.%d' % (os.getpid(), time.time_ns())
    p = subprocess.Popen(
        cmd,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
        cwd=cwd,
        env={**(env or os.environ), **dict([mark.split('=')])},
        start_new_session=True,
    )
    try:
        out, err = p.communicate(timeout=timeout)
    except subprocess.TimeoutExpired:
        os.killpg(p.pid, signal.SIGTERM)
        try:
            out, err = p.communicate(timeout=10)
        except subprocess.TimeoutExpired:
            os.killpg(p.pid, signal.SIGKILL)
            out, err = p.communicate()
        out += '\ntimed out'
    try:
        os.killpg(p.pid, signal.SIGKILL)
    except OSError:
        pass
    for pid in [x for x in (os.listdir('/proc') if os.path.isdir('/proc') else []) if x.isdigit()]:
        try:
            if mark.encode() in open('/proc/%s/environ' % pid, 'rb').read().split(b'\0'):
                os.kill(int(pid), signal.SIGKILL)
        except OSError:
            pass
    return out, err


AS = 'js/appsave.js'
PAGE = [
    (
        'cloud sync resets the Map day to defaultDate',
        AS,
        'if (!keepDate) state.date = defaultDate();',
        'state.date = defaultDate();',
        'taking the cloud plan keeps the Map day',
    ),
    (
        'cloud sync refits the Map to the whole farm',
        AS,
        'if (!keepPlace) root.LRFMap.fit(true);',
        'root.LRFMap.fit(true);',
        'taking the cloud plan keeps the Map zoom and place',
    ),
    (
        'cloud sync clears the picked bed even when it still exists',
        AS,
        '      if (!keepPlace) {\n        state.sel = null;\n        delete document.body.dataset.sel;\n      }',
        '      state.sel = null;\n      delete document.body.dataset.sel;',
        'taking the cloud plan keeps the picked bed',
    ),
    (
        'cloud sync leaves a removed bed selected',
        AS,
        'const selGone = keepPlace && selectionGone();',
        'const selGone = false;',
        'taking the cloud plan keeps the Map day and zoom when the picked bed is removed',
    ),
    (
        'record-by-record join leaves a removed bed selected',
        AS,
        '        const selGone = selectionGone();',
        '        const selGone = false;',
        'record-by-record join keeps the Map day and zoom when the picked bed is removed',
    ),
    (
        'opening a backup or snapshot keeps the Map day and zoom instead of resetting',
        AS,
        "const keepPlace = extra.entry === 'cloud' && replacing && !wasUnreadable && sameFarmAndYear(was, core);",
        'const keepPlace = replacing && !wasUnreadable && sameFarmAndYear(was, core);',
        'opening a backup file still resets the Map',
    ),
    (
        'a cloud plan of another year keeps the previous year day and zoom',
        AS,
        'if (yearOf(was) !== yearOf(core)) return false;',
        'if (false && yearOf(was) !== yearOf(core)) return false;',
        'a cloud plan of another year opens on that year usual day',
    ),
    (
        'a cloud plan of another farm keeps the old farm day and zoom',
        AS,
        'if (farmOf(was) !== farmOf(core)) return false;',
        'if (false && farmOf(was) !== farmOf(core)) return false;',
        'a cloud plan of another farm opens on its usual day',
    ),
    (
        'a cloud plan with disjoint beds keeps the old farm zoom',
        AS,
        'return (core.beds || []).some(b => b && had.has(b.id));',
        'return true;',
        'a cloud plan with disjoint beds opens on its usual day',
    ),
]

if mode == 'list':
    print(json.dumps({'page': len(PAGE)}))
    sys.exit(0)

faults = PAGE
if words:
    faults = [f for f in faults if any(w in f[0].lower() for w in words)]
faults = faults[int(os.environ.get('FROM', '0')):int(os.environ.get('TO', '999'))]


def parse_failed(out):
    idx = out.rfind('{"passed"')
    if idx < 0:
        return None
    try:
        d = json.loads(out[idx:])
        return [x['name'] if isinstance(x, dict) else str(x) for x in d['failed']]
    except Exception:
        return None


copy = scratch / 'mutant-map-place'
caught, missed, broken = [], [], []
already = None
for name, rel, was, new, must in ([(None, None, None, None, None)] if faults else []) + faults:
    if copy.exists():
        shutil.rmtree(copy)
    shutil.copytree(app, copy, ignore=shutil.ignore_patterns('dev'))
    if name is not None:
        f = copy / rel
        s = f.read_text(encoding='utf-8')
        if s.count(was) != 1 or was == new:
            broken.append((name, s.count(was)))
            print(f'BROKEN {name} :: text found {s.count(was)} times', flush=True)
            continue
        f.write_text(s.replace(was, new), encoding='utf-8')
    out, _ = alone([sys.executable, '-I', str(tests / 'map_place_check.py'), str(copy), str(scratch / 'mutant-map-place-shots'), str(repo)], 300)
    names = parse_failed(out)
    if name is None:
        if names is None:
            print('with no fault in it the check gives no result: nothing can be shown to be caught', flush=True)
            already = None
        else:
            if names:
                print('with no fault in it the check already fails: ' + '; '.join(names)[:700], flush=True)
            already = set(names)
        continue
    if names is None or already is None:
        missed.append(name)
        print(f'MISSED {name} :: no result: {out[-250:].replace(chr(10), " ")}', flush=True)
        continue
    fresh = [n for n in names if n not in already]
    hit = [n for n in fresh if must.lower() in n.lower()]
    if hit:
        caught.append(name)
        print(f'caught {name} :: {hit[0]}', flush=True)
    else:
        missed.append(name)
        print(f'MISSED {name} :: expected "{must}", failed: {fresh[:3]}', flush=True)

print(json.dumps({'mode': mode, 'faults': len(faults), 'caught': len(caught), 'missed': missed, 'broken': [b[0] for b in broken]}))
