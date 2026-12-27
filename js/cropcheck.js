/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Little River Farm Planner — plantings that keep figures of their own, against what Crop data says.
 *
 * A planting that carries its own days, yield or harvest window does not follow its crop's figures. This is the window that lists
 * them, with what following would move shown before anything does, and the one press for the part that changes nothing. Both are
 * opened from Crop data › Check (js/cropview.js) and, through it, from Loose ends. The reckoning is js/audit.js.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI;
  const { h, clear, num } = UI;
  const LABEL = { field: 'Field', tunnel: 'Unheated tunnel', heated: 'Heated greenhouse', tower: 'Towers' };
  const money = UI.dollars;
  const plural = (n, one, many) => `${num(n)} ${n === 1 ? one : many || one + 's'}`;
  /** A yield or a price as it is read: no more decimals than it needs. */
  const fig = n => n == null || !Number.isFinite(+n) ? '' : String(+(+n).toFixed(Math.abs(n) >= 100 ? 0 : Math.abs(n) >= 10 ? 1 : Math.abs(n) >= 0.1 ? 2 : 3));

  /**
   * One press for the part nobody needs to think about: every figure that can go onto the list with nothing changing. What it
   * would do is worked out first and said, and it is done only if the grower agrees; whatever would move a date, a yield, the season's
   * worth or the ground is left exactly as it is, for the window that shows what differs.
   */
  async function tidy(button) {
    if (button) button.disabled = true;
    try {
      const made = App.auditStudy(), rows = made.rows, choices = Object.fromEntries(rows.map(r => [r.key, r.choice]));
      let view = App.auditPreview(rows, choices);
      const quiet = v => !v.harvest && !v.sowing && !v.yields.length && !v.ground.length && !v.fresh.length && !v.crops.length && Math.abs(v.worth[1] - v.worth[0]) < 0.005;
      if (!quiet(view)) {
        // the suggestion is meant to move nothing; if a group would, it is kept, and the rest is looked at again
        const touched = new Set([...view.moves.map(m => m.id), ...view.yields.map(y => y.id), ...view.ground.map(g => g.id), ...view.fresh.flat()]);
        for (const r of rows) if (choices[r.key] !== 'keep' && r.ids.some(id => touched.has(id))) choices[r.key] = 'keep';
        view = App.auditPreview(rows, choices);
      }
      const step = view.step, differ = rows.filter(r => choices[r.key] === 'keep').length;
      if (!step.ops.length || !quiet(view)) { UI.toast(differ ? 'No more plantings can follow their crop without something changing. “See what differs…” shows each case.' : 'Every planting already follows its crop.'); return false; }
      const ok = await UI.confirm({ title: `Let ${plural(step.plantings, 'planting')} follow ${step.plantings === 1 ? 'its' : 'their'} crop?`, confirmLabel: 'Let them follow',
        body: `Worked out on your plan as it stands: ${plural(step.plantings, 'planting')} stop carrying figures of their own, and ${plural(step.taken, 'line')} on Crops take the figures they carried. No harvest date, no sowing date, no yield and no dollar changes (projected revenue stays at ${money(view.worth[0])}), and no ground is booked twice that was not before. ${step.kept ? `${plural(step.kept, 'planting')} that would change stay exactly as they are.` : ''} The plan as it stands is kept first, under Earlier versions, and one undo takes this back.` });
      if (!ok) return false;
      return !!(await App.auditApply(rows, choices));
    } finally { if (button && button.isConnected) button.disabled = false; }
  }

  // ───────────────────────── figures kept on plantings: the review window ─────────────────────────
  let audit = null;
  // how the window sets its groups out; it is kept while the page is open
  const auView = { by: 'crop', all: false };
  const KINDS = ['days', 'weeks', 'wait', 'yield', 'window', 'turn', 'copy'], KIND = { days: 'Days to harvest', weeks: 'Nursery weeks', wait: 'To place', yield: 'Yield', window: 'Harvest days', turn: 'Turnover days', copy: 'Copied value' };
  const DO = { take: 'Give the crop', follow: 'Use the crop’s', keep: 'Keep their own' };
  const LATER = ['yield', 'window', 'turn', 'copy'];
  const COPY = { yield: 'yield', price: 'price', mk: 'marketable share', hw: 'harvest days', harvestMode: 'how long it is picked', yieldDays: 'length of season', harvestUntil: 'picked until', baseUnit: 'unit', yBasis: 'counted by' };
  const copyValue = (field, v) => v == null ? 'none' : field === 'mk' ? `${Math.round(v * 100)}%` : field === 'price' ? `$${fig(v)}` : field === 'hw' || field === 'yieldDays' ? `${v} d` : field === 'harvestMode' ? (v === 'season' ? 'to season end' : 'a set number of days') : field === 'yBasis' ? (v === 'ft' ? 'bed-foot' : String(v)) : String(v);
  function effectText(row, view, choice) {
    if (choice === 'keep') return 'stays as it is';
    if (row.kind === 'wait') return 'no bed yet, so no date to move';
    const moves = row.ids.map(id => view.byId.get(id)).filter(Boolean);
    const span = (list, later, sooner) => { const a = Math.min(...list.map(Math.abs)), b = Math.max(...list.map(Math.abs)); return `${a === b ? b : `${a} to ${b}`} day${b === 1 ? '' : 's'} ${list[0] > 0 ? later : sooner}`; };
    if (LATER.includes(row.kind)) {
      const out = [], first = moves.map(m => m.first).filter(Boolean), last = moves.map(m => m.last).filter(Boolean);
      if (first.length) out.push(`harvest ${span(first, 'later', 'sooner')}`); else if (last.length) out.push(`harvest ends ${span(last, 'later', 'sooner')}`);
      const ys = row.ids.map(id => view.yById.get(id)).filter(Boolean);
      if (ys.length) {
        const a = ys.reduce((n, y) => n + y.units[0], 0), b = ys.reduce((n, y) => n + y.units[1], 0), wa = ys.reduce((n, y) => n + y.units[0] * y.price[0], 0), wb = ys.reduce((n, y) => n + y.units[1] * y.price[1], 0), unit = ys[0].unit[1];
        if (Math.abs(a - b) > 1e-6) out.push(`yield ${num(a)} → ${num(b)}${unit && unit !== 'each' ? ' ' + unit : ''}`);
        if (Math.abs(wa - wb) >= 0.5) out.push(`revenue ${money(wa)} → ${money(wb)}`);
      }
      const ground = row.ids.map(id => view.gById.get(id)).filter(Boolean).map(g => g.days);
      if (ground.length && !moves.length) out.push(`ground held ${span(ground, 'longer', 'less')}`);
      if (out.length) return out.join(', ');
      return choice === 'take' && row.take ? `nothing changes · ${row.take.level === 'crop' ? 'crop' : 'variety'} line${row.take.env ? ', ' + LABEL[row.take.env].toLowerCase() : ''}: ${fig(row.take.typed)}` : 'nothing changes';
    }
    if (!moves.length) return choice === 'take' && row.take ? `no date moves · ${row.take.level === 'crop' ? 'crop' : 'variety'} line, ${LABEL[row.take.env].toLowerCase()}: ${row.take.typed}` : 'no date moves';
    const first = moves.map(m => m.first).filter(Boolean), sow = moves.map(m => m.sow).filter(Boolean), last = moves.map(m => m.last).filter(Boolean), out = [];
    if (first.length) out.push(`harvest ${span(first, 'later', 'sooner')}`); else if (last.length) out.push(`harvest ends ${span(last, 'later', 'sooner')}`);
    if (sow.length) out.push(`sown ${span(sow, 'later', 'earlier')}`);
    return out.join(', ');
  }
  function openAudit() {
    if (audit) return;
    const eng = App.state.engine, sh = App.shows(eng), made = App.auditStudy();
    const rows = made.rows.filter(r => sh.all || ((r.env !== 'tower' || sh.towers) && r.ids.some(id => { const p = eng.planting(id); return !p || sh.planting(p); })));
    const choices = Object.fromEntries(rows.map(r => [r.key, r.choice]));
    const body = h('tbody', { id: 'auBody' }), sum = h('div.au-sum', { id: 'auSum' }), view = auView;
    const apply = h('button.btn.primary', { type: 'button', id: 'auApply' }, 'Apply');
    const close = () => { if (!audit) return; audit = null; el.close(); el.remove(); };
    const name = r => { if (r.same) return [h('b', 'Copies that say what the crop says now')]; const c = eng.crop(r.cropId), v = eng.variety(r.varietyId); return [h('b', c ? c.name : 'Crop'), r.kind === 'copy' ? h('small', COPY[r.field] || r.field) : v ? h('small', v.name) : r.varieties && r.varieties.length > 1 ? h('small', `${r.varieties.length} varieties`) : null]; };
    const unitWord = r => r.unit && r.unit !== 'each' ? ' ' + r.unit : '', weeklyOf = r => { const x = eng.harvestFor(r.cropId); return !!(x && x.weekly); };
    const windowWord = x => x === 'season' ? 'to season end' : x === 'window' ? 'a set window' : `${x} d`, range = (list, f) => !list.length ? '' : list.length > 1 ? `${f(list[0])}–${f(list[list.length - 1])}` : f(list[0]);
    const theirs = r => r.kind === 'weeks' ? `${num(r.weeks, 1)} wk` : r.kind === 'yield' ? `${fig(+r.value)}${unitWord(r)}` : r.kind === 'window' ? windowWord(r.value) : r.kind === 'turn' ? `${r.value} d` : r.kind === 'copy' ? (r.same ? '' : copyValue(r.field, r.value)) : String(r.days);
    const lists = r => r.kind === 'weeks' ? `${num(r.listWeeks, 1)} wk` : r.kind === 'days' ? (r.listDays.length > 1 ? `${r.listDays[0]}–${r.listDays[r.listDays.length - 1]}` : String(r.listDays[0])) : r.kind === 'yield' ? range(r.list.slice().sort((a, b) => a - b), fig) : r.kind === 'window' ? r.list.map(windowWord).join(', ') : r.kind === 'turn' ? range(r.list.slice().sort((a, b) => a - b), x => `${x} d`) : r.kind === 'copy' && !r.same ? copyValue(r.field, r.now) : '';
    const later = r => r.kind === 'copy' ? (r.same ? [['follow', 'Let them go'], ['keep', 'Keep the copies']] : [['follow', `Use the crop’s ${copyValue(r.field, r.now)}`], ['keep', 'Keep the copy']])
      : [r.take ? ['take', `${DO.take} ${fig(r.take.typed)}${r.kind === 'yield' ? (weeklyOf(r) ? ' a week' : '') : ' d'}`] : null, ['follow', r.agrees ? 'Follow the crop' : `${DO.follow} ${lists(r)}`], ['keep', DO.keep]];
    const options = r => LATER.includes(r.kind) ? later(r) : r.kind === 'days' ? [r.take ? ['take', `${DO.take} ${r.take.typed}${r.take.typed !== r.days ? ` (${r.days} in the bed)` : ''}`] : null, ['follow', r.agrees ? 'Follow the crop' : `${DO.follow} ${r.listDays.length > 1 ? r.listDays[0] + '–' + r.listDays[r.listDays.length - 1] : r.listDays[0]}`], ['keep', DO.keep]]
      : r.kind === 'weeks' ? [['follow', `Use the crop’s ${num(r.listWeeks, 1)} wk`], ['keep', DO.keep]] : [['follow', 'Follow the crop'], ['keep', DO.keep]];
    const effects = new Map();
    const draw = () => {
      const view = App.auditPreview(rows, choices), step = view.step;
      view.byId = new Map(view.moves.map(m => [m.id, m])); view.yById = new Map(view.yields.map(y => [y.id, y])); view.gById = new Map(view.ground.map(g => [g.id, g]));
      for (const r of rows) { const cell = effects.get(r.key); if (!cell) continue; cell.textContent = effectText(r, view, choices[r.key]); cell.classList.toggle('moves', choices[r.key] !== 'keep' && r.ids.some(id => view.byId.has(id) || (LATER.includes(r.kind) && (view.yById.has(id) || view.gById.has(id))))); }
      const n = step.plantings, eng2 = view.engine, worthMoved = Math.abs(view.worth[1] - view.worth[0]) >= 0.5;
      const fig = (label, value, bad) => h('span' + (bad ? '.bad' : ''), h('i', label), h('b', num(value)));
      const pairLine = ([a, b]) => { const p = eng2.planting(a), q = eng2.planting(b), bed = p && eng2.bedOf(p.bedId); return h('li', `${bed ? App.bedLabel(bed) : 'A space'}: ${p ? App.cropLabel(p) : '?'} and ${q ? App.cropLabel(q) : '?'}`); };
      const fresh = sh.all ? view.fresh : view.fresh.filter(([a, b]) => {
        const pa = eng2.planting(a), pb = eng2.planting(b);
        return (!pa || sh.planting(pa)) && (!pb || sh.planting(pb));
      });
      UI.add(clear(sum),
        h('b.au-sumhead', { id: 'auHead' }, n ? `${plural(n, 'planting')} will follow ${n === 1 ? 'its' : 'their'} crop` : 'Nothing will change'),
        h('p.au-figs', { id: 'auFigs' }, fig('lines on Crops changed', step.taken), fig('harvest dates moved', view.harvest, view.harvest > 0), fig('sowing dates moved', view.sowing, view.sowing > 0), fig('new double bookings', fresh.length, fresh.length > 0),
          view.settled.length ? fig('double bookings settled', view.settled.length) : null,
          h('span' + (worthMoved ? '.bad' : ''), { id: 'auWorth', title: 'Projected revenue: the season’s harvest at each crop’s price, before and after this step' }, h('i', 'projected revenue'), h('b', worthMoved ? `${money(view.worth[0])} → ${money(view.worth[1])}` : money(view.worth[0])))),
        h('p.au-line', `${plural(step.kept, 'planting')} keep${step.kept === 1 ? 's' : ''} ${step.kept === 1 ? 'its' : 'their'} own figures.${view.harvest ? ` The largest move is ${Math.abs(view.most)} day${Math.abs(view.most) === 1 ? '' : 's'} ${view.most > 0 ? 'later' : 'sooner'}.` : ''}`),
        fresh.length ? h('ul.au-new', { id: 'auNew' }, fresh.slice(0, 6).map(pairLine), fresh.length > 6 ? h('li', `and ${num(fresh.length - 6)} more`) : null) : null,
        view.crops.length ? h('ul.au-new.au-crops', { id: 'auCrops' }, view.crops.slice(0, 6).map(c => h('li', `${c.name}: ${num(c.total[0])} → ${num(c.total[1])}${c.unit && c.unit !== 'each' ? ' ' + c.unit : ''}, ${money(c.worth[0])} → ${money(c.worth[1])}`)), view.crops.length > 6 ? h('li', `and ${num(view.crops.length - 6)} more crops`) : null) : null,
        h('p.au-fine', `${view.standing ? `The ${plural(view.standing, 'pair')} already booked into the same ground ${view.standing === 1 ? 'is' : 'are'} not counted as new. ` : ''}${made.held ? `${plural(made.held, 'planting')} with recorded work ${made.held === 1 ? 'is' : 'are'} left as ${made.held === 1 ? 'it is' : 'they are'}. ` : ''}The plan as it stands is kept first, under Earlier versions, and one undo takes this back.`));
      apply.disabled = !step.ops.length;
    };
    // What is shown: the groups that would change if they followed the list (the ones the planner suggests keeping), crop by crop;
    // or, on request, every group, and by kind of figure as the window was first built. What is not shown keeps its suggestion.
    const differs = r => r.choice === 'keep', shown = () => (view.all ? rows : rows.filter(differs)), quiet = rows.filter(r => !differs(r)).length;
    const rowEl = (r, first) => {
      const effect = h('td.au-effect'); effects.set(r.key, effect);
      const pick = h('select', { 'aria-label': 'What to do', dataset: { row: r.key }, onchange: e => { choices[r.key] = e.target.value; draw(); } }, options(r).filter(Boolean).map(([value, text]) => h('option', { value, selected: choices[r.key] === value }, text)));
      return h('tr.au-row', { dataset: { key: r.key, kind: r.kind } },
        h('td.au-name', first), h('td.au-where', r.kind === 'wait' ? 'To place' : r.env ? LABEL[r.env] : ''), h('td.au-n', num(r.ids.length)),
        h('td.au-n', r.kind === 'wait' ? String(r.days) : theirs(r)),
        h('td.au-n.au-list', r.kind === 'wait' ? '' : lists(r)), h('td.au-do', pick), effect);
    };
    const section = (title, kind, note) => {
      const list = shown().filter(r => r.kind === kind);
      if (!list.length) return;
      body.append(h('tr.au-sec', h('td', { colSpan: 7 }, h('b', title), h('small', note))));
      for (const r of list) body.append(rowEl(r, name(r)));
    };
    const fill = () => {
      clear(body); effects.clear();
      const list = shown();
      if (!list.length) body.append(h('tr.au-none', h('td', { colSpan: 7, id: 'auNone' }, quiet ? `Nothing differs: all ${plural(quiet, 'group')} can follow their crop with nothing changing. Apply does that, or tick the box below to see them.` : 'Every planting follows its crop.')));
      else if (view.by === 'kind') {
        section('Days to harvest', 'days', 'their own number, against the crop’s');
        section('Nursery weeks', 'weeks', 'kept on the planting, where the crop now says otherwise');
        section('To place', 'wait', 'waiting plantings that carry their own days');
        section('Yield', 'yield', 'their own figure, a total over the harvest, against the crop’s');
        section('Harvest days', 'window', 'how long they are picked, against the crop’s');
        section('Turnover days', 'turn', 'how long the ground is held after the last harvest');
        section('Copied crop values', 'copy', 'crop values copied onto a planting when it was made');
      } else {
        // crop by crop: everything one crop's plantings carry is read together
        const groups = new Map(), label = r => r.same ? 'Copies that say what the crop says now' : (eng.crop(r.cropId) || { name: 'Crop' }).name;
        for (const r of list) { const k = label(r); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(r); }
        for (const [title, mine] of [...groups].sort((a, b) => a[0].localeCompare(b[0]))) {
          body.append(h('tr.au-sec.au-crop', { dataset: { crop: title } }, h('td', { colSpan: 7 }, h('b', title), h('small', `${plural(mine.reduce((n, r) => n + r.ids.length, 0), 'planting')} in ${plural(mine.length, 'group')}`))));
          for (const r of mine.sort((a, b) => KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind))) { const v = eng.variety(r.varietyId); body.append(rowEl(r, [h('b', KIND[r.kind] || r.kind), r.same ? null : r.kind === 'copy' ? h('small', COPY[r.field] || r.field) : v ? h('small', v.name) : r.varieties && r.varieties.length > 1 ? h('small', `${r.varieties.length} varieties`) : null])); }
        }
      }
      draw();
    };
    const el = h('dialog.dialog.bk.audit', { id: 'auditDlg', oncancel: e => { e.preventDefault(); close(); } },
      h('button.icon-btn.close', { type: 'button', id: 'auClose', 'aria-label': 'Close', title: 'Close. Nothing is changed.', onclick: () => close() }, '×'),
      h('h2', 'Plantings that differ from their crop'),
      h('p.dlg-lead', 'These carry a figure of their own, and following their crop would change a date or a yield. For each group, choose: keep their own, or use the crop’s and see what moves. Nothing changes until you press Apply.'),
      h('div.au-view', { id: 'auView' },
        h('div.seg', { role: 'group', 'aria-label': 'How the groups are set out', id: 'auBy' }, [['crop', 'By crop'], ['kind', 'By kind of figure']].map(([id, text]) => h('button', { type: 'button', dataset: { by: id }, 'aria-pressed': String(view.by === id), onclick: e => { view.by = id; for (const b of e.currentTarget.parentElement.children) b.setAttribute('aria-pressed', String(b.dataset.by === id)); fill(); } }, text))),
        quiet ? h('label.ah-check', h('input', { type: 'checkbox', id: 'auAll', checked: view.all, onchange: e => { view.all = e.target.checked; fill(); } }), h('span', `Also show the ${plural(quiet, 'group')} that can follow their crop with nothing changing`)) : null),
      h('div.au-scroll', h('table.au', h('thead', h('tr', h('th', 'Crop and variety'), h('th', 'Where'), h('th.au-n', 'Plantings'), h('th.au-n', 'Theirs'), h('th.au-n', { title: 'What the crop gives these plantings today' }, 'The crop’s'), h('th', 'What to do'), h('th', 'What that does'))), body)),
      sum,
      h('div.dialog-actions',
        h('button.btn.quiet', { type: 'button', id: 'auKeepAll', title: 'Set every group to stay as it is', onclick: () => { for (const r of rows) choices[r.key] = 'keep'; for (const s of el.querySelectorAll('select[data-row]')) s.value = 'keep'; draw(); } }, 'Keep all'),
        h('button.btn.quiet', { type: 'button', id: 'auSuggested', title: 'Back to what the planner suggests: follow the crop wherever no date moves', onclick: () => { for (const r of rows) choices[r.key] = r.choice; for (const s of el.querySelectorAll('select[data-row]')) s.value = choices[s.dataset.row]; draw(); } }, 'Suggested'),
        h('span.grow'),
        h('button.btn', { type: 'button', id: 'auCancel', onclick: () => close() }, 'Cancel'), apply));
    apply.addEventListener('click', async () => {
      if (apply.disabled) return;
      apply.disabled = true;
      const done = await App.auditApply(rows, choices);
      if (done) close(); else apply.disabled = false;
    });
    audit = { el, rows, choices, close, draw };
    document.body.append(el); el.showModal(); fill();
  }

  /** Figures kept on plantings, in all: what the Check list and Loose ends say the number of. */
  function count() {
    const s = App.auditSurvey(), hv = s.harvest;
    return { figures: s.days.own + s.days.waiting + s.nursery.differ + hv.yield + hv.window + hv.turnover + hv.copy, guessed: s.guessed.plantings, survey: s };
  }
  /** A planting changed while the window is open: what it lists is out of date. */
  App.on('plan', () => { if (audit) audit.close(); });

  root.LRFCropCheck = { open: openAudit, tidy, count, fig, LABEL, audit: () => audit, view: change => Object.assign(auView, change || {}) };
})(window);
