"""Deliberate faults for Tasks with Today first (late work one line that opens, a refused delay said on its row, ground booked
twice said in the record's one answer, Upcoming weeks after the week on screen): each is put into a copy of the app folder, and a
line of today_first_check.py that passed with no fault in it must fail.
usage: python3 -I mutate_today.py <app> <scratch> <tests-dir> [page | list] [words…]     env FROM=, TO= to run a part
page: against today_first_check.py (about half a minute a fault).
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
SV, CSS, APP, SLIB = "js/sowview.js", "css/app.css", "js/app.js", "js/seedlib.js"
PAGE = [
 ("what is late stands before today's work, as it did", SV, "    return [head, lateLine(id, late, stock, now), earlierLine(s.earlier)];", "    return [lateLine(id, late, stock, now), head, earlierLine(s.earlier)];"),
 ("what is late is not folded", SV, "    const open = !!ui.shown[id + ':late'];\n", "    const open = true;\n"),
 ("a second press does not fold Late", SV, "const key = half + ':late', open = !ui.shown[key];", "const key = half + ':late', open = true;"),
 ("the Late line does not say how far back it goes", SV, "      ' · ', h('span.tk-fig', 'since ', h('span.tk-wd', `${UI.DAYS[wd0.getDay()]} `), day(wd0))];", "      ];"),
 ("the Late line counts no trays", SV, "f && f.trays ? [h('span.tk-late-trays', ' · ', h('span.tk-fig', plural(f.trays, 'tray')))] : null,", "null,"),
 ("opened, Late lists the latest first", SV, "{ dataset: { hook: 'tasks-late-rows' } }, withShares(rows, stock, now))", "{ dataset: { hook: 'tasks-late-rows' } }, withShares([...rows].reverse(), stock, now))"),
 ("the Late line is not in the orange of late work", CSS, ".tk-late-btn .tk-sec-name { color: var(--tk-late); }\n", ""),
 ("Late opens or folds in both halves at once", SV, "    const open = !!ui.shown[id + ':late'];\n", "    const open = !!(ui.shown['nursery:late'] || ui.shown['field:late']);\n"),
 ("Late is folded again whenever another day is shown", SV, "    ui.day = dayIso; ui.week = week; ui.open = null; ui.said = null;\n", "    ui.day = dayIso; ui.week = week; ui.open = null; ui.said = null; ui.shown = {};\n"),
 ("a folded Late holds Mark all done", SV, "        open ? allButton(rows, true) : null),", "        allButton(rows, true)),"),
 ("with nothing due today nothing says so", SV, "      : late.length ? h('p.tk-none',", "      : late.length ? null && h('p.tk-none',"),
 ("with today's work done the quiet line says nothing is due", SV, ": 'Everything due today is done.') : 'Nothing is due today.')", ": 'Nothing is due today.') : 'Nothing is due today.')"),
 ("work due today recorded early, on another day, is not counted as done today", SV, "const all = tasks().filter(t => t.half === id && t.due === now);", "const all = tasks().filter(t => t.half === id && t.due === now && (isOpen(t) || t.on === now));"),
 ("with nothing late, work due today recorded on another day reads as nothing planned", SV, ": !whole ? null : is === 'done' || s.done.length ? finished(", ": !whole ? null : s.done.length ? finished("),
 ("This week puts Late first", SV, "    if (a === cur) out.push(...todayFirst(id, name, s, stock, now, false));", "    if (a === cur) out.push(...todayFirst(id, name, s, stock, now, false).reverse());"),
 ("a refused delay is said in a message, not on its row", SV, "done = App.delayWork(items, date, { quiet: true });", "done = App.delayWork(items, date);"),
 ("a refused delay is said nowhere", SV, "    if (done.refused) { ui.said = { key: t.key, word: 'Not delayed', text: `to ${shortDay(date)}: ${done.refused.replace(/\\.$/, '')}. Nothing changed.` }; return; }", "    if (done.refused) return;"),
 ("a refused delay does not say that nothing changed", SV, "text: `to ${shortDay(date)}: ${done.refused.replace(/\\.$/, '')}. Nothing changed.` }", "text: `to ${shortDay(date)}: ${done.refused.replace(/\\.$/, '')}.` }"),
 ("a refusal asked to be quiet is said in a message as well", APP, "if (quiet) { quietRefusal = text; return false; } state.last = { kind: 'refused', text, at: Date.now() }; toast(text);", "if (quiet) { quietRefusal = text; toast(text); return false; } state.last = { kind: 'refused', text, at: Date.now() }; toast(text);"),
 ("a quiet refusal is said again on the Map's side panel", APP, "if (quiet) { quietRefusal = text; return false; }", "if (quiet) { quietRefusal = text; state.last = { kind: 'refused', text, at: Date.now() }; emit('refused'); return false; }"),
 ("the answer on a row stays after the next press", SV, "    if (ui.said) { ui.said = null; for (const x of document.querySelectorAll('#swWrap .tk-said')) x.remove(); }   // it answered the press before\n", ""),
 ("ground booked twice by a record is not said", SV, "    if (!n) return '';\n    const fresh", "    return '';\n    const fresh"),
 ("ground booked twice is sent to To settle, as before", SV, ": ${n === 1 ? 'one thing' : `${num(n)} things`} to settle, ${where}`", ": see To settle`"),
 ("a tick's answer leaves out ground booked twice", SV, "      groundText(was, ids, done.overlaps),\n      unit ?", "      unit ?"),
 ("Upcoming weeks lists from this week whatever week is on screen", SV, "from = ui.week && ui.week > cur ? ui.week : cur", "from = cur"),
 ("Upcoming weeks follows a week gone by too", SV, "from = ui.week && ui.week > cur ? ui.week : cur", "from = ui.week || cur"),
 ("Upcoming weeks counts its weeks from the week on screen", SV, "w = diff(a, cur) / 7,", "w = i,"),
 ("a task planned later is put off from today", SV, "(t.due > now ? [[plus(t.due, 1), 'A day later'], [plus(t.due, 7), 'A week later']] : [[plus(now, 1), 'Tomorrow'], [plus(T.monday(now), 7), 'Next week']])", "[[plus(now, 1), 'Tomorrow'], [plus(T.monday(now), 7), 'Next week']]"),
 ("on a phone the tray sizes are tags again, and push today's rows off the first screen", CSS, "body.phone .tk-fill-sizes { display: block; padding: 0 var(--space-16); line-height: 1.4; }   /* on a phone the sizes are words, not tags: today's first rows stay on the first screen */\nbody.phone .tk-fill-sizes span { display: inline-block; padding: 0; margin-right: var(--space-12); background: none; }", "body.phone .tk-fill-sizes { padding: var(--space-4) var(--space-16) 0; }"),
 ("the head counts late work as today's to do", SV, "`${num(ahead + feedDue)} to do`", "`${num(ahead + behind + feedDue)} to do`"),
 ("today's cell counts late work as today's", SV, "open = x < now ? 0 : today ? todayOpen : openOn.get(x) || 0", "open = x < now ? 0 : today ? todayOpen + late : openOn.get(x) || 0"),
 ("today's cell has no mark of late work", SV, "lateHere ? h('i.tk-late-dot', { dataset: { hook: 'tasks-day-late' }, 'aria-hidden': 'true' }) : null", "null"),
 ("a card counts late work in its figures", SV, "const s = onScreen(id), lead = leads[gi], left = lead ? lead.open : s.open.length, n = lead ? lead.done : s.done.length,", "const s = onScreen(id), lead = leads[gi], left = s.open.length, n = s.done.length,"),
 ("work due today done on an earlier day is not counted as done", SV, "(!isOpen(t) || t.due >= now));", "(isOpen(t) ? t.due >= now : t.on === now));"),
 ("the late figure beside today's is gone", SV, "const jump = lead && lead.late ? h(", "const jump = false ? h("),
 ("the late figure opens Late and leaves it out of view", SV, "    if (!ui.shown[half + ':late']) toggleLate(half);\n    const line = document.querySelector(`#swWrap .tk-late[data-half=\"${half}\"]`);\n    if (line) line.scrollIntoView({ block: 'start', behavior: calm() ? 'auto' : 'smooth' });\n", "    if (!ui.shown[half + ':late']) toggleLate(half);\n"),
 ("the tabs count late work as left", SV, "const s = onScreen(id), lead = leads[gi], left = lead ? lead.open : s.open.length;", "const s = onScreen(id), lead = leads[gi], left = s.open.length;"),
 ("a tab says done when nothing was due", SV, "(lead.done ? (skippedToday(id, now) ? 'nothing left' : 'done') : 'none due')", "'done'"),
 ("Trays to fill counts late sowings while Late is folded", SV, "fillHead(isNow && !ui.shown[id + ':late'] ? s.open.filter(t => t.due >= now) : s.open)", "fillHead(s.open)"),
 ("a group's line counts trays the old way", SV, "const tally = rows => { const f = fillFigures(rows); return [num(rows.length), f && f.trays ? plural(f.trays, 'tray') : '', f && f.sheets ? plural(f.sheets, 'rockwool sheet') : ''].filter(Boolean).join(' · '); };", "const tally = rows => { const trays = rows.reduce((n, t) => n + (t.sow && isOpen(t) ? Math.ceil(t.line.trays - 1e-9) : 0), 0); return `${num(rows.length)}${trays ? ` · ${plural(trays, 'tray')}` : ''}`; };"),
 ("on a phone a figure of Trays to fill breaks inside itself, and the sizes run on after it", CSS, ".tk-fig { white-space: nowrap; }\n", ""),
 ("on a phone the sizes run on after the figures, with no break of their own", CSS, "body.phone .tk-fill-sizes { display: block; padding: var(--space-4) 0 0; }", "body.phone .tk-fill-head, body.phone .tk-fill-sizes { display: inline; padding: 0; }"),
 ("on a phone the pinned Late line carries its trays and breaks over lines", CSS, "body.phone .tk-late-trays, body.phone .tk-late-btn .tk-wd { display: none; }\n", ""),
 ("the opened Late line scrolls away with its rows", CSS, ".tk-late.open .tk-late-head { position: sticky; top: 0; z-index: 2; background: var(--raised); box-shadow: 0 1px 0 var(--tk-hair); }\n", ""),
 ("the card holds the Late line's sticky head to itself", CSS, "@supports (overflow: clip) { .tk-list { overflow: clip; } }", "@supports (overflow: clip) { .tk-list { overflow: hidden; } }"),
 ("folded from far down, the Late line is left out of view", SV, "    if (!open && line && box && line.getBoundingClientRect().top < box.getBoundingClientRect().top) line.scrollIntoView({ block: 'end', behavior: 'auto' });\n", ""),
 ("a fold waits for a ticked row to finish folding", SV, "    if (completion && act !== 'tick' && act !== 'fold') render();", "    if (completion && act === 'late') return;\n    if (completion && act !== 'tick' && act !== 'fold') render();"),
 ("Upcoming weeks starts at this week when a later day is on screen", SV, "from = ui.week && ui.week > cur ? ui.week : cur", "from = ui.week && !ui.day && ui.week > cur ? ui.week : cur"),
 ("a refused delay still changes the plan", APP, "    if (no) return refuse(refusalText(no, engine), options.quiet);", "    if (no) { if (options.quiet) adopt(plan, engine); return refuse(refusalText(no, engine), options.quiet); }"),
 ("Late is drawn above Today by the style sheet alone", CSS, ".tk-late { border-top: 1px solid var(--tk-hair); margin-top: var(--space-8); }", ".tk-body { display: flex; flex-direction: column; } .tk-late { order: -1; border-top: 1px solid var(--tk-hair); margin-top: var(--space-8); }"),
 ("skipped work is said two ways: done on the tab", SV, "(lead.done ? (skippedToday(id, now) ? 'nothing left' : 'done') : 'none due')", "(lead.done ? 'done' : 'none due')"),
 ("skipped work reads as done in its quiet line", SV, "(skipped ? 'Nothing is left for today.' : 'Everything due today is done.')", "'Everything due today is done.'"),
 ("on a phone a late row's way to put it off is low", CSS, "body.phone .tk-put.late { min-height: var(--control-phone); }", "body.phone .tk-put.late { min-height: 0; }"),
 ("Mark all done is lower than a control in a card", CSS, ".tk-all { margin-left: auto; min-height: var(--control-in);", ".tk-all { margin-left: auto;"),
 ("the pinned Late line lies under its rows", CSS, ".tk-late.open .tk-late-head { position: sticky; top: 0; z-index: 2;", ".tk-late.open .tk-late-head { position: sticky; top: 0;"),
 ("Trays to fill on This week counts today's sowings only", SV, "s.open.filter(t => t.due >= now) : s.open) : null", "s.open.filter(t => t.due === now) : s.open) : null"),
 ("today's cell, done, repeats the number of the day it was done on", SV, "dn ? (today ? '✓' : `✓ ${num(dn)}`) : ''", "dn ? `✓ ${num(dn)}` : ''"),
 ("Today's heading says its trays again while Late is folded", SV, "group('Today', '', due, stock, now, true, !ui.shown[id + ':late'])", "group('Today', '', due, stock, now, true, false)"),
 ("the head's late figure does nothing when pressed", SV, "    else if (act === 'jumpall') jumpAll();\n", ""),
 ("the head's late figure opens every list on a phone", SV, "halves = id ? [id] : []; }", "halves = withLate; }"),
 ("on a phone the head's late figure is low", CSS, "body.phone .tk-range-late { min-height: var(--control-phone);", "body.phone .tk-range-late { min-height: 0;"),
 ("on a phone the head's late figure stays on a list with no late work", SV, "const id = withLate.includes(ui.tab) ? ui.tab : withLate[0];", "const id = ui.tab;"),
 ("on a phone the head's late figure, pressed again from the other list, leaves that list on screen", SV, "let drawn = moved;", "let drawn = false;"),
 ("on a phone the late figure lies over Record harvest", CSS, "body.phone .tk-pick, body.phone .tk-date { position: relative; z-index: 1; }", "body.phone .tk-date { position: relative; z-index: 1; }"),
 ("on a narrow phone the late figure lies over the day's button", CSS, "body.phone .tk-pick, body.phone .tk-date { position: relative; z-index: 1; }", "body.phone .tk-pick { position: relative; z-index: 1; }"),
 ("review 3 of #129: the head says all done where some of today's work was skipped", SV, "gone ? (skippedToday(null, now) ? 'nothing left' : 'all done')", "gone ? 'all done'"),
 ("review 3 of #129: a tab reads any list's skip as its own", SV, "(lead.done ? (skippedToday(id, now) ? 'nothing left' : 'done') : 'none due')", "(lead.done ? (skippedToday(null, now) ? 'nothing left' : 'done') : 'none due')"),
 ("review 3 of #129: the figures of Trays to fill run together", SV, "(i ? [' · ', h('span.tk-fig', x)] : [h('span.tk-fig', x)])", "(i ? [h('span.tk-fig', x)] : [h('span.tk-fig', x)])"),
 ("review 3 of #129: the head's late figure brings the first list's Late line to the top, the other's oldest rows left above the view", SV, ".filter(Boolean).sort((x, y) => x.getBoundingClientRect().top - y.getBoundingClientRect().top);", ".filter(Boolean);"),
 ("review 3 of #129: a list gone to on a phone is scrolled past its tab and its name", SV, "    if (moved && box && head) { box.scrollTop = 0; if (head.getBoundingClientRect().bottom <= window.innerHeight) return; }\n", ""),
 ("review 3 of #129: on a computer the head's late figure opens only the first list", SV, "    let halves = withLate;\n", "    let halves = withLate.slice(0, 1);\n"),
 ("a later step's answer leaves out the sowings it counts as done", SV, "const sownText = (n, ahead) => (n ? `", "const sownText = (n, ahead) => (false ? `"),
 ("Mark all done still says nothing else moves beside the sowings it counted as done", SV, "      said.text, ...moved, !moved.length && !sown ? 'nothing else moves' : '',", "      said.text, ...moved, !moved.length ? 'nothing else moves' : '',"),
 ("the question asked ahead leaves out the sowings it will count as done", SV, "${sown ? `, and ${sownText(sown, true)}` : ''}.`;", "${''}.`;"),
 ("the question asked ahead still says nothing else moves beside them", SV, "(sown ? '' : ', and nothing else moves')", "', and nothing else moves'"),
 ("seed offer: the answer offers no Take seed off stock", SV, "closed.length ? { label: 'Take seed off stock'", "false ? { label: 'Take seed off stock'"),
 ("seed offer: the first button of the answer takes the seed, not Undo", SV, "[{ label: 'Undo', run: App.undo }, closed.length ? { label: 'Take seed off stock', run: () => takeSeed(closed, sowOn) } : null]", "[closed.length ? { label: 'Take seed off stock', run: () => takeSeed(closed, sowOn) } : null, { label: 'Undo', run: App.undo }]"),
 ("seed offer: the sowings are recorded on the day of the later step, not the day they were planned", SV, "out.set(id, step && step < planned ? { kind: s.kind, date: step, early: true }", "out.set(id, step ? { kind: s.kind, date: step, early: true }"),
 ("seed offer: the answer leaves out seed not from a counted lot", SV, "+ (done.untracked ? ` · ${amountText(done.untracked, unit)} not from a counted lot` : '') : done.used", "+ '' : done.used"),
 ("calendar: a late job's day leaves out the sowings it will count as done", SV, "${sown ? ` · ${sownText(sown, true)}` : ''}`];", "${''}`];"),
 ("calendar: one day for all of them leaves out the sowings", SV, "[said.length ? said.join(' · ') : 'nothing moves', sownText(sown, true)].filter(Boolean).join(' · ')", "said.length ? said.join(' · ') : 'nothing moves'"),
 ("calendar: each on the day it was due leaves out the sowings when pointed at", SV, "` · ${sown ? `nothing moves · ${sownText(sown, true)}` : 'nothing moves'}`", "' · nothing moves'"),
 ("calendar: the Each on the day it was due button leaves out the sowings", SV, "eachSown ? `nothing moves · ${plural(eachSown, 'sowing')} ${eachSown === 1 ? 'counts' : 'count'} as done` : 'nothing moves'", "'nothing moves'"),
 ("seed offer: a sowing recorded on the later step's day is said to be on the day it was planned", SV, "? `on ${onDay(first)}` : !early ?", "? `on ${onDay(first)}` : true ?"),
 # with seed on hand (seed_on_hand in the check): the lots it is drawn from, the amount, the answer, and the offer taken once
 ("seed on hand: the seed comes off by itself, unpressed", SV, "after: () => { const closed = closedNow(quiet); return {", "after: () => { const closed = closedNow(quiet); if (closed.length) takeSeed(closed, sowOn); return {"),
 ("seed on hand: the newest lot is drawn first", SLIB, "(a.year || 9999) - (b.year || 9999)", "(b.year || 0) - (a.year || 0)"),
 ("seed on hand: the offer takes one seed a sowing, not the plan's own amount", SV, "App.recordWork(items.map(({ early, own, ...i }) => i), { date: first, follow: false })", "App.recordWork(items.map(({ early, own, ...i }) => ({ ...i, quantity: 1 })), { date: first, follow: false })"),
 ("seed on hand: the offer records the sowings on today, not the day they were planned", SV, "out.set(id, step && step < planned ? { kind: s.kind, date: step, early: true } : { kind: s.kind, date: planned, early: false });", "out.set(id, { kind: s.kind, date: App.today(), early: false });"),
 ("seed on hand: the answer counts seed not from a counted lot as off stock", SV, "(done.used ? `${amountText(done.used, unit)} off stock` : 'nothing off stock: none on hand')", "(done.used ? `${amountText(done.used + done.untracked, unit)} off stock` : 'nothing off stock: none on hand')"),
 ("seed on hand: the offer is offered again in its own answer, so it can be taken twice", SV, "done.failed[0].why}` : ''].filter(Boolean).join(' · '), { label: 'Undo', run: App.undo });\n  }", "done.failed[0].why}` : ''].filter(Boolean).join(' · '), answerActions(ids, sowOn));\n  }"),
 # the reviewer of #133: what the new lines could not fail on
 ("review of #133: Mark all done says and offers a skipped sowing", "js/sowview.js", "|| asked.has(p.id + '|' + s.kind) || Week.skipOf(p, s.kind)) continue;", "|| asked.has(p.id + '|' + s.kind)) continue;"),
 # the reviewer of #133, second reading
 ("review of #133, second reading: Mark all done's Undo does nothing", "js/sowview.js", "const answerActions = (closed, sowOn) => [{ label: 'Undo', run: App.undo }, closed.length", "const answerActions = (closed, sowOn) => [{ label: 'Undo', run: () => {} }, closed.length"),
 # the Sowing row's offer (#140): each thing its lines claim, taken away. Not here, being the same program through the page: the offer
 # on a failed planting (a failed planting draws no Sowing row), and the record made with follow: true (an early record pulls nothing).
 ("sowing row: it offers nothing (no sowing is found closed by later work)", "js/sowview.js", "|| !E.validDate(s.planned) || used || s.prior > 0 || !(s.estimate > 0)) return null;", "|| true) return null;"),
 ("sowing row: it still says the old sentence", "js/panels.js", "const LATER_SAID = 'Counted as sown: later work is recorded. No seed was taken off stock for it.';", "const LATER_SAID = 'Counted as sown: later work is recorded. Its seed is still in stock.';"),
 ("sowing row: the panel says nothing of what is on hand", "js/panels.js", "      tell();\n      return add(box,", "      return add(box,"),
 ("sowing row: it offers the later step's day, not the day it was planned", "js/sowview.js", "planned = E.d2s(s.planned), day = by && by < planned ? by : planned, today", "planned = E.d2s(s.planned), day = by || planned, today"),
 ("sowing row: the first later step is taken as the last", "js/sowview.js", ".map(([k, v]) => [String(v), k]).sort()[0] || null;", ".map(([k, v]) => [String(v), k]).sort().pop() || null;"),
 ("sowing row: its day may go past the later step", "js/sowview.js", "max: by && by < today ? by : today,", "max: today,"),
 ("sowing row: it offers one seed, not the plan's amount", "js/panels.js", "value: l.estimate, 'aria-label': `${word} used`, dataset: { sow: 'quantity', hook: 'sow-later-quantity' }", "value: 1, 'aria-label': `${word} used`, dataset: { sow: 'quantity', hook: 'sow-later-quantity' }"),
 ("sowing row: Take off stock records on today, not the day given", "js/sowview.js", "takeSeed([id], new Map([[id, { kind: l.kind, date, early,", "takeSeed([id], new Map([[id, { kind: l.kind, date: App.today(), early,"),
 ("sowing row: a day of his own is said as the day it was planned", "js/sowview.js", "own: date !== l.planned && !early, quantity }", "own: false, quantity }"),
 ("sowing row: the answer leaves out the year", "js/sowview.js", "(iso.slice(0, 4) !== String(App.planYear()) ? `, ${iso.slice(0, 4)}` : '');", "'';"),
 ("sowing row: the amount typed is not used", "js/sowview.js", "return t === '' ? l.estimate : Number.isFinite(n)", "return true ? l.estimate : Number.isFinite(n)"),
 ("sowing row: 0 typed records a sowing with no seed", "js/sowview.js", "Number.isFinite(n) && n > 0 && (l.stockUnit === 'g'", "Number.isFinite(n) && n >= 0 && (l.stockUnit === 'g'"),
 ("sowing row: a sowing with seed use on record is offered", "js/sowview.js", "|| used || s.prior > 0 || !(s.estimate > 0)) return null;", "|| !(s.estimate > 0)) return null;"),
 ("sowing row: a planting not grown from seed is offered too", "js/sowview.js", "!(s.unit === 'seeds' || s.unit === 'g') || !E.validDate(s.planned) || used", "!(s.unit === 'seeds' || s.unit === 'g' || s.unit === 'bulbs' || s.unit === 'plants') || !E.validDate(s.planned) || used"),
 ("sowing row: grams are drawn as whole seeds", "js/sowview.js", "estimate: s.estimate, stockUnit: s.stockUnit, unit: s.unit };", "estimate: Math.round(s.estimate), stockUnit: s.stockUnit, unit: s.unit };"),
 ("sowing row: the card keeps the old sentence", "js/card.js", "h('p.card-note', { dataset: { hook: 'card-sow-later-said' } }, root.LRFPanels.LATER_SAID)", "h('p.card-note', { dataset: { hook: 'card-sow-later-said' } }, 'Later work is already recorded for this planting, so its seed is no longer counted as still to sow.')"),
 ("sowing row: the card's box says the day as sown", "js/card.js", "const when = `Planned ${day(E.s2d(l.planned))}`", "const when = `Sown ${day(E.s2d(l.planned))}`"),
 ("sowing row: the card's box says the planned day where the later step came first", "js/card.js", "${root.LRFSeedLib.DONE_WORD[l.byKind] || 'later work'} ${day(E.s2d(l.day))}", "${root.LRFSeedLib.DONE_WORD[l.byKind] || 'later work'} ${day(E.s2d(l.planned))}"),
 ("sowing row: the card's calendar opens on the planned day where the later step came first", "js/card.js", "sub: used(), value: l.day, max: l.max,", "sub: used(), value: l.planned, max: l.max,"),
 ("sowing row: the card's calendar offers days after the later step", "js/card.js", "sub: used(), value: l.day, max: l.max,", "sub: used(), value: l.day, max: App.today(),"),
 ("sowing row: the card records on today, not the day picked", "js/card.js", "pick: value => V.takeSeedOn(p.id, value, amount.value) });", "pick: () => V.takeSeedOn(p.id, App.today(), amount.value) });"),
 ("sowing row: the card's calendar says the plan's amount whatever is typed", "js/card.js", "const used = () => { const n = V.laterAmount(l, amount.value);", "const used = () => { const n = l.estimate;"),
 ("sowing row: the card says an amount it will refuse as an amount", "js/card.js", "return n == null ? App.cropLabel(p) : `${App.cropLabel(p)} · ${qty(n, s.stockUnit)} used`; };", "return `${App.cropLabel(p)} · ${qty(n || 0, s.stockUnit)} used`; };"),
 ("sowing row: the card's note says nothing of what is on hand", "js/card.js", "      note.textContent = said();\n      const used", "      const used"),
 ("sowing row: a day after the later step is recorded where the order rule does not hold it", "js/sowview.js", "    if (l.by && date > l.by) { UI.toast(", "    if (false) { UI.toast("),
 ("sowing row: seed use in another unit is passed over", "js/sowview.js", "|| !E.validDate(s.planned) || used || s.prior > 0", "|| !E.validDate(s.planned) || s.prior > 0"),
 # #749: combined working-day seed shortage banner and bulk/individual recorded seed summary
 ("#749: combined shortage banner is omitted from the list", "js/sowview.js", "    const shorts = shortBanner(id, stock, now);", "    const shorts = null;"),
 ("#749: combined shortage banner fires while stock is still loading", "js/sowview.js", "  function shortBanner(half, stock, now) {\n    if (!stockReady()) return null;", "  function shortBanner(half, stock, now) {\n    if (false) return null;"),
 ("#749: bulk confirmation drops untracked seed summary", "js/sowview.js", "      seedSummaryText(done.seedSummary, null),", "      done.used ? `${amountText(done.used, 'seeds')} off stock` : '',"),
 ("#749: untracked confirmation omits Review stock button", "js/sowview.js", "  const withReviewStock = (actions, summary) => (summary && summary.hasUntracked && summary.affected && summary.affected.length", "  const withReviewStock = (actions, summary) => (false && summary && summary.hasUntracked && summary.affected && summary.affected.length"),
 ("#749: fully tracked confirmation uses verbose untracked summary", "js/sowview.js", "    return units.map(u => u.untracked > 1e-9", "    return units.map(u => u.total > 1e-9"),
 # #777: Seeds used preview matches stock deduction, phone Adjust seed used, multi-planting share
 ("#777: card preview reads blank as 0 again", "js/card.js", "      note.textContent = r.ok ? root.LRFPanels.onHandSays(s, r.value) : r.why;", "      note.textContent = root.LRFPanels.onHandSays(s, Math.max(0, +used.value || 0));"),
 ("#777: the round tick passes over an amount left in the open box", "js/sowview.js", "    if (seedWaiting([t])) return;\n", ""),
 ("#777: a tick on another row closes the box and drops the typed amount", "js/sowview.js", "if (!ui.adjust || ui.adjust.key === t.key) { ui.open = null; ui.adjust = null; }", "{ ui.open = null; ui.adjust = null; }"),
 ("#777: Mark all done passes over an amount left in an open box", "js/sowview.js", "    if (!list.length || seedWaiting(list)) return;", "    if (!list.length) return;"),
 ("#777: the calendar holding a typed total stays when a planting of its row is recorded elsewhere", "js/sowview.js", " && (p.seedQty == null || openIds(t) === p.seedIds));", ");"),
 ("#777: the box holding a typed total stays when a planting of its row is recorded elsewhere", "js/sowview.js", "    if (ui.adjust && ui.adjust.key === t.key && ui.adjust.ids !== openIds(t)) ui.adjust = null;\n", ""),
 ("#777: panel preview reads blank as 0 again", "js/panels.js", "      note.textContent = r.ok ? `Planned for ${day(s.planned)}. ` + onHandSays(s, r.value) : r.why;", "      note.textContent = `Planned for ${day(s.planned)}. ` + onHandSays(s, Math.max(0, +used.value || 0));"),
 ("#777: multi-planting row shares lose a seed", "js/seedlib.js", "    for (let k = 0; k < rem; k++) base[order[k % order.length].i]++;", "    for (let k = 0; k < 0; k++) base[order[k % order.length].i]++;"),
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
copy = scratch / "mutant-today"; caught, missed, broken = [], [], []
for name, rel, was, new in ([(None, None, None, None)] if faults else []) + faults:
    if copy.exists(): shutil.rmtree(copy)
    shutil.copytree(app, copy, ignore=shutil.ignore_patterns("dev"))
    if name is not None:
        f = copy / rel; s = f.read_text(encoding="utf-8")
        if s.count(was) != 1 or was == new: broken.append((name, s.count(was))); print(f"BROKEN {name} :: the text to change is there {s.count(was)} times", flush=True); continue
        f.write_text(s.replace(was, new), encoding="utf-8")
    out = alone([sys.executable, "-I", str(tests / "today_first_check.py"), str(copy), str(scratch / "mutant-today-shots")], 600)[0]
    try: d = json.loads(out[out.rfind('{"passed"'):]); names = [x["name"] if isinstance(x, dict) else str(x) for x in d["failed"]]; ran = True
    except Exception: names = []; ran = False; print("   no result: " + out[-300:].replace("\n", " "), flush=True)
    if name is None: already = unfaulted(names, ran); continue
    fails = len(names); names = [n for n in names if already is not None and n not in already]
    (caught if names else missed).append(name)
    print(("caught " if names else "MISSED ") + name + " :: " + ("; ".join(names[:2])[:200] if names or not fails else "(only what fails with no fault in it too)"), flush=True)
print(json.dumps({"mode": mode, "faults": len(faults), "caught": len(caught), "missed": missed, "broken": [b[0] for b in broken]}))
