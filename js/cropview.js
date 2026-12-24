/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Little River Farm Planner — Crop data: every figure a crop rests on, on one page.
 *
 * One list: a line to a crop, with its price, its plantings, what the season gives, when, and its revenue. A press on a line slides
 * the crop's sheet out beside it, and the list draws together; × or a second press on the line slides it back. The sheet: its price,
 * with the button that confirms it for the year; a line to a place (its days as one strip, its yield, what a bed foot comes to); then
 * bed, nursery, harvest and sale, and varieties, which on a phone open in place under a line that says what is in them.
 * "Every crop's defaults" opens the farm's own. "All figures" opens every crop in one table.
 *
 * Figures share one weight. Show sources names where they come from. A change is typed where the figure stands, and an
 * emptied box goes back to the default. Enter goes on to the next figure, Escape puts back what was there. What a change did is
 * said once, along the foot of the plate it was made on, with Undo, and stands until the next change.
 *
 * Nothing is written by opening the page, a crop or a place. What is shown is worked out in js/cropdata.js; what is typed is
 * written by the calls of js/appassume.js. "Days counted from" is kept as it stands: see js/cropdata.js, daysToKeep.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, D = root.LRFCropData, N = root.LRFNursery, E = root.LRFEngine, Check = root.LRFCropCheck;
  const { h, clear, num, day } = UI;
  const { PLACE, SHORT, IN, FROM, HOW, KINDS, KIND_IDS, plural } = D;
  const $ = UI.$, fig = Check.fig, money = UI.dollars;
  const PATTERN = { weekly: 'Gradually', once: 'Clear', spread: 'On demand' };
  const UNITS = ['each', 'bunch', 'lb', 'pint', 'quart', 'clamshell', 'head', 'stem'];
  // published guidance can wait: it is listed under Check, and neither counted nor flagged
  const QUIET = new Set(['from', 'raise']);
  const WIDE = root.matchMedia('(min-width: 2200px)'), PHONE = root.matchMedia('(max-width: 680px)'), STILL = root.matchMedia('(prefers-reduced-motion: reduce)');
  const EASE = 'cubic-bezier(.22,.9,.3,1)', MOVE = { duration: 240, easing: EASE };

  // cur: the crop picked ('farm' for Every crop; null: none, and the sheet is away). parts: the groups open on a phone's sheet. table: "All figures". from: the planting's card the page
  // was opened from. said: the last answer. focus: the figure the keyboard goes to at the next drawing.
  const ui = { cur: null, table: false, sources: false, columns: 'spacing', sort: 'revenue', dir: 1, show: '', kind: '', pinned: null, query: '', from: null, said: null, focus: null, every: false, open: new Set(), parts: new Set(), finding: false, acting: 0, dirty: true, frame: 0, bar: null, drawn: null, held: false, asked: new Map(), listScroll: 0, sheetScroll: 0, hostScroll: 0 };   // asked: places a crop has been given a line for, to set a figure before it is planted there
  let thumbsRev = 0, moreFrame = 0, viewShown = false;
  const drawn = { ok: false, eng: null, seen: null, friends: false, thumbs: -1, wide: false, phone: false, key: '' };
  const stateKey = () => JSON.stringify([ui.cur, ui.table, ui.sources, ui.columns, ui.sort, ui.dir, ui.show, ui.kind, ui.pinned, ui.query, ui.from, ui.every, [...ui.open], [...ui.parts], ui.finding, ui.said ? ui.said.text : '', [...ui.asked.entries()]]);
  const friendsNow = () => !!(App.friendsFarm && App.friendsFarm());
  const needsRender = () => ui.dirty || !drawn.ok || drawn.eng !== App.state.engine || drawn.seen !== App.seenEngine() || drawn.friends !== friendsNow() || drawn.thumbs !== thumbsRev || drawn.wide !== WIDE.matches || drawn.phone !== PHONE.matches || drawn.key !== stateKey();

  // ───────────────────────── the crops ─────────────────────────
  const cache = new WeakMap();
  /** Every crop the page lists, worked out once for an engine. */
  function crops() {
    const eng = App.state.engine, plan = App.state.plan;
    if (cache.has(eng)) return cache.get(eng);
    const shows = App.shows(eng), seen = App.seenEngine(), study = D.study(eng, shows, seen), listed = plan.settings.cropTypeList || {};
    const used = new Map([...study.crops].filter(([, x]) => x.n).map(([id, x]) => [id, x.n]));
    const all = eng.crops().filter(c => root.LRFPanels.isMine(c, used, c.micro ? [] : eng.varietiesOf(c.id), listed));
    const of = id => { const m = D.crop(eng, id, shows, seen, ui.asked.get(id)); if (m) m.issues = D.issuesOf(eng, m); return m; };
    const list = all.map(c => of(c.id)), by = new Map(list.map(m => [m.id, m]));
    const get = id => { if (!by.has(id)) by.set(id, of(id)); return by.get(id); };
    const open = list.filter(m => m.toConfirm).sort((a, b) => b.worth - a.worth);
    const out = { eng, plan, study, list, get, open, worth: study.worth, year: study.year, shows };
    cache.set(eng, out);
    return out;
  }
  const loud = m => m.issues.filter(i => !QUIET.has(i.kind));
  const kindOf = m => { const at = m.issues.map(i => KIND_IDS.indexOf(i.kind)); return at.length ? Math.min(...at) : 99; };
  const full = m => `${m.name[0]}${m.name[1] ? `, ${m.name[1]}` : ''}`;
  const unitWord = (unit, n) => (unit === 'each' ? '' : unit === 'lb' || n === 1 ? unit : unit === 'bunch' ? 'bunches' : `${unit}s`);
  const aUnit = unit => (unit === 'each' ? 'each' : `per ${unit}`);
  const price = n => `$${Number(n || 0).toFixed(2)}`;
  const photo = (m, size) => root.LRFThumbs.el({ cropId: m.id, color: App.state.engine.cropColor(m.c), label: m.name[0], size, cls: 'cd-im' });
  /** Every crop is pictured by four of them. */
  function four(size) {
    const L = crops().list.filter(m => root.LRFThumbs.cropHas(m.id)).sort((a, b) => b.worth - a.worth).slice(0, 4);
    return h('span.cd-im.cd-four', { 'aria-hidden': 'true', style: { '--thumb': `${size}px` } }, L.map(m => photo(m, size / 2)));
  }
  const icon = path => { const el = UI.s('svg', { viewBox: '0 0 16 16', 'aria-hidden': 'true' }); el.append(UI.s('path', { d: path })); return el; };
  const BACK = 'M10 4L6 8l4 4', CARET = 'M5 6.5l3 3 3-3', FIND = 'M7 2.75a4.25 4.25 0 1 0 0 8.5 4.25 4.25 0 0 0 0-8.5ZM10.2 10.2l3 3', PLUS = 'M8 3v10M3 8h10', CROSS = 'M4 4l8 8M12 4l-8 8', DOTS = 'M3 8h.01M8 8h.01M13 8h.01';

  // ───────────────────────── an answer ─────────────────────────
  const top = () => App.state.undo[App.state.undo.length - 1] || null;
  const isUndo = a => a.label === 'Undo';
  function say(text, actions = []) {
    ui.said = { text, actions, step: top() };
    schedule();
  }
  /** What a step of this page did is said on the page, and nowhere else (DESIGN.md, rule 3). Anything else is the toast's. */
  function answer(text, actions) {
    if (App.state.view !== 'assume') return false;
    const last = App.lastChange(), refused = !!last && last.kind === 'refused' && Date.now() - last.at < 50;
    if (!ui.acting && !refused && !actions.some(isUndo)) return false;
    say(text, actions);
    return true;
  }
  function undo() {
    const said = ui.said;
    if (!said || !said.step || top() !== said.step || !App.undo({ quiet: true, forStep: said.step })) return;
    say(`Undone · ${said.step.label}`);
  }
  /** Run a step of this page. Its answer is shown here; when it is turned down, the figures are drawn again as they stand. */
  function act(run) {
    ui.acting++;
    return Promise.resolve().then(run).then(done => { if (!done) schedule(); return done; }, error => { say(error && error.message ? error.message : 'That could not be saved.'); return false; })
      .finally(() => { ui.acting--; });
  }
  function bar() {
    const said = ui.said;
    if (!said) return null;
    // "Tomatoes: growing 70 to 72 days · 4 plantings…": the crop's name is left out on its own sheet, and the step itself is bold
    const m = ui.cur && ui.cur !== 'farm' && !tableShown() ? crops().get(ui.cur) : null;
    const text = m && said.text.startsWith(m.c.name) ? said.text.slice(m.c.name.length).replace(/^\s*(?:[·,:]\s*)?/, '') : said.text;
    const [head, ...rest] = text.split(' · ');
    return h('div.cd-said', { role: 'status', dataset: { hook: 'cd-said' } },
      h('p', h('b', head.replace(/^./, x => x.toUpperCase())), rest.length ? ` · ${rest.join(' · ')}` : ''),
      said.actions.map(a => h('button', { type: 'button', dataset: isUndo(a) ? { hook: 'cd-undo' } : { hook: 'cd-offer' }, onclick: isUndo(a) ? undo : () => act(a.run) }, a.label)),
      h('button.cd-hush', { type: 'button', 'aria-label': 'Close this message', onclick: () => { ui.said = null; schedule(); } }, '×'));
  }

  // ───────────────────────── a figure, typed in place ─────────────────────────
  const shownAs = (v, o) => (v == null ? '' : o.money ? price(v) : o.percent ? `${fig(v)}%` : fig(v));
  // The name of a source is separate from the way a figure is printed. A zero can be a setting, too.
  function origin(o, own) {
    if (o.source) return o.source;
    const scope = o.key.split('|')[0];
    if (scope === 'farm') return own ? 'Farm setting' : 'Default';
    if (scope === 'v' || scope === 'variety') return own ? 'Variety setting' : 'Crop';
    if (o.key.endsWith('|first|share')) return 'Calculated';
    if (own) return 'Crop setting';
    if (o.farm != null) return 'Farm';
    return o.base || (o.value == null ? 'Not set' : 'Default');
  }
  function sourceLabel(el, short = false) {
    const source = el?.dataset?.source;
    if (!ui.sources || !source) return null;
    const brief = { 'Crop setting': 'Crop', 'Variety setting': 'Variety', 'Crop record': 'Record', 'Farm setting': 'Farm' };
    return h('span.cd-origin', short && brief[source] || source);
  }
  // A price, variety or table cell has no row label to carry its source.
  function annotated(field) {
    const label = sourceLabel(field, true);
    return label ? h('span.cd-entry', field, label) : field;
  }
  const sourceButton = () => h('button.btn.quiet.cd-source', {
    type: 'button', 'aria-pressed': String(ui.sources), dataset: { key: 'sources' },
    onclick: () => {
      ui.sources = !ui.sources;
      schedule();
    }
  }, icon(ui.sources ? 'M3 8l3 3 7-7' : 'M1 8Q8-3 15 8Q8 19 1 8M10 8a2 2 0 1 1-4 0 2 2 0 1 1 4 0'), ui.sources ? 'Hide sources' : 'Show sources');
  const help = () => UI.help('Choose a crop to see the figures used in the plan.', null, [
    ['Spacing in inches', 'In-row is the distance from one plant to the next in the same row. Between rows is measured from the center of one row to the center of the next.'],
    ['Editing', 'Type in a shaded field or a day strip. Press Enter to save or Escape to cancel. Undo reverses the last change.'],
    ['Sources', 'Show sources lists where each figure comes from. A crop setting takes precedence over the crop library or the farm defaults in Every crop.'],
    ['Links', 'Underlined words open a related part of the planner.']
  ], { label: 'About Crop data' });

  // A hint belongs to its field. Restoring uses the same save and Undo as clearing that field.
  let hint = null;
  function hideHint() {
    if (hint) hint.remove();
    hint = null;
  }
  function showHint(el, restore) {
    hideHint();
    const reset = restore && h('button.btn', {
      type: 'button', onpointerdown: e => e.preventDefault(),
      onclick: () => {
        hideHint();
        restore();
      }
    }, el.dataset.reset);
    hint = h('div.hint.cd-hint', h('b', el.getAttribute('aria-label')), h('p', el.dataset.hint || el.dataset.source), reset);
    document.body.append(hint);
    const rect = el.getBoundingClientRect();
    const above = rect.top - hint.offsetHeight - 8;
    hint.style.top = `${above >= 8 ? above : rect.bottom + 8}px`;
    hint.style.left = `${Math.max(8, Math.min(rect.right - hint.offsetWidth, root.innerWidth - hint.offsetWidth - 8))}px`;
  }
  /**
   * One figure. `value` is what is in force, `mine` the grower's own (null: a default). `save(n)` writes it; null takes his
   * away. A figure equal to the one in force is not written. What cannot be read is refused in words and never half taken.
   */
  function box(o) {
    const shown = shownAs(o.value, o), own = o.mine != null && o.mine !== false;
    const source = origin(o, own);
    const el = h(`input.cd-f${o.cls || ''}`, { type: 'text', inputMode: o.digits ? 'numeric' : 'decimal', autocomplete: 'off', value: shown, placeholder: o.ph || '', title: o.tip || null, 'aria-label': o.label, 'aria-description': source, dataset: { key: o.key, source } });
    const clearSetting = () => act(() => o.save(null)).then(done => { if (!done) el.value = shown; });
    if (own && o.reset) el.dataset.reset = o.reset;
    el.addEventListener('focus', () => {
      if (!menuQuiet) showHint(el, own && o.reset ? clearSetting : null);
    });
    el.addEventListener('click', () => {
      if (!hint && el.value === shown) showHint(el, own && o.reset ? clearSetting : null);
    });
    el.addEventListener('input', hideHint);
    el.addEventListener('blur', hideHint);
    el.addEventListener('change', () => {
      const raw = el.value.trim();
      if (raw === shown) return;
      if (raw === '') {
        if (!own) { el.value = shown; return; }
        clearSetting();
        return;
      }
      if (o.digits && !/^\d+$/.test(raw)) {
        el.value = shown;
        say(`Enter a whole number from 0 to ${o.max}.`);
        return;
      }
      const typed = D.numberTyped(raw), n = typed != null && o.whole ? Math.round(typed) : typed, min = o.min == null ? 0 : o.min;
      if (n == null || n < min || (o.max != null && n > o.max)) {
        el.value = shown;
        say(n == null ? `Type one number · “${raw}” was not taken` : `Type a number ${o.max != null ? `from ${min} to ${num(o.max)}` : `of ${min} or more`} · ${raw} was not taken`);
        return;
      }
      if (o.value != null && Math.abs(n - o.value) < 1e-9) { el.value = shown; return; }
      act(() => o.save(n)).then(done => { if (!done) el.value = shown; });   // turned down: the box reads as the plan does
    });
    return el;
  }
  /** A menu. Its options are [value, words]; a null is a line between two sets, and { group, options } a set under a name. */
  function pick(o) {
    const option = ([value, text]) => h('option', { value, selected: String(value) === String(o.value) }, text);
    const source = origin(o, o.mine);
    return h(`select.cd-f${o.cls || ''}`, { title: o.tip || null, 'aria-label': o.label, 'aria-description': source, dataset: { key: o.key, source }, onchange: e => act(() => o.save(e.target.value)) },
      o.options.map(x => (!x ? h('hr') : x.group ? h('optgroup', { label: x.group }, x.options.map(option)) : option(x))));
  }
  const daysWord = n => (n === 1 ? 'day' : 'days');
  const weeksWord = n => (n === 1 ? 'week' : 'weeks');
  const unitLabel = (unit, value) => {
    const n = Number(value);
    if (unit === 'd') return daysWord(n);
    if (unit === 'wk') return weeksWord(n);
    if (unit === 'inches' && n === 1) return 'inch';
    return unit;
  };
  /** A line of a group: its name at one edge, its figure and unit at the other. Pressing the line goes to the figure. */
  const line = (name, control, unit = '') => {
    const u = unitLabel(unit, control.value);
    const wide = u.length > 4 || u === 'head' || u === 'stem';
    return h(control.matches('input, select') ? 'label.cd-l' : 'div.cd-l', h('span', name, sourceLabel(control)), control, control.matches('select') ? null : h(`span.cd-u${wide ? '.wide' : ''}`, u));
  };
  const fixed = text => h('b.cd-t', text);
  /** On a phone a group of the sheet opens in place, under a line that says what is in it: the figures themselves, as they stand in it. */
  function fold(key, title, node, says) {
    if (!node || !PHONE.matches) return node;
    const opened = ui.parts.has(key);
    node.classList.add('cd-part');
    node.hidden = !opened;
    return h('div.cd-fold', h('button', { type: 'button', 'aria-expanded': String(opened), dataset: { key: `part|${key}`, part: key }, onclick: () => { if (opened) ui.parts.delete(key); else ui.parts.add(key); schedule(); } },
      h('b', title), h('small', opened ? '' : says(node)), icon('M6 4l4 4-4 4')), node);
  }
  /** What a box or a menu of a drawn group reads. */
  const reads = (node, key) => {
    const el = [...node.querySelectorAll('[data-key]')].find(x => x.dataset.key.split('|').includes(key));
    return !el ? '' : el.matches('select') ? el.selectedOptions[0].textContent : el.value || (/^\d/.test(el.placeholder) ? el.placeholder : '');
  };
  const listOf = parts => { const text = parts.filter(Boolean).join(', '); return text.charAt(0).toUpperCase() + text.slice(1); };
  const says = {
    bed: node => listOf([reads(node, 'inRow') && `${reads(node, 'inRow')} in by ${reads(node, 'rowSp')} in`, reads(node, 'rowsPerBed') && `${reads(node, 'rowsPerBed')} rows`, reads(node, 'tapeLines') && plural(+reads(node, 'tapeLines'), 'drip line'), reads(node, 'season').toLowerCase(), reads(node, 'frost').toLowerCase()]),
    nursery: node => listOf([reads(node, 'how'), reads(node, 'tray') && `${reads(node, 'tray')} tray`, reads(node, 'germ') && `${reads(node, 'germ')}%`, reads(node, 'heat') && `${reads(node, 'heat')} days of heat`]),
    harvest: node => listOf([reads(node, 'picked') && `picked ${reads(node, 'picked').toLowerCase()}`, reads(node, 'keep') ? `keeps ${reads(node, 'keep')} weeks` : 'no storage', reads(node, 'home') && `${reads(node, 'home')}% personal use`])
  };
  const group = (title, rows, note, small) => h('section.cd-g', h('h3', title, small ? h('small', small) : null), rows, note ? h('p', note) : null);
  const kit = { line, box, pick, issue };

  // ───────────────────────── what a press writes ─────────────────────────
  const words = (m, env, text) => `${m.c.name}${env && m.places.length > 1 ? `, ${SHORT[env].toLowerCase()}` : ''}: ${text}`;
  const fromTo = (a, b) => (a == null || a === '' ? `${b}` : `${a} to ${b}`);
  /** A step on a record that moves sowings and no harvest: the answer says what it does to the sowings. */
  function recordStep(m, label, ops) {
    if (!ops) return false;
    const before = App.state.engine, after = App.engineAfter(ops), grown = [];
    for (const p of m ? m.places : []) {
      const t = p.timing && after.timingFor(m.id, null, p.env);
      if (t && t.bed !== p.bed && p.timing.off) grown.push(`growing ${p.bed} to ${t.bed} days${m.places.length > 1 ? ` ${IN[p.env]}` : ''}, because they count from ${FROM[p.timing.start]}`);
    }
    return App.revise(label, ops, { still: true, more: [...grown, D.sowingsSaid(before, after)].filter(Boolean).join(' · ') || 'nothing in the plan moves' });
  }
  const setRecord = (m, change, text) => recordStep(m, words(m, null, text), D.cropOps(App.state.engine, m.c, change));
  function setGrowing(m, p, n) {
    const eng = App.state.engine, label = words(m, p.env, n == null ? 'growing days back to the default' : `growing ${fromTo(p.varies ? null : p.bed, n)} days`);
    return App.setAssumption('crops', m.id, p.env, n == null ? 0 : D.daysToKeep(eng, 'crops', m.id, p.env, n), label);
  }
  function setNursery(m, p, n) {
    const change = p.env === 'tower' ? { rockwoolDays: n } : n == null ? { gh: null, startDays: null } : { gh: n / 7, startDays: n };
    return setRecord(m, change, n == null ? 'nursery days back to the default' : `${p.env === 'tower' ? 'rockwool' : 'nursery'} ${fromTo(p.nursery, n)} days`);
  }
  const setHarvest = (m, p, n) => App.setSell(m.id, { days: n }, words(m, null, n == null ? 'harvest days back to the default' : `harvest ${fromTo(p.season ? null : p.window, n)} days`));
  const setTurnover = (m, p, n) => App.setSell(m.id, { turnover: n }, words(m, null, n == null ? 'turnover back to the farm’s' : `turnover ${fromTo(p.turnover, n)} days`), { still: true, more: n == null ? '' : `each bed is free ${plural(Math.abs(n - p.turnover), 'day')} ${n > p.turnover ? 'later' : 'sooner'}` });
  function setPrice(m, n) {
    const unit = m.hc.unit.value;
    return App.setSell(m.id, { price: n, looked: n != null }, words(m, null, n == null ? 'price back to the default' : `price ${fromTo(m.hc.price.value ? price(m.hc.price.value) : null, price(n))} ${m.hc.micro ? 'per tray' : aUnit(unit)}, confirmed for ${m.year}`), { still: true });
  }
  function setUnit(m, to) {
    const { unit } = m.hc;
    return App.setSell(m.id, { unit: to === unit.fallback ? null : to }, words(m, null, to === 'each' ? 'sold each' : `sold by the ${to}`), { still: true, more: 'no figure is converted: check the price and the yield' });
  }
  const patternOf = to => ({ pattern: to === 'spread' ? null : to });
  /** How the crop's yield reads where it grows, before a switch and after it: "its yield of 5 lb in all is 0.26 lb a week in the field". */
  function turnedSaid(m, after) {
    const next = after.harvestFor(m.id);
    const say = (cell, weekly) => `${fig(cell.value)} ${unitWord(m.hc.unit.value, cell.value)}`.trim() + (weekly ? ' a week' : ' in all');
    const places = m.places.filter(p => p.cell && p.cell.value != null);
    const planted = places.filter(p => p.n);
    const rows = (planted.length ? planted : places.slice(0, 1)).map(p => ({ was: say(p.cell, m.hc.weekly), now: say(next.cells[p.env], next.weekly), where: places.length > 1 ? ` ${IN[p.env]}` : '' })).filter(r => r.was !== r.now);
    if (!rows.length) return '';
    const F = root.LRFForecast;
    const sold = eng => (F.kept ? F.kept(eng) : F.build(eng)).rows.filter(r => r.cropId === m.id && r.total > 0);
    const before = sold(App.state.engine);
    const then = sold(after);
    const same = before.length && then.length === before.length && then.every((r, i) => r.key === before[i].key && Math.abs(r.total / before[i].total - 1) < 1e-6);
    const alike = key => rows.every(r => r[key] === rows[0][key]);
    const now = alike('now') ? rows[0].now : rows.map(r => r.now + r.where).join(', ');
    const text = alike('was') ? `its yield of ${rows[0].was} is ${now}` : `its yield is now ${rows.map(r => `${r.now}${r.where}, was ${r.was}`).join('; ')}`;
    return same ? `${text} · still ${before.map(r => F.amount(r.total, r.unit, r.group)).join(' and ')} in the season` : text;
  }
  function setPattern(m, to) {
    const ops = App.sellOps(m.id, patternOf(to));
    if (!ops) return false;
    return App.setSell(m.id, patternOf(to), words(m, null, `picked ${PATTERN[to].toLowerCase()}`), { still: true, more: turnedSaid(m, App.engineAfter(ops)) || App.state.engine.perSaid(m.hc.basis) });
  }
  const setSpan = (m, to) => App.setSell(m.id, { days: to === 'season' ? 'season' : Math.max(1, Math.round(+m.c.hw > 0 ? +m.c.hw : m.hc.nominal)) }, words(m, null, to === 'season' ? 'picked to the season’s end' : `picked for ${Math.max(1, Math.round(+m.c.hw > 0 ? +m.c.hw : m.hc.nominal))} days`));
  /** The rows or the spacing a yield is typed for is kept beside it, as it always was (E2d). */
  function setYield(m, p, n) {
    const cell = p.cell, stored = n == null ? null : p.sellable ? n / 100 : n, st = p.env === 'tower' ? null : App.state.engine.statedFor(m.id, p.env);
    const fresh = stored != null && cell.mine == null && st && !p.sellable ? m.hc.basis === 'ft' ? { rows: st.rows } : st.spacings <= 1 ? { inRow: st.inRow } : undefined : undefined;
    const say = v => (v == null ? null : p.sellable ? `${fig(v * 100)}%` : fig(v));
    return App.setYield('crops', m.id, p.env, stored, words(m, p.env, n == null ? 'yield back to the default' : p.sellable ? `sellable ${fromTo(say(cell.value), say(stored))}` : `yield ${fromTo(say(cell.value), say(stored))} ${unitWord(m.hc.unit.value, stored)}`.trim()), fresh);
  }
  /** A place's last picking: 'MM-DD', or null to follow the season's end there. Offered for every heated crop while the farm has no day. */
  function setEnd(m, p, md) {
    const end = p.end, was = end && end.date, to = md ? E.monthDayDate(m.year, md) : end && end.fallback;
    const offers = md && p.env === 'heated' && !App.lastPicking('heated') && crops().list.some(x => x.id !== m.id && x.issues.some(i => i.kind === 'end' && i.env === 'heated'))
      ? [{ label: 'Use for every heated crop', run: () => setFarmEnd(md) }] : [];
    return App.setSell(m.id, { until: { [p.env]: md } }, words(m, p.env, `last picking ${fromTo(was && to && +was !== +to ? day(was) : null, to ? day(to) : 'as the season')}`), { offers });
  }
  const setFarmEnd = md => App.setLastPicking('heated', md);
  function setSpacing(m, change, text) {
    const ops = D.cropOps(App.state.engine, m.c, change);
    if (!ops) return false;
    const a = D.perFoot(App.state.engine, m.c, m.main.env), next = App.engineAfter(ops), b = D.perFoot(next, next.crop(m.id), m.main.env);
    return App.revise(words(m, null, text), ops, { still: true, more: Math.abs(a - b) > 1e-6 ? `${fig(a)} to ${fig(b)} plants per foot of bed` : m.n ? 'its plantings keep the spacing they were given' : '' });
  }
  const confirmPrice = (m, on) => {
    if (!on && m.hc.price.mine != null) { say('This price is your own, so it counts as confirmed · type another to change it'); return true; }
    const left = crops().open.filter(x => x.id !== m.id).length;
    return App.setLooked(m.id, on, on ? (left ? `${plural(left, 'price')} to go` : 'every price is confirmed') : '');
  };

  // ───────────────────────── the list ─────────────────────────
  const tableShown = () => ui.table;
  /** With the sheet out the list draws together: two lines to a crop. The widest screens have room for both as they are, and a phone's list is always so. */
  const narrow = () => PHONE.matches || (sheetShown() && !WIDE.matches);
  const mainYield = m => (m.hc.micro ? 1 : m.main.cell && m.main.cell.value) || 0;
  const SORT = { name: m => full(m).toLowerCase(), plantings: m => -m.n, nursery: m => -m.main.nursery, growing: m => -m.main.days, harvest: m => -(m.main.window || 0), spacing: m => -(m.main.env === 'tower' || m.hc.micro ? 0 : +m.c.inRow || 0), yield: m => -mainYield(m), price: m => -m.hc.price.value, unit: m => (m.cover ? '' : unitOf(m)), revenue: m => -m.worth };
  const foundVariety = m => {
    const q = ui.query.trim().toLowerCase();
    return q && !m.c.name.toLowerCase().includes(q) && !m.hc.micro ? App.state.engine.varietiesOf(m.id).find(v => String(v.name).toLowerCase().includes(q)) || null : null;
  };
  const cropKind = m => root.LRFForecast.groupOf(m.c, m.hc.unit.value, (App.state.plan.lrfNext || {}).groups);
  function kindWord(kind) {
    const hit = root.LRFForecast.GROUPS.find(([g]) => g === kind);
    return hit ? hit[1].toLowerCase() : '';
  }
  function baseList() {
    const all = crops();
    const q = ui.query.trim().toLowerCase();
    return all.list.filter(m => (q ? m.c.name.toLowerCase().includes(q) || foundVariety(m) : ui.show === 'ask' ? m.toConfirm : ui.show === 'check' ? m.issues.length : true));
  }
  function shown() {
    const all = crops();
    const q = ui.query.trim().toLowerCase();
    const key = SORT[ui.sort];
    const L = baseList().filter(m => !ui.kind || cropKind(m) === ui.kind);
    // a crop opened by a link that is not among his, or outside the chosen kind, is listed while it is open
    const keepOpen = ui.cur && ui.cur !== 'farm' && ((!q && !ui.show && !ui.kind) || ui.pinned === ui.cur);
    if (keepOpen && !L.some(m => m.id === ui.cur) && all.get(ui.cur)) {
      L.push(all.get(ui.cur));
    }
    return L.sort((a, b) => {
      const x = key(a), y = key(b), group = m => (m.cover ? 2 : m.worth || m.n ? 0 : 1);
      const apart = q ? 0 : ui.show === 'check' ? kindOf(a) - kindOf(b) : ui.sort === 'revenue' ? group(a) - group(b) : group(a) === 2 ? 1 : group(b) === 2 ? -1 : 0;
      return apart || (x < y ? -1 : x > y ? 1 : 0) * ui.dir || full(a).localeCompare(full(b));
    });
  }
  const NA = () => h('span.cd-na', { 'aria-label': 'does not apply' }, '–');
  function tick(m) {
    if (!m.toConfirm && !m.confirmed) return h('span');
    const what = `${price(m.hc.price.value)} ${m.hc.micro ? 'per tray' : aUnit(m.hc.unit.value)}`;
    return h(`button.cd-tick${m.confirmed ? '.on' : ''}`, { type: 'button', 'aria-pressed': String(m.confirmed), 'aria-label': `${m.c.name}: ${what}, ${m.confirmed ? 'confirmed' : 'not confirmed'}`, title: m.confirmed ? `${what} is confirmed for ${m.year}` : `Confirm ${what} for ${m.year}`, dataset: { hook: 'cd-tick' },
      onclick: e => { e.stopPropagation(); act(() => confirmPrice(m, !m.confirmed)); } }, h('i'));
  }
  /** The days of a place as its three figures, for the strip and for the table. `at`: 'strip' or 'row', which names the box. */
  // Timing calls the base "library" even for a crop created on the farm. Check the actual record.
  function recordBase(m, key) {
    const f = D.cropFig(App.state.engine, m.c, key);
    if (f.mine != null) return 'Crop record';
    return f.fallback != null ? 'Library' : 'Default';
  }
  function timingBase(m, t, env) {
    if (t?.source === 'library') return recordBase(m, env === 'tower' && m.c.towerDays > 0 ? 'towerDays' : 'dtm');
    return { guide: 'Guide', supplier: 'Supplier', crop: 'Crop', 'crop-mine': 'Crop' }[t?.source];
  }
  const nurseryBox = (m, p, at) => box({ key: `${at}|${m.id}|${p.env}|nursery`, value: p.nursery, base: recordBase(m, p.env === 'tower' ? 'rockwoolDays' : 'gh'), reset: 'Use default', mine: recordMine(m, p.env === 'tower' ? 'rockwoolDays' : 'gh'), whole: true, max: 366, label: `${full(m)}, ${p.env === 'tower' ? 'rockwool' : 'nursery'} days ${IN[p.env]}`, save: n => setNursery(m, p, n) });
  const recordMine = (m, key) => D.cropFig(App.state.engine, m.c, key).mine;
  const keptSaid = p => (p.timing && p.timing.off && p.timing.mine ? `Kept as ${p.timing.mine} days from ${FROM[p.timing.start]}.` : null);
  const daysSource = m => m.hc.micro ? 'Tray plan' : App.state.engine.varietiesOf(m.id).length ? 'Variety' : 'Planting';
  const byWhom = m => (App.state.engine.varietiesOf(m.id).length ? 'Set by its varieties' : 'Its plantings carry days of their own');
  const growingBox = (m, p, at) => box({ key: `${at}|${m.id}|${p.env}|growing`, value: p.bed, base: timingBase(m, p.timing, p.env), reset: 'Use default', mine: p.timing && p.timing.mine, whole: true, min: 1, max: 730, tip: keptSaid(p), label: `${full(m)}, growing days ${IN[p.env]}`, save: n => setGrowing(m, p, n) });
  const harvestBox = (m, p, at) => box({ key: `${at}|${m.id}|${p.env}|harvest`, value: p.window, base: recordBase(m, 'hw'), reset: 'Use default', mine: m.hc.days.mine, whole: true, min: 1, max: 400, label: `${full(m)}, harvest days`, save: n => setHarvest(m, p, n) });
  const yieldBox = (m, p, at) => box({ key: `${at}|${m.id}|${p.env}|yield`, value: p.cell.value == null ? null : p.sellable ? p.cell.value * 100 : p.cell.value, mine: p.cell.mine, base: p.cell.fallback == null ? 'Not set' : recordBase(m, 'yield'), reset: 'Use default', max: p.sellable ? 100 : null, ph: 'to set', tip: p.cell.rows ? `For a bed of ${plural(p.cell.rows, 'row')}: a bed of other rows gives it by its rows.` : p.cell.inRow ? `For plants ${fig(p.cell.inRow)} in apart: other spacings give the same from a foot of row.` : null, label: `${full(m)}, yield ${IN[p.env]}`, save: n => setYield(m, p, n) });
  const priceBox = (m, at) => (traysPriced(m) ? h('button.cd-f.by', { type: 'button', title: 'Set on the Nursery’s tray plan', dataset: { source: 'Tray plan' }, onclick: toTrays }, trayPrice(m)) : box({ key: `${at}|${m.id}|price`, value: m.hc.price.value || null, mine: m.hc.price.mine, base: m.hc.price.value ? recordBase(m, 'price') : 'Not set', reset: m.hc.price.fallback ? `Use ${price(m.hc.price.fallback)}` : 'Clear price', money: true, ph: 'to set', label: `${full(m)}, price`, save: n => setPrice(m, n) }));
  const unitOf = m => (m.hc.micro ? 'tray' : m.hc.unit.value);
  /**
   * What a crop is sold by. `at`: 'row', in the list beside its price, 'sold', in the sheet's table, or 'sheet', where it is read with
   * the price ("$6.00 per lb"). The menu also sells it by one more unit, but in the table, which has "Add a unit" under it.
   */
  function unitBox(m, at) {
    const say = at === 'sheet' ? aUnit : u => u;
    if (m.hc.micro) return h('span.cd-u', say('tray'));
    const left = root.LRFThings.unitsLeft(m), units = [...new Set([...UNITS, m.hc.unit.fallback, m.hc.unit.value])].filter(u => u === m.hc.unit.value || left.includes(u));
    const also = at === 'sold' ? [] : [{ group: 'Also sell it by', options: left.map(u => [`+${u}`, u]) }];
    return pick({ key: at === 'sheet' ? `unit|${m.id}` : `${at}|${m.id}|unit`, value: m.hc.unit.value, mine: m.hc.unit.mine != null, base: 'Crop record', label: at === 'row' ? `${full(m)}, sold by` : 'Sold by', options: [...units.map(u => [u, say(u)]), ...also],
      save: u => (u.startsWith('+') ? root.LRFThings.sellAlso(m, u.slice(1), at === 'row' ? 'row' : 'sold') : setUnit(m, u)) });
  }
  const toTrays = () => root.LRFTraysView.open('live');
  const traysPriced = m => !!(m.hc.micro && m.hc.trayPrice && m.hc.trayPrice.prices.length && m.hc.trayPrice.allOwn);
  const trayPrice = m => { const L = m.hc.trayPrice.prices; return L.length === 1 ? price(L[0]) : `${price(L[0])} to ${price(L[L.length - 1])}`; };
  const perWord = (m, p) => (p.sellable ? '% sellable' : `${unitWord(m.hc.unit.value, p.cell.value) || 'each'} per ${m.hc.basis === 'ft' ? 'ft' : p.env === 'tower' ? 'site' : 'plant'}${m.hc.weekly ? ' weekly' : ''}`);
  const daysSaid = p => (p.lo === p.hi ? String(p.lo) : `${p.lo}–${p.hi}`);

  /** The other units a crop is sold by that the list has a line for. One sold by a unit that is listed already is on its sheet alone. */
  const listed = m => m.lines.slice(1).filter((line, i, L) => line.unit !== m.hc.unit.value && L.findIndex(x => x.unit === line.unit) === i);
  /** A cell of All figures for a crop sold by more than one unit: a line to each. */
  function stacked(m, first, of) {
    const more = listed(m);
    return more.length ? [h('div.cd-of', annotated(first)), ...more.map(line => h('div.cd-of', annotated(of(line))))] : first;
  }

  // ── the season: when a crop is there to sell, week by week ──
  const TONE = { produce: '47,125,85', micro: '186,134,32', flower: '186,84,128' };
  const seasons = new WeakMap();
  /** The months the strips run over, April to December or from the first month there is anything to sell, and each crop's weeks in them. */
  function seasonOf() {
    const eng = App.seenEngine();
    if (seasons.has(eng)) return seasons.get(eng);
    const F = root.LRFForecast, model = F.kept(eng), at = month => model.index(new Date(model.year, month, 1)), season = F.season(model);
    const first = Math.min(3, season ? model.date(season.i0).getMonth() : 3), lo = at(first), span = model.days - lo;
    const months = [];
    for (let k = first; k < 12; k++) months.push({ name: new Date(model.year, k, 1).toLocaleString('en-US', { month: 'short' }), x: (at(k) - lo) / span * 100, w: ((k < 11 ? at(k + 1) : model.days) - at(k)) / span * 100 });
    const crops = new Map();
    for (const line of model.rows) {
      const weeks = crops.get(line.cropId) || { days: [], value: [] };
      for (let i = lo; i < model.days; i++) {
        const k = Math.floor((i - lo) / 7);
        weeks.days[k] = (weeks.days[k] || 0) + line.days[i];
        weeks.value[k] = (weeks.value[k] || 0) + line.value[i];
      }
      crops.set(line.cropId, weeks);
    }
    // every other month is shaded behind the strips, as on the charts
    const bands = months.map((m, i) => `${i % 2 ? 'transparent' : 'rgb(19 50 35 / 0.055)'} ${m.x.toFixed(2)}% ${(m.x + m.w).toFixed(2)}%`).join(', ');
    const out = { months, crops, week: 7 / span * 100, bands: `linear-gradient(to right, ${bands})` };
    seasons.set(eng, out);
    return out;
  }
  /** A crop's season as one strip on the months: the more there is to sell in a week, the darker. */
  function seasonStrip(m) {
    const S = seasonOf(), weeks = S.crops.get(m.id), tone = TONE[cropKind(m)] || TONE.produce, W = weeks ? (weeks.value.some(v => v > 0) ? weeks.value : weeks.days) : [], most = Math.max(...W, 0), runs = [];
    W.forEach((v, k) => { if (!(v > 1e-9)) return; const last = runs[runs.length - 1]; if (last && last.to === k) { last.to++; last.W.push(v); } else runs.push({ from: k, to: k + 1, W: [v] }); });
    const shade = v => `rgba(${tone},${(0.28 + 0.68 * v / most).toFixed(2)})`;
    return h('div.cd-n.c-season', { role: 'cell', 'aria-label': m.n && m.from ? `${day(m.from)} to ${day(m.to)}` : 'nothing to sell' }, runs.map(r => {
      const end = Math.min(100, r.to * S.week), stops = r.W.map((v, i) => `${shade(v)} ${(i / r.W.length * 100).toFixed(2)}% ${((i + 1) / r.W.length * 100).toFixed(2)}%`);
      return h('i', { style: { left: `${(r.from * S.week).toFixed(2)}%`, width: `${(end - r.from * S.week).toFixed(2)}%`, background: `linear-gradient(to right, ${stops.join(', ')})` } });
    }));
  }
  /** What wants a look, in the few words a line has room for. */
  const wants = m => { const flag = loud(m)[0]; return flag ? h('em.cd-hot', { title: flag.say }, flag.kind === 'end' ? 'When does picking end?' : KINDS[flag.kind][0]) : null; };
  const foundPic = (m, found, size) => (found && root.LRFThumbs.has(found.id) ? root.LRFThumbs.el({ varietyId: found.id, label: found.name, size, cls: 'cd-im' }) : photo(m, size));
  /** A press on a crop's line opens its sheet; a press on the line of the one that is open puts it away. */
  const toggle = id => { if (ui.cur === id && sheetShown()) close(); else open(id); };
  const named = (m, on, ...under) => h('button.cd-name', { type: 'button', 'aria-current': on ? 'true' : null, 'aria-expanded': String(on && sheetShown()), dataset: { hook: 'cd-open', key: `name|${m.id}` }, onclick: e => { e.stopPropagation(); toggle(m.id); } }, under);
  const lineOfCrop = (m, cls, on, kids) => h(`div.cd-r${cls}${on ? '.on' : ''}`, { role: 'row', dataset: { crop: m.id }, onclick: e => { if (!e.target.closest('input, select, button, label')) toggle(m.id); } }, kids);

  /** A crop's price as the list says it, with its unit. Read only on a phone, where a press on the line opens the crop, and for live trays, whose prices are the tray plan's. */
  function listPrices(m, tight) {
    const typed = !PHONE.matches && !traysPriced(m), said = n => (n == null || n === 0 ? '–' : price(n));
    const one = (field, unit) => h('div.cd-of', field, unit);
    const first = typed ? priceBox(m, 'row') : h('b', traysPriced(m) ? trayPrice(m).replace(' to ', '–') : said(m.hc.price.value));
    return [one(first, tight ? h('span.cd-u', unitOf(m)) : unitBox(m, 'row')),
      ...listed(m).map(line => one(typed ? root.LRFThings.priceBox(m, line, 'row', box) : h('b', said(line.price)), tight ? h('span.cd-u', line.unit) : root.LRFThings.unitBox(m, line, 'row', pick)))];
  }
  /** What the season gives, a line to each unit and product it is sold as. */
  function gives(m) {
    const F = root.LRFForecast, L = m.units.filter(u => u.total > 0);
    return L.length ? L.map(u => { const [n, ...unit] = F.amount(u.total, u.unit, u.group).split(' '); return h('div.cd-of', { title: u.thing ? 'Another product of this crop' : null }, n, h('span.cd-u', unit.join(' '))); }) : NA();
  }
  const cell = (cls, ...kids) => h(`div.cd-n${cls}`, { role: 'cell' }, kids);
  /** The list with nothing open: a column to a figure. */
  function openRow(m, most) {
    const found = foundVariety(m), on = ui.cur === m.id;
    return lineOfCrop(m, '', on, [h('div.cd-who', { role: 'cell' }, foundPic(m, found, 36), named(m, on, h('b', full(m)), found ? h('small.cd-found', D.varietyName(found, m.c)) : null, wants(m))),
      cell('.c-price', m.cover ? NA() : listPrices(m, false)), h('div.c-tick', { role: 'cell' }, tick(m)),
      cell('.c-pl', m.n ? num(m.n) : NA()), cell('.c-gives', m.cover ? NA() : gives(m)), seasonStrip(m),
      cell('.c-rev', h('i.cd-bar', { 'aria-hidden': 'true' }, h('i', { style: { width: `${most ? m.worth / most * 100 : 0}%` } })), h('b', m.worth ? money(m.worth) : '–'))]);
  }
  /** The list beside an open sheet, and on a phone: two lines to a crop. */
  function tightRow(m) {
    const found = foundVariety(m), on = ui.cur === m.id;
    return lineOfCrop(m, '.tight', on, [foundPic(m, found, 38), named(m, on, h('b', full(m))),
      h('div.cd-n.c-rev', { role: 'cell' }, h('b', m.worth ? money(m.worth) : '–')),
      h('div.cd-ln', { role: 'cell' }, h('div.c-tick', tick(m)), m.cover ? null : h('div.cd-n.c-price', listPrices(m, true)), found ? h('span.cd-found', D.varietyName(found, m.c)) : wants(m) || h('span.cd-u', m.n ? plural(m.n, 'planting') : 'Not planted')),
      seasonStrip(m)]);
  }
  const row = (m, typed, most) => (typed ? typedRow(m) : narrow() ? tightRow(m) : openRow(m, most));
  /** All figures: every figure of a crop in its column. */
  function typedRow(m) {
    const p = m.main, found = foundVariety(m), on = ui.cur === m.id, flag = loud(m)[0], soil = !m.hc.micro && p.env !== 'tower';
    // one line to a crop: where it grows in more than one place, the line says whose figures it holds
    const several = m.places.filter(x => x.n).length > 1, said = !m.n ? 'Not planted' : several ? `${found || m.name[1] ? SHORT[p.env].toLowerCase() : SHORT[p.env]}, ${num(p.n)} of ${plural(m.n, 'planting')}` : plural(m.n, 'planting');
    const under = [found ? h('em.cd-found', D.varietyName(found, m.c)) : m.name[1] ? h('em', m.name[1]) : null, h('span', said)];
    const cell = (cls, ...kids) => h(`div.cd-n${cls}`, { role: 'cell' }, ui.sources ? kids.flat().map(annotated) : kids);
    const kids = [h('div.cd-who', { role: 'cell' }, h('span.cd-pic', foundPic(m, found, 40), flag ? h('span.cd-pin', { role: 'img', 'aria-label': KINDS[flag.kind][0], title: flag.say }) : null), named(m, on, h('b', m.name[0]), h('small', under))),
      cell('.c-nur', m.cover || !p.nursery && !D.raised(m.c) ? NA() : nurseryBox(m, p, 'row')),
      PHONE.matches ? cell('.c-germ', ['tp', 'pot', 'ds'].includes(m.how) && !m.hc.micro && !m.cover ? germination(m, true) : NA()) : null,
      cell('.c-grow', p.varies || m.hc.micro ? h('button.cd-f.by', { type: 'button', dataset: { source: daysSource(m) }, title: m.hc.micro ? 'Set on the Nursery’s tray plan' : byWhom(m), 'aria-label': `${full(m)}, ${daysSaid(p)} growing days`, onclick: e => { e.stopPropagation(); if (m.hc.micro) toTrays(); else open(m.id, { varieties: true }); } }, daysSaid(p)) : growingBox(m, p, 'row')),
      cell('.c-harv', m.hc.micro || m.cover ? NA() : p.season ? endBox(m, p, 'row') : harvestBox(m, p, 'row')),
      cell('.c-space', soil ? [spaceCell(m, 'inRow'), spaceCell(m, 'rowSp')] : NA()),
      cell('.c-yield', m.hc.micro || m.cover ? NA() : [yieldBox(m, p, 'row'), h('small', perWord(m, p))]),
      cell('.c-price', m.cover ? NA() : stacked(m, priceBox(m, 'row'), line => root.LRFThings.priceBox(m, line, 'row', box))),
      cell('.c-unit', m.cover ? NA() : stacked(m, unitBox(m, 'row'), line => root.LRFThings.unitBox(m, line, 'row', pick))),
      h('div.c-tick', { role: 'cell' }, tick(m)), cell('.c-rev', m.worth ? money(m.worth) : NA())];
    return lineOfCrop(m, listed(m).length ? '.many' : '', on, kids);
  }
  function spaceBox(m, key, at) {
    const name = key === 'inRow' ? 'In-row spacing' : 'Spacing between rows';
    const f = D.cropFig(App.state.engine, m.c, key);
    return box({
      key: `${at}|${m.id}|${key}`,
      value: +m.c[key] > 0 ? +m.c[key] : 12,
      mine: f.mine,
      base: f.fallback > 0 ? 'Library' : 'Default',
      reset: f.fallback > 0 ? `Use ${fig(f.fallback)} ${unitLabel('inches', f.fallback)}` : 'Use default',
      min: 0.01,
      max: 2400,
      label: `${full(m)}, ${name.toLowerCase()} in inches`,
      save: n => setSpacing(m, { [key]: n }, `${name.toLowerCase()} ${n == null ? 'back to the default' : `${fromTo(fig(m.c[key]), fig(n))} ${unitLabel('inches', n)}`}`)
    });
  }
  function spaceCell(m, key) {
    const field = spaceBox(m, key, 'row');
    return h('label', h('span.cd-measure', field, h('span.cd-u', { 'aria-hidden': 'true' }, 'in.')), sourceLabel(field, true));
  }

  const HEAD = [['name', 'Crop', ''], ['nursery', 'Nursery', 'days'], ['growing', 'Growing', 'days'], ['harvest', 'Harvest', 'days or date'], ['spacing', 'Spacing', ''], ['yield', 'Yield', ''], ['price', 'Price', ''], ['unit', 'Unit', ''], null, ['revenue', 'Revenue', '']];
  const CLS = { germ: '.c-germ', nursery: '.c-nur', growing: '.c-grow', harvest: '.c-harv', spacing: '.c-space', yield: '.c-yield', price: '.c-price', unit: '.c-unit', revenue: '.c-rev' };
  /** The heads of the list: each sorts by its column, and a second press turns the order round. */
  function head(typed) {
    if (typed) return typedHead();
    const months = seasonOf().months, arrow = key => (ui.sort === key ? h('i', { 'aria-hidden': 'true' }, ui.dir > 0 ? '↓' : '↑') : null);
    const sorted = key => (ui.sort === key ? ((ui.dir > 0) === (key === 'name') ? 'ascending' : 'descending') : null);
    const by = (key, text) => h('button', { type: 'button', 'aria-pressed': String(ui.sort === key), dataset: { key: `sort|${key}` }, onclick: () => { ui.dir = ui.sort === key ? -ui.dir : 1; ui.sort = key; schedule(); } }, arrow(key), text);
    const col = (cls, key, text) => h(`div${cls}`, { role: 'columnheader', 'aria-sort': sorted(key) }, by(key, text));
    const month = cls => h(`div.c-months${cls}`, { role: 'columnheader', 'aria-label': 'Season' }, months.map(m => h('span', { style: { left: `${m.x}%`, width: `${m.w}%` } }, cls ? m.name[0] : m.name)));
    if (narrow()) return h('div.cd-hd.tight', { role: 'row' }, h('div', { role: 'columnheader', 'aria-sort': sorted('name') || sorted('price') }, by('name', 'Crop'), ', ', by('price', 'price')), col('.c-rev', 'revenue', 'Revenue'), month(months.length > 9 ? '.few.many' : '.few'));
    return h('div.cd-hd', { role: 'row' }, col('', 'name', 'Crop'), col('.c-price', 'price', 'Price'), h('span.c-tick', { role: 'columnheader', 'aria-label': 'Price confirmed' }), col('.c-pl', 'plantings', 'Plantings'), h('div.c-gives', { role: 'columnheader' }, 'Season'), month(''), col('.c-rev', 'revenue', 'Revenue'));
  }
  function typedHead() {
    const fields = PHONE.matches ? [...HEAD.slice(0, 2), ['germ', 'Germination', '%'], ...HEAD.slice(2)] : HEAD;
    return h('div.cd-hd', { role: 'row' }, fields.map(col => {
      if (!col) return h('span.c-tick', { role: 'columnheader', 'aria-label': 'Price confirmed' });
      const [key, text, unit] = col, by = ui.sort === key;
      if (key === 'germ') return h('div.c-germ', { role: 'columnheader' }, text, h('small', unit));
      const detail = key === 'spacing'
        ? h('small', ' ', h('span', 'In-row'), ' ', h('span', 'Between rows'))
        : unit ? h('small', ` ${unit}`) : null;
      const sort = () => {
        ui.dir = by ? -ui.dir : 1;
        ui.sort = key;
        schedule();
      };
      return h(`div${CLS[key] || ''}${by ? '.by' : ''}`, { role: 'columnheader', 'aria-sort': by ? ((ui.dir > 0) === (key === 'name' || key === 'unit') ? 'ascending' : 'descending') : null },
        h('button', { type: 'button', dataset: { key: `sort|${key}` }, title: key === 'spacing' ? 'Sort by in-row spacing' : null, onclick: sort },
          by ? h('i', { 'aria-hidden': 'true' }, ui.dir > 0 ? '↓' : '↑') : null, text, detail));
    }));
  }
  /** The press that mends a whole group under Check. */
  function groupActs(kind, L) {
    if (kind === 'end') {
      const heated = L.filter(m => m.issues.some(i => i.kind === 'end' && i.env === 'heated'));
      if (!heated.length) return null;
      const md = E.d2s(D.thanksgiving(crops().year)).slice(5);
      return h('div.cd-opts', h('button.cd-op', { type: 'button', dataset: { hook: 'cd-end-all' }, onclick: () => act(() => setFarmEnd(md)) }, h('b', day(D.thanksgiving(crops().year))), 'Thanksgiving, every heated crop'),
        h('button.cd-op', { type: 'button', onclick: () => open('farm', { focus: 'farm|end' }) }, 'Another day'));
    }
    if (kind === 'from') {
      const changes = L.map(m => ({ m, hint: (m.issues.find(i => i.kind === 'from') || {}).hint })).filter(x => x.hint).map(({ m, hint }) => startChange(m.id, hint));
      return h('div.cd-opts', h('button.cd-op', { type: 'button', dataset: { hook: 'cd-guide-all' }, title: 'What it moves is shown first', onclick: () => act(() => App.setStarts(changes, `Published starts used for ${plural(changes.length, 'crop')}`, { ask: true })) }, 'Use them all…'));
    }
    return null;
  }
  const startChange = (cropId, hint) => ({ cropId, from: hint.from, less: hint.less != null && hint.less !== App.state.engine.START_LESS ? hint.less : null });
  function divider(title, note, acts) {
    return h('div.cd-dv', { role: 'row' }, h('div', { role: 'cell' }, h('h3', title), note ? h('p', note) : null), acts || null);
  }
  function rows(L, typed) {
    const out = [], year = crops().year, most = Math.max(...crops().list.map(m => m.worth), 0);
    let was = null;
    for (const m of L) {
      const now = ui.query ? null : ui.show === 'check' ? KIND_IDS[kindOf(m)] : m.cover ? 'cover' : ui.sort === 'revenue' && ui.dir > 0 && !m.worth && !m.n ? 'idle' : null;
      if (now && now !== was) {
        if (now === 'cover') out.push(divider('Cover crops'));
        else if (now === 'idle') out.push(divider(`Not in the ${year} plan`));
        else out.push(divider(KINDS[now][0], KINDS[now][1], groupActs(now, L.filter(x => KIND_IDS[kindOf(x)] === now))));
      }
      was = now;
      out.push(row(m, typed, most));
    }
    return out;
  }
  /** Under Check, after the crops: the plantings that keep figures of their own, and the way to the rest of the loose ends. */
  function differs() {
    const n = Check.count();
    if (!n.figures && !n.guessed) return null;
    return divider('Plantings with figures of their own', n.figures ? `${plural(n.figures, 'figure')} on plantings ${n.figures === 1 ? 'does' : 'do'} not follow the crop’s. Most can, with nothing changing.` : `${plural(n.guessed, 'planting')} count from a start guessed from a supplier’s page.`,
      h('div.cd-opts', n.figures ? h('button.cd-op', { type: 'button', id: 'cdTidy', title: 'What can follow with no date, yield or dollar changing. Shown first.', onclick: () => act(() => Check.tidy()) }, 'Let them follow where nothing changes…') : null,
        h('button.cd-op', { type: 'button', id: 'cdDiffer', onclick: () => Check.open() }, 'See what differs…')));
  }
  function emptyNote() {
    if (ui.kind) {
      const text = `No ${kindWord(ui.kind)} match.`;
      return ui.query ? [`${text} `, h('button.btn.quiet.small', { type: 'button', onclick: () => adder(ui.query) }, 'Add it as a crop')] : text;
    }
    if (ui.query) return [`Nothing matches “${ui.query}”. `, h('button.btn.quiet.small', { type: 'button', onclick: () => adder(ui.query) }, 'Add it as a crop')];
    if (ui.show === 'ask') return 'Every price is confirmed.';
    if (ui.show === 'check') return 'Nothing to check.';
    return 'No crops yet. Add the first one.';
  }
  function columns() {
    const groups = { spacing: 'Spacing', nursery: 'Nursery', field: 'Field', price: 'Price' };
    return h('div.seg.cd-columns', { role: 'group', 'aria-label': 'Figures to show' },
      Object.entries(groups).map(([key, name]) => h('button', {
        type: 'button', 'aria-pressed': String(ui.columns === key), dataset: { key: `columns|${key}` },
        onclick: () => {
          ui.columns = key;
          schedule();
        }
      }, name)));
  }
  function drawList(at = null) {
    const host = $('cdList');
    if (at == null) {
      const old = host.querySelector('.cd-scroll');
      at = old ? old.scrollTop : 0;
    }
    const all = crops(), base = baseList(), L = shown(), typed = tableShown(), phone = PHONE.matches;
    if (host.classList.contains('typed') !== typed) {
      at = 0;
      host.scrollTop = 0;
    }
    const flagged = all.list.filter(m => loud(m).length).length, unsure = all.open.reduce((n, m) => n + m.worth, 0), cur = ui.cur && ui.cur !== 'farm' ? all.get(ui.cur) : null;
    const seg = (value, text, n) => h('button', { type: 'button', 'aria-pressed': String(ui.show === value && !ui.query), dataset: { key: `show|${value}`, show: value || 'all' }, onclick: () => { ui.show = value; ui.query = ''; ui.finding = false; ui.pinned = null; schedule(); } }, text, n == null ? null : h('small', num(n)));
    const counts = new Map();
    for (const m of base) {
      const k = cropKind(m);
      counts.set(k, (counts.get(k) || 0) + 1);
    }
    const chip = (value, label, n) => {
      const pressed = ui.kind === value;
      return h('button.chip', {
        type: 'button',
        'aria-pressed': String(pressed),
        disabled: n === 0 && !pressed,
        dataset: { key: `kind|${value}`, kind: value, hook: 'cd-kind' },
        onclick: () => {
          ui.kind = pressed ? '' : value;
          ui.pinned = null;
          schedule();
        }
      }, label, h('small', num(n)));
    };
    const kinds = root.LRFForecast.GROUPS.map(([g, short]) => chip(g, short, counts.get(g) || 0));
    const defaults = h('button.chip.cd-every', { type: 'button', 'aria-pressed': String(ui.cur === 'farm' && sheetShown()), dataset: { hook: 'cd-every', key: 'every' }, onclick: () => toggle('farm') }, 'Every crop’s defaults');
    const table = ui.table ? h('button.btn', { type: 'button', dataset: { hook: 'cd-table-close', key: 'table' }, onclick: () => { ui.table = false; schedule(); } }, icon(BACK), phone || !cur && ui.cur !== 'farm' ? 'Crops' : cur ? cur.name[0] : 'Every crop')
      : h('button.btn', { type: 'button', title: 'Every crop’s figures in one table, typed in place', dataset: { hook: 'cd-table', key: 'table' }, onclick: () => { ui.table = true; schedule(); } }, 'All figures');
    const add = h('button.btn.cd-add', { type: 'button', title: 'One the planner knows, or a name of your own', 'aria-label': 'Add a crop', dataset: { hook: 'cd-add', key: 'add' }, onclick: () => adder('') }, icon(PLUS), phone ? 'Add a crop' : null);
    const finding = !phone || ui.finding || !!ui.query;
    const find = h('label.cd-find', icon(FIND), h('input', { type: 'search', id: 'cdFind', placeholder: 'Find a crop or variety', 'aria-label': 'Find a crop or variety', autocomplete: 'off', value: ui.query, dataset: { key: 'find' }, oninput: e => { ui.query = e.target.value; ui.pinned = null; schedule(); } }));
    host.dataset.columns = ui.columns;
    if (quietLink) $('cdKeep').append(quietLink);
    UI.add(clear(host),
      h('header.cd-lh',
        h('div.cd-ti', h('div.cd-title', h('h2', { id: 'cdTitle' }, typed && phone ? 'All figures' : 'Crop data'), help()),
          h('p.cd-figs', h('span', h('b', money(all.worth)), ' projected revenue'), typed ? h('span', all.open.length ? [h('b', money(unsure)), ' of it at unconfirmed prices'] : 'every price is confirmed') : null)),
        h('div.cd-acts', phone && !typed ? [
          h('button.btn', { type: 'button', 'aria-label': 'Find a crop or variety', 'aria-expanded': String(finding), dataset: { hook: 'cd-finding', key: 'finding' }, onclick: () => { ui.finding = !finding; if (finding) ui.query = ''; else ui.focus = 'find'; schedule(); } }, icon(FIND)),
          h('button.btn.cd-dots-key', { type: 'button', 'aria-label': 'More', dataset: { hook: 'cd-more', key: 'dots' }, onclick: e => e.currentTarget.nextElementSibling.togglePopover() }, icon(DOTS)),
          h('div.cd-menu.cd-dots', { popover: 'auto', 'aria-label': 'More of Crop data' }, h('div', kinds), table, add, defaults)] : [table, phone ? null : add]),
        h('div.cd-tools', finding ? find : null,
          h('div.seg', { role: 'group', 'aria-label': 'Which crops to list' }, seg('', 'All', phone ? all.list.length : null), seg('ask', 'Confirm', all.open.length), seg('check', 'Check', flagged)),
          phone ? (typed ? sourceButton() : null) : h('div.sd-filters', { role: 'group', 'aria-label': 'Which kinds' }, kinds, defaults, typed ? sourceButton() : null)),
        typed && phone ? columns() : null),
      h('div.cd-plate.cd-card', h('div.cd-scroll', { role: 'table', 'aria-label': 'Crops', style: { '--bands': seasonOf().bands } }, head(typed), rows(L, typed),
        L.length ? null : h('p.cd-none', emptyNote()),
        ui.show === 'check' && !ui.query ? [differs(), h('p.cd-none', quietLink)] : null),
      sheetShown() ? null : bar()));
    host.classList.toggle('typed', typed);
    const scroller = host.querySelector('.cd-scroll');
    if (scroller) scroller.addEventListener('scroll', () => { ui.listScroll = scroller.scrollTop; }, { passive: true });
    return { scroller, at };
  }
  let quietLink = null;   // the way to Loose ends while nothing is counted (js/panels.js writes it): lent to the list under Check
  const sheetShown = () => !!ui.cur && !ui.table;

  // ───────────────────────── the sheet ─────────────────────────
  function farmFig() {
    const s = App.state.plan.settings, set = s.buffer != null && s.buffer !== '' && Number.isFinite(+s.buffer);
    return { germ: +s.germ > 0 ? +s.germ : 85, spare: set ? +s.buffer : 10, spareSet: set, turnover: Math.max(0, Math.round(s.turnover != null && Number.isFinite(+s.turnover) ? +s.turnover : 7)) };
  }

  function strip(m, p, longest) {
    const where = m.places.length > 1 ? ` ${IN[p.env]}` : '';
    const stage = (cls, control, name, size) => h(`label.cd-sg${cls}`, { style: { flex: `${Math.max(size, 0.5)} 1 0` } }, control, h('span', [].concat(name).map(part => h('i', part))), sourceLabel([].concat(control)[0], true));
    const S = [];
    if (D.raised(m.c) && p.timing) S.push(stage('.s1', nurseryBox(m, p, 'strip'), p.env === 'tower' ? 'Rockwool' : 'Nursery', p.nursery));
    S.push(p.varies || m.hc.micro
      ? stage('.s2' + (p.lo !== p.hi ? '.rg' : ''), h('button.cd-f.by', { type: 'button', dataset: { source: daysSource(m) }, title: m.hc.micro ? 'Set on the Nursery’s tray plan' : byWhom(m), 'aria-label': `${daysSaid(p)} growing days${where}`, onclick: () => { if (m.hc.micro) toTrays(); else toVarieties(); } }, daysSaid(p)), m.hc.micro ? 'Growing' : ['Growing', App.state.engine.varietiesOf(m.id).length ? ', by variety' : ', by planting'], p.days)
      : stage('.s2', growingBox(m, p, 'strip'), 'Growing', p.days));
    if (!m.hc.micro && !m.cover) {
      S.push(p.season && p.end ? stage(`.s3.dt${p.end.by === 'year' && p.env !== 'field' ? '.open' : ''}`, [endBox(m, p, 'strip'), p.once ? null : icon(CARET)], endSaid(m, p), p.window)
        : stage('.s3', harvestBox(m, p, 'strip'), p.once ? ['Harvest', ', one cut'] : 'Harvest', p.window));
      S.push(stage('.s4', box({ key: `strip|${m.id}|${p.env}|turnover`, value: p.turnover, mine: m.hc.turnover.mine, base: 'Farm', reset: `Use ${farmFig().turnover} ${daysWord(farmFig().turnover)}`, whole: true, max: 400, label: `${full(m)}, turnover days`, save: n => setTurnover(m, p, n) }), 'Turnover', p.turnover));
    }
    const left = longest - p.length;
    return h(`div.cd-strip${S.length === 1 ? '.solo' : ''}`, { dataset: { place: p.env } }, S, left > 2 ? h('i', { style: { flex: `${left} 1 0` } }) : null);
  }
  const ENDS_BY = { frost: 'to first frost', cover: 'to frost, under cover', close: 'the garden closes', record: 'the crop’s own day', farm: 'the farm’s day', year: 'no end set' };
  function endSaid(m, p) {
    const e = p.end;
    if (p.once) return ['Harvest', ', one cut, bed held'];
    if (e.cut) return ['Harvest', `, ${e.cut === 'frost' ? 'first frost' : 'the closing day'} cuts ${day(e.typed)} short`];
    if (e.mine) return +e.date === +D.thanksgiving(m.year) ? ['Harvest', ', to Thanksgiving'] : 'Harvest';
    return ['Harvest', `, ${e.by === 'year' && p.env === 'field' ? 'to the year’s end' : ENDS_BY[e.by]}`];
  }
  function lineOf(m, p, longest) {
    const e = p.earns;
    const yieldField = m.hc.micro || m.cover ? null : yieldBox(m, p, 'strip');
    return h(`div.cd-pl${ui.from && ui.from.env === p.env ? '.here' : ''}`, { dataset: { place: p.env } },
      h('div.cd-pn', h('b', h('span.wide', PLACE[p.env]), h('span.slim', SHORT[p.env])), h('small', p.n ? plural(p.n, 'planting') : 'Not planted')), strip(m, p, longest),
      m.hc.micro || m.cover ? null : [h(`label.cd-py${p.sellable ? '.pc' : ''}`, yieldField, p.sellable ? h('i', '%') : null, h('span', p.sellable ? 'sellable' : perWord(m, p)), sourceLabel(yieldField, true)),
        h('div.cd-pe', e ? { title: e.planned ? `What the plantings ${IN[p.env]} come to in ${m.year}, on average, from the Forecast` : 'From its yield, price and spacing: it is not planted there' } : null, h('b', e ? (e.value >= 1000 ? money(e.value) : price(e.value)) : '–'), h('span', e ? e.per.replace(/^a /, 'per ') : 'per bed foot'))]);
  }
  /** Under the strips: seed to first pick, what the days are counted from, and the option to add another place. */
  function foot(m) {
    const sums = m.places.filter(p => p.nursery).map(p => [p.env, p.nursery + p.days]);
    const same = new Set(sums.map(s => s[1])).size === 1;
    return h('div.cd-foot',
      sums.length ? h('p.cd-foot-line', 'Seed to first pick: ', same ? h('b', `${sums[0][1]} days`) : sums.map(([env, n], i) => [i ? ', ' : '', h('b', i ? `${n}` : `${n} days`), ` ${IN[env]}`])) : null,
      counted(m), addPlace(m));
  }
  /** A line for a place the crop is not planted in yet, so that its figures there can be set first. Nothing is written by asking. */
  function addPlace(m) {
    if (!m.more.length) return null;
    const add = env => {
      ui.asked.set(m.id, [...(ui.asked.get(m.id) || []), env]);
      cache.delete(App.state.engine);
      ui.focus = `strip|${m.id}|${env}|growing`;
      schedule();
    };
    return h('span.cd-unit-add',
      h('select.cd-f.cd-more-places', { 'aria-label': `Another place for ${full(m)}`, title: 'Set figures for a place it is not planted in yet', dataset: { key: `place|${m.id}`, hook: 'cd-place' }, onchange: e => { if (e.target.value) add(e.target.value); } },
        h('option', { value: '' }, 'Add a place'), m.more.map(env => h('option', { value: env }, PLACE[env]))));
  }
  /** "Days counted from": never changed by typing days, only here, and the answer says what moved. */
  function counted(m) {
    const eng = App.state.engine;
    if (m.hc.micro || eng.startFixed(m.c)) return null;
    const rule = eng.startRule(m.id);
    const kept = m.places.find(p => p.timing && p.timing.off && p.timing.mine);
    return h('p.cd-counted', { dataset: { hook: 'cd-counted' } }, h('label', 'Counted from ',
      pick({ key: `from|${m.id}`, value: rule.set ? rule.from : '', mine: rule.set, label: 'Days counted from', tip: 'What a typed figure is kept as. The strip always shows days in the bed.', options: [['', 'transplanting, not set'], ...Object.entries(FROM)], save: v => App.setStart(m.id, { from: v || null }, words(m, null, v ? `days counted from ${FROM[v]}` : 'where its days count from is not set')) })),
    rule.from === 'direct' ? h('label', ', less ', box({ key: `less|${m.id}`, value: rule.less, mine: rule.lessSet ? rule.less : null, whole: true, max: 120, label: 'Days less as a transplant', save: n => App.setStart(m.id, { less: n }, words(m, null, `${n == null ? eng.START_LESS : n} days less as a transplant`)) }), ' as a transplant') : null,
    kept ? `: ${kept.bed} in the bed is ${kept.timing.mine}` : '');
  }

  function issue(m, i) {
    const acts = [];
    let say = i.say;
    const op = (bold, text, run, hook) => acts.push(h('button.cd-op', { type: 'button', dataset: { hook: hook || 'cd-mend' }, onclick: run }, bold ? h('b', bold) : null, text));
    if (i.kind === 'end') {
      const p = m.places.find(x => x.env === i.env);
      for (const [date, name] of endDays(m.year, i.env).slice(0, 2)) op(day(date), name, () => act(() => setEnd(m, p, E.d2s(date).slice(5))), 'cd-end-day');
      op('', 'Another day', () => { const el = document.querySelector(`#cdSheet [data-key="strip|${CSS.escape(m.id)}|${i.env}|end"]`); if (el) el.focus(); });
    } else if (i.kind === 'from') op('', `Count from ${FROM[i.hint.from]}`, () => act(() => App.setStarts([startChange(m.id, i.hint)], words(m, null, `days counted from ${FROM[i.hint.from]}`))), 'cd-guide');
    else if (i.kind === 'product' && i.t) {
      const [asks, answers] = root.LRFThings.question(m, i);
      say = `${i.say} ${asks}`.trim();
      for (const [bold, text, run] of answers) op(bold, text, run);
    } else if (i.kind === 'raise') op('', `Use ${i.days} days`, () => act(() => setRecord(m, { gh: i.days / 7, startDays: i.days }, `nursery ${i.days} days`)));
    return h(`p${QUIET.has(i.kind) ? '.quiet' : ''}`, { dataset: { issue: i.kind } }, h('span', say), acts.length ? h('span.cd-opts', acts) : null);
  }

  // ── nursery ──
  const how = m => line('Started as', m.how === 'live' ? fixed('Live trays') : pick({ key: `how|${m.id}`, value: m.how, mine: ['method', 'prop', 'plantingMaterial'].some(k => (D.ownRec(App.state.plan, m.id) || {})[k] != null), label: 'Started as', options: Object.entries(HOW).filter(([k]) => k !== 'live'),
    save: to => recordStep(m, words(m, null, `started as ${HOW[to].toLowerCase()}`), D.howOps(App.state.engine, m.c, to)) }));
  function recordBox(m, name, key, o = {}) {
    const f = D.cropFig(App.state.engine, m.c, key, o.farm), k = o.times || 1, unit = o.unit || '';
    const reset = f.fallback == null ? 'Clear setting' : `Use ${fig(f.fallback * k)}${unit === '%' ? '%' : unit ? ` ${unit}` : ''}`;
    const field = box({ key: `rec|${m.id}|${key}`, base: f.fallback != null ? 'Library' : null, reset, value: f.value == null ? null : f.value * k, mine: f.mine, label: `${name}${unit ? `, ${unit}` : ''}`, ph: o.ph || 'not set', ...o, save: n => setRecord(m, { [key]: n == null ? null : n / k, ...(o.with ? o.with(n) : {}) }, `${name.toLowerCase()} ${n == null ? 'back to the default' : `${fromTo(f.value == null ? null : fig(f.value * k), fig(n))}${unit ? (unit === '%' ? '%' : ` ${unit}`) : ''}`}`) });
    return o.table ? field : line(name, field, f.value == null ? '' : o.short || unit);
  }
  function germination(m, table = false) {
    const label = table ? `${full(m)}, germination in percent` : 'Germination, %';
    return recordBox(m, 'Germination', 'germ', { farm: farmFig().germ, unit: '%', min: 0.1, max: 100, label, table });
  }
  function hardeningRow(m, mine, farmDays) {
    // Leave the inherited value empty so typing the same number can still pin it to this crop.
    const field = box({
      key: `harden|${m.id}`, cls: '.cd-harden', value: mine, mine, ph: String(farmDays), max: 21, digits: true,
      source: mine == null ? 'Farm default' : 'Crop setting', label: 'Hardening off, days',
      reset: `Use ${plural(farmDays, 'day')}`,
      save: n => setRecord(m, { hardenDays: n },
        n == null ? `hardening off follows the farm default (${plural(farmDays, 'day')})` : n ? `harden off for ${plural(n, 'day')}` : 'skip hardening off')
    });
    field.defaultValue = field.value;
    field.dataset.hint = mine == null ? `Farm default · ${plural(farmDays, 'day')}. Enter 0 to skip.` : 'Enter 0 to skip or clear to use the farm default.';
    field.setAttribute('aria-description', field.dataset.hint);
    const note = mine == null ? 'Farm default' : mine === 0 ? 'Skipped' : '';
    const label = note && !ui.sources ? ['Hardening off', h('span.cd-origin', note)] : 'Hardening off';
    return line(label, field, daysWord(mine ?? farmDays));
  }
  function nursery(m) {
    const eng = App.state.engine, plan = App.state.plan, c = m.c, farm = farmFig();
    if (m.hc.micro) return trayGroup(m);
    if (['plant', 'bulb', 'clove', 'piece'].includes(m.how)) {
      return group('Nursery', [how(m), m.how === 'plant' ? recordBox(m, 'Spare plants', 'spare', { farm: farm.spareSet ? farm.spare : 0, unit: '%', max: 100 }) : null], 'Nothing is sown in the nursery.');
    }
    if (m.how === 'ds') {
      const ft = D.cropFig(eng, c, 'seedsFt').value;
      return group('Seeding', [how(m), recordBox(m, 'Seeds per foot of row', 'seedsFt', { max: 1000, ph: 'one per plant' }), germination(m)], ft ? ['100 ft of bed takes ', h('b', num(100 * D.perFoot(eng, c, m.main.env) * (+c.inRow > 0 ? +c.inRow : 12) / 12 * ft)), ' seeds.'] : 'One seed a plant.');
    }
    const soil = m.places.find(p => p.env !== 'tower'), tower = m.places.find(p => p.env === 'tower'), spc = D.cropFig(eng, c, 'spc'), potted = c.prop === 'potup' || c.prop === 'pot', harden = eng.hardenDays(c);
    const g = D.cropFig(eng, c, 'germ', farm.germ).value, spare = D.cropFig(eng, c, 'spare', farm.spare).value;
    const trays = root.LRFSowing.list(plan.nursery || {}).filter(x => x.active !== false && !x.sheet && x.cells > 1 && !x.invalid).map(x => x.cells), cells = +c.tray || 72;
    const R = [how(m)];
    if (soil && c.prop !== 'pot') R.push(line('Plug tray', pick({ key: `tray|${m.id}`, value: cells, base: recordBase(m, 'tray'), mine: recordMine(m, 'tray') != null, label: 'Plug tray, cells', options: [...new Set([...trays, cells])].sort((a, b) => a - b).map(n => [n, n]), save: v => setRecord(m, { tray: +v }, `plug tray ${cells} to ${v} cells`) })));
    if (tower) R.push(line('Rockwool sheet', fixed(String(root.LRFSowing.ROCKWOOL_SHEET.cells))));
    R.push(recordBox(m, 'Seeds per cell', 'spc', { min: 0.1, max: 50 }));
    if (spc.value > 1) R.push(line('Extra cells', pick({ key: `station|${m.id}`, value: c.station === true ? 'none' : 'germ', mine: c.station === true, label: 'Extra cells', tip: 'A cell of several seeds can be counted as one sure station, with no cells over for germination.', options: [['germ', 'For germination'], ['none', 'None']], save: v => setRecord(m, { station: v === 'none' ? true : null }, v === 'none' ? 'no extra cells for germination' : 'extra cells for germination') })));
    R.push(germination(m), recordBox(m, 'Spare plants', 'spare', { farm: farm.spare, unit: '%', max: 100 }));
    if (soil) {
      const after = Math.round((+c.potUpWk > 0 ? +c.potUpWk : 2) * 7), up = c.prop === 'potup', upAt = n => setRecord(m, { prop: 'potup', potUpWk: n / 7 }, `potted up at ${n} days`);
      if (c.prop !== 'pot') R.push(line('Potted up', pick({ key: `potup|${m.id}`, value: up ? 'yes' : 'no', mine: up, label: 'Potted up', options: [['no', 'No'], ['yes', 'Yes']], save: v => (v === 'yes' ? upAt(after) : setRecord(m, { prop: null }, 'not potted up')) })));
      if (up) R.push(line('Potted up at', box({ key: `upat|${m.id}`, value: after, mine: recordMine(m, 'potUpWk') != null ? after : null, whole: true, min: 1, max: 365, label: 'Days from seeding to potting up', save: n => (n == null ? setRecord(m, { potUpWk: null }, 'potted up at the default days') : upAt(n)) }), daysWord(after)));
      if (potted) {
        const size = +c.potSize > 0 ? +c.potSize : 4.5, carrier = c.carrierSize || 0;
        R.push(line('Pot', pick({ key: `pot|${m.id}`, value: size, mine: recordMine(m, 'potSize') != null, label: 'Pot size', options: [...new Set([4, 4.5, size])].map(n => [n, `${n} in`]), save: v => setRecord(m, { potSize: +v }, `into ${v} in pots`) })),
          line('Pots per carrier', pick({ key: `carrier|${m.id}`, value: carrier, mine: !!carrier, label: 'Pots per carrier', options: [[0, `The farm’s${eng.carrierSize(null) ? ` ${eng.carrierSize(null)}` : ''}`], [10, 10], [15, 15]], save: v => { const ops = D.cropOps(eng, c, { carrierSize: +v || null }); return recordStep(m, words(m, null, +v ? `${v} pots a carrier` : 'pots a carrier as the farm’s'), ops && ops.concat(+v ? D.carrierOps(plan, null) || [] : [])); } })));
      }
      if (soil.nursery) {
        const outside = c.raisedOutside === true;
        R.push(h('label.cd-l.cd-outdoor', h('span', 'Outdoor bench'), h('input', {
          type: 'checkbox', checked: outside, dataset: { key: `bench|${m.id}` },
          onchange: e => {
            const on = e.target.checked;
            act(() => setRecord(m, { raisedOutside: on || null }, on ? 'raised outdoors from sowing' : 'raised under cover'));
          }
        })));
        if (outside) R.push(line('Hardening off', fixed('Not needed')));
        else {
          const mine = eng.hardenOverride(c), farmDays = eng.hardenDays();
          const rule = eng.coolRules().find(x => x.cropId === m.id), heat = rule && rule.after != null ? +rule.after : Math.max(0, soil.nursery - harden);
          R.push(line('Under heat', box({ key: `heat|${m.id}`, value: heat, base: 'Calculated', reset: 'Use default', mine: rule ? heat : null, whole: true, max: 60, label: 'Days under heat', tip: 'Days on the heated benches before the trays move to the unheated ones.', save: n => { const before = plan.nursery || null, after = n == null ? N.removeCool(before, m.id) : N.setCool(before, m.id, { after: n }); return recordStep(m, words(m, null, n == null ? 'under heat until hardening off' : `under heat ${fromTo(heat, n)} days, then the unheated benches`), [{ kind: 'nursery', before, after }]); } }), daysWord(heat)),
            hardeningRow(m, mine, farmDays));
        }
      }
    }
    const need = c.station === true && spc.value > 1 ? 100 * (1 + spare / 100) : 100 * (1 + spare / 100) / (g / 100);
    return group('Nursery', R, ['For 100 plants, sow ', h('b', num(Math.ceil(need - 1e-9))), ' cells']);
  }
  /** A live tray: how one is sown. Its days and its price are the tray plan's. */
  function trayGroup(m) {
    const eng = App.state.engine, live = eng.liveSow(m.c), own = D.ownRec(App.state.plan, m.id), rec = (own && own.liveSow) || {};
    const set = (change, text, grams) => {
      const after = { ...own, liveSow: { ...rec, how: live.how, ...change } };
      for (const key of Object.keys(after.liveSow)) if (after.liveSow[key] == null) delete after.liveSow[key];
      if (grams !== undefined) after.seedG = grams;
      return recordStep(m, words(m, null, text), [{ kind: 'crop', before: own, after }]);
    };
    const figure = (name, key, value, o, save) => line(name, own ? box({ key: `live|${m.id}|${key}`, value: +value > 0 ? +value : null, mine: +value > 0 ? +value : null, ph: 'to set', label: name, ...o, save }) : fixed('–'), o.unit || '');
    return group('Tray', [line('Tray', fixed('open 10 × 20')),
      line('Sown in', own ? pick({ key: `live|${m.id}|how`, value: live.how, mine: !!rec.how, label: 'Sown in', options: [['open', 'An open tray'], ['cells', 'Cells']], save: v => set({ how: v }, `sown in ${v === 'open' ? 'an open tray' : 'cells'}`) }) : fixed(live.how === 'open' ? 'an open tray' : 'cells')),
      live.how === 'cells' ? [figure('Cells per tray', 'cells', rec.cells, { whole: true, min: 1, max: 1000 }, n => set({ cells: n }, `cells a tray ${n == null ? 'emptied' : num(n)}`)), figure('Seeds per cell', 'perCell', rec.perCell, { min: 0.1, max: 1000 }, n => set({ perCell: n }, `seeds a cell ${n == null ? 'emptied' : fig(n)}`))]
        : figure('Seed per tray', 'grams', m.c.seedG, { unit: 'g', max: 2000 }, n => set({}, `seed a tray ${n == null ? 'emptied' : `${fig(n)} g`}`, n))],
    ['Days and prices are set on the ', h('button.link', { type: 'button', onclick: toTrays }, 'Nursery’s tray plan'), '.']);
  }

  // ── bed ──
  function bed(m) {
    if (m.hc.micro) return null;
    const eng = App.state.engine, c = m.c, own = D.ownRec(App.state.plan, m.id) || {}, lib = eng.lib.fieldSeasons[m.id] || 'none', soil = m.places.some(p => p.env !== 'tower'), base = !!(D.libCrop(eng, m.id) || {}).frostTender;
    const season = line('Season', pick({ key: `season|${m.id}`, value: eng.fieldSeasonFor(c), mine: !!own.fieldSeason, label: 'Season', tip: 'When the field opens to it: the farm’s cool-season or warm-season day.', options: [['none', 'Not set'], ['cool', 'Cool'], ['warm', 'Warm']], save: v => setRecord(m, { fieldSeason: v === lib ? null : v }, v === 'none' ? 'no field season' : `a ${v}-season crop`) }));
    const frost = line('Frost', pick({ key: `frost|${m.id}`, value: c.frostTender ? 1 : 0, mine: own.frostTender != null && !!D.libCrop(eng, m.id), label: 'Frost', tip: 'A tender crop’s harvest ends at the first frost in open ground.', options: [[1, 'Tender'], [0, 'Hardy']],
      save: v => { const tender = v === '1', ops = D.cropOps(eng, c, { frostTender: D.libCrop(eng, m.id) && tender === base ? null : tender }); return ops ? App.revise(words(m, null, tender ? 'frost-tender' : 'hardy to frost'), ops) : false; } }));
    if (!soil) return group('Tower', [line('Plants per site', fixed('1')), season, frost]);
    const ownRows = +c.rowsPerBed > 0 ? +c.rowsPerBed : null;
    return group('Bed', [
      line('In-row', spaceBox(m, 'inRow', 'sheet'), 'in'),
      line('Between rows', spaceBox(m, 'rowSp', 'sheet'), 'in'),
      line('Rows per bed', box({ key: `rec|${m.id}|rowsPerBed`, value: ownRows, mine: ownRows, base: 'Bed width', reset: 'Use bed width', whole: true, min: 1, max: 1000, ph: 'by width', label: 'Rows per bed', save: n => setSpacing(m, { rowsPerBed: n }, n == null ? 'rows per bed by its width' : `rows per bed ${fromTo(ownRows, n)}`) })),
      line('Drip lines', box({ key: `rec|${m.id}|tapeLines`, value: +c.tapeLines > 0 ? +c.tapeLines : null, mine: recordMine(m, 'tapeLines'), reset: 'Clear setting', whole: true, min: 1, max: 6, ph: 'not set', label: 'Drip lines per bed', save: n => { const ops = D.cropOps(eng, c, { tapeLines: n }); return ops ? App.revise(words(m, null, n == null ? 'drip lines per bed not set' : `drip lines per bed ${fromTo(+c.tapeLines > 0 ? c.tapeLines : null, n)}`), ops, { still: true, more: App.feature('water') ? 'water and feed count by it' : '' }) : false; } })),
      season, frost], [h('b', fig(D.perFoot(eng, c, m.places.find(p => p.env !== 'tower').env))), ' plants a foot of bed']);
  }

  // ── harvest and sale ──
  const otherWayCache = new WeakMap();
  /** Each place's yield said the other way, a total for a week's picking or a week's for a total: what the switch would make of it. */
  function otherWay(m) {
    const eng = App.state.engine;
    const places = m.places.filter(p => p.cell && p.cell.value != null && !p.sellable);
    if (!places.length) return [];
    let byCrop = otherWayCache.get(eng);
    if (!byCrop) {
      byCrop = new Map();
      otherWayCache.set(eng, byCrop);
    }
    const key = `${m.id}|${places.map(p => p.env).join(',')}`;
    if (byCrop.has(key)) return byCrop.get(key);
    const ops = App.sellOps(m.id, patternOf(m.hc.weekly ? 'spread' : 'weekly'));
    if (!ops) {
      byCrop.set(key, []);
      return [];
    }
    const after = ops.length === 1 && ops[0].kind === 'assume'
      ? E.create({ ...App.state.plan, assumptions: ops[0].after, plantings: [] }, eng.lib)
      : App.engineAfter(ops);
    const { cells } = after.harvestFor(m.id);
    const res = places.map(p => ({ p, n: cells[p.env].value }));
    byCrop.set(key, res);
    return res;
  }
  function harvest(m) {
    if (m.hc.micro || m.cover) return null;
    const { hc } = m, season = m.main.season, R = [];
    R.push(line('Picked', pick({ key: `picked|${m.id}`, value: hc.pattern.value, mine: hc.pattern.mine != null, label: 'Picked', tip: 'Gradually: the yield is a week’s picking. On demand: a total, spread evenly. Clear: a total, all of it the day it is ready.', options: Object.entries(PATTERN), save: v => setPattern(m, v) })));
    if (hc.pattern.value !== 'once') R.push(line('Harvest period', pick({ key: `span|${m.id}`, value: season ? 'season' : 'days', mine: hc.days.mine != null, label: 'Harvest period', options: [['season', 'The season'], ['days', 'Set days']], save: v => setSpan(m, v) })));
    if (hc.young) ['Yield, planting year', 'Yield, second year'].forEach((name, i) => { const y = hc.young[i]; R.push(line(name, box({ key: `young|${m.id}|${i}`, value: y.value, mine: y.mine, max: 100, ph: 'all of it', tip: y.source ? `Published: ${y.source}` : null, label: `${name}, percent of a full yield`, save: n => App.setSell(m.id, { young: hc.young.map((x, j) => (j === i ? n : x.mine)) }, words(m, null, `${name.toLowerCase()} ${n == null ? 'back to the default' : `${fig(n)}%`}`), { still: true }) }), y.value == null ? '' : '%')); });
    R.push(line('Storage', box({ key: `keep|${m.id}`, value: hc.keep.value || null, mine: hc.keep.mine || null, max: 104, ph: 'none', label: 'Storage, weeks', save: n => App.setSell(m.id, { keep: n }, words(m, null, n ? `keeps ${fig(n)} week${n === 1 ? '' : 's'}` : 'does not keep'), { still: true }) }), hc.keep.value ? weeksWord(hc.keep.value) : ''));
    if (hc.house.farm) R.push(line('Personal use', box({ key: `home|${m.id}`, value: 100 - hc.house.sold, mine: hc.share.mine, max: 100, label: 'Personal use, percent', save: n => App.setSell(m.id, { share: n == null ? null : 100 - n }, words(m, null, n == null ? 'personal use back to the default' : `personal use ${fig(100 - hc.house.sold)} to ${fig(n)}%`), { still: true }) }), '%'));
    const unit = hc.unit.value, per = hc.basis === 'ft' ? 'per ft' : 'per plant', rates = hc.pattern.value === 'once' ? [] : otherWay(m);
    const about = !rates.length ? null : ['About ', rates.map(({ p, n }, i) => [i ? ', ' : '', h('b', `${fig(n)}${i ? '' : ` ${unitWord(unit, n)}`}`.trim()), i ? '' : ` ${per} ${hc.weekly ? 'in all' : 'each week'}`, rates.length > 1 ? ` ${IN[p.env]}` : '']), '.'];
    const sold = root.LRFThings.sold(m);
    return h('div', group('Harvest and sale', R, sold ? [about, about ? ' ' : '', `${sold} to sell in ${m.year}.`] : about), root.LRFThings.parts(m, kit));
  }

  // ── varieties ──
  const toVarieties = () => { if (PHONE.matches && !ui.parts.has('varieties')) { ui.parts.add('varieties'); render(); } const el = document.querySelector('#cdSheet .cd-vs'); if (!el) return; el.scrollIntoView({ block: 'nearest', behavior: STILL.matches ? 'auto' : 'smooth' }); const f = el.querySelector('input.cd-f'); if (f) f.focus({ preventScroll: true }); };
  function setVarietyDays(m, v, envs, was, n) {
    const eng = App.state.engine, label = `${m.c.name}: ${D.varietyName(v, m.c)} ${n == null ? 'back to its default days' : `growing ${fromTo(was, n)} days`}`;
    return App.setAssumption('varieties', v.id, envs, n == null ? 0 : D.daysToKeep(eng, 'varieties', v.id, envs[0], n), label);
  }
  function variety(m, v, cols) {
    const eng = App.state.engine;
    const used = m.used.get(v.id);
    const places = D.varietyPlaces(eng, m, v, App.shows(eng));
    const has = new Set(places);
    const name = D.varietyName(v, m.c);
    const opened = ui.open.has(v.id);
    const rule = eng.sellVRule(v.id);
    const cells = cols.map(env => {
      if (!has.has(env)) {
        return h('span.cd-na', { 'aria-label': `not in ${PLACE[env].toLowerCase()}` }, '–');
      }
      const t = eng.timingFor(m.id, v.id, env);
      return box({
        key: `variety|${v.id}|${env}`,
        value: t.bed,
        mine: t.mine,
        source: t.mine != null ? 'Variety setting' : timingBase(m, t, env) || 'Variety',
        reset: 'Use default',
        whole: true,
        min: 1,
        max: 730,
        cls: '.d',
        tip: cols.length > 1 ? PLACE[env] : null,
        label: `${name}, growing days${cols.length > 1 ? ` ${IN[env]}` : ''}`,
        save: n => setVarietyDays(m, v, [env], t.bed, n)
      });
    });
    const own = rule.unit || rule.price != null ? `, ${rule.price != null ? price(rule.price) : ''} ${rule.unit ? aUnit(rule.unit) : ''}`.replace(/\s+$/, '') : '';
    return h(`div.cd-v${used ? '' : '.off'}${opened ? '.open' : ''}`, { dataset: { variety: v.id } },
      root.LRFThumbs.el({ varietyId: v.id, color: eng.cropColor(m.c), label: name, size: 36, cls: 'cd-im' }),
      h('button.cd-vn', { type: 'button', 'aria-expanded': String(opened), title: `${v.name}. Its own unit, price, yield and nursery figures.`, dataset: { key: `open|${v.id}` }, onclick: () => { if (opened) ui.open.delete(v.id); else ui.open.add(v.id); schedule(); } }, h('b', name), h('small', used ? `${plural(used.n, 'planting')}${own}` : `Not planted${own}`)),
      h('span.cd-vd', cells.map(annotated)), opened ? varietyMore(m, v, places) : null);
  }
  /** A variety's own figures, opened in place: each empty one follows the crop. */
  function varietyMore(m, v, places) {
    const eng = App.state.engine, hv = eng.harvestFor(m.id, v.id), name = D.varietyName(v, m.c), label = text => `${m.c.name}: ${name} ${text}`, R = [], farm = farmFig(), nd = D.varietyDays(v);
    // one box where its yield is the same figure in every place, else one to a place; a share of what is planted only if the variety itself is sold so
    const Y = places.filter(env => hv.cells[env]).map(env => ({ envs: [env], cell: hv.cells[env], k: D.sellable(hv, env) ? 100 : 1 }));
    const alike = Y.length > 1 && !places.some(env => m.asked.includes(env)) && Y.every(y => y.cell.value === Y[0].cell.value && y.cell.mine === Y[0].cell.mine && y.k === Y[0].k), yields = alike ? [{ ...Y[0], envs: places }] : Y;
    const yieldLine = ({ envs, cell, k }) => {
      const where = Y.length > 1 && !alike ? envs[0] : null, unit = k === 100 ? '%' : hv.unit.value === 'each' ? '' : hv.unit.value;
      return line(where ? `Yield, ${SHORT[where].toLowerCase()}` : 'Yield', box({ key: `v|${v.id}|yield${where ? `|${where}` : ''}`, value: cell.value == null ? null : cell.value * k, mine: cell.mine, max: k === 100 ? 100 : null, label: `${name}, yield${where ? ` ${IN[where]}` : ''}`,
        save: n => App.setYield('varieties', v.id, envs, n == null ? null : n / k, label(`yield${where ? ` ${IN[where]}` : ''} ${n == null ? 'as the crop’s' : `${fig(n)}${k === 100 ? '%' : unit && ` ${unitWord(unit, n)}`}`}`)) }), unit);
    };
    const rec = (title, key, value, fallback, o) => line(title, box({ key: `v|${v.id}|${key}`, value: value != null ? value : fallback, reset: 'Use crop setting', mine: value, label: `${name}, ${title.toLowerCase()}`, ...o, save: n => recordStep(m, label(`${title.toLowerCase()} ${n == null ? 'as the crop’s' : `${fig(n)}${{ d: ' days', day: ' day', days: ' days', '%': '%' }[o.unit] || ''}`}`), D.varietyOps(v, key, n)) }), o.unit || '');
    if (!m.cover) {
      R.push(line('Sold by', pick({ key: `v|${v.id}|unit`, value: hv.unit.value, mine: hv.unit.mine != null, label: `${name}, sold by`, options: [...new Set([...UNITS, hv.unit.fallback, hv.unit.value])].map(u => [u, u]), save: u => App.setSellV(v.id, { unit: u === hv.unit.fallback ? null : u }, label(u === hv.unit.fallback ? 'sold as the crop is' : `sold ${u === 'each' ? 'each' : `by the ${u}`}`)) })),
        line('Price', box({ key: `v|${v.id}|price`, value: hv.price.value, reset: 'Use crop price', mine: hv.price.mine, money: true, label: `${name}, price`, save: n => App.setSellV(v.id, { price: n }, label(n == null ? 'price as the crop’s' : `price ${price(n)}`)) })),
        yields.map(yieldLine));
    }
    if (D.raised(m.c) && !m.places.every(p => p.env === 'tower')) {
      const soilNursery = m.places.find(p => p.env !== 'tower').nursery;
      const nDays = nd.one != null ? nd.one : soilNursery;
      R.push(nd.split ? line('Nursery', fixed(`${nd.field == null ? 'crop’s' : nd.field} field, ${nd.greenhouse == null ? 'crop’s' : nd.greenhouse} covered`)) : rec('Nursery', 'days', nd.one, soilNursery, { whole: true, max: 366, unit: daysWord(nDays) }));
    }
    if (D.raised(m.c)) R.push(rec('Seeds per cell', 'spc', +v.spc > 0 ? +v.spc : null, +m.c.spc > 0 ? +m.c.spc : 1, { min: 0.1, max: 50 }));
    if (['tp', 'pot', 'ds'].includes(m.how)) R.push(rec('Germination', 'germ', +v.germ > 0 ? +v.germ : null, D.cropFig(eng, m.c, 'germ', farm.germ).value, { min: 0.1, max: 100, unit: '%' }));
    const basis = eng.STARTS.includes(v.catalogMaturityBasis) ? `Its days are kept as counted from ${FROM[v.catalogMaturityBasis]}. ` : '';
    return h('div.cd-vm', R, h('p', basis, h('button.link', { type: 'button', dataset: { hook: 'cd-to-seeds' }, onclick: () => { root.LRFSeeds.showFound({ varietyId: v.id }); App.setView('seeds'); } }, 'Open in Seeds')));
  }
  function varieties(m) {
    if (m.hc.micro) return null;
    const eng = App.state.engine;
    const shows = App.shows(eng);
    const found = foundVariety(m);
    const all = eng.varietiesOf(m.id).slice().sort((a, b) => (b === found) - (a === found) || (m.used.get(b.id) || { n: 0 }).n - (m.used.get(a.id) || { n: 0 }).n);
    const most = 6;
    const L = ui.every || all.length <= most + 1 ? all : all.slice(0, most);
    const rest = all.length - L.length;
    const baseCols = m.places.map(p => p.env).filter(env => env !== 'tray');
    const extraCols = new Set();
    for (const v of all) {
      for (const env of D.varietyPlaces(eng, m, v, shows)) {
        if (!baseCols.includes(env)) extraCols.add(env);
      }
    }
    const cols = extraCols.size ? eng.ENVS.filter(env => baseCols.includes(env) || extraCols.has(env)) : baseCols;
    const varying = m.places.filter(p => p.varies);
    const byPlace = new Map(varying.map(p => [p.env, p]));
    const unnamed = varying.length ? h('div.cd-v.def',
      h('span', all.length ? 'No variety named' : 'The crop’s own days'),
      h('span.cd-vd', cols.map(env => {
        const p = byPlace.get(env);
        return p ? annotated(growingBox(m, p, 'none')) : h('span.cd-na', { 'aria-label': `not in ${PLACE[env].toLowerCase()}` }, '–');
      }))) : null;
    const colHead = (cls = '') => h(`div.cd-vh-c${cls}`, h('span.cd-vd', cols.map(env => h('span', SHORT[env]))));
    const rows = [unnamed, ...L.map(v => variety(m, v, cols))].filter(Boolean);
    const subhead = cols.length > 1 ? h('div.cd-vh', { 'aria-hidden': 'true' }, colHead(), rows.length > 1 ? colHead('.cd-vh-2') : null) : null;
    const attrs = { dataset: { places: String(cols.length) }, style: { '--cols': String(cols.length) } };
    if (!all.length) {
      return h('section.cd-g.cd-vs', attrs, h('h3', 'Varieties', varying.length ? h('small', 'growing days') : null), varying.length ? subhead : null, unnamed, h('p', 'None yet. Varieties are added on ', h('button.link', { type: 'button', onclick: () => App.setView('seeds') }, 'Seeds'), '.'));
    }
    return h('section.cd-g.cd-vs', attrs, h('h3', 'Varieties', h('small', 'growing days')), subhead, h('div.cd-vl', rows), rest ? h('button.btn.quiet.small.cd-more', { type: 'button', dataset: { key: 'more' }, onclick: () => { ui.every = true; schedule(); } }, `${num(rest)} more, growing days`) : null);
  }
  function seasonGroup(m) {
    if (!m.hc.micro) return null;
    const n = m.units.reduce((t, u) => t + u.total, 0);
    return group(`${m.year} season`, m.n ? [line('Plantings', fixed(num(m.n))), line('Trays to sell', fixed(num(n))), line('First sown', fixed(day(m.from))), line('Last ready', fixed(day(m.to)))] : [line('Plantings', fixed('none'))]);
  }

  // ───────────────────────── every crop ─────────────────────────
  function farmSheet() {
    const all = crops(), eng = all.eng, plan = all.plan, farm = farmFig(), s = plan.settings, L = all.list.filter(m => !m.hc.micro && !m.cover);
    const own = { harden: m => m.c.raisedOutside ? 'outside' : eng.hardenOverride(m.c), germ: m => D.cropFig(eng, m.c, 'germ').mine, spare: m => D.cropFig(eng, m.c, 'spare').mine, turnover: m => m.hc.turnover.mine, end: m => (m.hc.until || {}).heated, carrier: m => m.c.carrierSize };
    const who = (key, word) => {
      const C = own[key] ? L.filter(m => own[key](m) != null && own[key](m) !== '') : [];
      return C.length ? [C.slice(0, 3).map(m => h('button.link', { type: 'button', onclick: () => open(m.id) }, `${full(m)}, ${word(own[key](m))}`)), C.length > 3 ? h('span', `and ${C.length - 3} more`) : null] : null;
    };
    const settings = (change, label) => recordStep(null, label, D.settingsOps(plan, change));
    const R = [
      ['Germination', 'Seeds that come up', box({ key: 'farm|germ', value: farm.germ, reset: 'Use 85%', mine: s.germ > 0 ? s.germ : null, min: 1, max: 100, label: 'Germination, percent', save: n => settings({ germ: n }, `Every crop: germination ${fromTo(farm.germ, n == null ? 85 : fig(n))}%`) }), '%', who('germ', v => `${fig(v)}%`)],
      ['Spare plants', 'Sown beyond what is planted', box({ key: 'farm|spare', value: farm.spare, reset: 'Use 10%', mine: farm.spareSet ? farm.spare : null, max: 100, label: 'Spare plants, percent', save: n => settings({ buffer: n }, `Every crop: spare plants ${fromTo(farm.spare, n == null ? 10 : fig(n))}%`) }), '%', who('spare', v => `${fig(v)}%`)],
      ['Hardening off', 'Days before planting out unless a crop has its own setting', box({ key: 'farm|harden', value: eng.hardenDays(), reset: 'Use 7 days', mine: plan.nursery && plan.nursery.harden != null ? plan.nursery.harden : null, whole: true, max: 21, label: 'Hardening off, days', save: n => { const before = plan.nursery || null, after = N.setOptions(before, { harden: n == null ? 7 : n }); return recordStep(null, `Farm default for hardening off changed from ${eng.hardenDays()} to ${plural(n ?? 7, 'day')}`, [{ kind: 'nursery', before, after }]); } }), 'days', who('harden', v => v === 'outside' ? 'Outdoor' : v ? plural(v, 'day') : 'Skip')],
      ['Pots per carrier', 'Potted-up plants to a carrying tray', pick({ key: 'farm|carrier', value: eng.carrierSize(null) || '', mine: !!eng.carrierSize(null), label: 'Pots per carrier', options: [...(eng.carrierSize(null) ? [] : [['', 'not set']]), ...N.POCKETS.map(n => [n, n])], save: v => recordStep(null, `Every crop: ${v} pots a carrier`, D.carrierOps(plan, +v)) }), '', who('carrier', v => v)],
      ['Turnover', 'A bed between one crop and the next', box({ key: 'farm|turnover', value: farm.turnover, reset: 'Use 7 days', mine: s.turnover != null ? farm.turnover : null, whole: true, max: 400, label: 'Turnover, days', save: n => { const to = n == null ? 7 : n, ops = D.settingsOps(plan, { turnover: n }); return ops ? App.revise(`Every crop: turnover ${fromTo(farm.turnover, to)} days`, ops, { still: true, more: `beds are free ${plural(Math.abs(to - farm.turnover), 'day')} ${to > farm.turnover ? 'later' : 'sooner'}` }) : false; } }), 'days', who('turnover', v => `${v} days`)],
      ['Last picking, heated greenhouse', 'For crops picked all season: tomatoes, peppers', h('span.cd-fe', farmEndBox(), icon(CARET)), '', who('end', md => day(E.monthDayDate(all.year, md)))],
      ['Weekly overplanting', 'Added to new weekly-amount successions only', box({ key: 'farm|over', value: App.weeklyOverplanting() || 0, mine: App.weeklyOverplanting(), max: 1000, label: 'Weekly overplanting, percent', save: n => App.setWeeklyOverplanting(n) }), '%', null],
      ['Personal use', 'Part of some crops is kept and not sold', pick({ key: 'farm|house', value: s.houseKeeps === false ? 'no' : 'yes', mine: s.houseKeeps === false, label: 'Personal use', options: [['yes', 'By crop'], ['no', 'None']], save: v => App.setHouseFarm(v === 'yes') }), '', null]
    ];
    const any = R.some(r => r[4]);
    return [h('header.cd-head', ways(false), four(60), h('div.cd-tt', h('h2', 'Every crop’s defaults'), h('p.cd-figs', 'A crop follows them until it has a figure of its own.')), away()),
      h('div.cd-in', h('div.cd-section', h('h3', 'Farm defaults'), PHONE.matches ? null : sourceButton()), h(`section.cd-farm${any ? '' : '.bare'}`, h('div.cd-fr.cd-fh', { 'aria-hidden': 'true' }, h('span', 'Default'), any ? h('span', 'Crops with their own') : null),
        R.map(([name, what, control, unit, crop]) => h('div.cd-fr', h('label', h('span', h('b', name), h('small', what), sourceLabel(control.querySelector('[data-source]') || control)), h('span.cd-fv', control, h('i', unit))), any ? h('div.cd-fw', crop) : null))),
      grows()), bar()];
  }
  /** What kind of place each garden is: it decides which of a crop's figures its plantings take. */
  function grows() {
    const eng = App.state.engine, plan = App.state.plan, shows = App.shows(eng), R = [];
    for (const g of [...plan.gardens].sort((a, b) => String(a.name).localeCompare(String(b.name)))) {
      const spaces = plan.beds.filter(b => b.gardenId === g.id && b.active !== false && shows.bed(b));
      if (!spaces.length || g.active === false) continue;
      const towers = spaces.every(b => eng.isTower(b)), env = eng.envOf(spaces[0]);
      R.push(line([g.name, h('small', plural(spaces.length, 'space'))], towers || !env ? fixed(towers ? 'Towers' : 'Live trays') : pick({ key: `garden|${g.id}`, value: g.type, label: `${g.name}, kind of place`, options: [['field', 'Field'], ['tunnel', 'Unheated tunnel'], ['greenhouse', 'Heated greenhouse']], save: v => App.setGardenType(g.id, v) })));
    }
    return R.length ? h('section.cd-g.cd-grows', h('h3', 'Where things grow'), h('div.cd-vl', R), h('p', 'A planting takes its crop’s figures for the kind of place its garden is.')) : null;
  }

  // ───────────────────────── the day picking ends: a short menu, or a day typed ─────────────────────────
  let menu = null;
  let menuQuiet = false;
  let chosenBox = null;
  function endDays(year, env) {
    const frost = App.farmDates().dates.frostFirst, days = [[D.thanksgiving(year), 'Thanksgiving']];
    if (frost) days[env === 'field' ? 'unshift' : 'push']([E.monthDayDate(year, frost), 'First frost']);
    return days.concat([[new Date(year, 11, 31), 'Year’s end']]);
  }
  function comboBox(key, shownText, own, label, options, title, take, cls = '', base = 'Not set') {
    const source = origin({ key, base }, own);
    const el = h(`input.cd-f.dt${cls}`, { type: 'text', autocomplete: 'off', value: shownText, placeholder: 'not set', role: 'combobox', 'aria-expanded': 'false', 'aria-controls': 'cdEnds', 'aria-label': label, 'aria-description': source, dataset: { key, source } });
    const openMenu = () => showMenu(el, title, options(), choose);
    const choose = md => {
      chosenBox = el;
      el.value = shownText;
      hideMenu();
      act(() => take(md));
    };
    el.addEventListener('focus', () => {
      if (menuQuiet || chosenBox === el) {
        chosenBox = null;
        return;
      }
      openMenu();
    });
    el.addEventListener('click', () => {
      chosenBox = null;
      if (!menu) openMenu();
    });
    el.addEventListener('keydown', e => {
      if (!menu && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
        e.preventDefault();
        e.stopPropagation();
        chosenBox = null;
        openMenu();
      }
    });
    el.addEventListener('blur', hideMenu);
    el.addEventListener('change', () => {
      const raw = el.value.trim();
      if (raw === shownText) return;
      el.value = shownText;
      if (raw === '') {
        if (own) act(() => take(null));
        return;
      }
      const md = D.dayTyped(raw, crops().year);
      if (!md) {
        say(`Type a day, such as Oct 15 or 10/15 · “${raw}” was not taken`);
        return;
      }
      act(() => take(md));
    });
    return el;
  }
  function endBox(m, p, at) {
    const e = p.end;
    if (p.once) return box({ key: `${at}|${m.id}|${p.env}|held`, source: 'Season', value: null, ph: `to ${day(e.date)}`, whole: true, min: 1, max: 400, cls: '.dt', tip: 'Cleared in one cut, and the bed is held to the season’s end. Type its harvest days to free it sooner.', label: `${full(m)}, harvest days, held to ${day(e.date)}`, save: n => setHarvest(m, p, n) });
    const options = () => {
      const L = endDays(m.year, p.env).map(([date, name]) => ({ md: E.d2s(date).slice(5), date, name })), back = e.fallback ? { md: null, date: e.fallback, name: { farm: 'The farm’s day', frost: 'First frost', cover: 'Frost, under cover', close: 'The garden closes', record: 'The crop’s own day', year: 'Year’s end' }[e.fallbackBy] } : null;
      // the day in force without one of his is taken by following it, not by writing it down
      const rest = L.filter(o => !back || +o.date !== +back.date);
      return (back ? [back, ...rest] : rest).map(o => ({ ...o, on: e.mine ? o.md === e.mine : o.md === null && e.by !== 'year' }));
    };
    return comboBox(`${at}|${m.id}|${p.env}|end`, `to ${day(e.date)}`, !!e.mine, `${full(m)}, last picking ${IN[p.env]}`, options, `Picked ${IN[p.env]} until`, md => setEnd(m, p, md), p.end.by === 'year' && p.env !== 'field' ? '.bad' : '', e.by === 'farm' ? 'Farm' : 'Season');
  }
  function farmEndBox() {
    const year = crops().year, md = App.lastPicking('heated');
    const options = () => endDays(year, 'heated').map(([date, name]) => ({ md: E.d2s(date).slice(5), date, name, on: E.d2s(date).slice(5) === md })).concat(md ? [{ md: null, date: null, name: 'No day for the farm', on: false }] : []);
    return comboBox('farm|end', md ? day(E.monthDayDate(year, md)) : '', !!md, 'Last picking, heated greenhouse', options, 'Every heated crop is picked until', setFarmEnd);
  }
  function showMenu(el, title, options, choose) {
    hideMenu();
    const items = options.map((o, i) => h('button', { type: 'button', role: 'option', id: `cdEnd${i}`, tabIndex: -1, 'aria-selected': String(!!o.on), dataset: { md: o.md || '' }, onclick: () => choose(o.md) }, h('b', o.date ? day(o.date) : '–'), h('span', o.name)));
    const box0 = h('div.cd-menu', { id: 'cdEnds', role: 'listbox', 'aria-label': title, onpointerdown: e => e.preventDefault() }, h('p', title), items, h('p', 'Or type a day'));
    document.body.append(box0);
    if ('showPopover' in box0) { box0.setAttribute('popover', 'manual'); box0.showPopover(); }
    const onKey = e => {
      const i = items.findIndex(b => b.classList.contains('at'));
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        e.stopPropagation();
        const next = items[Math.min(items.length - 1, Math.max(0, i + (e.key === 'ArrowDown' ? 1 : -1)))];
        for (const b of items) b.classList.toggle('at', b === next);
        next.scrollIntoView({ block: 'nearest' });
        el.setAttribute('aria-activedescendant', next.id);
      } else if (e.key === 'Enter' && i >= 0) {
        e.preventDefault();
        e.stopPropagation();
        choose(options[i].md);
      } else if (e.key.length === 1) for (const b of items) b.classList.remove('at');
    };
    el.addEventListener('keydown', onKey);
    el.setAttribute('aria-expanded', 'true');
    menu = { el, box: box0, off: () => el.removeEventListener('keydown', onKey) };
    placeMenu();
    el.select();
  }
  function placeMenu(e) {
    if (!menu) return;
    if (e && e.target === menu.box) return;
    if (!menu.el.isConnected) {
      hideMenu();
      return;
    }
    const anchor = menu.el.closest('.cd-sg') || menu.el;
    const r = anchor.getBoundingClientRect();
    if ((!r.width && !r.height) || r.bottom < 0 || r.top > root.innerHeight) {
      hideMenu();
      return;
    }
    const scroller = menu.el.closest('.cd-in, .cd-scroll');
    if (scroller) {
      const cr = scroller.getBoundingClientRect();
      if (r.bottom <= cr.top || r.top >= cr.bottom || r.right <= cr.left || r.left >= cr.right) {
        hideMenu();
        return;
      }
    }
    menu.box.style.maxHeight = '';
    const w = menu.box.offsetWidth;
    const hgt = menu.box.scrollHeight;
    const below = root.innerHeight - r.bottom - 12;
    const above = r.top - 12;
    const putBelow = hgt <= below || below >= above;
    const avail = Math.max(64, Math.min(root.innerHeight - 16, Math.floor(putBelow ? below : above)));
    menu.box.style.maxHeight = `${avail}px`;
    const boxH = Math.min(hgt, avail);
    const left = Math.max(8, Math.min(root.innerWidth - w - 8, anchor !== menu.el ? r.left : r.right - w));
    const top = putBelow ? Math.min(root.innerHeight - boxH - 8, Math.max(8, r.bottom + 4)) : Math.max(8, r.top - boxH - 4);
    menu.box.style.left = `${left}px`;
    menu.box.style.top = `${top}px`;
  }
  function hideMenu() {
    if (!menu) return;
    menu.off();
    menu.box.remove();
    menu.el.setAttribute('aria-expanded', 'false');
    menu.el.removeAttribute('aria-activedescendant');
    menu = null;
  }

  // ───────────────────────── drawing the sheet ─────────────────────────
  const ways = step => h('div.cd-ways', h('button.cd-back', { type: 'button', onclick: close }, icon(BACK), 'Crop data'), step ? [[-1, 'M4 10l4-4 4 4', 'Crop before'], [1, 'M4 6l4 4 4-4', 'Next crop']].map(([by, d, name]) => h('button.icon-btn', { type: 'button', 'aria-label': name, onclick: () => stepCrop(by) }, icon(d))) : null, PHONE.matches ? sourceButton() : null);
  const away = () => h('button.btn.cd-away', { type: 'button', 'aria-label': 'Close this sheet', dataset: { hook: 'cd-close' }, onclick: close }, icon(CROSS));
  function priceBlock(m) {
    if (m.cover) return null;
    const many = m.lines.length;
    const amount = `${traysPriced(m) ? trayPrice(m) : price(m.hc.price.value)} ${m.hc.micro ? 'per tray' : aUnit(m.hc.unit.value)}`, next = crops().open.find(x => x.id !== m.id);
    const confirm = many === 2 ? 'Confirm both prices' : many ? 'Confirm the prices' : 'Confirm price';
    return h('div.cd-ask', many ? null : h('span.cd-sum', annotated(priceBox(m, 'sheet')), annotated(unitBox(m, 'sheet'))),
      m.toConfirm ? h('button.btn.primary', { type: 'button', 'aria-label': `Confirm ${amount} for ${m.year}`, dataset: { hook: 'cd-confirm', key: 'confirm' }, onclick: () => act(() => confirmPrice(m, true)) }, confirm)
        : m.confirmed ? h('span.cd-done', tick(m), next ? h('button.btn', { type: 'button', title: full(next), dataset: { hook: 'cd-next', key: 'confirm' }, onclick: () => open(next.id) }, 'Next to confirm') : 'Confirmed') : null);
  }
  const lum = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
  /** The strip wears the crop's own colour. Its strongest part carries words, so it is deepened until they can be read on it. */
  function paint(host, color) {
    const c = /^#[0-9a-f]{6}$/i.test(color) ? color : '#6f8f78';
    let d = c, l = lum(d);
    while (l > 0.17 && l < 0.262) {
      d = '#' + [1, 3, 5].map(i => Math.round(parseInt(d.slice(i, i + 2), 16) * 0.97).toString(16).padStart(2, '0')).join('');
      l = lum(d);
    }
    host.style.setProperty('--c', c);
    host.style.setProperty('--d', d);
    host.style.setProperty('--on', l > 0.2 ? 'var(--ink)' : '#ffffff');
  }
  function cropSheet(m) {
    const longest = Math.max(...m.places.map(p => p.length)), from = ui.from && ui.from.cropId === m.id ? ui.from : null;
    return [h('header.cd-head', ways(true), photo(m, 60),
      h('div.cd-tt', from ? h('button.cd-from', { type: 'button', dataset: { hook: 'cd-back-card' }, onclick: goBack }, icon(BACK), from.label) : null,
        h('h2', m.name[0], m.name[1] ? h('span', ` ${m.name[1]}`) : null, h('button.cd-rename', { type: 'button', title: 'Its name and family', 'aria-label': `Rename ${m.c.name}`, dataset: { hook: 'cd-rename' }, onclick: () => rename(m) }, icon('M10.5 3.5l2 2L6 12l-2.5.5L4 10z'))),
        h('p.cd-figs', m.n ? [m.cover ? null : h('button', { type: 'button', title: 'Open the Forecast', 'aria-label': `${money(m.worth)} projected revenue, open the Forecast`, onclick: () => App.setView('harvest') }, h('b', money(m.worth))), h('button', { type: 'button', title: 'Open the Timeline', onclick: () => App.setView('timeline') }, h('b', num(m.n)), ` planting${m.n === 1 ? '' : 's'}, ${day(m.from)} to ${day(m.to)}`)] : h('span', `Not in the ${m.year} plan`))), priceBlock(m), away()),
    h('div.cd-in', root.LRFThings.table(m, { ...kit, firstPrice: m.lines.length ? priceBox(m, 'sold') : null, firstUnit: m.lines.length ? unitBox(m, 'sold') : null }), h('section.cd-places', h('div.cd-section', h('h3', 'Days by stage'), PHONE.matches ? null : sourceButton()), m.places.map(p => lineOf(m, p, longest)), foot(m)),
      m.issues.some(i => !i.t) ? h('div.cd-issues', m.issues.filter(i => !i.t).map(i => issue(m, i))) : null,
      h(`div.cd-cols${m.hc.micro ? '.two' : ''}`, fold('bed', m.places.some(p => p.env !== 'tower') ? 'Bed' : 'Tower', bed(m), says.bed), fold('nursery', m.hc.micro ? 'Tray' : m.how === 'ds' ? 'Seeding' : 'Nursery', nursery(m), says.nursery), fold('harvest', 'Harvest and sale', harvest(m), says.harvest), seasonGroup(m), fold('varieties', 'Varieties', varieties(m), () => varietiesSaid(m)))), bar()];
  }
  function varietiesSaid(m) {
    const n = App.state.engine.varietiesOf(m.id).length, used = m.used.size;
    return !n ? 'none yet' : `${used ? `${num(used)} planted` : 'none planted'}${n > used ? `, ${num(n - used)} more` : ''}`;
  }

  // ───────────────────────── the sheet slides, and the list draws together ─────────────────────────
  let sliding = null;   // the sheet on its way out: its figures stay on it until it has gone
  const PAST = 'calc(100% + 24px) 0';
  function slideIn(host) {
    if (!STILL.matches) host.animate([{ translate: PAST }, { translate: '0 0' }], MOVE);
  }
  function slideOut(host) {
    const move = host.animate([{ translate: '0 0' }, { translate: PAST }], { ...MOVE, fill: 'forwards' });
    host.inert = true;
    sliding = { end: () => { sliding = null; host.inert = false; host.hidden = true; clear(host); move.cancel(); } };
    move.onfinish = () => { if (sliding) sliding.end(); };
  }
  const MOVED = ['.c-season', '.c-rev'], NEW = '.cd-ln, .c-price, .c-tick, .c-pl, .c-gives';
  /** Where the figures of the lines in view stand. */
  function places() {
    const scroller = $('cdList').querySelector('.cd-scroll'), out = new Map();
    if (!scroller) return out;
    const { top, bottom } = scroller.getBoundingClientRect();
    for (const el of scroller.querySelectorAll('.cd-r')) {
      const at = el.getBoundingClientRect();
      if (at.bottom < top) continue;
      if (at.top > bottom) break;
      out.set(el.dataset.crop, { top: at.top - top, parts: MOVED.map(sel => { const x = el.querySelector(sel); return x && x.getBoundingClientRect(); }) });
    }
    return out;
  }
  /** The season and the revenue go from where they stood to where they stand now; what changes its form comes up in its place. */
  function drawTogether(was) {
    const scroller = $('cdList').querySelector('.cd-scroll'), now = places(), moves = [];
    for (const [id, line] of now) {
      const from = was.get(id), el = from && scroller.querySelector(`.cd-r[data-crop="${CSS.escape(id)}"]`);
      if (el) line.parts.forEach((b, i) => { const a = from.parts[i]; if (a && b && a.width && b.width) moves.push([el.querySelector(MOVED[i]), MOVED[i] === '.c-season' ? { transformOrigin: '0 0', transform: `translate(${a.left - b.left}px, ${a.top - b.top}px) scale(${a.width / b.width}, ${a.height / b.height})` } : { transform: `translate(${MOVED[i] === '.c-rev' ? a.right - b.right : a.left - b.left}px, ${a.top - b.top}px)` }]); });
    }
    for (const el of scroller.querySelectorAll('.cd-r')) if (now.has(el.dataset.crop)) for (const x of el.querySelectorAll(NEW)) if (!x.parentElement.closest(NEW)) x.animate([{ opacity: 0 }, { opacity: 1 }], MOVE);
    scroller.classList.add('drawing');   // the lines may reach over the whole plate while they draw together
    const done = moves.map(([el, from]) => el.animate([from, { ...from, transform: 'none' }], MOVE).finished);
    Promise.allSettled(done).then(() => scroller.classList.remove('drawing'));
  }

  function drawSheet(at = null, slides = false) {
    const host = $('cdSheet');
    if (sliding && !sheetShown()) return null;
    if (sliding) sliding.end();
    const same = ui.drawn === ui.cur;
    if (at == null) {
      const old = host.querySelector('.cd-in');
      at = same && old ? old.scrollTop : 0;
    } else if (!same) {
      at = 0;
    }
    if (!same && ui.hostScroll > 0) { host.scrollTop = 0; ui.hostScroll = 0; }
    if (!sheetShown()) {
      ui.drawn = null;
      ui.sheetScroll = 0;
      if (slides && !host.hidden) slideOut(host);
      else { host.hidden = true; clear(host); }
      return null;
    }
    const arrives = host.hidden;
    host.hidden = false;
    clear(host);
    const m = ui.cur === 'farm' ? null : crops().get(ui.cur);
    if (m) paint(host, App.state.engine.cropColor(m.c));
    UI.add(host, ui.cur === 'farm' ? farmSheet() : cropSheet(m));
    if (ui.sources) {
      for (const field of host.querySelectorAll('.cd-sl > div > [data-source], .cd-counted [data-source]')) field.after(sourceLabel(field));
    }
    const inner = host.querySelector('.cd-in'), stages = [...host.querySelectorAll('.cd-sg')], now = stages.map(el => +el.style.flexGrow);
    inner.addEventListener('scroll', () => { ui.sheetScroll = inner.scrollTop; more(); }, { passive: true });
    if (!STILL.matches && same && ui.bar && ui.bar.length === now.length) stages.forEach((el, i) => { if (ui.bar[i] !== now[i]) el.animate([{ flexGrow: ui.bar[i] }, { flexGrow: now[i] }], { duration: 240, easing: EASE }); });
    else if (arrives) { if (slides) slideIn(host); }
    else if (!STILL.matches && !same) for (const el of host.children) el.animate([{ opacity: 0, translate: '0 4px' }, { opacity: 1, translate: '0 0' }], { duration: 240, easing: EASE });
    ui.bar = now;
    ui.drawn = ui.cur;
    return { inner, at };
  }
  /** The foot of the sheet fades while there is more under it. */
  function more() {
    moreFrame = 0;
    if (App.state.view !== 'assume') return;
    const el = document.querySelector('#cdSheet .cd-in');
    if (el) $('cdSheet').classList.toggle('more', el.scrollHeight - el.scrollTop - el.clientHeight > 8);
  }
  function scheduleMore() {
    if (!moreFrame) moreFrame = root.requestAnimationFrame(more);
  }

  function render() {
    ui.frame = 0;
    if (App.state.view !== 'assume' || !App.state.ready) { ui.dirty = true; return; }
    if (ui.held) { ui.dirty = true; return; }   // a press is under way: the page is drawn when it is over, so that it lands
    const friends = friendsNow();
    if (drawn.ok && drawn.friends !== friends) cache.delete(App.state.engine);
    ui.dirty = false;
    const host = $('cdWrap');
    if (ui.cur && ui.cur !== 'farm' && !App.state.engine.crop(ui.cur)) ui.cur = null;
    const was = document.activeElement, key = ui.focus || (host.contains(was) && was.dataset ? was.dataset.key : null), inSheet = !!was && !!was.closest && !!was.closest('#cdSheet'), caret = was && was.id === 'cdFind' ? was.selectionStart : null, picked = !!ui.focus;
    const wasOpen = !!menu && menu.el === was;
    const oldList = viewShown ? $('cdList').querySelector('.cd-scroll') : null;
    const listScroll = oldList ? oldList.scrollTop : ui.listScroll;
    const oldSheet = viewShown ? $('cdSheet').querySelector('.cd-in') : null;
    const sheetScroll = oldSheet ? oldSheet.scrollTop : ui.sheetScroll;
    hideMenu();
    hideHint();
    chosenBox = null;
    const turns = host.classList.contains('open') !== sheetShown(), slides = turns && viewShown && !STILL.matches, was0 = turns ? places() : null;
    host.classList.toggle('open', sheetShown());
    const listState = drawList(listScroll);
    const sheetState = drawSheet(sheetScroll, slides);
    // on a phone, a figure to go to in a group that is shut opens the group
    if (ui.focus && PHONE.matches) { const shut = [...host.querySelectorAll('.cd-part[hidden]')].find(el => [...el.querySelectorAll('[data-key]')].some(x => x.dataset.key === ui.focus)); if (shut) { ui.parts.add(shut.previousElementSibling.dataset.part); shut.hidden = false; shut.previousElementSibling.setAttribute('aria-expanded', 'true'); } }
    ui.listScroll = listState ? listState.at || 0 : 0;
    ui.sheetScroll = sheetState ? sheetState.at || 0 : 0;
    if (listState && listState.scroller && listState.at) listState.scroller.scrollTop = listState.at;
    if (was0 && listState && listState.scroller && !ui.table) {
      // the line pressed stays where it was pressed
      const id = ui.cur || drawn.cur, line = id && listState.scroller.querySelector(`.cd-r[data-crop="${CSS.escape(id)}"]`), from = was0.get(id);
      if (line && from && !PHONE.matches) listState.scroller.scrollTop += line.getBoundingClientRect().top - listState.scroller.getBoundingClientRect().top - from.top;
      ui.listScroll = listState.scroller.scrollTop;
      if (slides && !PHONE.matches) drawTogether(was0);
    }
    if (sheetState && sheetState.inner) {
      if (sheetState.at) sheetState.inner.scrollTop = sheetState.at;
      scheduleMore();
    }
    ui.focus = null;
    drawn.ok = true;
    drawn.cur = ui.cur;
    drawn.eng = App.state.engine;
    drawn.seen = App.seenEngine();
    drawn.friends = friends;
    drawn.thumbs = thumbsRev;
    drawn.wide = WIDE.matches;
    drawn.phone = PHONE.matches;
    drawn.key = stateKey();
    viewShown = true;
    if (!key) return;
    const all = [...host.querySelectorAll('[data-key]')].filter(el => el.dataset.key === key), el = all.find(x => !!x.closest('#cdSheet') === inSheet) || all[0];
    if (!el) return;
    menuQuiet = !picked && !wasOpen;
    try {
      el.focus({ preventScroll: !picked });
    } finally {
      menuQuiet = false;
    }
    if (caret != null && el.id === 'cdFind') el.setSelectionRange(caret, caret);
    else if (el.matches('input.cd-f') && !el.matches('.dt')) el.select();
  }
  const schedule = () => {
    if (App.state.view !== 'assume' || !App.state.ready) { ui.dirty = true; return; }
    if (!ui.frame) ui.frame = root.requestAnimationFrame(render);
  };

  // ───────────────────────── going about ─────────────────────────
  /** Open a crop, or 'farm' for the farm's defaults. Nothing in the plan changes. */
  function open(id, options = {}) {
    if (id !== 'farm' && !App.state.engine.crop(id)) return false;
    if (ui.cur !== id) { ui.every = false; ui.open.clear(); ui.said = null; }
    if (ui.from && ui.from.cropId !== id) ui.from = null;
    ui.cur = id;
    ui.pinned = null;
    ui.table = false;
    ui.focus = options.focus || null;
    if (options.from) ui.from = { cropId: id, ...options.from };
    if (id !== 'farm' && !shown().some(m => m.id === id)) {
      if (!baseList().some(m => m.id === id)) {
        ui.show = '';
        ui.query = '';
      }
      if (!shown().some(m => m.id === id)) {
        ui.pinned = id;
      }
    }
    if (App.state.view !== 'assume') App.setView('assume');
    if (needsRender() || ui.focus) render();
    const at = document.querySelector('#cdList .cd-r.on');
    if (at) at.scrollIntoView({ block: 'nearest' });
    if (options.varieties) toVarieties();
    return true;
  }
  function close() {
    ui.focus = ui.cur === 'farm' ? 'every' : `name|${ui.cur}`;
    ui.cur = null;
    ui.pinned = null;
    ui.from = null;
    ui.said = null;
    schedule();
  }
  function stepCrop(by) {
    const L = shown(), i = L.findIndex(m => m.id === ui.cur), next = L[i + by];
    if (next) open(next.id);
  }
  /** Back to the planting's card the page was opened from: the view it stood on, with the planting still picked. */
  function goBack() {
    const { view, sel } = ui.from;
    ui.from = null;
    App.setView(view);
    App.select(sel);
  }
  /** The whole list at what wants a look: Loose ends opens it. */
  function check() {
    ui.show = 'check';
    ui.query = '';
    ui.pinned = null;
    ui.cur = null;
    if (App.state.view !== 'assume') App.setView('assume');
    if (needsRender()) render();
  }

  /** The list at the prices to confirm: the Forecast's note opens it. */
  function ask() {
    const first = crops().open[0];
    ui.show = 'ask';
    ui.query = '';
    ui.pinned = null;
    if (first && !PHONE.matches) open(first.id);
    else {
      ui.cur = null;
      if (App.state.view !== 'assume') App.setView('assume');
      if (needsRender()) render();
    }
  }

  // ── a crop's name, and a crop added ──
  function rename(m) {
    const c = m.c, name = h('input', { type: 'text', id: 'cdName', value: c.name, maxLength: 160, required: true }), family = h('input', { type: 'text', id: 'cdFamily', value: c.family || '', maxLength: 160 }), said = h('p.dlg-status', { role: 'status' });
    const shut = () => { dialog.close(); dialog.remove(); };
    const go = () => {
      const eng = App.state.engine, to = name.value.trim(), norm = root.LRFSeedLib.norm;
      if (!to) return;
      if (eng.crops().some(x => x.id !== c.id && norm(x.name) === norm(to))) { said.dataset.kind = 'bad'; said.textContent = 'A crop with that name already exists.'; return; }
      const change = { name: to === c.name ? undefined : to, family: family.value.trim() === (c.family || '') ? undefined : family.value.trim() }, ops = D.cropOps(eng, c, change);
      shut();
      if (ops) act(() => App.revise(change.name ? `${c.name} is now called ${to}` : `${c.name}: family ${family.value.trim() || 'cleared'}`, ops, { still: true, more: 'nothing in the plan moves' }));
    };
    const dialog = h('dialog.dialog', { id: 'cdRename', oncancel: e => { e.preventDefault(); shut(); } }, h('form.cd-newp', { onsubmit: e => { e.preventDefault(); go(); } }, h('h2', 'Name and family'),
      h('label.field', h('span', 'Crop'), name), h('label.field', h('span', 'Plant family'), family), said, h('div.sheet-foot', h('button.btn', { type: 'button', onclick: shut }, 'Cancel'), h('button.btn.primary', { type: 'submit' }, 'Save'))));
    document.body.append(dialog);
    dialog.showModal();
    name.select();
  }
  /** Add a crop: one the planner knows that is not in his list, or a new name. It is in the list, and in no bed. */
  function adder(text) {
    const eng = App.state.engine, mine = new Set(crops().list.map(m => m.id)), norm = root.LRFSeedLib.norm;
    const find = h('input', { type: 'search', id: 'cdAddName', value: text, placeholder: 'Name a crop, or pick one the planner knows', 'aria-label': 'Name of the crop', autocomplete: 'off', oninput: () => fill() }), list = h('div.cd-al', { role: 'list' });
    const shut = () => { dialog.close(); dialog.remove(); };
    const listed = id => {
      const before = App.state.plan.settings || {}, was = before.cropTypeList && before.cropTypeList.v === 1 ? before.cropTypeList : { v: 1, added: [], removed: [], deleted: [] };
      return { kind: 'settings', before, after: { ...before, cropTypeList: { ...was, added: [...new Set([...(was.added || []), id])], removed: (was.removed || []).filter(x => x !== id) } } };
    };
    const take = (c, name) => {
      shut();
      const fresh = c ? null : root.LRFSeedLib.newCrop({ name, family: '', method: 'TP', material: 'seed' }, 'c_' + App.uid()), id = c ? c.id : fresh.id;
      act(() => App.revise(`${c ? c.name : name} added to your crops`, [...(fresh ? [{ kind: 'crop', before: null, after: fresh }] : []), listed(id)], { still: true, more: fresh ? 'set its figures here; it is not planted yet' : 'it is not planted yet' })).then(done => { if (done) { const said = ui.said; ui.query = ''; ui.show = ''; open(id); ui.said = said; schedule(); } });
    };
    const fill = () => {
      const q = find.value.trim(), L = eng.crops().filter(c => !mine.has(c.id) && String(c.name).toLowerCase().includes(q.toLowerCase())).sort((a, b) => String(a.name).localeCompare(String(b.name))), taken = eng.crops().some(c => norm(c.name) === norm(q));
      UI.add(clear(list), L.map(c => h('button', { type: 'button', role: 'listitem', dataset: { add: c.id }, onclick: () => take(c) }, h('b', c.name), h('small', HOW[D.howOf(c)].toLowerCase()))),
        q && !taken ? h('button', { type: 'button', role: 'listitem', dataset: { add: 'new' }, onclick: () => take(null, q) }, h('b', `Add “${q}”`), h('small', 'a new crop')) : null, !L.length && (!q || taken) ? h('p.cd-none', q ? 'Already in your list.' : 'Every crop the planner knows is in your list. Type a new name.') : null);
    };
    const dialog = h('dialog.dialog.cd-adder', { id: 'cdAdder', oncancel: e => { e.preventDefault(); shut(); } }, h('h2', 'Add a crop'), find, list, h('div.sheet-foot', h('button.btn', { type: 'button', onclick: shut }, 'Cancel')));
    find.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); const b = list.querySelector('button'); if (b) b.click(); } });
    document.body.append(dialog);
    dialog.showModal();
    fill();
    find.focus();
  }

  // ───────────────────────── what Loose ends lists for this page ─────────────────────────
  /** All of it can wait: none is counted on the header's button. */
  function loose() {
    const n = Check.count(), L = crops().list, with_ = kinds => L.filter(m => m.issues.some(i => kinds.includes(i.kind))).length;
    const guide = with_(['from', 'raise']), open0 = with_(['price', 'yield', 'product']), look = with_(['end', 'nursery', 'early', 'held']);
    const row0 = (key, name, detail, word, count) => ({ key, kind: 'minute', name, detail, word, n: count, open: check });
    return [
      n.figures || n.guessed ? row0('differ', 'Plantings with figures of their own', 'On Crop data: what moves is shown first', n.figures ? plural(n.figures, 'figure') : plural(n.guessed, 'planting'), n.figures) : null,
      look ? row0('look', 'Crop figures that want a look', 'On Crop data, under Check', plural(look, 'crop'), look) : null,
      open0 ? row0('yields', 'Yields not checked, and crops with no price', 'On Crop data, under Check', plural(open0, 'crop'), open0) : null,
      guide ? row0('guide', 'Published guidance not yet used', 'On Crop data: where days are counted from', plural(guide, 'crop'), guide) : null
    ].filter(Boolean);
  }

  // ───────────────────────── the keyboard, and start-up ─────────────────────────
  function onKey(e) {
    const t = e.target, host = $('cdWrap');
    if (App.state.view !== 'assume' || document.querySelector('dialog[open]')) return;
    if (t.matches && t.matches('#cdWrap input.cd-f')) {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        t.value = t.defaultValue;
        hideMenu();
        t.blur();
      } else if (e.key === 'Enter') {
        // the next figure: down the column in the table, on to the next one on the sheet
        const plate = t.closest('#cdList') ? $('cdList') : $('cdSheet'), tail = t.dataset.key.split('|').pop(), all = [...plate.querySelectorAll('input.cd-f')].filter(el => el.offsetParent);
        const L = plate.id === 'cdList' ? all.filter(el => { const k = el.dataset.key.split('|').pop(); return k === tail || (['harvest', 'end'].includes(k) && ['harvest', 'end'].includes(tail)); }) : all, next = L[L.indexOf(t) + (e.shiftKey ? -1 : 1)];
        e.preventDefault();
        ui.focus = next ? next.dataset.key : null;
        t.blur();
        if (next) next.focus();
      }
      return;
    }
    if (t.matches && t.matches('#cdWrap select.cd-f') && (e.key === 'ArrowDown' || e.key === 'ArrowUp') && !e.altKey && !e.ctrlKey && !e.metaKey) {
      if (root.CSS && root.CSS.supports && root.CSS.supports('appearance', 'base-select') && !t.matches(':open')) {
        const dir = e.key === 'ArrowDown' ? 1 : -1;
        let idx = t.selectedIndex + dir;
        while (idx >= 0 && idx < t.options.length && t.options[idx].disabled) {
          idx += dir;
        }
        e.preventDefault();
        if (idx >= 0 && idx < t.options.length && idx !== t.selectedIndex) {
          t.selectedIndex = idx;
          t.dispatchEvent(new Event('change', { bubbles: true }));
        }
        return;
      }
    }
    if (!(t === document.body || host.contains(t)) || (t.matches && t.matches('input, select, textarea'))) return;
    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && ui.cur && ui.cur !== 'farm' && sheetShown()) {
      e.preventDefault();
      stepCrop(e.key === 'ArrowDown' ? 1 : -1);
    }
  }
  function init() {
    quietLink = $('asLoose');
    UI.answerHere(answer);
    App.on('plan', () => { if (ui.said && ui.said.step !== top()) ui.said = null; schedule(); });
    let moreResized = false;
    App.on('view', () => {
      if (App.state.view === 'assume') {
        if (needsRender()) render();
        else { viewShown = true; if (moreResized) { moreResized = false; scheduleMore(); } }
      } else {
        viewShown = false;
        hideMenu();
        hideHint();
        if (ui.said) {
          const prevKey = stateKey();
          ui.said = null;
          for (const el of $('cdWrap').querySelectorAll('.cd-said')) el.remove();
          if (drawn.ok && drawn.key === prevKey) drawn.key = stateKey();
          moreResized = true;
        }
        if (moreFrame) { root.cancelAnimationFrame(moreFrame); moreFrame = 0; }
      }
    });
    root.LRFThumbs.on(() => { thumbsRev++; schedule(); });
    for (const q of [WIDE, PHONE]) q.addEventListener('change', schedule);
    root.addEventListener('resize', () => { placeMenu(); if (App.state.view === 'assume') more(); else moreResized = true; });
    document.addEventListener('scroll', placeMenu, true);
    document.addEventListener('scroll', hideHint, true);
    root.addEventListener('resize', hideHint);
    document.addEventListener('keydown', onKey);
    const host = $('cdWrap');
    $('cdSheet').addEventListener('scroll', e => { ui.hostScroll = e.target.scrollTop; }, { passive: true });
    host.addEventListener('focusin', e => { if (e.target.matches('input.cd-f')) e.target.select(); });
    // a press that also takes a typed figure: the page waits to be drawn until the press has landed
    host.addEventListener('pointerdown', () => { ui.held = true; }, true);
    const let_ = () => { if (!ui.held) return; setTimeout(() => { ui.held = false; if (ui.dirty) schedule(); }, 0); };
    document.addEventListener('pointerup', let_, true);
    document.addEventListener('pointercancel', let_, true);
  }

  root.LRFCropView = { init, act, open, check, ask, add: adder, loose, crops, focusNext: key => { ui.focus = key; schedule(); }, state: ui };
})(window);
