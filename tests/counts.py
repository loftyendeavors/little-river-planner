"""Puts together what every part ran, as tests/counts.json holds it: part by part, check by check, the number of lines.

    python3 -I tests/counts.py <folder of ran-<part>.json files>            prints it
    python3 -I tests/counts.py <folder of ran-<part>.json files> write      writes tests/counts.json, for the parts found there
    python3 -I tests/counts.py join <before> <here> <there>                  writes tests/counts.json joined check by check
    python3 -I tests/counts.py run <run id | latest> [write]                 the same from a run on GitHub: downloads its ran-<part> files

tests/verdict.py writes a ran-<part>.json when it is given a third argument. On GitHub every part keeps its own, and the last
job ("All checks") prints them put together and keeps the result as "counts": a build that added or took out lines copies its
checks' new numbers from there. A part that was not run keeps the counts it had.

counts.json is never typed in. A build that adds or takes out lines of a check pushes, waits for its run, then writes the file from
that run: `python3 -I tests/counts.py run latest write` (the run of this branch's last commit; needs the gh command, signed in), or
from a number of a run, or from the folder of a run's files as above. The guard is unchanged: tests/verdict.py fails a check whose
lines are not the number written down, so a file that is wrong, or left as it was, fails the next run by name.

The file is laid out for two builds made side by side: one check a line, in the order of their names, with a line left empty
between two. Two builds that change two different checks then change two different places of the file, and git puts the two
together by itself. Two builds that change the same check both write its line, and so do two that each add a check whose name
falls in the same gap: whichever merges second writes that line again from its own run.

"join" is what tools/take_main.cjs runs when main is taken into a branch: the file as it stood where the branch left main, on the
branch, and on main. A check's line is kept from the side that changed it; a check added or taken out on one side is added or
taken out. Where both sides changed the same check, each by its own lines, both are taken (the build before's number, with what
each side added or took away): the run on the two together is what says whether that is right, and the line is printed.
"""
import glob, json, os, re, sys
here = os.path.dirname(os.path.abspath(__file__))
ORDER = ['node', 'build', 'app1', 'app2', 'app3', 'app4', 'app5', 'app6', 'app7', 'new', 'off', 'site1', 'site2', 'site3', 'site4', 'site5', 'site6', 'site7', 'site8', 'site9', 'site10', 'site11', 'site12', 'screens', 'smoke1', 'smoke2']
# A pull request runs the built site as a smoke set (smoke1, smoke2) in place of site1 … site12, which main runs (#264). A full
# run has every part but one of the two sets; a check of the built site has one count at one width wherever it runs, so what one
# set ran is written to the same check in the other
SITE, SMOKE = ['site%d' % i for i in range(1, 13)], ['smoke1', 'smoke2']
def lay(counts):
    if not isinstance(counts, dict): return json.dumps(counts)
    return '{\n\n' + ',\n\n'.join('  %s: %d' % (json.dumps(k, ensure_ascii=False), counts[k]) for k in sorted(counts)) + '\n\n }'
def text_of(out):
    text = '{\n' + ',\n'.join(' %s: %s' % (json.dumps(p), lay(c)) for p, c in out.items()) + '\n}\n'
    json.loads(text)
    return text
def ordered(parts):
    return {part: parts[part] for part in ORDER + sorted(p for p in parts if p not in ORDER) if part in parts}
if len(sys.argv) > 1 and sys.argv[1] == 'join':
    def load(f):
        try: return json.load(open(f, encoding='utf-8'))
        except FileNotFoundError: return {}
    was, mine, theirs = (load(f) for f in sys.argv[2:5])
    out, both = {}, []
    for part in set(was) | set(mine) | set(theirs):
        w, m, t = (x.get(part) if isinstance(x.get(part), dict) else ({} if part in x else None) for x in (was, mine, theirs))
        if m is None and t is None: continue
        if m is None and w is not None and t == w: continue    # taken out here, unchanged there
        if t is None and w is not None and m == w: continue    # taken out there, unchanged here
        w, m, t = w or {}, m if m is not None else dict(w or {}), t if t is not None else dict(w or {})
        joined = {}
        for check in set(w) | set(m) | set(t):
            a, b, c = w.get(check), m.get(check), t.get(check)
            if b == c: v = b
            elif b == a: v = c
            elif c == a: v = b
            elif b is None or c is None: v = b if c is None else c; both.append('%s / %s' % (part, check))
            else: v = (a or 0) + (b - (a or 0)) + (c - (a or 0)); both.append('%s / %s' % (part, check))
            if v is not None: joined[check] = v
        out[part] = joined
    open(os.path.join(here, 'counts.json'), 'w', encoding='utf-8').write(text_of(ordered(out)))
    print(json.dumps({'joined': sum(len(c) for c in out.values()), 'both': sorted(both)}, ensure_ascii=False))
    sys.exit(0)
try:
    have = json.load(open(os.path.join(here, 'counts.json'), encoding='utf-8'))
except FileNotFoundError:
    have = {}
ran = {}
folder = sys.argv[1]
if sys.argv[1] == 'run':
    import subprocess, tempfile
    if len(sys.argv) < 3: sys.exit('which run? python3 -I tests/counts.py run <run id | latest> [write]')
    def gh(*a):
        r = subprocess.run(['gh', *a], capture_output=True, text=True, cwd=os.path.dirname(here))
        if r.returncode: sys.exit('gh %s: %s' % (' '.join(a[:2]), (r.stderr.strip().splitlines() or ['failed'])[-1][:300]))
        return r.stdout.strip()
    run_id = sys.argv[2]
    if run_id == 'latest':   # the newest finished run of the checks on this branch's last commit that kept what its parts ran
        sha, branch = (subprocess.run(['git', *a], check=True, capture_output=True, text=True, cwd=os.path.dirname(here)).stdout.strip() for a in (['rev-parse', 'HEAD'], ['rev-parse', '--abbrev-ref', 'HEAD']))
        runs = json.loads(gh('run', 'list', '--workflow', 'checks.yml', '--branch', branch, '--commit', sha, '--status', 'completed', '--json', 'databaseId,event,conclusion', '--limit', '20'))
        # only a run that passed and was a full one: a pull request's, a dispatched one, or a push to main. A push run of a branch is the
        # fast tier (the part node alone), a pull_request run that ended action_required has no jobs, and a failed or cancelled run may
        # have stopped a check early, whose short count would then be written down as right
        runs = [r for r in runs if r['conclusion'] == 'success' and (r['event'] in ('pull_request', 'workflow_dispatch') or (r['event'] == 'push' and branch == 'main'))]
        if not runs: sys.exit('no successful full run of the checks on %s at %s (a pull request, dispatched or main run that passed): push, and wait for it' % (branch, sha[:7]))
        run_id = str(runs[0]['databaseId']); print('using run %s (%s)' % (run_id, runs[0]['event']), file=sys.stderr)
    folder = tempfile.mkdtemp(prefix='lrf-ran-')
    gh('run', 'download', run_id, '--pattern', 'ran-*', '--dir', folder)
    # each artifact comes in a folder of its own: ran-<part>/ran-<part>.json
    for f in glob.glob(os.path.join(folder, '*', 'ran-*.json')): os.replace(f, os.path.join(folder, os.path.basename(f)))
    missing = [p for p in ORDER if not os.path.exists(os.path.join(folder, 'ran-%s.json' % p))]
    if missing and sorted(missing) not in (sorted(SITE), sorted(SMOKE)): sys.exit('run %s did not keep every part (missing: %s): it was not a full run; give the number of one that was' % (run_id, ' '.join(missing)))
    sys.argv[1:3] = [folder, *sys.argv[3:]]
LEFT_FOR_MAIN = re.compile(r' @(1480|1707)\b')   # as in verdict.py
for f in sorted(glob.glob(os.path.join(folder, 'ran-*.json'))):
    one = json.load(open(f, encoding='utf-8'))
    lean = one.pop('lean', False)
    for part, got in one.items():
        if lean and isinstance(got, dict):   # a lean run skipped these: keep what counts.json had for them
            got = {**{k: v for k, v in (have.get(part) or {}).items() if LEFT_FOR_MAIN.search(k)}, **got}
        ran[part] = got
if not ran:
    sys.exit('no ran-<part>.json in %s' % folder)
out = ordered({part: ran.get(part, have.get(part)) for part in {**have, **ran}})
for one, other in ((SMOKE, SITE), (SITE, SMOKE)):   # what the set that ran says of a check, the set that did not says too
    said = {k: v for p in one if isinstance(ran.get(p), dict) for k, v in ran[p].items()}
    for p in other:
        # and at its other widths: a check of the built site runs as many lines at every width today. One that comes to differ
        # fails main's run by name, and is written from that run
        if p not in ran and isinstance(out.get(p), dict): out[p] = {k: said.get(k, said.get(k.split(' @')[0], v)) for k, v in out[p].items()}
text = text_of(out)
if len(sys.argv) > 2 and sys.argv[2] == 'write':
    open(os.path.join(here, 'counts.json'), 'w', encoding='utf-8').write(text)
    print('tests/counts.json written: %s' % ', '.join('%s %d' % (p, sum(c.values())) for p, c in out.items() if isinstance(c, dict)))
else:
    sys.stdout.write(text)
