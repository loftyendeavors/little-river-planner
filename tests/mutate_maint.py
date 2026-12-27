"""Deliberate faults in the maintenance pass (0.20), one at a time. Each must be caught by a line of maint_check.py
that passes with no fault in it: any such line counts, and a check that stops with no line failed catches nothing
(about a minute each: the check stops at the first line that fails).
usage: python3 -I mutate_maint.py <app-dir> <scratch-dir> <maint_check.py> <plan.json> [page | list] [words…]     env FROM=, TO= to run a part
list: how many faults there are, and nothing else."""
import json, os, shutil, signal, subprocess, sys, time
app, scratch, page_check, plan = sys.argv[1:5]
rest = sys.argv[5:]; mode = rest.pop(0) if rest and rest[0] in ('page', 'list') else 'page'
only = rest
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
FAULTS = [
 ('a change is saved over a stored plan that would not open', 'js/store.js', "      if (held) { status('held'); return; }\n      if (backend === 'memory') { status('unsaved'); return; }\n      status('pending');", "      if (backend === 'memory') { status('unsaved'); return; }\n      status('pending');"),
 ('something stored that is not a plan is opened as one (the plan guard skipped at start-up)', 'js/app.js', "      if (held.length) { loadError = new Error(", "      if (false) { loadError = new Error("),
 ('without js/planshape.js start-up opens the stored plan unchecked', 'js/app.js', ": [{ level: 'hold', where: '', what: 'could not be checked' }]", ": []"),
 ('the plan guard at start-up holds only a plan with a list missing', 'js/app.js', "held = found.filter(x => x.level === 'hold');", "held = found.filter(x => x.level === 'hold' && x.what.startsWith('has no'));"),
 ('saving is not held when the stored plan cannot be opened', 'js/app.js', "      shared.store.hold();\n      state.unreadable =", "      state.unreadable ="),
 ('an empty browser does not say it holds no plan', 'js/main.js', "$('firstRun').hidden = !show; $('firstRun').classList.toggle", "$('firstRun').hidden = true; $('firstRun').classList.toggle"),
 ('the strip does not go when a plan is opened', 'js/main.js', "show = App.state.ready && (App.isSample() || !!bad);", "show = App.state.ready;"),
 ('the sample is called saved once it has been changed', 'js/appsave.js', "      if (isSample() && info.state === 'saved') text = 'Sample plan';\n", ""),
 ('a crop grown nowhere opens the Successions page with no garden', 'js/successions.js', "      gardens.find(g => g.planted) || gardens[0];", "      gardens.find(g => g.planted);"),
 ('a crop grown somewhere starts in the first garden instead of its own', 'js/successions.js', "      gardens.find(g => g.planted && g.garden.type === 'field' && g.kind === 'bed') ||\n      gardens.find(g => g.planted) || gardens[0];", "      gardens[0];"),
 ('the Successions page opens on another crop when asked for one it does not plan', 'js/successions.js', "if (asked && !plans(eng, asked, from)) {", "if (false) {"),
 ('a cover crop planting offers a succession', 'js/panels.js', "root.LRFSuccessions?.plans(eng, eng.crop(p.cropId), p) ? h('section.insp-section',", "true ? h('section.insp-section',"),
 ('a crop on a yield nobody has checked opens on a complaint', 'js/successions.js', "    if (D.by === 'amount' && focus.by !== 'amount' && (eng.harvestFor(crop.id).open || {}).yield) D.by = 'beds';\n", ""),
 ('the line on successions behind the Map\'s "?" breaks into pieces again', 'js/ui.js', "rows.map(([name, what]) => [h('dt', name), h('dd', what)])", "rows.map(([name, what]) => [h('dt', name), [what].flat().map(x => h('dd', x))])"),
 ('a folder with no plan in it stays connected', 'js/appsave.js', "      const name = f.name, broken = !!(f.conflict && f.conflict.broken);\n      await Folder.forget();", "      const name = f.name, broken = !!(f.conflict && f.conflict.broken);"),
 ('"Open my plan folder" works while a plan is open', 'js/appsave.js', "if (!isSample() && !state.unreadable) { toast('A plan is already open here. The folder’s choices are under Take a copy, on the farm’s page.'); return false; }", ""),
 ('the folder route misses a plan this browser wrote itself', 'js/appsave.js', "      try { held = await Folder.read(); } catch (_) { held = null; }\n", "      try { held = f.conflict ? await Folder.read() : null; } catch (_) { held = null; }\n"),
 ('"Save now" downloads the sample while the stored plan is unreadable', 'js/appsave.js', "      if (state.unreadable) { toast('Not saved: the plan stored in this browser could not be opened and is kept as it is. The choices are at the top of the page.'); return null; }\n", ""),
 ('a backup is loaded over the unreadable plan without asking', 'js/appsave.js', "      if (state.unreadable) {\n        const ok = await UI.confirm({ title: 'Replace what is stored here?'", "      if (state.unreadable && false) {\n        const ok = await UI.confirm({ title: 'Replace what is stored here?'"),
 ('"Carry on from the plan shown" does not ask', 'js/appsave.js', "confirmLabel: 'Replace it', danger: true });\n      if (!ok) return false;\n      shared.store.release(); state.unreadable = null;\n      shared.store.save(state.plan); emit('plan');", "confirmLabel: 'Replace it', danger: true });\n      shared.store.release(); state.unreadable = null;\n      shared.store.save(state.plan); emit('plan');"),
 ('"Carry on from the plan shown" leaves saving held', 'js/appsave.js', "      if (!ok) return false;\n      shared.store.release(); state.unreadable = null;\n      shared.store.save(state.plan); emit('plan');", "      if (!ok) return false;\n      state.unreadable = null;\n      shared.store.save(state.plan); emit('plan');"),
 ('"Download what is stored" gives the plan shown, not what is stored', 'js/appsave.js', "      const text = shared.store && shared.store.raw();\n      if (text == null)", "      const text = JSON.stringify(state.plan);\n      if (text == null)"),
 ('with a plan open the work area no longer fills the window', 'css/app.css', "body > .work { grid-row: 4; }", "body > .work { grid-row: 3; }"),
 # the plan guard at every other way a whole plan comes in (#187 part B, section 5)
 ('a loaded plan is opened without the plan guard', 'js/appsave.js', "    if (!checked.ok) { toast(`Not opened: the plan in", "    if (false) { toast(`Not opened: the plan in"),
 ('the plan guard skipped for a snapshot and the cloud’s plan', 'js/appsave.js', "const checked = guard(parsed.plan, extra.entry || 'import');", "const checked = extra.exact ? { ok: true } : guard(parsed.plan, extra.entry || 'import');"),
 ('the folder’s plan is checked as if it were a file', 'js/appsave.js', "{ entry: 'folder', image:", "{ image:"),
 ('a new plan is opened unchecked', 'js/app.js', "fresh: true, entry: 'new plan' }", "fresh: true }"),
 ('the plan the page ships is opened without the plan guard', 'js/app.js', " if (!checked.ok) throw new Error(`it ${checked.why}`); }", " }"),
 ('the newer plan the page ships is taken up without the plan guard', 'js/app.js', "    if (!checked.ok) { toast(`The newer plan was not opened", "    if (false) { toast(`The newer plan was not opened"),
 ('the plan guard finds no map geometry in the page', 'js/planshape.js', "    if (root.LRFMapGeo) return root.LRFMapGeo;", "    if (root.LRFMapGeo) return null;"),
 ('a folder plan that is not opened is taken as the folder’s all the same', 'js/appsave.js', "    if (ok) { clearTimeout(folderTimer); await Folder.accept(); }", "    clearTimeout(folderTimer); await Folder.accept();"),
 ('the farm photo fingerprint is dropped when opening a folder plan', 'js/appsave.js', "    const sha256 = data.map ? await digest(data.map.bytes) : null;\n", "    const sha256 = null;\n"),
 ('Seed links any address of a variety’s page', 'js/seedcard.js', "site = v && SL.hostOf(v.url), sup", "site = v && v.url ? 'a site' : '', sup"),
 ('the seed card links any address of a variety’s page', 'js/seedcard.js', "site = SL.hostOf(v.url)", "site = v.url ? 'a site' : ''"),
]
if mode == 'list': print(json.dumps({'page': len(FAULTS)})); sys.exit(0)
faults = [f for f in FAULTS if not only or any(word in f[0] for word in only)]
faults = faults[int(os.environ.get('FROM', '0')):int(os.environ.get('TO', '999'))]
def unfaulted(names, ran):
    """What the check does with no fault in it, which is looked at first. A line that fails then can catch nothing, and a check that gives no result can catch nothing at all."""
    if not ran: print('with no fault in it the check gives no result: nothing can be shown to be caught', flush=True); return None
    if names: print('with no fault in it the check already fails, so these lines catch nothing: ' + '; '.join(names)[:700], flush=True)
    return set(names)
caught, missed, broken = [], [], []
for name, rel, a, b in ([(None, None, None, None)] if faults else []) + faults:
    work = os.path.join(scratch, 'mutant')
    shutil.rmtree(work, ignore_errors=True); shutil.copytree(app, work)
    if name is not None:
        p = os.path.join(work, rel); s = open(p, encoding='utf-8').read()
        if s.count(a) != 1: broken.append(name); print('BROKEN ' + name + ': the text to change is there %d times' % s.count(a), flush=True); continue
        open(p, 'w', encoding='utf-8').write(s.replace(a, b))
    out, err = alone([sys.executable, '-I', page_check, work, os.path.join(scratch, 'mutant-shots'), plan], 900, env={**os.environ, 'STOP_AT_FAIL': '1'})
    try: tail = json.loads(out.strip().split('\n')[-1])
    except Exception: tail = {'failed': [], 'crash': (err or out)[-300:]}
    named = [str(n.get('name')) if isinstance(n, dict) else str(n) for n in tail.get('failed') or []]; named = [n for n in named if 'ran to its end' not in n]   # a check that only stops has named no line: that is not a catch
    if name is None: already = unfaulted(named, 'crash' not in tail); continue
    fails = len(named); named = [n for n in named if already is not None and n not in already]
    (caught if named else missed).append(name)
    print(('caught ' if named else 'MISSED ') + name + ': ' + ('; '.join(map(str, named[:2]))[:200] if named else '(only what fails with no fault in it too)' if fails else '(no line of the check failed)' if 'crash' not in tail else '(the check stopped and named no line) <<' + tail['crash'].replace(chr(10), ' ')[-200:]), flush=True)
print(json.dumps({'mode': mode, 'faults': len(faults), 'caught': len(caught), 'missed': missed, 'broken': broken}))
