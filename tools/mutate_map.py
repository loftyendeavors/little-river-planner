"""Deliberate faults in the map build, each of which a named check has to catch.

usage: python3 -I mutate_map.py <app-dir> <scratch-dir> <tests-dir> [node | page | list] [words...]
  node: faults in js/mapgeo.js, caught by mapgeo_test.cjs (seconds each)
  page: faults in map.js, mapedit.js, rails.js, app.js, panels.js and the style sheet, caught by map_check.py (about a minute each).
  ground: faults in a garden's own ground (#180), in map.js and mapedit.js, caught by ground_check.py (about half a minute each).
  list: how many faults there are of each kind, and nothing else.
  FROM=0 TO=5 runs a part of them.
A fault that no named line catches is a hole in the checks, and is reported as MISSED.
"""
import json, os, shutil, signal, subprocess, sys, time

app, scratch, tests = [os.path.abspath(a) for a in sys.argv[1:4]]
mode = sys.argv[4] if len(sys.argv) > 4 else 'node'
words = [w.lower() for w in sys.argv[5:]]


def alone(cmd, timeout, env=None, cwd=None):
    """Runs one check in a process group of its own. When it is done or out of time, that group is stopped, and so is whatever it
    started and left behind (known by a mark put in its environment): its own browsers and services, and nobody else's."""
    mark = 'LRF_FAULT_RUN=%d.%d' % (os.getpid(), time.time_ns())
    p = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, cwd=cwd, env={**(env or os.environ), **dict([mark.split('=')])}, start_new_session=True)
    try: out, err = p.communicate(timeout=timeout)
    except subprocess.TimeoutExpired:
        os.killpg(p.pid, signal.SIGTERM)   # the browser's driver closes its browsers when it is asked to stop
        try: out, err = p.communicate(timeout=10)
        except subprocess.TimeoutExpired: os.killpg(p.pid, signal.SIGKILL); out, err = p.communicate()
        out += '\ntimed out'
    try: os.killpg(p.pid, signal.SIGKILL)
    except OSError: pass
    for pid in [x for x in (os.listdir('/proc') if os.path.isdir('/proc') else []) if x.isdigit()]:
        try:
            if mark.encode() in open('/proc/%s/environ' % pid, 'rb').read().split(b'\0'): os.kill(int(pid), signal.SIGKILL)
        except OSError: pass
    return out, err

NODE = [
    ('a quarter turn is not taken as the same line', 'return Math.min(d, 90 - d); };', 'return d; };', 'quarter turn still lies'),
    ('frames are not set upright', "const upright = angle => { const a = (((angle + 45) % 90) + 90) % 90 - 45; return Object.is(a, -0) ? 0 : a; };", "const upright = angle => angle;", 'set upright'),
    ('a turned bed keeps its unturned box', 'return [(c * shape.W + s * shape.L) / 2, (s * shape.W + c * shape.L) / 2];', 'return [shape.W / 2, shape.L / 2];', 'as wide as it was long'),
    ('touching counts as overlapping', 'if (a1 <= b0 || b1 <= a0) return false;', 'if (a1 < b0 || b1 < a0) return false;', 'share an edge'),
    ('only the first bed’s sides are tried', 'for (const poly of [A, B]) {\n      for (let i = 0; i < 2; i++) {', 'for (const poly of [A]) {\n      for (let i = 0; i < 2; i++) {', 'a side of either one'),
    ('towers judged as squares', 'if (p.round && q.round) return Math.hypot(p.x - q.x, p.y - q.y) < (p.W + q.W) / 2;', '', 'judged as circles'),
    ('an old overlap is not left alone', 'return still.filter(s => overlaps(after, s, slack) && !(before && overlaps(before, s, slack)));', 'return still.filter(s => overlaps(after, s, slack));', 'came with the plan'),
    ('paths read between beds that share no length', 'const next = sorted.slice(i + 1).find(o => o[b0] < sorted[i][b1] && sorted[i][b0] < o[b1] && o[a0] >= sorted[i][a1] - 1e-6);', 'const next = sorted.slice(i + 1).find(o => o[a0] >= sorted[i][a1] - 1e-6);', 'share no length'),
    ('a path kept with any bed, not the next one', "if (key === a0 && s === before) for (const gap of gapsBefore)", "if (key === a0 && s[b0] < mv[b1] && mv[b0] < s[b1]) for (const gap of (paths[axis] || []).concat(gapsBefore))", 'next space along'),
    ('the row’s own path is not carried on', "return gap > 1e-6 ? [gap] : paths[axis] || [];", "return paths[axis] || [];", 'row’s own path'),
    ('middles line up with edges', 'if ((key === a) !== (k === a)) continue;', '', 'a middle only'),
    ('a turn ignores the neighbours', 'for (const o of others) for (let k = 0; k < 4; k++) tryAt(o + 90 * k);', '', 'neighbour’s line'),
    ('a turn does not settle on whole degrees', "return best == null ? { angle: turn(Math.round(angle)), snapped: false }", "return best == null ? { angle: turn(angle), snapped: false }", 'whole degree'),
    ('lining up goes to the far edge', "const b = box(shape, angle), d = all[where] - b[where];", "const b = box(shape, angle), d = all[where[0] + '1'] - b[where];", 'starting on the same line'),
    ('even spacing forgets the beds’ own widths', 'const gap = path != null ? path : (rows[rows.length - 1].b[a1] - rows[0].b[a0] - sizes) / (rows.length - 1);', 'const gap = path != null ? path : (rows[rows.length - 1].b[a1] - rows[0].b[a0]) / (rows.length - 1);', 'keeps the two ends'),
    ('rows flip a bed end for end', "const rot = offAxis(shape.rot || 0, angle) < 1e-6 ? shape.rot || 0 : angle,", "const rot = angle,", 'keeps its own turn'),
    ('rows forget the end gap', 'v += tallest + endGap;', 'v += tallest;', 'past the end gap'),
    ('a turned group does not turn its beds', 'out.set(shape.id, { x: cx + x, y: cy + y, rot: turn((shape.rot || 0) + by) });', 'out.set(shape.id, { x: cx + x, y: cy + y, rot: shape.rot || 0 });', 'turned a quarter turn'),
    ('a stretched bed grows from its middle', "return { ...shape, x: shape.x + x, y: shape.y + y, W: along ? shape.W : grown, L: along ? grown : shape.L };", "return { ...shape, W: along ? shape.W : grown, L: along ? grown : shape.L };", 'leaves the other end'),
    ('a block is filled without counting the last path', 'Math.floor((span + pathFt + 1e-9) / (bedFt + pathFt))', 'Math.floor((span + 1e-9) / (bedFt + pathFt))', 'short way'),
    ('lengths are not brought to half feet', 'const length = Math.floor(run / roundTo + 1e-9) * roundTo;', 'const length = run;', 'whole half feet'),
    ('the beds of a block are not centred', 'const offset = (-used / 2 + bedFt / 2 + i * (bedFt + pathFt)) * pxPerFt;', 'const offset = (bedFt / 2 + i * (bedFt + pathFt)) * pxPerFt;', 'centred in the block'),
    ('the next bed ignores the row’s step', "if (Math.hypot(dx, dy) > 1e-6 && offAxis(last.rot || 0, prev.rot || 0) < 2) return { x: last.x + dx, y: last.y + dy, rot: last.rot || 0 };", "", 'one step past the last'),
    ('a name in use is given again', "if (!used.has(name)) { used.add(name); out.push(name); }", "out.push(name);", 'already in use'),
    ('beds are numbered across only', "return rows.sort((p, q) => (Math.abs(p.b.v - q.b.v) > tall / 2 ? p.b.v - q.b.v : p.b.u - q.b.u)).map(r => r.shape);", "return rows.sort((p, q) => p.b.u - q.b.u).map(r => r.shape);", 'numbered as they read'),
    ('containers are never given up', 'if (other.item.from <= item.to && item.from <= other.item.to) for (const i of other.at) taken[i] = 1;', 'for (const i of other.at) taken[i] = 1;', 'finished one left'),
    ('a place chosen by hand is taken even when held', 'if (want > 0 && Number.isInteger(item.pin) && freeRun(item.pin)) at = item.pin;', 'if (want > 0 && Number.isInteger(item.pin) && item.pin + want <= size) at = item.pin;', 'already stands there'),
    ('crops are seated by name', "const order = [...items].sort((a, b) => a.from - b.from || String(a.id).localeCompare(String(b.id)))", "const order = [...items].sort((a, b) => String(a.id).localeCompare(String(b.id)))", 'not by its name'),
    ('a crop with no run long enough gets nothing', "else for (let i = 0; i < size && mine.length < want; i++) if (!taken[i]) mine.push(i);", "", 'free containers there are'),
    # a ground traced dot by dot (#213)
    ('an outline’s area is doubled', 'return Math.abs(a) / 2;', 'return Math.abs(a);', '300 sq ft'),
    ('the closing side is not read', 'const q = pts[(i + 1) % pts.length];', 'const q = pts[Math.min(i + 1, pts.length - 1)];', 'closing side last'),
    ('sides that cross are taken', 'if (segsMeet(pts[i], pts[(i + 1) % n], pts[j], pts[(j + 1) % n])) return', 'if (false) return', 'sides cross'),
    ('a pot partly outside the outline counts', 'if (!c.every(p => inOutline(pts, p))) return false;', 'if (!c.some(p => inOutline(pts, p))) return false;', '132 pots'),
    ('the pot grid starts a gap in', 'const a = u0 + i * (potW + gap), b = v0 + j * (potL + gap);', 'const a = u0 + gap + i * (potW + gap), b = v0 + gap + j * (potL + gap);', 'first corner'),
    ('the outline is kept about its first dot', 'const cu = (Math.min(...us) + Math.max(...us)) / 2,', 'const cu = us[0],', 'about its middle'),
    ('a dot of the outline inside a space is let pass', 'if (pts.some(strictly)) return false;', '', 'notch'),
    ('a side through a space is let pass', 'if (o1 && o2 && o3 && o4 && o1 !== o2 && o3 !== o4) return false;', '', 'gap of a U'),
    ('an outline set about its middle keeps the old box', 'w: r2(Math.max(...ou) - Math.min(...ou)), l: r2(Math.max(...ov) - Math.min(...ov)), outline: out', 'w: ground.w, l: ground.l, outline: out', 'read from its dots'),
    ('an outline set about its middle moves its dots', 'const out = outline.map(([u, v]) => [r2(u - cu), r2(v - cv)])', 'const out = outline.map(([u, v]) => [r2(u - cu + 0.006), r2(v - cv)])', 'read from its dots'),
    ('the photo’s scale is upside down', 'return px > 0 && feet > 0 ? feet / px : null;', 'return px > 0 && feet > 0 ? px / feet : null;', 'two points'),
    # a garden's own ground (#180)
    ('pots are counted with a gap past the last one', 'Math.floor((room + gap) / (pot + gap) + 1e-9)', 'Math.floor(room / (pot + gap) + 1e-9)', 'past the last pot'),
    ('pots are counted with no gap between them', "const gap = gapFt > 0 ? gapFt : 0,", "const gap = 0,", '160 pots'),
    ('a ground narrower than a pot holds one', "(room > 0 && pot > 0 ? Math.max(0, Math.floor(", "(pot > 0 ? Math.max(1, Math.floor(", 'holds none'),
    ('the ground grows from its middle', "if (su) { w = r2(feet(su[1], ground.W / 2, lu)); shape = stretch(shape, 'u' + su[1], w * k - shape.W); }", "if (su) { w = r2(feet(su[1], ground.W / 2, lu)); shape = { ...shape, W: w * k }; }", 'side not dragged stays'),
    ('the ground is not brought to half feet', "Math.max(least, Math.round(((side === '1' ? pos : -pos) + half) / k / step) * step)", "Math.max(least, ((side === '1' ? pos : -pos) + half) / k)", 'in half feet'),
    ('a corner sets the width only', "if (sv) { l = r2(", "if (false) { l = r2(", 'a corner sets both'),
    ('the ground turns inside out', "Math.max(least, Math.round(", "(0, Math.round(", 'inside out'),
    ('a ground holds what sticks out of it when turned', "const b = box(s, outer.rot || 0); return", "const b = box(s, s.rot || 0); return", 'not one that sticks out'),
    ('a ground has no slack at its edge', "return b.u0 >= o.u0 - slack && b.u1 <= o.u1 + slack", "return b.u0 >= o.u0 && b.u1 <= o.u1", 'hair of slack'),
]

# (name, file, find, replace, words of the check that must fail)
PAGE = [
    ('the view jumps instead of gliding', 'js/map.js', "if (calm() || !(ms > 0) || !rect.width) {", "if (true) {", 'zoom button is eased'),
    ('the mouse wheel lags a frame behind the hand', 'js/map.js', "    cancelAnimationFrame(chase.raf); chase.raf = 0; chase.last = 0;\n    chaseStep(now);", "    cancelAnimationFrame(chase.raf); chase.last = 0;\n    chase.raf = requestAnimationFrame(chaseStep);", 'mouse wheel starts the zoom at once'),
    ('the mouse wheel jumps the whole notch in one frame', 'js/map.js', "chase.t = now; chase.tau = calm() ? 0 : fine ?", "chase.t = now; chase.tau = true ? 0 : fine ?", 'mouse wheel starts the zoom at once'),
    ('a notch of the wheel is a larger step than it was', 'js/map.js', "const WHEEL = { step: 1.25,", "const WHEEL = { step: 1.4,", 'mouse wheel starts the zoom at once'),
    ('the wheel zooms about the middle of the map', 'js/map.js', "function onWheel(e) { e.preventDefault(); settle(); zoomAt(e.clientX, e.clientY, Math.exp(", "function onWheel(e) { e.preventDefault(); settle(); const r = $('map').getBoundingClientRect(); zoomAt(r.left + r.width / 2, r.top + r.height / 2, Math.exp(", 'zooms about the pointer'),
    ('a resized window is not fitted again', 'js/map.js', "(!view.fitted || !view.moved)) fit();", "!view.fitted) fit();", 'made smaller is fitted again'),
    ('a moved view is fitted over', 'js/map.js', "view.x = to.x; view.y = to.y; view.z = to.z; view.moved = true; returnTo = null; revealDue = false;\n    applyView();", "view.x = to.x; view.y = to.y; view.z = to.z; returnTo = null; revealDue = false;\n    applyView();", 'zoomed is left alone'),
    ('crates are filled in order of the day again', 'js/map.js', "const c = geo.cells, mine = seatsOf(bed, c.count).get(id) || [], group", "const c = geo.cells, mine = Array.from({ length: Math.min(c.count - used, Math.max(1, Math.round(r.len))) }, (_, i) => used + i), group", 'keeps the same containers'),
    ('a crop is set down on containers that are held', 'js/map.js', "free: got.length === now.length && got[0] === start && got[got.length - 1] === start + now.length - 1 };", "free: true };", 'went in earlier holds'),
    ('a crop dragged in its own group goes nowhere', 'js/map.js', "if (to && spot.bedId === to.p.bedId) {", "if (false) {", 'could be dragged to free containers'),
    ('the edit of the map’s own settings is not an edit', 'js/app.js', "if (op.kind === 'map') { next.map = to || {}; continue; }   // the photo's scale and the like (mapedit.js)", "if (op.kind === 'map') { continue; }", 'sets the photo’s scale'),
    ('the plan’s panel stays up while the ground is edited', 'css/app.css', "body[data-layout] .library > :not(#layoutSide), body[data-layout] #inspectorBody { display: none; }", "body[data-layout] .library > :not(#layoutSide) { display: none; }", 'turns the map into a drawing'),
    ('the map pans under a bed being dragged', 'js/mapedit.js', "    e.stopImmediatePropagation(); e.preventDefault();\n    settleNudge();", "    settleNudge();", 'stays still while a bed is dragged'),
    ('nothing lines up', 'js/mapedit.js', "return Geo.snap(box, still, 7 / M.zoom(),", "return Geo.snap(box, [], 7 / M.zoom(),", 'settles on the row’s own path'),
    ('one space may lie on another', 'js/mapedit.js', "      const hit = Geo.newOverlaps(shape, M.shapeOf(id), still, slack);\n      if (hit.length) return { id, on: hit[0].id };", "", 'dropped on its neighbour goes back'),
    ('an end is dragged in tenths', 'js/mapedit.js', "const step = e.altKey ? 0.1 : 0.5,", "const step = 0.1,", 'lengthens the bed by 3 ft'),
    ('a stretched bed grows both ways', 'js/mapedit.js', "const grown = Geo.stretch(x, d.side, ft * k - size);", "const grown = { ...x, [along ? 'L' : 'W']: ft * k };", 'the other end stays'),
    ('a neighbour’s length is not taken', 'js/mapedit.js', "if (hit) { ft = hit.v; same = hit.b; }", "", 'takes theirs'),
    ('a group turns each bed about itself', 'js/mapedit.js', "d.after = new Map([...Geo.turnAbout([...d.before.values()], d.cx, d.cy, by)].map(([id, p]) => [id, { ...d.before.get(id), ...p }]));", "d.after = new Map([...d.before].map(([id, x], i) => [id, { ...x, rot: Geo.turn(x.rot + by + i) }]));", 'turns as one'),
    ('the arrows move the planning date as well', 'js/mapedit.js', "      stop();   // while the layout is being edited the arrows move ground, not the planning date", "", 'leave the planning date alone'),
    ('every arrow press is its own step', 'js/mapedit.js', "clearTimeout(n.timer); n.timer = setTimeout(settleNudge, 650);", "settleNudge();", 'as one step once the keys rest'),
    ('a copy keeps the name it was copied from', 'js/mapedit.js', "name = Geo.nextNames(taken, 1, String(bed.bed))[0]; taken.push(name);", "taken.push(name);", 'sets down a copy'),
    ('Alt-drag moves the bed itself', 'js/mapedit.js', "const done = d.copy ? copyTo(d.ids, d.after) : change(", "const done = false ? copyTo(d.ids, d.after) : change(", 'sets down a copy'),
    ('a bed with plantings can be removed', 'js/mapedit.js', "const held = beds.map(b => ({ b, n: eng().plantingsIn(b.id).length })).filter(x => x.n);", "const held = [];", 'holds plantings cannot be removed'),
    ('nothing is too long for its bed', 'js/rails.js', "if (t1.over && !t0.over) return { kind: 'too-long', p: now, r: t1.r };", "", 'cannot be made shorter than what is planted'),
    ('the next bed is set on top of the last', 'js/mapedit.js', "const at = Geo.nextInRow(lined, typical().pathFt * k),", "const at = { x: lined[lined.length - 1].x + 400, y: lined[lined.length - 1].y, rot: lined[lined.length - 1].rot },", 'past the end of the row'),
    ('a block over taken ground can be made', 'js/mapedit.js', "disabled: !made.beds.length || !!made.on, onclick: createGarden }", "disabled: !made.beds.length, onclick: createGarden }", 'cannot be made'),
    ('a new garden’s beds are not numbered', 'js/mapedit.js', "bed: String(i + 1), gardenId: garden.id, type: 'IG'", "bed: '1', gardenId: garden.id, type: 'IG'", 'creates the garden and its beds'),
    ('spacing ignores the figure typed', 'js/mapedit.js', "act('leSpread', 'Space them this far apart', 'Side by side, each a path from the last; the first one stays', () => spaceOut('u', +across.value)),", "act('leSpread', 'Space them this far apart', 'Side by side, each a path from the last; the first one stays', () => spaceOut('u', 1)),", 'sets every path to the figure typed'),
    ('numbering follows the order of picking', 'js/mapedit.js', "const list = Geo.reading(shapes(S.picked), frameNow()), changes = new Map();", "const list = shapes(S.picked), changes = new Map();", 'Number in order'),
    ('a typed width may lay beds on each other', 'js/mapedit.js', "    const bad = clash(after, false);\n    if (bad) { App.refuse(`${clashText(bad)} at that size: nothing was changed.`); refresh(); return; }\n    if (!change(`Change ${describe(beds.map(b => b.id))}", "    if (!change(`Change ${describe(beds.map(b => b.id))}", 'would lay the beds on each other'),
    ('drawing a garden smaller changes its beds’ real width', 'js/mapedit.js', "if (!change(`Draw ${garden.name} at ${num(percent, 1)}%`, new Map([...moves].map(([id, p]) => [id, p])),", "if (!change(`Draw ${garden.name} at ${num(percent, 1)}%`, new Map([...moves].map(([id, p]) => [id, { ...p, w: round2(bedOf(id).w * k / was) }])),", 'real sizes do not change'),
    ('the measure reads map pixels', 'js/mapedit.js', "const feetBetween = t => `${num(Math.hypot(t.a[0] - t.b[0], t.a[1] - t.b[1]) * M.feetPerPx(), 1)} ft`;", "const feetBetween = t => `${num(Math.hypot(t.a[0] - t.b[0], t.a[1] - t.b[1]), 1)} ft`;", 'reads its length in feet'),
    ('Escape leaves the mode with a bed still picked', 'js/mapedit.js', "      else if (hasOtherPicks()) pick([]);\n      else close(!!S.returnBed);", "      else close(!!S.returnBed);", 'stays in the mode'),
    ('Escape in the new garden’s form only leaves the field', 'js/mapedit.js', "else if (S.tool || S.draft || S.tape) { if (typing) e.target.blur(); S.tool = null; S.draft = null; S.tape = null; refresh(); }", "else if (typing) e.target.blur();\n      else if (S.tool || S.draft || S.tape) { S.tool = null; S.draft = null; S.tape = null; refresh(); }", 'leaves the new garden without making it'),
    ('leaving the mode leaves the map locked', 'js/mapedit.js', "    M.lock(false);\n    button.setAttribute('aria-pressed', 'false');", "    button.setAttribute('aria-pressed', 'false');", 'opens its panel as before'),
    ('the bed’s panel has no way into the mode', 'js/card.js', "readOnly ? null : h('button.btn.small', { type: 'button', id: 'bedLayoutEdit'", "true ? null : h('button.btn.small', { type: 'button', id: 'bedLayoutEdit'", 'opens the mode with that bed picked'),
    ('a length can be typed in the bed’s panel again', 'js/panels.js', "h('div.stats.dims', { id: 'bedDims', 'aria-label': 'Size of this space' }, dims),", "h('div.stats.dims', { id: 'bedDims', 'aria-label': 'Size of this space' }, dims), soil ? h('input', { type: 'number', id: 'fBedL', value: bed.l, onchange: e => App.updateBeds([bed.id], { l: +e.target.value }, 'Change length') }) : null,", 'holds nothing that changes it'),
    ('“Change this bed’s size…” is back beside the link', 'js/card.js', "onclick: () => root.LRFMapEdit.open({ bedId: bed.id, returnToBed: true }) }, 'Edit layout'),", "onclick: () => root.LRFMapEdit.open({ bedId: bed.id, returnToBed: true }) }, 'Edit layout'), h('button.link', { type: 'button', id: 'bedSizeEdit' }, 'Change this bed’s size…'),", 'holds nothing that changes it'),
    ('the link opens the mode with nothing picked', 'js/card.js', "onclick: () => root.LRFMapEdit.open({ bedId: bed.id, returnToBed: true }) }, 'Edit layout')", "onclick: () => root.LRFMapEdit.open({}) }, 'Edit layout')", 'opens the mode with that bed picked'),
    ('the header’s counts open their lists behind the layout', 'js/mapedit.js', "count.addEventListener('click', () => { if (S.on) close(); }, true);", "count.addEventListener('click', () => {}, true);", 'count to settle leaves the layout'),
    ('only the count to settle leaves the layout', 'js/mapedit.js', "for (const id of ['waitBadge', 'settleBadge']) { const count = $(id);", "for (const id of ['settleBadge']) { const count = $(id);", 'count to place leaves the layout'),
    ('another view leaves the mode on', 'js/mapedit.js', "App.on('view', () => { if (S.on && App.state.view !== 'map') close(); });", "", 'another view ends the editing'),
]

# a garden's own ground (#180), caught by ground_check.py: (name, file, find, replace, words of the check that must fail)
GROUND = [
    ('a whole garden has no grips', 'js/mapedit.js', "if (gbox && !S.nudge && (!busy || d.kind === 'ground' || d.kind === 'fit')) {", "if (false) {", 'eight grips'),
    ('a garden of one group is not stretched', 'js/mapedit.js', "const sized = whole && !(list.length === 1 && firstBed && kindOf(firstBed) === 'bed');", "const sized = whole && list.length > 1;", 'eight grips'),
    ('a dragged side saves the box it started from', 'js/mapedit.js', "setGround(d.garden, d.shape, `Set ${d.garden.name}’s ground to", "setGround(d.garden, d.box, `Set ${d.garden.name}’s ground to", 'side dragged out sets'),
    ('a dragged side moves in tenths', 'js/mapedit.js', "const d = S.drag, step = e.altKey ? 0.1 : 0.5;", "const d = S.drag, step = 0.1;", 'side dragged out sets'),
    ('the card by the pointer leaves out the area', 'js/mapedit.js', "h('small', `${num(d.shape.w * d.shape.l)} sq ft · ", "h('small', `", 'W × L ft and the area'),
    ('the plate ignores the ground', 'js/map.js', "} else if (ground) {\n        plates.append(", "} else if (false) {\n        plates.append(", 'plate is drawn to its ground'),
    ('the ground is saved in map pixels', 'js/mapedit.js', "w: round2(shape.W / k), l: round2(shape.L / k) });", "w: round2(shape.W), l: round2(shape.L) });", 'side dragged out sets'),
    ('setting the ground sets the beds’ width too', 'js/mapedit.js', "} else delete next.ground;\n    if (JSON.stringify(next) === JSON.stringify(garden) || !change(label, new Map(), [", "} else delete next.ground;\n    if (JSON.stringify(next) === JSON.stringify(garden) || !change(label, new Map(inGarden(garden.id).map(b => [b.id, { w: (+b.w || 0) + 1 }])), [", 'changes no bed'),
    ('a typed size keeps the near side, not the middle', 'js/mapedit.js', "const box = groundBox(garden), shape = { ...box, [field === 'w' ? 'W' : 'L']: value * groundK(garden) };", "const box = groundBox(garden), shape = Geo.stretch(box, field === 'w' ? 'u1' : 'v1', value * groundK(garden) - (field === 'w' ? box.W : box.L));", 'about its middle'),
    ('a ground smaller than its spaces is taken', 'js/mapedit.js', "if (small && !Geo.holds(shape, shapes(ownIds), slack)) return { small: true };", "", 'too small to hold'),
    ('a ground may cover another garden’s space', 'js/mapedit.js', "    return hit.length ? { on: hit[0].id } : null;\n  }\n  const groundText", "    return null;\n  }\n  const groundText", 'would cover another'),
    ('the pots are offered before there is a ground', 'js/mapedit.js', "fit = set && groups.length === 1 ? potsOf(garden, groups[0]) : null;", "fit = groups.length === 1 ? Geo.potsFit(w, l, ...eng().ctDims(eng().ctOf(groups[0])), 0) : null;", 'no count of pots'),
    ('the pots are set by themselves', 'js/mapedit.js', "    if (fit) {\n      sec.append(", "    if (fit && fit.count && groups[0].count !== fit.count) setTimeout(() => fillGround(garden, groups[0]));\n    if (fit) {\n      sec.append(", 'without setting it'),
    ('the pots button leaves the columns', 'js/mapedit.js', "count: fit.count, potLayout: { ...(bed.potLayout || {}), columns: fit.columns } }]]))) refresh();", "count: fit.count }]]))) refresh();", 'sets the count and the containers side by side'),
    ('the pots button leaves the group where it was', 'js/mapedit.js', "new Map([[bed.id, { x: g.x, y: g.y, rot: g.rot, count: fit.count,", "new Map([[bed.id, { count: fit.count,", 'centres the group'),
    ('Shift on a corner stretches the ground', 'js/mapedit.js', "if (e.shiftKey && side.length === 4) {", "if (false) {", 'Shift on a corner'),
    ('a nudged garden leaves its ground', 'js/mapedit.js', "if (!change(`Nudge ${describe(n.ids)}`, new Map([...n.after].map(([id, x]) => [id, { x: x.x, y: x.y, rot: x.rot }])), c ? [c.op] : [])) refresh();", "if (!change(`Nudge ${describe(n.ids)}`, new Map([...n.after].map(([id, x]) => [id, { x: x.x, y: x.y, rot: x.rot }])))) refresh();", 'nudged carries its ground'),
    ('a copied garden’s ground stays on the original', 'js/mapedit.js', "        g.ground = c.op.after.ground;\n", "", 'copy of a whole garden'),
    ('“Draw round its spaces” keeps the ground', 'js/mapedit.js', "    } else delete next.ground;\n", "    }\n", 'Draw round its spaces'),
    ('a space may be set out past its ground', 'js/mapedit.js', "return { id, ground: g.id, out: true }; }", "{} }", 'past its garden'),
    ('another garden’s space may go onto a ground', 'js/mapedit.js', "        else if (Geo.overlaps(ground, shape, slack) && !(was && Geo.overlaps(ground, was, slack))) return { id, ground: g.id };\n", "", 'moved onto a ground'),
    ('Delete on a dot whose outline is gone falls through to the picked spaces', 'js/mapedit.js', "toast('That dot is gone: the outline changed. Nothing was removed.'); paint(); return true; }", "return false; }", 'Back to a rectangle, then Delete'),
    ('a picked dot is kept when its outline changes under it', 'js/mapedit.js', "    if (S.dot.sig !== outlineSig(garden.id)) {", "    if (false) {", 'undone under it'),
    ('the pots refusal tests the grid’s corners only', 'js/mapedit.js', "fits: !on || Geo.outlineHoldsShape(on, Geo.corners(shape)) };", "fits: !on || Geo.corners(shape).every(c => Geo.inOutline(on, c)) };", 'spans the gap'),
    ('the offer does not say the count now', 'js/mapedit.js', "`${num(now)} now, ${num(fit.count)} after, centred in the ground", "`centred in the ground", 'count now and the count after'),
    # a ground traced dot by dot (#213)
    ('the plate ignores the outline', 'js/map.js', "const traced = ground && outlineOf(garden);", "const traced = null;", 'plate follows the outline'),
    ('the first dot does not close the outline', 'js/mapedit.js', "pts.length >= 3 && Math.hypot(a[0] - b[0], a[1] - b[1]) <= 9", "pts.length >= 30 && Math.hypot(a[0] - b[0], a[1] - b[1]) <= 9", 'closes it'),
    ('no side’s length is shown while tracing', 'js/mapedit.js', "for (let i = 1; i < pts.length; i++) layer.append(word(", "for (let i = 1; i < 0; i++) layer.append(word(", 'length shown in feet'),
    ('an outline whose sides cross is taken', 'js/mapedit.js', "if (fault) { toast(`${fault}: nothing was changed.`); refresh(); return false; }", "", 'refused in words'),
    ('the pots are not clipped to the outline', 'js/mapedit.js', "(o ? Geo.potsFitIn(o, cw, cl, gap) :", "(false ? Geo.potsFitIn(o, cw, cl, gap) :", 'clipped to the outline'),
    ('the panel reads the box’s area', 'js/mapedit.js', "num(o ? Geo.outlineArea(o) : w * l)", "num(w * l)", 'area in sq ft'),
    ('a dragged dot saves the dots it started from', 'js/mapedit.js', "j === d.i ? at : q", "q", 'dot dragged moves'),
    ('the outline is saved in map pixels', 'js/mapedit.js', "const next = { ...garden, ground: rec };", "const next = { ...garden, ground: { ...rec, outline: on.map(p => p.map(round2)) } };", 'area in sq ft'),
    ('a rectangle ground gains an empty outline', 'js/mapedit.js', "if (Array.isArray(o) && +garden.ground.w > 0", "next.ground.outline = o || null; if (false && +garden.ground.w > 0", 'byte for byte'),
    ('a typed size leaves the outline as it was', 'js/mapedit.js', "[round2(u * next.ground.w / garden.ground.w), round2(v * next.ground.l / garden.ground.l)]", "[u, v]", 'stretches its outline'),
    ('a stretched outline is not held to the spaces', 'js/mapedit.js', "if (on && !holdsAll(garden, on)) { tell(", "if (false) { tell(", 'cut corner over a space'),
    ('a dot at a side’s middle is not added', 'js/mapedit.js', "[...p.slice(0, d.i + 1), [round2((a[0] + b[0]) / 2), round2((a[1] + b[1]) / 2)], ...p.slice(d.i + 1)]", "[...p.slice(0, d.i + 1), ...p.slice(d.i + 1)]", 'side’s middle adds a dot'),
    ('Delete removes the wrong dot', 'js/mapedit.js', "p.filter((_, j) => j !== i)", "p.filter((_, j) => j !== (i + 1) % p.length)", 'removes that dot alone'),
    ('an outline may lose its third dot', 'js/mapedit.js', "if (pts.length <= 3) { toast(", "if (pts.length <= 2) { toast(", 'keeps at least three'),
    ('back to a rectangle keeps the outline', 'js/mapedit.js', "const { outline, ...rect } = garden.ground;", "const { nothing, ...rect } = garden.ground;", 'drops the outline and keeps its box'),
    ('back to a rectangle loses the box', 'js/mapedit.js', "after: { ...garden, ground: rect } }", "after: { ...garden, ground: { ...rect, w: rect.w + 1 } } }", 'drops the outline and keeps its box'),
    ('a moved garden’s ground loses its outline', 'js/mapedit.js', "ground: { ...garden.ground, x: round2(shape.x), y: round2(shape.y), rot: round2(shape.rot) }", "ground: { w: garden.ground.w, l: garden.ground.l, x: round2(shape.x), y: round2(shape.y), rot: round2(shape.rot) }", 'keeps its outline'),
    ('a dragged dot moves another dot too', 'js/mapedit.js', "j === d.i ? at : q", "j === d.i ? at : [q[0] + (j ? 0 : 0.01), q[1]]", 'others unchanged'),
    ('a turned garden leaves its ground', 'js/mapedit.js', "Geo.turnAbout(list, cx, cy, angle - first.rot), true, true);", "Geo.turnAbout(list, cx, cy, angle - first.rot), true);", 'turned carries its ground'),
    # Edit layout typing, partial numbering, ground bounds on add/copy, netFit turn (#641)
    ('a blank Crates across snaps back instead of clearing', 'js/mapedit.js', "if (allowBlank) onset(null);", "if (false) onset(null);", 'blank Crates across'),
    ('Number in order on some beds repeats numbers from 1', 'js/mapedit.js', "if (/^\\d+$/.test(text)) high = Math.max(high, +text);", "if (false) high = Math.max(high, +text);", 'Number in order on some'),
    ('a bed added past its garden’s ground is not refused', 'js/mapedit.js', "const bad = groundHit(shape, last.gardenId, null);", "const bad = null;", 'Add a bed past its garden’s ground'),
    ('Copy beside a bed does not check its garden’s ground', 'js/mapedit.js', "const gBad = [...at].map(([id, x]) => {", "const gBad = [].map(([id, x]) => {", 'Copy beside a bed cannot land outside'),
    ('Alt-drag copy of a one-bed garden skips its ground', 'js/mapedit.js', "const whole = (!copy || after.size > 1) && ratios.length > 0", "const whole = ratios.length > 0", 'Alt-drag copy cannot land outside'),
    ('netFit leaves out the garden’s turn', 'js/mapedit.js', "const swap = swapFor(g.rot, rowsOf(bed));", "const swap = rowsOf(bed) === 'ew';", 'Lay out under nets agrees'),
]


def unfaulted(names, ran):
    """What the check does with no fault in it, which is looked at first. A line that fails then can catch nothing, and a check that gives no result can catch nothing at all."""
    if not ran: print('with no fault in it the check gives no result: nothing can be shown to be caught', flush=True); return None
    if names: print('with no fault in it the check already fails, so these lines catch nothing: ' + '; '.join(names)[:700], flush=True)
    return set(names)


def run_node():
    work = os.path.join(scratch, 'mut-node'); shutil.rmtree(work, ignore_errors=True); os.makedirs(work)
    src = open(os.path.join(app, 'js', 'mapgeo.js'), encoding='utf-8').read()
    faults = [f for f in NODE if not words or any(w in f[0].lower() for w in words)]
    faults = faults[int(os.environ.get('FROM', 0)):int(os.environ.get('TO', len(NODE)))]
    caught, missed, broken = [], [], []
    for name, find, repl, want in ([(None, '', '', '')] if faults else []) + faults:
        if name is not None and src.count(find) != 1:
            print('BROKEN ', name, '| the text to change is there', src.count(find), 'times', flush=True); broken.append(name); continue
        open(os.path.join(work, 'mapgeo.js'), 'w', encoding='utf-8').write(src.replace(find, repl) if name is not None else src)
        out = subprocess.run(['node', os.path.join(tests, 'mapgeo_test.cjs'), work], capture_output=True, text=True).stdout
        try:
            failed = [f['name'] for f in json.loads(out[out.rfind('{"passed"'):])['failed']]
        except Exception:
            failed = ['(the test did not report)']
        if name is None: already = unfaulted([f for f in failed if f != 'the test ran to its end' and not f.startswith('(the test did not')], not any(f == 'the test ran to its end' or f.startswith('(the test did not') for f in failed)); continue
        hit = [f for f in failed if want in f and already is not None and f not in already]
        if hit: caught.append(name); print('caught ', name, '→', hit[0][:90], flush=True)
        else: missed.append(name); print('MISSED ', name, '| failed instead:', failed[:3], flush=True)
    print(json.dumps({'mode': mode, 'faults': len(faults), 'caught': len(caught), 'missed': missed, 'broken': broken}))


def run_page(table=PAGE, check='map_check.py'):
    lo, hi = int(os.environ.get('FROM', 0)), int(os.environ.get('TO', len(table)))
    faults = [f for f in table[lo:hi] if not words or any(w in f[0].lower() for w in words)]
    caught, missed, broken = [], [], []
    for name, file, find, repl, want in ([(None, '', '', '', '')] if faults else []) + faults:
        work = os.path.join(scratch, 'mut-page'); shutil.rmtree(work, ignore_errors=True)
        shutil.copytree(app, work, ignore=shutil.ignore_patterns('data'))
        os.symlink(os.path.join(app, 'data'), os.path.join(work, 'data'))
        if name is not None:
            path = os.path.join(work, file); src = open(path, encoding='utf-8').read()
            if src.count(find) != 1:
                print('BROKEN ', name, '| the text to change is there', src.count(find), 'times', flush=True); broken.append(name); continue
            open(path, 'w', encoding='utf-8').write(src.replace(find, repl))
        out = alone([sys.executable, '-I', os.path.join(tests, check), work, os.path.join(scratch, 'mut-shots')], 900)[0]
        try:
            failed = json.loads(out[out.rfind('{"passed"'):])['failed']
        except Exception:
            failed = ['(the check did not report)']
        if name is None: already = unfaulted([f for f in failed if not f.startswith('(the check did not')], failed != ['(the check did not report)']); continue
        hit = [f for f in failed if want in f and already is not None and f not in already]
        if hit: caught.append(name); print('caught ', name, '→', hit[0][:100], flush=True)
        else: missed.append(name); print('MISSED ', name, '| failed instead:', [f[:80] for f in failed[:3]], flush=True)
    print(json.dumps({'mode': mode, 'faults': len(faults), 'caught': len(caught), 'missed': missed, 'broken': broken}))


if mode == 'list': print(json.dumps({'node': len(NODE), 'page': len(PAGE), 'ground': len(GROUND)}))
elif mode == 'node': run_node()
elif mode == 'ground': run_page(GROUND, 'ground_check.py')
else: run_page()
