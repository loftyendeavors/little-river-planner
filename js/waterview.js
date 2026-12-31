/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Shared Water dashboards, garden equipment, refill cards and fertilizer stock. */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, W = root.LRFWaterFeed, D = root.LRFDosatrons, V = root.LRFDosatronView, LT = root.LRFLabTests;
  const G = root.LRFGardenWater, GV = root.LRFGardenWaterView, A = root.LRFAdviceLog;
  const { h, s, num } = UI, Parts = root.LRFParts;
  let lens = 'This week', period = 'Today', fertilityView = 'Now', fertilityAll = false, gardenId = '', activeDialog;
  const book = () => App.state.plan?.lrfNext?.waterFeed || {};
  // Water and feed is a part of the planner switched for the farm, in the plan (js/features.js, #342): off, its ways in are not
  // drawn, and nothing recorded is touched: the records stay in the plan and its backups, and come back when it is on again.
  const on = () => App.feature('water');
  /** Put the page's ways in (its tab) where the switch stands, and leave the page when it goes off. */
  function show() {
    const yes = on();
    const ground = wordsNow().includes('field');
    for (const view of ['fields', 'water', 'equipment']) document.querySelector(`[data-view-btn="${view}"]`).hidden = !yes || (view === 'fields' && !ground);
    if (!yes) close();
    if (!yes && root.LRFClocksView) root.LRFClocksView.leave();
    if (['fields', 'water', 'equipment'].includes(App.state.view) && document.querySelector(`[data-view-btn="${App.state.view}"]`).hidden) App.setView(document.body.classList.contains('phone') ? 'sow' : 'map');
    if (!yes) {   // nothing of the part stays drawn while it is off
      for (const id of ['wfWrap', 'waterWeek']) document.getElementById(id)?.replaceChildren();
      root.LRFWaterWeekPage?.leave();
    }
  }
  /**
   * The words of the bar that Water and Equipment stand under: Houses while the farm has one, Field while it has ground outside. Each is one
   * page for the whole farm, and the word Water was opened from says whose zones come first.
   */
  function wordsNow() {
    const eng = App.state.engine, ids = eng ? root.LRFCore.houseIds(eng) : [], shown = eng ? gardens() : [], houses = shown.filter(g => ids.includes(g.id));
    const outside = !houses.length || houses.length < shown.length;
    return [houses.length ? 'houses' : '', outside ? 'field' : ''].filter(Boolean);
  }
  /** The word it is open under: the one last pressed, or Field where neither was. */
  const wordNow = () => {
    const words = wordsNow();
    return words.includes(App.state.waterWord) ? App.state.waterWord : words.at(-1);
  };
  const allGardens = () => App.state.plan.gardens || [];
  const gardens = () => {
    const shows = App.shows();
    return allGardens().filter(g => g && g.active !== false && shows.garden(g));
  };
  const tankShown = id => !D.one(book(),id) || D.seen(book(),App.state.plan,App.shows()).some(d=>d.id===id);   // a second tank and a pH tank are named after their Dosatron
  /** Does a row show: the garden it names is not of a part left out, and neither is the Dosatron whose tank it fills? One whose Dosatron was taken away does. */
  const shownRow = r => App.shows().inGarden(r.gardenId) && tankShown(String(r.tankId || '').split(':')[0]);
  const shownGroup = group => shownRow(group.chosen);
  const visibleBed = bed => {
    const eng = App.state.engine;
    const shows = App.shows(eng);
    if (!bed || bed.active === false || eng.isPool(bed) || !shows.bed(bed)) {
      return false;
    }
    const g = eng.gardenOf(bed);
    return !g || (g.active !== false && shows.garden(g));
  };
  const bedShort = bed => {
    if (!bed) {
      return '';
    }
    const eng = App.state.engine;
    if (eng.isSoilBed(bed)) {
      return 'Bed ' + String(bed.bed || bed.id);
    }
    if (eng.isTower(bed)) {
      return 'Tower ' + String(bed.bed || bed.id);
    }
    return String(bed.bed || bed.id);
  };
  const rows = (table, id) => W.values(book()[table]).filter(r => !id || r.gardenId === id);
  const button = (text, act, hook, primary) => h('button.btn' + (primary ? '.primary' : '.small'), { type: 'button', onclick: act, dataset: { hook } }, text);
  const line = (...children) => h('div.wf-line', children.flat(Infinity).map(c => typeof c === 'string' || typeof c === 'number' ? h('span',String(c)) : c));
  const note = text => h('p.wf-note', text);
  const bedNames = ids => ids.map(id => App.state.plan.beds.find(b => b.id === id)?.bed ?? id).join(', ');
  const duration = value => value==null?'Duration unknown':num(value,2)+' min';
  const gardenName = id => allGardens().find(g => g.id === id)?.name || 'Former garden';
  const opts = list => list.map(r => [r.id, r.name]);
  const now = () => new Date().toISOString();
  const local = (date = new Date()) => new Date(+date - date.getTimezoneOffset() * 60000).toISOString().slice(0,16);
  const when = stamp => {
    const ok = typeof stamp === 'string' ? W.hasTime(stamp) : (stamp instanceof Date || typeof stamp === 'number') && Number.isFinite(+new Date(stamp));
    return ok ? new Date(stamp).toLocaleString(undefined, { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : 'No time';
  };
  const whenInZone = (stamp, timeZone) => {
    try {
      return new Date(stamp).toLocaleString(undefined, {
        timeZone: timeZone || E.DEFAULT_TIME_ZONE,
        timeZoneName: 'short',
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit'
      });
    } catch {
      return when(stamp);
    }
  };
  function save(next, label, undoBook) {
    const ok = App.saveWaterFeed(next, label, undoBook);
    if (ok) UI.toast(label, { label: 'Undo', run: App.undo });
    return ok;
  }
  function storeRow(table, row, label) { return save(W.put(book(), table, row), label); }
  function report(row, label) {
    const next = W.put(book(), 'reports', row);
    const undo = { ...next, voids: { ...next.voids, [row.id]: true } };
    if (!W.groups(book(),row.kind).some(g=>g.id===row.job)) undo.cancelled={...next.cancelled,[row.job]:true};
    return save(next, label, undo);
  }
  function close() { root.LRFMeterView?.close?.(); if (activeDialog) { activeDialog.close(); activeDialog.remove(); activeDialog = null; } }
  /** title: its words, or [words, a name the grower typed]. */
  function sheet(title, fields, action, submit, layout = '', dismiss=close, back=null) {
    close();
    const error = h('p.wf-error', { role: 'alert', hidden: true });
    const form = h('form.wf-form', { onsubmit: e => {
      e.preventDefault();
      try { const done = !submit || submit() !== false; if (done && activeDialog?.contains(form)) close(); }
      catch (ex) { error.textContent = ex.message; error.hidden = false; }
    } }, h('h2', Array.isArray(title) ? UI.own(title[1], title[0]) : title), fields, error, h('div.dialog-actions', back, submit ? button('Cancel', dismiss, 'wf-cancel') : null,
      h('button.btn.primary', { type: 'submit', dataset: { hook: 'wf-submit' } }, action)));
    form.addEventListener('input',()=>{error.hidden=true;});
    activeDialog = h('dialog.dialog.wf-sheet' + (layout ? '.' + layout : ''), { 'aria-label': [title].flat().join(''), oncancel: e => { e.preventDefault(); dismiss(); } }, form);
    document.body.append(activeDialog); activeDialog.showModal();
  }
  function field(label, value, type, options) {
    const control = options ? h('select.field', { 'aria-label': label }, options.map(([id, text]) => h('option', { value: id }, text))) :
      h('input.field', { type: type || 'text', step: type === 'number' ? 'any' : null, min: type === 'number' ? 0 : null, 'aria-label': label });
    control.value = value ?? '';
    return { control, el: h('label.wf-field', h('span', UI.units(label)), control), get: () => control.value };
  }
  /** A page of Water, from wherever it is asked for; its Close leads back there. */
  function openPage(id, opts) {
    const from=App.state.view;
    close();
    if(from!=='water') {if(document.body.classList.contains('phone')) root.LRFSowView.openWater(); else App.setView('water');}
    GV.open(id,{...opts,leave:()=>{if(from==='water') render(); else if(document.body.classList.contains('phone')) root.LRFSowView.openPage(from); else App.setView(from); opts?.back?.();}});
    render();
    document.getElementById('waterView').scrollTop=0;
  }
  /** The fertilizer shelf. opts: js/fertshelfview.js's (fresh). */
  const openShelf=(opts={})=>openPage('',{show:'shelf',shelf:opts});
  /** A garden's tests, or with no id those of the whole farm. opts: js/testsview.js's (fresh). */
  const openTests=(id='',opts={})=>openPage(id,{show:'tests',tests:opts});
  const shelfKey=()=>button('Fertilizer on the shelf',()=>openShelf(),'wf-shelf');
  const amounts = items => Object.values(items).map(p => (p.lb == null ? 'Unknown lb' : num(p.lb,3) + ' lb')+' '+p.name).join(' + ');
  /** On Tasks: the tanks to see to, and on a phone the ways to the rest of the farm's water. */
  function tasks() {
    const phone=document.body.classList.contains('phone');
    if (!on()) return null;
    const due=V.tasks(), any=D.seen(book(),App.state.plan,App.shows()).length>0;
    const meterTodo=root.LRFMeterView?.todoCard?.('', { dueOnly: true });
    if (!due && !meterTodo && !phone) return null;
    return h('section.wf-block',{dataset:{hook:'wf-tasks'}},h('h3','Water and feed'),due || (any && !meterTodo ? note('No tank to refill') : null), meterTodo,
      phone?line(button('Walk', () => root.LRFWalkView.open(), 'wf-phone-walk'),
        any?button('Feed',()=>openDosatrons('feed'),'wf-phone-tanks'):null,
        gardens().length?button('Write down a watering',()=>writeWatering(),'wf-phone-run'):null,
        button('This week’s water',()=>{lens='This week';root.LRFSowView.openWater();},'wf-phone-week'),
        h('button.btn.small', {
          type: 'button',
          onclick: () => {
            lens = 'Clocks';
            root.LRFSowView.openWater();
          },
          dataset: { hook: 'wf-phone-clocks' }
        }, 'Clocks')):null);
  }
  // The farm model owns the verdict and supplies the points
  // behind it. The map and the list open the same card for that report.
  const farmToday = () => E.farmDayOf(Date.now(), E.farmTimeZone(App.state.plan));
  const leakVerdict = item => item.open ? 'Leak found' : item.verdict + ' leak';
  const leakAction = item => item.open ? 'Mend it: on To do' : item.action;
  const leakPlace = item => [bedShort(App.state.engine.bedOf(item.bedId)), item.spot].filter(Boolean).join(', ');
  const leakName = item => [item.name, leakPlace(item)].filter(Boolean).join(' · ');
  const leakDrop = () => s('svg', { viewBox: '0 0 12 14', 'aria-hidden': 'true' },
    s('path', { d: 'M6 0.6C6 0.6 1 6.4 1 9.2A5 5 0 0 0 11 9.2C11 6.4 6 0.6 6 0.6Z', fill: 'currentColor' }));
  const leakMark = verdict => h('span.lk-mark.' + verdict.toLowerCase(), leakDrop());

  function checkLeak(item) {
    root.dispatchEvent(new CustomEvent('lrf:leak-walk', { detail: item, cancelable: true }));
  }

  const leakSign = (item, kind) => (item.signs || []).find(x => x.kind === kind) || null;
  const leakDraw = item => leakSign(item, 'draw');
  const leakMeter = item => leakSign(item, 'rise') || leakSign(item, 'weak') || (item.signs || []).find(x => x.points) || null;
  const points = n => (n > 0 ? '+' : '') + num(n, 1) + (Math.abs(n) === 1 ? ' point' : ' points');
  const lowerFirst = text => text.charAt(0).toLowerCase() + text.slice(1);
  const farmDayAt = ms => E.farmDayOf(ms, E.farmTimeZone(App.state.plan));
  const farmTime = (ms, how) => new Date(ms).toLocaleString('en-US', { timeZone: E.farmTimeZone(App.state.plan), ...how })
    .replace(':00', '').replace('AM', 'am').replace('PM', 'pm');
  const monthDay = ms => farmTime(ms, { month: 'short', day: 'numeric' });
  const dayAndHour = ms => farmTime(ms, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

  /** What a flow meter read, a farm day at a time, beside what that day's minutes allow. */
  function meteredDays(d) {
    const days = new Map();
    for (const run of d.history) {
      const ms = Date.parse(run.at), key = farmDayAt(ms), day = days.get(key) || { key, ms, actual: 0, expected: 0 };
      day.actual += run.actual;
      day.expected += run.expected;
      days.set(key, day);
    }
    return [...days.values()].map(day => ({ ...day, over: day.actual > day.expected * d.upper / 100 }));
  }
  /** The gallons past what the minutes allow, over the days in a row that ran over since the last repair. */
  function leakExcess(item, states) {
    const d = leakDraw(item), fixed = Math.max(...item.zoneIds.map(id => states[id]?.fixed ?? -Infinity));
    const days = meteredDays({ ...d, history: d.history.filter(run => Date.parse(run.at) > fixed) });
    const over = days.slice(days.findLastIndex(day => !day.over) + 1);
    if (!over.length) return { gallons: d.actual - d.expected, since: 'on its last run' };
    const [first] = over, ago = Math.round((Date.parse(farmToday()) - Date.parse(first.key)) / 86400000);
    const name = ago < 7 ? farmTime(first.ms, { weekday: 'long' }) : monthDay(first.ms);
    return { gallons: over.reduce((sum, day) => sum + day.actual - day.expected, 0), since: ago === 0 ? 'today' : (over.length > 1 ? 'since ' : 'on ') + name };
  }

  function leakFigure(item, states) {
    if (item.open) return ['Not counted', 'its inches, while the leak is open'];
    const d = leakDraw(item);
    if (d?.measured) {
      const { gallons, since } = leakExcess(item, states);
      return ['+' + num(gallons, gallons < 10 ? 1 : 0) + ' gal', 'more than its minutes allow ' + since];
    }
    if (d) return [num(d.percent, 1) + '%', 'of what its minutes allow' + (d.learning ? ', estimated' : '')];
    const meter = leakMeter(item);
    if (!meter) return ['Check on walk', 'Bed meter reading'];
    return [points(meter.gain), meter.kind === 'weak' ? 'after ' + num(meter.minutes, 1) + ' min at the bed meter' : 'of usable water at the bed meter'];
  }
  /** Which flow meter read it: the one on the zone's clock, by the clock's own name. */
  function flowMeter(item) {
    const clock = String(rows('zones').find(z => z.id === item.zoneIds[0])?.controller || '');
    return 'the flow meter' + (clock ? ' on ' + (/^\d+$/.test(clock) ? 'clock ' : '') + clock : '');
  }
  /** What stands behind the verdict, a line for each thing seen. */
  function leakSeen(item) {
    if (item.open) return ['Found on the walk, ' + dayAndHour(Date.parse(item.open.foundAt)) + '.'];
    const d = leakDraw(item), rise = leakSign(item, 'rise'), weak = leakSign(item, 'weak'), led = !d;
    return [
      d && (d.measured ? 'Measured by ' + flowMeter(item) : d.tank + ' · line ' + num(d.upper, 1) + '%'),
      rise && (led ? 'It rose with no run and no rain.' : bedShort(App.state.engine.bedOf(rise.bedId)) + '’s meter rose ' + num(rise.gain, 1) + ' points with no run and no rain.'),
      weak && 'Two runs with less than a third of the usual rise.'
    ].filter(Boolean);
  }
  /** The same in one sentence, for the small card on the map. */
  function leakSentence(item, states) {
    if (item.open) return leakSeen(item)[0] + ' Its inches are not counted.';
    const d = leakDraw(item), meter = leakMeter(item), [figure, unit] = leakFigure(item, states);
    const drew = d && (d.measured ? 'It drew ' + figure.slice(1) + ' ' + unit : d.tank + ' drew ' + figure + ' ' + unit);
    const read = meter && bedShort(App.state.engine.bedOf(meter.bedId)) + '’s meter ' + (meter.kind === 'weak' ? 'rose less than a third of its usual, two runs in a row' : 'rose ' + num(meter.gain, 1) + ' points with no run and no rain');
    return [drew, read && (drew ? lowerFirst(read) : read)].filter(Boolean).join(', and ') + '.';
  }

  // The leak's charts. Their letters are part of the drawing, which is as wide as a phone's card, so they are never smaller there than they
  // are set. Colors are classes, css/app.css's.
  const PLOT = { left: 34, right: 252, top: 12, wide: 320 };
  const text = (x, y, look, words) => s('text.' + look, { x, y }, words);
  const across = (x0, x1, y, look) => s('line.' + look, { x1: x0, x2: x1, y1: y, y2: y });
  /** The scale's steps, from a little under what is drawn to a little over it. */
  function scaleOf(values, step, from, to) {
    const low = Math.floor(Math.min(...values, from) / step) * step, high = Math.ceil(Math.max(...values, to) / step) * step;
    const by = step * Math.ceil((high - low) / step / 5), top = low + by * Math.ceil((high - low) / by);
    return { low, high: top, steps: Array.from({ length: (top - low) / by + 1 }, (_, i) => low + i * by) };
  }
  function frame(scale, foot, unit) {
    const y = v => foot - (foot - PLOT.top) * (v - scale.low) / (scale.high - scale.low);
    return { y, lines: scale.steps.flatMap(v => [across(PLOT.left, PLOT.right, y(v), 'lk-grid'), text(PLOT.left - 6, y(v) + 4, 'lk-side', num(v) + (unit === '%' || v === scale.high ? unit : ''))]) };
  }
  const band = (y, from, to, look) => s('rect.' + look, { x: PLOT.left, width: PLOT.right - PLOT.left, y: y(to), height: Math.max(3, y(from) - y(to)) });
  /** A few of the marks' own names under them, the last one always, none touching the next. */
  const ticks = (at, y) => at.filter((t, i) => i === at.length - 1 || at.at(-1).x - t.x >= 44).reduce((kept, t, i, all) => (i === all.length - 1 || !kept.length || t.x - kept.at(-1).x >= 44 ? [...kept, t] : kept), [])
    .map(t => text(t.x, y, 'lk-tick', t.name));
  const chartOf = (title, words, height, ...parts) => h('figure.lk-chart', h('figcaption', title), s('svg', { viewBox: '0 0 ' + PLOT.wide + ' ' + height, role: 'img', 'aria-label': title + ': ' + words }, parts));

  /** What was drawn at each fill, against the line that raises a leak and the range its own fills keep to. */
  function fillChart(d, foot = 168) {
    const fills = d.history.slice(-12), last = fills.at(-1), past = d.history.slice(0, -1).map(f => f.percent).filter(p => p <= d.upper && p >= d.lower);
    const { y, lines } = frame(scaleOf([...fills.map(f => f.percent + 12), ...fills.map(f => f.percent), d.upper], 20, 60, 160), foot, '%');
    const gap = (PLOT.right - PLOT.left - 24) / Math.max(1, fills.length - 1), x = i => PLOT.right - 12 - (fills.length - 1 - i) * gap;
    const usual = past.length > 2 && [Math.floor(Math.min(...past) / 5) * 5, Math.ceil(Math.max(...past) / 5) * 5], beside = PLOT.right + 6;
    const middle = usual && Math.max(y((usual[0] + usual[1]) / 2), y(d.upper) + 18);
    return chartOf('Stock drawn at each fill, as % of what the minutes allow', 'the last fill drew ' + num(last.percent, 1) + '%, against a line at ' + num(d.upper, 1) + '%', foot + 20,
      usual && band(y, ...usual, 'lk-ideal'), lines, across(PLOT.left, PLOT.right, y(d.upper), 'lk-line'), text(beside, y(d.upper) + 4, 'lk-line-word', 'Line ' + num(d.upper, 1) + '%'),
      usual && [text(beside, middle, 'lk-ideal-word', 'Usual'), text(beside, middle + 14, 'lk-ideal-word', usual[0] === usual[1] ? usual[0] + '%' : usual[0] + ' to ' + usual[1] + '%')],
      fills.map((f, i) => s('circle.' + (f === last ? 'lk-hot' : 'lk-fill'), { cx: x(i), cy: y(f.percent), r: f === last ? 6 : 4 }, s('title', dayAndHour(f.at) + ', ' + num(f.percent, 1) + '%'))),
      text(PLOT.right, y(last.percent) - 11, 'lk-hot-word', num(last.percent, 1) + '% · ' + monthDay(last.at)), ticks(fills.map((f, i) => ({ x: x(i), name: monthDay(f.at) })), foot + 16));
  }
  /** Each day's gallons by the flow meter, and what the day's minutes allow. */
  function gallonsChart(d, foot = 168) {
    const days = meteredDays(d).slice(-8), last = days.at(-1), most = Math.max(...days.flatMap(day => [day.actual, day.expected]));
    const { y, lines } = frame(scaleOf([most * 1.08], 10 ** Math.floor(Math.log10(Math.max(1, most))), 0, 0), foot, ' gal');
    const each = (PLOT.right - PLOT.left) / days.length, x = i => PLOT.left + i * each, wide = Math.min(28, each * 0.6), near = last.ms - days[0].ms < 7.5 * 86400000;
    return chartOf('Water used each day, measured by the flow meter', num(last.actual, 1) + ' gal on ' + monthDay(last.ms) + ', where its minutes allow ' + num(last.expected, 1) + ' gal', foot + 20, lines,
      days.map((day, i) => s('rect.' + (day.over ? 'lk-hot' : 'lk-water'), { x: x(i) + (each - wide) / 2, width: wide, y: y(day.actual), height: foot - y(day.actual), rx: 3 },
        s('title', monthDay(day.ms) + ', ' + num(day.actual, 1) + ' gal, where its minutes allow ' + num(day.expected, 1)))),
      s('polyline.lk-ink', { points: days.flatMap((day, i) => [x(i) + ',' + y(day.expected), x(i + 1) + ',' + y(day.expected)]).join(' ') }),
      days.map((day, i) => text(x(i) + each / 2, Math.min(y(day.actual), Math.abs(y(day.actual) - y(day.expected)) < 16 ? y(day.expected) : Infinity) - 5, day.over ? 'lk-hot-figure' : 'lk-figure-word', num(day.actual))),
      text(PLOT.right + 6, y(last.expected) + 1, 'lk-ink-word', 'Its minutes'), text(PLOT.right + 6, y(last.expected) + 15, 'lk-start', num(last.expected, 1) + ' gal'),
      ticks(days.map((day, i) => ({ x: x(i) + each / 2, name: near ? farmTime(day.ms, { weekday: 'short' }) : monthDay(day.ms) })).filter((t, i) => !near || days.length < 6 || (days.length - 1 - i) % 2 === 0), foot + 16));
  }
  /** A bed's meter over the two days up to the sign, with the runs and the rain that could account for it. */
  function meterChart(signal, meters, foot = 156) {
    const HOUR = 3600000, sign = signal.points.map(p => ({ ...p, ms: Date.parse(p.at) })), [first] = sign, end = sign.at(-1).ms, weak = signal.kind === 'weak';
    const meter = meters.find(m => m.bedId === signal.bedId && m.spot === signal.spot), from = Math.min(first.ms, end - 48 * HOUR);
    const read = meter ? meter.points.filter(p => p.ms >= from && p.ms <= end && p.scale === first.scale).sort((a, b) => a.ms - b.ms) : sign, start = Math.min(read[0].ms, first.ms);
    const placement = meter && book().probePlacements?.[meter.placementId], bands = root.LRFCore.meterReading(placement, { eng: App.state.engine, book: book(), date: farmDayAt(end) })?.bands;
    const x = ms => PLOT.left + (PLOT.right - PLOT.left) * (ms - start) / (end - start), scale = scaleOf(read.map(p => p.value), 20, 40, 100), { y, lines } = frame(scale, foot, '%');
    // a weak run is the last one: from the reading before it to the last after it
    const since = weak ? sign[1].ms : first.ms, left = x(since), high = read.filter(p => p.ms >= since).every(p => y(p.value) > PLOT.top + 40);
    const middle = Math.min(PLOT.right - 46, Math.max(PLOT.left + 46, (left + PLOT.right) / 2)), words = high ? PLOT.top + 14 : foot - 22;
    const runs = runGroups().map(g => g.chosen).filter(r => r.zoneId === meter?.zoneId && r.status !== 'Skipped' && Date.parse(r.at) >= start && Date.parse(r.at) <= end);
    const nights = [];
    for (let ms = Math.ceil(start / HOUR) * HOUR; ms < end; ms += HOUR) if (ms > start && farmDayAt(ms) !== farmDayAt(ms - 1)) nights.push({ x: x(ms), name: farmTime(ms, { weekday: 'short' }) + ' 12 am' });
    const covered = ['heated', 'tunnel'].includes(App.state.engine.envOf(App.state.engine.bedOf(signal.bedId))), base = foot + 34 + (covered ? 16 : 0);
    const beside = (at, look, name) => text(PLOT.right + 6, y(at) + 4, look, name);
    return chartOf(leakPlace(signal) + ' meter, % of usable water', points(signal.gain) + ' up to ' + dayAndHour(end), base + 6,
      bands && band(y, bands.ideal[0], bands.ideal[1], 'lk-ideal'), bands && bands.refill > scale.low && band(y, scale.low, bands.refill, 'lk-dry'), lines,
      nights.map(n => s('line.lk-night', { x1: n.x, x2: n.x, y1: PLOT.top, y2: foot })),
      bands && [beside((bands.ideal[0] + bands.ideal[1]) / 2, 'lk-ideal-word', 'Ideal'), bands.refill > scale.low && beside((scale.low + bands.refill) / 2, 'lk-dry-word', 'Too dry')],
      ['ink', 'rise'].map(look => s('polyline.lk-' + look, { points: read.filter(p => look === 'ink' || p.ms >= since).map(p => x(p.ms) + ',' + y(p.value)).join(' ') })), read.map(p => s('circle.lk-reach', { cx: x(p.ms), cy: y(p.value), r: 10 }, s('title', dayAndHour(p.ms) + ', ' + num(p.value, 1) + '%'))),
      text(middle, words, 'lk-said', points(signal.gain)), text(middle, words + 14, 'lk-said-more', weak ? 'after ' + num(signal.minutes, 1) + ' min' : 'no run, no rain'),
      ticks(nights, foot + 16), text(PLOT.left - 6, foot + 34, 'lk-side', 'Runs'), runs.map(r => s('rect.lk-water', { x: x(Date.parse(r.at)) - 1.5, width: Math.max(4, x(Date.parse(r.at) + (r.elapsed || 0) * 60000) - x(Date.parse(r.at))), y: foot + 25, height: 10, rx: 2 }, s('title', dayAndHour(r.at)))),
      !runs.length && text(PLOT.left + 4, foot + 34, 'lk-start', 'none'), covered && [text(PLOT.left - 6, foot + 50, 'lk-side', 'Rain'), text(PLOT.left + 4, foot + 50, 'lk-start', 'none, under cover')]);
  }

  const COUNTED = ['', '', 'two', 'three'];
  function leakReasons(item, { tasks, meters }, shown) {
    const d = item.draw;
    const activeDraw = leakDraw(item);
    const rise = leakSign(item, 'rise');
    const weak = leakSign(item, 'weak');
    const blockage = Boolean(d?.low && tasks.some(t => t.kind === 'blockage' && t.zoneIds.some(id => (item.zoneIds || []).includes(id))));
    const metered = meters.some(m => item.zoneIds.includes(m.zoneId));
    // a check nothing was read for is not a check passed, and neither is a draw past its line that was answered or mended
    const row = (title, hit, said, read, limit) => h('li', { className: hit ? 'lk-hit' : read ? 'lk-clear' : '' }, h('i', { 'aria-hidden': 'true' }, hit ? '!' : read ? root.LRFParts.icon('tick') : '–'),
      h('div', h('strong', title), h('p', hit ? said : read ? 'Not seen' : 'Can’t tell')), note(limit));
    const drew = d && (d.measured ? num(d.actual, 1) + ' gal on its last run, ' : d.tank + ' at ') + num(d.percent, 1) + '%';
    const seen = [activeDraw, rise, weak].filter(Boolean).length, wider = ' or wider where its own ' + (d?.measured ? 'runs' : 'fills') + ' vary more';
    return h('div.lk-reasons', { hidden: true, dataset: { hook: 'wf-leak-signs' } },
      h('h4', 'Why: ' + (item.open ? 'found on the walk' : seen > 1 ? COUNTED[seen] + ' signs agree' : 'one sign')),
      h('ul',
        row('More than its minutes allow', Boolean(activeDraw), drew, d && !d.high, d?.learning ? 'Line ' + num(d.upper, 1) + '% until six fills, then 125%' + wider : 'Line ' + num(d?.upper ?? 125, 1) + '%,' + wider),
        row('Rise with no run', Boolean(rise), rise && leakPlace(rise) + ', ' + points(rise.gain), metered, 'Line 8 points in 6 hours, no run in the 2 hours before, no rain'),
        row('Run with no rise', Boolean(weak), weak && leakPlace(weak) + ', ' + points(weak.gain) + ' after ' + num(weak.minutes, 1) + ' min', metered, 'Line a third of its usual rise, two runs in a row of 10 min or more'),
        row('Less than its minutes allow', blockage, drew, d && !d.low, 'Line ' + num(d?.lower ?? 75, 1) + '%: a blockage, a closed valve or a stalled Dosatron')),
      note('Each line is learned from this zone’s own record, so ordinary scatter never raises a leak. High current is never a leak.'),
      item.signs.filter(x => x.points && x !== shown).map(signal => meterChart(signal, meters)));
  }

  function leakChart(item, alerts) {
    const draw = leakDraw(item), meter = leakMeter(item);
    return draw ? (draw.measured ? gallonsChart(draw) : fillChart(draw)) : meter ? meterChart(meter, alerts.meters) : null;
  }
  /** Its sign on a map, to press. */
  const leakMarker = (item, more) => h('button.lkm.' + item.verdict.toLowerCase(), { type: 'button', 'aria-label': leakVerdict(item) + ', ' + leakName(item), ...more }, leakDrop());

  function leakCard(item, alerts) {
    const [figure, unit] = leakFigure(item, alerts.states);
    const activeDraw = leakDraw(item);
    const activeMeter = leakMeter(item);
    const chart = leakChart(item, alerts);
    const why = leakReasons(item, alerts, activeDraw ? null : activeMeter);
    const toggle = h('button.btn', { type: 'button', 'aria-expanded': 'false', dataset: { hook: 'wf-leak-why' }, onclick: () => {
      why.hidden = !why.hidden;
      toggle.setAttribute('aria-expanded', String(!why.hidden));
    } }, 'Why');
    const dismiss = () => save(root.LRFAdviceLog.notALeak(book(), item, farmToday(), now()), 'Marked as not a leak');
    const marks = ['Possible', 'Likely', 'Found'].map(v => h('span', { className: v === item.verdict ? 'lk-current' : '' }, leakMark(v), v));
    return h('section.lk-box', { tabIndex: -1, dataset: { hook: 'wf-leak-card' } }, h('div.lk-top',
      h('div', h('b.lk-place', leakName(item)), h('h3.lk-verdict', leakMark(item.verdict), leakVerdict(item)),
        h('div.lk-marks', marks), h('div.lk-figure', h('strong', figure), h('span', unit)), leakSeen(item).map(words => h('p', words)),
        h('div.lk-actions', h('button.btn.primary', { type: 'button', onclick: () => checkLeak(item), dataset: { hook: 'wf-leak-walk' } }, leakAction(item)),
          !item.open && h('button.btn', { type: 'button', onclick: dismiss, dataset: { hook: 'wf-leak-dismiss' } }, 'Not a leak'), toggle),
        note(item.open ? 'These inches leave the balance. The zone runs as approved.' : 'Until it’s checked nothing is cut: the zone runs as approved.')),
      chart), why);
  }

  // The main Map can still be waiting for its first visit on a phone.
  // Use the bed's saved centre and turn even if its drawing is still pending.
  function waterShape(bed) {
    const drawn = root.LRFMap.shapeOf(bed.id);
    const px = bed.px;
    if (!px || !Number.isFinite(+px.x) || !Number.isFinite(+px.y)) return drawn;
    const { plan, engine } = App.state;
    const k = (engine.gardenOf(bed)?.mapScale || 1) / (+plan.map?.ftPerPx || engine.lib.blankFeetPerPx);
    return { id: bed.id, x: +px.x, y: +px.y, rot: +px.rot || 0, round: drawn?.round,
      W: drawn?.W || (+bed.w || 1) * k, L: drawn?.L || (+bed.l || 1) * k };
  }

  /** Every bed the farm shows, as it lies on the map. */
  const bedShapes = () => App.state.plan.beds.filter(visibleBed).map(waterShape).filter(Boolean);

  function waterMap({ items, states }, select) {
    const { plan, mapImageUrl } = App.state;
    const geo = root.LRFMapGeo;
    const shapes = bedShapes();
    if (!shapes.length) return null;
    const view = geo.boxAll(shapes, 0);
    const width = Math.max(view.u1 - view.u0, (view.v1 - view.v0) * 1.7) * 1.14;
    const height = width / 1.7;
    const x0 = view.u - width / 2;
    const y0 = view.v - height / 2;
    const beds = item => item.zoneIds.flatMap(id => book().zones[id]?.beds || []);
    const attention = new Set(items.flatMap(item => [item.bedId, ...beds(item)]));
    const image = s('svg.lk-photo', { viewBox: [x0, y0, width, height].join(' '), 'aria-hidden': 'true' },
      mapImageUrl && s('image', { href: mapImageUrl, width: plan.map?.imgW || 2000, height: plan.map?.imgH || 1200, opacity: 0.65 }));
    for (const shape of shapes) {
      const { x, y, rot, W, L, round, id } = shape;
      const attrs = round ? { r: W / 2 } : { x: -W / 2, y: -L / 2, width: W, height: L, rx: W / 12 };
      image.append(s((round ? 'circle' : 'rect') + (attention.has(id) ? '.lk-bed-on' : '.lk-bed'), { ...attrs, transform: 'translate(' + x + ' ' + y + ') rotate(' + rot + ')' }));
    }
    const corner = h('aside.lk-corner', { hidden: true, dataset: { hook: 'wf-leak-corner' } });
    // Pointed at, a drop's card stands until the pointer leaves the map, so its key can be reached; pressed, it stays until the next press.
    let held = null;
    const shut = () => {
      held = null;
      corner.hidden = true;
    };
    const map = h('div.lk-map', { onkeydown: e => {
      if (e.key !== 'Escape' || corner.hidden) return;
      if (corner.contains(document.activeElement)) held?.focus({ preventScroll: true });
      shut();
    }, onmouseleave: () => {
      if (!held) shut();
    }, onclick: e => {
      if (!e.target.closest('button, .lk-corner')) shut();
    } }, image, corner);
    for (const item of items) {
      const where = item.bedId ? [item.bedId] : beds(item);
      const own = shapes.filter(p => where.includes(p.id));
      if (!own.length) continue;
      const box = geo.boxAll(own, 0);
      const offset = item.spot === 'door' ? 1 / 3 : item.spot === 'back' ? -1 / 3 : 0;
      const [dx, dy] = geo.outOf(own[0].rot, 0, own[0].L * offset);
      const left = (box.u + dx - x0) * 100 / width;
      const top = (box.v + dy - y0) * 100 / height;
      const show = () => {
        select(item);
        corner.replaceChildren(h('b.lk-place', leakName(item)), h('strong', leakVerdict(item)), h('p', leakSentence(item, states)),
          h('button.lk-more', { type: 'button', onclick: () => checkLeak(item) }, leakAction(item) + ' ›'));
        corner.classList.toggle('lk-left', left > 50);
        corner.hidden = false;
      };
      const marker = leakMarker(item, { dataset: { hook: 'wf-leak-marker', bed: item.bedId || '' }, style: { left: left + '%', top: top + '%' },
        onmouseenter: () => {
          if (!held) show();
        }, onclick: () => {
          if (held === marker) return shut();
          held = marker;
          show();
        } });
      map.append(marker);
    }
    if (!map.querySelector('button')) return null;
    return h('figure.lk-box.lk-farm', map, h('figcaption', leakMark('Likely'), 'Leak, pulses while likely', h('span', 'Press a drop for its card.')));
  }

  /** The farm's leaks as another page shows them: each with its words, its sign and marker, its chart, and the key that goes to the walk. */
  function leaks() {
    const alerts = waterAlerts();
    return alerts.items.map(item => ({ item, verdict: item.open ? 'Leak Found' : item.verdict + ' Leak', says: item.open ? leakSeen(item)[0] : leakFigure(item, alerts.states).join(' '), sign: () => leakMark(item.verdict),
      marker: onclick => leakMarker(item, { onclick }), chart: () => leakChart(item, alerts), check: () => checkLeak(item) }));
  }

  function waterAlerts() {
    const alerts = Array.isArray(hw.status?.alerts) ? hw.status.alerts.filter(Boolean) : [];
    for (const { station, zone } of H.stations(hw.status, rows('zones'))) {
      if (!zone || !Array.isArray(station.alerts)) continue;
      for (const alert of station.alerts) alerts.push({ ...alert, zoneId: zone.id });
    }
    return root.LRFCore.leakReport(App.state.engine, farmToday(), { alerts });
  }

  /** The Water page, at its Feed screen or a Dosatron's set-up. */
  function openDosatrons(which,id) {
    close();
    GV.shut();
    lens='Feed';
    V.open(which,id);
    if(document.body.classList.contains('phone')) root.LRFSowView.openWater(); else App.setView('water');
    render();
  }
  const E = root.LRFEquipment;
  const nativeLink = () => h('a.link.wf-ext',{href:'https://app.hydrawise.com/',target:'_blank',rel:'noopener noreferrer'},'Open Hydrawise ↗');
  const stationText = z => z?.controller ? z.controller+' · station '+z.station : '';
  const activeSoil = (table='soil') => rows(table).filter(r=>!book().voids?.[r.id]);
  const soilLabel = r => E.metrics[r.kind]+' '+num(r.value,r.kind==='ec'?3:1)+' '+r.unit;
  function attachMeter(group) {
    const r = group.chosen;
    const clock=field('Controller on Hunter report',r.controller || book().zones?.[r.zoneId]?.controller);
    const slot=field('Station on report',r.station || book().zones?.[r.zoneId]?.station,'number');
    const volume=field('Measured run volume','','number'), unit=field('Volume unit','US gal',null,[['US gal','US gallons'],['L','Litres']]);
    const confirm=h('input',{type:'checkbox'});
    sheet('Attach Hunter meter reading',[h('strong',gardenName(r.gardenId)+' · '+r.label),note(when(r.at)+' · '+duration(group.elapsed ?? r.elapsed)+' · '+r.status),
      nativeLink(),line(clock.el,slot.el),line(volume.el,unit.el),
      h('label.wf-choice',confirm,'I matched this zone and start time to a single run volume in Hydrawise.'),
      note('A daily meter total can cover several runs. A flow rate in gal/min is a different measurement.')],'Attach reading',()=>{
      const live=W.groups(book(),'run').find(g=>g.id===group.id);
      if (!live || live.workConflict || live.chosen.id!==r.id || live.chosen.status==='Skipped') throw Error('This run changed. Reopen it and review its evidence first.');
      const mapping=E.station(clock.get(),slot.get()), meter=E.measured(volume.get(),unit.get());
      if (!mapping.controller || !confirm.checked) throw Error('Confirm the controller, station and matching run before attaching the reading.');
      if (!r.controller && rows('zones').some(z=>z.id!==r.zoneId && z.controller?.toLowerCase()===mapping.controller.toLowerCase() && z.station===mapping.station)) throw Error('This station belongs to a different planner zone. Verify the recorded run and the station assignments.');
      if (r.controller && (r.controller.toLowerCase()!==mapping.controller.toLowerCase() || r.station!==mapping.station)) throw Error('The report must match the controller and station recorded on this run.');
      if (live.reports.some(x=>x.source==='Hunter flow report' && x.controller?.toLowerCase()===mapping.controller.toLowerCase() && x.station===mapping.station && Math.abs(x.meter-meter)<1e-8)) throw Error('This Hunter reading is already attached.');
      const evidence={...r,...mapping,id:App.uid(),job:group.id,entered:now(),meter,source:'Hunter flow report',reference:volume.get()+' '+unit.get()};
      delete evidence.feed;
      return report(evidence,'Hunter reading attached');
    });
  }
  /** Which of a refill's or a spreading's reports stands. A watering's are settled on its garden's own page, and here where that garden has none any more. */
  function reconcile(group, kind) {
    const run=kind==='run';
    if (run && gardens().some(g=>g.id===group.chosen.gardenId)) { openGarden(group.chosen.gardenId,{entry:group.id}); return; }
    const waterOf=r=>W.water({chosen:r,reports:[r]}).gallons;
    const describe=r=>run ? r.status+' · '+duration(r.elapsed)+' · '+(waterOf(r)==null?'gallons unknown':num(waterOf(r),2)+' gal') :
      kind==='spread' ? amounts(r.items)+' · '+(r.beds.length?r.beds.length+' treated beds':'whole garden') : amounts(r.items)+' · '+num(r.gallons,2)+' gal final · '+(r.remainder==null?'remainder unknown':num(r.remainder,2)+' gal carried');
    function decide(r,choice) {
      const live=W.groups(book(),kind).find(g=>g.id===group.id);
      if(!live){close();return;}
      if(live.reports.map(x=>x.id).join('/')!==group.reports.map(x=>x.id).join('/')){reconcile(live,kind);return;}
      const b=book();
      if(save(choice==='separate'?{...b,review:{...b.review,[r.id]:'separate'}}:G.accept(b,group,r.id),'History decision saved')) close();
    }
    sheet('Review '+(run?'watering reports · '+gardenName(group.chosen.gardenId):'application reports'),[group.overlap?note('Another garden’s watering starts on the same station then. Neither counts until one is taken back.'):null,...group.reports.map(r=>h('section.wf-task', h('strong',when(r.at)),note('Entered '+when(r.entered)),note(describe(r)),
      line(run && group.reports.length<2 ? null : button('Use these figures for the same job',()=>decide(r,'same'),'wf-use-report'),kind==='refill' && r.id!==group.chosen.id ? button('Count as a separate refill',()=>decide(r,'separate'),'wf-separate') : null))),run?button('Take back this watering',()=>takeBack(group),'wf-take-back'):null],'Done');
  }
  function takeBack(group) {
    const ok = save(G.without(book(), group), 'Entry taken back');
    if (ok) close();
    return ok;
  }
  /** A tank refill as Fertility lists it. */
  function history(group) {
    const r=group.chosen;
    return h('details.wf-history',h('summary',h('b',r.label),' · '+when(r.at)+' · '+amounts(r.items),group.unsettled.length?' · Review reports':''),
      note(r.recipe+' · '+(r.gallons==null?'Final stock volume unknown':num(r.gallons,2)+' gal final stock')+' · '+(r.remainder==null?'Remainder unknown':num(r.remainder,2)+' gal carried')+' · Delivery unknown'),
      note(r.beds?.length?'Served beds '+bedNames(r.beds):'Served beds unknown'),
      line(group.reports.length>1?button('Review reports',()=>reconcile(group,'refill'),'wf-review'):null,button('Take back entry',()=>sheet('Take back '+r.label+'?',[note('Remove this physical job from totals. Its reports stay in the plan.')],'Take back',()=>takeBack(group)),'wf-take-back')));
  }
  // ── H0: drip tape, regulators and injectors; a garden's tape; flow from the plantings in the ground ──
  const dayOfStamp = stamp => root.LRFEngine.s2d(local(new Date(stamp)).slice(0,10));
  /** The runs as they were recorded: a run's flow is stored when it is recorded (or worked again on the grower's word), never on reading. */
  const runGroups = (b=book()) => W.groups(b,'run');
  /** What a garden's past runs were worked with, against its tape now: said, never changed here: only the grower's yes on Set up a zone changes them. */
  function flowSaid(status, hook='wf-flow-status', mode='tape') {
    if(mode==='missing') {
      const runsPart=status.other?' · '+countOf(status.other,'past run')+' in all years still on a tape flow':'';
      return h('p.wf-note',{dataset:{hook}},'Saved tape missing from the list'+runsPart+'. Choose a tape or type its flow in Set up a zone.');
    }
    if(mode==='none') {
      return status.other?h('p.wf-note',{dataset:{hook}},'In all years: '+countOf(status.other,'past run')+' still on an earlier tape. Fix them in Set up a zone, under More about it.'):null;
    }
    const parts=[status.other?countOf(status.other,'past run')+' worked with a tape or pressure that is not this garden’s now':'',
      status.none?countOf(status.none,'past run')+' with no flow by bed':''].filter(Boolean);
    return parts.length?h('p.wf-note',{dataset:{hook}},'In all years: '+parts.join(' · ')+'. Fix them in Set up a zone, under More about it.'):null;
  }
  /** The ledger by bed and week, from logged waterings, beside the garden's own figures. Each run is shared among the beds it recorded (r.beds) by the flow stored on it; a run with no stored flow has no share by bed. */
  function bedLedger(id) {
    const g=gardens().find(x=>x.id===id);
    if(!g) return h('details.wf-section',{dataset:{hook:'wf-ledger'}},h('summary','By bed and week'),note('Choose this garden’s drip tape to see water and feed by bed.'));
    const b=book(), kit=W.gardenKit(b,id);
    if(!kit.tape && !kit.missingTape) {
      const noTapeStatus=W.flowStatus(b,id,null);
      return h('details.wf-section',{dataset:{hook:'wf-ledger'}},h('summary','By bed and week'),note('Choose this garden’s drip tape to see water and feed by bed.'),
        flowSaid(noTapeStatus,'wf-flow-status','none'));
    }
    const year=App.planYear(), basis=W.bedBasis(App.state.engine,g), runs=[];
    const status=kit.tape?W.flowStatus(book(),id,W.flowBasis(W.gardenKit(book(),id)),root.LRFZoneSetup.flowFor(App.state.engine,book(),book().setups[id],id)):W.flowStatus(b,id,null);
    for(const group of runGroups()) {
      const r=group.chosen;
      if(r.gardenId!==id || new Date(r.at).getFullYear()!==year || r.status==='Skipped') continue;
      const shares=W.runBeds(group);
      if(!shares) continue;
      const day=dayOfStamp(r.at), volume=W.water(group), dose=W.feedDelivery(group);
      const monday=new Date(day); monday.setDate(monday.getDate()-(monday.getDay()+6)%7);
      runs.push({week:local(monday).slice(0,10),gallons:volume.gallons,totals:!dose || dose.plain?null:dose.totals || {n:null,p:null,k:null},
        beds:shares});
    }
    const L=W.ledger(runs,basis.areaOf,basis.area,bid=>!App.state.engine.bedOf(bid)), cell=v=>h('td',v==null?'Unknown':num(v,2));
    const name=bid=>bedNames([bid]);
    const rowLabel=x=>x.removed?(x.removedCount>1?'Beds since removed':'A bed since removed'):'Bed '+name(x.bed);
    const row=(label,x)=>h('tr',{dataset:{hook:'wf-ledger-row'}},h('th',{scope:'row'},label),
      x.removed?h('td',x.gallons==null?'Unknown':num(x.gallons,2)+' gal'):cell(x.inches),
      ...(x.removed?nutrients.map(([k])=>h('td',x.unknown[k]?'Unknown':num(x.pounds[k],3)+' lb')):[cell(x.n),cell(x.p),cell(x.k)]));
    const head=()=>h('thead',h('tr',['Bed','in',...nutrients.map(([,n])=>n+' lb/acre')].map(t=>h('th',{scope:'col'},t==='in'?h('span',{'data-own':true},t):UI.units(t)))));
    return h('details.wf-section',{dataset:{hook:'wf-ledger'}},h('summary','By bed and week · '+year),
      L.garden?[h('table.wf-nutrients',h('caption','Logged waterings · over '+basis.label),head(),h('tbody',L.season.map(x=>row(rowLabel(x),x)),row('Garden · runs of known gallons',L.garden))),
        L.garden.notCounted?h('p.wf-note',{dataset:{hook:'wf-ledger-uncounted'}},countOf(L.garden.notCounted,'run')+' of unknown gallons not counted in the garden’s row.'):null,
        L.garden.unplantedGallons?h('p.wf-note',{dataset:{hook:'wf-ledger-unplanted'}},num(L.garden.unplantedGallons,2)+' gal went on with nothing planted ('+countOf(L.garden.unplantedRuns,'run')+', counted in the garden’s row only).'):null,
        L.garden.feedUnknown?h('p.wf-note',{dataset:{hook:'wf-ledger-feed-unknown'}},countOf(L.garden.feedUnknown,'run')+' with feed not known: the garden’s nutrients are unknown where those runs’ are.'):null,
        L.weeks.length?h('details.wf-more',h('summary','By week'),h('table.wf-nutrients',head(),h('tbody',L.weeks.map(x=>row('Week of '+x.week+' · '+rowLabel(x),x))))):null]:note('No watering with planted beds logged this season.'),
      flowSaid(status,'wf-flow-status',kit.missingTape?'missing':'tape'));
  }
  const nutrients = [['n','N'],['p','P₂O₅'],['k','K₂O']];
  function seasonFigures(id, b=book(), year=App.planYear()) {
    const garden=gardens().find(g=>g.id===id), key=JSON.stringify([id,year]);
    const target=b.targets?.[key], beds=App.state.plan.beds.filter(x=>x.gardenId===id && x.active!==false && App.state.engine.isSoilBed(x));
    const areaBeds=beds.reduce((sum,x)=>sum+x.w*x.l,0), floor=(garden.measuredSize?.widthFt||0)*(garden.measuredSize?.lengthFt||0);
    function recorded(kind) {
      const jobs=W.groups(b,kind).filter(g=>g.chosen.gardenId===id && new Date(g.chosen.at).getFullYear()===year);
      if (!jobs.length) return null;
      const totals=W.nutrientTotals(jobs.flatMap(g=>Object.values(g.chosen.items)));
      return {totals, disputed:jobs.some(g=>g.unsettled.length), onBeds:jobs.filter(g=>g.chosen.beds?.length).map(g=>({beds:g.chosen.beds,...W.nutrientTotals(Object.values(g.chosen.items))}))};
    }
    const byWeek=new Map(), deliveries=[];
    for(const group of runGroups(b)) {
      const date=new Date(group.chosen.at);
      if(group.chosen.gardenId!==id || date.getFullYear()!==year) continue;
      const delivery=W.feedDelivery(group);
      if(!delivery || delivery.plain) continue;
      delivery.at=group.chosen.at;
      date.setDate(date.getDate()-(date.getDay()+6)%7);
      const week=local(date).slice(0,10);
      if(!byWeek.has(week)) byWeek.set(week,[]);
      byWeek.get(week).push(delivery);deliveries.push(delivery);
    }
    const injected=deliveries.length?deliveredTotals(deliveries):null;
    const knownN=deliveries.filter(d=>d.totals?.n!=null);
    const partialN=knownN.length && knownN.length<deliveries.length?
      num(knownN.reduce((sum,d)=>sum+d.totals.n,0),4)+' lb N estimated from '+countOf(knownN.length,'watering')+' · '+(deliveries.length-knownN.length)+' awaiting a complete estimate':null;
    // The tank is the meter: a mix counts as fed when it is recorded. Logged waterings estimate the same fertilizer and stand
    // in the mixes' place only where they account for more, Dosatron by Dosatron (W.gardenFeed). A pH tank feeds nothing.
    // A mix whose reports disagree is not counted until the grower has said which stands: which report came first is no
    // reason to show its pounds as the nitrogen applied. It is counted among the mixes, and said.
    const mixes=W.groups(b,'refill').filter(g=>D.feedOf(g.chosen.tankId) && g.chosen.gardenId===id && new Date(g.chosen.at).getFullYear()===year)
      .map(g=>({...(g.unsettled.length?{n:null,p:null,k:null}:W.nutrientTotals(Object.values(g.chosen.items))),at:g.chosen.at,tank:D.feedOf(g.chosen.tankId),review:g.unsettled.length>0}));
    const logged=deliveries.map(d=>({n:d.totals?.n ?? null,p:d.totals?.p ?? null,k:d.totals?.k ?? null,at:d.at,tank:d.feed.tankId}));
    const feed=W.gardenFeed(mixes,logged);
    feed.review=mixes.filter(row=>row.review).length;
    return {garden, year, key, target, beds, areaBeds, floor, byWeek, injected, partialN, feed, mixes, logged, applied:recorded('spread'), mixed:recorded('refill')};
  }
  function deliveredTotals(deliveries) {
    return Object.fromEntries(nutrients.map(([k])=>[k,deliveries.every(d=>d.totals?.[k]!=null)?
      deliveries.reduce((sum,d)=>sum+d.totals[k],0):null]));
  }
  function acreBasis(f) {
    const floor=f.target?f.target.basis==='floor':f.floor>0;
    return {area:floor?f.floor:f.areaBeds,label:floor?'garden floor':'active bed tops'};
  }
  function wateringRates(f) {
    if(!f.injected) return null;
    const {area,label:basis}=acreBasis(f);
    const row=(label,totals)=>h('tr',h('th',{scope:'row'},label),nutrients.map(([k])=>
      h('td', totals[k]==null?'Unknown':num(totals[k]*43560/area,2))));
    return h('details.wf-section',h('summary','Logged waterings by week and season'),
      area>0?h('table.wf-nutrients',h('caption','Estimated lb/acre over '+num(area,2)+' sq ft of '+basis),
        h('thead',h('tr',['Period',...nutrients.map(([,name])=>name)].map(name=>h('th',{scope:'col'},name)))),
        h('tbody',row('Season '+f.year,f.injected),Array.from(f.byWeek,([week,deliveries])=>row('Week of '+week,deliveredTotals(deliveries))))):
        note('Set a measured garden floor or bed-top area to see lb/acre. Choose the area basis in Season targets.'));
  }
  function nutrientTable(figures, targetLb) {
    const cell=(tag,value)=>h(tag,value==null?'Unknown':num(value,3)+' lb');
    const row=(label,amounts)=>h('tr', h('th',{scope:'row'},label), nutrients.map(([k])=>cell('td',amounts?.[k])));
    return h('table.wf-nutrients', h('caption','Season fertility · '+figures.year,figures.partialN?note(figures.partialN):null),
      h('thead',h('tr',h('th',{scope:'col'},'Nutrient amounts'),nutrients.map(([,label])=>h('th',{scope:'col'},label)))),
      h('tbody',targetLb?row('Target · '+(figures.target.basis==='floor'?num(figures.floor,2)+' sq ft floor':num(figures.areaBeds,2)+' sq ft bed tops'),targetLb):null,figures.applied?row('Field applied'+(figures.applied.disputed?' (under review)':''),figures.applied.totals):null,
        figures.mixed?row('Mixed into tanks'+(figures.mixed.disputed?' (under review)':''),figures.mixed.totals):null,
        figures.injected?row('Logged waterings (estimate)',figures.injected):null,
        figures.mixed && figures.injected?row('Counted as fed',figures.feed.counted):null));
  }
  /** One line on which count of the injector's feed stands, where a garden has both. */
  function feedNote(f) {
    if(!f.mixed || !f.injected) return f.mixed?note('A tank mix counts as fed when it is recorded.'):null;
    return note('For each Dosatron the larger of its tank mixes and its logged waterings is counted. They are two counts of the same fertilizer and are never added.');
  }
  /** The year's goal as it is kept: pounds an acre, and what they are measured over. All three empty is no goal. */
  function keepGoal(id, goals, words) {
    const year=App.planYear();
    return storeRow('targets',{id:JSON.stringify([id,year]),gardenId:id,year,...goals},words);
  }
  /**
   * What a garden was fed in a year against its goal, in pounds an acre: { goal, soFar, week, basis, areas, onBeds, doubt }. onBeds: the pounds spread on named beds. b: the book to read, for a
   * watering not saved yet. year: the plan's, or this one while the plan is open on a season that has not begun. A nutrient is null where a part of it isn't known, and 0 where nothing was fed.
   */
  function fedFigures(id, b=book(), year=0) {
    const today=E.farmDayOf(Date.now(),E.farmTimeZone(App.state.plan)), monday=G.mondayOf(today), now=Number(today.slice(0,4)), of=year || Math.min(App.planYear(),now);
    const f=seasonFigures(id,b,of), {area}=acreBasis(f), thisYear=now===of?f:seasonFigures(id,b,now);   // the week is always this week's
    const perAcre=lb=>lb==null?null:area>0?W.perAcre(lb,area):lb===0?0:null;
    const spreads=W.groups(b,'spread').filter(g=>g.chosen.gardenId===id && W.hasTime(g.chosen.at) && dayKey(g.chosen.at)>=monday).map(g=>g.unsettled.length?{}:W.nutrientTotals(Object.values(g.chosen.items)));
    // a tank lasts longer than a week, so what its waterings sent down the lines says more of the week than the day it was mixed
    const since=list=>list.filter(row=>dayKey(row.at)>=monday), ran=since(thisYear.logged), lately=[...spreads,...ran,...since(thisYear.mixes).filter(mix=>!ran.some(row=>row.tank===mix.tank))];
    const each=of=>Object.fromEntries(nutrients.map(([k])=>[k,of(k)]));
    const spread=k=>!f.applied?0:f.applied.disputed?null:f.applied.totals[k];
    const goal=f.target && nutrients.some(([k])=>f.target[k]!=null)?each(k=>f.target[k] ?? null):null;
    const waiting=f.feed.review+(f.applied?.disputed?1:0), missing=f.feed.unknownMixes-f.feed.review+f.feed.unknownWaterings;
    return {goal,basis:f.target?f.target.basis:f.floor>0?'floor':f.areaBeds>0?'beds':'',areas:{floor:f.floor,beds:f.areaBeds},onBeds:f.applied?.onBeds || [],
      soFar:each(k=>{const fed=f.feed.counted?f.feed.counted[k]:0, on=spread(k);return fed==null || on==null?null:perAcre(fed+on);}),
      week:each(k=>lately.some(row=>row[k]==null)?null:perAcre(lately.reduce((sum,row)=>sum+row[k],0))),
      doubt:[waiting?'Two entries of feed disagree, so not all of it is counted.':'',missing?countOf(missing,'feeding')+' of an amount that isn’t known '+(missing===1?'isn’t':'aren’t')+' counted.':''].filter(Boolean).join(' ')};
  }
  const dayKey=stamp=>E.farmDayOf(stamp,E.farmTimeZone(App.state.plan));
  /** A garden's floor, typed once: the area its lb/acre is worked out over. Empty, the rates use its bed tops. */
  function floorForm(id, back) {
    const g=gardens().find(v=>v.id===id), size=g.measuredSize;
    const width=field('Floor width (ft)',size?.widthFt,'number'), length=field('Floor length (ft)',size?.lengthFt,'number');
    const result=h('p.wf-result',{role:'status'});
    const read=()=>width.get()==='' && length.get()===''?[null,null]:[W.number(width.get(),'the floor’s width in feet',0.000001),W.number(length.get(),'the floor’s length in feet',0.000001)];
    function refresh() {
      try { const [w,l]=read(); result.textContent=w==null?'No floor · rates use the bed tops':num(w*l,2)+' sq ft floor · rates in lb/acre are worked out over it'; }
      catch { result.textContent=''; }
    }
    for(const f of [width,length]) f.control.addEventListener('input',refresh); refresh();
    sheet(['Floor · ',g.name],[note('The whole floor under cover, or the whole plot outdoors: beds and paths together. Leave both empty to use the bed tops.'),line(width.el,length.el),result],'Save floor',()=>{
      const [w,l]=read(), before=JSON.stringify(g.measuredSize || null);
      if(JSON.stringify(gardens().find(v=>v.id===id)?.measuredSize || null)!==before) throw Error('The floor changed. Reopen it to see its current size.');
      if(JSON.stringify(w==null?null:{v:1,widthFt:w,lengthFt:l})!==before) {
        if(!App.setGardenFloor(id,w,l)) return false;
        UI.toast(w==null?'Floor size removed · '+g.name:'Floor saved · '+g.name,{label:'Undo',run:App.undo});
      }
      back?.(id);
    },'',back && (()=>back(id)));
  }
  /** A garden's soil tests and its floor: opened from its settings on the Map (js/gardencard.js). */
  function gardenSoil(id) {
    const g=gardens().find(v=>v.id===id), size=g && g.measuredSize; if(!g) return;
    const tests=LT.forGarden(book(),id).length;
    sheet(['Soil test and floor · ',g.name],[
      line(h('b','Tests'),tests?countOf(tests,'test'):'None yet',button(tests?'Open its tests':'Add a test',()=>openTests(id,tests?{}:{add:'lab'}),'wf-tests')),
      line(h('b','Floor'),size?.widthFt && size?.lengthFt?num(size.widthFt)+' × '+num(size.lengthFt)+' ft':'Not set · rates use the bed tops',
        button(size?'Edit floor size':'Set floor size',()=>floorForm(id,gardenSoil),'wf-floor'))],'Done',null,'wf-garden-sheet');
  }
  // ── one garden's page: js/gardenwaterview.js ──
  /** A garden's page. opts: { show: 'got', 'goals', 'write' or 'zone', entry, zoneId, station }. */
  function openGarden(id, opts={}) {
    if(!id || gardens().some(g=>g.id===id)) openPage(id,opts);
  }
  /** Writing down a watering, in the garden it is asked for, the farm's one garden, or the one the grower picks. day: a day gone by that it was given on. back: what to do once its page is left. */
  function writeWatering(id='', zoneId='', { day, back }={}) {
    const all=gardens(), only=id || (all.length===1?all[0].id:'');
    openGarden(only,{show:only?'write':'pick',zoneId,day,back});
  }
  /** Set up a zone, from a station of a clock: the zone that names it (the first, where two do) in a garden the farm shows, or the garden it waters, which the grower picks. */
  function setUpStation(clock, relay, { zone, clash } = {}, gardenId='') {
    const all=gardens(), of=[zone,...(clash || [])].find(z=>z && all.some(g=>g.id===z.gardenId)), station={clock,relay}, only=gardenId || (all.length===1?all[0].id:'');
    if(of) openGarden(of.gardenId,{show:'zone',zoneId:of.id});
    else openGarden(only,{show:only?'zone':'pick',station});
  }
  function gardenContext() {
    const b=book(), monday=G.mondayOf(E.farmDayOf(Date.now(),E.farmTimeZone(App.state.plan))), kept=day=>A.approvalOf(b,day)?.days || [];
    return { save, report, redraw: render, gardens, fed: fedFigures, goal: keepGoal, testTitle, testFigures: formatLabFigures, tests: id=>LT.forGarden(b,id),
      meter: attachMeter, floor: floorForm, status: hw.status, feed: id=>openDosatrons('feed',id), kept,
      week: ()=>{GV.shut();lens='This week';render();},
      weather: ()=>{const read=root.LRFWaterWeekView.week(hw.status);return {days:read.days.length?read.days:kept(monday),rows:read.rows};} };
  }
  function insidePeriod(r) {
    if (!W.hasTime(r.at)) {
      return false;
    }
    const whenLocal=local(new Date(r.at)).slice(0,10);
    if(period==='Season') return Number(whenLocal.slice(0,4))===App.planYear();
    const start=new Date(); start.setDate(start.getDate()-6);
    return whenLocal>=local(start).slice(0,10) && whenLocal<=local().slice(0,10);
  }
  function volumeLine(total) {
    const parts=[];
    if (total.metered != null) parts.push(num(total.metered,2)+' gal metered');
    if (total.estimated != null) parts.push(num(total.estimated,2)+' gal estimated');
    if (total.unknown) parts.push(total.unknown+' with gallons unknown');
    if (parts.length) return parts.join(' · ');
    return total.skipped ? '0 gal' : 'No run records';
  }
  function runLine(total) {
    return [total.started+' started', total.interrupted ? total.interrupted+' interrupted' : null,
      total.skipped ? total.skipped+' skipped' : null, total.disputed ? total.disputed+' disputed' : null,
      total.unknownMinutes===total.started && total.unknownMinutes?'Duration unknown':num(total.minutes,2)+(total.disputed || total.unknownMinutes?' confirmed min':' min'),total.unknownMinutes && total.unknownMinutes<total.started?total.unknownMinutes+' with duration unknown':null].filter(Boolean).join(' · ');
  }
  function weekChart(runs) {
    const days = Array.from({length:7},(_,index)=>{
      const date = new Date();
      date.setDate(date.getDate()-6+index);
      const records = runs.filter(g=>local(new Date(g.chosen.at)).slice(0,10)===local(date).slice(0,10));
      return {date, count:records.length, total:W.runSummary(records)};
    });
    const peak=Math.max(1,...days.map(day=>day.total.minutes));
    return h('figure.wf-chart',{ 'aria-label':'Irrigation minutes by day' },h('figcaption','Confirmed minutes · last 7 days'),
      h('div.wf-bars',days.map(({date,count,total})=>h('div', {title:date.toLocaleDateString()+' · '+(count?runLine(total):'No run logged')},
        h('b',total.started && total.unknownMinutes!==total.started?num(total.minutes,1):total.skipped&&!total.disputed?'0':'—'),
        h('div.wf-track',h('i',{style:{height:(total.minutes/peak*100)+'%'}})),
        h('small',date.toLocaleDateString(undefined,{weekday:'short'})),
        total.skipped?h('small',total.skipped+' skipped'):null,total.disputed?h('small',total.disputed+' disputed'):null))));
  }
  function irrigationGarden(g, zones, records, states) {
    const total=W.runSummary(records);
    return h('section.wf-board.wf-garden',line(tile(g),h('h3',{ 'data-own': true }, g.name),button('What it got',()=>openGarden(g.id),'wf-garden')),
      records.length?note(volumeLine(total)+' · '+runLine(total)):note(zones.length?'No runs recorded in this period.':'No irrigation zones set up.'),
      zones.map(z=>{
        const latest=records.filter(group=>group.chosen.zoneId===z.id).at(-1), r=latest?.chosen;
        const last=r ? latest.workConflict?'Run details disputed':r.status+' · '+(latest.elapsed==null?'Duration unknown':num(latest.elapsed,2)+(latest.planned==null?'':' of '+num(latest.planned,2))+' min') : '';
        const leak = states[z.id]?.open ? h('strong', 'Leak open · Not counted · runs as approved') : null;
        return line(h('strong',z.name),leak,stationText(z)||null,r?last+' · '+when(r.at):'No run in this period',hwZone(z),button('Record run',()=>writeWatering(g.id,z.id),'wf-run'));
      }),line(button('Set up a zone',()=>openGarden(g.id,{show:'zone'}),'wf-zone'),button('Soil meters',()=>openGarden(g.id,{show:'meters'}),'wf-meters')));
  }
  /** What feeds a garden, and the way to change it. */
  function fedLine(id) {
    const b=book(), sources=App.state.plan.beds.filter(x=>x.gardenId===id && visibleBed(x)).map(x=>D.sourceOf(b,x));
    const names=[...new Set(sources.map(x=>!x?'Not said':x.dosatron?.name || 'Plain water'))];
    return line(h('b','Feed'),names.join(', ') || 'Not said',button('Dosatron set-up',()=>openDosatrons('setup',sources.find(x=>x?.dosatron)?.dosatron.id),'wf-dosatron-setup'));
  }
  function fertilityGarden(g, mixes) {
    const latest=mixes.at(-1), f=seasonFigures(g.id);
    const area=f.target?.basis==='floor'?f.floor:f.areaBeds;
    const target=f.target && area>0?W.targetPounds(area,f.target):null;
    return h('section.wf-board.wf-garden',line(tile(g),h('h3',{ 'data-own': true }, g.name),button('What it got',()=>openGarden(g.id),'wf-garden')),
      nitrogen(f),
      latest?note('Last refill '+when(latest.chosen.at)):null,
      fedLine(g.id),
      target||f.applied||f.injected||f.mixed?nutrientTable(f,target):null,wateringRates(f),
      feedNote(f),
      houseBaselineLine(g),
      line(button('Spread fertilizer',()=>openShelf({mode:'spread',garden:g.id}),'wf-spread'),button('Season targets',()=>openGarden(g.id,{show:'goals'}),'wf-targets')));
  }
  const countOf = (n, word) => n+' '+word+(n===1?'':'s');
  function board(title, meta, ...parts) {
    return h('section.wf-board', h('header.wf-board-head',h('h3',title),meta != null ? h('span',String(meta)) : null),parts);
  }
  function switcher(label,items,value,change) {
    return h('div.seg',{role:'group','aria-label':label},items.map(item=>h('button',{type:'button','aria-pressed':String(item===value),
      onclick:()=>{change(item);render();}},item)));
  }
  function selectGarden(id) { gardenId=id; render(); }
  function gardenInitials(name) {
    const words = String(name || 'G').trim().split(/[\s\-_/]+/).filter(Boolean);
    if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase();
    return String(name || 'G').trim().slice(0, 2).toUpperCase();
  }
  function tile(g) {
    const env = g.growingEnvironment?.kind;
    let kind = g.kind || g.type || 'field';
    if (g.liveTrayPool) kind = 'bench';
    else if (kind === 'tunnel' || env === 'unheated') kind = 'unheated_tunnel';
    else if (kind === 'greenhouse' || env === 'heated') kind = 'heated_greenhouse';
    return h('span.wf-tile.wf-mono-tile', { 'aria-hidden': 'true', dataset: { kind } }, gardenInitials(g.name));
  }
  function gardenLink(g,detail) {
    return h('button.wf-place',{type:'button',onclick:()=>openGarden(g.id),'aria-label':'What it got · '+g.name},
      tile(g),h('span',h('strong',g.name),detail?h('small',detail):null));
  }
  function gardenTools(g) {
    sheet(['Set up ',g.name],[button('Dosatrons',()=>openDosatrons('setup'),'wf-dosatron-setup'),
      button('Set up a zone',()=>openGarden(g.id,{show:'zone'}),'wf-zone'),
      button('Set season targets',()=>openGarden(g.id,{show:'goals'}),'wf-targets'),
      h('button.btn.small', { type: 'button', dataset: { hook: 'wf-lab' }, onclick: () => openTests(g.id, { add: 'lab' }) }, 'Add a test')],'Done',null,'wf-work-sheet');
  }
  function setupRows(list,isWater) {
    if(!list.length) return null;
    const item=g=>h('div.wf-quiet-row',gardenLink(g),note('Not set up'),button('Set up',()=>gardenTools(g),'wf-select-garden'));
    return [note(isWater?'Choose a garden to add its first irrigation zone.':'Choose a garden to record a field application or set its targets.'),
      list.slice(0,6).map(item),list.length>6?h('details.wf-more',h('summary','Show '+(list.length-6)+' more gardens'),list.slice(6).map(item)):null];
  }
  function nitrogenFigures(f) {
    const counted=f.feed.counted;
    const area=f.target || counted?acreBasis(f).area:null;
    const goal=f.target?.n;
    // What is known is added up; a mix under review or of unknown weight is left out and said beside the figure (feedSource).
    // With nothing known at all there is no figure.
    const sure=!f.applied || (f.applied.totals.n!=null && !f.applied.disputed);
    const measured=sure && (f.applied?!!f.applied:counted?.n!=null);
    const applied=measured?(f.applied?.totals.n || 0)+(counted?.n || 0):null;
    const perAcre=measured && area>0?applied*43560/area:null;
    return {goal,applied,measured,perAcre};
  }
  /** What stands behind the nitrogen figure, said beside it: the mixes or the waterings it counts, and any it could not. */
  function feedSource(f) {
    const feed=f.feed, plural=(n,one,many)=>n+' '+(n===1?one:many);
    if(!feed.counted) return '';
    const review=feed.review;
    return [''].concat(feed.mixes?plural(feed.mixes,'tank mix','tank mixes'):[],feed.waterings?plural(feed.waterings,'logged watering','logged waterings')+' (estimate)':[],
      review?review+' under review':[],feed.unknownMixes-review>0?plural(feed.unknownMixes-review,'mix','mixes')+' with weight unknown':[],
      feed.unknownWaterings?feed.unknownWaterings+' without an estimate':[]).join(' · ');
  }
  function nitrogen(f) {
    const {goal,applied,measured,perAcre}=nitrogenFigures(f);
    const show=perAcre!=null && goal!=null && goal>0, counted=f.feed.counted;
    const unsure=f.applied && (f.applied.disputed || f.applied.totals.n==null);
    const amount=perAcre!=null?num(perAcre,1)+' lb/acre':measured?num(applied,3)+' lb':unsure?'Unconfirmed':counted?(f.feed.review?'Under review':'Weight unknown'):'Nothing recorded';
    return h('div.wf-nitrogen',{dataset:{hook:'wf-nitrogen'}},h('small','Nitrogen applied'+feedSource(f)),h('strong',show?num(perAcre,1)+' of '+num(goal,1)+' lb N/acre':amount),
      show?h('progress',{max:goal,value:Math.min(perAcre,goal),'aria-label':'Recorded nitrogen against season target'}):null,
      goal!=null?h('small',(show?'':'Target '+num(goal,1)+' lb/acre · ')+(f.target.basis==='floor'?'Garden floor':'Bed tops')):counted && perAcre!=null?h('small','Over '+acreBasis(f).label):null);
  }
  function seasonHistory(f) {
    const groups=W.groups(book(),'spread').filter(g=>g.chosen.gardenId===f.garden.id && new Date(g.chosen.at).getFullYear()===f.year);
    const first=new Date(f.year,0,1), monday=new Date(first);
    monday.setDate(first.getDate()-(first.getDay()+6)%7);
    const weeks=[];
    for(let date=new Date(monday);date.getFullYear()<=f.year;date.setDate(date.getDate()+7)) weeks.push({date:new Date(date),lb:0,known:true,count:0});
    // field applications, and the injector's feed as it is counted: the tank mixes, or the logged waterings in their place
    const entries=[...groups.map(group=>({at:group.chosen.at,n:group.unsettled.length?null:W.nutrientTotals(group.chosen.items).n})),
      ...f.feed.rows.map(row=>({at:row.at,n:row.n}))];
    for(const entry of entries) {
      const day=local(new Date(entry.at)).slice(0,10);
      const week=weeks.findLast(w=>local(w.date).slice(0,10)<=day);
      if(!week) continue;
      week.count++;
      if(entry.n==null) week.known=false; else week.lb+=entry.n;
    }
    const peak=Math.max(0,...weeks.filter(w=>w.known).map(w=>w.lb));
    return h('figure.wf-season-chart',h('figcaption','Nitrogen applied by week · '+f.year),
      h('div.wf-columns',{'aria-hidden':'true'},weeks.map(w=>h('i',{className:w.count&&!w.known?'unknown':'',
        style:{height:w.count&&!w.known?'4px':(peak>0?100*w.lb/peak:0)+'%'}}))),
      h('div.wf-year-axis',h('span','Jan'),h('span','Apr'),h('span','Jul'),h('span','Oct'),h('span','Dec')),
      weeks.some(w=>!w.known)?note('Hatched marker · amount unconfirmed'):null,
      entries.length?h('details.wf-more',h('summary','Weekly amounts'),weeks.filter(w=>w.count).map(w=>note('Week of '+UI.day(w.date)+' · '+(w.known?num(w.lb,2)+' lb N':'Unconfirmed')))):note('No fertilizer recorded this season.'));
  }
  function seasonBoard(g) {
    const f=seasonFigures(g.id), area=f.target?.basis==='floor'?f.floor:f.areaBeds;
    return board(g.name,f.year,nitrogen(f),seasonHistory(f),f.target || f.applied || f.injected || f.mixed ? nutrientTable(f,f.target&&area>0?W.targetPounds(area,f.target):null):null,wateringRates(f),bedLedger(g.id),
      f.mixed?[feedNote(f),h('details.wf-section',h('summary','Recent mixes'),
        W.groups(book(),'refill').filter(x=>x.chosen.gardenId===g.id && new Date(x.chosen.at).getFullYear()===f.year).reverse().map(x=>history(x)))]:null,
      line(button('Edit season targets',()=>openGarden(g.id,{show:'goals'}),'wf-targets'),button('Spread fertilizer',()=>openShelf({mode:'spread',garden:g.id}),'wf-spread'),shelfKey()));
  }
  function fertilityOverview(list, configured) {
    const ready=list.filter(g=>configured.has(g.id)), waiting=list.filter(g=>!configured.has(g.id));
    const b=book(), mixes=W.groups(b,'refill').filter(shownGroup), spreads=W.groups(b,'spread').filter(shownGroup);
    const runs=W.groups(b,'run').filter(g=>shownGroup(g) && g.reports.some(r=>r.feed && r.feed.mode!=='plain'));
    const reviews=[...mixes,...spreads,...runs].filter(x=>x.unsettled.length || x.overlap);
    const reviewFor=g=>reviews.filter(x=>x.chosen.gardenId===g.id);
    const reviewButtons=list=>h('div.wf-jobs',list.map(x=>button('Review '+x.chosen.label,()=>reconcile(x,x.chosen.kind),'wf-review')));
    const shared=reviews.filter(x=>!x.chosen.gardenId);   // a Dosatron two gardens share counts its refills to neither
    const figures=new Map(ready.map(g=>[g.id,seasonFigures(g.id)]));
    const attention=ready.filter(g=>reviewFor(g).length);
    const quiet=ready.filter(g=>!attention.includes(g));
    const work=g=>h('article.wf-summary-row',gardenLink(g,'Application records need review'),nitrogen(figures.get(g.id)),reviewButtons(reviewFor(g)));
    function settled(g) {
      const last=mixes.filter(r=>r.chosen.gardenId===g.id).at(-1);
      return h('div.wf-quiet-row',gardenLink(g,last?'Last refill '+when(last.chosen.at):null),nitrogen(figures.get(g.id)),button('View garden',()=>selectGarden(g.id),'wf-select-garden'));
    }
    const recorded=quiet.filter(g=>figures.get(g.id).injected || [...mixes,...spreads].some(r=>r.chosen.gardenId===g.id));
    const unrecorded=quiet.filter(g=>!recorded.includes(g));
    return [reviews.length?board('Needs attention',reviews.length+' to review',attention.map(work),shared.length?h('article.wf-summary-row',h('strong','Shared by several gardens'),reviewButtons(shared)):null):null,
      recorded.length?board('Fed this season',countOf(recorded.length,'garden'),recorded.map(settled)):null,
      unrecorded.length||waiting.length?board('Your gardens',unrecorded.length+' awaiting records · '+waiting.length+' not set up',
        unrecorded.map(g=>h('div.wf-quiet-row',gardenLink(g),note('No applications or refills recorded'),button('View garden',()=>selectGarden(g.id),'wf-select-garden'))),setupRows(waiting,false)):null];
  }
  function timeLabel(date) { return date.toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'}); }
  function todayRuns(all,groups,zones) {
    const nowDate=new Date(), start=new Date(nowDate), end=new Date(nowDate);
    start.setHours(0,0,0,0); end.setHours(24,0,0,0);
    const from=new Date(start), to=new Date(start);from.setHours(5);to.setHours(19);
    const events=groups.map(group=>{
      const r=group.chosen, at=new Date(r.at), finish=new Date(+at+(group.workConflict?0:group.elapsed || 0)*60000);
      return {group,r,at,finish};
    }).filter(e=>e.at<end && (e.finish>start || e.at>=start));
    const lo=Math.min(+from,...events.map(e=>Math.max(+start,+e.at)));
    const hi=Math.max(+to,...events.map(e=>Math.min(+end,+e.finish)));
    const pos=t=>Math.max(0,Math.min(100,(t-lo)/(hi-lo)*100));
    const printed=(e)=>e.r.label+' · '+(e.at<start?UI.day(e.at)+' ':'')+timeLabel(e.at)+' · '+(e.group.workConflict?'Under review':e.r.status+' · '+duration(e.group.elapsed ?? e.r.elapsed));
    const axis=h('div.wf-time-axis',Array.from({length:5},(_,i)=>h('span',timeLabel(new Date(lo+(hi-lo)*i/4)))));
    const list=all.filter(g=>zones.some(z=>z.gardenId===g.id)||events.some(e=>e.r.gardenId===g.id));
    const openRun=e=>reconcile(e.group,'run');
    function lane(g) {
      const own=events.filter(e=>e.r.gardenId===g.id).sort((a,b)=>a.at-b.at);
      const tracks=[];
      for(const event of own) {
        let track=tracks.find(t=>+t.at(-1).finish+120000<+event.at);
        if(!track) {track=[]; tracks.push(track);}
        track.push(event);
      }
      if(!tracks.length) tracks.push([]);
      return h('div.wf-lane',h('button.wf-lane-name',{type:'button',onclick:()=>selectGarden(g.id)},g.name),
        h('div.wf-lane-plot',tracks.map(track=>h('div.wf-time-track',track.map(e=>h('button.wf-run-block',{type:'button',dataset:{status:e.group.workConflict?'review':e.r.status},
          style:{left:'min(calc(100% - 8px), '+pos(+e.at)+'%)',width:(pos(+e.finish)-pos(+e.at))+'%'},title:printed(e),'aria-label':printed(e),
          onclick:()=>openRun(e)})))),
          +nowDate>=lo&&+nowDate<=hi?h('i.wf-now',{title:'Now · '+timeLabel(nowDate),'aria-hidden':'true',style:{left:pos(+nowDate)+'%'}}):null));
    }
    const completed=events.filter(e=>!e.group.workConflict&&e.r.status==='Completed').length;
    return board('Today',UI.dayLong(nowDate),h('div.wf-day-lead',h('strong',events.length?completed+' completed':'No runs recorded today'),
      events.length?note(events.length+' recorded · select a run for its details'):note('Runs appear here when you record them.')),
      h('div.wf-schedule',h('div.wf-axis-wrap',h('span','Garden'),axis),list.map(lane)),
      events.length?h('div.wf-legend',Array.from(new Set(events.map(e=>e.group.workConflict?'Under review':e.r.status))).map(status=>h('span',h('i',{dataset:{status},'aria-hidden':'true'}),status))):null,
      events.length?h('details.wf-more',h('summary','Run list · '+events.length),events.map(e=>button(gardenName(e.r.gardenId)+' · '+printed(e),()=>openRun(e),'wf-open-run'))):null);
  }

  // ── irrigation controllers (Hunter Hydrawise), through the plan sync service: js/hydrawise.js has the rules ──
  // Shown on a device that is on Cloud sync, once the service has a Hydrawise key. The page never holds the key and never asks
  // Hydrawise itself. A station is started only from a sheet that says which station and for how long.
  const H = root.LRFHydrawise;
  const hw = { status: null, runs: [], error: '', at: 0, busy: false, sending: false, timer: null, off: false, serviceKey: '', year: 0, gen: 0 };
  root.LRFWaterReads = { week: () => root.LRFZoneReads.week(hw.status) };   // for a look-up
  const hwService = root.LRFService.service, hwServiceKey = root.LRFService.signIn;
  function hwResetIfChanged() {
    const key = hwServiceKey();
    const year = App.planYear();
    if (key === hw.serviceKey && year === hw.year) return false;
    clearTimeout(hw.timer);
    hw.timer = null;
    hw.gen += 1;
    hw.busy = false;
    hw.status = null;
    hw.runs = [];
    hw.error = '';
    hw.at = 0;
    hw.off = false;
    hw.serviceKey = key;
    hw.year = year;
    return true;
  }
  const hwAsk = (path, body) => root.LRFService.ask(path, { body });
  const onMap = () => App.state.view === 'map' && root.LRFMapPage.ask() === 'water';
  const hwShown = () => App.state.ready && (['fields', 'equipment', 'autopilot'].includes(App.state.view) || onMap() || (App.state.view === 'water' && (lens === 'This week' || lens === 'Irrigation')));
  /** Read the controllers and their runs, at most twice a minute; again each minute while This week, Irrigation, Fields, Equipment, Autopilot or the Map's Water is on screen. */
  async function hwLoad(force) {
    clearTimeout(hw.timer);
    hw.timer = null;
    const changed = hwResetIfChanged();
    if (!hwService() || hw.off) {
      hw.status = null;
      return;
    }
    if (!force && !hwShown()) return;
    const again = () => {
      if (hwShown() && !hw.off) hw.timer = setTimeout(() => hwLoad(), 60000);
    };
    if (!hw.busy && (force || changed || !hw.at || Date.now() - hw.at > 30000)) {
      const gen = hw.gen;
      hw.busy = true;
      try {
        const status = await hwAsk('/hw/status');
        const runs = status.configured ? (await hwAsk('/hw/runs?since=' + encodeURIComponent(new Date(App.planYear(), 0, 1).toISOString()))).runs : [];
        if (hw.gen !== gen) return;
        Object.assign(hw, { status, runs: Array.isArray(runs) ? runs : [], error: '' });
        root.LRFWaterWeekView.settle(status, hw.runs);
        root.LRFPanels.drawLoose();   // a leak or a zone off is counted in the bar
      } catch (ex) {
        if (hw.gen !== gen) return;
        if (ex.status === 404) hw.off = true;   // a sync service from before the controllers: it is not asked again in this visit
        else hw.error = ex.message;
      } finally {
        if (hw.gen === gen) {
          hw.busy = false;
          hw.at = Date.now();
        }
      }
      if (hw.gen !== gen) return;
      again();
      if (hwShown()) ({ water: render, fields: root.LRFFieldsView.draw, equipment: root.LRFEquipmentView.draw, autopilot: root.LRFAutopilotPage.draw, map: root.LRFMapPage.careNow })[App.state.view]();
    } else if (!hw.busy) {
      again();
    }
  }
  /** Send a command from a sheet: its answer is said in the sheet, and the sheet closes only when the controller took it. */
  function hwSend(body, said, status, extraBtns = []) {
    if (hw.sending) return false;
    hw.sending = true;
    const myDlg = activeDialog;
    const btns = [...(myDlg ? myDlg.querySelectorAll('button[type="submit"]') : []), ...extraBtns];
    for (const b of btns) b.disabled = true;
    status.textContent = 'Sending…';
    status.hidden = false;
    hwAsk('/hw/command', body).then(() => {
      if (activeDialog === myDlg) close();
      UI.toast(said);
      setTimeout(() => hwLoad(true), 4000);
    }, ex => {
      status.textContent = ex.message;
      status.hidden = false;
    }).finally(() => {
      hw.sending = false;
      for (const b of btns) b.disabled = false;
    });
    return false;
  }
  const hwName = row => 'Station ' + row.station.relay + (row.station.name ? ' · ' + row.station.name : '');
  const hwMinutes = seconds => num(Math.max(1, Math.round(seconds / 60))) + ' min';
  function hwState(station) {
    const now = H.state(station);
    return now.word === 'Running' ? h('strong', { dataset: { hook: 'wf-hw-running' } }, 'Running · ' + hwMinutes(now.seconds) + ' left') :
      now.word === 'Next' ? 'Next ' + when(now.at) + ' · ' + hwMinutes(now.seconds) : 'No run scheduled';
  }
  function hwStart(row) {
    const last = row.zone && W.groups(book(), 'run').filter(g => g.chosen.zoneId === row.zone.id).at(-1)?.chosen;
    const minutes = field('Minutes to run', last?.planned || last?.elapsed || 10, 'number'), result = h('p.wf-result', { role: 'status' }), status = h('p.wf-error', { role: 'alert', hidden: true });
    const refresh = () => { try { const body = H.command('run', row.controller, row.station, minutes.get()); result.textContent = 'Waters until ' + timeLabel(new Date(Date.now() + body.seconds * 1000)) + ', then stops by itself.'; } catch (ex) { result.textContent = ex.message; } };
    minutes.control.addEventListener('input', refresh); refresh();
    sheet(['Start watering · ', row.zone ? row.zone.name : hwName(row)], [note(row.controller.name + ' · ' + hwName(row) + (row.zone ? ' · ' + gardenName(row.zone.gardenId) : '')),
      note('This opens the valve now. The watering is offered for your records when it ends.'), minutes.el, result, status], 'Start watering',
      () => hwSend(H.command('run', row.controller, row.station, minutes.get()), 'Watering started · ' + (row.zone ? row.zone.name : hwName(row)), status), 'wf-work-sheet');
  }
  function hwStop(row, all) {
    hwAsk('/hw/command', H.command(all ? 'stopall' : 'stop', row.controller, all ? null : row.station)).then(() => { UI.toast(all ? 'All stations stopped · ' + row.controller.name : 'Watering stopped · ' + (row.zone ? row.zone.name : hwName(row))); setTimeout(() => hwLoad(true), 4000); }, ex => UI.toast(ex.message));
  }
  const hwRunLine = x => line(h('b', x.zone ? gardenName(x.zone.gardenId) + ' · ' + x.zone.name : x.run.cn + ' · station ' + x.run.relay), when(x.run.start), num(H.minutes(x.run.seconds), 1) + ' min',
    x.run.by === 'planner' ? 'Started from the planner' : x.run.by === 'schedule' ? 'Scheduled run' : 'Started at the controller');
  function hwRuns(found) {
    sheet('Controller runs', [note('Runs the controllers made that are not in your records. Each is added as a watering of its zone, with the controller as its source. One within five minutes of a watering you recorded joins it as a second report.'),
      found.ready.map(hwRunLine),
      found.unlinked.length ? h('details.wf-section', h('summary', countOf(found.unlinked.length, 'run') + ' on stations that are no planner zone'), note('Set up a zone for the station, then add them.'), found.unlinked.map(hwRunLine)) : null,
      found.unseen.length ? h('details.wf-section', h('summary', countOf(found.unseen.length, 'start') + ' never seen running'), note('Started from the planner, but the controller did not show them running. They are not offered as water applied.'), found.unseen.map(hwRunLine)) : null],
      found.ready.length ? 'Add ' + countOf(found.ready.length, 'watering') : 'Done', found.ready.length ? () => {
        const b = book(), fresh = H.pending(b, rows('zones'), found.ready.map(x => x.run)).ready;
        if (!fresh.length) return true;
        const { book: next, added, undo } = H.add(b, fresh, G.clockRun(App.state.engine, b));
        return save(next, countOf(added.length, 'controller run') + ' added', undo);
      } : null, 'wf-wide');
  }
  /** The controllers as last read: each station, the zone it is, what it is doing, and the two things to do with it. */
  /** A button that works a controller, its hook written out where it is made (tests/hooks_test.cjs reads them): 44 high on a phone, where it is pressed with a thumb (css: .wf-hw-btn). */
  const hwButton = (text, act, { hook }, primary) => { const b = button(text, act, hook, primary); b.classList.add('wf-hw-btn'); return b; };
  function hwBoard(garden) {
    if (!hwService() || hw.off) return null;
    if (!hw.status) return hw.error ? board('Controllers', 'Hydrawise', note(hw.error), button('Read again', () => hwLoad(true), 'wf-hw-refresh')) : null;
    if (!hw.status.configured) return null;
    const zones = rows('zones'), status = H.seen(hw.status, zones, shownRow), mine = x => !garden || x.zone?.gardenId === garden.id || (x.clash || []).some(z => z.gardenId === garden.id);
    const all = H.stations(status, zones).filter(mine), found = H.pending(book(), zones, H.seenRuns(hw.runs, zones, shownRow));
    for (const key of Object.keys(found)) found[key] = found[key].filter(x => !garden || x.zone?.gardenId === garden.id);
    if (garden && !all.length) return null;
    const waiting = found.ready.length + found.unlinked.length;
    return h('section.wf-board', { dataset: { hook: 'wf-hw' } }, h('header.wf-board-head', h('h3', 'Controllers'), h('span', 'Hydrawise · read ' + timeLabel(new Date(hw.at)))),
      hw.error || hw.status.note ? note(hw.error || hw.status.note) : null,
      waiting ? line(h('strong', { dataset: { hook: 'wf-hw-waiting' } }, countOf(waiting, 'controller run') + ' not in your records'), hwButton('Review and add', () => hwRuns(found), { hook: 'wf-hw-runs' }, true)) : null,
      (status.controllers || []).filter(c => all.some(x => x.controller.id === c.id)).map(c => {
        const own = all.filter(x => x.controller.id === c.id);
        return h('div.wf-entry', line(h('strong', c.name), countOf(own.length, 'station'), own.some(x => x.station.running) ? hwButton('Stop all', () => hwStop(own[0], true), { hook: 'wf-hw-stopall' }) : null), c.leftOut ? h('p.wf-note', { dataset: { hook: 'wf-hw-left-out' } }, H.alsoReaches(c.leftOut)) : null,
          own.map(x => h('div.wf-line', { dataset: { hook: 'wf-hw-station' } }, h('b', hwName(x)), x.clash ? h('strong', { dataset: { hook: 'wf-hw-clash' } }, 'Two zones name it') : h('span', x.zone ? gardenName(x.zone.gardenId) + ' · ' + x.zone.name : 'Not a planner zone'), h('span', hwState(x.station)),
            x.station.running ? hwButton('Stop', () => hwStop(x), { hook: 'wf-hw-stop' }) : hwButton('Start…', () => hwStart(x), { hook: 'wf-hw-start' }), hwButton('Set up its zone', () => setUpStation(x.controller.name, x.station.relay, x, garden?.id), { hook: 'wf-hw-station-open' }))));
      }), line(hwButton('Read again', () => hwLoad(true), { hook: 'wf-hw-refresh' })));
  }
  /** On a zone's own row in its garden: what its station is doing, and Start or Stop. */
  function hwZone(zone) {
    const at = hw.status?.configured ? H.stationOf(hw.status, zone, rows('zones')) : null;
    if (!at) return [];
    const row = { ...at, zone };
    return [h('span', hwState(at.station)), at.station.running ? hwButton('Stop', () => hwStop(row), { hook: 'wf-hw-stop' }) : hwButton('Start…', () => hwStart(row), { hook: 'wf-hw-start' })];
  }


  const FULL_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  function plainFullDate(iso) {
    const clean = LT.validDate(iso);
    if (!clean) {
      return typeof iso === 'string' && iso.trim() ? iso.trim() : 'No date';
    }
    const y = Number(clean.slice(0, 4));
    const m = Number(clean.slice(5, 7));
    const d = Number(clean.slice(8, 10));
    return FULL_MONTHS[m - 1] + ' ' + d + ', ' + y;
  }
  function formatReading(item) {
    const analyte = String(item?.analyte || '').trim();
    const val = String(item?.value == null ? '' : item.value).trim();
    const unit = String(item?.unit || '').trim();
    const method = String(item?.method || '').trim();
    const amount = [val, unit].filter(Boolean).join(' ');
    const base = /^ph$/i.test(analyte) && !unit ? 'pH ' + val : analyte + ' ' + amount;
    return method ? base + ' (' + method + ')' : base;
  }
  function formatLabFigures(r) {
    if (Array.isArray(r?.readings) && r.readings.length) {
      return r.readings.map(formatReading).join(' · ');
    }
    const parts = [];
    if (r?.solubleSalts != null) {
      parts.push(num(r.solubleSalts, 2) + ' mmhos/cm salts');
    }
    if (r?.nitrate != null) {
      parts.push(num(r.nitrate, 0) + ' ppm nitrate-N');
    }
    if (r?.ammonium != null) {
      parts.push(num(r.ammonium, 0) + ' ppm ammonium-N');
    }
    if (r?.ph != null) {
      parts.push('pH ' + num(r.ph, 2));
    }
    if (r?.organicMatter != null) {
      parts.push(num(r.organicMatter, 1) + '% OM');
    }
    return parts.join(' · ') || 'No readings entered';
  }
  function testTitle(t) {
    if (typeof t?.sampleName === 'string' && t.sampleName.trim()) {
      return t.sampleName.trim();
    }
    const kindWord = LT.KINDS[t?.kind] || t?.kind || 'Lab';
    const source = [t?.lab, t?.reportId ? '#' + t.reportId : ''].filter(Boolean).join(' ');
    if (source) {
      return kindWord + ' · ' + source;
    }
    if (t?.gardenId) {
      return gardenName(t.gardenId) + ' · ' + kindWord;
    }
    return kindWord + ' test';
  }
  function houseBaselineLine(g) {
    const b = book();
    const summary = W.houseLabSummary(b, g.id, App.state.plan, { asOf: local().slice(0, 10) });
    if (!summary.reports.length) {
      return null;
    }
    const latestDate = plainFullDate(summary.latest.date);
    const baseDate = summary.baseline ? plainFullDate(summary.baseline.date) : 'No date';
    const baseText = summary.baseline && summary.latest && summary.latest.id !== summary.baseline.id
      ? 'Latest (' + latestDate + '): ' + formatLabFigures(summary.latest) + ' · Baseline (' + baseDate + '): ' + formatLabFigures(summary.baseline)
      : summary.baseline
        ? 'Baseline (' + baseDate + '): ' + formatLabFigures(summary.baseline)
        : 'Latest (' + latestDate + '): ' + formatLabFigures(summary.latest);
    const statusText = summary.checkDue ? 'Check due' : (summary.status || 'Recorded');
    const duePart = summary.dueOn ? ' · due again ' + plainFullDate(summary.dueOn) : '';
    return h('div.wf-line', { dataset: { hook: 'wf-house-baseline', gardenId: g.id } },
      h('strong', statusText),
      h('span.wf-note', baseText + duePart),
      h('button.btn.small', {
        type: 'button',
        dataset: { hook: 'wf-tests' },
        onclick: () => openTests(g.id),
      }, 'Open its tests'));
  }
  /** Each garden's newest test, whether its house's baseline is due again, and the way to its tests. */
  function testsBoard(garden) {
    const b = book(), asOf = local().slice(0, 10), all = LT.all(b).filter(shownRow), here = garden ? [garden] : gardens();
    const known = new Set(gardens().map(g => g.id)), former = [...new Set(all.map(t => t.gardenId).filter(id => id && !known.has(id)))];
    const row = (id, name) => {
      const own = all.filter(t => t.gardenId === id), newest = own.filter(t => LT.validDate(t.date)).sort((x, y) => y.date.localeCompare(x.date))[0] || own[0], summary = known.has(id) ? W.houseLabSummary(b, id, App.state.plan, { asOf }) : {};
      const due = summary.dueOn ? (summary.checkDue ? 'Its baseline was due again ' : 'Baseline due again ') + plainFullDate(summary.dueOn) : '';
      return h('div.wf-summary-row', { dataset: { hook: 'wf-tests-row', gardenId: id } }, h('div', h('strong', name), note([countOf(own.length, 'lab test'), newest ? 'the last ' + plainFullDate(newest.date) : '', due].filter(Boolean).join(' · '))),
        h('button.btn.small', { type: 'button', dataset: { hook: 'wf-tests' }, onclick: () => openTests(id) }, own.length ? 'Open its tests' : 'Add a test'));
    };
    const rows = [...here.filter(g => garden || all.some(t => t.gardenId === g.id)).map(g => row(g.id, g.name)), ...(garden ? [] : [...(all.some(t => !t.gardenId) ? [row('', 'The whole farm')] : []), ...former.map(id => row(id, gardenName(id)))])];
    return board('Tests', countOf(garden ? all.filter(t => t.gardenId === garden.id).length : all.length, 'lab test'), rows.length ? rows : note('No tests yet. A lab report’s own low and high say what is short, and how much to feed.'),
      garden ? null : line(button('Add a test', () => (here.length === 1 ? openTests(here[0].id, { add: 'lab' }) : openTests('', { add: 'lab' })), 'wf-test-add')));
  }
  function adviceBoard(garden) {
    if (!on()) return null;
    const A = root.LRFAdviceLog;
    const opts = { gardenId: garden ? garden.id : '', year: App.planYear() };
    const list = A.weeks(book(), opts).filter(shownRow);
    const sums = { weeks: list.length, advised: list.reduce((n, w) => n + w.advised, 0), right: list.reduce((n, w) => n + w.verdicts.right, 0) };
    const verdictWord = { right: 'right', short: 'short', over: 'over', unread: 'no reading' };
    const dayLine = d => {
      const parts = [];
      if (d.advised) parts.push('Advised ' + num(d.advised.minutes, 0) + ' min' + (d.advised.light ? ' on a ' + d.advised.light + ' day' : ''));
      if (d.ran) parts.push(num(d.ran.minutes, 0) + ' run');
      if (d.after) parts.push((verdictWord[d.after.verdict] || d.after.verdict || 'no reading') + (d.after.note ? ': ' + d.after.note : ''));
      return parts.join(' · ');
    };
    const rows = list.map(w => {
      const days = w.days.filter(d => d.advised || d.ran || d.after);
      const tripped = w.tripped.map(A.linkName);
      return h('div.wf-line', { dataset: { hook: 'wf-advice-week', week: w.week, gardenId: w.gardenId } },
        h('strong', 'Week ' + Number(w.week.split('-W')[1]) + ' · ' + gardenName(w.gardenId)),
        days.map(d => h('span', { dataset: { hook: 'wf-advice-day' } }, UI.day(new Date(d.day + 'T12:00:00')) + ' · ' + dayLine(d))),
        tripped.length ? h('span.wf-note', { dataset: { hook: 'wf-advice-links' } }, 'Links that tripped: ' + tripped.join(', ')) : (!days.length ? h('span.wf-note', 'Links checked, none tripped') : null));
    });
    const meta = sums.weeks ? countOf(sums.weeks, 'week') + (sums.advised ? ' · right ' + sums.right + ' of ' + sums.advised + ' advised' : '') : null;
    return h('section.wf-board', { dataset: { hook: 'wf-advice-record' } },
      h('header.wf-board-head', h('h3', 'Advice kept'), meta ? h('span', meta) : null),
      rows.length ? rows : note('Nothing kept yet. Each week the watering advice, the minutes run and what the probes showed after are kept here for the season.'));
  }

  const safeText = x => (typeof x === 'string' ? x : '');
  const FERTILITY_STATUS_CLS = {
    'In range': 'good',
    'Above target': 'bad',
    'Below target': 'warn',
    'Check due': 'due',
    'No target': 'none',
    'Baseline': 'base'
  };
  function fertilityStatusBadge(status, plantingId) {
    const cls = FERTILITY_STATUS_CLS[status] || 'none';
    return h('span.wf-fertility-status.' + cls, { dataset: { hook: 'wf-planting-status', plantingId, status } }, status);
  }
  function fertilityChart(res, planting) {
    const target = res.target;
    const checks = res.checks || [];
    const series = (res.probe && res.probe.series) || [];
    const ecVals = [];
    if (target) {
      ecVals.push(target.rootMin, target.rootMax);
    }
    for (const c of checks) {
      if (Number.isFinite(c.ec)) {
        ecVals.push(c.ec);
      }
    }
    for (const pt of series) {
      if (Number.isFinite(pt.ec)) {
        ecVals.push(pt.ec);
      }
    }
    const W_BOX = 220;
    const H_BOX = 48;
    const PAD_X = 10;
    const PAD_Y = 6;
    const rawMin = ecVals.length ? Math.min(...ecVals) : 0;
    const rawMax = ecVals.length ? Math.max(...ecVals) : 4.5;
    const yMin = Math.max(0, Math.floor((rawMin - 0.4) * 2) / 2);
    const yMax = Math.max(yMin + 1.0, Math.ceil((rawMax + 0.4) * 2) / 2);
    const yOf = val => PAD_Y + ((yMax - val) / (yMax - yMin)) * (H_BOX - PAD_Y * 2);
    const stamps = [];
    for (const c of checks) {
      const ms = Date.parse(safeText(c.date) + 'T12:00:00Z');
      if (Number.isFinite(ms)) {
        stamps.push(ms);
      }
    }
    for (const pt of series) {
      if (Number.isFinite(pt.ms)) {
        stamps.push(pt.ms);
      }
    }
    const minMs = stamps.length ? Math.min(...stamps) : 0;
    const maxMs = stamps.length ? Math.max(...stamps) : 1;
    const spanMs = maxMs - minMs;
    const xOf = (ms, idx, count) => {
      if (!Number.isFinite(ms) || spanMs <= 0) {
        return count <= 1 ? W_BOX / 2 : PAD_X + (idx / Math.max(1, count - 1)) * (W_BOX - PAD_X * 2);
      }
      return PAD_X + ((ms - minMs) / spanMs) * (W_BOX - PAD_X * 2);
    };
    const nodes = [];
    const chartTitle = App.cropLabel(planting) + ' EC ' + res.status;
    nodes.push(s('title', chartTitle));
    nodes.push(s('line.wf-chart-axis', { x1: PAD_X, y1: H_BOX - PAD_Y, x2: W_BOX - PAD_X, y2: H_BOX - PAD_Y }));
    if (target) {
      const yTop = yOf(target.rootMax);
      const yBot = yOf(target.rootMin);
      nodes.push(s('rect.wf-target-band', {
        x: PAD_X,
        y: yTop,
        width: W_BOX - PAD_X * 2,
        height: Math.max(2, yBot - yTop),
        dataset: { hook: 'wf-target-band', plantingId: planting.id }
      }));
    }
    if (series.length) {
      const pts = series.map((pt, i) => [xOf(pt.ms, i, series.length), yOf(pt.ec)]);
      let d = '';
      if (pts.length === 1) {
        d = 'M ' + (pts[0][0] - 8).toFixed(1) + ' ' + pts[0][1].toFixed(1) + ' L ' + (pts[0][0] + 8).toFixed(1) + ' ' + pts[0][1].toFixed(1);
      } else {
        d = pts.map(([x, y], idx) => (idx === 0 ? 'M ' : 'L ') + x.toFixed(1) + ' ' + y.toFixed(1)).join(' ');
      }
      const probeCls = res.probe && res.probe.faint ? 'faint' : 'solid';
      nodes.push(s('path.wf-probe-line.' + probeCls, {
        d,
        dataset: {
          hook: 'wf-probe-line',
          plantingId: planting.id,
          state: probeCls,
          matched: String(res.probe ? res.probe.matchedCount : 0)
        }
      }));
    }
    for (let i = 0; i < checks.length; i++) {
      const c = checks[i];
      if (!Number.isFinite(c.ec)) {
        continue;
      }
      const ms = Date.parse(safeText(c.date) + 'T12:00:00Z');
      const cx = xOf(ms, i, checks.length);
      const cy = yOf(c.ec);
      const isJudge = Boolean(target && c.method === target.judgedBy);
      const cls = isJudge ? 'judge' : 'other';
      nodes.push(s('circle.wf-check-dot.' + cls, {
        cx: cx.toFixed(1),
        cy: cy.toFixed(1),
        r: isJudge ? '4' : '3',
        dataset: { hook: 'wf-check-dot', plantingId: planting.id, checkId: safeText(c.id), method: safeText(c.method) }
      }, s('title', safeText(c.date) + ' · ' + (W.FERTILITY_METHOD_LABELS[c.method] || safeText(c.method)) + ' · ' + num(c.ec, 2) + ' mS/cm')));
    }
    const svgEl = s('svg.wf-fertility-svg', {
      viewBox: '0 0 ' + W_BOX + ' ' + H_BOX,
      role: 'img',
      'aria-label': chartTitle,
      dataset: { hook: 'wf-fertility-chart', plantingId: planting.id }
    }, nodes);
    const captionParts = [];
    if (res.latestCheck) {
      captionParts.push(num(res.latestCheck.ec, 2) + ' mS/cm · ' + (W.FERTILITY_METHOD_LABELS[res.latestCheck.method] || safeText(res.latestCheck.method)) + ' · ' + safeText(res.latestCheck.date));
    } else if (checks.length) {
      captionParts.push(countOf(checks.length, 'check') + ' (other method)');
    } else {
      captionParts.push('No grower checks yet');
    }
    if (series.length) {
      const probe = res.probe || {};
      if (probe.calibrated) {
        captionParts.push('Probe solid (' + probe.matchedCount + ' checks matched)');
      } else {
        captionParts.push('Probe faint (' + (probe.matchedCount || 0) + '/3 matched · no probe verdict)');
      }
    }
    return h('figure.wf-fertility-fig', svgEl, h('figcaption.wf-note', captionParts.join(' · ')));
  }
  function plantingFertilityBoard(garden) {
    const plan = App.state.plan;
    const eng = App.state.engine;
    const b = book();
    const asOf = local().slice(0, 10);
    const bedsById = new Map((plan.beds || []).map(x => [x.id, x]));
    const gardensById = new Map((plan.gardens || []).map(x => [x.id, x]));
    const candidates = [];
    for (const p of plan.plantings || []) {
      if (!p || !p.bedId || p.failed || p.workflow?.outcome === 'failed') {
        continue;
      }
      const bed = bedsById.get(p.bedId);
      if (!visibleBed(bed)) {
        continue;
      }
      if (garden && bed.gardenId !== garden.id) {
        continue;
      }
      candidates.push({ p, bed, g: gardensById.get(bed.gardenId) });
    }
    const evaluated = [];
    let hiddenUntargeted = 0;
    for (const item of candidates) {
      const { p, bed, g } = item;
      const covered = Boolean(g && (g.type === 'greenhouse' || g.type === 'tunnel'));
      const container = bed.type === 'CT';
      const tower = eng.isTower(bed);
      const res = W.plantingFertility(b, p, plan, { asOf });
      const hasData = Boolean(res.target || res.checks.length > 0);
      if (garden) {
        evaluated.push({ p, bed, res });
        continue;
      }
      const focused = hasData || (covered && !tower && !container);
      if (focused || fertilityAll) {
        if (focused || covered || container) {
          evaluated.push({ p, bed, res });
        }
      } else if (covered || container) {
        hiddenUntargeted++;
      }
    }
    evaluated.sort((a, c) => {
      const ga = a.bed ? gardenName(a.bed.gardenId) : '';
      const gb = c.bed ? gardenName(c.bed.gardenId) : '';
      return ga.localeCompare(gb) || String(a.bed?.bed || '').localeCompare(String(c.bed?.bed || ''), undefined, { numeric: true }) || String(a.p.date || '').localeCompare(String(c.p.date || '')) || App.cropLabel(a.p).localeCompare(App.cropLabel(c.p));
    });
    const scopeToggle = !garden && (hiddenUntargeted > 0 || fertilityAll)
      ? h('button.btn.small', { type: 'button', dataset: { hook: 'wf-fertility-scope' }, onclick: () => { fertilityAll = !fertilityAll; render(); } }, fertilityAll ? 'Focused view' : 'Show all (+' + hiddenUntargeted + ')')
      : null;
    if (!evaluated.length) {
      return h('section.wf-board', { dataset: { hook: 'wf-planting-fertility' } },
        h('header.wf-board-head', h('h3', 'Planting fertility'), h('span', '0 plantings'), scopeToggle),
        note('No plantings found in this area. Choose a garden or add plantings on the Map.'));
    }
    const heads = garden
      ? ['Crop and bed', 'Target (mS/cm)', 'Trend and checks', 'Status', 'Checks']
      : ['Garden', 'Crop and bed', 'Target (mS/cm)', 'Trend and checks', 'Status', 'Checks'];
    const bodyRows = evaluated.map(({ p, bed, res }) => {
      const targetText = res.target
        ? num(res.target.rootMin, 1) + ' to ' + num(res.target.rootMax, 1) + ' · ' + (W.FERTILITY_METHOD_LABELS[res.target.judgedBy] || safeText(res.target.judgedBy))
        : 'No target';
      const source = D.sourceOf(b, bed);
      const feedLine = !source ? '' : source.dosatron ? source.dosatron.name + (source.dosatron.ec != null ? ' · ' + num(source.dosatron.ec, 2) + ' mS/cm' : '') : 'Plain water';
      const targetSub = res.target && res.target.feedMin != null && res.target.feedMax != null
        ? 'Feed ' + num(res.target.feedMin, 1) + ' to ' + num(res.target.feedMax, 1) + ' mS/cm'
        : '';
      const targetCell = h('td', h('div', targetText), targetSub ? h('small.wf-note', targetSub) : null, feedLine ? h('small.wf-note', feedLine) : null);
      const cropCell = h('th', { scope: 'row' },
        h('div', App.cropLabel(p)),
        h('small.wf-note', (bed ? bedShort(bed) : '') + (p.date ? ' · ' + UI.plainDays(p.date) : '')));
      const existingKey = !res.target ? W.cropTargetKey(b, p, plan) : '';
      const actionCell = h('td', h('div.wf-fertility-actions',
        h('button.btn.small', { type: 'button', dataset: { hook: 'wf-add-check', plantingId: p.id }, onclick: () => openTests(bed.gardenId, { add: res.target?.judgedBy === 'lab' ? 'lab' : 'own', planting: p.id, method: res.target?.judgedBy === 'lab' ? '' : res.target?.judgedBy }) }, 'Add check'),
        res.checks.length ? h('button.btn.small', { type: 'button', dataset: { hook: 'wf-list-checks', plantingId: p.id }, onclick: () => openTests(bed.gardenId, { test: String(res.checks.at(-1).labId || res.checks.at(-1).id) }) }, 'Checks (' + res.checks.length + ')') : null,
        !res.target ? h('button.btn.small', { type: 'button', dataset: { hook: 'wf-set-crop-target', plantingId: p.id, cropId: safeText(p.cropId) }, onclick: () => openTests(bed.gardenId, { range: { key: existingKey, cropId: safeText(p.cropId), set: true } }) }, 'Set target') : null));
      const hasPlot = Boolean(res.target || res.checks.length || (res.probe && res.probe.series && res.probe.series.length));
      return h('tr', { dataset: { hook: 'wf-fertility-row', plantingId: p.id, cropId: safeText(p.cropId) } },
        garden ? null : h('td', bed ? gardenName(bed.gardenId) : '—'),
        cropCell,
        targetCell,
        h('td', hasPlot ? fertilityChart(res, p) : h('span.wf-note', '—')),
        h('td', fertilityStatusBadge(res.status, p.id)),
        actionCell);
    });
    const dueCount = evaluated.filter(x => x.res.status === 'Check due').length;
    const summaryText = countOf(evaluated.length, 'planting') + (dueCount ? ' · ' + countOf(dueCount, 'check') + ' due' : '');
    return h('section.wf-board', { dataset: { hook: 'wf-planting-fertility' } },
      h('header.wf-board-head', h('h3', 'Planting fertility'), h('div.wf-line', h('span', summaryText), scopeToggle)),
      h('div.wf-table-scroll', h('table.wf-grid-table',
        h('thead', h('tr', heads.map(label => h('th', { scope: 'col' }, UI.units(label))))),
        h('tbody', bodyRows))));
  }
  function cropTargetsBoard() {
    const b = book();
    const list = W.cropTargetsList(b);
    const heads = ['Crop and method', 'Feed (mS/cm)', 'Root zone (mS/cm)', 'Judged by', 'Source', 'Edit'];
    const bodyRows = list.map(t => {
      const feedText = t.none ? '—' : (t.feedMin != null && t.feedMax != null ? num(t.feedMin, 1) + ' to ' + num(t.feedMax, 1) : 'none');
      const rootText = t.none || t.rootMin == null || t.rootMax == null ? 'No target' : num(t.rootMin, 1) + ' to ' + num(t.rootMax, 1);
      const judgeText = t.none ? '—' : (W.FERTILITY_METHOD_LABELS[t.judgedBy] || safeText(t.judgedBy));
      const editBtn = h('button.btn.small', { type: 'button', dataset: { hook: 'wf-edit-target', targetId: safeText(t.id) }, onclick: () => openTests('', { range: { key: t.id, cropId: safeText(t.cropId) } }) }, 'Edit');
      const resetBtn = t.customized ? h('button.btn.small', { type: 'button', dataset: { hook: 'wf-reset-target', targetId: safeText(t.id) }, onclick: () => save(W.resetCropTarget(book(), t.id), 'Crop target restored') }, 'Reset') : null;
      return h('tr', { dataset: { hook: 'wf-target-row', targetId: safeText(t.id) } },
        h('th', { scope: 'row' }, safeText(t.label) || safeText(t.id)),
        h('td', feedText),
        h('td', rootText),
        h('td', judgeText),
        h('td', safeText(t.source) || (t.customized ? 'Custom' : '—')),
        h('td', h('div.wf-fertility-actions', editBtn, resetBtn)));
    });
    return h('section.wf-board', { dataset: { hook: 'wf-crop-targets' } },
      h('header.wf-board-head', h('h3', 'Crop fertility targets'), h('span', countOf(list.length, 'target') + ' · mS/cm')),
      h('div.wf-table-scroll', h('table.wf-grid-table',
        h('thead', h('tr', heads.map(label => h('th', { scope: 'col' }, UI.units(label))))),
        h('tbody', bodyRows))),
      h('div.wf-line', button('Add crop target', () => openTests('', { range: { key: '', cropId: '' } }), 'wf-add-crop-target')));
  }

  /** The page's parts. The records open from the foot of This week, and stand here while one of them is on screen. */
  const pages = () => ['This week', 'Feed', 'Clocks', ...(['Irrigation', 'Fertility'].includes(lens) ? ['Irrigation', 'Fertility'] : [])];
  /** The page's name, what its parts are, and the switch between them. */
  function pageTitle() {
    if (Parts.onPhone()) return h('div.np.np-water-top', Parts.phoneHead('Water', { note: new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' }) }), Parts.phoneTabs('Water page', pages().map(x => [x, x]), lens, x => { lens = x; render(); }));
    const help = UI.help('Water and feed. Records stay in this plan and its copies.', null, [
      ['This week', 'What needs a yes, and every zone’s minutes from now to Sunday. Irrigation and Fertility, the records, open from its foot.'],
      ['Feed', 'What to weigh for each tank and when the next ones run out. Recipes, the ppm chart, the pH tank and the fertilizer on the shelf open from Recipes and stock.'],
      ['Fertility', 'What each garden was fed, field applications, targets and lab tests.'],
      ['Irrigation', 'Watering runs, zone flow rates and soil moisture by day, week or season.'],
      ['Clocks', 'Every zone on your irrigation clocks: whether it ran today, Water, and the next three days. A clock’s own page opens from its name.'],
      ['Turning off', 'Turn off Water and feed on the farm’s page (press the farm’s name). Nothing recorded is deleted.']
    ], { label: 'What the Water page holds' });
    return h('div.wf-title', h('h2', 'Water'), help, switcher('Water page', pages(), lens, x => { lens = x; }));
  }
  /** Feed's tanks (js/tanksview.js), and where its keys lead. */
  function tanksContext() {
    const show = (which, id) => {
      V.open(which, id);
      render();
      document.getElementById('waterView').scrollTop = 0;
    };
    return { tabs: pages().map(x => [x, x]), save, redraw: render, open: page => {
      lens = page;
      render();
    }, recipes: id => show('recipes', id), setup: id => show('setup', id), first: () => {
      V.startFirst();
      render();
    } };
  }
  const BEHIND_FEED = ['recipes', 'setup'];
  /** Which of the Water pages is on screen, and the way to one: 'garden' is what one garden got, 'recipes' and 'setup' stand behind Feed. */
  const pageNow = () => (GV.isOpen() ? 'garden' : lens === 'Feed' && BEHIND_FEED.includes(V.showing()) ? V.showing() : lens);
  function turnTo(page) {
    if (page === 'garden') return;   // opened from its own garden, with what it was asked for
    const behind = BEHIND_FEED.includes(page);
    if (GV.isOpen()) GV.shut();
    V.open(behind ? page : 'feed');
    lens = behind ? 'Feed' : page;
    render();
  }
  /** Behind Feed: a Dosatron's recipe with the fertilizer on the shelf, or its set-up. */
  function dosatronsPage() {
    const head = Parts.onPhone() ? h('div.np.np-water-top', Parts.phoneHead('Recipes and stock')) : pageTitle();
    return [h('header.wf-dashboard-head', h('div', head), V.pages()),
      V.page(),
      line(shelfKey())].filter(Boolean);
  }
  /** What This week shows beside the week itself: the clocks as last read, the leaks and their cards, and where its keys lead. */
  function weekContext() {
    const go = page => {
      lens = page;
      if (page === 'Irrigation' || page === 'Fertility') gardenId = '';
      render();
      document.getElementById('waterView').scrollTop = 0;
    };
    return { status: hw.status, alerts: waterAlerts(), waiting: !!root.LRFClimateView?.reading(), save, redraw: render, open: go,
      record: id => (gardens().length ? writeWatering(rows('zones').find(z => z.id === id)?.gardenId, id) : go('Irrigation')), setUp: () => (gardens().length ? setUpStation('', '') : go('Irrigation')), feed: id => openDosatrons('feed', id), garden: openGarden, leakCard, leakMap: waterMap, checkLeak,
      leakWords: item => ({ verdict: leakVerdict(item), place: leakPlace(item), act: leakAction(item) }) };
  }
  /** The Water page at one of its parts, opened from another page. */
  function openPart(page) {
    lens = page;
    if (document.body.classList.contains('phone')) root.LRFSowView.openWater(); else App.setView('water');
    render();
  }
  /** The farm's water for its card on Today, whose keys open This week from there. Null with Water off. */
  const forToday = () => (!on() ? null : root.LRFWaterWeekView.forToday(fromOutside()));
  /** The ground outside, for its own page (js/fieldsview.js); its keys open This week as well. Null with Water off. */
  const forFields = () => (!on() ? null : root.LRFWaterWeekView.forFields(fromOutside()));
  /** One look at the week with what asks in it, for Autopilot (js/autopilotpage.js). Null with Water off. */
  const forAutopilot = () => (on() ? root.LRFWaterWeekView.page.look(fromOutside()) : null);
  /** The clocks as last read, for Fields, Equipment and Autopilot: { status, error, at }. They are asked for again while one of them is on screen. */
  function clocksRead() {
    if (on() && !hw.timer && !hw.busy) hwLoad();
    return { status: hw.status, error: hw.error, at: hw.at };
  }
  /** Clocks, at the clock of this name. */
  function openClock(name) {
    const clock = (hw.status?.controllers || []).find(c => c.name === name);
    root.LRFClocksView.openClock(clock ? String(clock.id) : null);
    openPart('Clocks');
  }
  /** What waits for the grower on Water, for the count in the bar. */
  const needsYou = () => (on() ? [...root.LRFWaterWeekView.needsYou(fromOutside()), ...emptyTanks()] : []);
  /** The Dosatrons with an empty tank, each with the way to its fill. */
  const emptyTanks = () => D.seen(book(), App.state.plan, App.shows()).filter(d => D.tanksOf(d).some(t => D.level(book(), t).state === 'empty'))
    .map(d => ({ id: d.id, name: `Fill ${d.name}`, detail: D.outOfStep(book(), d) ? 'Fill both tanks: the two are out of step' : 'Empty', open: () => openDosatrons('feed', d.id) }));
  const fromOutside = () => ({ ...weekContext(), open: openPart });
  function render() {
    show();
    root.LRFDrawer.draw();   // shut while a garden's page or a tank is worked on
    if (!App.state.ready || App.state.view!=='water') {
      root.LRFWaterWeekPage.leave();
      delete document.getElementById('waterWeek').dataset.page;   // another page may read the houses meanwhile, so This week asks for them again when it is back
      return;
    }
    const host=document.getElementById('wfWrap'), b=book(), all=gardens(), garden=all.find(g=>g.id===gardenId), week=document.getElementById('waterWeek');
    if(!garden) gardenId='';
    if (GV.isOpen()) {
      root.LRFClocksView?.leave();
      root.LRFWaterWeekPage.leave();
      host.hidden = true;
      week.hidden = false;
      if (GV.render(week, gardenContext())) return;
    }
    const tanks = lens === 'Feed' && V.showing() === 'feed', arrived = week.hidden || week.dataset.page !== lens;
    week.hidden = lens !== 'This week' && !tanks;
    week.dataset.page = lens;
    host.hidden = !week.hidden;
    if (lens === 'This week') {
      root.LRFClocksView?.leave();
      if (arrived || !week.firstChild) root.LRFClimateView?.lend({ open: () => App.state.view === 'water' && lens === 'This week' && on(), read: render });
      root.LRFWaterWeekPage.render(week, weekContext());
      if (!hw.timer && !hw.busy) hwLoad();
      return;
    }
    root.LRFWaterWeekPage.leave();
    if (tanks) {
      root.LRFClocksView?.leave();
      host.replaceChildren();
      root.LRFTanksView.render(week, tanksContext());
      return;
    }
    week.replaceChildren();
    if (lens === 'Clocks' && root.LRFClocksView) {
      root.LRFClocksView.render(host, { head: pageTitle, page: document.getElementById('waterClocks'), tabs: pages().map(x => [x, x]), save, open: weekContext().open,
        week: status => root.LRFWaterWeekView.forClocks({ ...weekContext(), status: status || hw.status }) });
      return;
    }
    if (root.LRFClocksView) {
      root.LRFClocksView.leave();
    }
    if(lens==='Feed') {
      const held=V.focused(host);
      host.replaceChildren(...dosatronsPage());
      held();
      return;
    }
    const isWater=lens==='Irrigation', zones=rows('zones',gardenId).filter(shownRow);
    const groups=(isWater?runGroups(b):W.groups(b,'refill')).filter(r=>shownGroup(r) && (!gardenId||r.chosen.gardenId===gardenId));
    const records=isWater?groups.filter(g=>insidePeriod(g.chosen)):groups, total=isWater?W.runSummary(records):null;
    const configured=new Set(isWater?zones.map(row=>row.gardenId):all.filter(g=>App.state.plan.beds.some(x=>x.gardenId===g.id && D.sourceOf(b,x))).map(g=>g.id));
    if(isWater) for(const r of [...activeSoil(),...activeSoil('soilDays'),...E.activePlacements(b)]) configured.add(r.gardenId);
    for (const group of groups) configured.add(group.chosen.gardenId);
    if(!isWater) {
      for (const row of rows('targets')) {
        if (row?.gardenId) {
          configured.add(row.gardenId);
        }
      }
      for (const row of LT.all(b)) {
        if (row?.gardenId) {
          configured.add(row.gardenId);
        }
      }
      for (const row of W.fertilityChecks(b)) {
        if (row?.gardenId) {
          configured.add(row.gardenId);
        }
      }
      for (const group of W.groups(b,'spread')) {
        configured.add(group.chosen.gardenId);
      }
    }
    const selected=garden?[garden]:all.filter(g=>configured.has(g.id));
    const filter=field('Garden',gardenId,null,[['','All gardens'],...opts(all)]);
    filter.control.onchange=()=>selectGarden(filter.get());
    const timeLens=isWater?switcher('Irrigation period',['Today','Last 7 days','Season'],period,x=>{period=x;}):
      switcher('Fertility view',['Now','Season','Tests'],fertilityView,x=>{fertilityView=x;});
    const title=h('header.wf-dashboard-head',h('div',pageTitle(),
      h('p.frame-figs',UI.dayLong(new Date())+' · '+lens+(isWater?' · Recorded irrigation':''))),timeLens);
    const tools = line(filter.el, all.length ? button('Write down a watering', () => writeWatering(gardenId), 'wf-log-watering', true) : null, isWater
      ? [h('button.btn.small', { type: 'button', onclick: () => root.LRFWalkView.open(gardenId), dataset: { hook: 'wf-walk' } }, 'Walk'), nativeLink()]
      : [shelfKey()]);
    tools.classList.add('wf-tools');
    const content = [title, tools];
    if(!all.length) content.push(board('Growing areas',null,note('Add a garden on the Map to get started.'),button('Open Map',()=>{
      if(document.body.classList.contains('phone')) root.LRFSowView.leavePhone();
      App.setView('map');
    },'wf-open-map')));
    else if(isWater) {
      const alerts = waterAlerts();
      if(period==='Today') content.push(todayRuns(garden?[garden]:all,groups,zones));
      content.push(root.LRFMeterView?.todoCard?.(garden ? garden.id : ''));
      content.push(hwBoard(garden));
      const allRuns = W.runSummary(groups);
      const reviews = allRuns.reviews;
      if(reviews.length || !garden) content.push(board('Needs attention',reviews.length+' to review',reviews.length ?
        [...new Set(reviews.map(r=>r.chosen.gardenId))].map(id=>{
          const own=reviews.filter(r=>r.chosen.gardenId===id), g=all.find(item=>item.id===id);
          return h('div.wf-quiet-row',g?gardenLink(g):gardenName(id),note(own.length+' run records need review'),button('Review run evidence ('+own.length+')',()=>reconcile(own.at(-1),'run'),'wf-review'));
        }):note('No run evidence awaiting review.')));
      const span=period==='Season'?'Season · '+App.planYear():'Last 7 days';
      const summary=h('div.wf-stats',h('div',h('small','Water applied'),h('strong',volumeLine(total))),h('div',h('small','Recorded runs'),h('strong',runLine(total))));
      const untimedNote = allRuns.noTime ? h('p.wf-note', { dataset: { hook: 'wf-untimed-runs' } }, countOf(allRuns.noTime, 'watering') + ' with no time') : null;
      const summaryBoard=board(span,null,summary,untimedNote,period==='Last 7 days' && records.length?weekChart(records):null,
        period==='Today'?button('Season totals',()=>{period='Season';render();},'wf-season-totals'):null);
      if(period!=='Today') content.push(summaryBoard);
      if(period==='Season') content.push(adviceBoard(garden));
      if(garden) content.push(irrigationGarden(garden,zones,records,alerts.states));
      else {
        const quiet=selected.filter(g=>!reviews.some(r=>r.chosen.gardenId===g.id));
        const waiting=all.filter(g=>!configured.has(g.id));
        const samples=activeSoil().filter(r=>r.kind==='soilmoisture').sort((a,b)=>b.at.localeCompare(a.at));
        const tracked=quiet.filter(g=>records.some(r=>r.chosen.gardenId===g.id));
        const awaiting=quiet.filter(g=>!tracked.includes(g));
        if(tracked.length) content.push(board('Recorded','No reports to review',tracked.map(g=>{
          const own=records.filter(r=>r.chosen.gardenId===g.id), last=samples.find(r=>r.gardenId===g.id);
          const conflicting=last && samples.some(r=>r!==last && E.identity(r.gateway,r.channel,r)===E.identity(last.gateway,last.channel,last));
          const moisture=last?(conflicting?'Moisture reading disputed':soilLabel(last))+' · '+when(last.at):'No soil moisture reading';
          return h('div.wf-quiet-row',gardenLink(g),h('div',h('strong',volumeLine(W.runSummary(own))),note(moisture)),button('View irrigation',()=>selectGarden(g.id),'wf-select-garden'));
        })));
        if(awaiting.length||waiting.length) content.push(board('Your gardens',awaiting.length+' awaiting runs · '+waiting.length+' not set up',
          awaiting.map(g=>h('div.wf-quiet-row',gardenLink(g),note('No runs recorded in this period'),button('View irrigation',()=>selectGarden(g.id),'wf-select-garden'))),setupRows(waiting,true)));
      }
      if(period==='Today') content.push(summaryBoard);
    } else if(fertilityView==='Now') {
      if(garden) content.push(fertilityGarden(garden,records));
      else content.push(...fertilityOverview(all,configured));
      content.push(plantingFertilityBoard(garden), cropTargetsBoard());
    } else if(fertilityView==='Season') {
      content.push(...selected.map(seasonBoard));
      if(!garden) {
        const waiting=all.filter(g=>!configured.has(g.id));
        if(waiting.length) content.push(board('Gardens to set up',waiting.length,setupRows(waiting,false)));
      }
    } else content.push(testsBoard(garden));
    host.replaceChildren(...content.filter(Boolean));
    if(isWater && !hw.timer && !hw.busy) hwLoad();
  }
  function init() {
    root.LRFDrawer.during('water', () => GV.working() || !!document.querySelector('#waterWeek > .np-w-tanks > .np-w-foot'));
    App.on('view', () => {
      close();
      GV.shut();
      if (App.state.view !== 'water' && root.LRFClocksView) {
        root.LRFClocksView.leave();
      }
      if (!hwShown()) {
        clearTimeout(hw.timer);
        hw.timer = null;
      }
      render();
    });
    App.on('phone', render);
    App.on('plan', () => {
      const changed = hwResetIfChanged();
      render();
      if (changed && hwShown()) hwLoad(true);
    });
    App.on('sync', () => {
      show();
      if (App.state.view === 'water' && lens === 'Clocks') {
        render();
      }
      if (hwResetIfChanged() && hwShown()) {
        render();
        hwLoad(true);
      }
    });
  }
  root.LRFWaterView={init,render,tasks,forToday,forFields,forAutopilot,needsYou,emptyTanks,clocksRead,openClock,openPart,bedShapes,openShelf,openTests,openGarden,writeWatering,gardenSoil,leaks,setUpStation,openDosatrons,pageNow,turnTo,on,wordsNow,wordNow};
})(window);
