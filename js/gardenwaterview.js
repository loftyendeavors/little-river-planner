/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* One garden's page of Water (#1488): what it got since its first planting, this week's share of what it needs, the year's feed goal, every
 * entry, and writing down a watering. Its figures are js/gardenwater.js's and js/waterview.js's (ctx); the page works none out.
 * Nothing on it reaches a clock: the minutes it asks for go on Today, and a watering is written down after it ran. */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, P = root.LRFParts, W = root.LRFWaterFeed, D = root.LRFDosatrons, G = root.LRFGardenWater, K = root.LRFWalkLog, E = root.LRFEquipment;
  const { h, s, num } = UI, eng = () => App.state.engine, dated = iso => root.LRFEngine.s2d(iso);

  // ── what is open ──
  // show: 'got', 'goals', 'write', 'zone' (js/zoneview.js), 'meters' (js/soilmeterview.js), 'shelf' (js/fertshelfview.js) or 'pick' (which garden). entry: the row that is open. leave: back to where the page was opened from.
  const at = { id: '', show: '', entry: '', all: false, more: false, goals: null, card: null, zone: null, meter: null, shelf: null, leave: null };
  /** Parts drawn again while a figure is typed: all but the field in hand, which would lose its place. */
  let live = [];
  const slot = (el, make) => {
    live.push([el, make]);
    el.replaceChildren(...[make()].flat(Infinity).filter(Boolean));
    return el;
  };
  const typed = () => live.forEach(([el, make]) => el.replaceChildren(...[make()].flat(Infinity).filter(Boolean)));

  function open(id, { show = 'got', entry = '', zoneId, station, meter, shelf, tests, leave, day }) {
    Object.assign(at, { id, show, entry, all: false, more: false, goals: null, card: show === 'write' ? fresh(id, zoneId, day) : null, day, zone: show === 'zone' || station ? root.LRFZoneView.fresh(id, { zoneId, station }) : null, meter: show === 'meters' ? root.LRFSoilMeterView.fresh(id, { meter }) : null, shelf: show === 'shelf' ? root.LRFFertShelfView.fresh(shelf) : null, tests: show === 'tests' ? root.LRFTestsView.fresh(tests) : null, leave, from: show, to: station ? 'zone' : 'write' });
  }
  const isOpen = () => !!at.show;
  /** A page behind the garden's own, such as writing down a watering or setting up a zone: what is typed there is kept by its key, and Back is the way out. */
  const working = () => isOpen() && !['got', 'pick'].includes(at.show);
  function shut() {
    at.show = '';
    at.card = at.goals = at.zone = at.meter = at.shelf = at.tests = null;
    live = [];
  }
  function leave() {
    const back = at.leave;
    shut();
    back();
  }

  // ── words ──
  const count = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
  const monthDay = iso => dated(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  const inches = v => `${num(v, 1)} in.`;
  const gallons = v => `${num(v, v < 10 ? 1 : 0)} gal`;
  const minutes = v => `${num(v, 1)} min`;
  const lower = text => text[0].toLowerCase() + text.slice(1);
  const gardenOf = id => App.state.plan.gardens.find(g => g.id === id);
  const nameOf = id => root.LRFHouses.short(gardenOf(id));
  const FED = [['n', 'Nitrogen'], ['p', 'Phosphate'], ['k', 'Potash']];
  function key(words, press, { hook, ...look }) {
    const el = P.key(words, press, look);
    el.dataset.hook = hook;
    return el;
  }
  const local = ms => new Date(ms - new Date(ms).getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  const clock = stamp => new Date(stamp).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).toLowerCase();
  /** Two to four answers side by side, or a list where there are more. */
  function choice(name, sides, chosen, choose, hook) {
    const el = sides.length <= 4 ? P.segment(name, sides, chosen, choose)
      : h('select.np-input', { 'aria-label': name, onchange: e => choose(e.target.value) }, sides.map(([value, words]) => h('option', { value, selected: value === chosen }, words)));
    el.dataset.hook = hook;
    return el;
  }

  // ── its drawn parts ──
  /** How much of a goal is met: dark for what went on before, light for what this watering adds. */
  function ring(name, share, adds = 0) {
    const round = 2 * Math.PI * 30, part = (from, to, tone) => (to > from ? s('circle', { cx: 36, cy: 36, r: 30, 'data-part': tone, 'stroke-dasharray': `${(to - from) * round} ${round}`, 'stroke-dashoffset': -from * round, transform: 'rotate(-90 36 36)' }) : null);
    const all = share === null ? 0 : Math.min(1, share), before = Math.max(0, Math.min(1, share - adds));
    return h('span.np-w-ring', { role: 'img', 'aria-label': share === null ? `${name}, no share to show` : `${name}, ${num(share * 100, 0)}% of the year’s goal` },
      s('svg', { viewBox: '0 0 72 72', 'aria-hidden': 'true' }, s('circle', { cx: 36, cy: 36, r: 30 }), share === null ? null : [part(0, before, 'met'), part(before, all, 'adds')]),
      share === null ? null : h('b', num(share * 100, 0), h('small', '%')));
  }
  /** The three rings with their pounds an acre. words(k) is the line under a name. before: the figures without this watering. */
  function rings(fed, words, before = fed) {
    return h('div.np-w-rings', FED.map(([k, name]) => {
      const goal = fed.goal?.[k], share = figures => (goal > 0 && figures.soFar[k] !== null ? figures.soFar[k] / goal : null), now = share(fed);
      return h('p', fed.goal ? ring(name, now, now === null ? 0 : Math.max(0, now - (share(before) ?? now))) : null, h('b', name), words(k, goal));
    }));
  }
  const pounds = v => (v === null ? 'Not known' : num(v, v && v < 1 ? 1 : 0));
  /** The head: back a step, the garden, and out to where the page was opened from. */
  function head(v, words, back) {
    const step = key('', back, { hook: 'gw-back', icon: 'left', look: 'white', label: 'Back' }), out = key('', leave, { hook: 'gw-close', icon: 'close', look: 'white', label: 'Close' });
    if (v.phone) {
      const top = P.phoneHead(root.LRFUI.own(v.name), { note: words, keys: out });
      top.prepend(step);
      return top;
    }
    return h('header.np-head', step, h('h1', { 'data-own': true }, v.name), h('p', words), h('div.np-keys', out));
  }

  /** To a page beside this one, whose Back leads here again: the one its zones are set up on, and the one of its soil meters. */
  function beside(v, change) {
    Object.assign(at, change);
    v.ctx.redraw();
    document.getElementById('waterView').scrollTop = 0;
  }
  const setUp = v => beside(v, { show: 'zone', zone: root.LRFZoneView.fresh(v.id, {}) }), toMeters = v => beside(v, { show: 'meters', meter: root.LRFSoilMeterView.fresh(v.id) }),
    toShelf = v => beside(v, { show: 'shelf', shelf: root.LRFFertShelfView.fresh({ mode: 'spread', garden: v.id }) }), toTests = (v, tests) => beside(v, { show: 'tests', tests: root.LRFTestsView.fresh(tests) });

  // ── what it got ──
  /** A round step for the chart's scale: no more than `most` lines up to `top`. */
  function stepTo(top, most) {
    const sizes = [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000];
    return sizes.find(x => top / x <= most) || sizes.at(-1);
  }
  function chart(v) {
    const { weeks } = v.season, soil = v.season.inches !== null, last = weeks.length - 1, each = weeks.map(w => (soil ? w.inches : w.gallons));
    const said = soil ? x => inches(x) : x => gallons(x);
    let sum = 0;
    const total = each.map((x, i) => [i, (sum += x)]), step = stepTo(sum, v.phone ? 2 : 4), scale = [];
    for (let y = step; sum && y <= sum; y += step) scale.push([y, said(y)]);
    return P.land({ label: `Water by drip since ${monthDay(v.season.since)}`, from: -0.5, to: last + 0.5, tall: v.phone ? 160 : 236, sheets: [{ tone: 'water', points: [[-0.5, 0], ...total, [last + 0.5, sum]] }], scale,
      pins: sum ? [{ x: last, sheet: 0, name: 'Drip', figure: said(sum), look: 'strong' }] : [],
      places: weeks.map((w, i) => [i, i && w.monday.slice(5, 7) === weeks[i - 1].monday.slice(5, 7) ? String(Number(w.monday.slice(8))) : monthDay(w.monday), i === last ? 'strong' : null]),
      rows: v.phone ? [] : [{ sheet: 0, name: soil ? 'Drip, in.' : 'Drip, gal', cells: each.map((x, i) => [i, weeks[i].unknown ? '?' : num(x, soil ? 1 : 0), i === last ? 'strong' : null]), rule: true }] });
  }
  function gotCard(v, ...under) {
    const { season } = v, soil = season.inches !== null, any = season.weeks.some(w => w.gallons || w.unknown || w.leaked);
    const notes = [any ? 'Drip only. Rain isn’t measured yet.' : '', season.unknown ? `${count(season.unknown, 'watering')} ${season.unknown === 1 ? 'isn’t' : 'aren’t'} in it: the gallons aren’t known yet.` : '', season.leaked ? `${count(season.leaked, 'watering')} ${season.leaked === 1 ? 'isn’t' : 'aren’t'} in it: a leak was open.` : ''].filter(Boolean).join(' ');
    return h('section.np-card.np-w-got', { 'aria-label': 'What it got' }, h('p.np-w-lead', any ? [h('b', soil ? inches(season.inches) : gallons(season.gallons)), `of water since ${monthDay(season.since)}`] : 'No water is written down for this season yet.'),
      any ? chart(v) : null, notes ? h('p.np-w-said', { dataset: { hook: 'gw-drip-only' } }, notes) : null, under);
  }
  /** What fed a watering, in the names on the bags. */
  function feedName(group) {
    const fed = W.feedDelivery(group);
    return !fed ? '' : fed.held ? 'Feed in doubt' : fed.plain ? 'Plain water' : Object.values(fed.feed.stock).map(x => x.name).join(' + ');
  }
  /** One report of a watering in its own figures. all: the others beside it, to say what else sets it apart. */
  function reportFacts(r, all) {
    const alone = { chosen: r, reports: [r] }, { gallons: gal } = W.water(alone), apart = of => new Set(all.map(of)).size > 1, fed = x => feedName({ chosen: x, reports: [x] });
    return [r.status === 'Skipped' ? 'Skipped' : [r.elapsed == null ? '' : minutes(r.elapsed), gal === null ? 'gallons not known' : gallons(gal)].filter(Boolean).join(', '),
      r.status !== 'Skipped' && apart(x => x.status) && r.status === 'Interrupted' ? 'cut short' : '', apart(fed) ? fed(r) || 'feed not said' : '',
      apart(x => x.planned ?? null) && r.planned != null ? `${minutes(r.planned)} planned` : '', apart(x => JSON.stringify(x.beds || [])) ? bedWords(r.beds) : '', apart(x => x.flow?.gpm ?? null) && r.flow?.gpm > 0 ? `${num(r.flow.gpm, 3)} gal/min from its drip lines` : ''].filter(Boolean).join(', ');
  }
  /** Two reports whose figures read alike are told apart by when each was written down. */
  function reportWords(r, all) {
    const says = reportFacts(r, all);
    return all.some(x => x !== r && reportFacts(x, all) === says) && W.hasTime(r.entered) ? `${says}, written ${monthDay(E.farmDayOf(r.entered, E.farmTimeZone(App.state.plan)))}, ${clock(r.entered)}` : says;
  }
  function bedWords(ids) {
    const names = (ids || []).map(id => eng().bedOf(id)?.bed).filter(x => x != null);
    return names.length ? `bed${names.length === 1 ? '' : 's'} ${names.join(', ')}` : 'beds not said';
  }
  const itemWords = items => Object.values(items).map(x => `${x.lb == null ? 'weight not known' : num(x.lb, 2) + ' lb'} ${x.name}`).join(' + ');
  /** An entry's line: what was done, its gallons and inches, and what went in with it. */
  function lineOf(v, x) {
    const r = x.group?.chosen;
    if (x.group?.overlap) return ['Two gardens name this start on one station'];
    if (x.group?.unsettled.length) return ['Two entries disagree. Which is right?'];
    if (x.kind === 'test') return [v.ctx.testTitle(x.test), '', '', v.ctx.testFigures(x.test)];
    if (x.kind === 'spread') return [`Spread ${itemWords(r.items)}`];
    if (x.kind === 'refill') return ['Tank mixed', r.gallons == null ? '' : gallons(r.gallons), '', r.recipe || ''];
    const by = x.group.reports.some(q => q.source !== 'Grower observation') ? 'On its clock' : 'Watered by hand', ran = x.group.elapsed ?? r.elapsed;
    if (r.status === 'Skipped') return ['Skipped', '', '', ''];
    return [[by, ran == null ? '' : minutes(ran), r.status === 'Interrupted' ? 'cut short' : '', x.lost ? 'leak open' : ''].filter(Boolean).join(', '), x.gallons === null ? 'gallons not known' : gallons(x.gallons), x.inches === null || x.lost ? '' : inches(x.inches), feedName(x.group)];
  }
  /** Which of the reports of one job stands. A press answers it, with Undo. */
  function whichIsRight(v, x) {
    const { group } = x, both = G.apart(v.book, group), words = r => (x.kind === 'run' ? reportWords(r, group.reports) : itemWords(r.items));
    return h('div.np-w-which', group.reports.map(r => key(words(r), () => v.ctx.save(G.accept(v.book, group, r.id), `Kept: ${words(r)}`), { hook: 'gw-accept', look: 'white', shut: v.shut })),
      both ? key(x.kind === 'run' ? 'Both, two waterings' : 'Both, one after the other', () => v.ctx.save(both, 'Both kept'), { hook: 'gw-both', look: 'white', shut: v.shut }) : null);
  }
  /** Where one of several reports was taken as right, the ones set aside stay a press away: a wrong choice is put right without typing the work again. */
  function otherReports(v, x) {
    const { group } = x, words = r => (x.kind === 'run' ? reportWords(r, group.reports) : itemWords(r.items)), others = group.reports.filter(r => r.id !== group.chosen.id && v.book.review?.[r.id] === 'same');
    return others.map(r => key(`Use the other: ${words(r)}`, () => v.ctx.save(G.accept(v.book, group, r.id), `Kept: ${words(r)}`), { hook: 'gw-accept', look: 'white', shut: v.shut }));
  }
  const takeBack = (v, x) => key('Take it back', () => v.ctx.save(G.without(v.book, x.group), 'Taken back'), { hook: 'gw-take-back', look: 'white', shut: v.shut });
  function runMore(v, x) {
    const { group } = x, r = group.chosen, water = W.water(group), zone = v.book.zones?.[r.zoneId], fed = W.feedDelivery(group), clocks = W.values(v.book.zones).some(z => z.controller);
    const facts = [W.hasTime(r.at) ? `Started ${clock(r.at)}` : 'No time', zone?.name || '', bedWords(r.beds), r.planned == null ? '' : `${minutes(r.planned)} planned`,
      water.gallons === null ? '' : water.basis === 'Estimated' ? 'gallons worked out, not metered' : 'gallons metered', x.group.reports.length > 1 ? count(x.group.reports.length, 'report') : '', x.lost ? 'not counted, as a leak was open' : ''];
    const feed = fed && !fed.plain && !fed.held ? [fed.feed.tankName, `1 to ${num(fed.feed.ratio)}`, fed.feed.mode === 'part' ? 'for part of it' : '', fed.totals && fed.totals.n !== null ? `${num(fed.totals.n, 2)} lb of nitrogen` : 'pounds not known'] : [];
    return [h('p', facts.filter(Boolean).join(', ')), feed.length ? h('p', feed.filter(Boolean).join(', ')) : null,
      h('div.np-w-which', r.status !== 'Skipped' && r.meter == null && clocks ? key('Add the meter’s gallons', () => v.ctx.meter(group), { hook: 'gw-meter', look: 'white', shut: v.shut }) : null, otherReports(v, x), takeBack(v, x))];
  }
  function moreOf(v, x) {
    if (x.kind === 'test') return h('div.np-w-which', key('Open this test', () => toTests(v, { test: x.test.id }), { hook: 'gw-test', look: 'white' }));
    if (x.group.overlap) {
      const others = W.groups(v.book, 'run').filter(g => x.group.overlap.includes(g.id) && g.id !== x.group.id);
      return [h('p', `${others.map(g => `${gardenOf(g.chosen.gardenId)?.name || 'A former garden'}, ${lower(g.chosen.label)}`).join('; ')} started then too. One station runs once at a time, so neither counts until one is taken back.`), h('div.np-w-which', takeBack(v, x))];
    }
    if (x.group.unsettled.length) return whichIsRight(v, x);
    if (x.kind === 'run') return runMore(v, x);
    const r = x.group.chosen;
    return [h('p', x.kind === 'spread' ? `Over ${r.beds.length ? bedWords(r.beds) : 'the whole garden'}` : itemWords(r.items)), h('div.np-w-which', otherReports(v, x), takeBack(v, x))];
  }
  function entryRow(v, x) {
    const on = at.entry === x.id, [words, gal = '', depth = '', beside = ''] = lineOf(v, x), day = x.day ? dated(x.day) : null;
    const date = day ? day.toLocaleDateString('en-US', { weekday: v.phone ? undefined : 'short', month: 'short', day: 'numeric', year: x.day.startsWith(v.day.slice(0, 4)) ? undefined : 'numeric' }) : 'No day';
    return h('div.np-w-entry', { 'data-open': String(on), dataset: { entry: x.id, kind: x.kind } }, h('button', { type: 'button', 'aria-expanded': String(on), dataset: { hook: 'gw-entry' }, onclick: () => {
      at.entry = on ? '' : x.id;
      v.ctx.redraw();
    } }, h('b', date), h('span', words), h('span', gal), h('span', depth), h('small', beside), P.icon(on ? 'up' : 'right')), on ? h('div', moreOf(v, x)) : null);
  }
  function entryRows(v) {
    const { entries } = v, brief = v.phone ? 3 : 4, asks = x => x.group && (x.group.unsettled.length || x.group.overlap);
    // what needs an answer is never folded away under the newest few
    const shown = at.all ? entries : entries.filter((x, i) => i < brief || asks(x) || x.id === at.entry);
    return h('div.np-w-entries', { 'aria-label': 'Everything written down' }, shown.map(x => entryRow(v, x)), h('footer', entries.length > shown.length || at.all ? h('button', { type: 'button', dataset: { hook: 'gw-all' }, onclick: () => {
      at.all = !at.all;
      v.ctx.redraw();
    } }, at.all ? 'Only the newest' : `All ${entries.length} entries`, P.icon(at.all ? 'up' : 'right')) : null,
    v.phone ? null : [key('Set up a zone', () => setUp(v), { hook: 'gw-setup', look: 'quiet' }), key('Soil meters', () => toMeters(v), { hook: 'gw-meters', look: 'quiet' })]));
  }

  // ── this week ──
  const NO_NEED = { empty: 'Nothing is planted here this week.', bags: 'What bags need isn’t worked out yet.', weather: 'This week’s weather isn’t on this device yet, so its need isn’t worked out.', crop: 'A crop here has no water figure yet, so its need isn’t worked out.' };
  /** What it got against its need on one line. The mark is the whole need, two thirds of the way along. */
  function bar(week) {
    const wide = share => `${Math.min(100, share * 100 / 1.5)}%`, share = week.percent / 100;
    return h('div.np-w-share', { role: 'img', 'aria-label': `${num(week.percent, 0)}% of what it needs` }, h('span', h('i', { 'data-part': 'short', style: { width: wide(Math.max(1, share)) } }), h('i', { 'data-part': share > 1 ? 'over' : 'got', style: { width: wide(share) } })), h('u'), h('b', '100%'), h('small', 'too much'));
  }
  /** Each week before this one, over or under its need, for the weeks whose weather the plan still holds. */
  function weekBars(v) {
    const { week } = v, all = [...v.before, { monday: week.monday, off: week.got - week.need, now: true }].slice(-11), most = Math.max(0.1, ...all.map(x => Math.abs(x.off)));
    if (v.phone || all.length < 2) return null;
    return h('div.np-w-weeks', { role: 'img', 'aria-label': all.map(x => `Week of ${monthDay(x.monday)}, ${num(Math.abs(x.off), 1)} in. ${x.off < 0 ? 'under' : 'over'}`).join('. ') },
      all.map(x => h('i', { 'data-way': x.off < 0 ? 'under' : 'over', 'data-now': String(!!x.now), style: { '--np-off': Math.abs(x.off) / most } })), h('small', 'over'), h('small', 'under'), h('small', monthDay(all[0].monday)), h('b', 'This week'));
  }
  function autopilot(v) {
    const { week } = v, by = v.day === week.sunday ? 'today' : 'by Sunday';
    const block = (title, note, ...keys) => h('div.np-w-auto', { dataset: { hook: 'gw-autopilot' } }, h('p', h('small', 'Autopilot'), h('b', title), note ? h('small', note) : null), keys);
    if (!week.short) return block('Nothing more to run this week');
    if (week.leak) return block(`${inches(week.short)} still to run`, 'A leak is open here. Mend it first: its water isn’t counted.', key('Open This week', v.ctx.week, { hook: 'gw-week', look: 'white' }));
    if (week.unknown) return block('Can’t say what is left to run', 'A watering this week isn’t counted yet.');
    if (week.clock) return block(`${inches(week.short)} still to run`, 'Its clock’s minutes are on This week.', key('Open This week', v.ctx.week, { hook: 'gw-week', look: 'white' }));
    if (!week.runs) return block(`${inches(week.short)} still to run`, 'Its minutes need the flow of its drip lines.', key('Set it up', () => setUp(v), { hook: 'gw-flow', look: 'white' }));
    const { runs } = week, each = runs.length === 1 ? `${runs[0].minutes} min more` : runs.every(r => r.minutes === runs[0].minutes) ? `${runs[0].minutes} min more on each valve` : `${runs.map(r => `${r.name} ${r.minutes} min`).join(', ')} more`;
    const tasks = K.tasks(v.book), id = G.jobId(tasks, v.id, week.monday), text = `Water ${v.name} ${each} ${by}`, there = tasks.find(t => t.id === id);
    return block(`${v.phone && runs.length === 1 ? '' : 'Run '}${each} ${by}`, v.phone ? '' : 'Brings the week to 100%.', there?.text === text ? h('strong', P.icon('tick'), 'On Today')
      : key(there ? 'Change it on Today' : 'Add to Today', () => v.ctx.save(K.task(v.book, { id, text, gardenId: v.id, date: v.day, at: new Date().toISOString() }), `On Today: ${text}`), { hook: 'gw-today', look: 'go', shut: v.shut }));
  }
  function needPart(v) {
    const { week } = v, says = week.short ? ['hot', `${inches(week.short)} short`] : week.over ? ['blu', `${inches(week.over)} over`] : ['good', 'On track'];
    const split = v.entries.filter(x => x.kind === 'run' && x.group.unsettled.length && !x.lost && x.day >= week.monday).length, blank = week.unknown - split;
    const partly = [split ? 'Two entries this week disagree, so neither is counted yet.' : '', blank > 0 ? `${count(blank, 'watering')} this week ${blank === 1 ? 'has' : 'have'} no gallons known, so it got more than this.` : '', week.leaked ? `${count(week.leaked, 'watering')} this week ran with a leak open, so ${week.leaked === 1 ? 'it isn’t' : 'they aren’t'} counted.` : '', week.left ? `${count(week.left, 'bed')} with no figure of ${week.left === 1 ? 'its' : 'their'} own count${week.left === 1 ? 's' : ''} as the rest.` : ''].filter(Boolean).join(' ');
    return [h('h3', 'Water it needed, this week'), week.percent === null ? h('p.np-w-said', NO_NEED[week.why] || 'Its need isn’t worked out yet.') : [
      h('div.np-w-percent', h('p', num(week.percent, 0), h('small', '%')), h('p', h('b', { 'data-tone': says[0] }, says[1]), h('small', `Got ${num(week.got, 1)} in. of ${inches(week.need)}`))),
      bar(week), partly ? h('p.np-w-said', partly) : null, weekBars(v), autopilot(v)]];
  }
  /** What the year's pounds an acre count, as a crop's own card counts its bed alone and part of an organic fertilizer's nitrogen. */
  const countedOver = fed => (FED.some(([k]) => fed.soFar[k] > 0) ? { floor: 'The full label amounts, averaged over the whole garden, paths too', beds: 'The full label amounts, averaged over all its beds' }[fed.basis] || '' : '');
  function goalPart(v) {
    const { fed } = v, over = countedOver(fed), show = () => {
      at.show = 'goals';
      at.goals = null;
      v.ctx.redraw();
    };
    return [h('button.np-w-goal', { type: 'button', dataset: { hook: 'gw-goals' }, onclick: show }, h('b', fed.goal ? (v.phone ? 'The year’s goal, met so far' : 'The year’s feed goal') : 'Fed this year'), P.icon('right')),
      rings(fed, (k, goal) => h('small', h('b', pounds(fed.soFar[k])), goal > 0 ? ` of ${num(goal)}${v.phone ? '' : ' lb'}` : ' lb/acre')), v.phone && fed.goal ? h('p.np-w-said', 'pounds an acre') : null,
      over ? h('p.np-w-said', over) : null, fed.doubt ? h('p.np-w-said', fed.doubt) : null, fed.goal && !v.ahead ? null : key(`Set ${goalWords(v)}`, show, { hook: 'gw-set-goal', look: 'pale' })];
  }
  function gotPage(v) {
    const write = key('Write down a watering', () => {
      Object.assign(at, { show: 'write', card: fresh(v.id) });
      v.ctx.redraw();
    }, { hook: 'gw-write', look: 'go', big: true, shut: v.shut });
    const spread = key('Spread fertilizer', () => toShelf(v), { hook: 'gw-spread', look: 'pale', big: true, shut: v.shut }), test = key('Add a test', () => toTests(v, { add: 'lab' }), { hook: 'gw-add-test', look: 'pale', big: true, shut: v.shut });
    if (!v.phone) return [h('div.np-w-two', gotCard(v, entryRows(v)), at.show === 'goals' ? goalsCard(v) : h('section.np-card.np-w-side', { 'aria-label': 'This week' }, needPart(v), goalPart(v), h('footer', write, spread, test)))];
    if (at.show === 'goals') return [goalsCard(v)];
    return [gotCard(v), h('section.np-card.np-w-side', { 'aria-label': 'This week' }, needPart(v)), h('section.np-card.np-w-side', { 'aria-label': 'Feed' }, goalPart(v)), v.entries.length ? h('section.np-card', { 'aria-label': 'Entries' }, entryRows(v)) : null,
      h('footer.np-w-foot', at.more ? [spread, test, key('Set up a zone', () => setUp(v), { hook: 'gw-setup', look: 'white', big: true }), key('Soil meters', () => toMeters(v), { hook: 'gw-meters', look: 'white', big: true })] : null, write, key('', () => {
        at.more = !at.more;
        v.ctx.redraw();
      }, { hook: 'gw-more', icon: at.more ? 'close' : 'plus', label: at.more ? 'Fewer choices' : 'More to write down', look: 'white', big: true }))];
  }

  // ── the year's goal ──
  /** Minus and plus round a figure that can be typed too. Empty is an answer of its own. first: what a press gives where nothing is said yet. */
  function dial(name, value, by, set, { unit, big, hook, none = '', first } = {}) {
    const box = h('input', { type: 'number', inputmode: 'decimal', min: 0, step: 'any', 'aria-label': name, placeholder: none, value: value === '' || value === null ? '' : String(value), dataset: { hook }, oninput: () => {
      size();
      set(box.value === '' ? '' : Number(box.value));
      typed();
    } });
    function size() {
      box.style.width = `${Math.max(1, (box.value || none || '0').length) + (big ? 0.2 : 0.6)}ch`;
    }
    const go = way => () => {
      if (box.value === '' && first && way < 0) return;   // nothing is said yet, so there is nothing to take from
      const was = box.value === '' ? 0 : Number(box.value), next = box.value === '' && first ? first : Math.max(0, way > 0 ? (Math.floor(was / by) + 1) * by : (Math.ceil(was / by) - 1) * by);
      box.value = String(next);
      size();
      set(next);
      typed();
    };
    size();
    return h('div.np-w-dial', { role: 'group', 'aria-label': name, 'data-size': big ? 'big' : null }, P.key('', go(-1), { icon: 'minus', label: `Less: ${name}` }), h('label', box, unit ? h('span', unit) : null), P.key('', go(1), { icon: 'plus', label: `More: ${name}` }));
  }
  /** While the plan is open on a season that has not begun, the figures are this year's and the goal that is set is that season's, by name. */
  const goalWords = v => (v.ahead ? `the ${v.ahead} goal` : 'the year’s goal'), titled = words => words[0].toUpperCase() + words.slice(1);
  function goalsCard(v) {
    const fed = v.ahead ? v.ctx.fed(v.id, v.book, v.ahead) : v.fed, draft = at.goals ||= { n: '', p: '', k: '', ...Object.fromEntries(FED.map(([k]) => [k, fed.goal?.[k] ?? ''])), basis: fed.basis, wrong: '' };
    const back = () => {
      at.show = 'got';
      at.goals = null;
      v.ctx.redraw();
    };
    const keep = (goals, words) => {
      if (v.ctx.goal(v.id, goals, words)) back();
    };
    const save = () => {
      const bad = FED.find(([k]) => draft[k] !== '' && !(draft[k] >= 0));
      if (bad || !draft.basis) {
        draft.wrong = bad ? `Enter ${bad[1].toLowerCase()} as pounds an acre, 0 or more.` : 'This garden has no bed with a size, and its own size isn’t set.';
        typed();
        return;
      }
      keep({ basis: draft.basis, ...Object.fromEntries(FED.map(([k]) => [k, draft[k] === '' ? null : draft[k]])) }, `${titled(goalWords(v))} saved`);
    };
    const floor = gardenOf(v.id)?.measuredSize;
    const over = [fed.areas.beds > 0 ? ['beds', 'Bed tops'] : null, fed.areas.floor > 0 ? ['floor', 'The whole garden'] : null].filter(Boolean);
    return h('section.np-card.np-w-goals', { 'aria-label': titled(goalWords(v)) }, v.phone ? h('p.np-w-said', 'Pounds an acre') : h('header', key('', back, { hook: 'gw-goals-back', icon: 'left', label: 'Back' }), h('p', h('b', titled(goalWords(v))), h('small', 'Pounds an acre'))),
      FED.map(([k, name]) => h('div.np-w-goal-row', h('p', h('b', name), h('small', fed.soFar[k] === null ? 'So far not known' : `${pounds(fed.soFar[k])} so far`)), dial(name, draft[k], 5, value => { draft[k] = value; }, { hook: 'gw-goal-' + k, none: 'none' }))),
      over.length ? [h('b', 'Measured over'), choice('Measured over', over, draft.basis, value => {
        draft.basis = value;
        v.ctx.redraw();
      }, 'gw-basis')] : null,
      h('p.np-w-said', fed.areas.floor > 0 ? `Its floor is ${num(floor.widthFt)} by ${num(floor.lengthFt)} ft. ` : 'To measure over the whole garden, give its size. ', h('button.np-w-link', { type: 'button', dataset: { hook: 'gw-size' }, onclick: () => v.ctx.floor(v.id) }, fed.areas.floor > 0 ? 'Change its size' : 'Set its size')),
      slot(h('p.np-w-wrong', { role: 'alert' }), () => draft.wrong), h('footer', key('Save the goals', save, { hook: 'gw-save-goals', look: 'go', big: true, shut: v.shut }),
        fed.goal ? key('No goal for this garden', () => keep({ basis: fed.basis, n: null, p: null, k: null }, `${titled(goalWords(v))} taken off`), { hook: 'gw-no-goal', big: true, shut: v.shut }) : null));
  }

  // ── writing down a watering ──
  /** A card as it opens: the last watering's minutes, just now, on the valve it was last watered by. ran: its minutes too, where gallons are what is said. */
  function fresh(id, zoneId, day) {
    const book = App.state.plan.lrfNext?.waterFeed || {}, last = W.groups(book, 'run').filter(g => g.chosen.gardenId === id && g.chosen.status !== 'Skipped').at(-1)?.chosen, zones = W.values(book.zones).filter(z => z.gardenId === id);
    const zone = zones.find(z => z.id === zoneId) || zones.find(z => z.id === last?.zoneId) || (zones.length === 1 ? zones[0] : null);
    // with several valves and none run before, which one it was is asked, never taken for granted
    return { zoneId: zone ? zone.id : zones.length > 1 && !last ? null : '', by: 'minutes', minutes: last?.elapsed > 0 ? last.elapsed : 30, gallons: '', ran: '', when: day ? 'earlier' : 'now', morning: '07:00', earlier: day ? `${day}T07:00` : '', off: new Set(), fed: null, dosatron: '', ratio: '', part: false, treated: '', status: 'Completed', planned: '', source: 'Grower observation', estimate: true, more: false, wrong: '', same: false };
  }
  const canSay = value => value !== '' && value > 0;
  /** What the card says as it stands: the watering ready to be kept, or why it isn't one yet. */
  function said(v) {
    const { card, book } = v, zone = book.zones?.[card.zoneId] || G.wholeGarden(v.id), now = Math.floor(Date.now() / 60000) * 60000, skipped = card.status === 'Skipped';
    const ran = card.by === 'minutes' ? card.minutes : card.ran, metered = card.gallons;
    const typedAt = card.when === 'morning' ? `${local(now).slice(0, 10)}T${card.morning}` : card.earlier;
    const start = card.when !== 'now' ? Date.parse(typedAt) : W.canEndNow(card.status, ran) ? Date.parse(W.runStartFromEnd(now, ran)) : now, day = E.farmDayOf(Number.isFinite(start) ? start : now, E.farmTimeZone(App.state.plan));
    const garden = gardenOf(v.id), ground = G.groundOf(eng(), garden), all = App.state.plan.beds.filter(bed => bed.gardenId === v.id && bed.active !== false && eng().isSoilBed(bed)), planted = ground.planted(day);
    const served = zone.beds?.length ? zone.beds : planted, left = served.filter(id => !card.off.has(id)), wet = left.filter(id => planted.includes(id));
    // a valve keeps its own list of beds, open ones too, unless one was left out; one with no list stays so, as its clock's runs do
    const beds = left.length === served.length && G.unsaid(book, zone) ? [] : left.length < served.length || !zone.beds?.length ? left : zone.beds.filter(id => eng().bedOf(id));
    const source = usual(v.id, wet, book), today = day === E.farmDayOf(now, E.farmTimeZone(App.state.plan)), list = tanks(book), offered = today && source && Number.isFinite(start) ? offer(book, source, new Date(start).toISOString()) : '';
    const fed = card.fed ?? offered, dosatron = list.find(d => d.id === card.dosatron) || source?.dosatron || (list.length === 1 ? list[0] : null);
    const out = { zone, garden, ground, all, planted, served, wet, day, fed, dosatron, list, skipped, start, row: null, group: null, why: '', wrong: '' };
    try {
      if (card.zoneId === null) throw Error('Choose the valve that ran.');
      if (!Number.isFinite(start)) throw Error('Say when it started.');
      if (start > Date.now() + 60000) throw Error('That start is still ahead. Write a watering down once it has run.');
      if (!skipped && !canSay(ran) && !canSay(metered)) throw Error(card.by === 'minutes' ? 'Say how long the water ran.' : 'Say how many gallons went on.');
      if (!wet.length && !zone.beds?.length && all.length && planted.length) throw Error('Leave at least one bed watered.');
      if (served.length && !left.length) throw Error('Leave at least one bed watered.');
      if (fed === 'feed' && !dosatron && !skipped) throw Error('Choose the Dosatron that fed it.');
      const feed = skipped || !fed ? null : fed === 'plain' ? { plain: true } : { id: dosatron.id, part: card.part, treated: card.part ? card.treated : null, ...(card.ratio === '' ? {} : { ratio: card.ratio }) };
      out.row = G.run(eng(), book, { zone, beds, at: new Date(start).toISOString(), minutes: ran, gallons: metered, planned: card.planned, status: card.status, source: card.source, estimate: card.estimate, feed });
      out.group = { id: out.row.job, chosen: out.row, reports: [out.row], unsettled: [] };
      out.amount = G.amountOf(eng(), out.group);
      out.delivery = W.feedDelivery(out.group);
      out.there = G.startsWith(book, out.row).length > 0;
      if (out.amount.gallons === null) out.why = G.flowOf(eng(), book, zone, beds, day).why;
    } catch (error) {
      out.wrong = error.message;
    }
    return out;
  }
  /** The farm's Dosatrons, without those of a part left out. */
  const tanks = book => D.seen(book, App.state.plan, App.shows());
  /** What feeds the beds watered, by today's set-up. Crates and towers are fed as the garden they stand in. */
  const usual = (id, wet, book) => D.sourceOfAll(book, App.state.plan.beds.filter(bed => bed.gardenId === id && bed.active !== false && (!wet.length || wet.includes(bed.id))));
  /** The feed a card opens with: what the tanks held as the water started. Not said where a Dosatron has no mix yet, so the watering can be kept without one. */
  function offer(book, source, start) {
    if (source.plain || D.ranDry(book, source.dosatron, start)) return 'plain';
    try {
      D.fed(book, source.dosatron, 'whole', D.scaleThen(book, source.dosatron, start), null, start);
      return 'feed';
    } catch {
      return '';
    }
  }

  /** Once a figure is typed, all of the card but its fields is worked out again. now: how the card stands, worked out once for its parts. */
  function writePage(v) {
    v.card = at.card;
    const { card } = v;
    let now = said(v);
    live = [[h('i'), () => {
      now = said(v);
      return null;
    }]];
    const set = change => {
      Object.assign(card, change, { wrong: '', same: false });
      v.ctx.redraw();
    };
    const parts = { v, card, set, now: () => now };
    const long = [v.phone ? null : h('p', card.by === 'minutes' ? 'How long did the water run?' : 'How many gallons went on?'),
      card.status === 'Skipped' ? h('p.np-w-skipped', 'Skipped') : dial(card.by === 'minutes' ? 'Minutes' : 'Gallons', card[card.by], 5, figure => Object.assign(card, { [card.by]: figure, wrong: '', same: false }), { unit: card.by === 'minutes' ? 'min' : 'gal', big: true, hook: 'gw-figure', none: '0' }),
      card.status === 'Skipped' ? null : choice('Minutes or gallons', [['minutes', 'Minutes'], ['gallons', 'Gallons']], card.by, by => set(by === card.by ? {} : { by, gallons: by === 'gallons' ? card.gallons : '' }), 'gw-by'),
      slot(h('div.np-w-three-figs'), () => figures(now))];
    const when = [choice('When', [['now', 'Just now'], ['morning', 'This morning'], ['earlier', 'Earlier']], card.when, to => set({ when: to, earlier: card.earlier || local(Date.now() - 86400000).slice(0, 11) + '07:00' }), 'gw-when'),
      card.when === 'now' ? null : h('label.np-w-field', h('span', 'Started at'), h('input.np-input', { type: card.when === 'morning' ? 'time' : 'datetime-local', value: card.when === 'morning' ? card.morning : card.earlier, dataset: { hook: 'gw-start' }, oninput: e => {
        Object.assign(card, { [card.when]: e.target.value, wrong: '', same: false });
        typed();
      } }))];
    const feedSides = v.book && tanks(v.book).length && card.status !== 'Skipped' ? slot(h('div.np-w-fed'), () => choice('Feed', [['plain', 'Plain water'], ['feed', 'With feed']], now.fed, fed => set({ fed }), 'gw-feed')) : null;
    const goal = slot(h('div.np-w-week-feed'), () => weekFeed(parts));
    const save = [slot(h('div.np-w-wrong', { role: 'alert' }), () => trouble(parts)), key('Save', () => keep(parts), { hook: 'gw-save', look: 'go', big: true, shut: v.shut })];
    const bedsPart = slot(h('div.np-w-run'), () => (v.phone || now.all.length > 16 ? bedTiles(parts) : bedStrips(parts)));
    const more = [key(card.more ? 'Less about it' : 'More about it', () => set({ more: !card.more }), { hook: 'gw-more-about', look: 'quiet' }), card.more ? moreAbout(parts) : null];
    if (!v.phone) {
      const panel = tanks(v.book).length && card.status !== 'Skipped' ? slot(h('aside.np-w-dosa'), () => dosatronPanel(parts)) : null;
      return [h('div.np-w-two', h('section.np-card.np-w-water', { 'aria-label': 'The beds it watered', 'data-fed': String(!!panel) }, panel, h('div', valves(parts), bedsPart)),
        h('section.np-card.np-w-side', { 'aria-label': 'The watering' }, long, when, feedSides ? [h('hr'), feedSides, goal] : goal, more[1], h('footer', save, more[0])))];
    }
    return [h('section.np-card.np-w-side', { 'aria-label': 'The watering' }, long), h('section.np-card.np-w-side', { 'aria-label': 'The beds it watered' }, valves(parts), bedsPart),
      h('section.np-card.np-w-side', { 'aria-label': 'When and what' }, when, feedSides, tanks(v.book).length && card.status !== 'Skipped' ? slot(h('div.np-w-dosa'), () => dosatronBrief(parts)) : goal, more), h('footer.np-w-foot', save)];
  }
  function figures(now) {
    const { amount, row } = now, figure = (value, words) => h('p', h('b', value), h('small', words)), total = now.all.length;
    if (now.skipped) return h('p.np-w-said', 'It is written down as skipped: no water, and nothing asked again for that day.');
    return [figure(amount && amount.gallons !== null ? gallons(amount.gallons) : '–', !row || amount.gallons !== null ? (row?.meter != null ? 'metered' : 'worked out') : now.why ? 'not known' : 'left unknown'),
      figure(amount && amount.inches !== null ? inches(amount.inches) : '–', 'on average'), figure(count(now.wet.length, 'bed'), `of ${total}`), now.why ? h('p.np-w-said', `${now.why}. Give the gallons, or set up its drip lines.`) : null];
  }
  /** Which valve ran, where the garden has more than one. */
  function valves({ v, card, set }) {
    const zones = W.values(v.book.zones).filter(z => z.gardenId === v.id);
    if (!zones.length || (zones.length === 1 && zones[0].beds?.length)) return null;
    const sides = [...zones.map(z => [z.id, root.LRFUI.own(z.name)]), ['', 'The whole garden']], pick = zoneId => set({ zoneId, off: new Set() });
    if (!v.phone && sides.length < 5) return choice('Which valve', sides, card.zoneId, pick, 'gw-valve');
    return h('div.np-w-which', { role: 'group', 'aria-label': 'Which valve', dataset: { hook: 'gw-valve' } }, sides.map(([id, name]) => key(name, () => pick(id), { on: card.zoneId === id })));
  }
  /** What stands in a bed on the day it was watered, for its photo and its name. */
  function inBed(bed, day) {
    const p = W.bedLinesOn(eng(), bed, dated(day)).plantings[0], crop = p && eng().crop(p.cropId);
    return crop ? { name: crop.name, tile: () => P.tile({ varietyId: p.varietyId, cropId: p.cropId, color: eng().cropColor(crop), label: App.cropLabel(p) }) } : null;
  }
  /** One bed to press: it was watered, or it was left out. An open bed, or one another valve waters, isn't pressed. */
  function bedKey({ card, set, now }, bed, body) {
    const { served, wet, planted } = now(), on = wet.includes(bed.id), can = served.includes(bed.id) && planted.includes(bed.id);
    return h('button', { type: 'button', 'aria-pressed': String(on), disabled: !can, 'aria-label': `Bed ${bed.bed}${can ? on ? ', watered' : ', not watered' : planted.includes(bed.id) ? ', on another valve' : ', open'}`, dataset: { hook: 'gw-bed', bed: bed.id }, onclick: () => {
      const off = new Set(card.off);
      if (!off.delete(bed.id)) off.add(bed.id);
      set({ off });
    } }, body);
  }
  /** Where each drip line lies across a bed as it is drawn, one clean line each. */
  const LIES = { 1: [50], 2: [34, 66], 3: [28, 50, 72], 4: [26, 42, 58, 74] };
  /** The pipe from the Dosatron's outlet, over to the heads of the beds and up or down to them. low: a row of valves stands over the beds. */
  function pipe(d, low) {
    const wide = D.isPair(d) ? 72 : 98, out = 87 * wide / 98 - 12 - (low ? 56 : 0), from = D.isPair(d) ? 76 : 101, up = Math.sign(out), bend = Math.min(8, Math.abs(out) / 2);
    const line = bend < 3 ? `M0 2H${from}` : `M0 ${out}H${from - 33 - bend}q${bend} 0 ${bend} ${-up * bend}V${2 + up * bend}q0 ${-up * bend} ${bend} ${-up * bend}H${from + 2}`;
    return s('svg.np-w-pipe', { width: from + 2, height: 1, 'aria-hidden': 'true', style: { left: `${-from}px` } }, s('path', { d: line }));
  }
  /** A garden's beds side by side, each with its drip lines and what stands in it, and the crops' names under them. dayOf(bed): the day it is drawn on. keyOf(bed, body, open) is the bed's own key; over: what lies over them. */
  function bedRow(all, dayOf, linesOf, keyOf, { over, picked } = {}) {
    const beds = all.map(bed => ({ bed, holds: inBed(bed, dayOf(bed)), lines: linesOf(bed) || 0 })), names = [];
    for (const { bed, holds } of beds) {
      const name = holds ? holds.name : 'Open', quiet = picked ? !picked(bed) : !holds, last = names.at(-1);
      if (last?.name === name && last.quiet === quiet) last.wide++;
      else names.push({ name, wide: 1, quiet });
    }
    return [h('div.np-w-strips', { style: { '--np-beds': all.length } }, over, beds.map(({ bed, holds, lines }) =>
      keyOf(bed, [h('b', String(bed.bed)), h('span', (LIES[lines] || Array.from({ length: lines }, (_, i) => 100 * (i + 1) / (lines + 1))).map(x => h('i', { style: { left: `${x}%` } }))), holds ? holds.tile() : null], !holds))),
    h('div.np-w-names', { style: { '--np-beds': all.length } }, names.map(x => h('span', { 'data-quiet': String(x.quiet), style: { gridColumn: `span ${x.wide}` } }, x.name)))];
  }
  function bedStrips(parts) {
    const { all, day, planted, dosatron, skipped } = parts.now();
    return [h('p', planted.length ? 'Press a bed you didn’t water.' : all.length ? 'Nothing is planted here on that day.' : 'This garden has no soil beds.'),
      all.length ? bedRow(all, () => day, bed => W.bedLinesOn(eng(), bed, dated(day)).lines, (bed, body) => bedKey(parts, bed, body), { over: dosatron && !skipped ? pipe(dosatron, valves(parts)) : null }) : null];
  }
  function bedTiles(parts) {
    const { all, day, planted } = parts.now();
    return [h('p', planted.length ? 'Press a bed you didn’t water.' : 'Nothing is planted here on that day.'), h('div.np-w-bed-tiles', all.map(bed => bedKey(parts, bed, [h('b', String(bed.bed)), inBed(bed, day)?.tile()])))];
  }
  /** What the year stands at with this watering in it. The pounds are the whole week's. */
  function weekFeed({ v, now }) {
    if (now().fed === 'plain') return h('p.np-w-said', 'No feed went in with this watering.');
    const { row, skipped } = now(), after = row && !skipped ? v.ctx.fed(v.id, W.put(v.book, 'reports', { ...row, id: 'this watering', job: W.nextJob(v.book, row.job), entered: row.at })) : v.fed, words = k => [h('small', h('b', pounds(after.week[k])), ' lb/acre'), v.phone ? null : h('small', 'this week')];
    return [h('button.np-w-goal', { type: 'button', dataset: { hook: 'gw-goals' }, onclick: () => {
      Object.assign(at, { show: 'goals', goals: null });
      v.ctx.redraw();
    } }, h('b', after.goal ? 'The year’s goal, met so far' : 'This week'), P.icon('right')), rings(after, words, v.fed)];
  }
  /** Its make, in the way it is read on a bag: the feed named first, with the scale it is set to. */
  function feedOf(d, book) {
    const product = D.isPair(d) ? D.FORMULAS[d.formula]?.name : book.products?.[d.productId]?.name || D.PRODUCTS?.[d.productId]?.name;
    return product || 'Its mix isn’t set';
  }
  const rig = (d, off, wide, full) => h('div.np-w-rig', { 'data-off': String(off) }, root.LRFFeedView.rig(d.id, wide, full));
  /** What went down the lines, as the tanks stood when it ran: an old mix not used up yet, or one tank of a pair run out, isn't what the set-up says. */
  function wentIn(book, { dosatron: d, row }) {
    const feed = row?.feed;
    return feed?.stock ? { ratio: feed.ratio, ...W.stockConcentration(feed.stock, feed.ratio) } : { ratio: d.ratio, ...D.strength(book, d) };
  }
  function dosatronPanel({ v, now }) {
    const { dosatron: d, fed, delivery, day } = now();
    if (!d) return [h('b', 'Which Dosatron?'), h('small', 'The farm has several. Choose the one that fed it under More about it.')];
    const off = fed !== 'feed', { n, p, k, ratio } = wentIn(v.book, now()), ppm = (value, name) => h('p', h('b', value === null ? '–' : num(value, 0)), h('span', name)), left = G.tankLeft(v.book, d);
    const used = delivery?.stockGallons ? Object.values(delivery.feed.stock).reduce((sum, x) => sum + x.lb, 0) * delivery.stockGallons : null, after = left && day >= v.day ? Math.max(0, left.gallons - (delivery?.stockGallons || 0)) : null;
    return [rig(d, off, D.isPair(d) ? 72 : 98, after === null ? null : after / left.of), h('b', d.name), h('small', D.isPair(d) ? 'Dosatron, two tanks' : 'Dosatron'), h('hr'), off ? [h('b', fed ? 'Turned off' : 'Was feed on?'), h('small', fed ? 'for this watering' : 'Say Plain water or With feed.')] : [
      h('p.np-w-line', h('b', feedOf(d, v.book)), h('small', `1 to ${num(ratio)}`)), h('div.np-w-ppm', ppm(n, 'N'), ppm(p, 'P'), ppm(k, 'K'), h('small', 'ppm in the water')),
      used === null ? null : h('p.np-w-line', h('small', 'This watering'), h('b', used < 1 ? `${num(used * 16, 1)} oz` : `${num(used, 1)} lb`)), after === null ? null : h('p.np-w-line', h('small', 'Left in tank'), h('b', gallons(after)))],
    h('button.np-key', { type: 'button', 'data-look': 'white', dataset: { hook: 'gw-to-feed' }, onclick: () => v.ctx.feed(d.id) }, 'Open in Feed', P.icon('right'))];
  }
  function dosatronBrief(parts) {
    const { v, now } = parts, { dosatron: d, fed } = now(), off = fed !== 'feed';
    if (!d) return [h('p', h('b', 'Which Dosatron?'), h('small', 'Choose it under More about it.'))];
    const { n } = wentIn(v.book, now()), left = G.tankLeft(v.book, d);
    return [rig(d, off, D.isPair(d) ? 32 : 50, left && left.gallons / left.of), h('div', h('button.np-w-goal', { type: 'button', dataset: { hook: 'gw-to-feed' }, onclick: () => v.ctx.feed(d.id) }, h('span', h('b', d.name), h('small', off ? (fed ? 'Turned off for this watering' : 'Was feed on?') : `${feedOf(d, v.book)}${n === null ? '' : `, N ${num(n, 0)} ppm`}`)), P.icon('right')), weekFeed(parts))];
  }
  /** What is rarely said: how it ended, its other figure, its plan, whose word it is, and the feed's own details. */
  function moreAbout({ v, card, set, now }) {
    const { dosatron: d, fed, list, skipped } = now(), put = change => {
      Object.assign(card, change, { wrong: '', same: false });
      typed();
    };
    const figure = (name, value, change, { hook, words }) => h('label.np-w-field', h('span', name, words ? h('small', words) : null), h('input.np-input', { type: 'number', inputmode: 'decimal', min: 0, step: 'any', value: String(value), dataset: { hook }, oninput: e => put(change(e.target.value === '' ? '' : Number(e.target.value))) }));
    return h('div.np-w-about', choice('How it ended', [['Completed', 'Ran through'], ['Interrupted', 'Cut short'], ['Skipped', 'Skipped']], card.status, status => set({ status }), 'gw-status'),
      skipped ? null : card.by === 'minutes' ? figure('Gallons on a meter', card.gallons, gallons => ({ gallons }), { hook: 'gw-gallons' }) : figure('Minutes it ran', card.ran, ran => ({ ran }), { hook: 'gw-ran', words: 'Empty if not known' }), figure('Minutes planned', card.planned, planned => ({ planned }), { hook: 'gw-planned' }),
      choice('Who says so', [['Grower observation', 'You saw it'], ['Controller record', 'Its clock’s record']], card.source, source => set({ source }), 'gw-source'),
      skipped || card.by !== 'minutes' || card.gallons !== '' ? null : h('label.np-w-field', h('span', 'Work out the gallons', h('small', 'Off, they are left unknown')), (toggle => {
        toggle.dataset.hook = 'gw-estimate';
        return toggle;
      })(P.toggle('Work out the gallons', () => set({ estimate: !card.estimate }), card.estimate))),
      fed === 'feed' && !skipped ? [list.length > 1 ? choice('Which Dosatron', list.map(x => [x.id, root.LRFUI.own(x.name)]), d?.id || '', dosatron => set({ dosatron }), 'gw-dosatron') : null,
        d ? figure('Its dial, 1 to', card.ratio, ratio => ({ ratio }), { hook: 'gw-ratio', words: `As set, 1 to ${num(d.ratio)}` }) : null,
        choice('How much was fed', [['all', 'All of it'], ['part', 'Part of it']], card.part ? 'part' : 'all', part => set({ part: part === 'part' }), 'gw-part'), card.part ? figure('Gallons with feed', card.treated, treated => ({ treated }), { hook: 'gw-treated', words: 'Empty if not known' }) : null] : null);
  }
  /** What stands in the way of saving, once Save was pressed, and the way on where the garden was already watered at that minute. */
  function trouble(parts) {
    const { card, now } = parts;
    if (now().there && !now().wrong) return [h('p', `A watering here already starts at ${clock(now().start)}. Change when this one started, or add this to it as a second report.`), key('Add it to that one', () => {
      card.same = true;
      keep(parts);
    }, { hook: 'gw-same', shut: parts.v.shut })];
    return card.wrong ? h('p', card.wrong) : null;
  }
  function keep(parts) {
    const { v, card } = parts;
    typed();
    const now = parts.now(), stamp = new Date().toISOString();
    try {
      if (now.wrong) throw Error(now.wrong);
      const row = G.entered(v.book, now.row, { id: App.uid(), at: stamp, same: card.same }), after = W.put(v.book, 'reports', row), group = W.groups(after, 'run').find(g => g.reports.some(r => r.id === row.id));
      const water = W.water(group), words = group.unsettled.length ? 'It disagrees with the one already there' : row.status === 'Skipped' ? 'Skipped' : water.gallons === null ? 'Gallons not known' : gallons(water.gallons);
      if (!v.ctx.report(row, `Watering written down · ${words} · ${v.name}`)) return;
      Object.assign(at, { show: 'got', card: null, entry: group.unsettled.length ? group.id : '' });
      v.ctx.redraw();
      document.getElementById('waterView').scrollTop = 0;
    } catch (error) {
      card.wrong = error.message;
      typed();
    }
  }

  // ── which garden ──
  function pickPage(v) {
    const last = new Map(W.groups(v.book, 'run').map(g => [g.chosen.gardenId, g.chosen.at])), when = id => (W.hasTime(last.get(id) || '') ? `Watered ${monthDay(E.farmDayOf(last.get(id), E.farmTimeZone(App.state.plan)))}` : '');
    const list = v.ctx.gardens().sort((a, b) => String(last.get(b.id) || '').localeCompare(String(last.get(a.id) || '')));
    return [h('section.np-card.np-w-pick', { 'aria-label': 'Which garden' }, h('h3', 'Which garden?'), list.map(g => h('button', { type: 'button', dataset: { hook: 'gw-garden', garden: g.id }, onclick: () => {
      Object.assign(at, { id: g.id, show: at.to }, at.to === 'zone' ? { zone: root.LRFZoneView.fresh(g.id, { station: at.zone.from }) } : { card: fresh(g.id, '', at.day) });
      v.ctx.redraw();
    } }, h('b', nameOf(g.id)), h('small', when(g.id)), P.icon('right'))))];
  }

  // ── the page ──
  function look(ctx) {
    const book = App.state.plan.lrfNext?.waterFeed || {}, day = E.farmDayOf(Date.now(), E.farmTimeZone(App.state.plan)), phone = P.onPhone(), base = { ctx, book, day, phone, id: at.id, shut: !!App.windowState(), name: at.id && gardenOf(at.id) ? nameOf(at.id) : 'Water',
      ahead: App.planYear() > Number(day.slice(0, 4)) ? App.planYear() : 0 };
    if (at.show === 'pick') return base;
    if (at.show === 'shelf') return { ...base, shelf: at.shelf, name: 'Fertilizer' };
    if (at.show === 'tests') return { ...base, tests: at.tests, name: !at.id ? 'The whole farm' : gardenOf(at.id) ? nameOf(at.id) : 'A former garden', fed: ctx.gardens().some(g => g.id === at.id) ? ctx.fed(at.id) : null };
    if (at.show === 'zone') return { ...base, zone: at.zone };
    if (at.show === 'meters') return { ...base, meter: at.meter };
    base.fed = ctx.fed(at.id);
    if (at.show === 'write') return base;
    // a season planned ahead has no water yet, so until it begins the page shows the year it is
    const year = Math.min(App.planYear(), Number(day.slice(0, 4))), season = G.season(eng(), book, at.id, day, year), week = G.thisWeek(eng(), book, at.id, day, ctx.weather());
    return { ...base, season, week, before: G.weeksBefore(eng(), book, at.id, season.weeks.slice(0, -1), ctx.kept), entries: G.entries(eng(), book, at.id, ctx.tests(at.id)) };
  }
  const WORDS = { got: 'What it got', goals: 'What it got', write: 'Write down a watering', zone: 'Set up a zone', shelf: 'On the shelf', tests: 'Tests' };
  /** What the pages opened from here draw with. to(id, zone): the page moves on to another zone, in this garden or another. go(id): to another garden. */
  const tools = { key, choice, dial, rings, slot, typed, inBed, bedRow, count, inches, gallons, to: (id, zone) => Object.assign(at, { id, zone }), go: id => (at.id = id), nameOf: id => (gardenOf(id) ? nameOf(id) : 'a former garden'), shelf: toShelf, goals: v => beside(v, { show: 'goals', goals: null }) };
  /** Draws the page into its place. Gives false, and draws nothing, once its garden is gone from the farm or switched off. */
  function render(host, ctx) {
    if (!(['pick', 'tests'].includes(at.show) || (at.show === 'shelf' && !at.id)) && !ctx.gardens().some(g => g.id === at.id)) {
      shut();
      return false;
    }
    live = [];
    const v = look(ctx), held = root.LRFDosatronView.focused(host), inside = at.from === 'got' && ['write', 'zone', 'meters', 'shelf', 'tests'].includes(at.show);
    const back = at.show === 'meters' && (at.meter.mode !== 'look' || at.meter.face) ? () => {
      root.LRFSoilMeterView.back(at.meter);
      ctx.redraw();
    } : at.show === 'shelf' && at.shelf.face ? () => {
      root.LRFFertShelfView.back(at.shelf);
      ctx.redraw();
    } : at.show === 'tests' && at.tests.face ? () => {
      root.LRFTestsView.back(at.tests);
      ctx.redraw();
    } : inside || (at.show === 'goals' && v.phone) ? () => {
      Object.assign(at, { show: 'got', card: null, goals: null, zone: null, meter: null, shelf: null, tests: null });
      ctx.redraw();
    } : leave;
    v.done = back;
    const page = { got: gotPage, goals: gotPage, write: writePage, zone: x => root.LRFZoneView.page(x, tools), meters: x => root.LRFSoilMeterView.page(x, tools), shelf: x => root.LRFFertShelfView.page(x, tools), tests: x => root.LRFTestsView.page(x, tools), pick: pickPage }[at.show](v), words = at.show === 'goals' && v.phone ? titled(goalWords(v)) : at.show === 'meters' ? root.LRFSoilMeterView.heading(at.meter) : WORDS[at.show === 'pick' ? at.to : at.show];
    host.toggleAttribute('data-phone', v.phone);
    host.replaceChildren(h('div.np-w-garden', { dataset: { show: at.show, garden: at.id } }, [head(v, words, back), page].flat(Infinity).filter(Boolean)));
    held();
    return true;
  }
  root.LRFGardenWaterView = { open, isOpen, working, shut, render };
})(window);
