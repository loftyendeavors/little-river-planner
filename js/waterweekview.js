/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Water, This week (#858): what waits for a yes, what last week left over, the zone pressed, and every zone's minutes from now to Sunday.
 * Its figures are weekWater's and needsYou's (js/farmweek.js); the page works none out. js/waterview.js hands it the rest: the clocks as
 * last read, the leak report with its cards, and the ways to Feed, Clocks and the records.
 * A yes is kept in the plan. Nothing on this page reaches a clock. */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, P = root.LRFParts, A = root.LRFAdviceLog, K = root.LRFWalkLog, FW = root.LRFFarmWeek;
  const F = root.LRFCore, E = root.LRFEquipment, H = root.LRFHydrawise;
  const { h, s, num } = UI;
  const book = () => App.state.plan.lrfNext?.waterFeed || {};
  const now = () => new Date().toISOString();

  // ── what is open on the page ──
  // pressed: the zone or the leak whose card is open. leftOut: zones kept out of a group's yes. open: rows and notes unfolded.
  const at = { pressed: '', sheet: false, leftOut: new Set(), open: new Set() };
  const flip = (set, key) => (set.has(key) ? set.delete(key) : set.add(key));

  // ── words ──
  const dated = iso => root.LRFEngine.s2d(iso);
  const weekday = (iso, style = 'long') => dated(iso).toLocaleDateString('en-US', { weekday: style });
  const monthDay = iso => dated(iso).toLocaleDateString('en-US', { month: 'long', day: 'numeric' });
  const count = (n, word) => n + ' ' + word + (n === 1 ? '' : 's');
  const TONE = { 'Too dry': 'hot', 'Getting dry': 'amb', Ideal: 'good', 'Too wet': 'blu' };
  /** Minutes a day. A bag takes many short runs, and the length of one is what is set on its clock. */
  const minutesOf = w => (w.minutesADay == null ? 'Not set' : w.runsADay > 3 ? `${num(w.minutesARun)} min × ${w.runsADay} runs` : `${num(w.minutesADay)} min`);
  function movedTo(row) {
    const { lastWeek: was, thisWeek: is } = row;
    const same = !was || (was.minutesADay === is.minutesADay && was.runsADay === is.runsADay);
    if (!same && was.runsADay > 3 && is.runsADay > 3 && was.minutesARun === is.minutesARun) return `${num(is.minutesARun)} min × ${was.runsADay} → ${is.runsADay} runs`;
    return same ? minutesOf(is) : `${is.runsADay > 3 || was.runsADay > 3 ? minutesOf(was) : num(was.minutesADay)} → ${minutesOf(is)}`;
  }
  const gardenOf = id => App.state.plan.gardens.find(g => g.id === id);
  const placeOf = id => (gardenOf(id) ? root.LRFHouses.short(gardenOf(id)) : 'Former garden');
  const nameOf = z => (z.name.toLowerCase().includes(placeOf(z.gardenId).toLowerCase()) ? z.name : `${placeOf(z.gardenId)}, ${z.name}`);
  root.LRFZoneNames = { nameOf, placeOf };   // for a look-up
  /** A zone's name under its own house's name, which is not said twice. */
  function shortName(z) {
    const place = placeOf(z.gardenId);
    const rest = z.name.toLowerCase().startsWith(place.toLowerCase()) ? z.name.slice(place.length).replace(/^[\s,·:-]+/, '') : z.name;
    return rest ? rest[0].toUpperCase() + rest.slice(1) : z.name;
  }

  // ── what is read ──
  let kept = null, told = null;   // told: the clocks as they last answered, for a page that does not ask them itself
  /** The week, and what waits in it. It takes a moment on a phone, so it is read again only when the plan, the day, the weather or the clocks change. */
  function reading(status = told) {
    told = status;
    const eng = App.state.engine, day = E.farmDayOf(Date.now(), E.farmTimeZone(App.state.plan));
    const opts = FW.weekOpts(eng, day);
    if (status?.configured && Array.isArray(status.controllers)) opts.clocks = { controllers: status.controllers.map(c => ({ name: c.name })) };
    const mark = JSON.stringify([day, opts.houseAir, opts.forecast, opts.clocks]);
    if (kept?.eng !== eng || kept.mark !== mark) {
      kept = { eng, mark, day, forecast: !!opts.forecast, days: opts.forecast?.days || [], rain: !!opts.forecast?.days?.some(d => Number.isFinite(d.rainIn)), week: FW.weekWater(eng, day, opts), needs: FW.needsYou(eng, day, opts) };
    }
    return kept;
  }
  /** One look at the page: its zones, each with the extra run it asks for, and what needs the grower, numbered in the order it stands. */
  function look(ctx) {
    const read = reading(ctx.status), { week, needs, day } = read, shows = App.shows();
    const seen = id => gardenOf(id) && shows.garden(gardenOf(id));
    const zones = week.rows.filter(row => row.gardens.some(seen)).map(row => ({ id: row.zoneId, name: row.name, gardenId: row.gardenId, row }));
    const byId = new Map(zones.map(z => [z.id, z]));
    const waits = week.zoneIds.filter(id => byId.has(id) && !week.approved?.zoneIds.includes(id));
    const asks = [];
    if (waits.length) asks.push({ kind: 'week', key: 'week', zoneIds: waits });
    // An extra run is sized on the week's minutes, so none is asked for until those are approved: the two would water the same dry soil twice.
    let later = 0;
    for (const item of needs.items) {
      const mine = item.zones.filter(z => byId.has(z.zoneId) && (!waits.length || z.answer));
      later += waits.length ? item.zones.filter(z => byId.has(z.zoneId) && !z.answer).length : 0;
      if (mine.length) asks.push({ kind: 'extra', key: item.cause, item, zones: mine.map(z => ({ ...byId.get(z.zoneId), ask: z })) });
    }
    for (const leak of ctx.alerts.items.filter(x => seen(x.gardenId))) asks.push({ kind: 'leak', key: 'leak:' + leak.zoneIds.join(), leak });
    for (const task of ctx.alerts.tasks.filter(x => seen(x.gardenId))) asks.push({ kind: 'task', key: 'task:' + task.kind + (task.zoneId || ''), task });
    let n = 0;
    asks.forEach(ask => {
      ask.done = ask.kind === 'extra' && ask.zones.every(z => z.ask.answer);
      ask.n = ask.done ? 0 : ++n;
      for (const z of ask.zones || []) {
        const zone = byId.get(z.id);
        if (!zone.ask || !z.ask.answer) Object.assign(zone, { ask: z.ask, item: ask.item, among: ask.zones, n: ask.n });
      }
    });
    const offline = H.offline(ctx.status);
    return { ctx, day, read, week, zones, byId, asks, waits, later, offline, shut: !!App.windowState(), phone: document.body.classList.contains('phone'),
      sunday: root.LRFEngine.d2s(root.LRFEngine.addDays(dated(week.monday), 6)), carried: needs.carried.filter(x => seen(x.gardenId)), toTodo: needs.toTodo.filter(x => seen(x.gardenId)) };
  }
  const dayWord = (v, iso, style) => (iso === v.day ? 'today' : weekday(iso, style));
  /** Where a zone stands on Sunday, left on its minutes. */
  const sundayOf = z => (z.ask && !z.ask.answer ? z.ask.left : z.row.ends);
  const approvedOn = v => 'Approved ' + (d => (d === v.day ? 'today' : weekday(d)))(E.farmDayOf(Date.parse(v.week.approved.at), E.farmTimeZone(App.state.plan)));

  // ── what a press keeps ──
  /** A key with its hook. */
  function key(words, press, { hook, ...look }) {
    const el = P.key(words, press, look);
    el.dataset.hook = hook;
    return el;
  }
  function approveWeek(v) {
    const { zones, days, houses } = v.week.approval;
    const mine = Object.fromEntries(Object.entries(zones).filter(([id]) => v.byId.has(id) || v.week.approved?.zoneIds.includes(id)));
    v.ctx.save(A.approveWeek(book(), v.day, { zones: mine, days, houses, at: now() }), `Approved the week: ${count(Object.keys(mine).length, 'zone')}`);
  }
  const undoWeek = v => v.ctx.save(A.undoApproval(book(), v.day, { at: now() }), 'Took back the week’s approval');
  /** One answer to the extra run of some zones: approved, declined (left as it is until its reason changes) or open (taken back). on: the day it runs, where the grower waters before the day asked for. */
  function answer(v, item, zones, fate, on = item.on) {
    const stamp = now(), who = zones.length === 1 ? nameOf(zones[0]) : count(zones.length, 'zone');
    const next = zones.reduce((b, z) => A.answerOneOff(b, z.gardenId, v.day, { zoneId: z.id, reason: item.reason, on, fate, minutes: z.ask.minutes, at: stamp }), book());
    // the zones left out ask by themselves once no other is waiting
    const rest = item.zones.filter(x => !x.answer && !x.blockedBy && !zones.some(z => z.id === x.zoneId)).map(x => outKey(item, { id: x.zoneId }));
    if (rest.every(x => at.leftOut.has(x))) rest.forEach(x => at.leftOut.delete(x));
    v.ctx.save(next, { approved: 'Approved an extra run: ', declined: 'Left as it is: ', open: 'Took back the extra run: ' }[fate] + who);
  }
  const outKey = (item, z) => item.cause + '|' + z.id;
  const isOut = (item, z) => at.leftOut.has(outKey(item, z));
  function press(v, what) {
    at.pressed = what;
    at.sheet = v.phone;
    v.ctx.redraw();
    if (!v.phone) document.querySelector('.np-w-zone')?.scrollIntoView({ block: 'nearest' });
  }
  function unfold(v, what) {
    flip(at.open, what);
    v.ctx.redraw();
  }

  // ── its drawn parts ──
  const badge = (n, pale) => h('i.np-w-no', { 'data-pale': !!pale }, String(n));
  /**
   * Which way a zone's water goes from last week to this one: one chevron a little, two a lot, two bars no change. It is pale, the look of
   * one reading: the planner has no figure yet for whether a zone's readings agree.
   */
  function way(change) {
    const lines = { more: ['M33 {a}l7-6l7 6', [22, 14], [18]], less: ['M33 {a}l7 6l7-6', [10, 18], [13]] }[change.way];
    const signs = lines ? lines[change.lot ? 1 : 2].map(y => lines[0].replace('{a}', y)).join('') : 'M33 12.5h14M33 19.5h14';
    return s('svg', { class: 'np-w-way', viewBox: '0 0 56 32', role: 'img', 'aria-label': wayWords(change) },
      s('path', { d: 'M18 7c4.5 5.5 6.5 8 6.5 11.5a6.5 6.5 0 0 1-13 0c0-3.5 2-6 6.5-11.5Z' }), s('path', { d: signs, fill: 'none' }));
  }
  const wayWords = c => (c.way === 'same' ? 'No change' : `${c.way === 'more' ? 'More' : 'Less'}, ${c.lot ? 'a lot' : 'a little'}`);
  /** A place on the scale from dry to wet, 0 to 100. Too dry ends at 30 and Ideal at 85, whatever a zone's own refill point is, so the zones read down one line. */
  const placeOn = (level, refill) => 100 * (level < refill ? Math.max(0.03, 0.3 - (refill - level) / 100) : level < F.IDEAL_TOP_PCT
    ? 0.3 + 0.55 * (level - refill) / (F.IDEAL_TOP_PCT - refill) : 0.85 + 0.15 * Math.min(1, (level - F.IDEAL_TOP_PCT) / (100 - F.IDEAL_TOP_PCT)));
  const spot = (kind, x, tone) => h('i', { dataset: { kind, tone: tone || '' }, style: { left: x + '%' } });
  const reach = (from, to, tone) => h('i', { dataset: { kind: 'reach', tone }, style: { left: Math.min(from, to) + '%', width: Math.abs(to - from) + '%' } });
  /** A zone on one line: the black mark is now, the ring is Sunday on its minutes, the full ring Sunday with the extra run. */
  function soilLine(z) {
    const { row, ask } = z;
    if (!row.now) return h('span.np-w-none', row.why[0]?.text || 'Not worked out');
    const on = level => placeOn(level, row.refill), left = sundayOf(z), more = ask && (ask.answer ? row.ends : ask.ends);
    const tone = left.level < row.refill ? 'hot' : 'good';
    const words = `Now ${num(row.now.level, 0)}%, ${row.now.state}. Sunday ${num(left.level, 0)}%, ${left.state}` + (more ? `, or ${num(more.level, 0)}%, ${more.state}, with the extra run` : '');
    return h('span.np-w-soil', { role: 'img', 'aria-label': words }, h('i'), h('i'), h('i'),
      !ask?.answer && [reach(on(row.now.level), on(left.level), tone)], more && reach(on(ask.answer ? row.now.level : left.level), on(more.level), 'good'),
      spot('now', on(row.now.level)), !ask?.answer && spot('left', on(left.level), tone), more && spot('more', on(more.level)));
  }
  // ── the zone pressed ──
  /** This week's days as the card shows them: a day gone and a day ahead by its evening, today by the soil as it is now. */
  function daysOf(v, z) {
    const { row, ask } = z, here = row.days.slice(-7), today = here.findIndex(d => d.date === v.day), asked = ask && !ask.answer && !ask.blockedBy ? ask : null;
    return { here, today, asked, left: here.map((d, i) => [i, i === today ? row.now.level : d.pctFull]) };
  }
  /** The answer: how its soil stands and since when, or the day it goes too dry on the minutes it has. */
  function answerOf(v, z) {
    const { row } = z, { state, level } = row.now, { here, today, asked } = daysOf(v, z), dry = here.slice(today).find(d => d.pctFull < row.refill);
    if (dry && level >= row.refill) return { tone: 'hot', words: dry.date === v.day ? 'Dry tonight' : `Dry on ${weekday(dry.date)}`, more: asked ? 'If it’s left alone' : 'On the minutes it has' };
    let from = today;
    while (from > 0 && here[from - 1].state === state) from--;
    const ends = sundayOf(z).state;
    return { tone: TONE[state], words: state, more: state !== 'Too dry' ? (ends === state ? 'It stays so to Sunday' : `${ends} on Sunday`) : from < today ? `Since ${weekday(here[from].date)}` : 'Since this morning' };
  }
  function weekChart(v, z, tall = v.phone ? 172 : 196) {
    const { row } = z, { here, today, asked, left } = daysOf(v, z), percent = level => `${num(level, 0)}%`, sunday = left[6][1], sheets = [{ tone: 'dry', points: [[0, row.refill], [6, row.refill]] }, { tone: 'water', points: left }];
    const pins = [{ x: today, sheet: 1, name: 'Now', figure: percent(row.now.level), look: 'strong' }];
    if (today < 6) pins.push({ x: 6, sheet: 1, name: asked ? 'If left' : 'Sunday', figure: percent(sunday), look: sunday < row.refill ? 'needs' : null });
    if (asked) {
      const on = here.findIndex(d => d.date === z.item.on), after = here.map((d, i) => [i, asked.days.find(x => x.date === d.date).pctFull]).slice(on), foot = Math.min(left[on - 1][1], left[on][1]);
      sheets.unshift({ tone: 'more', points: [[on - 0.5, foot], [on - 0.4, after[0][1]], ...after, [6.5, asked.ends.level]] });   // it runs at the start of its day
      pins.forEach(pin => pin.sheet++);
      pins.push({ x: 6, sheet: 0, name: `+${num(asked.minutes)} min`, figure: percent(asked.ends.level) });
    }
    return P.land({ label: `Usable water left, ${nameOf(z)}. Under ${percent(row.refill)} it is too dry`, air: 'soil', from: -0.5, to: 6.5, tall, at: [today - 0.5, today + 0.5],
      low: Math.max(0, Math.min(row.refill - 14, ...left.map(p => p[1])) - 30), line: { at: row.refill, words: `Dry line ${percent(row.refill)}`, note: row.estimated && tall > 140 ? 'an estimate' : null }, sheets, pins,
      places: here.map((d, i) => [i, weekday(d.date, 'short'), i === today ? 'strong' : null]), rows: [{ cells: left.map(([i, level]) => [i, percent(level), level < row.refill ? 'needs' : 'strong']) }] });
  }
  /** Three totals that say why: what the crop uses, the rain that counts, and the minutes. Under cover, and with no rain in the forecast, it is the water its valve gives. */
  function totals(v, z) {
    const { inches, thisWeek: is, lastWeek: was } = z.row, runs = is.runsADay > 3, figure = (words, under) => h('p', h('b', words), under);
    const before = !was ? '' : was.minutesADay === is.minutesADay && was.runsADay === is.runsADay ? ', as last week' : `, was ${runs && was.minutesARun === is.minutesARun ? was.runsADay : was.runsADay > 3 ? minutesOf(was) : num(was.minutesADay)}`;
    const dry = !v.read.rain || F.houseIds(App.state.engine).includes(z.gardenId);
    return h('div.np-w-totals', inches ? [figure(`${num(inches.drew / 7, 2)} in`, 'used a day'), figure(`${num(dry ? inches.toGoOn : inches.rain, 2)} in`, `${dry ? 'water' : 'rain'} this week`)] : null,
      figure(is.minutesADay == null ? 'Not set' : runs ? `${num(is.minutesARun)} min × ${is.runsADay}` : `${num(is.minutesADay)} min`, (runs ? 'runs a day' : 'a day') + before));
  }
  const weekKey = v => (v.week.approved ? `Approve ${count(v.waits.length, 'more zone')}` : `Approve the week · ${count(v.waits.length, 'zone')}`);
  const undoKey = v => key('Undo', () => undoWeek(v), { hook: 'ww-week-undo', label: 'Undo the week’s approval', shut: v.shut });
  /** What the zone's one key does: the extra run where one is asked, else the farm's week. */
  function zoneYes(v, z) {
    const { ask, item, row } = z, ends = ask && !ask.blockedBy ? `${ask.atMax ? 'Its longest run, ' : ''}${num((ask.answer ? row.ends : ask.ends).level, 0)}% left on Sunday` : '';
    const line = (title, words, ...keys) => h('div.np-w-do', h('p', { 'data-tone': 'good' }, title ? h('b', title) : null, h('small', words)), keys);
    const yes = (words, press, hook) => key(words, press, { hook, look: v.phone ? 'go' : 'pale', big: v.phone, shut: v.shut });
    if (ask?.blockedBy) return h('p.np-w-amb', h('b', 'It needs more water,'), ' and has had all the runs a day it may take.');
    if (ask) {
      const when = dayWord(v, item.on);
      return ask.answer ? line(`${num(ask.minutes)} min more ${when}`, `Approved. ${ends}`, key('Undo', () => answer(v, item, [z], 'open'), { hook: 'ww-zone-undo', shut: v.shut }))
        : line(v.phone ? '' : `Run ${num(ask.minutes)} min more ${when}`, ends, yes(v.phone ? `Approve ${num(ask.minutes)} min ${when}` : 'Approve', () => answer(v, item, [z], 'approved'), 'ww-zone-approve'));
    }
    const max = row.atMax ? 'Held at its longest run. ' : '';
    if (v.waits.includes(z.id)) return line(v.phone ? '' : 'Not approved yet', max + (v.phone ? 'Not approved yet' : `It goes with the week, ${count(v.waits.length, 'zone')}`), yes(v.phone ? weekKey(v) : 'Approve', () => approveWeek(v), 'ww-zone-week'));
    if (v.week.approved?.zoneIds.includes(z.id)) return line(approvedOn(v), max + 'With the farm’s week');
    return row.thisWeek.state === 'held' ? h('p.np-w-said', 'It keeps last week’s minutes.') : null;
  }
  /** The keys under it. Each opens in place; by hand means nothing here starts a clock. Leave out is there while its extra run is one of several. */
  function zoneMore(v, z) {
    const { ask, item, row } = z, beds = book().zones?.[z.id]?.beds || [], meters = E.activePlacements(book()).filter(p => beds.includes(p.bedId));
    const toMeter = p => () => {
      at.sheet = false;
      v.ctx.garden(z.gardenId, { show: 'meters', meter: p.id });
    };
    const tab = (what, words, hook) => key(words, () => {
      const was = at.open.has(what);
      for (const other of ['why', 'hand', 'meters']) at.open.delete(other);
      if (!was) at.open.add(what);
      v.ctx.redraw();
    }, { hook, on: at.open.has(what) });
    const bedName = p => App.state.engine.bedOf(p.bedId)?.bed ?? p.bedId, wanted = (ask && !ask.answer ? ask.atMax : row.atMax)?.wanted;
    const several = ask && !ask.answer && z.among.filter(x => !x.ask.answer && !x.ask.blockedBy).length > 1, why = row.why.map(x => x.text);
    if (ask) why.unshift(whyExtra(item));
    if (wanted) why.push(`It is held at its longest run, and wanted ${num(wanted, 0)} min.`);
    return [h('div.np-w-three', tab('why', 'Why', 'ww-why'), tab('hand', 'By hand', 'ww-hand'), meters.length ? tab('meters', 'Meters ' + meters.length, 'ww-meters') : null, several ? key(isOut(item, z) ? 'Put back' : 'Leave out', () => {
      flip(at.leftOut, outKey(item, z));
      v.ctx.redraw();
    }, { hook: 'ww-zone-out', shut: v.shut }) : null),
      at.open.has('why') ? h('ul.np-w-why', why.map(x => h('li', x))) : null,
      at.open.has('hand') ? h('div.np-w-hand', h('p', 'Run it on its clock or at the valve, then record it. The planner starts nothing.'),
        key('Write down a watering', () => v.ctx.record(z.id), { hook: 'ww-record', shut: v.shut }), key('Open Clocks', () => v.ctx.open('Clocks'), { hook: 'ww-to-clocks' })) : null,
      at.open.has('meters') ? h('div.np-w-hand', meters.map(p => key(`Bed ${bedName(p)}`, toMeter(p), { hook: 'ww-meter' }))) : null];
  }
  const clockOf = row => (row.clock ? `${row.clock}, station ${row.station}` : 'No clock: run by hand') + (row.thisWeek.state === 'draft' ? '. A draft: its clock isn’t on this account yet' : '');
  function zoneBody(v, z) {
    const { row } = z, skips = row.thisWeek.skipDays, says = row.now && answerOf(v, z);
    const got = key(`What ${placeOf(z.gardenId)} got`, () => {
      at.sheet = false;
      v.ctx.garden(z.gardenId);
    }, { hook: 'ww-garden', look: 'quiet' });
    return [says ? [h('div.np-w-answer', { 'data-tone': says.tone }, h('b', says.words), h('small', `${says.more}. ${row.measured ? 'As its meter reads' : 'An estimate, not a reading'}`)), weekChart(v, z)]
      : h('p.np-w-none', row.why[0]?.text || 'Its soil isn’t worked out yet.'),
    totals(v, z), skips.length ? h('p.np-w-said', `No run ${skips.map(d => weekday(d)).join(' or ')}${row.thisWeek.state === 'steer' ? ', for this week’s move' : ''}`) : null, zoneYes(v, z), h('div.np-w-more', zoneMore(v, z)), got];
  }
  /** The card beside the list: the zone pressed, or the leak pressed, with the leak's own card and its place on the farm. */
  function pressedCard(v) {
    const leak = v.asks.find(ask => ask.key === at.pressed)?.leak;
    const z = v.byId.get(at.pressed) || v.asks.flatMap(ask => ask.zones || []).map(x => v.byId.get(x.id))[0] || v.zones.find(x => x.row.now?.state === 'Too dry') || v.zones[0];
    const close = v.phone ? key('', () => {
      at.sheet = false;
      v.ctx.redraw();
    }, { hook: 'ww-close', icon: 'close', label: 'Close' }) : null;
    if (leak) {
      let shown = leak, card = v.ctx.leakCard(leak, v.ctx.alerts.tasks);
      // a drop on the map brings its leak's card; the map stays as it is, with the drop's own words open
      return h('section.np-card.np-w-zone', { 'aria-label': 'Leak' }, h('header', h('h3', 'Leak'), close), card, v.ctx.leakMap(v.ctx.alerts.items, item => {
        if (item === shown) return;
        const next = v.ctx.leakCard(item, v.ctx.alerts.tasks);
        card.replaceWith(next);
        [shown, card] = [item, next];
        at.pressed = v.asks.find(ask => ask.leak === item)?.key || at.pressed;
      }));
    }
    if (!z) return null;
    return h('section.np-card.np-w-zone', { 'aria-label': nameOf(z), dataset: { zone: z.id } }, h('header', h('h3', nameOf(z)), h('small', clockOf(z.row)), close), zoneBody(v, z));
  }

  // ── what needs the grower ──
  /** One thing that needs the grower: its number and words, its one key, and under them what it holds. On a phone the words unfold the rest, or open its card (see). */
  function askRow(v, ask, { title, sign, gain, words, main, others = [], inside = [], see }) {
    const open = !v.phone || at.open.has(ask.key), more = [inside, others.length ? h('div.np-w-keys', v.phone ? null : main, others) : v.phone ? null : h('div.np-w-keys', main)];
    const say = [h('b', title), sign || null, gain ? h('b.np-w-gain', gain) : null, h('small', words)];
    const folds = v.phone && !see && (others.length || inside.length), pressed = folds ? () => unfold(v, ask.key) : v.phone && see;
    return h('div.np-w-ask', { 'data-open': open }, ask.done ? h('i.np-w-no', { 'data-done': true }, P.icon('tick')) : badge(ask.n), pressed ? h('button.np-w-say', { type: 'button', 'aria-expanded': folds ? String(open) : null, dataset: see ? { hook: 'ww-see-leak' } : {}, onclick: pressed }, say) : h('p.np-w-say', say),
      v.phone ? main : null, open && !(v.phone && see) ? h('div.np-w-in', more) : null);
  }
  const weekTitle = v => (v.week.approved ? 'New in the week' : 'The week’s water');
  const taskTitle = task => (task.kind === 'zone-off' ? 'Zone off' : 'Check the flow');
  function extraTitle({ zones }) {
    const houses = F.houseIds(App.state.engine);
    return zones.length === 1 ? nameOf(zones[0]) : `${zones.length} ${zones.every(z => !houses.includes(z.gardenId)) ? 'outside ' : ''}zones`;
  }
  function weekAsk(v, ask) {
    const rows = ask.zoneIds.map(id => v.byId.get(id).row), tally = way_ => rows.filter(r => r.change?.way === way_).length;
    const parts = [[tally('more'), 'more water'], [tally('less'), 'less'], [tally('same'), 'no change']].filter(([n]) => n).map(([n, word]) => `${n} ${word}`);
    const steers = Object.entries(v.week.approval.houses).filter(([, x]) => x.plan?.move?.kind === 'move').map(([id]) => placeOf(id));
    const words = [parts.length ? parts.join(', ') + '.' : '', steers.length ? `With this week’s one move for ${steers.join(' and ')}.` : '',
      v.later ? `${count(v.later, 'zone')} may need an extra run. That comes up once the week is approved.` : ''].filter(Boolean).join(' ');
    return askRow(v, ask, { title: weekTitle(v), gain: count(rows.length, 'zone'), words,
      main: key(v.phone ? 'Approve' : weekKey(v), () => approveWeek(v), { hook: 'ww-approve-week', look: 'go', big: v.phone, shut: v.shut, label: v.phone ? weekKey(v) : null }) });
  }
  const FELL_BY = { estimate: ' What fell is a radar estimate, not a gauge’s reading.', forecast: ' Nobody has measured what fell: this goes by the last forecast for that day.' };
  const rainDay = item => weekday(item.reason.slice('missed-rain:'.length));
  const whyExtra = item => (item.came ? `It was approved when ${rainDay(item)}’s rain seemed not to have come. The newest figure says it did.`
    : item.kind === 'rainMissed' && !item.short ? `It was approved when ${rainDay(item)}’s rain seemed not to have come.` : item.kind === 'rainMissed' ? `The week was approved with ${rainDay(item)}’s rain counted in. Without it the soil goes under its dry line before Monday.${FELL_BY[item.fellBy] || ''}`
      : 'On the minutes it has, and today’s forecast, the soil goes under its dry line before Monday.');
  const spanOf = figures => (lo => hi => (lo === hi ? `+${num(lo)} min` : `+${num(lo)} to ${num(hi)} min`))(Math.min(...figures))(Math.max(...figures));
  function extraAsk(v, ask, first) {
    const { item, zones } = ask, one = zones.length === 1 ? zones[0] : null;
    const free = zones.filter(z => !z.ask.answer && !z.ask.blockedBy), mine = free.filter(z => !isOut(item, z)), done = zones.filter(z => z.ask.answer);
    const when = dayWord(v, item.on);
    const cause = item.came ? `${rainDay(item)}’s rain came after all.` : item.kind === 'rainMissed' ? (item.short ? `Rain didn’t come${item.fellBy === 'gauge' ? ',' : ': an estimated'} ${num(item.short, 2)} in short.` : `Approved when ${rainDay(item)}’s rain seemed missing.`) : `${one ? 'It goes' : 'They go'} too dry before Monday.`;
    const said = z => (z.ask.answer ? 'Approved' : z.ask.blockedBy ? 'No run left' : isOut(item, z) ? 'Left out' : `+${num(z.ask.minutes)} min`);
    const list = one ? [] : [h('div.np-w-zones', zones.map(z => h('button', { type: 'button', 'aria-pressed': String(at.pressed === z.id), dataset: { hook: 'ww-ask-zone', zone: z.id, off: String(!z.ask.answer && isOut(item, z)) }, onclick: () => press(v, z.id) },
      h('span', nameOf(z)), h('b', said(z)), P.icon('right'))))];
    const why = at.open.has('why:' + ask.key) ? [h('p.np-w-said', whyExtra(item))] : [];
    const main = free.length ? key(one || v.phone ? (one ? 'Approve' : 'Approve all') : mine.length === zones.length ? `Approve all ${mine.length}` : `Approve ${mine.length}`, () => answer(v, item, mine, 'approved'),
      { hook: 'ww-approve', look: first ? 'go' : 'pale', big: v.phone, shut: v.shut || !mine.length }) : done.length ? key('Undo', () => answer(v, item, done, 'open'), { hook: 'ww-undo', big: v.phone, shut: v.shut }) : null;
    const others = [free.length ? key('Leave it', () => answer(v, item, mine, 'declined'), { hook: 'ww-leave', shut: v.shut || !mine.length }) : null,
      one ? key('See the zone', () => press(v, one.id), { hook: 'ww-see', look: 'quiet' }) : null, key('Why', () => unfold(v, 'why:' + ask.key), { hook: 'ww-ask-why', look: 'quiet' })].filter(Boolean);
    return askRow(v, ask, { title: extraTitle(ask), sign: way({ way: 'more', lot: false }), gain: free.length || !done.length ? spanOf((free.length ? free : zones).map(z => z.ask.minutes)) : 'Approved',
      words: `${cause} ${one ? 'Runs' : 'They run'} ${when}.`, main, others, inside: [list, why] });
  }
  function leakAsk(v, ask) {
    const { leak } = ask, on = v.ctx.leakWords(leak);
    return askRow(v, ask, { title: `${on.verdict} · ${leak.name}`, sign: h('i.np-w-drop', { 'data-found': !!leak.open }, P.icon('drop')), words: [on.place, leak.open ? 'Not counted: it runs as approved.' : ''].filter(Boolean).join('. '),
      main: key(on.act, () => v.ctx.checkLeak(leak), { hook: 'wf-check-leak', look: 'pale', big: v.phone }), see: () => press(v, ask.key),
      others: v.phone ? [] : [key('See the leak', () => press(v, ask.key), { hook: 'ww-see-leak', look: 'quiet' })] });
  }
  function taskAsk(v, ask) {
    const { task } = ask, there = K.tasks(book()).some(t => !t.done && t.gardenId === task.gardenId && t.text === task.text);
    return askRow(v, ask, { title: taskTitle(task), words: task.text, main: there ? h('strong', 'On To do')
      : key('Add a To do', () => v.ctx.save(K.task(book(), { id: App.uid(), text: task.text, gardenId: task.gardenId, date: v.day, at: now() }), 'Added a To do'), { hook: 'wf-water-todo', look: 'pale', big: v.phone, shut: v.shut }) });
  }
  function needsCard(v, ...under) {
    const first = v.asks.find(ask => ask.kind === 'week' || (ask.kind === 'extra' && ask.zones.some(z => !z.ask.answer && !z.ask.blockedBy)));
    const yes = first?.kind === 'week' || first?.kind === 'extra';
    return h('section.np-card.np-w-needs', { 'aria-label': 'Needs you', dataset: { hook: 'wf-needs' } }, h('header', h('h3', 'Needs you')),
      v.asks.length ? v.asks.map(ask => ({ week: weekAsk, extra: extraAsk, leak: leakAsk, task: taskAsk })[ask.kind](v, ask, ask === first)) : h('p.np-w-ok', P.icon('tick'), 'Nothing waits for you'),
      v.week.approved && !v.phone ? h('div.np-w-yes', h('p', P.icon('tick'), approvedOn(v)), undoKey(v)) : null,
      yes ? h('p.np-w-said', 'Approving keeps it in the plan. Nothing is sent to the clocks yet: set the minutes on them.') : null, under);
  }

  // ── what last week left over ──
  /** To do and Not doing it are the same answer to the planner's ask, so it is not asked again. Done ticks the job itself. */
  function carriedRow(v, x) {
    const letGo = fate => A.answerChange(book(), x.gardenId, v.day, { module: 'hand', what: 'ask', unitId: x.id, fate, to: null, at: now() });
    const others = [key('To do', () => v.ctx.save(letGo('held'), 'Moved to To do'), { hook: 'ww-todo', shut: v.shut }), key('Not doing it', () => v.ctx.save(letGo('declined'), 'Not doing it: ' + x.text), { hook: 'ww-not-doing', shut: v.shut })];
    const open = at.open.has('left:' + x.id);
    return h('div.np-w-left', h('p', h('b', placeOf(x.gardenId)), ', ' + x.text, h('small', [`Asked ${monthDay(x.asked)}`, x.note].filter(Boolean).join('. '))),
      h('div.np-w-keys', key('Done', () => v.ctx.save(K.tick(book(), x.id, v.day, now()), 'Done: ' + x.text), { hook: 'ww-done', look: 'pale', shut: v.shut }),
        v.phone ? key('', () => unfold(v, 'left:' + x.id), { hook: 'ww-left-more', icon: 'more', label: 'More answers', on: open }) : others), v.phone && open ? h('div.np-w-keys', others) : null);
  }
  const carriedHead = 'Carried over from last week';
  function carriedCard(v) {
    return h('section.np-card.np-w-over', { 'aria-label': carriedHead }, h('header', h('h3', carriedHead), h('span', 'To do takes them on Monday')), v.carried.map(x => carriedRow(v, x)));
  }

  // ── what has nothing to press ──
  function quietLines(v) {
    const { alerts } = v.ctx, line = (sign, words, dataset) => h('p', { dataset: dataset || {} }, P.icon(sign), h('span', words));
    const fixed = v.zones.filter(z => alerts.states[z.id]?.held && !alerts.states[z.id].open), unmarked = (alerts.unmarkedMeters || []).length;
    const climateOff = !root.LRFClimateView.on();
    return [
      v.zones.length && !v.read.forecast ? line('clock', climateOff ? 'The forecast comes with Climate, which is off in Features. Every zone keeps last week’s minutes.' : v.ctx.waiting ? 'Reading the forecast…'
        : 'There is no forecast on this device yet, so every zone keeps last week’s minutes.', { hook: 'ww-no-forecast' }) : null,
      v.read.forecast && v.week.approved && v.zones.length ? line('tick', v.asks.some(ask => ask.kind === 'extra') ? 'The rest checked against today’s forecast: nothing to do.' : 'Every zone checked against today’s forecast: nothing to do.') : null,
      ...v.offline.filter(c => c.waiting).map(c => line('clock', [h('b', `Waiting for ${c.name}, `), `offline since ${clockTime(c.since)}: ${count(c.waiting, 'change')}. ${c.waiting === 1 ? 'It goes' : 'They go'} when it is back.`])),
      v.toTodo.length ? line('tick', `${count(v.toTodo.length, 'job')} from the week before moved to To do.`) : null,
      ...fixed.map(z => line('tick', `${nameOf(z)}: leak fixed. Its inches count again from the repair, and its week is sized next Monday.`)),
      unmarked ? line('drop', `The leak check by a rise in the soil is off until ${unmarked === 1 ? 'the soil meter is' : unmarked + ' soil meters are'} marked full and refill point.`, { hook: 'wf-meter-rise-off' }) : null
    ].filter(Boolean);
  }
  const clockTime = ms => (ms ? new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: E.farmTimeZone(App.state.plan) }).toLowerCase() : 'an earlier day');
  const offlineWords = (v, brief) => v.offline.map(c => c.name).join(' and ') + ' offline' + (!brief && v.offline.length === 1 && v.offline[0].since ? ` since ${clockTime(v.offline[0].since)}` : '') + (w => (w ? `, ${w} waiting` : ''))(v.offline.reduce((n, c) => n + c.waiting, 0));
  const toClocks = (v, words, look) => key(words, () => v.ctx.open('Clocks'), { hook: 'ww-offline', look });

  // ── every zone, from now to Sunday ──
  /** The zones in the houses and in the field, those of the word the page was opened from first. */
  function sides(v) {
    const houses = F.houseIds(App.state.engine), inside = z => houses.includes(z.gardenId);
    const both = [['Houses', v.zones.filter(inside)], ['Field', v.zones.filter(z => !inside(z))]];
    return (atField() ? both.reverse() : both).filter(([, zones]) => zones.length);
  }
  const atField = () => root.LRFWaterView.wordNow() === 'field';
  function farmCard(v) {
    const dry = v.zones.filter(z => sundayOf(z)?.state === 'Too dry').length, asked = v.zones.some(z => z.ask), read = v.zones.some(z => z.row.now);
    const TAG = { steer: 'steer', held: 'as last week', draft: 'draft', 'no valve': 'by hand' };
    const row = z => {
      const { ask, row: r } = z, tags = [v.read.forecast && TAG[r.thisWeek.state], (ask && !ask.answer ? ask.atMax : r.atMax) && 'at its max'].filter(Boolean);
      return h('button.np-w-farm-row', { type: 'button', 'aria-pressed': String(at.pressed === z.id), dataset: { hook: 'ww-row', zone: z.id }, onclick: () => press(v, z.id) }, z.n ? badge(z.n, true) : h('i'),
        h('b', nameOf(z), tags.length ? h('small', tags.join(', ')) : null), read ? soilLine(z) : h('i'), h('span.np-w-each', h('em', movedTo(r))),
        asked ? h('span', ask && !ask.blockedBy ? h('em', { 'data-tone': 'good' }, `+${num(ask.minutes)} min ${dayWord(v, z.item.on, 'short')}`) : null) : null);
    };
    const hand = v.week.byHand.filter(g => App.shows().garden(gardenOf(g.gardenId)));
    return h('section.np-card.np-w-farm', { 'aria-label': 'Autopilot, the farm', 'data-extra': asked || null },
      h('header', P.icon('spark'), h('h3', 'Autopilot, the farm'), h('small', dry ? `${count(dry, 'zone')} too dry by Sunday if left` : v.zones.every(sundayOf) ? 'No zone goes too dry by Sunday' : '')),
      h('div.np-w-farm-row', { 'data-head': '' }, h('i'), h('i'), read ? h('span.np-w-bands', h('i', 'Too dry'), h('i', 'Ideal'), h('i', 'Too wet')) : h('i'), h('span.np-w-each', 'Each day'), asked ? h('span', 'Extra run') : null),
      sides(v).map(([name, zones], i, all) => [all.length > 1 ? h('h4', name) : null, zones.map(row)]),
      read ? h('p.np-w-legend', h('span', h('i', { dataset: { kind: 'now' } }), 'Now'), h('span', h('i', { dataset: { kind: 'left', tone: asked ? 'hot' : 'good' } }), asked ? 'Sunday, if left' : 'Sunday, on these minutes'), asked ? h('span', h('i', { dataset: { kind: 'more' } }), 'Sunday, with the extra run') : null) : null,
      hand.length ? h('div.np-w-by-hand', h('p', 'By hand, no valve'), hand.map(g => key(placeOf(g.gardenId), () => v.ctx.garden(g.gardenId), { hook: 'ww-garden' }))) : null);
  }
  /** The pages that keep the waterings, soil readings, feed totals and lab tests, until each has its place in the new look. */
  const recordsCard = v => h('section.np-card.np-w-records', { 'aria-label': 'Records' }, h('p', h('b', 'Records'), h('small', 'Waterings, soil readings, what each garden was fed, lab tests')),
    key('Irrigation', () => v.ctx.open('Irrigation'), { hook: 'ww-irrigation' }), key('Fertility', () => v.ctx.open('Fertility'), { hook: 'ww-fertility' }));
  const emptyCard = v => h('section.np-card.np-w-zone', { 'aria-label': 'Zones' }, h('header', h('h3', 'Set up a zone')), h('p', 'A zone is the beds one valve waters. With its flow and its beds the planner sizes its minutes each Monday.'),
    h('footer', key('Open Irrigation', () => v.ctx.open('Irrigation'), { hook: 'ww-set-up', look: 'pale' })));

  // ── the page ──
  const TABS = [['This week', 'This week'], ['Feed', 'Feed'], ['Clocks', 'Clocks']];
  const nextMonday = v => root.LRFEngine.d2s(root.LRFEngine.addDays(dated(v.week.monday), 7));
  const standing = v => (v.week.approved ? `${approvedOn(v)}. Next: Monday, ${monthDay(nextMonday(v))}` : v.waits.length ? 'This week isn’t approved yet' : '');
  /** A farm with no zone and nothing to say about its water: only the way to set one up is shown. */
  const isBare = v => ![v.zones, v.asks, v.carried, quietLines(v)].some(list => list.length);
  function desk(v) {
    const quiet = quietLines(v), none = !v.zones.length;
    return [P.head('Water', { tabs: TABS, view: 'This week', open: v.ctx.open, keys: [h('span', standing(v)), v.offline.length ? toClocks(v, offlineWords(v), 'white') : null] }),
      h('div.np-w-body', isBare(v) ? null : needsCard(v), none ? emptyCard(v) : pressedCard(v), h('div.np-w-mid', none ? null : farmCard(v), v.carried.length ? carriedCard(v) : null,
        quiet.length ? h('section.np-card.np-w-quiet', { 'aria-label': 'Checked' }, h('div', quiet), v.offline.some(c => c.waiting) ? toClocks(v, 'See them on Clocks') : null) : null, recordsCard(v)))];
  }
  // On a phone: one column, the zones under the house they are in, and the zone pressed as a sheet from the foot.
  function placeCard(v, title, zones, note, ...body) {
    const n = Math.min(...zones.map(z => z.n || Infinity));
    return h('section.np-card.np-w-place', { 'aria-label': title }, h('header', /house|glass/i.test(title) ? root.LRFParts.houseOf(title) : /^field$/i.test(title) ? root.LRFParts.icon('field') : null, h('h3', title), Number.isFinite(n) ? badge(n, true) : null, h('span', note)), body);
  }
  function zoneTile(v, z) {
    const { row } = z, c = row.change, left = sundayOf(z);
    const same = row.now && left && row.now.state === left.state;
    return h('button.np-w-tile', { type: 'button', dataset: { hook: 'ww-row', zone: z.id }, onclick: () => press(v, z.id) }, h('b', shortName(z)), c ? way(c) : h('i'), h('b.np-w-big', movedTo(row)), h('small', c ? wayWords(c) : ''),
      row.now ? [h('b', { 'data-tone': TONE[row.now.state] }, row.now.state + (same && row.now.state === 'Ideal' ? ' all week' : '')), h('small', same && row.now.state === 'Ideal' ? '' : `${num(left.level, 0)}% on Sunday`)] : null, soilLine(z));
  }
  function phonePage(v) {
    const houses = F.houseIds(App.state.engine), inside = new Map(), outside = [];
    for (const z of v.zones) {
      if (houses.includes(z.gardenId)) inside.set(z.gardenId, [...(inside.get(z.gardenId) || []), z]);
      else outside.push(z);
    }
    const clocks = zones => [...new Set(zones.map(z => z.row.clock).filter(Boolean))].join(', ');
    const tally = way_ => outside.filter(z => z.row.change?.way === way_).length, asking = outside.filter(z => z.ask && !z.ask.answer).length;
    const said = [[tally('more'), 'more water'], [tally('less'), 'less'], [tally('same'), 'no change']].filter(([n]) => n).map(([n, word]) => `${n} ${word}`).join(', ');
    // the field's zones are folded under the houses', and lie open where the page was opened from Field
    const field = atField(), fold = field ? 'field:shut' : 'field', open = at.open.has(fold) !== field, off = v.offline.filter(c => outside.some(z => z.row.clock === c.name)).map(c => c.name + ' offline');
    const housesNow = [...inside].map(([id, zones]) => placeCard(v, placeOf(id), zones, clocks(zones), zones.map(z => zoneTile(v, z))));
    return [P.phoneHead('Water', { note: `${weekday(v.day)}, ${monthDay(v.day)}`, keys: v.offline.length ? toClocks(v, offlineWords(v, true), 'white') : null }),
      P.phoneSides('water'),
      P.phoneTabs('Water page', TABS, 'This week', v.ctx.open),
      isBare(v) ? null : needsCard(v, v.carried.length ? h('div.np-w-over', h('header', h('b', carriedHead), h('span', 'To do on Monday')), v.carried.map(x => carriedRow(v, x))) : null, h('div.np-w-quiet', quietLines(v))),
      v.zones.length ? null : emptyCard(v),
      field ? null : housesNow,
      outside.length ? placeCard(v, 'Field', outside, [count(outside.length, 'zone'), ...off].join(', '), h('button.np-w-outside', { type: 'button', 'aria-expanded': String(open), dataset: { hook: 'ww-outside' }, onclick: () => unfold(v, fold) },
        h('span', outside.map(z => (z.row.change ? way(z.row.change) : null))), h('small', [said ? said + '.' : '', asking ? `${asking} ${asking === 1 ? 'needs' : 'need'} you.` : ''].filter(Boolean).join(' ')), P.icon(open ? 'up' : 'down')), open ? outside.map(z => zoneTile(v, z)) : null) : null,
      field ? housesNow : null,
      recordsCard(v), h('div.np-w-end', h('p', standing(v)), v.week.approved ? undoKey(v) : null)];
  }

  let sheet = null;
  function shutSheet() {
    const was = sheet;
    at.sheet = false;
    sheet = null;
    was?.close();
    was?.remove();
  }
  /** The zone or the leak pressed on a phone, up from the foot over the page. It stays while a press in it changes it, and goes with a leak that is answered. */
  function drawSheet(v) {
    if (!v.phone || !at.sheet || !(v.byId.has(at.pressed) || v.asks.some(ask => ask.key === at.pressed))) return shutSheet();
    const body = pressedCard(v);
    if (sheet) {
      const held = root.LRFDosatronView.focused(sheet);
      sheet.replaceChildren(body);
      held();
      return undefined;
    }
    // Escape and the phone's Back close it by themselves
    const own = sheet = h('dialog.np.np-w-sheet', { 'aria-label': 'Zone', onclose: () => {
      if (sheet === own) shutSheet();
    }, onclick: e => {
      if (e.target === own) shutSheet();
    } }, body);
    document.body.append(sheet);
    sheet.showModal();
    return undefined;
  }
  function render(host, ctx) {
    const v = look(ctx), held = root.LRFDosatronView.focused(host);
    if (!at.pressed && v.zones.length && !v.phone) at.pressed = v.asks.flatMap(ask => ask.zones || [])[0]?.id || (v.zones.find(z => z.row.now?.state === 'Too dry') || v.zones[0]).id;
    host.toggleAttribute('data-phone', v.phone);
    host.replaceChildren(...(v.phone ? phonePage(v) : desk(v)).flat(Infinity).filter(Boolean));
    held();
    drawSheet(v);
  }
  /**
   * The farm's water on Today: how many zones go too dry by Sunday, the driest of them by day, and the extra run that asks for a yes. Null
   * with no zone whose soil is worked out. { zones, dry, name, chart(tall), week: how many wait for the week's approval, extra: { count, on,
   * spread, minutes }, approve, leave, shut, open }. extra is the first that waits, with its zones that are not left out; minutes is the driest zone's own.
   */
  /** The zones of an extra run that wait for an answer: not left out, and with a run left to take. */
  const freeIn = ask => ask.zones.filter(z => !z.ask.answer && !z.ask.blockedBy && !isOut(ask.item, z));
  /** Opens This week with a zone's card: beside the list, or up from the foot of a phone. */
  const seeZone = (v, id) => {
    at.pressed = id;
    at.sheet = v.phone;
    v.ctx.open('This week');
  };
  function forToday(ctx) {
    const v = look(ctx), read = v.zones.filter(z => z.row.now && sundayOf(z));
    if (!read.length) return null;
    const ask = v.asks.find(x => x.kind === 'extra' && freeIn(x).length), mine = ask ? freeIn(ask) : [];
    const under = z => sundayOf(z).level - z.row.refill, [z] = (mine.length ? mine.map(x => v.byId.get(x.id)) : read).sort((a, b) => under(a) - under(b));
    return { zones: read.length, dry: read.filter(x => sundayOf(x).state === 'Too dry').length, name: nameOf(z), chart: tall => weekChart(v, z, tall), week: v.waits.length, shut: v.shut,
      extra: ask ? { count: mine.length, on: dayWord(v, ask.item.on), minutes: mine.find(x => x.id === z.id).ask.minutes, spread: spanOf(mine.map(x => x.ask.minutes)).replace(/^\+| min$/g, '') } : null,
      approve: () => answer(v, ask.item, mine, 'approved'), leave: () => answer(v, ask.item, mine, 'declined'), open: () => {
        at.pressed = v.phone ? '' : z.id;
        v.ctx.open('This week');
      } };
  }
  /**
   * The ground outside, for its own page (js/fieldsview.js): its zones as the week has them, driest first, the extra run they ask for, and the gardens
   * with no valve. The week's approval is the whole farm's, whichever page it is pressed on.
   */
  function forFields(ctx) {
    const v = look(ctx), houses = F.houseIds(App.state.engine), outside = id => !houses.includes(id), under = z => (z.row.now && sundayOf(z) ? sundayOf(z).level - z.row.refill : Infinity);
    const zones = v.zones.filter(z => outside(z.gardenId)).sort((a, b) => under(a) - under(b));
    const mineOf = ask => freeIn(ask).filter(z => outside(z.gardenId)), ask = v.asks.find(x => x.kind === 'extra' && mineOf(x).length), mine = ask ? mineOf(ask) : [];
    return { day: v.day, shut: v.shut, waits: v.waits.length, approveWeek: () => approveWeek(v), approved: v.week.approved ? approvedOn(v) : '',
      extra: ask ? { ids: mine.map(z => z.id), on: dayWord(v, ask.item.on), missed: ask.item.kind === 'rainMissed', why: whyExtra(ask.item), approve: () => answer(v, ask.item, mine, 'approved'), leave: () => answer(v, ask.item, mine, 'declined') } : null,
      zones: zones.map(z => ({ id: z.id, gardenId: z.gardenId, gardens: z.row.gardens, name: nameOf(z), beds: book().zones?.[z.id]?.beds || [], state: z.row.now ? z.row.now.state : '', ends: z.row.now ? sundayOf(z).state : '', way: z.row.change?.way || '', minutes: minutesOf(z.row.thisWeek), clock: z.row.clock || '',
        ask: z.ask && !z.ask.blockedBy ? { minutes: z.ask.minutes, answer: z.ask.answer, out: isOut(z.item, z) } : null, says: z.row.now ? answerOf(v, z) : null, none: z.row.now ? '' : z.row.why[0]?.text || 'Not worked out yet', why: [z.ask ? whyExtra(z.item) : '', ...z.row.why.map(x => x.text)].filter(Boolean),
        line: () => soilLine(z), chart: tall => weekChart(v, z, tall), open: () => seeZone(v, z.id) })),
      byHand: v.week.byHand.filter(g => outside(g.gardenId) && gardenOf(g.gardenId) && App.shows().garden(gardenOf(g.gardenId))).map(g => ({ id: g.gardenId, name: placeOf(g.gardenId) })) };
  }
  /** What stands under Needs you on This week and has no answer yet, for the count in the bar: as many as the page numbers. */
  function needsYou(ctx) {
    const v = look(ctx);
    const words = {
      week: ask => [weekTitle(v), `${count(ask.zoneIds.length, 'zone')} to approve`],
      extra: ask => [extraTitle(ask), `Asks for an extra run ${dayWord(v, ask.item.on)}`, ask.zones.length === 1 ? ask.zones[0].id : ''],
      leak: ask => [ask.leak.name, ctx.leakWords(ask.leak).verdict, ask.key],
      task: ask => [taskTitle(ask.task), ask.task.text]
    };
    return v.asks.filter(ask => !ask.done).map(ask => {
      const [name, detail, press_] = words[ask.kind](ask);
      return { name, detail, open: () => {
        at.pressed = v.phone ? '' : press_ || '';
        ctx.open('This week');
      } };
    });
  }
  const farmDay = at => E.farmDayOf(Date.parse(at), E.farmTimeZone(App.state.plan));
  /** Whether a yes was given on the day it is for. An extra run is asked for the day before, so such a yes is a Start on Clocks. */
  const onItsDay = a => farmDay(a.at) === a.on;
  /**
   * What the Clocks page takes from the week: { extra, zones }. extra: when the first extra run that waits is for ("today", "on Saturday"),
   * or ''. zones: by id, dry (the day its soil went too dry, or ''), under (points under its dry line, the driest lowest), answered (its extra
   * run has had its answer), and ask, the extra run that waits, where one start gives all of it: { minutes, take }. An extra run is asked for
   * the day before. take is the yes of a grower who waters now: it stands for today, so that tomorrow does not run it again. A zone has one
   * extra run a day, so where This week gave today's already, Clocks leaves that yes in place and the new ask stays on This week.
   */
  function forClocks(ctx) {
    const v = look(ctx), hasToday = new Set(A.oneOffsOf(book(), v.day).filter(a => a.fate === 'approved' && a.on === v.day && !onItsDay(a)).map(a => a.zoneId)), free = (item, z) => !z.ask.answer && !z.ask.blockedBy && !isOut(item, z), waits = v.asks.find(x => x.kind === 'extra' && x.zones.some(z => free(x.item, z)));
    return { extra: waits ? (waits.item.on === v.day ? 'today' : `on ${weekday(waits.item.on)}`) : '', zones: new Map(v.zones.filter(z => z.row.now).map(z => {
      const { here, today } = daysOf(v, z), dry = z.row.now.state === 'Too dry';
      let from = today;
      while (dry && from > 0 && here[from - 1].state === 'Too dry') from--;
      return [z.id, { dry: dry ? here[from].date : '', under: z.row.now.level - z.row.refill, answered: !!z.ask?.answer, ask: z.ask?.runs === 1 && free(z.item, z) && !hasToday.has(z.id) ? { minutes: Math.round(z.ask.minutes), take: () => answer(v, z.item, [z], 'approved', v.day) } : null }];
    })) };
  }
  const UNSEEN_AFTER = 120;   // seconds
  const LATE_START = 10 * 60000;   // a clock that begins a run from the planner late does so within minutes
  const CLOCKS_APART = 5 * 60000;   // this device’s time and the service’s may differ by as much
  /**
   * The yeses that a Start on Clocks gave this week, put right by what the clocks' service saw, each time it is read: a zone's extra run stands for
   * the minutes its runs from the planner gave it that day, and for none where its clock never began, so that no water is counted that the soil did
   * not get and the zone is asked for again. A yes given on This week is left alone, and so is one whose run is still going, may still begin,
   * or is not in the service's list.
   */
  function settle(status, runs) {
    if (!status?.configured || !Array.isArray(status.controllers) || App.windowState()) return;
    if (document.querySelector('dialog[open]')) return;   // a save closes the farm walk and what is typed in a window: the next read, a minute on, will do
    const { day } = reading(status), zones = Object.values(book().zones || {}), said = [];
    const next = A.oneOffsOf(book(), day).filter(a => a.fate === 'approved' && onItsDay(a)).reduce((b, yes) => {
      const isIts = (clock, relay) => H.zoneOf(zones, clock, relay)?.id === yes.zoneId;
      const going = status.controllers.some(c => (c.zones || []).some(z => isIts(c.name, z.relay) && (z.running || (status.open || []).some(o => o.c === c.id && o.zone === z.id))));
      const its = runs.filter(r => r.start && farmDay(r.start) === yes.on && isIts(r.cn, r.relay)), sent = its.filter(r => r.by === 'planner');
      if (going || !sent.some(r => Date.parse(r.start) > Date.parse(yes.at) - CLOCKS_APART)) return b;
      // a run its clock began late is listed twice: the planner's, never seen, and soon after it one started at the clock, which holds the water it gave
      const isLate = (x, r) => x.by === 'controller' && (wait => wait >= 0 && wait <= LATE_START)(Date.parse(x.start) - Date.parse(r.start));
      const unseen = sent.filter(r => r.confirmed === false), begunLate = x => unseen.some(r => isLate(x, r));
      // the service gives a run two minutes to be seen: one it closed sooner was cancelled, any other may still begin
      if (unseen.some(r => r.seconds >= UNSEEN_AFTER && status.now * 1000 - Date.parse(r.start) <= LATE_START && !its.some(x => isLate(x, r)))) return b;
      const gave = Math.round(its.filter(r => (r.by === 'planner' ? r.confirmed !== false : begunLate(r))).reduce((sum, r) => sum + r.seconds, 0) / 60);
      if (gave === Math.round(yes.minutes)) return b;
      const { gardenId, name } = b.zones[yes.zoneId];
      said.push(`${name} got ${gave} min of extra water ${yes.on === day ? 'today' : `on ${weekday(yes.on)}`}`);
      return A.answerOneOff(b, gardenId, yes.on, { ...yes, fate: gave ? 'approved' : 'open', minutes: gave || yes.minutes, at: now() });
    }, book());
    if (said.length && App.saveWaterFeed(next, said.join('. '))) UI.toast(said.join('. '));
  }
  root.addEventListener('lrf:leak-walk', shutSheet);   // the walk opens on the page, so an open sheet would cover it
  /** What this page reads of the week, for a garden's own page and for a look-up: its weather day by day, each zone's row, and what was approved. */
  const week = status => {
    const read = reading(status);
    return { day: read.day, days: read.days, rows: read.week.rows, monday: read.week.monday, approved: read.week.approved, zoneIds: read.week.zoneIds };
  };
  root.LRFWaterWeekView = { render, week, forToday, forFields, needsYou, forClocks, settle, shortName, leave: shutSheet };
})(window);
