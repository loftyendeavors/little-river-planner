"""Deliberate faults for preview 0.40 (the look and controls, stage A: the map's look): each puts one fault into a copy of the
app folder, and a named line of look_a_test.cjs (node) or look_a_check.py (page) must fail.
usage: python3 -I mutate_look.py <app-dir> <scratch-dir> <tests-dir> <plan.json> [node | page | list] [words…]
env: FROM=, TO= to run a part. node: seconds a fault. page: about a minute a fault. list: how many faults there are, and nothing else.
"""
import json, os, shutil, signal, subprocess, sys, time
from pathlib import Path
app, scratch, tests, plan = [Path(x) for x in sys.argv[1:5]]
mode = sys.argv[5] if len(sys.argv) > 5 else 'node'; pick = [w.lower() for w in sys.argv[6:]]
def alone(cmd, timeout, env=None, cwd=None):
    """Runs one check in a process group of its own. When it is done or out of time, that group is stopped, and so is whatever it
    started and left behind (known by a mark put in its environment): its own browsers and services, and nobody else's."""
    mark = "LRF_FAULT_RUN=%d.%d" % (os.getpid(), time.time_ns())
    p = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, cwd=cwd, env={**(env or os.environ), **dict([mark.split("=")])}, start_new_session=True)
    try: out, err = p.communicate(timeout=timeout)
    except subprocess.TimeoutExpired:
        os.killpg(p.pid, signal.SIGTERM)   # the browser's driver closes its browsers when it is asked to stop
        try: out, err = p.communicate(timeout=10)
        except subprocess.TimeoutExpired: os.killpg(p.pid, signal.SIGKILL); out, err = p.communicate()
        out += "\ntimed out"
    try: os.killpg(p.pid, signal.SIGKILL)
    except OSError: pass
    for pid in [x for x in (os.listdir("/proc") if os.path.isdir("/proc") else []) if x.isdigit()]:
        try:
            if mark.encode() in open("/proc/%s/environ" % pid, "rb").read().split(b"\0"): os.kill(int(pid), signal.SIGKILL)
        except OSError: pass
    return out, err

# (what goes wrong, file, now, with the fault in, a word of the line that must fail)
NODE = [
  ("two groups are nearly one colour", 'js/library.js', '{"id": "herbs", "name": "Herbs", "color": "#174e4f"}', '{"id": "herbs", "name": "Herbs", "color": "#9565b0"}', 'plainly different'),
  ("a group is told from the others by ordinary sight only", 'js/library.js', '{"id": "brassicas", "name": "Brassicas", "color": "#2e6548"}', '{"id": "brassicas", "name": "Brassicas", "color": "#c434b6"}', 'colour-blind'),
  ("a group is too pale for a white bed", 'js/library.js', '{"id": "micro", "name": "Microgreens", "color": "#79ceca"}', '{"id": "micro", "name": "Microgreens", "color": "#f4f1dc"}', 'stands off an empty bed'),
  ("a group is named twice", 'js/library.js', '{"id": "other", "name": "Other crops", "color": "#7c8279"}', '{"id": "herbs", "name": "Other crops", "color": "#7c8279"}', 'twelve groups'),
  ("a family is sent to a group that is not there", 'js/library.js', '"Rosaceae": "berries"}', '"Rosaceae": "fruit"}', 'every family the library sends'),
  ("a flower takes its family’s colour", 'js/engine.js', "kind === 'flower' ? 'flowers' : (look.byFamily", "(look.byFamily", 'every crop falls in a group'),
  ("every crop is one colour", 'js/engine.js', "      return colorGroup(c).color;", "      return '#8a8f7a';", 'every crop falls in a group'),
  ("a colour given to the crop itself is passed over", 'js/engine.js', "      if (c.color) return c.color;\n      return colorGroup(c).color;", "      return colorGroup(c).color;", 'given to the crop itself'),
  ("what the plan says of a crop is not heard", 'js/engine.js', "recordUnit(c), (plan.lrfNext || {}).groups)", "recordUnit(c), null)", 'what the plan says'),
  ("a crop of a family with no group takes the first group", 'js/engine.js', "(look.byFamily || {})[c.family] || 'other');", "(look.byFamily || {})[c.family] || 'nightshades');", 'family has no group'),
]
PAGE = [
  ("the selected bar has no white line", 'css/page-timeline.css', ".np-tl-bar.sel { z-index: 3; box-shadow: 0 0 0 2px #fff, 0 0 0 4px var(--np-ink); }", ".np-tl-bar.sel { z-index: 3; box-shadow: 0 0 0 4px var(--np-ink); }", 'Timeline the selected bar'),
  ("a Timeline bar is not its crop's hue", 'js/timeline.js', "--lane:${x.lane};${hueOf(x.color)}`", "--lane:${x.lane};${hueOf('#777777')}`", 'every bar on the Timeline'),
  ("small grey text is the fainter grey again", 'css/app.css', "  --muted: #586a60;", "  --muted: #66786e;", 'small grey text'),
  ("white text stands on the bright orange", 'css/app.css', '#pmic[aria-pressed="true"] { background: var(--flag-deep);', '#pmic[aria-pressed="true"] { background: var(--flag);', 'white text never stands'),
  ("the deeper orange is the bright one", 'css/app.css', "  --flag-deep: #d04510;", "  --flag-deep: #e4521b;", 'white text never stands'),
  ("the mark that opens a crop’s varieties is nearly unseen at rest", 'css/app.css', ".lib-more { border: 0; background: none; color: var(--muted);", ".lib-more { border: 0; background: none; color: var(--line);", 'mark that opens'),
  ("a letter on a tile is nearly the tile’s colour", 'css/app.css', "color: color-mix(in srgb, var(--thumb-c, var(--muted)) 50%, var(--ink)); }", "color: color-mix(in srgb, var(--thumb-c, var(--muted)) 30%, var(--raised)); }", 'letter that stands off'),
]
if mode == 'list': print(json.dumps({'node': len(NODE), 'page': len(PAGE)})); sys.exit(0)
def copy():
    dst = scratch / 'fault'
    if dst.exists(): shutil.rmtree(dst)
    shutil.copytree(app, dst); return dst
def result(out):
    i = out.rfind('{"passed"')
    try: return json.loads(out[i:]) if i >= 0 else {'failed': ['NO RESULT'], 'of': 0}
    except Exception: return {'failed': ['NO RESULT'], 'of': 0}
def run(dst):
    if mode == 'node': return result(alone(['node', str(tests / 'look_a_test.cjs'), str(dst), str(plan)], 120)[0])
    return result(alone([sys.executable, '-I', str(tests / 'look_a_check.py'), str(dst), str(scratch / 'fault-shots')], 420)[0])
def unfaulted(names, ran):
    """What the check does with no fault in it, which is looked at first. A line that fails then can catch nothing, and a check that gives no result can catch nothing at all."""
    if not ran: print('with no fault in it the check gives no result: nothing can be shown to be caught', flush=True); return None
    if names: print('with no fault in it the check already fails, so these lines catch nothing: ' + '; '.join(names)[:700], flush=True)
    return set(names)
lines = lambda got: [f if isinstance(f, str) else f.get('name', '') for f in got.get('failed', [])]
faults = NODE if mode == 'node' else PAGE
lo, hi = int(os.environ.get('FROM', 0)), int(os.environ.get('TO', len(faults)))
caught, missed, broken, tried = [], [], [], 0
chosen = lambda n, what: lo <= n < hi and (not pick or any(w in what.lower() for w in pick))
already = set()
if any(chosen(n, f[0]) for n, f in enumerate(faults)): names = lines(run(copy())); already = unfaulted([f for f in names if f != 'NO RESULT'], 'NO RESULT' not in names)
for n, (what, rel, now, was, word) in enumerate(faults):
    if not chosen(n, what): continue
    dst = copy(); tried += 1
    p = dst / rel; s = p.read_text(encoding='utf-8')
    if s.count(now) != 1: broken.append(what); print(f'BROKEN {n}: {what} -> the text to change is there {s.count(now)} times', flush=True); continue
    p.write_text(s.replace(now, was), encoding='utf-8')
    names = lines(run(dst))
    hit = [f for f in names if word.lower() in f.lower() and already is not None and f not in already]
    (caught if hit else missed).append(what)
    print(('caught ' if hit else 'MISSED ') + f'{n}: {what} -> ' + (hit[0][:110] if hit else f'failed lines: {names[:4]}'), flush=True)
print(json.dumps({'mode': mode, 'faults': tried, 'caught': len(caught), 'missed': missed, 'broken': broken}, ensure_ascii=False))
