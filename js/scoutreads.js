/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Scout's look-ups (#1006). The AI names one record; the planner reads it here, with the figures its own pages show, and
   sends back only that. Read only. Each record is built field by field from the list the sync service also keeps, so a
   price, a customer, an order, an invoice or a grower's note has no way in. A record that is not there says so. */
window.LRFScoutReads = (() => {
  'use strict';
  const A = LRFApp,
    E = LRFEngine,
    G = LRFCropGuide;
  const MOST = { plantings: 10, next: 6, jobs: 14, week: 24, picks: 16, names: 12 };
  const norm = s => LRFRiverActions.norm(s);
  const nice = d => (d && !isNaN(d) ? d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '');
  const single = s =>
    norm(s)
      .replace(/toes\b/g, 'to')
      .replace(/ies\b/g, 'y')
      .replace(/([^s])s\b/g, '$1');
  const tidy = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== '' && v != null && !(Array.isArray(v) && !v.length)));
  const page = id => {
    const tab = document.querySelector('.np-words [data-view-btn="' + id + '"]');
    return !!tab && !tab.hidden;
  };

  // How many letters apart two names are: a misheard name is offered back as a question, never taken as the answer.
  function apart(a, b) {
    let row = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const next = [i];
      for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      row = next;
    }
    return row[b.length];
  }
  const near = (said, names) => {
    const q = norm(said);
    return [...new Set(names)]
      .map(n => [n, apart(q, norm(n))])
      .filter(([n, d]) => d > 0 && d <= Math.max(1, Math.floor(norm(n).length / 4)))
      .sort((a, b) => a[1] - b[1])
      .slice(0, 3)
      .map(([n]) => n);
  };

  // A bed has a number; a crate or a bench has a name of its own.
  const label = (eng, b) => eng.gardenOf(b)?.name + (/^\d/.test(b.bed) ? ' bed ' : ' ') + b.bed;
  const planting = (eng, r, withCrop) =>
    tidy({
      crop: withCrop ? r.c.name : '',
      variety: eng.variety(r.planting.varietyId)?.name,
      place: label(eng, eng.bedOf(r.planting.bedId)),
      plants: r.plants || null,
      plantsThatWentIn: eng.setOut(r.planting),
      plantOut: nice(r.field),
      firstPick: nice(r.first),
      lastPick: nice(r.last),
    });

  function bed(name, day) {
    const eng = A.seenEngine(),
      m = /^(.*?)\s*\bbed\s*(?:number |no |#)?\s*([a-z0-9]+)$/i.exec(String(name).trim());
    const beds = eng.plan.beds.filter(b => b.active !== false && eng.gardenOf(b) && eng.gardenOf(b).active !== false);
    const gardens = [...new Set(beds.map(b => eng.gardenOf(b).name))];
    const whole = beds.find(b => norm(label(eng, b)) === norm(name));
    if (!whole && (!m || !m[1])) return { gap: 'Say which garden the bed is in.' };
    const mine = whole ? [whole] : beds.filter(b => norm(eng.gardenOf(b).name) === norm(m[1]));
    if (!mine.length) return { gap: 'No garden in the plan has that name.', near: near(m[1], gardens) };
    const one = whole || mine.find(b => norm(b.bed) === norm(m[2]));
    if (!one) return { gap: 'That garden has ' + mine.length + ' beds, and not that one.' };
    const rows = eng.cropsAt(one.id, day).map(r => planting(eng, r, true));
    return rows.length
      ? { place: label(eng, one), day: nice(day), plantings: rows.slice(0, MOST.plantings) }
      : { place: label(eng, one), day: nice(day), gap: 'Nothing is planted there on that day in the plan.' };
  }

  const kept = eng => eng.plan.varieties.filter(v => v.active !== false && !v.deleted);
  const nearest = (rest, name, names) => [...new Set([...(rest ? near(rest, names) : []), ...near(name, names)])].slice(0, 3);
  /** The variety a grower means, said alone or with its crop: "Polka", "Polka raspberries", "raspberry Polka". `rest` is what was said
   *  less a crop's name, for the near names when there is no such variety. */
  function meant(eng, name) {
    const q = single(name),
      live = kept(eng),
      alone = live.find(v => single(v.name) === q);
    if (alone) return { v: alone };
    let rest = '';
    for (const v of live) {
      const c = eng.crop(v.cropId)?.name;
      if (!c) continue;
      for (const said of [single(c), single(c.split(' (')[0])]) {
        const left = q.startsWith(said + ' ') ? q.slice(said.length + 1) : q.endsWith(' ' + said) ? q.slice(0, -said.length - 1) : '';
        if (left && left === single(v.name)) return { v };
        rest = left || rest;
      }
    }
    return { rest };
  }

  function crop(name, day) {
    const eng = A.seenEngine(),
      q = single(name);
    const { v, rest } = meant(eng, name);
    const rows = eng.plan.plantings
      .filter(p => eng.bedOf(p.bedId) && eng.gardenOf(eng.bedOf(p.bedId))?.active !== false)
      .map(p => ({ planting: p, ...eng.calc(p) }))
      .filter(r => r.c && r.first && r.last && r.last >= day);
    const names = [...new Set(rows.map(r => r.c.name))];
    const mine = v
      ? rows.filter(r => r.planting.varietyId === v.id)
      : rows.filter(r => single(r.c.name) === q || single(r.c.name.split(' (')[0]) === q);
    if (!mine.length)
      return { gap: v ? 'That variety has no planting now or later in the plan.' : 'No crop or variety with a planting now or later goes by that name.', near: v ? [] : nearest(rest, name, [...names, ...kept(eng).map(x => x.name)]) };
    // A figure that differs from planting to planting is left out: each planting's own dates say it.
    const c = mine[0].c,
      crops = [...new Set(mine.map(r => r.c.name))],
      same = k => (new Set(mine.map(r => r[k] ?? r.c[k])).size === 1 ? (mine[0][k] ?? c[k]) : null),
      now = mine.filter(r => r.field <= day).sort((a, b) => a.first - b.first),
      later = mine.filter(r => r.field > day).sort((a, b) => a.field - b.field);
    const plants = list => list.reduce((n, r) => n + (r.plants || 0), 0);
    return tidy({
      name: v ? v.name + ' (' + c.name + ')' : (crops.slice(0, 3).join(', ') + (crops.length > 3 ? ' and more' : '')).slice(0, 80),
      day: nice(day),
      daysToPick: same('dtm'),
      inRowInches: same('inRow'),
      betweenRowsInches: same('rowSp'),
      plantingsNow: now.length,
      plantsNow: plants(now),
      plantingsLater: later.length,
      gardensNow: [...new Set(now.map(r => eng.gardenOf(eng.bedOf(r.planting.bedId)).name))].slice(0, 12),
      now: now.slice(0, MOST.plantings).map(r => planting(eng, r, false)),
      later: later.slice(0, MOST.next).map(r => planting(eng, r, false)),
    });
  }

  const open = () => LRFSowView.standing().filter(t => ['open', 'part'].includes(t.state) && t.items().length);
  const job = (t, withDay) => {
    const eng = A.seenEngine(),
      members = t.line.members || [];
    return tidy({
      day: withDay ? nice(E.s2d(t.due)) : '',
      job: t.title,
      variety: t.line.variety?.name,
      where: t.half === 'field' ? 'field' : A.nurseryWord('nursery'),
      plantings: members.length,
      plants: t.sow ? null : members.reduce((n, m) => n + (m.r?.plants || 0), 0) || null,
      seeds: (t.sow && t.line.unit === 'seeds' && t.line.estimate) || null,
      places: t.half === 'field' ? [...new Set(members.map(m => label(eng, eng.bedOf(m.p.bedId))))].slice(0, 4) : [],
    });
  };
  function tasks(day) {
    if (!page('sow')) return { gap: 'Tasks are off on this farm.' };
    const on = E.d2s(day),
      all = open(),
      rows = all.filter(t => t.due === on);
    return tidy({
      day: nice(day),
      count: rows.length,
      sowingCount: rows.filter(t => t.sow).length,
      earlierStillOpen: all.filter(t => t.due < on).length,
      jobs: rows.slice(0, MOST.jobs).map(t => job(t)),
      gap: rows.length ? '' : 'No open job is planned for that day.',
    });
  }
  function week(day) {
    if (!page('sow')) return { gap: 'Tasks are off on this farm.' };
    const from = E.d2s(day),
      end = E.addDays(day, 6),
      rows = open()
        .filter(t => t.due >= from && t.due <= E.d2s(end))
        .sort((a, b) => (a.half === b.half ? a.due.localeCompare(b.due) : a.half === 'field' ? -1 : 1));
    return tidy({
      from: nice(day),
      to: nice(end),
      count: rows.length,
      fieldCount: rows.filter(t => t.half === 'field').length,
      jobs: rows.slice(0, MOST.week).map(t => job(t, true)),
      gap: rows.length ? '' : 'No open job is planned in those seven days.',
    });
  }

  // The guide's figures, in the grower's words. A figure with no published page behind it says so.
  const TOPICS = { climate: ['climate', 'bounds', 'humidity'], plant: ['plant'], water: ['water'], feed: ['feed'] };
  const NOT_READ = ['leanStep', 'paceStep', 'coolStep', 'nightStep', 'dayStep', 'dayStepDays', 'depletionP', 'kc', 'heat', 'schedule'];   // the farm model's own workings
  const say = v => {
    if (Array.isArray(v)) return v.length === 2 && v.every(Number.isFinite) ? v[0] + ' to ' + v[1] : '';
    if (v && typeof v === 'object') {
      const words = { dull: 'dull days', bright: 'bright days', min: 'at least', best: 'best', soil: 'in soil', bag: 'in bags', leavesPerWeek: 'leaves', trussesPerWeek: 'trusses' };
      return Object.entries(v).map(([k, x]) => (words[k] ? words[k] + ' ' + say(x) : '')).filter(Boolean).join(', ');
    }
    return v == null ? '' : String(v);
  };
  function guide(name) {
    const q = single(name),
      key = Object.keys(G.crops).find(k => (' ' + q + ' ').includes(' ' + k + ' '));
    const names = Object.values(G.crops).map(c => c.name.toLowerCase());
    if (!key) return { gap: 'The growing guide covers only ' + names.join(', ') + '.' };
    const topic = Object.keys(TOPICS).find(t => q.includes(t)) || 'climate';
    const rows = [];
    for (const part of TOPICS[topic])
      for (const [id, x] of Object.entries(G.crops[key][part] || {})) {
        if (!x || typeof x !== 'object' || NOT_READ.includes(id) || !x.label) continue;
        const value = say(x.value);
        if (value) rows.push({ what: x.label, value, unit: x.unit || '', basis: x.kind === 'sourced' ? 'published guide' : x.kind === 'owner' ? 'your own figure' : 'starting value, not proven' });
      }
    return rows.length ? { crop: G.crops[key].name, topic, rows: rows.slice(0, 14) } : { crop: G.crops[key].name, topic, gap: 'The guide has nothing on that for this crop.' };
  }

  async function stock(name) {
    if (!page('seeds')) return { gap: 'Seeds are off on this farm.' };
    await A.loadInventory();
    const { v, rest } = meant(A.seenEngine(), name);
    const r = LRFFind.river.call('seed_stock', { variety: v ? v.name : String(name) });
    if (r.status === 'variety') {
      const live = kept(A.seenEngine()).map(x => x.name);
      return { gap: 'No single variety has that name.', near: r.choices.length ? r.choices.slice(0, 5).map(c => c.name) : nearest(rest, name, live) };
    }
    if (r.status !== 'stock') return { gap: 'The seed count can’t be read. Check it in Seed library.' };
    if (!r.summary.length) return { variety: r.variety, gap: 'No seed stock is recorded for this variety.' };
    return {
      variety: r.variety,
      rows: r.summary.map(s =>
        tidy({
          unit: s.unit === 'g' ? 'grams' : 'seeds',
          onHand: s.onHand,
          onOrder: s.onOrder,
          nextSowing: s.next?.day ? nice(E.s2d(s.next.day)) : '',
          nextNeeds: s.next?.need,
          shortBy: s.next?.short,
        })
      ),
    };
  }

  // A day with its weekday, which nobody should have to work out: "Tuesday, Jun 29, 2027".
  const named = d => d.toLocaleDateString('en-US', { weekday: 'long' }) + ', ' + nice(d);
  const clock = ms => (ms ? new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).replace(':00', '') : '');
  const fits = s => (String(s || '').length <= 80 ? s : '');   // a longer line is left out whole, never cut in the middle
  // "House A", "Production House A" and "greenhouse A" are one house.
  const bare = s => norm(s).replace(/\b(?:the|production|green ?house|house|gh)\b/g, ' ').replace(/\s+/g, ' ').trim();
  const offered = (said, names) => (near(said, names).length ? near(said, names) : names.slice(0, MOST.names));

  /** A house as the controller last read it, the low and high of one day, and the night that ended on that day's morning. */
  async function house(name, day) {
    const got = await LRFClimateReads.readNow();
    if (got.gap) return got;
    const eng = A.seenEngine(), H = LRFHouses, names = got.houses.map(LRFClimateKit.viewName), mine = got.houses.filter(h => bare(h.name) === bare(name));
    if (mine.length !== 1) {
      const planned = eng.plan.gardens.some(g => g.active !== false && bare(g.name) === bare(name));
      return planned ? { gap: 'That place has no controller, so nothing reads it.' } : { gap: 'No house on the controllers has that name.', near: offered(name, names) };
    }
    const h = mine[0], on = E.d2s(day), today = H.dateKey(Date.now()), place = LRFClimateKit.viewName(h);
    if (on > today) return { place, day: named(day), gap: 'A house is read up to now, not ahead.' };
    const d = await LRFClimateReads.houseDay(h.id, on), n = on === today ? h.now : null, w = d.night, whole = v => (Number.isFinite(v) ? Math.round(v) : null), state = H.state(h, Date.now());
    if (!n && !d.day && !w) return { place, day: named(day), gap: 'No reading of that house is kept for that day.' };
    return tidy({
      place,
      day: named(day),
      now: n && tidy({ readAt: nice(new Date(n.at)) + ', ' + clock(Date.parse(n.at)), temperatureF: whole(n.tempF), humidityPct: whole(n.rh), setPointF: n.setF, heat: n.heatOn ? 'on' : 'off', ventsOpenPct: whole(n.ventPct), needsALook: state.level === 'ok' ? '' : state.word }),
      soFar: d.day && on === today ? 'The day is not over.' : '',
      lowF: whole(d.day?.minF),
      lowAt: clock(d.low),
      highF: whole(d.day?.maxF),
      highAt: clock(d.high),
      averageHumidityPct: whole(d.day?.rhMean),
      night: w && tidy({ from: named(E.addDays(day, -1)), to: named(day), soFar: w.complete === false ? 'The night is not over.' : '', lowF: whole(w.lowF), lowAt: clock(d.nightLow), lowestOutsideF: whole(w.outLowF),
        mainHeatRan: !Number.isFinite(w.heaterHours) ? '' : w.heaterHours > 0 ? H.hoursWord(w.heaterHours) : 'not at all' }),
    });
  }

  /** The forecast, day by day, as Climate and Water have it. An amount of rain is there only where the forecast gives one. */
  async function weather(day) {
    const got = await LRFClimateReads.readNow();
    if (got.gap) return got;
    const w = got.weather, on = E.d2s(day), today = LRFHouses.dateKey(Date.now());
    if (on < today) return { day: named(day), gap: 'The forecast has the days ahead, not the weather that has been.' };
    if (!w) return { gap: 'No forecast has come in.' };
    const until = E.s2d(w.days.at(-1).date);
    if (on > w.days.at(-1).date) return { day: named(day), until: named(until), gap: 'The forecast does not reach that day.' };
    const inches = new Map((LRFFarmWeek.weekOpts(A.state.engine, today).forecast?.days || []).filter(d => Number.isFinite(d.rainIn)).map(d => [d.date, d.rainIn]));
    return tidy({
      madeAt: w.made ? nice(new Date(w.made)) + ', ' + clock(w.made) : '',
      old: w.old ? 'The forecast is over 12 hours old.' : '',
      outsideNowF: w.out,
      tonightLowF: w.tonight?.v,
      tonightLowAt: clock(w.tonight?.ms),
      days: w.days.map(d => tidy({ day: named(E.s2d(d.date)), highF: d.highF, lowF: d.lowF, rainChancePct: d.rainPct, rainInches: inches.has(d.date) ? Math.round(inches.get(d.date) * 100) / 100 : null, gustMph: d.gustMph })),
      watch: w.flags.filter(f => fits(f)).slice(0, 8),
    });
  }

  /** What was recorded as picked on a day and in its week, Monday to Sunday as Harvest counts one: of a crop or a variety, or of everything. Amounts only. */
  function harvest(name, day) {
    if (!page('harvest')) return { gap: 'Harvest is off on this farm.' };
    const eng = A.state.engine, F = LRFForecast, sh = A.shows(eng), on = E.d2s(day), monday = F.monday(day), sunday = E.addDays(monday, 6);
    if (on > A.today()) return { day: named(day), gap: 'That day has not come yet.' };
    const cropOf = x => eng.crop(x.cropId)?.name || x.name, varietyOf = x => eng.variety(eng.planting(x.plantingId)?.varietyId);
    const seen = A.harvestEntries().filter(x => x.marketable > 0 && (!eng.planting(x.plantingId) || sh.planting(eng.planting(x.plantingId))));
    if (!seen.length) return { gap: 'No pick is recorded yet.' };
    const q = single(name), { v, rest } = name ? meant(eng, name) : {}, said = c => [c, c.split(/ \(|, | · /)[0], LRFUI.cropName(c)].map(single);
    const mine = !name ? seen : v ? seen.filter(x => varietyOf(x)?.id === v.id) : seen.filter(x => said(cropOf(x)).includes(q));
    if (!mine.length) return { gap: 'No pick of that is recorded.', near: v ? [] : nearest(rest, name, [...new Set(seen.map(cropOf))]) };
    const sums = (from, to) => {
      const rows = new Map();
      for (const x of mine.filter(x => x.date >= from && x.date <= to)) {
        const variety = name ? varietyOf(x)?.name || '' : '', key = JSON.stringify([x.name, variety, x.unit]);
        if (!rows.has(key)) rows.set(key, { crop: LRFUI.cropName(x.name), variety, amount: 0, unit: x.unit, group: F.groupOf(eng.crop(x.cropId), x.unit, eng.plan.lrfNext?.groups) });
        rows.get(key).amount += x.marketable;
      }
      const all = [...rows.values()].map(r => ({ ...r, amount: Math.round(r.amount * 1000) / 1000 })).sort((a, b) => a.crop.localeCompare(b.crop) || b.amount - a.amount), pounds = all.filter(r => r.unit === 'lb');
      return { count: all.length, rows: all.slice(0, MOST.picks).map(({ group, ...r }) => tidy({ ...r, unit: F.unitWord(r.amount, r.unit, group) || 'each' })),
        pounds: pounds.length ? Math.round(pounds.reduce((n, r) => n + r.amount, 0) * 1000) / 1000 : null };
    };
    const its = sums(on, on), all = sums(E.d2s(monday), E.d2s(sunday)), last = mine.map(x => x.date).sort().at(-1);
    const crops = [...new Set(mine.map(x => LRFUI.cropName(cropOf(x))))].sort();   // "tomatoes" is every crop of that name, and the total is all of theirs
    return tidy({
      of: !name ? 'everything' : v ? v.name + ' (' + eng.crop(v.cropId)?.name + ')' : (crops.slice(0, 3).join(', ') + (crops.length > 3 ? ' and more' : '')).slice(0, 80),
      day: named(day),
      kindsPickedThatDay: its.count,
      thatDay: its.rows,
      thatDayPounds: its.pounds,
      weekFrom: named(monday),
      weekTo: named(sunday),
      kindsPickedInWeek: all.count,
      week: all.rows,
      weekPounds: all.pounds,
      lastPicked: named(E.s2d(last)),
      gap: all.count ? '' : 'Nothing is recorded as picked in that week.',
    });
  }

  /** One water zone's week, as Water's This week has it. */
  async function zone(name, day) {
    if (!page('water')) return { gap: 'Water is off on this farm.' };
    await LRFClimateReads.readNow();   // the week rests on the forecast and the houses' days
    const V = LRFZoneReads, W = LRFWaterReads.week(), eng = A.state.engine, sh = A.shows(eng), on = E.d2s(day), sunday = E.d2s(E.addDays(E.s2d(W.monday), 6));
    if (on < W.monday || on > sunday) return { gap: 'Only this week’s water is worked out.' };
    const gardens = r => r.gardens.map(id => eng.plan.gardens.find(g => g.id === id)).filter(g => g && sh.garden(g));
    const rows = W.rows.filter(r => gardens(r).length), title = r => V.nameOf({ name: r.name, gardenId: r.gardenId }), names = rows.map(title), q = norm(name);
    const exact = rows.filter(r => [r.name, title(r), V.placeOf(r.gardenId) + ' ' + r.name].some(n => norm(n) === q)), mine = exact.length ? exact : rows.filter(r => gardens(r).some(g => bare(g.name) === bare(name)));
    if (!rows.length) return { gap: 'No water zone is set up yet.' };
    if (mine.length !== 1) return { gap: mine.length ? 'More than one water zone goes by that name.' : 'No water zone has that name.', near: (mine.length ? mine.map(title) : offered(name, names)).slice(0, MOST.names) };
    const r = mine[0], is = r.thisWeek, was = r.lastWeek, beds = (A.state.plan.lrfNext?.waterFeed?.zones?.[r.zoneId]?.beds || []).map(id => eng.bedOf(id)).filter(Boolean), pct = v => (Number.isFinite(v) ? Math.round(v) : null);
    const told = W.days.length > 0;   // with no forecast the soil is a guess from the day the week was approved, so nobody can say how it stands
    return tidy({
      zone: title(r).slice(0, 80),
      beds: beds.slice(0, MOST.names).map(b => label(eng, b)),
      crops: [...new Set(beds.flatMap(b => eng.cropsAt(b.id, E.s2d(W.day))).map(c => LRFUI.cropName(c.c.name)))].slice(0, MOST.names),
      weekFrom: named(E.s2d(W.monday)),
      weekTo: named(E.s2d(sunday)),
      approval: W.approved?.zoneIds.includes(r.zoneId) ? 'approved' : W.zoneIds.includes(r.zoneId) ? 'waiting for the grower’s approval' : 'on hold, so it keeps last week’s minutes',
      clock: is.state === 'no valve' ? 'none, it is run by hand' : is.state === 'draft' ? 'not on this account yet' : '',
      minutesADay: is.minutesADay,
      runsADay: is.runsADay,
      minutesARun: is.minutesARun,
      lastWeekMinutesADay: was?.minutesADay,
      soilNow: told ? r.now?.state : 'Can’t tell, there is no forecast',
      usableWaterNowPct: told ? pct(r.now?.level) : null,
      tooDryUnderPct: pct(r.refill),
      why: told ? fits(r.why[0]?.text) : null,
      days: r.days.filter(d => d.date >= W.monday).map(d => tidy({ day: named(E.s2d(d.date)), minutes: Number.isFinite(d.minutes) ? Math.round(d.minutes * 10) / 10 : null, rainInches: told && Number.isFinite(d.rain) ? Math.round(d.rain * 100) / 100 : null, usableWaterPct: told ? pct(d.date === W.day ? r.now?.level : d.pctFull) : null })),
      gap: is.minutesADay == null ? 'No minutes are set for that zone.' : '',
    });
  }

  // The hour a stretch begins or ends, with its day: "Mon, Dec 28, 6 PM".
  const hourOf = ms => new Date(ms).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }) + ', ' + clock(ms);
  const MOST_GAPS = 5;
  /** A house's week as the farm model has it (LRFHouseWeek.told), with the hours of the last seven days nothing was read in. Read from what is already here: steering() has the houses read first. */
  function steered(eng, g, day, ask) {
    const HW = LRFHouseWeek, H = LRFHouses, now = Date.now(), opts = LRFFarmWeek.weekOpts(eng, day), read = window.LRFClimateView?.walkDays?.();
    const x = Object.values(read?.houses || {}).find(h => bare(h.name) === bare(g.name)), settings = x && LRFClimateView.steerOf?.(x.id);
    const { gaps, unasked: lost } = x ? H.unread(read.days[x.id], now, date => LRFClimateView.askedAt(x.id, date)) : { gaps: [], unasked: [] };
    const it = ask ? HW.whatIf(eng, g.id, day, opts, ask) : { eng, farm: LRFFarmWeek.farmWeek(eng, day, opts) };
    if (!it) return { place: g.name, gap: 'Those are not growing in that house now.' };
    if (it.other) return { place: g.name, gap: 'That look can’t be tried: something else on this week’s walk, or your past stem checks, reads those plants another way.' };
    const silent = !read ? 'The greenhouse readings can’t be read right now' : !x || !H.isOld(x, now) ? '' : x.now ? 'This house has not been read since ' + hourOf(Date.parse(x.now.at)) : 'This house is not read';
    const told = HW.told(it.eng, it.farm, g.id, day, { steer: settings, silent, asked: it.asked });
    if (lost.length) told.mind = [...(told.mind || []), 'The readings of ' + (lost.length > 2 ? lost.length + ' of the last seven days' : lost.map(date => named(E.s2d(date))).join(' and ')) + ' could not all be fetched, so some hours are not known'];
    return tidy({
      place: g.name,
      day: named(E.s2d(day)),
      whatIf: ask ? 'If the ' + ask.crops.map(c => LRFCore.MOVE_CROP_LABELS[c].plural).join(' and ') + ' looked ' + HW.LOOKS[ask.look] + '. Nothing was changed.' + (it.asked ? ' There is no walk this week.' : '') : '',
      ...told,
      hoursNotRead: [...(gaps.length > MOST_GAPS ? [gaps.length - MOST_GAPS + ' earlier stretches'] : []), ...gaps.slice(-MOST_GAPS).map(s => hourOf(s.from) + ' to ' + hourOf(s.to))],
      hoursLookedAt: gaps.length ? 'the last 7 days' : '',
      hoursNotReadInAll: gaps.reduce((n, s) => n + Math.round((s.to - s.from) / 3600000), 0) || null,
    });
  }
  // "tomatoes" is both kinds where both stand
  const SAID_CROPS = [[/\b(?:cherry|grape)\b/, ['cherry']], [/\bfull size\b/, ['tomato']], [/\btomato(?:es)?\b/, ['tomato', 'cherry']], [/\bpeppers?\b/, ['pepper']], [/\b(?:cucumbers?|cukes?)\b/, ['cucumber']]];
  const SAID_LOOKS = { lean: -1, balanced: 0, lush: 1 };
  /** "House A", or "House A if tomatoes lush": the one thing a what-if changes is how a crop looked on the walk. */
  async function steering(name, day) {
    if (!page('water') || !A.feature('climate')) return { gap: 'Climate or Water is off on this farm.' };
    await LRFClimateReads.readNow();   // the week rests on the forecast and the houses' days; without them it says what is missing
    const eng = A.state.engine, sh = A.shows(eng), ids = LRFCore.houseIds(eng), today = A.today(), [, place, said] = /^(.*?)(?:\s+if\s+(.*))?$/i.exec(name);
    if (LRFAdviceLog.weekOf(E.d2s(day)) !== LRFAdviceLog.weekOf(today)) return { day: named(day), gap: 'Only this week’s move is worked out.' };
    const houses = eng.plan.gardens.filter(g => ids.includes(g.id) && g.active !== false && sh.garden(g)), mine = houses.filter(g => bare(g.name) === bare(place));
    if (mine.length !== 1) return { gap: 'No greenhouse in the plan has that name.', near: offered(place, houses.map(g => g.name)) };
    let ask;
    if (said) {
      const q = norm(said), look = Object.keys(SAID_LOOKS).filter(w => (' ' + q + ' ').includes(' ' + w + ' ')), crops = SAID_CROPS.find(([re]) => re.test(q))?.[1];
      if (look.length !== 1 || !crops || /\b(?:not|isnt|arent|wasnt|werent)\b/.test(q)) return { place: mine[0].name, gap: 'A what-if can only change how a crop looks: Lean, Balanced or Lush.' };
      const here = new Set(LRFCore.units(eng, mine[0].id, today).climate.occupants.map(o => LRFCore.moveCropOf(eng, o)));
      ask = { crops: crops.filter(c => here.has(c)), look: SAID_LOOKS[look[0]] };
      if (!ask.crops.length) return { place: mine[0].name, gap: 'Those are not growing in that house now.' };
    }
    return steered(eng, mine[0], today, ask);
  }

  const KINDS = { steering, bed, crop, tasks: (_, d) => tasks(d), week: (_, d) => week(d), guide, stock, house, weather: (_, d) => weather(d), harvest, zone };
  const NAMELESS = ['tasks', 'week', 'weather', 'harvest'];   // these answer with no name said
  /** look: { kind, name, day }. Gives back { kind, asked, …the record } or { kind, asked, gap }. */
  async function read(look) {
    const kind = Object.hasOwn(KINDS, look?.kind) ? look.kind : null;
    if (!kind) return null;
    const asked = String(look.name || '').trim().slice(0, 80);
    const day = /^\d{4}-\d\d-\d\d$/.test(look.day || '') && E.validDate(E.s2d(look.day)) ? E.s2d(look.day) : E.s2d(A.today());
    if (['bed', 'crop'].includes(kind) && !page('map')) return { kind, asked, gap: 'The map is off on this farm.' };
    if (!asked && !NAMELESS.includes(kind)) return { kind, asked, gap: 'Say which one.' };
    let got;
    try {
      got = await KINDS[kind](asked, day);
    } catch {
      got = { gap: 'That record can’t be read right now.' };
    }
    return { kind, asked, ...tidy(got) };
  }
  return { read, steered };
})();
