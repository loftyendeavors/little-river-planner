/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Physical water and fertilizer records. Store measured quantities and the recipe as used.
 * A report has its own identity. Reports can describe one physical job; only that job draws stock. */
(function (root) {
  'use strict';
  const values = map => Object.values(map || {});
  const put = (book, table, row) => ({ ...book, [table]: { ...book[table], [row.id]: row } });
  const compareIds = (a, b) => {
    const hasA = a != null && String(a) !== '';
    const hasB = b != null && String(b) !== '';
    if (hasA !== hasB) {
      return hasA ? -1 : 1;
    }
    return String(a ?? '').localeCompare(String(b ?? ''));
  };
  function hasTime(raw) {
    if (typeof raw !== 'string') {
      return false;
    }
    const text = raw.trim();
    const m = /^(\d{4})-(\d{2})-(\d{2})(?:$|[T\s])/.exec(text);
    if (!m) {
      return false;
    }
    const y = Number(m[1]);
    const mo = Number(m[2]);
    const d = Number(m[3]);
    const dt = new Date(Date.UTC(y, mo - 1, d));
    if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) {
      return false;
    }
    return Number.isFinite(Date.parse(text));
  }
  const sortTime = (a, b) => a.at.localeCompare(b.at) || compareIds(a.id, b.id);
  const scopeKey = report => JSON.stringify([...(report.beds || [])].sort());
  const stationKey = r => r.controller && r.station ? JSON.stringify([r.controller.trim().toLowerCase(),r.station]) : '';
  function feedKey(feed) {
    if (!feed) return '';
    return JSON.stringify([feed.mode,feed.tankId,feed.ratio,feed.treated,
      Object.entries(feed.stock || {}).sort(([a],[b])=>a.localeCompare(b)).map(([id,r])=>[id,r.lb,r.n,r.p,r.k])]);
  }
  // A run's stored flow as the figures it gives: its gpm and each bed's share of it; '' for a report that carries none.
  const fig = x => (Number.isFinite(x) ? +x.toFixed(9) : null);
  const flowKey = flow => (!flow ? '' : JSON.stringify([fig(flow.gpm), Object.entries(flow.beds || {}).sort(([a], [b]) => a.localeCompare(b)).map(([id, g]) => [id, fig(g)])]));
  function sameRunEvidence(a, b) {
    return ['elapsed','planned','meter','status','source','rate'].every(key=>(a[key] ?? null)===(b[key] ?? null)) && scopeKey(a)===scopeKey(b) && stationKey(a)===stationKey(b) && feedKey(a.feed)===feedKey(b.feed);
  }
  function number(raw, label, min = 0, max = Infinity) {
    if (raw == null || String(raw).trim() === '' || !Number.isFinite(Number(raw)) || Number(raw) < min || Number(raw) > max)
      throw Error('Enter ' + label + (min > 0 ? ' greater than zero.' : ' within its range.'));
    return Number(raw);
  }
  function name(raw, what) {
    const text = String(raw || '').trim();
    if (!text) throw Error('Enter ' + what + '.');
    return text;
  }
  function product(id, fields) {
    const row = { id, name: name(fields.name, 'a product name'), bag: fields.bag==null || fields.bag==='' ? null : number(fields.bag, 'bag weight', 0.000001) };
    for (const key of ['n', 'p', 'k']) row[key] = fields[key] == null || fields[key] === '' ? null : number(fields[key], 'a label percentage from 0 to 100', 0, 100);
    return row;
  }
  function snapshot(book, recipeId, gallons) {
    const rec = book.recipes?.[recipeId];
    if (!rec) throw Error('Choose a saved recipe first.');
    const items = {};
    for (const [id, pounds] of Object.entries(rec.items)) {
      const p = book.products?.[id];
      if (!p) throw Error('The recipe refers to a missing product.');
      items[id] = { name: p.name, lb: pounds * gallons / rec.gallons, n: p.n, p: p.p, k: p.k };
    }
    return items;
  }
  // A controller's own record of a run (js/hydrawise.js; its id begins "hw:") within five minutes of a watering of the same zone
  // that somebody recorded is that watering. Which watering it is is worked out here, from the reports the book holds now, and is
  // never stored on the report: a device that added the run before the typed watering reached it would otherwise have stored a
  // job of its own, and the one watering would count twice once the two books met.
  const NEAR = 5 * 60000, fromController = r => r.kind === 'run' && String(r.id).startsWith('hw:');
  /** The reports that say what fed a watering. What a clock's run carried is worked out from the tanks as they stood, so what somebody wrote down stands over it. */
  function feedReports(reports) {
    const all = reports.filter(r => r.feed), said = all.filter(r => !fromController(r));
    return said.length ? said : all;
  }
  // A time as it sorts: one that is missing comes after every one that is there (letters sort after digits).
  const timeKey = time => String(time || 'none');
  // A row that is no record is passed over, and a report that does not say when it was written down comes after those that do.
  // A watering with no readable time of its own is put last and never stops the sums; Water and a house's week each count it apart.
  function groups(book, kind, { untimed = kind === 'run' } = {}) {
    const byJob = new Map();
    const live = values(book.reports).filter(r=>r && r.kind===kind && !(r.id != null && book.voids?.[r.id]));
    const reviewOf = r => (r.id != null ? book.review?.[r.id] : undefined);
    const own = r => (reviewOf(r) === 'separate' ? r.id : r.job);
    const typed = kind === 'run' && live.some(fromController) ? live.filter(r => !fromController(r) && !book.cancelled?.[own(r)]) : [];
    const gap = (a, b) => Math.abs(Date.parse(a.at) - Date.parse(b.at));
    // A typed watering takes one controller's run at most: the nearest to it (then by the run's own job, the same on every device). A second
    // run near it was another opening of the valve and stands as a watering of its own, never a third report of the first.
    const taken = new Map(), joined = new Map();
    if (typed.length) for (const r of live.filter(r => fromController(r) && reviewOf(r) !== 'separate')) {
      const near = typed.filter(x => x.zoneId === r.zoneId && gap(x, r) <= NEAR).sort((a, b) => gap(a, r) - gap(b, r) || compareIds(a.id, b.id))[0];
      if (!near) continue;
      const job = own(near), d = gap(near, r), had = taken.get(job);   // r.job is the run itself: the same on every report of it, whichever device added it
      if (!had || d < had.d || (d === had.d && compareIds(r.job, had.run) < 0)) taken.set(job, { run: r.job, d });
    }
    for (const [job, t] of taken) joined.set(t.run, job);
    const jobOf = r => {
      if (reviewOf(r) === 'separate') return r.id;
      return (fromController(r) && joined.get(r.job)) || r.job;
    };
    for (const r of live.sort((a,b) => timeKey(a.entered).localeCompare(timeKey(b.entered)) || compareIds(a.id, b.id))) {
      const groupId = jobOf(r);
      if (book.cancelled?.[groupId]) continue;
      if (!byJob.has(groupId)) byJob.set(groupId, []);
      byJob.get(groupId).push(r);
    }
    const result = Array.from(byJob, ([id, reports]) => {
      const chosen = reports.find(r => r.id != null && r.id === book.accepted?.[id]) || reports[0];
      const pending = reports.filter(r => r === chosen || !reviewOf(r));
      const differing = key => new Set(pending.map(r=>r[key]).filter(v=>v!=null)).size > 1;
      const meterStations = new Set(pending.map(stationKey).filter(Boolean));
      const meterConflict = kind === 'run' && (differing('meter') || meterStations.size>1);
      const workConflict = kind === 'run' && (differing('status') || differing('elapsed'));
      const elapsed=kind==='run' && !workConflict ? pending.find(r=>r.elapsed!=null)?.elapsed ?? null : null;
      // A missing rate can be an explicit choice to omit today's setting on a past run.
      const rateConflict = kind === 'run' && chosen.status!=='Skipped' && pending.every(r=>r.meter==null)
        && new Set(pending.map(r=>r.rate ?? null)).size>1;
      // The flow a run stores gives an unmetered run its gallons, so reports that store different flows, or a flow beside none, hold
      // the run as differing rates do, never the flow of the report entered first (#142). A metered run's gallons stand on its meter
      // and its flows only share them among its beds: where those differ, its shares by bed are held instead, and its gallons stand.
      const unmetered = pending.every(r=>r.meter==null);
      const flowConflict = kind === 'run' && chosen.status!=='Skipped' && unmetered && new Set(pending.map(r=>flowKey(r.flow))).size>1;
      const shareConflict = kind === 'run' && chosen.status!=='Skipped' && !unmetered && new Set(pending.filter(r=>r.flow).map(r=>flowKey(r.flow))).size>1;
      const scopeConflict = kind === 'run' && new Set(pending.map(scopeKey)).size>1;
      const fedBy=feedReports(pending);
      const reportedMeter=pending.find(r=>r.meter!=null)?.meter;
      const feedConflict=kind==='run' && (new Set(fedBy.map(r=>feedKey(r.feed))).size>1 ||
        (reportedMeter!=null && fedBy.some(r=>r.feed.mode==='part' && r.feed.treated>reportedMeter)));
      const planned = kind === 'run' && !differing('planned') ? pending.find(r => r.planned != null)?.planned ?? null : null;
      const unsettled = pending.filter(r => r !== chosen && (
        kind === 'refill' && (!r.reminder || !chosen.reminder || r.at.slice(0,16) !== chosen.at.slice(0,16) || JSON.stringify(r.items) !== JSON.stringify(chosen.items) || r.remainder !== chosen.remainder || r.gallons !== chosen.gallons) ||
        kind === 'run' && (workConflict || differing('planned') || meterConflict || rateConflict || flowConflict || shareConflict || scopeConflict || feedConflict) ||
        kind === 'spread' && JSON.stringify(r.items) !== JSON.stringify(chosen.items) ||
        (kind === 'delivery' || kind === 'count') && (r.items[r.productId].lb !== chosen.items[chosen.productId].lb ||
          kind === 'delivery' && r.at.slice(0,16) !== chosen.at.slice(0,16))));
      return { id, chosen, reports, unsettled, meterConflict, workConflict, rateConflict, flowConflict, shareConflict, scopeConflict, feedConflict, elapsed, planned, pending };
    }).sort((a, b) => (untimed
      ? timeKey(hasTime(a.chosen.at) ? a.chosen.at : '').localeCompare(timeKey(hasTime(b.chosen.at) ? b.chosen.at : '')) || compareIds(a.chosen.id, b.chosen.id) || compareIds(a.id, b.id)
      : sortTime(a.chosen, b.chosen)));
    if (kind === 'run') {
      const byStationTime = new Map();
      for (const group of result) {
        for (const r of group.pending) {
          const station = stationKey(r);
          if (!station) continue;
          if (untimed && !hasTime(r.at)) continue;
          const key = JSON.stringify([station,r.at.trim().slice(0,16)]);
          if (!byStationTime.has(key)) byStationTime.set(key,new Set());
          byStationTime.get(key).add(group);
        }
      }
      for (const matches of byStationTime.values()) {
        if (matches.size<2) continue;
        for (const g of matches) {
          g.workConflict=true;
          g.overlap=[...new Set([...(g.overlap || []),...[...matches].map(m=>m.id)])];
        }
      }
    }
    return result;
  }
  const lastMix = (book, tankId) => groups(book, 'refill').filter(g => g.chosen.tankId === tankId).at(-1);
  // Two phones can both know the last accepted refill. A later upload does not start a new cycle.
  // The cycle number is derived from a stable physical group, independent of which report was accepted.
  function cycle(book, tankId) {
    const last = lastMix(book, tankId);
    if (!last) return JSON.stringify([tankId, 'initial']);
    // Hash the physical group ID to keep chained offline identifiers short across seasons.
    let a = 2166136261, b = 5381;
    for (const c of last.id) { a = Math.imul(a ^ c.charCodeAt(0), 16777619); b = Math.imul(b, 33) ^ c.charCodeAt(0); }
    return JSON.stringify([tankId, (a >>> 0).toString(36), (b >>> 0).toString(36)]);
  }
  function nextJob(book, anchor) {
    let key = anchor, attempt = 0;
    while (book.cancelled?.[key]) key = anchor + '~' + (++attempt);
    return key;
  }
  function occurrence(book, tankId, at, fallback) {
    const mixes = groups(book,'refill').filter(g => g.chosen.tankId === tankId);
    const minute = at.slice(0,16);
    const sameTime = mixes.find(g => g.reports.some(r => r.at.slice(0,16) === minute));
    if (sameTime) return sameTime.id;
    const latest = mixes.at(-1);
    return latest && at < latest.chosen.at ? JSON.stringify([tankId, minute]) : fallback;
  }
  function refill(book, tank, opts) {
    const remaining = opts.remainder == null || opts.remainder === '' ? null : number(opts.remainder, 'measured gallons remaining');
    const gallons = opts.actual && (opts.gallons == null || opts.gallons === '') ? null : number(opts.gallons, 'final stock gallons', 0.000001);
    if (remaining != null && gallons != null && remaining > gallons) throw Error('The remainder exceeds the final stock volume.');
    const items = opts.actual ? {} : snapshot(book, tank.recipeId, gallons - (remaining || 0));
    if (opts.actual) {
      for (const [id, raw] of Object.entries(opts.actual)) {
        const p = book.products?.[id];
        if (!p) throw Error('Choose a saved product.');
        items[id] = { name: p.name, n: p.n, p: p.p, k: p.k, lb: raw === '' || raw == null ? null : number(raw, 'actual fresh pounds') };
      }
    }
    return { id: opts.id, job: opts.job, at: opts.at, entered: opts.entered, kind: 'refill', gardenId: tank.gardenId,
      tankId: tank.id, beds: [...(tank.beds || [])], label: tank.name, recipe: book.recipes[tank.recipeId].name, gallons, remainder: remaining,
      reminder: !!opts.reminder, items };
  }
  function run(zone, opts) {
    const elapsed = opts.elapsed == null || opts.elapsed === '' ? (opts.status==='Skipped'?0:null) : number(opts.elapsed,'elapsed minutes');
    const planned = opts.planned === '' || opts.planned == null ? null : number(opts.planned, 'planned minutes');
    const meter = opts.meter === '' || opts.meter == null ? null : number(opts.meter, 'metered gallons');
    if (elapsed==null && meter==null) throw Error('Enter the water in gallons or the actual minutes.');
    if (!['Completed','Interrupted','Skipped'].includes(opts.status)) throw Error('Choose a run status.');
    if (opts.status === 'Skipped' && (elapsed || meter)) throw Error('A skipped run has no elapsed time or metered water.');
    return { id: opts.id, job: JSON.stringify([zone.id, opts.at]), kind: 'run', gardenId: zone.gardenId, zoneId: zone.id, beds: [...(zone.beds || [])], label: zone.name,
      at: opts.at, entered: opts.entered, status: opts.status, elapsed, planned, meter, rate: zone.rate ?? null, source: opts.source };
  }
  /** Whether "Ended now" is offered: only for a Completed run with a positive actual duration (never Skipped, Interrupted, or gallons-only) (#760). */
  function canEndNow(status, elapsed) {
    if (status !== 'Completed') {
      return false;
    }
    if (elapsed == null || String(elapsed).trim() === '') {
      return false;
    }
    const min = Number(elapsed);
    return Number.isFinite(min) && min > 0;
  }
  /** Work out a completed run's start instant from when it ended and its elapsed minutes (#760).
   *  Subtracts in physical UTC milliseconds so midnight crossings and DST jumps stay exact, flooring the end instant to whole minutes first to match datetime-local. */
  function runStartFromEnd(endedAt, minutes) {
    const endMs = endedAt instanceof Date ? +endedAt : (typeof endedAt === 'number' ? endedAt : Date.parse(endedAt));
    const min = minutes == null || String(minutes).trim() === '' ? NaN : Number(minutes);
    if (!Number.isFinite(endMs) || !Number.isFinite(min) || !(min > 0)) {
      return null;
    }
    const baseEndMs = Math.floor(endMs / 60000) * 60000;
    const startDate = new Date(baseEndMs - Math.round(min * 60000));
    return Number.isFinite(+startDate) ? startDate.toISOString() : null;
  }
  const FULL_MONTHS_LIST = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  function clockParts(ms, timeZone) {
    const opts = { year: 'numeric', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZoneName: 'short' };
    if (timeZone) {
      opts.timeZone = timeZone;
    }
    const parts = {};
    for (const p of new Intl.DateTimeFormat('en-US', opts).formatToParts(new Date(ms))) {
      parts[p.type] = p.value;
    }
    return {
      year: Number(parts.year),
      month: Number(parts.month),
      day: Number(parts.day),
      hour: Number(parts.hour) % 24,
      minute: Number(parts.minute),
      tz: parts.timeZoneName || ''
    };
  }
  function clockText(p) {
    if (p.hour === 12 && p.minute === 0) {
      return 'noon';
    }
    if (p.hour === 0 && p.minute === 0) {
      return 'midnight';
    }
    const h12 = p.hour % 12 || 12;
    const ampm = p.hour < 12 ? 'am' : 'pm';
    return p.minute === 0 ? `${h12} ${ampm}` : `${h12}:${String(p.minute).padStart(2, '0')} ${ampm}`;
  }
  /** Format a run's start–end span for preview (e.g. "11:40 am – noon") when start and positive minutes are given (#760). */
  function runWindow(startAt, elapsed, opts = {}) {
    const startMs = startAt instanceof Date ? +startAt : (typeof startAt === 'number' ? startAt : Date.parse(startAt));
    const min = elapsed == null || String(elapsed).trim() === '' ? NaN : Number(elapsed);
    if (!Number.isFinite(startMs) || !Number.isFinite(min) || !(min > 0)) {
      return '';
    }
    const endMs = startMs + Math.round(min * 60000);
    if (!Number.isFinite(+new Date(startMs)) || !Number.isFinite(+new Date(endMs))) {
      return '';
    }
    const a = clockParts(startMs, opts.timeZone);
    const b = clockParts(endMs, opts.timeZone);
    const sameDay = a.year === b.year && a.month === b.month && a.day === b.day;
    const sameYear = a.year === b.year;
    const tzChanged = Boolean(a.tz && b.tz && a.tz !== b.tz);
    const fmt = (p, withDate) => {
      const time = clockText(p) + (tzChanged ? ' ' + p.tz : '');
      if (!withDate) {
        return time;
      }
      const date = `${FULL_MONTHS_LIST[p.month - 1]} ${p.day}` + (sameYear ? '' : `, ${p.year}`);
      return `${date}, ${time}`;
    };
    return `${fmt(a, !sameDay)} \u2013 ${fmt(b, !sameDay)}`;
  }
  function water(group) {
    const r = group.chosen;
    if (group.workConflict) return { gallons: null, basis: 'Run details disputed' };
    if (r.status === 'Skipped') return { gallons: 0, basis: 'Skipped' };
    if (group.meterConflict) return { gallons: null, basis: 'Conflicting meter readings' };
    if (group.rateConflict) return { gallons: null, basis: 'Conflicting rated flow' };
    if (group.flowConflict) return { gallons: null, basis: 'Conflicting tape flow' };
    const metered = r.meter ?? (group.pending || group.reports).find(x => x.meter != null && (x.elapsed==null || r.elapsed==null || x.elapsed===r.elapsed) && x.status === r.status)?.meter;
    if (metered != null) return { gallons: metered, basis: 'Metered' };
    const elapsed=group.elapsed ?? r.elapsed;
    // H0: a run in a garden with a tape carries its flow, worked once from the plantings on its day and never again on reading
    const flow = r.flow || (group.pending || group.reports).find(x => x.flow)?.flow;
    if (flow) {
      if (!Number.isFinite(flow.gpm)) return { gallons: null, basis: flow.why || 'Flow unknown' };
      return elapsed != null ? { gallons: flow.gpm * elapsed, basis: 'Estimated' } : { gallons: null, basis: 'Unknown' };
    }
    if (Number.isFinite(r.rate) && elapsed != null) return { gallons: r.rate * elapsed, basis: 'Estimated' };
    return { gallons: null, basis: 'Unknown' };
  }
  /** A run's beds, each with its share of the run's stored flow, for the ledger by bed; null for a run that stores no flow. While
   *  its reports' flows are held for review every bed's share is unknown (#142): its water is not handed out by either report's. */
  function runBeds(group) {
    const r = group.chosen, flow = r.flow || (group.pending || group.reports).find(x => x.flow)?.flow;   // never a report the grower turned down in review
    if (!flow) return null;
    const held = group.flowConflict || group.shareConflict;
    return (r.beds || []).map(id => ({ id, gpm: !held && flow.beds && id in flow.beds ? flow.beds[id] : null }));
  }
  function runSummary(groups) {
    const total = { started: 0, skipped: 0, interrupted: 0, minutes: 0, unknownMinutes: 0, disputed: 0,
      metered: null, estimated: null, unknown: 0, noTime: 0, reviews: [] };
    for (const group of groups) {
      const r = group.chosen;
      if (group.unsettled.length || group.overlap) total.reviews.push(group);
      if (!hasTime(r.at)) {
        total.noTime++;
      }
      if (group.workConflict) {
        total.disputed++;
      } else if (r.status === 'Skipped') {
        total.skipped++;
        continue;
      } else {
        total.started++;
        const elapsed=group.elapsed ?? r.elapsed;
        if(elapsed==null) total.unknownMinutes++; else total.minutes += elapsed;
        if (r.status === 'Interrupted') total.interrupted++;
      }
      const amount = water(group);
      if (amount.gallons == null) total.unknown++;
      else if (amount.basis === 'Metered') total.metered = (total.metered || 0) + amount.gallons;
      else if (amount.basis === 'Estimated') total.estimated = (total.estimated || 0) + amount.gallons;
    }
    return total;
  }
  // Convert a grower's chosen per-acre rate using the area to which it applies.
  function targetPounds(area, rates) {
    const acres = number(area, 'the treated area', 0.000001) / 43560;
    return Object.fromEntries(['n','p','k'].map(key => [key, rates[key] == null || rates[key] === '' ? null : acres * number(rates[key], 'the target rate')]));
  }
  function nutrientTotals(items) {
    return Object.fromEntries(['n','p','k'].map(key => {
      let pounds = 0;
      for (const item of values(items)) {
        if (item.lb === 0 || item[key] === 0) continue;
        if (item.lb == null || item[key] == null) return [key,null];
        pounds += item.lb * item[key] / 100;
      }
      return [key,pounds];
    }));
  }
  // A recipe's label-basis contribution at the entered dilution, using US liquid gallons.
  // This describes the recipe only. Measured source water and delivery are separate observations.
  const mgPerL = 453592.37 / 3.785411784;
  function stockWeight(ppm, n, gallons, ratio) {
    const concentration=number(ppm,'the target ppm N',0.000001);
    const nitrogen=number(n,'the fertilizer nitrogen percentage',0.000001,100)/100;
    return concentration*number(gallons,'the final stock volume',0.000001)*number(ratio,'the injection ratio',1)/(mgPerL*nitrogen);
  }
  function recipeConcentration(book, recipeId, ratio) {
    return stockConcentration(snapshot(book,recipeId,1),ratio);
  }
  function stockConcentration(stock,ratio) {
    const dilution=number(ratio,'the injector dilution denominator',1), lbPerGallon=nutrientTotals(stock);
    return Object.fromEntries(Object.entries(lbPerGallon).map(([key,lb]) =>
      [key, lb == null ? null : lb * mgPerL / dilution]));
  }
  function injectedFeed(book,tank,mode,ratio,treated) {
    if(mode==='plain') return {mode};
    if(!['whole','part'].includes(mode) || !tank || !book.recipes?.[tank.recipeId]) throw Error('Choose the Dosatron used for this watering.');
    return {mode,tankId:tank.id,tankName:tank.name,recipe:book.recipes[tank.recipeId].name,
      ratio:number(ratio,'the injection ratio',1),treated:mode==='part' && treated!=null && String(treated).trim()!==''?number(treated,'the gallons watered with fertilizer',0.000001):null,
      stock:snapshot(book,tank.recipeId,1)};
  }
  function feedDelivery(group) {
    // The injector's evidence belongs to the watering, whichever report's figures were accepted for its water: a controller's
    // report chosen in a review must not take the grower's away.
    const others=feedReports(group.reports);
    let feed=others.includes(group.chosen)?group.chosen.feed:null;
    if(!feed) {
      if(new Set(others.map(r=>feedKey(r.feed))).size>1) return {feed:others[0].feed,held:true};
      feed=others[0]?.feed;
    }
    if(!feed) return null;
    if(group.workConflict || group.scopeConflict || group.feedConflict) return {feed,held:true};
    if(feed.mode==='plain' || group.chosen.status==='Skipped') return {feed,plain:true};
    const volume=water(group);
    if(group.meterConflict || group.rateConflict || group.flowConflict || (feed.mode==='part' && volume.gallons!=null && feed.treated>volume.gallons)) return {feed,held:true};
    const gallons=feed.mode==='part'?feed.treated:volume.gallons;
    if(gallons==null) return {feed,gallons:null};
    const stockGallons=gallons/feed.ratio;
    const items=values(feed.stock).map(item=>({...item,lb:item.lb*stockGallons}));
    return {feed,gallons,stockGallons,totals:nutrientTotals(items)};
  }
  // What reached a garden through its injectors. A tank mix and a logged watering count the same fertilizer: the mix when the
  // product went into the tank, the watering when the stock went down the line. Neither record is ever whole (a clock waters
  // unlogged, a bucket is refilled unticked), and product that was never mixed cannot have been injected. So each is a floor
  // under what was fed, the larger of the two stands, and they are never added. Each row holds one job's pounds of n, p and k;
  // a null is a job whose weight or label is not known, counted and left out of the sum.
  function injectorFeed(mixes, waterings) {
    const side = rows => {
      const sum = key => rows.reduce((total, row) => (row[key] == null ? total : (total ?? 0) + row[key]), null);
      return { n: sum('n'), p: sum('p'), k: sum('k'), count: rows.length, unknown: rows.filter(row => row.n == null).length };
    };
    const tanks = side(mixes), logged = side(waterings);
    const basis = !tanks.count && !logged.count ? null : !logged.count || (tanks.count && (tanks.n ?? 0) >= (logged.n ?? 0)) ? 'tanks' : 'waterings';
    return { basis, tanks, waterings: logged, counted: basis === 'tanks' ? tanks : basis ? logged : null };
  }
  // A garden's injectors, each counted by itself: one tank's mixes say nothing of another tank's waterings, so the larger
  // of the two is taken tank by tank and the tanks are added. Each row holds one job (its pounds of n, p and k, the tank it
  // belongs to, and anything else the caller wants back). rows: the jobs that are counted, as they were given.
  function gardenFeed(mixes, waterings) {
    // A job that names no tank belongs to the garden's one tank where it has only one: on a tank of its own it would be added
    // to that tank's mixes, the same fertilizer twice.
    const named = new Set([...mixes, ...waterings].map(row => row.tank).filter(Boolean)), only = named.size === 1 ? [...named][0] : '';
    const tanks = new Map(), of = row => { const key = row.tank || only; if (!tanks.has(key)) tanks.set(key, { mixes: [], waterings: [] }); return tanks.get(key); };
    for (const row of mixes) of(row).mixes.push(row);
    for (const row of waterings) of(row).waterings.push(row);
    const parts = [...tanks].map(([tank, jobs]) => ({ tank, ...injectorFeed(jobs.mixes, jobs.waterings), jobs }));
    const rows = parts.flatMap(part => (part.basis === 'tanks' ? part.jobs.mixes : part.jobs.waterings));
    const sum = key => rows.reduce((total, row) => (row[key] == null ? total : (total ?? 0) + row[key]), null);
    const by = basis => parts.filter(part => part.basis === basis).reduce((total, part) => total + part.counted.count, 0);
    // Nitrogen is added up as far as it is known, and what is missing is said beside the figure (the counts below). P and K have
    // no such line, so one job without them leaves the total unknown, as in the rows of the table above it.
    const whole = key => (rows.some(row => row[key] == null) ? null : sum(key));
    return { parts, rows, counted: rows.length ? { n: sum('n'), p: whole('p'), k: whole('k') } : null, mixes: by('tanks'), waterings: by('waterings'),
      // mixes of unknown weight are said wherever they stand, counted tank or not: a floor with a hole in it
      unknownMixes: mixes.filter(row => row.n == null).length, unknownWaterings: parts.filter(part => part.basis === 'waterings').reduce((total, part) => total + part.counted.unknown, 0) };
  }
  function tapeFlow(beds, lines, ratedPerHundredFt) {
    const count = number(lines, 'the number of tape lines per bed', 1);
    if (!Number.isInteger(count)) throw Error('Enter a whole number of tape lines per bed.');
    const rate = number(ratedPerHundredFt, 'the rated tape flow', 0.000001);
    if (!beds.length) throw Error('Select the beds watered by this zone.');
    return beds.reduce((flow,bed) => flow + number(bed.l,'the served bed length',0.000001) * count * rate / 100,0);
  }
  function zoneRate(zone, beds) {
    if (zone.tapeRate == null) return zone.rate ?? null;
    const served = (zone.beds || []).map(id => beds.find(bed=>bed.id===id && bed.gardenId===zone.gardenId));
    if (!served.length || served.some(bed=>!bed || !(bed.l>0))) return null;
    return tapeFlow(served,zone.lines,zone.tapeRate);
  }
  const MAX_RUN_MINUTES = [1, 240];
  const MAX_RUNS_A_DAY = [1, 48];
  function zoneMaxMinutes(raw) {
    if (raw == null || String(raw).trim() === '') {
      return null;
    }
    const n = number(raw, 'the longest run in minutes (1 to 240)', MAX_RUN_MINUTES[0], MAX_RUN_MINUTES[1]);
    if (!Number.isInteger(n)) {
      throw Error('Enter the longest run in whole minutes, from 1 to 240.');
    }
    return n;
  }
  function zoneMaxRuns(raw) {
    if (raw == null || String(raw).trim() === '') {
      return null;
    }
    const n = number(raw, 'the most runs a day', MAX_RUNS_A_DAY[0], MAX_RUNS_A_DAY[1]);
    if (!Number.isInteger(n)) {
      throw Error('Enter the most runs a day as a whole number.');
    }
    return n;
  }
  /** Non-throwing reader of a zone's hard maximum fields (#800); older backups without them read as unset. */
  function readZoneLimits(zone) {
    const rawMin = zone && zone.maxMinutes;
    const minNum = rawMin != null && rawMin !== '' ? Number(rawMin) : NaN;
    const maxMinutes = Number.isInteger(minNum) && minNum >= MAX_RUN_MINUTES[0] && minNum <= MAX_RUN_MINUTES[1] ? minNum : null;
    const rawRuns = zone && zone.maxRuns;
    const runsNum = rawRuns != null && rawRuns !== '' ? Number(rawRuns) : NaN;
    const maxRuns = Number.isInteger(runsNum) && runsNum >= MAX_RUNS_A_DAY[0] && runsNum <= MAX_RUNS_A_DAY[1] ? runsNum : null;
    return { maxMinutes, maxRuns, maxSet: maxMinutes != null };
  }
  /** Store validated longest run (maxMinutes) and optional bag maxRuns on a zone record (#800). */
  function setZoneLimits(book, zoneId, fields = {}) {
    const existing = book && book.zones && book.zones[zoneId];
    if (!existing) {
      throw Error('Choose a saved irrigation zone first.');
    }
    const next = { ...existing };
    if ('maxMinutes' in fields) {
      next.maxMinutes = zoneMaxMinutes(fields.maxMinutes);
    }
    if ('maxRuns' in fields) {
      next.maxRuns = zoneMaxRuns(fields.maxRuns);
    }
    return put(book, 'zones', next);
  }
  /** Daily hard maximum for a zone (#800 Rule 1): maxMinutes * runsADay; for bags, minutesARun * maxRuns (defaults to current runsADay). Unset maxMinutes returns maxSet: false and no cap. */
  function zoneHardMax(zone, opts = {}) {
    const { maxMinutes, maxRuns, maxSet } = readZoneLimits(zone);
    if (!maxSet) {
      return { maxSet: false, maxMinutes: null, maxRuns: null, max: null };
    }
    const isBags = opts.kind === 'bags' || opts.kind === 'bag' || opts.method === 'bag';
    if (isBags) {
      const currentRuns = Number.isInteger(opts.runsADay) && opts.runsADay >= 1 ? opts.runsADay : null;
      const effectiveRuns = maxRuns != null ? maxRuns : currentRuns;
      const perRun = Number.isFinite(opts.minutesARun) && opts.minutesARun > 0 ? Math.min(opts.minutesARun, maxMinutes) : null;
      const max = perRun != null && effectiveRuns != null ? perRun * effectiveRuns : null;
      return { maxSet: true, maxMinutes, maxRuns: effectiveRuns, max };
    }
    const defaultRuns = opts.kind === 'house' ? 3 : 1;
    const runs = Number.isInteger(opts.runsADay) && opts.runsADay >= 1 ? opts.runsADay : defaultRuns;
    return { maxSet: true, maxMinutes, maxRuns: null, max: maxMinutes * runs };
  }
  // ── H0: drip tape, regulators and injectors, and the lines of tape a planting runs ──
  // The lists the planner knows from the makers' sheets. They are never written into a plan: a grower's own ("Other…") is kept
  // under lrfNext.waterFeed beside them, and a garden names the one it uses in its setup (setups, by garden). Nothing reads a
  // tape until the grower chooses one for a garden: until then its zones keep their typed tapeRate and lines, and its runs the
  // gallons they were given.
  const fc = (spacing, gpm) => ({ id: 'fc-' + spacing + '-' + String(gpm).replace('.', ''), name: 'Toro FlowControl · ' + spacing + ' in · ' + gpm + ' gpm/100 ft',
    spacing, gpm, psi: 10, exponent: 0.3, minPsi: 4, maxPsi: 16, builtIn: true });
  const BUILT_IN = {
    tapes: [fc(12, 0.34), fc(12, 0.45), fc(12, 0.22), fc(6, 0.67), fc(8, 0.5)],
    regulators: [{ id: 'reg-15', name: '15 psi regulator · 0.5–15 gpm', psi: 15, minGpm: 0.5, maxGpm: 15, builtIn: true }],
    injectors: [{ id: 'inj-14', name: '14 gpm injector · 1:500–1:50', maxGpm: 14, minRatio: 50, maxRatio: 500, builtIn: true }],
  };
  const STANDARD = { tapes: 'fc-12-034', regulators: 'reg-15', injectors: 'inj-14' };
  /** One kind of equipment, the makers' first and then the grower's own. */
  const equipment = (book, kind) => [...BUILT_IN[kind], ...values(book?.[kind]).sort((a, b) => a.name.localeCompare(b.name))];
  const piece = (book, kind, id) => (id ? equipment(book, kind).find(x => x.id === id) || null : null);
  /** The farm's standard of a kind: set once on the Water page, else the makers' default. */
  const standard = (book, kind) => piece(book, kind, book?.standard?.[kind]) || piece(book, kind, STANDARD[kind]);
  /** What a garden uses: its own choice, else the farm's standard. A garden "has a tape" only once one is chosen for it. */
  function gardenKit(book, gardenId) {
    const own = book?.setups?.[gardenId] || null;
    return { setup: own, tape: own ? piece(book, 'tapes', own.tape) : null, regulator: piece(book, 'regulators', own?.regulator) || standard(book, 'regulators'),
      injector: piece(book, 'injectors', own?.injector) || standard(book, 'injectors'), missingTape: Boolean(own?.tape && !piece(book, 'tapes', own.tape)) };
  }
  /** A tape, regulator or injector typed in by the grower ("Other…"). */
  function equipmentItem(kind, id, f) {
    const row = { id, name: name(f.name, 'a name') };
    if (kind === 'tapes') {
      Object.assign(row, { spacing: number(f.spacing, 'the emitter spacing in inches', 0.000001), gpm: number(f.gpm, 'the rated flow per 100 ft', 0.000001), psi: number(f.psi, 'the rated pressure', 0.000001),
        exponent: number(f.exponent, 'the emitter exponent from 0 to 1', 0, 1), minPsi: number(f.minPsi, 'the lowest working pressure'), maxPsi: number(f.maxPsi, 'the highest working pressure', 0.000001) });
      if (row.minPsi > row.maxPsi) throw Error('The lowest working pressure is above the highest.');
    } else if (kind === 'regulators') {
      Object.assign(row, { psi: number(f.psi, 'the regulated pressure', 0.000001), minGpm: number(f.minGpm, 'the lowest flow'), maxGpm: number(f.maxGpm, 'the highest flow', 0.000001) });
      if (row.minGpm > row.maxGpm) throw Error('The lowest flow is above the highest.');
    } else if (kind === 'injectors') {
      Object.assign(row, { maxGpm: number(f.maxGpm, 'the highest flow', 0.000001), minRatio: number(f.minRatio, 'the strongest ratio (1:50 is 50)', 1), maxRatio: number(f.maxRatio, 'the weakest ratio (1:500 is 500)', 1) });
      if (row.minRatio > row.maxRatio) throw Error('The strongest ratio is weaker than the weakest.');
    } else throw Error('Choose tape, a regulator or an injector.');
    return row;
  }
  /** A tape's flow per 100 ft at a pressure at the tape: rated × (psi ÷ rated psi)^exponent. No pressure: the rating. */
  function tapeAt(tape, psi) {
    if (psi == null || psi === '') return tape.gpm;
    return tape.gpm * Math.pow(number(psi, 'the pressure at the tape', 0.000001) / tape.psi, tape.exponent);
  }
  /** mL one emitter gives in so many minutes at the tape's rating: the figure a catch test is held to. */
  const ratedCatch = (tape, minutes = 5) => tape.gpm * tape.spacing / 1200 * 3785.411784 * minutes;
  /** The flow per 100 ft a garden's zones run at, and on what it rests: a catch test, a typed pressure, or the rating (Estimated). */
  function zoneFactor(tape, setup) {
    if (setup?.catchMl > 0) { const factor = setup.catchMl / ratedCatch(tape); return { gpm: tape.gpm * factor, factor, basis: 'Catch test' }; }
    if (setup?.psi > 0) { const gpm = tapeAt(tape, setup.psi); return { gpm, factor: gpm / tape.gpm, basis: 'Pressure at the tape' }; }
    return { gpm: tape.gpm, factor: 1, basis: 'Estimated' };
  }
  /** One bed's flow: gpm per 100 ft × its length × its lines ÷ 100. The tape runs the bed's whole length, however it is shared.
   *  Null where the bed has no length or the lines are not a count: never NaN. */
  const bedGpm = (perHundred, lengthFt, lines) => (Number.isFinite(perHundred) && lengthFt > 0 && Number.isInteger(lines) && lines >= 0 ? perHundred * lengthFt * lines / 100 : null);
  /** Inches of water over an area: US gallons over square feet. */
  const inchesOver = (gallons, sqft) => gallons * 231 / 144 / sqft;
  /** Pounds of a nutrient in so many gallons at a ppm. */
  const poundsAt = (ppm, gallons) => ppm * gallons / mgPerL;
  const perAcre = (pounds, sqft) => pounds * 43560 / sqft;

  // ── A planting's lines (H0, design B). A press writes only the planting pressed: tapeLines and tapeLinesAt (when it
  // was set), read together. MOST_LINES is the most that can be set. A plan saved with 5 or 6 waters by that count until the grower
  // says how many there are, for a figure lowered by itself would lengthen a run without anyone asking. A bed has one header, so on
  // any day its count is resolved, never copied: among the plantings in the ground in it that day that hold a count of their own, the
  // one set latest; a tie in that time goes to the planting whose id sorts first. With none, the crop's usual count of the planting
  // in the ground that day that went in first (a tie: id first), else none. "In the ground" runs from the day it holds its ground to
  // its last picking, or to the day before it failed: a failed planting's count stands for the days it was in, and sets nothing from
  // the day it failed.
  const standEnd = (eng, p, r) => (typeof eng.standsThrough === 'function' ? +eng.standsThrough(p, r) : Math.min(+eng.occupancyThrough(p, r), +r.last));
  const inGround = (eng, p, r, date) => +eng.occupancyFrom(p, r) <= +date && +date <= standEnd(eng, p, r);
  const MOST_LINES = 4;
  const ownLines = p => (Number.isInteger(p.tapeLines) && p.tapeLines >= 1 && p.tapeLines <= 6 ? p.tapeLines : null);
  const spanOf = (eng, q, x) => {
    const a = +eng.occupancyFrom(q, x);
    const b = standEnd(eng, q, x);
    return a <= b ? [a, b] : [NaN, NaN];
  };
  /** The plantings that share lines with this one: those in its soil bed whose days touch its days, and theirs, and so on. Itself first. */
  function lineMates(eng, p) {
    const r = p && eng.calc(p);
    if (!r || !eng.isSoilBed(r.b)) return p ? [p] : [];
    const own = spanOf(eng, p, r);
    if (!Number.isFinite(own[0])) return [p];
    const all = eng.plantingsIn(r.b.id).map(q => ({ q, x: eng.calc(q) })).filter(o => o.x).map(o => ({ q: o.q, s: spanOf(eng, o.q, o.x) })).filter(o => Number.isFinite(o.s[0]));
    const group = [all.find(o => o.q.id === p.id) || { q: p, s: own }];
    for (let grew = true; grew;) {
      grew = false;
      for (const o of all) if (!group.includes(o) && group.some(g => o.s[0] <= g.s[1] && g.s[0] <= o.s[1])) { group.push(o); grew = true; }
    }
    return group.map(o => o.q);
  }
  /** The one count of the plantings given, all in the ground in one bed on one day: { lines, from, by }. */
  // The time a count was set is each device's own clock, so a device whose clock runs ahead wins a race it lost in real time: that
  // skew is accepted (a press is a statement of the bed, and the bed always resolves to one count on every device). A time that is
  // not a valid time is no time; a count with no time loses to any count with one, and among themselves those go by the id rule.
  const setAt = p => { const t = Date.parse(p.tapeLinesAt); return Number.isFinite(t) ? t : null; };
  function resolveLines(eng, here) {
    const own = here.filter(p => ownLines(p) != null).sort((a, b) => {
      const ta = setAt(a), tb = setAt(b);
      if (ta != null && tb != null && ta !== tb) return tb - ta;   // the later set first
      if ((ta == null) !== (tb == null)) return ta == null ? 1 : -1;   // a count with a time before one without
      return String(a.id).localeCompare(String(b.id));   // the same time, or neither has one: the id that sorts first
    });
    if (own.length) return { lines: ownLines(own[0]), from: 'planting', by: own[0] };
    const first = here.map(p => ({ p, r: eng.calc(p) })).filter(o => o.r).sort((a, b) => (+eng.occupancyFrom(a.p, a.r) - +eng.occupancyFrom(b.p, b.r)) || String(a.p.id).localeCompare(String(b.p.id)))
      .find(o => Number.isInteger(eng.crop(o.p.cropId)?.tapeLines));
    return first ? { lines: eng.crop(first.p.cropId).tapeLines, from: 'crop', by: first.p } : { lines: null, from: null, by: null };
  }
  /** The day a planting's count is read on: the day asked where it is in the ground then, else its first day in the ground. */
  function dayFor(eng, p, date) {
    const r = eng.calc(p);
    if (!r) return date;
    const [a, b] = spanOf(eng, p, r);
    if (!Number.isFinite(a)) return date || r.field;
    return date && +date >= a && +date <= b ? date : new Date(a);
  }
  /** A planting's lines on a day (by default its first in the ground): the bed's resolved count, and where it comes from: 'planting'
   *  (its own), 'bed' (another planting's own), 'crop' or null. */
  function linesOf(eng, p, date) {
    const r = p && eng.calc(p);
    if (!r) return { lines: ownLines(p || {}), from: ownLines(p || {}) != null ? 'planting' : null };
    const day = dayFor(eng, p, date), here = lineMates(eng, p).filter(q => { const x = eng.calc(q); return x && inGround(eng, q, x, day); });
    const out = resolveLines(eng, here.length ? here : [p]);
    return { ...out, from: out.from === 'planting' && out.by.id !== p.id ? 'bed' : out.from, day };
  }
  /** The step a press makes: this planting alone, its count and when it was set. */
  function linesOps(eng, p, count, at) {
    if (!Number.isInteger(count) || count < 1 || count > MOST_LINES) throw Error(`Choose from 1 to ${MOST_LINES} lines of tape.`);
    return [{ before: p, after: { ...p, tapeLines: count, tapeLinesAt: at } }];
  }
  /** A bed's lines on a day: 0 with nothing in the ground (it is not watered), null where something is but no count is known. */
  function bedLinesOn(eng, bed, date) {
    const here = eng.plantingsIn(bed.id).map(p => ({ p, r: eng.calc(p) })).filter(o => o.r && inGround(eng, o.p, o.r, date)).map(o => o.p);
    if (!here.length) return { lines: 0, plantings: [] };
    return { lines: resolveLines(eng, here).lines, plantings: here };
  }
  const NOTHING = 'Nothing was planted in this zone that day';
  /** A zone's flow on a day (zone: { beds } — a run's own served beds, or a zone's): the sum of its served beds that have a planting in
   *  the ground. gpm null with why: no served bed, a bed with no length, a bed whose lines are not known, or nothing in the ground. */
  function zoneFlowOn(eng, zone, perHundred, date) {
    const beds = (zone.beds || []).map(id => eng.bedOf(id)).filter(b => b && eng.isSoilBed(b));
    const rows = beds.map(bed => {
      const on = bedLinesOn(eng, bed, date);
      if (on.lines === 0) return { bed, lines: 0, gpm: 0 };
      if (!(bed.l > 0)) return { bed, lines: on.lines, gpm: null, why: 'Bed ' + bed.bed + ' has no length' };
      if (on.lines == null) return { bed, lines: null, gpm: null, why: 'Lines not set in bed ' + bed.bed };
      return { bed, lines: on.lines, gpm: bedGpm(perHundred, bed.l, on.lines) };
    });
    if (!rows.length) return { gpm: null, beds: rows, why: 'No served beds' };
    const unknown = rows.find(x => x.gpm == null);
    if (unknown) return { gpm: null, beds: rows, why: unknown.why };
    const gpm = rows.reduce((s, x) => s + x.gpm, 0);
    return gpm > 0 ? { gpm, beds: rows, why: '' } : { gpm: null, beds: rows, why: NOTHING };
  }
  /** A garden's flow per 100 ft, once a tape is chosen for it; null until then (its zones keep their typed flow). */
  function gardenFlow(book, gardenId) {
    const kit = gardenKit(book, gardenId);
    return kit.tape ? { kit, ...zoneFactor(kit.tape, kit.setup) } : null;
  }
  /** A zone's flow on a day and the beds it goes to: from its garden's tape and the plantings in the ground, or its typed figures where no tape is chosen. */
  function zoneRateOn(book, eng, zone, date) {
    const flow = zone.gardenId && gardenFlow(book, zone.gardenId);
    if (!flow) return { gpm: zoneRate(zone, eng.plan.beds), beds: zone.beds || [] };
    const on = zoneFlowOn(eng, zone, flow.gpm, date);
    return { gpm: on.gpm, beds: on.beds.filter(x => x.gpm > 0).map(x => x.bed.id) };
  }
  const validLines = n => (Number.isInteger(n) && n >= 1 && n <= 6 ? n : null);
  function parseLocalDate(raw) {
    if (raw instanceof Date) {
      return Number.isFinite(raw.getTime()) ? raw : null;
    }
    const text = String(raw || '').trim();
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
    if (!m) {
      return null;
    }
    const y = Number(m[1]);
    const mo = Number(m[2]);
    const dayNum = Number(m[3]);
    const dt = new Date(y, mo - 1, dayNum);
    if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== dayNum) {
      return null;
    }
    return dt;
  }
  function modeCount(entries) {
    if (!entries.length) {
      return null;
    }
    const buckets = new Map();
    for (const entry of entries) {
      const lines = validLines(entry.lines);
      if (lines == null) {
        continue;
      }
      const cur = buckets.get(lines) || { lines, count: 0, latestAt: -Infinity, by: null };
      cur.count += 1;
      const at = Number.isFinite(entry.at) ? entry.at : -Infinity;
      if (cur.by == null || at > cur.latestAt) {
        cur.latestAt = at;
        cur.by = entry.by || cur.by;
      }
      buckets.set(lines, cur);
    }
    const ranked = [...buckets.values()].sort((a, b) => (b.count - a.count) || (b.latestAt - a.latestAt) || (a.lines - b.lines));
    return ranked[0] || null;
  }
  /** A bed's lines on a day, with fallback where unset (#799): same crop in the same garden, else Crop data default, else the garden's most common. */
  function assumedBedLinesOn(eng, bed, date) {
    const d = parseLocalDate(date);
    if (!bed || !d) {
      return { lines: null, assumed: false, from: null, by: null, plantings: [] };
    }
    const here = eng.plantingsIn(bed.id)
      .map(p => ({ p, r: eng.calc(p) }))
      .filter(o => o.r && inGround(eng, o.p, o.r, d))
      .sort((a, b) => {
        const diff = Number(eng.occupancyFrom(a.p, a.r)) - Number(eng.occupancyFrom(b.p, b.r));
        return diff || String(a.p.id).localeCompare(String(b.p.id));
      })
      .map(o => o.p);
    if (!here.length) {
      return { lines: 0, assumed: false, from: null, by: null, plantings: [] };
    }
    const own = resolveLines(eng, here);
    if (own.from === 'planting' && validLines(own.lines) != null) {
      return { lines: own.lines, assumed: false, from: 'planting', by: own.by, plantings: here };
    }
    const peers = (eng.plan.beds || []).filter(b => b && b.id !== bed.id && b.gardenId === bed.gardenId && b.active !== false && eng.isSoilBed(b));
    const peerVotes = (matchCropId, inGroundOnly) => {
      const votes = [];
      for (const peer of peers) {
        const list = eng.plantingsIn(peer.id)
          .map(p => ({ p, r: eng.calc(p) }))
          .filter(o => {
            if (!o.r) {
              return false;
            }
            if (matchCropId && o.p.cropId !== matchCropId) {
              return false;
            }
            if (inGroundOnly) {
              return inGround(eng, o.p, o.r, d);
            }
            return !o.p.failed && o.p.workflow?.outcome !== 'failed';
          })
          .map(o => o.p);
        if (!list.length) {
          continue;
        }
        const resolved = resolveLines(eng, list);
        if (resolved.from === 'planting' && validLines(resolved.lines) != null) {
          votes.push({ lines: resolved.lines, at: setAt(resolved.by), by: resolved.by });
        }
      }
      return votes;
    };
    const cropIds = [...new Set(here.map(p => p.cropId).filter(Boolean))];
    for (const cropId of cropIds) {
      const standing = peerVotes(cropId, true);
      const picked = modeCount(standing.length ? standing : peerVotes(cropId, false));
      if (picked) {
        return { lines: picked.lines, assumed: true, from: 'garden-crop', by: picked.by, plantings: here };
      }
    }
    const cropDefault = here.find(p => validLines(eng.crop(p.cropId)?.tapeLines) != null);
    if (cropDefault) {
      return { lines: eng.crop(cropDefault.cropId).tapeLines, assumed: true, from: 'crop', by: cropDefault, plantings: here };
    }
    const gardenStanding = peerVotes(null, true);
    const gardenPicked = modeCount(gardenStanding.length ? gardenStanding : peerVotes(null, false));
    if (gardenPicked) {
      return { lines: gardenPicked.lines, assumed: true, from: 'garden', by: gardenPicked.by, plantings: here };
    }
    const cropVotes = [];
    for (const peer of peers) {
      const list = eng.plantingsIn(peer.id)
        .map(p => ({ p, r: eng.calc(p) }))
        .filter(o => o.r && inGround(eng, o.p, o.r, d))
        .map(o => o.p);
      if (!list.length) {
        continue;
      }
      const resolved = resolveLines(eng, list);
      if (resolved.from === 'crop' && validLines(resolved.lines) != null) {
        cropVotes.push({ lines: resolved.lines, at: null, by: resolved.by });
      }
    }
    const cropGardenPicked = modeCount(cropVotes);
    if (cropGardenPicked) {
      return { lines: cropGardenPicked.lines, assumed: true, from: 'garden', by: cropGardenPicked.by, plantings: here };
    }
    return { lines: null, assumed: false, from: null, by: null, plantings: here };
  }
  /** Sibling of zoneFlowOn (#799): every bed's rate in gpm and in/hr, assuming lines where unset instead of returning gpm: null for the whole valve. */
  function zoneBedRatesOn(book, eng, zone, date) {
    const d = parseLocalDate(date);
    const bedIds = Array.isArray(zone?.beds) ? zone.beds : Array.isArray(zone?.bedIds) ? zone.bedIds : [];
    if (!bedIds.length || !d) {
      return { gpm: null, beds: [], perHundred: null, basis: null, source: null, why: 'No served beds' };
    }
    const firstBed = bedIds.map(id => eng.bedOf(id)).find(Boolean);
    const gardenId = zone.gardenId || firstBed?.gardenId || '';
    const garden = (eng.plan.gardens || []).find(g => g.id === gardenId) || null;
    const basis = garden ? bedBasis(eng, garden) : null;
    const areaOf = basis ? basis.areaOf : () => 0;
    const flow = gardenId && gardenFlow(book, gardenId);
    const buildTapeRows = (perHundred, resolveBed, source, basisLabel) => {
      const rows = [];
      for (const id of bedIds) {
        const bed = eng.bedOf(id);
        if (!bed || bed.active === false) {
          rows.push({ bed: bed || null, bedId: id, planted: false, lines: null, assumed: false, from: null, gpm: null, area: 0, inPerHour: null, why: 'Bed ' + (bed ? bed.bed : id) + ' is out of use' });
          continue;
        }
        if (!eng.isSoilBed(bed)) {
          continue;
        }
        const area = areaOf(bed.id);
        const on = resolveBed(bed);
        if (!on.plantings.length) {
          rows.push({ bed, bedId: bed.id, planted: false, lines: 0, assumed: false, from: null, gpm: 0, area, inPerHour: 0, why: '' });
          continue;
        }
        if (!(bed.l > 0) || !(bed.w > 0) || !(area > 0)) {
          rows.push({ bed, bedId: bed.id, planted: true, lines: on.lines, assumed: on.assumed, from: on.from, gpm: null, area, inPerHour: null, why: 'Bed ' + bed.bed + ' has no size' });
          continue;
        }
        if (on.lines == null) {
          rows.push({ bed, bedId: bed.id, planted: true, lines: null, assumed: false, from: null, gpm: null, area, inPerHour: null, why: 'Lines not set in bed ' + bed.bed });
          continue;
        }
        const gpm = bedGpm(perHundred, bed.l, on.lines);
        const inPerHour = gpm != null && area > 0 ? inchesOver(gpm * 60, area) : null;
        rows.push({ bed, bedId: bed.id, planted: true, lines: on.lines, assumed: on.assumed, from: on.from, gpm, area, inPerHour, why: '' });
      }
      if (!rows.length) {
        return { gpm: null, beds: rows, perHundred, basis: basisLabel, source, why: 'No served beds' };
      }
      const bad = rows.find(x => x.gpm == null);
      if (bad) {
        return { gpm: null, beds: rows, perHundred, basis: basisLabel, source, why: bad.why };
      }
      const total = rows.reduce((sum, x) => sum + x.gpm, 0);
      return { gpm: total > 0 ? total : null, beds: rows, perHundred, basis: basisLabel, source, why: total > 0 ? '' : NOTHING };
    };
    if (flow) {
      return buildTapeRows(flow.gpm, bed => assumedBedLinesOn(eng, bed, d), 'tape', flow.basis);
    }
    if (zone.tapeRate != null && Number.isFinite(Number(zone.tapeRate)) && Number(zone.tapeRate) > 0 && validLines(zone.lines) != null) {
      const rate = Number(zone.tapeRate);
      const count = zone.lines;
      return buildTapeRows(rate, bed => {
        const on = bedLinesOn(eng, bed, d);
        return { lines: on.plantings.length ? count : 0, assumed: false, from: on.plantings.length ? 'zone' : null, plantings: on.plantings };
      }, 'zone-tape', 'Typed tape rate');
    }
    if (Number.isFinite(zone.rate) && zone.rate > 0) {
      const areas = bedIds.map(id => areaOf(id));
      const validAll = areas.length > 0 && areas.every(a => a > 0);
      const totalArea = validAll ? areas.reduce((sum, a) => sum + a, 0) : 0;
      const rateInPerHour = validAll ? inchesOver(zone.rate * 60, totalArea) : null;
      const rows = bedIds.map((id, i) => {
        const bed = eng.bedOf(id);
        const area = areas[i];
        const planted = Boolean(bed && bed.active !== false && eng.isSoilBed(bed) && bedLinesOn(eng, bed, d).plantings.length > 0);
        if (!bed || bed.active === false || !(area > 0)) {
          return { bed: bed || null, bedId: id, planted, lines: null, assumed: false, from: null, gpm: null, area, inPerHour: null, why: 'Bed ' + (bed ? bed.bed : id) + ' has no size' };
        }
        return { bed, bedId: bed.id, planted, lines: null, assumed: false, from: null, gpm: validAll ? zone.rate * area / totalArea : null, area, inPerHour: rateInPerHour, why: '' };
      });
      return { gpm: validAll ? zone.rate : null, beds: rows, perHundred: null, basis: 'Rated flow', source: 'zone-rate', why: validAll ? '' : 'A bed in this zone has no known size' };
    }
    return { gpm: null, beds: [], perHundred: null, basis: null, source: null, why: 'Zone flow not set' };
  }
  /** The ground each bed's water is counted over: its share of the house's floor under cover, else its length by its spacing. */
  function bedBasis(eng, garden) {
    const beds = eng.plan.beds.filter(b => b.gardenId === garden.id && b.active !== false && eng.isSoilBed(b));
    const floor = (garden.measuredSize?.widthFt || 0) * (garden.measuredSize?.lengthFt || 0);
    const onFloor = ['tunnel', 'greenhouse'].includes(garden.type) && floor > 0;
    const tops = beds.reduce((s, b) => s + b.w * b.l, 0);
    const path = garden.mapLayout?.pathFt > 0 ? garden.mapLayout.pathFt : 0;
    const areaOf = id => {
      const b = beds.find(x => x.id === id);
      if (!b || !(b.l > 0) || !(b.w > 0)) return 0;
      return onFloor && tops > 0 ? floor * b.w * b.l / tops : b.l * (b.w + path);
    };
    const label = onFloor ? 'its share of the floor' : path ? 'bed length × centre-to-centre spacing' : 'bed length × bed width (no path set)';
    return { beds, areaOf, area: onFloor ? floor : beds.reduce((s, b) => s + areaOf(b.id), 0), label };
  }
  /** What a run stores of its flow (design A): worked once from the plantings on its day, then read and never worked again. */
  // basis: what the flow was worked with (flowBasis): the tape, its rated gpm per 100 ft, and the factor of a pressure or a catch test.
  const storedFlow = (on, basis = {}) => ({ gpm: on.gpm, beds: Object.fromEntries(on.beds.map(x => [x.bed.id, x.gpm])), ...(on.gpm == null ? { why: on.why } : {}), ...basis });
  /** What a garden's flow is worked with now: { tape, rated, factor, basis }, or null with no tape. */
  function flowBasis(kit) {
    if (!kit?.tape) return null;
    const f = zoneFactor(kit.tape, kit.setup);
    return { tape: kit.tape.id, rated: kit.tape.gpm, factor: f.factor, basis: f.basis };
  }
  const sameBasis = (flow, basis) => !!basis && flow.tape === basis.tape && flow.rated === basis.rated && Math.abs((flow.factor ?? NaN) - basis.factor) < 1e-9;
  /** Whether a report of a run is one a tape's flow is worked for: every report of a metered run (its flow only shares it among its
   *  beds), and an unmetered report that was estimated (a typed rate, a flow, or marked estimated when a tape was taken off it). */
  const reflowable = (group, r) => group.reports.some(x => x.meter != null) || r.rate != null || !!r.flow || r.estimated === true;
  /** A flow worked for a day on which the plan holds nothing in the ground in a run's beds. */
  const idle = flow => !!flow && flow.gpm == null && flow.why === NOTHING;
  const REMOVED = 'A bed in this zone was removed';
  const REMOVED_BED = '__removed__';
  /** A flow that cannot be worked again because a recorded bed was removed and had no stored share. */
  const removedFlow = flow => !!flow && flow.gpm == null && flow.why === REMOVED;
  /** A run's flow worked again from the plantings on its day. Where a recorded bed has since been removed from the plan, its stored
   *  share is carried forward (scaled if the tape or pressure changed) so the remaining beds still stand (#142). If a removed bed
   *  has no stored share, returns a REMOVED flow so reflowRuns leaves the run as recorded instead of turning its beds Unknown. */
  function runFlowOn(eng, report, perHundred, date, basis = {}) {
    const ids = report?.beds || [];
    if (!ids.length) {
      return undefined;
    }
    const liveIds = [];
    const goneIds = [];
    for (const id of ids) {
      if (eng.bedOf(id)) {
        liveIds.push(id);
      } else {
        goneIds.push(id);
      }
    }
    if (!goneIds.length) {
      return storedFlow(zoneFlowOn(eng, { beds: liveIds }, perHundred, date), basis);
    }
    const prev = report.flow;
    const prevBeds = prev?.beds;
    const oldPer = prev && prev.rated > 0 && Number.isFinite(prev.factor) && prev.factor > 0 ? prev.rated * prev.factor : null;
    const carried = {};
    let missing = false;
    let goneSum = 0;
    for (const id of goneIds) {
      const oldGpm = prevBeds && id in prevBeds ? prevBeds[id] : null;
      if (!Number.isFinite(oldGpm)) {
        carried[id] = null;
        missing = true;
        continue;
      }
      let nextGpm = oldGpm;
      if (oldGpm > 0 && oldPer && Math.abs(perHundred - oldPer) >= 1e-12) {
        nextGpm = oldGpm * perHundred / oldPer;
      }
      carried[id] = nextGpm;
      goneSum += nextGpm;
    }
    const on = liveIds.length ? zoneFlowOn(eng, { beds: liveIds }, perHundred, date) : { gpm: null, beds: [], why: 'No served beds' };
    const bedsMap = Object.fromEntries(on.beds.map(x => [x.bed.id, x.gpm]));
    for (const id of goneIds) {
      bedsMap[id] = carried[id];
    }
    if (missing) {
      return { gpm: null, beds: bedsMap, why: REMOVED, ...basis };
    }
    const liveError = on.gpm == null && on.why !== NOTHING && on.why !== 'No served beds';
    if (liveError) {
      return { gpm: null, beds: bedsMap, why: on.why, ...basis };
    }
    const total = (on.gpm || 0) + goneSum;
    if (total > 0) {
      return { gpm: total, beds: bedsMap, ...basis };
    }
    return { gpm: null, beds: bedsMap, why: NOTHING, ...basis };
  }
  /** A garden's runs whose flow is not what its tape gives now: worked with another tape or pressure (or with one it no longer has),
   *  and those that could carry a flow and carry none. Counted, never changed: only the grower works them again. */
  function flowStatus(book, gardenId, basis, flowOf) {
    let other = 0, none = 0;
    for (const group of groups(book, 'run')) {
      if (group.chosen.gardenId !== gardenId || group.chosen.status === 'Skipped') continue;
      const own = group.reports.filter(r => reflowable(group, r));
      if (!own.length) continue;
      // flowOf (as reflowRuns takes it): a run whose day the plan now holds nothing in the ground for is left as it was recorded by
      // working it again, so it is not counted as one to work again (#142)
      if (flowOf && own.every(r => flowOf(r) === undefined)) continue;
      if (flowOf && own.some(r => idle(flowOf(r)))) continue;
      if (flowOf && own.some(r => removedFlow(flowOf(r)))) continue;
      const flows = own.map(r => r.flow).filter(Boolean);
      if (!flows.length) { if (basis && group.chosen.beds?.length) none++; continue; }
      if (flows.some(f => !sameBasis(f, basis))) other++;
    }
    return { other, none };
  }
  /**
   * A garden's past runs with their flow worked again, once, as one change: flowOf(report) gives the flow to store, null to take a
   * stored flow off (back to the run's own typed rate), or undefined to leave it. Unmetered runs that were estimated are touched (see
   * reflowable), and metered runs too: their flow only shares their metered gallons among their beds. A rework never puts Unknown in
   * place of what a run was recorded with: where the plan holds nothing in the ground in a run's beds on its day (a planting since
   * deleted or moved, or a run of another year), or a recorded bed was removed with no stored share, the run is left as it was (#142).
   * Returns { book, zones: [{ zoneId, label, runs, before, after, unknownBefore, unknownAfter, left, leftRemoved }] }: what changes, before anything is kept.
   */
  function reflowRuns(book, gardenId, flowOf) {
    const reports = { ...book.reports }, touched = new Map(), kept = new Map(), keptRemoved = new Map();
    for (const group of groups(book, 'run')) {
      if (group.chosen.gardenId !== gardenId) continue;
      const metered = group.reports.some(r => r.meter != null);
      let changed = false;
      for (const r of group.reports) {
        if (!reflowable(group, r)) continue;
        const flow = flowOf(r);
        if (flow === undefined) continue;
        if (!flow && !r.flow) continue;
        const next = { ...r };
        if (flow) next.flow = flow;
        else { delete next.flow; if (!metered) next.estimated = true; }   // a tape taken off: it stays an estimated run, for a later tape
        if (JSON.stringify(next) === JSON.stringify(r)) continue;
        if (idle(flow)) { kept.set(group.id, group); continue; }
        if (removedFlow(flow)) { keptRemoved.set(group.id, group); continue; }
        reports[r.id] = next; changed = true;
      }
      if (changed) touched.set(group.id, group);
    }
    const next = { ...book, reports }, after = new Map(groups(next, 'run').map(g => [g.id, g])), zones = new Map();
    const zoneOf = group => {
      const key = group.chosen.zoneId || '';
      if (!zones.has(key)) zones.set(key, { zoneId: key, label: group.chosen.label, runs: 0, before: 0, after: 0, unknownBefore: 0, unknownAfter: 0, left: 0, leftRemoved: 0 });
      return zones.get(key);
    };
    for (const [id, group] of touched) {
      const z = zoneOf(group), was = water(group).gallons, now = after.has(id) ? water(after.get(id)).gallons : null;
      z.runs++;
      if (was == null) z.unknownBefore++; else z.before += was;
      if (now == null) z.unknownAfter++; else z.after += now;
    }
    for (const group of kept.values()) zoneOf(group).left++;
    for (const group of keptRemoved.values()) zoneOf(group).leftRemoved++;
    return { book: next, zones: [...zones.values()] };
  }
  /** What a garden's flow says, never refuses: under the regulator's floor, over the injector's top, a regulator above the tape. */
  function kitWarnings(kit, flows) {
    const out = [];
    if (kit.tape && kit.regulator && kit.regulator.psi > kit.tape.maxPsi) out.push('The ' + kit.regulator.psi + ' psi regulator is above this tape’s ' + kit.tape.maxPsi + ' psi limit.');
    for (const { name: label, gpm } of flows) {
      if (!Number.isFinite(gpm) || gpm <= 0) continue;
      if (kit.regulator && gpm < kit.regulator.minGpm) out.push(label + ': ' + gpm.toFixed(2) + ' gpm is under the regulator’s ' + kit.regulator.minGpm + ' gpm floor.');
      if (kit.injector && gpm > kit.injector.maxGpm) out.push(label + ': ' + gpm.toFixed(2) + ' gpm is over the injector’s ' + kit.injector.maxGpm + ' gpm.');
    }
    return out;
  }
  /** The ledger by bed and week. runs: [{ week, gallons, totals: { n, p, k } | null, beds: [{ id, gpm }] }] with each bed's stored gpm
   *  (null: not known); areaOf(id): a bed's basis in sq ft; gardenArea: the garden's (its floor under cover, else its beds' bases),
   *  which its figures are over; isRemoved(id): optional predicate marking beds deleted from the plan so their shares stand in a
   *  removed-bed row instead of showing raw IDs. Each run's water and feed go to its beds by their share of its flow. A run whose
   *  gallons, or any of whose beds' flow, is not known gives each of its beds an unknown: its water is never handed to the beds that are known. */
  function ledger(runs, areaOf, gardenArea, isRemoved) {
    const blank = () => ({ gallons: 0, n: 0, p: 0, k: 0, unknown: { water: 0, n: 0, p: 0, k: 0 } });
    const cells = new Map();
    const removedIds = new Set();
    const weekRemoved = new Map();
    const add = (key, part) => {
      const c = cells.get(key) || blank();
      if (part.gallons == null) c.unknown.water++; else c.gallons += part.gallons;
      for (const x of ['n', 'p', 'k']) { if (part[x] == null) c.unknown[x]++; else c[x] += part[x]; }
      cells.set(key, c);
    };
    let unplantedRuns = 0;
    let unplantedGallons = 0;
    for (const run of runs) {
      const watered = run.beds.filter(b => b.gpm !== 0), flow = watered.reduce((s, b) => s + (b.gpm || 0), 0);
      if (run.beds.length && !watered.length && run.gallons != null && run.gallons > 0) {
        unplantedRuns++;
        unplantedGallons += run.gallons;
      }
      const known = run.gallons != null && watered.every(b => Number.isFinite(b.gpm)) && flow > 0;
      const seenRemoved = new Set();
      for (const b of watered) {
        const gone = typeof isRemoved === 'function' && isRemoved(b.id);
        const bedKey = gone ? REMOVED_BED : b.id;
        if (gone) {
          removedIds.add(b.id);
          if (!weekRemoved.has(run.week)) {
            weekRemoved.set(run.week, new Set());
          }
          weekRemoved.get(run.week).add(b.id);
        }
        const share = known ? b.gpm / flow : null, part = { gallons: known ? run.gallons * share : null };
        // a watering with no fertilizer gives none, known or not; a fed one's share is known only where its water's share is
        for (const x of ['n', 'p', 'k']) part[x] = !run.totals ? 0 : known && run.totals[x] != null ? run.totals[x] * share : null;
        if (gone && !known) {
          if (seenRemoved.has(run.week)) {
            continue;
          }
          seenRemoved.add(run.week);
        }
        add(JSON.stringify([bedKey, run.week]), part); add(JSON.stringify([bedKey, '']), part);
      }
    }
    const rate = (c, area) => ({ gallons: c.unknown.water ? null : c.gallons, inches: c.unknown.water || !(area > 0) ? null : inchesOver(c.gallons, area),
      ...Object.fromEntries(['n', 'p', 'k'].map(x => [x, c.unknown[x] || !(area > 0) ? null : perAcre(c[x], area)])), pounds: { n: c.n, p: c.p, k: c.k }, unknown: c.unknown });
    const raw = [...cells].map(([key, c]) => { const [bed, week] = JSON.parse(key); return { bed, week, c }; });
    const rows = raw.map(x => {
      const removed = x.bed === REMOVED_BED;
      const area = removed ? 0 : areaOf(x.bed);
      const extra = removed ? { removed: true, removedCount: x.week ? (weekRemoved.get(x.week)?.size || 1) : removedIds.size } : {};
      return { bed: x.bed, week: x.week, area, ...rate(x.c, area), ...extra };
    });
    const byRemovedLast = (a, b) => Number(Boolean(a.removed)) - Number(Boolean(b.removed));
    const season = rows.filter(x => !x.week).sort(byRemovedLast);
    const weeks = rows.filter(x => x.week).sort((a, b) => a.week.localeCompare(b.week) || byRemovedLast(a, b) || String(a.bed).localeCompare(String(b.bed)));
    // the garden's row adds what it knows: every run whose gallons are known, though a bed's share of it is not; the rest are counted
    const sum = blank();
    let notCounted = 0, feedUnknown = 0;
    for (const run of runs) {
      if (run.gallons == null) { notCounted++; continue; }
      sum.gallons += run.gallons;
      let unsure = false;
      for (const x of ['n', 'p', 'k']) { const v = run.totals ? run.totals[x] : 0; if (v == null) { sum.unknown[x]++; unsure = true; } else sum[x] += v; }
      if (unsure) feedUnknown++;
    }
    const area = gardenArea > 0 ? gardenArea : season.reduce((s, x) => s + (x.area || 0), 0), known = runs.length - notCounted;
    const garden = runs.length ? { area, notCounted, feedUnknown, unplantedRuns, unplantedGallons, gallons: sum.gallons, inches: known && area > 0 ? inchesOver(sum.gallons, area) : null,
      // a nutrient is a figure only where no counted run's amount of it is unknown: a sum short of a run would read too low
      ...Object.fromEntries(['n', 'p', 'k'].map(x => [x, known && area > 0 && !sum.unknown[x] ? perAcre(sum[x], area) : null])), pounds: { n: sum.n, p: sum.p, k: sum.k }, unknown: sum.unknown } : null;
    return { season, weeks, garden };
  }
  function stockEntry(product, kind, input) {
    if (!['count','delivery'].includes(kind)) throw Error('Choose a shelf count or a delivery.');
    if ([input.bags,input.loose].every(x=>x==null || x==='')) throw Error(kind==='count'?'Say how much is there. 0 is an empty shelf.':'Say how much came.');
    const bags=number(input.bags || 0,'the number of full bags'), loose=number(input.loose || 0,'the loose pounds');
    if (!Number.isSafeInteger(bags)) throw Error('Enter whole bags and put the rest under loose pounds.');
    if(bags && !product.bag) throw Error('Say what a bag weighs first, or give the pounds.');
    const lb=(bags?bags*product.bag:0)+loose;
    if (!Number.isFinite(lb) || (kind==='delivery' && lb===0)) throw Error('Say how much came.');
    const reference=String(input.reference || '').trim();
    const key=kind==='delivery' && reference ? ['ref',reference.toLowerCase()] : ['time',input.at.slice(0,16)];
    return {id:input.id,job:JSON.stringify([kind,product.id,...key]),kind,productId:product.id,at:input.at,entered:input.entered,
      label:product.name,reference,bags,bagLb:product.bag,loose,items:{[product.id]:{name:product.name,lb}}};
  }
  function difference(a,b) {
    const diff=a-b;
    return Math.abs(diff)<=Number.EPSILON*Math.max(Math.abs(a),Math.abs(b))*4?0:diff;
  }
  function stockGroups(book) {
    return ['refill','spread','delivery','count'].flatMap(kind=>groups(book,kind));
  }
  function stock(book, productId, accepted=stockGroups(book)) {
    const rows=values(book.receipts).filter(r=>r.productId===productId).map(r=>({
      id:r.id,kind:'legacy',at:r.at,label:'Stock added',lb:r.lb,review:false
    }));
    for(const group of accepted) {
      const chosen=group.chosen, item=chosen.items?.[productId], review=group.unsettled.length>0;
      if (!item && !(review && group.reports.some(r=>r.items?.[productId]))) continue;
      rows.push({id:group.id,kind:chosen.kind,at:chosen.at,label:chosen.label,lb:item?item.lb:0,review,group});
    }
    rows.sort(sortTime);
    let used=0, received=0, available=0, drawn=0, anchored=false, uncertain=false, review=false, timing=false;
    function orderUnclear(count) {
      const times=r=>(r.group?.pending || [r]).map(x=>x.at);
      const countTimes=times(count);
      return rows.some(r=>{
        if(r.kind==='count') return false;
        let before=false, after=false;
        for(const t of times(r)) for(const c of countTimes) {
          if(t===c || ((t.endsWith(':00.000Z') || c.endsWith(':00.000Z')) && t.slice(0,16)===c.slice(0,16))) return true;
          if(t<c) before=true; else after=true;
        }
        return before && after;
      });
    }
    for(const r of rows) {
      const debit=r.kind==='refill' || r.kind==='spread';
      if (r.kind==='count') {
        anchored=true; available=r.lb; drawn=0; uncertain=false; timing=orderUnclear(r); review=r.review || timing;
      } else {
        if (debit) used+=r.lb || 0; else received+=r.lb;
        if (r.kind==='legacy') anchored=true;
        if (debit) drawn+=r.lb || 0; else available+=r.lb;
        uncertain ||= r.lb==null;
        review ||= r.review;
      }
      r.balance=anchored?difference(available,drawn):null;
      r.provisional=uncertain || review;
    }
    return {received,used,balance:anchored?difference(available,drawn):null,uncertain,review,timing,rows};
  }
  function purchase(product, inventory, demand, spare) {
    const needed=number(demand,'planned product pounds'), reserve=number(spare,'the spare percentage',0,100);
    const gross=needed*(1+reserve/100);
    if (inventory.balance==null || inventory.uncertain || inventory.review || inventory.balance<0) {
      return {gross,short:null,bags:null};
    }
    const short=Math.max(0,difference(gross,inventory.balance));
    // Make decimal pack boundaries insensitive to IEEE-754 arithmetic.
    if(!product.bag) return {gross,short,bags:short===0?0:null};
    const packs=short/product.bag;
    const nearest=Math.round(packs);
    return {gross,short,bags:nearest>0 && Math.abs(packs-nearest)<=Number.EPSILON*packs*4 ? nearest : Math.ceil(packs)};
  }
  const cleanIds = list => [...new Set((Array.isArray(list) ? list : []).map(x => String(x || '').trim()).filter(Boolean))].sort();
  const labTestsApi = () => root.LRFLabTests || (typeof module === 'object' && module.exports ? require('./labtests.js') : null);
  const LAB_TUNNEL_TARGET = { solubleSalts: [2.0, 4.0], nitrate: [100, 200] };
  function validLabDate(raw) {
    const LT = labTestsApi();
    if (LT) {
      return LT.validDate(raw);
    }
    const text = String(raw || '').trim();
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
    if (!m) {
      return null;
    }
    const y = Number(m[1]);
    const mo = Number(m[2]);
    const d = Number(m[3]);
    const dt = new Date(Date.UTC(y, mo - 1, d));
    if (y < 2000 || y > 2099 || dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) {
      return null;
    }
    return text;
  }
  function labDate(raw) {
    const text = String(raw || '').trim();
    if (!/^(\d{4})-(\d{2})-(\d{2})$/.test(text)) {
      throw Error('Enter the sample date (YYYY-MM-DD).');
    }
    const clean = validLabDate(text);
    if (!clean) {
      throw Error('Enter a valid calendar date for the sample.');
    }
    return clean;
  }
  function addLabMonths(isoDate, months) {
    const LT = labTestsApi();
    if (LT) {
      return LT.addMonths(isoDate, months);
    }
    const clean = labDate(isoDate);
    const y = Number(clean.slice(0, 4));
    const m = Number(clean.slice(5, 7));
    const d = Number(clean.slice(8, 10));
    const total = y * 12 + (m - 1) + months;
    const ny = Math.floor(total / 12);
    const nm = (total % 12) + 1;
    const maxDay = new Date(Date.UTC(ny, nm, 0)).getUTCDate();
    const nd = Math.min(d, maxDay);
    return `${String(ny).padStart(4, '0')}-${String(nm).padStart(2, '0')}-${String(nd).padStart(2, '0')}`;
  }
  function isLabOverdue(isoDate, asOf) {
    const LT = labTestsApi();
    if (LT) {
      return LT.isOverdue({ baseline: true, date: isoDate }, asOf);
    }
    if (!validLabDate(isoDate)) {
      return false;
    }
    const asOfText = String(asOf || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(asOfText)) {
      return false;
    }
    return asOfText > addLabMonths(isoDate, 12);
  }
  function areaSeasonStart(plan, gardenId, bedIds, year) {
    const areaBeds = new Set(Array.isArray(bedIds) && bedIds.length ? bedIds : (plan?.beds || []).filter(b => b.gardenId === gardenId).map(b => b.id));
    const dates = (plan?.plantings || []).filter(p => areaBeds.has(p.bedId) && /^\d{4}-\d{2}-\d{2}$/.test(String(p.date || ''))).map(p => p.date).sort();
    const prefix = String(year) + '-';
    const sameYear = dates.filter(d => d.startsWith(prefix));
    if (sameYear.length) {
      return sameYear[0];
    }
    if (dates.length) {
      const mmdd = dates.map(d => d.slice(5)).sort()[0];
      const isLeap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
      const clamped = mmdd === '02-29' && !isLeap ? '02-28' : mmdd;
      return `${year}-${clamped}`;
    }
    const frost = String(plan?.settings?.frostLast || '').trim();
    if (/^\d{2}-\d{2}$/.test(frost)) {
      return `${year}-${frost}`;
    }
    return `${year}-04-01`;
  }
  // js/waterfeed.js loads before js/equipment.js in index.html, and equipment.js never reads waterfeed.js.
  // Look up LRFEquipment lazily at call time so there is no load-order issue in the browser and no circular require in Node.
  const equipmentApi = () => root.LRFEquipment || (typeof module === 'object' && module.exports ? require('./equipment.js') : null);
  function farmToday(plan, opts = {}) {
    const instant = opts.now !== undefined ? opts.now : Date.now();
    const equip = equipmentApi();
    if (equip && typeof equip.farmDayOf === 'function') {
      let tz = equip.DEFAULT_TIME_ZONE || 'America/New_York';
      if (typeof equip.farmTimeZone === 'function') {
        try {
          tz = equip.farmTimeZone(opts.timeZone || plan);
        } catch {
          tz = equip.DEFAULT_TIME_ZONE || 'America/New_York';
        }
      }
      return equip.farmDayOf(instant, tz);
    }
    const rawTz = typeof opts.timeZone === 'string' && opts.timeZone.trim()
      ? opts.timeZone.trim()
      : (typeof plan?.settings?.timeZone === 'string' && plan.settings.timeZone.trim() ? plan.settings.timeZone.trim() : 'America/New_York');
    const ms = instant instanceof Date ? instant.getTime() : (typeof instant === 'number' ? instant : Date.parse(String(instant || '')));
    if (!Number.isFinite(ms)) {
      throw Error('Enter a valid timestamp with UTC or timezone offset.');
    }
    let fmt;
    try {
      fmt = new Intl.DateTimeFormat('en-US', { timeZone: rawTz, year: 'numeric', month: '2-digit', day: '2-digit' });
    } catch {
      fmt = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' });
    }
    let year = '';
    let month = '';
    let day = '';
    for (const part of fmt.formatToParts(new Date(ms))) {
      if (part.type === 'year') {
        year = part.value;
      }
      if (part.type === 'month') {
        month = part.value;
      }
      if (part.type === 'day') {
        day = part.value;
      }
    }
    return `${year}-${month}-${day}`;
  }
  function labReportStatus(report, plan, opts = {}) {
    const cleanDate = validLabDate(report?.date);
    if (!cleanDate) {
      return { status: 'Check date', preSeason: false, overdue: false, dueOn: null, seasonStart: null };
    }
    const asOf = opts.asOf || farmToday(plan, opts);
    const year = Number(cleanDate.slice(0, 4));
    const seasonStart = areaSeasonStart(plan, report.gardenId, report.bedIds, year);
    const preSeason = cleanDate < seasonStart;
    const isBaseline = report && report.baseline !== undefined ? Boolean(report.baseline) : true;
    const dueOn = isBaseline ? addLabMonths(cleanDate, 12) : null;
    const overdue = isBaseline ? isLabOverdue(cleanDate, asOf) : false;
    const target = opts.target !== undefined ? opts.target : LAB_TUNNEL_TARGET;
    const LT = labTestsApi();
    const figs = LT ? LT.soilFigures(report) : {
      solubleSalts: typeof report?.solubleSalts === 'number' && Number.isFinite(report.solubleSalts) ? report.solubleSalts : null,
      nitrate: typeof report?.nitrate === 'number' && Number.isFinite(report.nitrate) ? report.nitrate : null,
    };
    let status = 'No target';
    if (overdue) {
      status = 'Check due';
    } else if (preSeason) {
      status = 'Baseline';
    } else if (target) {
      let saltsStatus = null;
      if (figs.solubleSalts != null && Array.isArray(target.solubleSalts)) {
        const [lo, hi] = target.solubleSalts;
        status = figs.solubleSalts < lo ? 'Below target' : figs.solubleSalts > hi ? 'Above target' : 'In range';
        saltsStatus = status;
      }
      if (figs.nitrate != null && Array.isArray(target.nitrate)) {
        const [nLo, nHi] = target.nitrate;
        const nitrateStatus = figs.nitrate < nLo ? 'Below target' : figs.nitrate > nHi ? 'Above target' : 'In range';
        if (!saltsStatus || (saltsStatus === 'In range' && nitrateStatus !== 'In range')) {
          status = nitrateStatus;
        }
      }
    }
    return { status, preSeason, overdue, dueOn, seasonStart };
  }
  function houseLabSummary(book, gardenId, plan, opts = {}) {
    const bedId = opts.bedId || '';
    const LT = labTestsApi();
    const soilTests = LT ? LT.forGarden(book, gardenId, { bedId }).filter(LT.isSoil) : [];
    const matching = soilTests.map(r => ({
      ...r,
      ...(LT ? LT.soilFigures(r) : {}),
      ...labReportStatus(r, plan, opts),
    }));
    const latest = matching[0] || null;
    const markedBaselines = matching.filter(x => x.baseline && Boolean(validLabDate(x.date)));
    const baseline = markedBaselines.find(x => x.preSeason && !x.overdue)
      || markedBaselines.find(x => !x.overdue)
      || markedBaselines.find(x => x.preSeason)
      || markedBaselines[0]
      || matching.find(x => x.preSeason)
      || null;
    const inSeason = matching.find(x => !x.preSeason && Boolean(validLabDate(x.date))) || null;
    const latestBaseline = markedBaselines[0] || null;
    const dueOn = latestBaseline ? latestBaseline.dueOn : null;
    const checkDue = Boolean(latestBaseline && latestBaseline.overdue);
    const status = latest ? (checkDue && latest.id === latestBaseline.id ? 'Check due' : latest.status) : null;
    return { reports: matching, latest, baseline, inSeason, status, checkDue, dueOn };
  }

  const FERTILITY_METHODS = ['lab', 'drain', 'pour'];
  const FERTILITY_METHOD_LABELS = { lab: 'Lab test', drain: 'Drain check', pour: 'Pour-through' };
  const DEFAULT_CROP_TARGETS = [
    {
      id: 'tomato_in_ground',
      label: 'Tomatoes, in ground',
      cropId: '',
      cropIds: ['tomato', 'tomato_cherry'],
      method: 'in_ground',
      judgedBy: 'lab',
      feedMin: null,
      feedMax: null,
      rootMin: 2.0,
      rootMax: 4.0,
      source: 'UMass Extension',
      none: false
    },
    {
      id: 'pepper_grow_bags',
      label: 'Peppers, grow bags',
      cropId: '',
      cropIds: ['pepper'],
      method: 'grow_bags',
      judgedBy: 'drain',
      feedMin: 2.5,
      feedMax: 3.0,
      rootMin: 3.5,
      rootMax: 4.0,
      source: 'Alberta Agriculture',
      none: false
    },
    {
      id: 'cucumber_grow_bags',
      label: 'Cucumbers, grow bags',
      cropId: '',
      cropIds: ['cucumber', 'cucumber_pickling'],
      method: 'grow_bags',
      judgedBy: 'drain',
      feedMin: 2.0,
      feedMax: 2.5,
      rootMin: 2.0,
      rootMax: 2.8,
      source: 'Alabama Extension, UF/IFAS',
      none: false
    },
    {
      id: 'flowers_medium_containers',
      label: 'Medium-feeding flowers, containers',
      cropId: '',
      cropIds: ['dahlia', 'zinnia', 'sunflower', 'snapdragon', 'stock', 'celosia'],
      method: 'containers',
      judgedBy: 'pour',
      feedMin: null,
      feedMax: null,
      rootMin: 2.0,
      rootMax: 3.5,
      source: 'Purdue Extension',
      none: false
    },
    {
      id: 'flowers_light_containers',
      label: 'Light-feeding flowers, containers',
      cropId: '',
      cropIds: ['cosmos', 'statice'],
      method: 'containers',
      judgedBy: 'pour',
      feedMin: null,
      feedMax: null,
      rootMin: 1.0,
      rootMax: 2.6,
      source: 'Purdue Extension',
      none: false
    }
  ];
  const libraryCrops = () => (root.LRFLibrary && root.LRFLibrary.crops) || [];
  function cropTargetsMap(book) {
    const out = {};
    for (const def of DEFAULT_CROP_TARGETS) {
      out[def.id] = { ...def, cropIds: [...def.cropIds], isDefault: true };
    }
    const saved = book && book.cropTargets && typeof book.cropTargets === 'object' ? book.cropTargets : {};
    for (const [key, raw] of Object.entries(saved)) {
      if (!raw || typeof raw !== 'object') {
        continue;
      }
      const base = out[key] || { id: key, label: '', cropId: '', cropIds: [], method: '', judgedBy: 'drain', feedMin: null, feedMax: null, rootMin: null, rootMax: null, source: '', none: false };
      out[key] = {
        ...base,
        ...raw,
        id: String(raw.id || key),
        cropIds: Array.isArray(raw.cropIds) ? [...raw.cropIds] : [...(base.cropIds || [])],
        isDefault: Boolean(base.isDefault),
        customized: true
      };
    }
    return out;
  }
  function cropTargetsList(book) {
    const map = cropTargetsMap(book);
    const defaultIds = DEFAULT_CROP_TARGETS.map(d => d.id);
    const extras = Object.keys(map).filter(k => !defaultIds.includes(k)).sort((a, b) => String(map[a].label || a).localeCompare(String(map[b].label || b)));
    return [...defaultIds, ...extras].map(k => map[k]).filter(Boolean);
  }
  function resolvedCropInfo(cropId, plan) {
    const fromPlan = Array.isArray(plan?.crops) ? plan.crops.find(c => c && c.id === cropId) : null;
    if (fromPlan) {
      return fromPlan;
    }
    const fromLib = libraryCrops().find(c => c && c.id === cropId);
    if (fromLib) {
      return fromLib;
    }
    return null;
  }
  function cropTargetKey(book, planting, plan) {
    if (!planting || !planting.cropId) {
      return '';
    }
    const map = cropTargetsMap(book);
    const cropId = String(planting.cropId).trim();
    for (const [key, entry] of Object.entries(map)) {
      if (entry && entry.cropId && entry.cropId === cropId) {
        return key;
      }
    }
    const bed = (Array.isArray(plan?.beds) ? plan.beds : []).find(b => b && b.id === planting.bedId);
    const garden = bed ? (Array.isArray(plan?.gardens) ? plan.gardens : []).find(g => g && g.id === bed.gardenId) : null;
    const isContainer = Boolean(bed && bed.type === 'CT');
    const isCovered = Boolean(garden && (garden.type === 'greenhouse' || garden.type === 'tunnel'));
    const inGrowBags = isContainer || isCovered;
    for (const [key, entry] of Object.entries(map)) {
      if (!entry || !Array.isArray(entry.cropIds) || !entry.cropIds.includes(cropId)) {
        continue;
      }
      if (entry.method === 'containers' && !isContainer) {
        continue;
      }
      if (entry.method === 'in_ground' && isContainer) {
        continue;
      }
      if (entry.method === 'grow_bags' && !inGrowBags) {
        continue;
      }
      return key;
    }
    const crop = resolvedCropInfo(cropId, plan);
    const label = String(crop?.name || cropId || '').trim();
    const fam = String(crop?.family || '').toLowerCase();
    if (/\btomato(es)?\b/i.test(label) && !isContainer && (!fam || fam.includes('solan'))) {
      return 'tomato_in_ground';
    }
    if (!inGrowBags) {
      return '';
    }
    if (/\bpeppers?\b/i.test(label) && (!fam || fam.includes('solan'))) {
      return 'pepper_grow_bags';
    }
    if (/\bcucumbers?\b/i.test(label) && (!fam || fam.includes('cucurb'))) {
      return 'cucumber_grow_bags';
    }
    return '';
  }
  function cropTargetFor(book, planting, plan) {
    const key = cropTargetKey(book, planting, plan);
    if (!key) {
      return null;
    }
    const target = cropTargetsMap(book)[key];
    if (!target || target.none || typeof target.rootMin !== 'number' || !Number.isFinite(target.rootMin) || typeof target.rootMax !== 'number' || !Number.isFinite(target.rootMax) || target.rootMin > target.rootMax) {
      return null;
    }
    return target;
  }
  function optTargetEc(raw, label) {
    if (raw === undefined || raw === null || String(raw).trim() === '') {
      return null;
    }
    return number(raw, label, 0, 20);
  }
  function cropTarget(key, fields) {
    const targetKey = name(key, 'a target key');
    const none = Boolean(fields?.none);
    const label = none ? String(fields?.label || targetKey).trim() : name(fields?.label, 'a crop or group label');
    const judgedBy = String(fields?.judgedBy || 'drain').trim();
    if (!none && !FERTILITY_METHODS.includes(judgedBy)) {
      throw Error('Choose how this target is judged (Lab test, Drain check or Pour-through).');
    }
    const feedMin = optTargetEc(fields?.feedMin, 'feed EC minimum (mS/cm)');
    const feedMax = optTargetEc(fields?.feedMax, 'feed EC maximum (mS/cm)');
    if ((feedMin === null) !== (feedMax === null)) {
      throw Error('Enter both feed EC bounds or leave both blank for none.');
    }
    if (feedMin !== null && feedMax !== null && feedMin > feedMax) {
      throw Error('Feed EC minimum cannot exceed its maximum.');
    }
    const rootMin = none ? null : number(fields?.rootMin, 'root zone EC minimum (mS/cm)', 0, 20);
    const rootMax = none ? null : number(fields?.rootMax, 'root zone EC maximum (mS/cm)', 0, 20);
    if (rootMin !== null && rootMax !== null && rootMin > rootMax) {
      throw Error('Root zone EC minimum cannot exceed its maximum.');
    }
    const cropId = String(fields?.cropId || '').trim();
    const cropIds = cleanIds(fields?.cropIds);
    const method = String(fields?.method || '').trim();
    const source = String(fields?.source || '').trim();
    return { id: targetKey, label, cropId, cropIds, method, judgedBy, feedMin, feedMax, rootMin, rootMax, source, none };
  }
  function saveCropTarget(book, key, fields) {
    const def = DEFAULT_CROP_TARGETS.find(d => d.id === key);
    const mergedFields = def ? { label: def.label, cropId: def.cropId, cropIds: def.cropIds, method: def.method, judgedBy: def.judgedBy, source: def.source, ...(fields || {}) } : (fields || {});
    const row = cropTarget(key, mergedFields);
    const nextTargets = { ...(book && book.cropTargets ? book.cropTargets : {}), [row.id]: row };
    return { ...(book || {}), cropTargets: nextTargets };
  }
  function resetCropTarget(book, key) {
    const nextTargets = { ...(book && book.cropTargets ? book.cropTargets : {}) };
    delete nextTargets[key];
    const nextBook = { ...(book || {}), cropTargets: nextTargets };
    if (!Object.keys(nextTargets).length) {
      delete nextBook.cropTargets;
    }
    return nextBook;
  }
  function fertilityChecks(book) {
    const list = Array.isArray(book?.fertilityChecks) ? book.fertilityChecks : [];
    const voids = book?.voids || {};
    return list.filter(c => c && c.id && !voids[c.id]);
  }
  /** was: the check as it is kept, which keeps its planting once that is out of the plan. */
  function fertilityCheck(id, fields, plan, was = null) {
    const rowId = name(id || fields?.id, 'a fertility check id');
    const plantingId = String(fields?.plantingId || '').trim();
    const cropIdInput = String(fields?.cropId || '').trim();
    const bedIdInput = String(fields?.bedId || '').trim();
    const gardenIdInput = String(fields?.gardenId || '').trim();
    const planting = plantingId && Array.isArray(plan?.plantings) ? plan.plantings.find(p => p && p.id === plantingId) : null;
    if (plantingId && plantingId !== was?.plantingId && Array.isArray(plan?.plantings) && !planting) {
      throw Error('Choose an existing planting for this check.');
    }
    const cropId = cropIdInput || String(planting?.cropId || (plantingId && !planting && was?.plantingId === plantingId ? was.cropId : '') || '').trim();
    const bedId = bedIdInput || String(planting?.bedId || '').trim();
    const bed = bedId && Array.isArray(plan?.beds) ? plan.beds.find(b => b && b.id === bedId) : null;
    const gardenId = gardenIdInput || String(bed?.gardenId || '').trim();
    if (!plantingId && !bedId && !gardenId) {
      throw Error('Choose which planting this check is for.');
    }
    const date = labDate(fields?.date);
    const method = String(fields?.method || '').trim();
    if (!FERTILITY_METHODS.includes(method)) {
      throw Error('Choose whether this check was a Lab test, Drain check or Pour-through.');
    }
    const ec = number(fields?.ec, 'root zone EC reading (mS/cm)', 0, 20);
    const baseline = Boolean(fields?.baseline);
    const note = String(fields?.note || '').trim();
    return { id: rowId, plantingId, cropId, bedId, gardenId, date, method, ec, baseline, note, ...runOff(fields) };
  }
  // #451: what the run-off check of one marked bag on the farm walk adds to a drain check. Each is kept only where it was given,
  // so a check without them is the record it always was.
  const CHECK_SKY = ['bright', 'mixed', 'dull'];
  const RUN_OFF = {
    zoneId: raw => String(raw).trim(),
    share: raw => number(raw, 'the share of the feed that ran out, in percent', 0, 100),
    feedEc: raw => number(raw, 'the feed EC going in (mS/cm)', 0, 20),
    ph: raw => number(raw, 'the pH', 0, 14),
    sky: raw => {
      if (!CHECK_SKY.includes(raw)) throw Error('Choose the sky: ' + CHECK_SKY.join(', ') + '.');
      return raw;
    },
    walk: raw => String(raw).trim(),
    at: raw => {
      const ms = Date.parse(raw);
      if (!Number.isFinite(ms)) throw Error('Enter when it was read.');
      return new Date(ms).toISOString();
    }
  };
  function runOff(fields) {
    const out = {};
    for (const [key, read] of Object.entries(RUN_OFF)) {
      const raw = fields?.[key];
      if (raw !== undefined && raw !== null && raw !== '') out[key] = read(raw);
    }
    return out;
  }
  /** What an edit does not speak of stays as it was read; the time it was read goes when the edit moves it to another day. */
  function carriedRunOff(was, fields) {
    const out = {};
    for (const key of Object.keys(RUN_OFF)) {
      const moved = key === 'at' && was.date !== fields?.date;
      if (fields?.[key] === undefined && was[key] !== undefined && !moved) out[key] = was[key];
    }
    return out;
  }
  function saveFertilityCheck(book, fields, plan) {
    const list = Array.isArray(book?.fertilityChecks) ? book.fertilityChecks : [];
    const was = list.find(x => x && x.id === fields?.id);
    const row = { ...fertilityCheck(fields?.id, fields, plan, was), ...(was ? carriedRunOff(was, fields) : {}) };   // carried as it was kept, never judged again: the sheet may not show it
    const exists = list.some(x => x && x.id === row.id);
    const nextList = exists ? list.map(x => (x && x.id === row.id ? row : x)) : [...list, row];
    return { ...(book || {}), fertilityChecks: nextList };
  }
  function removeFertilityCheck(book, id) {
    const list = Array.isArray(book?.fertilityChecks) ? book.fertilityChecks : [];
    return { ...(book || {}), fertilityChecks: list.filter(x => x && x.id !== id) };
  }
  function isoDayDiff(laterIso, earlierIso) {
    const a = Date.parse(laterIso + 'T12:00:00Z');
    const b = Date.parse(earlierIso + 'T12:00:00Z');
    if (!Number.isFinite(a) || !Number.isFinite(b)) {
      return null;
    }
    return Math.round((a - b) / 86400000);
  }
  function plantingChecks(book, planting, plan, opts = {}) {
    if (!planting) {
      return [];
    }
    const bed = (Array.isArray(plan?.beds) ? plan.beds : []).find(b => b && b.id === planting.bedId);
    const gardenId = bed?.gardenId || '';
    const hand = [];
    const list = fertilityChecks(book);
    for (let i = 0; i < list.length; i++) {
      const c = list[i];
      const matchesPlanting = c.plantingId && c.plantingId === planting.id;
      const matchesBed = !c.plantingId && c.bedId && c.bedId === planting.bedId && (!c.cropId || c.cropId === planting.cropId);
      if (!matchesPlanting && !matchesBed) {
        continue;
      }
      hand.push({ ...c, fromLab: false, order: i });
    }
    const labs = [];
    if (gardenId) {
      const LT = labTestsApi();
      const reports = LT ? LT.forGarden(book, gardenId, { bedId: planting.bedId }).filter(LT.isSoil) : [];
      for (let i = 0; i < reports.length; i++) {
        const r = reports[i];
        const figs = LT.soilFigures(r);
        if (figs.solubleSalts == null) {
          continue;
        }
        const cleanDate = validLabDate(r.date);
        if (!cleanDate) {
          continue;
        }
        const st = labReportStatus(r, plan, opts);
        labs.push({
          id: 'lab:' + r.id,
          labId: r.id,
          plantingId: planting.id,
          cropId: planting.cropId || '',
          bedId: planting.bedId || '',
          gardenId,
          date: cleanDate,
          method: 'lab',
          ec: figs.solubleSalts,
          baseline: st.preSeason,
          overdue: st.overdue,
          note: String(r.sampleName || r.reportId || r.lab || '').trim(),
          fromLab: true,
          order: list.length + i
        });
      }
    }
    const combined = [...hand, ...labs];
    combined.sort((a, b) => {
      const aDate = validLabDate(a.date) || '';
      const bDate = validLabDate(b.date) || '';
      return aDate.localeCompare(bDate) || a.order - b.order;
    });
    return combined;
  }
  function plantingFertility(book, planting, plan, opts = {}) {
    const target = cropTargetFor(book, planting, plan);
    const checks = plantingChecks(book, planting, plan, opts);
    const handChecks = checks.filter(c => !c.fromLab);
    const equip = equipmentApi();
    const probe = equip && typeof equip.matchProbeToChecks === 'function'
      ? equip.matchProbeToChecks(book, planting, checks, plan, opts)
      : { series: [], latest: null, matched: [], matchedCount: 0, needed: 3, calibrated: false, faint: true, meanDelta: null, verdict: null };
    const asOf = opts.asOf || farmToday(plan, opts);
    const judgingChecks = target ? checks.filter(c => c.method === target.judgedBy && validLabDate(c.date) && Number.isFinite(c.ec)) : [];
    const latestCheck = judgingChecks.length ? judgingChecks[judgingChecks.length - 1] : null;
    const plantDate = validLabDate(planting?.date);
    const notPlanted = Boolean(plantDate && validLabDate(asOf) && asOf < plantDate);
    const isFailed = Boolean(planting?.failed || planting?.workflow?.outcome === 'failed');
    let status = 'No target';
    if (target) {
      if (!latestCheck) {
        status = 'Check due';
        if (isFailed) {
          status = 'Ended';
        } else if (notPlanted) {
          status = 'Not planted';
        }
      } else if (isFailed) {
        status = 'Ended';
      } else if (target.judgedBy === 'lab' && (latestCheck.overdue || isLabOverdue(latestCheck.date, asOf))) {
        status = 'Check due';
      } else if (latestCheck.baseline) {
        status = 'Baseline';
      } else if (Number.isFinite(opts.staleDays) && opts.staleDays > 0 && isoDayDiff(asOf, latestCheck.date) > opts.staleDays) {
        status = 'Check due';
      } else if (latestCheck.ec < target.rootMin) {
        status = 'Below target';
      } else if (latestCheck.ec > target.rootMax) {
        status = 'Above target';
      } else {
        status = 'In range';
      }
    }
    return { target, checks, handChecks, judgingChecks, latestCheck, probe, status };
  }

  const canonical = v => (Array.isArray(v) ? v.map(canonical)
    : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map(k => [k, canonical(v[k])])) : v);
  /** A checksum of a text. The sync service works out the same one (worker/lrf-plan-sync.js, bookSum). */
  function textSum(text) {
    let h = 2166136261;
    for (let i = 0; i < text.length; i++) {
      h = Math.imul(h ^ text.charCodeAt(i), 16777619);
    }
    return h >>> 0;
  }
  /**
   * The water records the sync service keeps season after season: every report of a watering and of a tank refill, and each soil meter's day.
   * One row each, { id, month, sum, text }: text is { r: the record whole, m: what the book says of it }, with its keys in order, so that
   * two devices that hold the same record give the same text. A record taken back is a row like any other, marked.
   * Spreads, deliveries, counts and lab tests are not among them: every year's sums need those, so they stay in the plan.
   */
  function historyRows(book) {
    const said = new Map(), rows = [], counted = new Set(['run', 'refill'].flatMap(kind => groups(book || {}, kind, { untimed: true }).flatMap(g => g.reports.map(r => r.id))));
    for (const [group, id] of Object.entries(book?.accepted || {})) {
      said.set(id, [...(said.get(id) || []), group]);
    }
    const add = (r, kind, at) => {
      if (!r || typeof r.id !== 'string' || !r.id) return;
      const m = {}, cancelled = [...new Set([r.job, r.id])].filter(key => key != null && book.cancelled?.[key]).sort();
      if (book.voids?.[r.id]) m.voided = true;
      if (cancelled.length) m.cancelled = cancelled;
      if (book.review?.[r.id]) m.review = book.review[r.id];
      if (said.has(r.id)) m.accepted = said.get(r.id).sort();
      // whether it still counts can turn on a typed watering that a clock's run has joined, so the whole book says it and not its own marks
      if (kind === 'soil-day' ? m.voided : !counted.has(r.id)) m.takenBack = true;
      const text = JSON.stringify(canonical({ kind, r, m }));
      rows.push({ id: r.id, month: /^\d{4}-\d{2}/.test(at) ? at.slice(0, 7) : 'none', sum: textSum(text), text });
    };
    for (const r of values(book?.reports)) {
      if (r && (r.kind === 'run' || r.kind === 'refill')) add(r, r.kind, String(r.at));
    }
    for (const r of values(book?.soilDays)) {
      if (r) add(r, 'soil-day', String(r.date));
    }
    return rows;
  }

  const api = { historyRows, values, put, number, name, product, snapshot, hasTime, groups, lastMix, cycle, refill, run, canEndNow, runStartFromEnd, runWindow, water, runBeds, runSummary, sameRunEvidence, stockWeight, stockConcentration, stock, occurrence, nextJob, targetPounds, nutrientTotals, recipeConcentration, injectedFeed, feedReports, feedDelivery, injectorFeed, gardenFeed, tapeFlow, zoneRate, MAX_RUN_MINUTES, MAX_RUNS_A_DAY, zoneMaxMinutes, zoneMaxRuns, readZoneLimits, setZoneLimits, zoneHardMax, stockEntry, stockGroups, purchase,
    BUILT_IN, STANDARD, equipment, piece, standard, gardenKit, equipmentItem, tapeAt, ratedCatch, zoneFactor, bedGpm, inchesOver, poundsAt, perAcre,
    inGround, MOST_LINES, spanOf, lineMates, resolveLines, dayFor, flowBasis, flowStatus, reflowable, idle, removedFlow, runFlowOn, linesOf, linesOps, bedLinesOn, assumedBedLinesOn, zoneFlowOn, gardenFlow, zoneRateOn, zoneBedRatesOn, bedBasis, storedFlow, reflowRuns, kitWarnings, ledger, NOTHING, REMOVED, REMOVED_BED,
    LAB_TUNNEL_TARGET, labDate, addLabMonths, isLabOverdue, areaSeasonStart, labReportStatus, houseLabSummary,
    FERTILITY_METHODS, FERTILITY_METHOD_LABELS, DEFAULT_CROP_TARGETS, cropTargetsMap, cropTargetsList, cropTargetKey, cropTargetFor, cropTarget, saveCropTarget, resetCropTarget, fertilityChecks, fertilityCheck, saveFertilityCheck, removeFertilityCheck, plantingChecks, plantingFertility };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.LRFWaterFeed = api;
})(typeof self !== 'undefined' ? self : this);
