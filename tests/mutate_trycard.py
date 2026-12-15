"""Deliberate faults for the card, part 1 (redesign build 5), on by default, its tick "Floating card": the tick, the card in place of the
side panel, the way back and x, each change made through the panel's own function, the one answer, Undo, the menu, the calendar,
the hint on a bar, what stays in the side panel, and To place's two lines. Each is put into a copy of the app folder, and a line of
trycard_check.py that passed with no fault in it must fail.
usage: python3 -I mutate_trycard.py <app> <scratch> <tests-dir> [page | list] [words…]     env FROM=, TO= to run a part
page: against trycard_check.py (about forty seconds a fault).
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
CD, PN, SR, MP, UI, CSS, ME, FD, SV = "js/card.js", "js/panels.js", "js/series.js", "js/map.js", "js/ui.js", "css/app.css", "js/mapedit.js", "js/find.js", "js/sowview.js"
PAGE = [
 ("the card is off as the page opens with nothing kept", CD, "try { on = root.localStorage.getItem(KEY) !== '0'; }", "try { on = root.localStorage.getItem(KEY) === '1'; }"),
 ("off, the side panel gives way all the same", CD, "    return !!(on && App.state.ready && inView());", "    return !!(App.state.ready && inView());"),
 ("the untick is not kept by the browser", CD, "try { root.localStorage.setItem(KEY, on ? '1' : '0'); }", "try { if (on) root.localStorage.setItem(KEY, '1'); else root.localStorage.removeItem(KEY); }"),
 ("the tick is not in the Map's “?”", MP, "      ...(root.LRFCard ? [['Floating card', root.LRFCard.tick()]] : []),\n", ""),
 ("the side panel stays beside the card", CSS, 'body[data-card="on"] .inspector { display: none; }\n', ""),
 ("the card stands over the map's tools", CD, "const top = Math.round(Math.max(v.top, t.bottom) - s.top + 8);", "const top = Math.round(v.top - s.top + 8);"),
 ("the card is wider than 384", CSS, "width: min(384px, calc(100% - 24px)); overflow-y: auto;", "width: min(404px, calc(100% - 24px)); overflow-y: auto;"),
 ("× does not close the card", CD, "dataset: { hook: 'card-close' }, onclick: () => App.select(null) }, '×'))", "dataset: { hook: 'card-close' }, onclick: () => {} }, '×'))"),
 ("the bed's name does not go back to the bed", CD, "onclick: () => App.select({ type: 'bed', id: bed.id }) }, App.bedLabel(bed));", "onclick: () => {} }, App.bedLabel(bed));"),
 ("a bed's card lists only what is in the ground", CD, "all.map(x => bedPlantingRow(x, bed, status, date, readOnly, redraw))", "all.filter(x => status.crops.includes(x.r)).map(x => bedPlantingRow(x, bed, status, date, readOnly, redraw))"),
 ("the calendar puts the planting a day after the day picked", CD, "const ed = root.LRFPanels.edit.date(value);", "const ed = root.LRFPanels.edit.date(iso(E.addDays(E.s2d(value), 1)));"),
 ("the calendar says nothing before a day is picked", CD, "          onpointerenter: () => tell(value), onfocus: () => tell(value),\n", ""),
 ("the card writes a variety its own way", CD, "dataset: { hook: 'card-variety' }, onchange: ev => set(Ed.variety(ev.target.value)) }", "dataset: { hook: 'card-variety' }, onchange: ev => set([{ varietyId: ev.target.value, variety: ev.target.selectedOptions[0].text }, 'Change variety']) }"),
 ("the card writes a share of the bed its own way", CD, "onchange: ev => set(Ed.length(e, p, ev.target.value)) }", "onchange: ev => set([{ ft: +ev.target.value + 1 }, 'Change length']) }"),
 ("Grown for sale on a planting's card sets its bed", CD, "if (!App.setUse('planting', [p.id], ev.target.checked ? 'commercial' : 'personal')) draw();", "if (!App.setUse('bed', [bed.id], ev.target.checked ? 'commercial' : 'personal')) draw();"),
 ("an answer is said in a toast as well as on the card", UI, "    if (answerTo && answerTo(message, actions)) return;", "    if (answerTo) answerTo(message, actions);"),
 ("Undo on the card's “Saved” does nothing", CD, "onclick: () => App.undo() }, 'Undo')", "onclick: () => {} }, 'Undo')"),
 ("after a drop with no variety the variety box is not ringed", CD, "    if (justPlanted && !p.varietyId && varieties.length) variety.classList.add('ask');\n", ""),
 ("a bar shows no hint", CD, "    hintTimer = setTimeout(() => showHint(bar), 350);", "    hintTimer = 0;"),
 ("a bar keeps its hover text beside the hint", CD, "bar.lrfTitle = bar.getAttribute('title'); bar.removeAttribute('title');", "bar.lrfTitle = bar.getAttribute('title');"),
 ("a right-click opens the browser's own menu", CD, "    document.addEventListener('contextmenu', onContext);\n", ""),
 ("“Planting details” opens nothing", CD, "onclick: () => openFull() }, 'Planting details')", "onclick: () => {} }, 'Planting details')"),
 ("on the Timeline the card floats over the rows again: nothing makes room for it", CSS, "  body[data-card=\"on\"][data-view=\"timeline\"] .stage:has(> .lrf-card:not(.leaving)) { padding-right: calc(384px + 2 * var(--space-12)); }\n", ""),
 ("Codex on #85: on a phone Grown for sale's \"?\" is 24 high", CSS, "  .lrf-card .card-use .help-btn, .lrf-card .bed-season-use .help-btn { width: var(--control-phone); height: var(--control-phone); }   /* Codex on #85 */\n", ""),
 ("Codex on #85: on a phone Planting details is a line high", CSS, "  .lrf-card .card-foot .link { display: inline-flex; align-items: center; min-height: var(--control-phone); }\n", ""),
 ("on the Map the card rests with a card's soft shadow, not a floating thing's", CSS, "  body[data-view=\"timeline\"] .card.float.lrf-card { box-shadow: var(--shadow-card); }", "  .card.float.lrf-card { box-shadow: var(--shadow-card); }"),
 ("Codex on #85: the card docks however narrow the window", CSS, "@media (min-width: 1200px) {\n  body[data-card", "@media (min-width: 701px) {\n  body[data-card"),
 ("the map frames the farm again when the window changes size with a card open on it", MP, "      if (root.LRFCard && (root.LRFCard.docked() || cardOnMap())) view.moved = true;\n", ""),
 ("Codex on #85: a box being typed in loses what is typed when the card docks", CD, "DOCKED.addEventListener('change', () => { place();", "DOCKED.addEventListener('change', () => { draw();"),
 # Retired with 325f08c: "a bed is left under the card when the window widens to dock it" and "back on the Map from the
 # Timeline, the docked card's planting's bed is left past the map's edge". Each took away a reveal at a moment the card's own
 # size changes too (across 1200 on the Timeline, docked to floating), and the card's growth watch asks the same then: the
 # grower's space is kept clear either way, so neither had anything of its own left to catch.
 ("Codex on #85: a bench clicked is not asked to be kept clear of the card as it comes", CD, "    if (key !== shown) revealPicked();\n", ""),
 ("Codex on #85: a planting's bed is left under the card when the window widens to dock it", CD, "id = sel && sel.type === 'bed' ? sel.id : p && p.bedId;", "id = sel && sel.type === 'bed' ? sel.id : null;"),
 # Dec 3: the map moves only when the card would hide the space, eased, and back; held to the farm; the card goes as it came
 ("Dec 3: a picked space in plain view is moved to the middle all the same", MP, "const need = (lo, hi, A, B) => { if (away) return", "const need = (lo, hi, A, B) => { if (true) return"),
 ("GPT Zoom Out on #146: a space that fits beside the card only with a smaller gap is left under it", MP, "const p = Math.min(pad, room / 2);", "const p = room < 2 * pad ? -1e6 : pad;"),
 ("GPT Zoom Out on #146: a clear part narrower than 80 px takes nothing, so a narrow space is left under the card at 720 wide", MP, "if (!m.width || a.r <= a.l || a.b <= a.t) return;", "if (!m.width || a.r - a.l < 80 || a.b - a.t < 80) return;"),
 ("Codex on #146 (abe414d): a pick asked to be kept clear mid-glide is never looked at again where the glide lands", MP, "      if (!gliding && revealDue) { revealDue = false; revealPick(); }", "      if (!gliding && revealDue) { revealDue = false; }"),
 # The move is checked where it lands and, if not clear there, each axis keeps the move it needed on its own (86b4ab5). That check
 # also rescues a move worked out where the space stands, so the older fault of that alone no longer has anything to catch.
 ("Codex on #146 (86b4ab5): the two moves undo each other and the space is left behind the card", MP, "if (!away && !clearAt(dx, dy)) {", "if (false) {"),
 ("Codex on #146 (6f8c670): a card grown where it stands covers the pick", CD, "    if (grown) grown.observe(made);\n", ""),
 ("GPT Zoom Out on #146: the key opened with a card open goes under the card", CD, "if (card && App.state.view === 'map') place(); });", "});"),
 ("Dec 3: the map jumps in one frame to clear the card", MP, "      glide({ x: view.x + dx, y: view.y + dy, z: view.z }, 240);", "      glide({ x: view.x + dx, y: view.y + dy, z: view.z }, 0);"),
 ("Dec 3: nothing picked, the map stays where the pick moved it", MP, "if (App.state.sel) { backDue = false; revealPick(); } else requestAnimationFrame(goBack); });", "if (App.state.sel) { backDue = false; revealPick(); } });"),
 ("Dec 3: a move by hand is undone when the card goes", MP, "view.y = held.y + rubber(want.y - held.y, m.height); view.moved = true; returnTo = null;", "view.y = held.y + rubber(want.y - held.y, m.height); view.moved = true;"),
 ("Dec 3: the card goes in one frame", CD, "    el.inert = true; el.classList.add('leaving'); delete el.dataset.hook;", "    el.remove(); return;"),
 ("Dec 3: a card on its way out still takes presses", CD, "    el.inert = true; el.classList.add('leaving');", "    el.classList.add('leaving');"),
 ("Dec 3: a pick while the card leaves makes a second card", CD, "    const old = stage.querySelector(':scope > .lrf-card.leaving');", "    const old = null;"),
 ("Dec 3: the map can be dragged off the photo and zoomed out past it", MP, "    if (!m.width || !m.height || !c || locked) return v;", "    return v;"),
 ("Dec 3: a drag past the photo's edge goes all the way", MP, "view.x = held.x + rubber(want.x - held.x, m.width);", "view.x = want.x;"),
 ("Dec 3: the wheel zooms out past the whole photo", MP, "    return Math.min(Math.max(120, m.width - edge)", "    return 0 * Math.min(Math.max(120, m.width - edge)"),
 ("Dec 3: the photo lies on dotted ground again", CSS, "#map.on-photo { background: transparent; }\n", ""),
 ("Dec 3: the map narrows for the card again", CSS, "  body[data-card=\"on\"][data-view=\"timeline\"] .stage:has(> .lrf-card:not(.leaving)) {", "  body[data-card=\"on\"] .stage:has(> .lrf-card:not(.leaving)) {"),
 ("Dec 3: a window made larger or smaller leaves the pick under the card", MP, "      if (App.state.ready && cardOnMap()) revealPick();", "      void 0;"),
 ("Dec 3: the card is measured mid-entrance, so the map stops short of clearing it", MP, "      if (y0 < cb + 12 && y1 > ct - 12) a.r = Math.min(a.r, cardLeft(c) - m.left - 12);", "      if (y0 < cb + 12 && y1 > ct - 12) a.r = Math.min(a.r, c.getBoundingClientRect().left + 16 - m.left - 12);"),
 ("Codex on #146: nothing picked while another view is shown, the way back is lost", MP, "    if (App.state.view !== 'map') { backDue = true; return; }", "    if (App.state.view !== 'map') { returnTo = null; return; }"),
 ("Codex on #146: a pan cancelled part way is left past the photo's edge", MP, "    if (done && done.kind === 'pan') {", "    if (done && done.kind === 'pan' && e.type !== 'pointercancel') {"),
 ("Codex on #146: the card's room is kept after it closes, paper beside the photo", MP, "    if (!returnTo && !locked && App.state.view === 'map') { rebound(true); return; }", "    void 0;"),
 ("Codex on #146: the photo hidden, the view is left as it was", MP, "build(); rebound(false); });", "build(); });"),
 ("Dec 3: text selected on the page is dragged off the map by the browser, so a pan stops part way", MP, "    svg.addEventListener('dragstart', e => e.preventDefault());\n", ""),
 ("Codex on #146: a pick gives the map no room above, so a space under the tools stays under them", MP, "    if (App.state.sel) { const o = overlays();", "    if (false) { const o = overlays();"),
 ("the reviewer of #146: the wheel leaves the way back standing", MP, "    view.moved = true; returnTo = null; revealDue = false;\n    cancelAnimationFrame(chase.raf);", "    view.moved = true; revealDue = false;\n    cancelAnimationFrame(chase.raf);"),
 ("the reviewer of #146: the sheet's shadow is drawn inside the map and scales with it", CSS, ".map-sheet { position: absolute; left: 0; top: 0; background: var(--paper); box-shadow: 0 2px 4px rgba(19, 36, 28, 0.16), 0 12px 32px rgba(19, 36, 28, 0.22);", ".map-sheet { position: absolute; left: 0; top: 0; background: var(--paper); box-shadow: 0 1px 2px rgba(19, 36, 28, 0.16), 0 3px 8px rgba(19, 36, 28, 0.22);"),
 ("the reviewer of #146: the sheet is placed by the svg's offsets, which it has not", MP, "      sheet.style.transform = `translate(${view.x}px, ${view.y}px)`;", "      sheet.style.transform = `translate(${view.x + $('map').offsetLeft}px, ${view.y + $('map').offsetTop}px)`;"),
 ("the reviewer of #146: Fit farm with the card open settles the photo on the whole map", MP, "    const card = cardOnMap(), rect = card && card.offsetWidth ? { width: Math.max(120, cardLeft(card) - whole.left - 12) } : whole;", "    const rect = whole;"),
 ("Codex on #146: the card's whole column counts, a space below a short card is moved", MP, "      if (y0 < cb + 12 && y1 > ct - 12) a.r = Math.min(a.r, cardLeft(c) - m.left - 12);", "      a.r = Math.min(a.r, cardLeft(c) - m.left - 12);"),
 ("Codex on #146: a rebound asked during a glide is dropped", MP, "      if (!gliding && reboundDue) { reboundDue = false; rebound(false); }", "      if (!gliding && reboundDue) { reboundDue = false; }"),
 ("Dec 3: the card runs down over the map's key", CD, "    const foot = feet.length ? Math.min(...feet.map(r => r.top)) - 8 : v.bottom - 12;", "    const foot = v.bottom - 12;"),
 ("Codex on #66: a change made with no card open is said on the next card", CD, "tickTimer = setTimeout(() => { planTick = false; }, 0); note(); draw(); });", "tickTimer = setTimeout(() => { planTick = false; }, 0); draw(); });"),
 ("Codex on #66: any word at all is said on the card, and goes with it", CD, "    if (!acting && !refusedNow) return false;\n", ""),
 ("Codex on #66: the calendar says a sowing day set by hand stays", CD, "    if (q.sowOn && !q.liveTray && value !== p.date) delete q.sowOn;", "    void 0;"),
 ("Codex on #66: Grown for sale on a bed's card sets its garden", CD, "if (!App.setUse('bed', [bed.id], ev.target.checked ? 'commercial' : 'personal')) draw();", "if (!App.setUse('garden', [bed.gardenId], ev.target.checked ? 'commercial' : 'personal')) draw();"),
 ("a bed's season sets its garden when Grown for sale is unticked", CD, "if (!App.setUse('bed', [bed.id], ev.target.checked ? 'commercial' : 'personal')) ev.target.checked", "if (!App.setUse('garden', [bed.gardenId], ev.target.checked ? 'commercial' : 'personal')) ev.target.checked"),
 ("Edit layout closed, the card stays as it was", ME, "    if (root.LRFCard && root.LRFCard.on()) root.LRFCard.layout();   // with the card tried, its boxes stand in the card (#130)", "    void 0;"),
 ("Codex on #66: one that cannot go to To place loses its card to its bed's", CD, "    if (r && !e.isPool(r.b) && !root.LRFRails.fixed(e, { p })) App.select({ type: 'bed', id: r.b.id });", "    if (r) App.select({ type: 'bed', id: r.b.id });"),
 ("Codex on #66: on a phone the card's controls are 28 high", CSS, "  .card-box select, .card-box input, .card-date, .card-row-head, .card-repeat input, .lrf-card .btn.small, .card-menu-item, .card-cal-day, .card-cal-month .icon-btn { min-height: var(--control-phone); }", "  .card-repeat input { min-height: var(--control-phone); }"),
 ("a drop is answered in a toast", CD, "    App.on('sel', () => { if (planTick) mark(); });\n", ""),
 ("the card writes days to harvest its own way", CD, "onchange: ev => set(Ed.dtm(p, ev.target.value)) }", "onchange: ev => set([{ dtm: +ev.target.value + 1, timingMode: 'manual' }, 'Change days to harvest']) }"),
 ("the card writes harvest days its own way", CD, "onchange: ev => set(Ed.hw(ev.target.value)) }", "onchange: ev => set([{ hw: +ev.target.value + 1, harvestMode: 'window' }, 'Change harvest days']) }"),
 ("“Send to To place” in the menu removes the planting", CD, "        ['wait', 'Send to To place', () => toWait(p)],", "        ['wait', 'Send to To place', () => App.removePlantings([p.id])],"),
 ("Codex on #66: Send to To place from the card is answered in a toast, the card gone", CD, "    if (r && !e.isPool(r.b) && !root.LRFRails.fixed(e, { p })) App.select({ type: 'bed', id: r.b.id });\n    App.sendToWait(p.id);", "    App.sendToWait(p.id);"),
 ("“Remove planting” in the menu does nothing", CD, "        ['remove', 'Remove planting', () => App.removePlantings([p.id]), null, 'bad']]", "        ['remove', 'Remove planting', () => {}, null, 'bad']]"),
 ("To place's line under the switch is the old one", SR, "'Not in a bed yet, so not in the forecast, seed or sowing lists.'", "'Until it is placed it is not in the forecast, and takes no seed.'"),
 ("the line at the library's foot is the old one", PN, "'Drag one onto a bed or a row. It keeps its date.'", "'Click one to see where it is free, or drag it onto a bed. It keeps its date.'"),
 # a later step recorded from the card closes a sowing never recorded: said before and after, offered on the card (js/sowview.js closesSowings)
 ("the card: its calendar says nothing of the sowing a step will close", CD, "    if (closes && closes.n) out.push(h('p', closes.ahead));\n", ""),
 ("the card: its answer leaves out the sowing the step closed", CD, "${sown.text ? ` · ${sown.text}` : ''}", "${''}"),
 ("the card: its answer offers no Take seed off stock", CD, "the plan of record' : ''}`, sown.actions);", "the plan of record' : ''}`, { label: 'Undo', run: App.undo });"),
 ("the card: its answer keeps its first button only", CD, "said.actions.map((run, i) =>", "said.actions.slice(0, 1).map((run, i) =>"),
 ("the card: an answer with two buttons leaves the card for the page's toast", UI, "    if (answerTo && answerTo(message, actions)) return;", "    if (answerTo && actions.length <= 1 && answerTo(message, actions)) return;"),
 ("the card: the seed comes off by itself, unpressed", SV, "after: () => { const closed = closedNow(quiet); return {", "after: () => { const closed = closedNow(quiet); if (closed.length) takeSeed(closed, sowOn); return {"),
 ("the card: the offer records the sowing on the step's day, not the day it was planned", SV, "out.set(id, step && step < planned ? { kind: s.kind, date: step, early: true }", "out.set(id, step ? { kind: s.kind, date: step, early: true }"),
 ("the card: the newest lot is drawn first", "js/seedlib.js", "(a.year || 9999) - (b.year || 9999)", "(b.year || 0) - (a.year || 0)"),
 # the reviewer of #133: what the new lines could not fail on
 # Not here, on purpose: the reviewer's M7 (`s.done ||` taken out of sownWith in js/sowview.js). It is the same program: `sown` counts the
 # sowing itself (SOWN_KINDS holds 'sow', js/seedlib.js), so a recorded sowing is passed over by `s.sown` whether or not `s.done` is read.
 ("review of #133: the card's buttons swapped, their hooks kept", "js/card.js", "buttons.length > 1 ? h('span.card-said-acts', buttons) : buttons", "buttons.length > 1 ? h('span.card-said-acts', [...buttons].reverse()) : buttons"),
 ("review of #133: the card's two buttons back in the line of its words, over them", "css/app.css", ".card-said span.card-said-acts { display: flex; flex: 1 0 100%; flex-wrap: wrap; gap: var(--space-8); margin-top: var(--space-8); }\n.card-said .card-said-acts .btn { margin: 0; }\n", ""),
 ("review of #133: an answer with two buttons goes from the card after 8 s", "js/card.js", "const sayFor = s => (s && s.actions.length > 1 ? Math.max(SAID_FOR, UI.toastFor(s.actions.length)) : SAID_FOR);", "const sayFor = () => SAID_FOR;"),
 # "an undo from the header leaves the card's answer standing" is now the same fault as "an earlier answer outlives a later change" (one rule, outlived(), js/card.js)
 ("review of #133: a stale offer still records the sowing (takeSeed's guard gone)", "js/sowview.js", "return s && at && !s.done && s.sown && s.kind === at.kind ? { id, kind: at.kind", "return s && at && s.kind === at.kind ? { id, kind: at.kind"),
 ("review of #133: a skipped sowing is said and offered", "js/sowview.js", "|| asked.has(p.id + '|' + s.kind) || Week.skipOf(p, s.kind)) continue;", "|| asked.has(p.id + '|' + s.kind)) continue;"),
 ("review of #133: the card does not pass the day picked", "js/card.js", "const closes = root.LRFSowView.closesSowings([{ id: p.id, kind: st.kind, date: value }]), x = App.recordWork", "const closes = root.LRFSowView.closesSowings([{ id: p.id, kind: st.kind }]), x = App.recordWork"),
 ("review of #133: the Undo of an answer that closes sowings does nothing", "js/sowview.js", "const answerActions = (closed, sowOn) => [{ label: 'Undo', run: App.undo }, closed.length", "const answerActions = (closed, sowOn) => [{ label: 'Undo', run: () => {} }, closed.length"),
 # the reviewer of #133, second reading
 ("review of #133, second reading: an earlier answer outlives a later change and comes back", "js/card.js", "    return !!said && ((!!last && last.at > said.at + 50) || (App.state.undo[App.state.undo.length - 1] || null) !== said.step);", "    return false && !!last;"),
 ("review of #133, second reading: the buttons' row touches the words", "css/app.css", "gap: var(--space-8); margin-top: var(--space-8); }", "gap: var(--space-8); margin-top: 0; }"),
 ("review of #133, second reading: every card answer stays as long as a two-button one", "js/card.js", "const sayFor = s => (s && s.actions.length > 1 ? Math.max(SAID_FOR, UI.toastFor(s.actions.length)) : SAID_FOR);", "const sayFor = () => Math.max(SAID_FOR, UI.toastFor(2));"),
 ("review of #133, second reading: the card's own Undo leaves no answer on the card", "js/card.js",
  "          onclick: () => {\n            if (said && said.step === boundStep) said = null;\n            if (undoHere) {\n              App.undo({ forStep: boundStep });\n            } else {\n              run.run();\n            }\n          }",
  "          onclick: () => {\n            if (undoHere) {\n              App.undo({ forStep: boundStep });\n            } else {\n              run.run();\n            }\n            said = null;\n            draw();\n          }"),
]
PAGE += [
 ("#130: Edit layout's boxes stay out of the card", CD, "layout ? (Edit.boxes() ? { kind: 'layout' } : null) : held();", "layout ? null : held();"),
 ("#130: Edit layout's figures are not in its bar", ME, "    if (!(root.LRFCard && root.LRFCard.on()) || boxes()) return [];", "    return [];"),
 ("#130: Edit layout's “?” says nothing of the photo's scale", ME, "        ['The photo', `One pixel of the photo is ${num(M.feetPerPx(), 3)} ft.`], ['Measure', tape]]", "        ['Measure', tape]]"),
 ("#130: Planting details opens one row only", CD, "    for (const n of ROWS) opened.add(n);\n", "    opened.add('work');\n"),
 ("#130: the card's Share of the bed has no growing space", CD, "        box('Growing space', space),\n", ""),
 ("#130: Several varieties opens in the side panel", CD, "        P.severalPart(e, p, r, draw)]),", "        P.severalPart(e, p, r, root.LRFPanels.redraw)]),"),
 ("#130: the side panel is drawn unseen under the card", PN, "      if (root.LRFCard && root.LRFCard.standing()) { clear(host); holdSettle = false; return; }", "      void 0;"),
 ("#130: a row of Planting details holds a date box", CD, "        P.sowingNote(r) || h('p.card-note', 'Nothing to sow in trays.')]),", "        P.sowingNote(r) || h('p.card-note', 'Nothing to sow in trays.'), h('input', { type: 'date' })]),"),
 ("#130: looking at a planting in full writes to it", CD, "    closePops(); draw();\n    const first", "    closePops(); draw(); if (App.state.sel && App.state.sel.type === 'planting') App.updatePlanting(App.state.sel.id, { varietyId: null, variety: null }, 'Change variety');\n    const first"),
 ("#130: an opening opens nothing in the card", CD, "    if (sel.type === 'opening') { const bed = e.bedOf(sel.bedId); return bed ? { kind: 'opening', bed } : null; }", "    if (sel.type === 'opening') return null;"),
 ("#130: a planting waiting for a bed opens nothing in the card", CD, "    if (sel.type === 'waiting') return App.waitingOne(sel.id) ? { kind: 'waiting' } : null;", "    if (sel.type === 'waiting') return null;"),
 ("#130: a live tray batch keeps the panel's date box", CD, "      if (box && part) { const h3 = box.previousElementSibling; if (h3 && h3.tagName === 'H3') h3.remove(); box.replaceWith(part); }", "      void part;"),
 ("#130: Loose ends' row opens the second thing to settle", PN, "    if (root.LRFCard && root.LRFCard.on()) { root.LRFCard.walk(0); return; }", "    if (root.LRFCard && root.LRFCard.on()) { root.LRFCard.walk(1); return; }"),
 ("#130: the card says another thing to settle than the list", PN, "      items.push({ beds: [g.bed.id], bed: g.bed, date: g.from, planting: g.late.id,\n        says: Number.isFinite(until)", "      items.push({ beds: [g.bed.id], bed: g.bed, date: g.from, planting: g.late.id,\n        says: !Number.isFinite(until)"),
 ("#130: no bed is ringed on the map while it is walked", CD, "    if (!walking || !on) return false;", "    return false;"),
 ("#130: › does nothing", CD, "dataset: { hook: 'card-settle-next' }, onclick: () => walk(at + 1) }, '›')", "dataset: { hook: 'card-settle-next' }, onclick: () => {} }, '›')"),
 ("#130: a mend leaves the card where it was", CD, "    walk(at < items.length ? at : 0);", "    void items;"),
 ("#130: × leaves the rings on the map", CD, "      if (!sel && !(root.LRFMapEdit && root.LRFMapEdit.on())) endWalk();", "      void 0;"),
 ("#130: the map's key carries no figure", CD, "    fig.hidden = !on;", "    fig.hidden = true;"),
 ("#130: the key counts the live trays among the spaces", CD, "const e = eng(), spaces = App.state.plan.beds.filter(b => b.active !== false && !e.isPool(b));", "const e = eng(), spaces = App.state.plan.beds.filter(b => b.active !== false);"),
 ("#130: a newer plan is not a row of Loose ends", PN, "    if (root.LRFCard && root.LRFCard.on()) rows.push(...noticeRows());", "    void noticeRows;"),
 ("#130: Work records a job a day after the day picked", CD, "x = App.recordWork([{ id: p.id, kind: st.kind }], { date: value }), sown = x && closes.after();", "x = App.recordWork([{ id: p.id, kind: st.kind }], { date: iso(E.addDays(E.s2d(value), 1)) }), sown = x && closes.after();"),
 ("#130: Work's calendar says nothing of the plan's day", CD, "${by > 0 ? 'late' : 'early'} (planned ${day(planned)})`", "${by > 0 ? 'late' : 'early'}`"),
 ("#130: Take back on the card takes nothing back", CD, "const x = App.takeBackWork([{ id: p.id, kind: st.kind }]);", "const x = null;"),
 ("#130: the sowing is recorded with the plan's seed, not what is typed", CD, "App.recordSowing(p.id, { date: value, quantity: used.value })", "App.recordSowing(p.id, { date: value, quantity: s.estimate })"),
 ("#130: the sowing's calendar says nothing of the stock", CD, "value, planned), h('p', note.textContent)],", "value, planned)],"),
 ("#130: Mark as failed… is not in the card's ⋯", CD, "        canFail ? ['fail', 'Mark as failed…',", "        false ? ['fail', 'Mark as failed…',"),
 ("#130: a failure is marked the day before the day picked", CD, "const x = App.markFailed(p.id, value);", "const x = App.markFailed(p.id, iso(E.addDays(E.s2d(value), -1)));"),
 ("#130: the failure's calendar says nothing before a day is picked", CD, "root.LRFPanels.failSays(p, value))]", "'')]"),
 ("#130: a failed planting's card does not say so", CD, "      failedOn ? h('div.card-failed'", "      false ? h('div.card-failed'"),
 ("#130: Take the mark off does nothing", CD, "          const done = App.markFailed(p.id, null);", "          const done = null;"),
 ("#130: Mark as failed… is not at the foot of Work", CD, "sowPart(p), failPart(p)]);", "sowPart(p)]);"),
 ("#130 review: an answer said in an opening's card is lost as the new planting is picked", CD, "if (acting && sel && said.press === pressNo) said = { ...said, key: keyOf(sel) }; else said = null;", "said = null;"),
 ("#130 review: Planting details closes the rows when all are open", CD, "    for (const n of ROWS) opened.add(n);\n", "    const all = ROWS.every(n => opened.has(n)); for (const n of ROWS) { if (all) opened.delete(n); else opened.add(n); }\n"),
 ("#130 review: “⋯ → Planting details…” opens nothing", CD, "['full', 'Planting details…', () => { App.select({ type: 'planting', id: p.id }); openFull(); }],", "['full', 'Planting details…', () => App.select({ type: 'planting', id: p.id })],"),
 ("#130 review: the sowing's Take it back on the card does nothing", CD, "        const x = App.takeBackSowing(p.id);", "        const x = null;"),
 ("#130 review: Edit layout closed during a walk leaves it hanging", CD, "    if (was && !layoutOn && walking) {", "    if (false) {"),
 ("#130 review: Escape on Edit layout's hint closes Edit layout", ME, "      if (hint) { hint.click(); hint.focus(); return; }", "      void hint;"),
 ("#130 review: the tick turned leaves Edit layout's bar as it was", CD, "    if (root.LRFMapEdit && root.LRFMapEdit.on()) root.LRFMapEdit.redrawBar();", "    void 0;"),
 ("#130 review: a mend's answer does not name the bed it mended", CD, "text: `${App.bedLabel(done)}: ${said.text}`,", "text: said.text,"),
 ("#130 review: a mend's Undo leaves the card on the next bed", CD, "run: () => { App.undo(); walk(at); } }", "run: () => App.undo() }"),
 ("#130 review: the walk keeps the date it moved to", CD, "    if (back && back.give && E.d2s(App.state.date) !== back.give) App.setDate(E.s2d(back.give));", "    void back;"),
 ("#130 review: pictures missing are no row of Loose ends", PN, "    if (photos.firstChild) {", "    if (false) {"),
 ("#130 review: the sheet's Add photos opens no file picker", PN, "confirmLabel: 'Add photos…', detail: list })) $('photosFile').click();", "confirmLabel: 'Add photos…', detail: list })) void 0;"),
 ("#130 review: the card's mend into Edit layout picks one bed of the garden", PN, "run: () => root.LRFMapEdit.open({ bedIds: mates.map(b => b.id),", "run: () => root.LRFMapEdit.open({ bedIds: mates.slice(0, 1).map(b => b.id),"),
 ("#130 second reading: a mend on a bed picked on the map starts the walk with no date to give back", CD, "    walk(at < items.length ? at : 0);   // a mend", "    walking = true; walk(at < items.length ? at : 0);   // a mend"),
 ("#130 second reading: the walk's own moves take the place of his date", CD, "if (E.validDate(x.date)) { walkMoving = true; try { App.setDate(x.date); } finally { walkMoving = false; } }", "if (E.validDate(x.date)) App.setDate(x.date);"),
 ("#130 second reading: a date he sets mid-walk is not kept", CD, "if (walking && walkDate && !walkMoving) walkDate.give = E.d2s(App.state.date); ", ""),
 ("#130 second reading: an answer goes with any pick (the reviewer's)", CD, "if (acting && sel && said.press === pressNo) said = { ...said, key: keyOf(sel) };", "if (sel) said = { ...said, key: keyOf(sel) };"),
 ("#130 second reading: an answer goes with a pick made within a second", CD, "if (acting && sel && said.press === pressNo) said = { ...said, key: keyOf(sel) };", "if (acting && sel && Date.now() - said.at < 1000) said = { ...said, key: keyOf(sel) };"),
 ("#130 second reading: Edit layout closed by a change of view sends him back to the Map", CD, "if (settleList().length && inView()) walk(walkAt);", "if (settleList().length) { if (!inView()) App.setView('map'); walk(walkAt); }"),
 ("#130 second reading: a view where the card does not stand leaves the walk going", CD, "if (walking && !inView()) endWalk(); draw(); });", "draw(); });"),
 ("#128 with #130: a bed opened from Find (or the map) picks nothing for the card", CD, "    App.select({ type: 'bed', id: bedId });\n", ""),
 ("#128 with #130: a planting found opens nothing", FD, "    App.select({ type: 'planting', id });\n", ""),
 ("Codex's fourth reading: the card's growing space moves nothing", CD, "onchange: ev => { if (!App.place({ plantingId: p.id }, ev.target.value, E.s2d(p.date), { noSwap: true })) draw(); } });", "onchange: () => draw() });"),
 ("#130 with #129: an opening on the bed's card opens nothing", CD, "      onclick: () => App.select({ type: 'opening', id: o.id, bedId: bed.id, fromBedSeason: true }) },", "      onclick: () => {} },"),
 ("#130 with #129: Tasks' Show on the map picks nothing", SV, "App.setDate(m.r.field); App.select({ type: 'planting', id: m.p.id }); }", "App.setDate(m.r.field); }"),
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
copy = scratch / "mutant-trycard"; caught, missed, broken = [], [], []
for name, rel, was, new in ([(None, None, None, None)] if faults else []) + faults:
    if copy.exists(): shutil.rmtree(copy)
    shutil.copytree(app, copy, ignore=shutil.ignore_patterns("dev"))
    if name is not None:
        f = copy / rel; s = f.read_text(encoding="utf-8")
        if s.count(was) != 1 or was == new: broken.append((name, s.count(was))); print(f"BROKEN {name} :: the text to change is there {s.count(was)} times", flush=True); continue
        f.write_text(s.replace(was, new), encoding="utf-8")
    out = alone([sys.executable, "-I", str(tests / "trycard_check.py"), str(copy), str(scratch / "mutant-trycard-shots")], 600)[0]
    try: d = json.loads(out[out.rfind('{"passed"'):]); names = [x["name"] if isinstance(x, dict) else str(x) for x in d["failed"]]; ran = True
    except Exception: names = []; ran = False; print("   no result: " + out[-300:].replace("\n", " "), flush=True)
    if name is None: already = unfaulted(names, ran); continue
    fails = len(names); names = [n for n in names if already is not None and n not in already]
    (caught if names else missed).append(name)
    print(("caught " if names else "MISSED ") + name + " :: " + ("; ".join(names[:2])[:200] if names or not fails else "(only what fails with no fault in it too)"), flush=True)
print(json.dumps({"mode": mode, "faults": len(faults), "caught": len(caught), "missed": missed, "broken": [b[0] for b in broken]}))
