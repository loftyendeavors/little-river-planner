/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* The farm's week of water (#858): every zone with how its soil stands from Monday to Sunday, what waits for a yes, and what a yes keeps.
 * Its figures are weekWater's and needsYou's (js/farmweek.js); nothing here works one out. js/waterweekpage.js draws it as Water's This week; Today,
 * Fields, Clocks and Houses take from it too. js/waterview.js hands it the rest: the clocks as last read, the leaks, and the ways to the other pages.
 * A yes is kept in the plan. Nothing here reaches a clock. */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, P = root.LRFParts, A = root.LRFAdviceLog, F = root.LRFCore, FW = root.LRFFarmWeek;
  const E = root.LRFEquipment, H = root.LRFHydrawise;
  const { h, num } = UI;
  const book = () => App.state.plan.lrfNext?.waterFeed || {};
  const now = () => new Date().toISOString();

  // ── what is open on This week ──
  // pressed: the zone or the leak in the panel. sheet: it is up on a phone. leftOut: zones kept out of a group's yes. open: notes and lists unfolded.
  const at = { pressed: '', sheet: false, leftOut: new Set(), open: new Set() };

  // ── words ──
  const dated = iso => root.LRFEngine.s2d(iso);
  const weekday = (iso, style = 'long') => dated(iso).toLocaleDateString('en-US', { weekday: style });
  const monthDay = iso => dated(iso).toLocaleDateString('en-US', { month: 'long', day: 'numeric' });
  const count = (n, word) => n + ' ' + word + (n === 1 ? '' : 's');
  const TONE = { 'Too dry': 'hot', 'Getting dry': 'amb', Ideal: 'good', 'Too wet': 'blu' };
  /** Minutes a day. A bag takes many short runs, and the length of one is what is set on its clock. */
  const minutesOf = w => (w.minutesADay == null ? 'Not set' : w.runsADay > 3 ? `${num(w.minutesARun)} min × ${w.runsADay} runs` : `${num(w.minutesADay)} min`);
  const gardenOf = id => App.state.plan.gardens.find(g => g.id === id);
  const placeOf = id => (gardenOf(id) ? root.LRFHouses.short(gardenOf(id)) : 'Former garden');
  const nameOf = z => (z.name.toLowerCase().includes(placeOf(z.gardenId).toLowerCase()) ? z.name : `${placeOf(z.gardenId)}, ${z.name}`);
  /** For a look-up: a zone's name and its place, and the week as This week reads it, with what was approved. */
  root.LRFZoneReads = { nameOf, placeOf, week: status => {
    const { day, days, week: { rows, monday, approved, zoneIds } } = reading(status);
    return { day, days, rows, monday, approved, zoneIds };
  } };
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
  /** One look at the week: its zones, each with the extra run it asks for, and what needs the grower. */
  function look(ctx) {
    const read = reading(ctx.status), { week, needs, day } = read, shows = App.shows();
    const seen = id => gardenOf(id) && shows.garden(gardenOf(id));
    // With no forecast, an approved week's soil is worked out from the one it was sized on. Rain in that may never have come, so no zone's soil is said, now or on Sunday.
    const blind = read.forecast ? '' : ctx.waiting ? 'Reading the forecast…' : 'Can’t tell without a forecast';
    const said = row => (blind && row.now ? { ...row, now: null, ends: null, inches: null, why: [{ text: ctx.waiting ? blind : 'There is no forecast to work out its soil with.' }, ...row.why.filter(x => !['soil', 'need', 'rain'].includes(x.kind))] } : row);
    const zones = week.rows.filter(row => row.gardens.some(seen)).map(row => ({ id: row.zoneId, name: row.name, gardenId: row.gardenId, row: said(row) }));
    const byId = new Map(zones.map(z => [z.id, z]));
    const waits = week.zoneIds.filter(id => byId.has(id) && !week.approved?.zoneIds.includes(id));
    const asks = [];
    if (waits.length) asks.push({ kind: 'week', key: 'week', zoneIds: waits });
    // An extra run is sized on the week's minutes, so none is asked for until those are approved: the two would water the same dry soil twice. Nor is one asked for on an older forecast.
    let later = 0;
    for (const item of needs.items) {
      const mine = item.zones.filter(z => byId.has(z.zoneId) && ((!waits.length && !blind) || z.answer));
      later += waits.length ? item.zones.filter(z => byId.has(z.zoneId) && !z.answer).length : 0;
      if (mine.length) asks.push({ kind: 'extra', key: item.cause, item, zones: mine.map(z => ({ ...byId.get(z.zoneId), ask: z })) });
    }
    for (const leak of ctx.alerts.items.filter(x => seen(x.gardenId))) asks.push({ kind: 'leak', key: 'leak:' + leak.zoneIds.join(), leak });
    for (const task of ctx.alerts.tasks.filter(x => seen(x.gardenId))) asks.push({ kind: 'task', key: 'task:' + task.kind + (task.zoneId || ''), task });
    asks.forEach(ask => {
      ask.done = ask.kind === 'extra' && ask.zones.every(z => z.ask.answer);
      for (const z of ask.zones || []) {
        const zone = byId.get(z.id);
        if (!zone.ask || !z.ask.answer) Object.assign(zone, { ask: z.ask, item: ask.item, among: ask.zones });
      }
    });
    const offline = H.offline(ctx.status);
    return { ctx, day, read, blind, week, zones, byId, asks, waits, later, offline, shut: !!App.windowState(), phone: document.body.classList.contains('phone'),
      carried: needs.carried.filter(x => seen(x.gardenId)), toTodo: needs.toTodo.filter(x => seen(x.gardenId)) };
  }
  const dayWord = (v, iso, style) => (iso === v.day ? 'today' : weekday(iso, style));
  /** Where a zone stands on Sunday, left on its minutes. */
  const sundayOf = z => (z.ask && !z.ask.answer ? z.ask.left : z.row.ends);
  const approvedOn = v => 'Approved ' + (d => (d === v.day ? 'today' : weekday(d)))(E.farmDayOf(Date.parse(v.week.approved.at), E.farmTimeZone(App.state.plan)));

  // ── what a press keeps ──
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
  /** Left out of the group's yes. A zone with no other left to answer is out of nothing: the others can be answered on Today, on Clocks or on another device. */
  const isOut = (item, z) => at.leftOut.has(outKey(item, z)) && item.zones.some(x => x.zoneId !== z.id && !x.answer && !x.blockedBy);
  /** Keeps a zone out of the group's yes, or puts it back. */
  function leaveOut(item, z) {
    if (!at.leftOut.delete(outKey(item, z))) at.leftOut.add(outKey(item, z));
  }
  /** The zones of an extra run that wait for an answer: not left out, and with a run left to take. */
  const freeIn = ask => ask.zones.filter(z => !z.ask.answer && !z.ask.blockedBy && !isOut(ask.item, z));

  // ── a zone's week ──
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
  // ── an extra run, in words ──
  const FELL_BY = { estimate: ' What fell is a radar estimate, not a gauge’s reading.', forecast: ' Nobody has measured what fell: this goes by the last forecast for that day.' };
  const rainDay = item => weekday(item.reason.slice('missed-rain:'.length));
  const whyExtra = (v, item) => (item.came ? `It was approved when ${rainDay(item)}’s rain seemed not to have come. The newest figure says it did.`
    : item.kind === 'rainMissed' && !item.short ? `It was approved when ${rainDay(item)}’s rain seemed not to have come.` : item.kind === 'rainMissed' ? `The week was approved with ${rainDay(item)}’s rain counted in. Without it the soil goes under its dry line before Monday.${FELL_BY[item.fellBy] || ''}`
      : v.blind ? 'It was approved on an earlier forecast. By that one the soil went under its dry line before Monday.' : 'On the minutes it has, and today’s forecast, the soil goes under its dry line before Monday.');
  const weekTitle = v => (v.week.approved ? 'New in the week' : 'The week’s water');
  const taskTitle = task => (task.kind === 'zone-off' ? 'Zone off' : 'Check the flow');
  const extraTitle = ({ zones }) => (zones.length === 1 ? nameOf(zones[0]) : `${zones.length} zones`);
  const spanOf = figures => (lo => hi => (lo === hi ? `+${num(lo)} min` : `+${num(lo)} to ${num(hi)} min`))(Math.min(...figures))(Math.max(...figures));
  const cause = item => (item.came ? `${rainDay(item)}’s rain came after all.`
    : item.kind !== 'rainMissed' ? 'The soil goes too dry before Monday.'
      : item.short ? `Rain didn’t come${item.fellBy === 'gauge' ? ',' : ': an estimated'} ${num(item.short, 2)} in short.` : `Approved when ${rainDay(item)}’s rain seemed missing.`);
  /** Why there is no forecast; empty while it is still being read. */
  const noForecast = v => (!root.LRFClimateView.on() ? 'The forecast comes with Climate, which is off in Features.' : v.ctx.waiting ? '' : 'There is no forecast on this device yet.');

  /** Opens This week with a zone's card: beside the list, or up from the foot of a phone. */
  const seeZone = (v, id) => {
    at.pressed = id;
    at.sheet = v.phone;
    v.ctx.open('This week');
  };
  /**
   * The farm's water on Today: how many zones go too dry by Sunday, the driest of them by day, and the extra run that asks for a yes. Null
   * with no zone whose soil is worked out, and { zones, blind, why, open } where an approved week has no forecast to work it out from. { zones, dry, name, chart(tall), week: how many wait for the week's approval, extra: { count, on,
   * spread, minutes }, approve, leave, shut, open }. extra is the first that waits, with its zones that are not left out; minutes is the driest zone's own.
   */
  function forToday(ctx) {
    const v = look(ctx), read = v.zones.filter(z => z.row.now && sundayOf(z));
    if (!read.length) {
      const zones = v.blind && v.week.approved ? v.week.approved.zoneIds.filter(id => v.byId.has(id)).length : 0, why = noForecast(v);
      return zones ? { zones, blind: why ? 'Can’t tell which zones go too dry' : v.blind, why, open: () => v.ctx.open('This week') } : null;
    }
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
      extra: ask ? { ids: mine.map(z => z.id), on: dayWord(v, ask.item.on), missed: ask.item.kind === 'rainMissed', why: whyExtra(v, ask.item), approve: () => answer(v, ask.item, mine, 'approved'), leave: () => answer(v, ask.item, mine, 'declined') } : null,
      zones: zones.map(z => ({ id: z.id, gardenId: z.gardenId, gardens: z.row.gardens, name: nameOf(z), beds: book().zones?.[z.id]?.beds || [], state: z.row.now ? z.row.now.state : '', ends: z.row.now ? sundayOf(z).state : '', way: z.row.change?.way || '', minutes: minutesOf(z.row.thisWeek), clock: z.row.clock || '',
        ask: z.ask && !z.ask.blockedBy ? { minutes: z.ask.minutes, answer: z.ask.answer, out: isOut(z.item, z) } : null, says: z.row.now ? answerOf(v, z) : null, none: z.row.now ? '' : z.row.why[0]?.text || 'Not worked out yet', why: [z.ask ? whyExtra(v, z.item) : '', ...z.row.why.map(x => x.text)].filter(Boolean),
        line: () => soilLine(z), chart: tall => weekChart(v, z, tall), open: () => seeZone(v, z.id) })),
      byHand: v.week.byHand.filter(g => outside(g.gardenId) && gardenOf(g.gardenId) && App.shows().garden(gardenOf(g.gardenId))).map(g => ({ id: g.gardenId, name: placeOf(g.gardenId) })) };
  }
  /** What This week asks for and has no answer yet, for the count in the bar: as many as the page has cards for. An extra run no zone can take asks for nothing. */
  function needsYou(ctx) {
    const v = look(ctx);
    const words = {
      week: ask => [weekTitle(v), `${count(ask.zoneIds.length, 'zone')} to approve`],
      extra: ask => [extraTitle(ask), `Asks for an extra run ${dayWord(v, ask.item.on)}`, ask.zones.length === 1 ? ask.zones[0].id : ''],
      leak: ask => [ask.leak.name, ctx.leakWords(ask.leak).verdict, ask.key],
      task: ask => [taskTitle(ask.task), ask.task.text]
    };
    return v.asks.filter(ask => ask.kind !== 'extra' || freeIn(ask).length).map(ask => {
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
   * What the Clocks page takes from the week: { extra, zones }. A zone's soil is its level, where it is too dry (refill), the points a minute of water adds and when it was read today. extra: when the first extra run that waits is for ("today", "on Saturday"),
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
      return [z.id, { soil: { ...z.row.now, refill: z.row.refill }, dry: dry ? here[from].date : '', under: z.row.now.level - z.row.refill, answered: !!z.ask?.answer, ask: z.ask?.runs === 1 && free(z.item, z) && !hasToday.has(z.id) ? { minutes: Math.round(z.ask.minutes), take: () => answer(v, z.item, [z], 'approved', v.day) } : null }];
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
  /** What this page reads of the week, for a garden's own page: its weather day by day, and each zone's row. */
  const week = status => {
    const read = reading(status);
    return { days: read.days, rows: read.week.rows };
  };
  /** What js/waterweekpage.js draws This week with: the week as read, its words, and what each press keeps. */
  const page = { at, look, weekday, monthDay, count, minutesOf, gardenOf, placeOf, nameOf, shortName, dayWord, sundayOf, approvedOn, daysOf, answerOf, whyExtra, cause, noForecast, approveWeek, undoWeek, answer, isOut, leaveOut, freeIn, placeOn };
  root.LRFWaterWeekView = { page, week, forToday, forFields, needsYou, forClocks, settle, shortName };
})(window);
