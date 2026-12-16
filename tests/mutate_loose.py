"""Deliberate faults for Loose ends, the one list for what needs the grower (DESIGN.md, rule 4): each is put into a copy of the app
folder, and a line of loose_check.py that passed with no fault in it must fail.
usage: python3 -I mutate_loose.py <app> <scratch> <tests-dir> [page | list] [words…]     env FROM=, TO= to run a part
page: against loose_check.py (about half a minute a fault).
list: how many faults there are, and nothing else.
"""
import json, os, shutil, signal, subprocess, sys, time
from pathlib import Path
app, scratch, tests = [Path(x).resolve() for x in sys.argv[1:4]]
mode = sys.argv[4] if len(sys.argv) > 4 else "page"; words = [w.lower() for w in sys.argv[5:]]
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
PN, AS, SE, CSS = "js/panels.js", "js/assume.js", "js/seeds.js", "css/app.css"
LISTEN = "    document.addEventListener('pointerdown', looseAway, true); document.addEventListener('keydown', looseKey, true);\n  }\n  function drawSettle"
PAGE = [
 ("what can wait is counted with what needs the grower", PN, "n + (r.kind === 'needs' ? r.n : 0)", "n + r.n"),
 ("the count is in ink, not in orange", CSS, "color: #fff; background: var(--flag-deep); border-radius: var(--corner-pill); padding: 0 var(--space-8); min-width: 20px;", "color: #fff; background: var(--ink); border-radius: var(--corner-pill); padding: 0 var(--space-8); min-width: 20px;"),
 ("what can wait is listed first", PN, "KINDS = [['needs', 'Needs you'], ['minute', 'When you have a minute']];", "KINDS = [['minute', 'When you have a minute'], ['needs', 'Needs you']];"),
 ("ground booked twice is listed with what can wait", PN, "{ key: 'ground', kind: 'needs',", "{ key: 'ground', kind: 'minute',"),
 ("Escape leaves the list open", PN, "if (e.key === 'Escape' && looseBox) { const from = looseFrom; closeLoose(); if (from) from.focus(); }", "if (e.key === 'Escape' && looseBox) { if (looseFrom) looseFrom.focus(); }"),
 ("a click elsewhere leaves the list open", PN, LISTEN, LISTEN.replace("document.addEventListener('pointerdown', looseAway, true); ", "")),
 ("the list is too narrow for its rows", CSS, "width: min(480px, calc(100vw - 24px)); overflow: auto;", "width: min(300px, calc(100vw - 24px)); overflow: auto;"),
 ("seed no row can count is listed with what can wait, and not counted", SE, "{ key: 'lots', kind: 'needs',", "{ key: 'lots', kind: 'minute',"),
 ("seed no row can count stands in the Seeds panel with nothing picked", SE, "onOrder ? h('span', h('b', num(onOrder)), ' on order') : null),\n", "onOrder ? h('span', h('b', num(onOrder)), ' on order') : null), m.unlisted.length ? unlistedBox(m) : null,\n"),
 ("seed on order is no filter of the Seeds list", SE, "['short', 'Short of seed or plant material'], ['ordered', 'On order'], ", "['short', 'Short of seed or plant material'], "),
 ("the filter for seed on order lists what is short of seed or plant material", SE, "(id === 'ordered' && rs.some(r => r.onOrder > 0))", "(id === 'ordered' && rs.some(r => r.short > 0))"),
 ("the row for supplier days opens Seeds with no filter pressed", SE, "App.setView('seeds'); ui.filter = 'open'; ui.tab = 'list'; select(null);", "App.setView('seeds'); ui.tab = 'list'; select(null);"),
 ("“See what differs…” leaves the sheet open under the review window", AS, "onclick: () => { closeDiffer(); openAudit(); } }, 'See what differs…')", "onclick: () => { openAudit(); } }, 'See what differs…')"),
 ("the sheet of what differs has two dark buttons", AS, "h('button.btn.small', { type: 'button', id: 'asTidy',", "h('button.btn.small.primary', { type: 'button', id: 'asTidy',"),
 ("the sheet of published guidance is asked for on Yield and price, where it has nothing to show", AS, "    ui.mode = 'days'; render();\n    if (!$('asHints').hidden && !guideDlg)", "    render();\n    if (!$('asHints').hidden && !guideDlg)"),
 ("the notice of what differs stands on the Assumptions page again", AS, "    document.body.append(kept);", "    $('assumeView').querySelector('.as-tools').before(h('section.as-audit', h('b', 'Plantings that differ from your list'))); document.body.append(kept);"),
 ("at the narrowest desktop width the button pushes the tabs over the year", CSS, "@media (max-width: 1340px) { .settle-badge { padding-inline: var(--space-4); gap: var(--space-4); } .settle-badge b { padding-inline: var(--space-4); } }", ""),
 ("the line of figures is gone from the Assumptions list", CSS, ".view-assume .as-head #asCount { display: block;", ".view-assume .as-head #asCount { display: none;"),
 ("the button stays in the header when nothing needs the grower", PN, "    badge.hidden = !n;\n", "    badge.hidden = !looseRows.length;\n"),
 ("the list stays open when the last thing that needed the grower is settled", PN, "      if (link && looseFrom === link && k) fillLoose();\n      else closeLoose();\n", "      if (link && looseFrom === link && k) fillLoose();\n"),
 ("with nothing that needs the grower the list can still be opened", PN, "    if (from === $('settleBadge') ? !needsYou(looseRows) : !looseRows.length) return;", "    if (!looseRows.length) return;"),
 ("yields nobody has checked are no row of Loose ends", AS, "open.crops.length ? { key: 'yields',", "false ? { key: 'yields',"),
 ("the row of yields counts yields and prices, not crops", AS, "word: plural(open.crops.length, 'crop'), n: open.crops.length, open: openUnchecked }", "word: plural(open.yields + open.prices + 1, 'crop'), n: open.crops.length, open: openUnchecked }"),
 ("the row of yields opens one crop at a time, not the list", AS, "    setMode('harvest', 'list', first);", "    setMode('harvest', 'card', first);"),
 ("the row of yields opens the list at its top, not at the first of those crops", AS, "    setMode('harvest', 'list', first);", "    setMode('harvest', 'list');"),
 ("the notice of yields nobody has checked stands above the list again", AS, "    $('asTable').hidden = harvest || start; $('ahTable').hidden = !harvest || card;", "    $('asTable').hidden = harvest || start; $('ahTable').hidden = !harvest || card; if (harvest && !card && !$('ahOpen')) $('ahTable').before(h('p.as-hints', { id: 'ahOpen' }, 'Some crops stand on a yield nobody has checked'));"),
 ("a lot whose variety is gone has no way to be removed", SE, "}, 'Remove this lot'));", "}, 'Remove this lot').firstChild);"),
 ("“Remove this lot” removes nothing", SE, "if (App.editStock(said, (lib, ctx) => SL.deleteLot(lib, u.lot.id, ctx), was)) toast(said", "if (App.editStock(said, lib => lib, was)) toast(said"),
 ("a lot removed offers no Undo", SE, "toast(said, { label: 'Undo', run: App.undo }); } }, 'Remove this lot')", "toast(said); } }, 'Remove this lot')"),
 # #256: the count is worked out when the page is at rest, once for a run of edits; the list is worked out before it opens
 ("the count is worked out inside every edit again", PN, "    if (!settleSoon) settleSoon = idle(drawSettle);\n", "    drawSettle();\n"),
 ("each edit of a run asks for a count of its own", PN, "    if (!settleSoon) settleSoon = idle(drawSettle);\n", "    idle(drawSettle);\n"),
 ("the count is never worked out at rest", PN, "    if (!settleSoon) settleSoon = idle(drawSettle);\n", "    if (!settleSoon) settleSoon = { cancel() {} };\n"),
 ("the list opens on the count from before the edit", PN, "    if (settleSoon) drawSettle();\n    if (!looseWhole) {", "    if (!looseWhole) {"),
 ("the checks are told the count is drawn while it is still to come", PN, "    if (settleSoon || settleDone !== settleAsked) return;", "    if (false) return;"),
 ("the list holds only what needs the grower when it is opened", PN, "    if (!looseWhole) {\n      looseRows = looseEnds();", "    if (false) {\n      looseRows = looseEnds();"),
 ("“Remove this lot” is underlined text, not a button", SE, "h('button.btn.small', { type: 'button', dataset: { act: 'remove' },", "h('button.link', { type: 'button', dataset: { act: 'remove' },"),
]
if mode == "list": print(json.dumps({"page": len(PAGE)})); sys.exit(0)
faults = PAGE
if words: faults = [f for f in faults if any(w in f[0].lower() for w in words)]
faults = faults[int(os.environ.get("FROM", "0")):int(os.environ.get("TO", "999"))]
def unfaulted(names, ran):
    """What the check does with no fault in it, which is looked at first. A line that fails then can catch nothing, and a check that gives no result can catch nothing at all."""
    if not ran: print("with no fault in it the check gives no result: nothing can be shown to be caught", flush=True); return None
    if names: print("with no fault in it the check already fails, so these lines catch nothing: " + "; ".join(names)[:700], flush=True)
    return set(names)
copy = scratch / "mutant-loose"; caught, missed, broken = [], [], []
for name, rel, was, new in ([(None, None, None, None)] if faults else []) + faults:
    if copy.exists(): shutil.rmtree(copy)
    shutil.copytree(app, copy, ignore=shutil.ignore_patterns("dev"))
    if name is not None:
        f = copy / rel; s = f.read_text(encoding="utf-8")
        if s.count(was) != 1 or was == new: broken.append((name, s.count(was))); print(f"BROKEN {name} :: the text to change is there {s.count(was)} times", flush=True); continue
        f.write_text(s.replace(was, new), encoding="utf-8")
    out = alone([sys.executable, "-I", str(tests / "loose_check.py"), str(copy), str(scratch / "mutant-loose-shots"), str(app.parent / "backup.zip")], 600)[0]
    try: d = json.loads(out[out.rfind('{"passed"'):]); names = [x["name"] if isinstance(x, dict) else str(x) for x in d["failed"]]; ran = True
    except Exception: names = []; ran = False; print("   no result: " + out[-300:].replace("\n", " "), flush=True)
    if name is None: already = unfaulted(names, ran); continue
    fails = len(names); names = [n for n in names if already is not None and n not in already]
    (caught if names else missed).append(name)
    print(("caught " if names else "MISSED ") + name + " :: " + ("; ".join(names[:2])[:200] if names or not fails else "(only what fails with no fault in it too)"), flush=True)
print(json.dumps({"mode": mode, "faults": len(faults), "caught": len(caught), "missed": missed, "broken": [b[0] for b in broken]}))
