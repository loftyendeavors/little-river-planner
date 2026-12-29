/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Scout "what needs me" (#1158): reads only — late jobs, map spots to settle, seed short for
   its next sowing, plantings going in before their first safe day (from engine warnings' day
   field), and summer open beds. Every figure comes from the planner's own modules. */
(function (root, factory) {
  'use strict';
  const node = typeof module === 'object' && module.exports;
  if (node) {
    module.exports = factory(require('./engine.js'), require('./seedlib.js'));
  } else {
    root.LRFScoutNeeds = factory(root.LRFEngine, root.LRFSeedLib);
  }
})(typeof self !== 'undefined' ? self : this, function (E, SL) {
  'use strict';

  const HOT_DAYS = 28;
  const GAP_MIN_DAYS = 30;
  const FAMILY_NOUNS = [
    'tomato',
    'lettuce',
    'cucumber',
    'pepper',
    'eggplant',
    'carrot',
    'bean',
    'squash',
    'onion',
    'radish',
    'turnip',
    'beet',
    'potato',
    'basil',
    'kale',
    'cabbage',
    'melon',
    'strawberry',
    'pea',
  ];

  const n0 = v => Math.round(v).toLocaleString('en-US');
  const many = (n, one, more) => `${n0(n)} ${n === 1 ? one : more || one + 's'}`;
  const lowerFirst = s => String(s || '').replace(/^./, c => c.toLowerCase());
  const dayShort = iso => {
    const d = E.s2d(iso);
    return E.validDate(d) ? d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '';
  };
  const bedLabel = (eng, b) => `${eng.gardenOf(b).name}${/^\d/.test(b.bed) ? ' · ' : ', '}${b.bed}`;
  const qtyWord = (n, unit) => (unit === 'g' ? `${n} g` : n0(n));
  const unitWord = (n, unit) => (unit === 'g' ? `${n} g` : many(n, 'seed'));

  function singularToken(w) {
    if (w.length > 4 && w.endsWith('ies')) return w.slice(0, -3) + 'y';
    if (w.length > 4 && /(?:ch|sh|x|z|ss|o)es$/.test(w)) return w.slice(0, -2);
    if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss')) return w.slice(0, -1);
    return w;
  }

  const DISTINCT_CROPS = new Set(['sweet potato', 'sweet pea']);

  /** Plain crop-group label for Rule 5 ("8 tomato beds go in 2 days early"). */
  function cropGroup(crop) {
    const raw = String(crop?.name || '').replace(/ \(.*/, '').trim();
    if (!raw) return 'crop';
    const low = raw.toLowerCase();
    if (crop?.family === 'Cover crop' || /^cover\b/.test(low) || /^micro\b/.test(low)) return low;
    const words = low.split(/\s+/).filter(Boolean);
    const tail = singularToken(words.at(-1));
    const phrase = words.length > 1 ? words.slice(0, -1).concat(tail).join(' ') : tail;
    if (DISTINCT_CROPS.has(phrase)) return phrase;
    if (FAMILY_NOUNS.includes(tail)) return tail;
    if (words.length === 1) return tail;
    return low;
  }

  /** Read structured early-planting warnings from engine.warnings(p, r) without parsing w.t. */
  function earlyOf(eng, p, r, today) {
    if (!eng || !p || !r || !E.validDate(r.field) || !SL.realDay(today)) return null;
    if (eng.neverInGround(p, r)) return null;
    if (r.b.active === false || !r.g || r.g.active === false) return null;
    const moved = p.done && typeof p.done.move === 'string' && E.validDate(E.s2d(p.done.move)) ? E.s2d(p.done.move) : null;
    const od = moved || (typeof eng.outPlanned === 'function' ? eng.outPlanned(p, r) : null);
    const exposed = od && od > r.field ? od : r.field;
    const planted = !!(p.done && typeof p.done.plant === 'string' && p.done.plant);
    const firstField =
      !p.established && r.g.type === 'field' && E.d2s(r.field) >= today
        ? eng.firstFieldDate(r.c, r.b, r.field.getFullYear(), p, true)
        : null;
    const mayField = !!(firstField && r.field < firstField);
    let mayFrost = false;
    if (r.c.frostTender && r.g.frost && E.d2s(exposed) >= today) {
      const off = Number(r.g.frostOffset) || 0;
      const last = eng.frostDates(exposed.getFullYear()).last;
      const bound = off < 0 ? E.addDays(last, -off) : last;
      mayFrost = exposed < bound;
    }
    if (!mayField && !mayFrost) return null;
    const list = eng.warnings(p, r) || [];
    const hits = [];
    for (const w of list) {
      if (!w || !w.day || !SL.realDay(w.day)) continue;
      if (w.k === 'field' && w.side === 'early') {
        if (planted) continue;
        hits.push({ kind: 'field', to: w.day, from: r.field, covered: false });
      } else if (w.k === 'frost' && w.side === 'spring') {
        if (od && od > r.field ? !!moved : planted) continue;
        hits.push({ kind: 'frost', to: w.day, from: exposed, covered: !!w.covered });
      }
    }
    if (!hits.length) return null;
    let best = hits[0];
    for (const h of hits) {
      if (h.to > best.to || (h.to === best.to && h.kind === 'frost')) best = h;
    }
    const fromIso = E.d2s(best.from);
    if (fromIso < today) return null;
    const days = E.dayDiff(E.s2d(best.to), best.from);
    if (!(days > 0)) return null;
    const frost = hits.some(h => h.kind === 'frost' && h.to === best.to && !h.covered);
    return {
      day: fromIso,
      to: best.to,
      days,
      frost,
    };
  }

  /** Soil beds standing empty 30+ contiguous days between max(May 15, today) and Sep 15. */
  function summerGaps(eng, today, shows) {
    if (!eng || !eng.plan || !SL.realDay(today)) return [];
    const yr = +(eng.plan.settings && eng.plan.settings.year);
    if (!Number.isInteger(yr)) return [];
    const a = E.s2d(`${yr}-05-15`);
    const z = E.s2d(`${yr}-09-15`);
    const tDate = E.s2d(today);
    const startAt = new Date(Math.max(+a, +tDate));
    if (startAt > z) return [];
    const fullDays = E.dayDiff(z, a) + 1;
    const out = [];
    for (const b of eng.plan.beds) {
      if (b.active === false || !eng.isSoilBed(b)) continue;
      if (shows && !shows.bed(b)) continue;
      const g = eng.gardenOf(b);
      if (!g || g.active === false) continue;
      if (shows && !shows.garden(g)) continue;
      const spans = [];
      for (const p of eng.plantingsIn(b.id)) {
        const r = eng.calc(p);
        if (!r) continue;
        if (p.established === true && r.planned.getFullYear() > yr) continue;
        const from = eng.occupancyFrom(p, r);
        const through = eng.standsThrough(p, r);
        if (from <= z && through >= startAt) spans.push([+from, +through]);
      }
      let run = 0;
      let best = 0;
      let from = null;
      let start = null;
      for (let d = new Date(startAt); d <= z; d = E.addDays(d, 1)) {
        const t = +d;
        const held = spans.some(s => t >= s[0] && t <= s[1]);
        if (!held) {
          if (!run) start = d;
          run += 1;
          if (run > best) {
            best = run;
            from = start;
          }
        } else {
          run = 0;
        }
      }
      if (best >= GAP_MIN_DAYS) out.push({ b, days: best, from, full: +startAt <= +a && best >= fullDays });
    }
    return out.sort(
      (p, q) =>
        q.days - p.days ||
        bedLabel(eng, p.b).localeCompare(bedLabel(eng, q.b), undefined, { numeric: true })
    );
  }

  function placeNoun(eng, b) {
    if (eng.isTower(b)) return 'tower';
    if (eng.isCt(b)) return 'container';
    return 'bed';
  }

  /** Group plantings going in before their first safe day by (cropGroup, garden, safeDay, fieldDay). */
  function earlyGroups(eng, today, shows) {
    const groups = new Map();
    for (const p of eng.plan.plantings || []) {
      if (shows && !shows.planting(p)) continue;
      const r = eng.calc(p);
      if (!r || !r.b || !r.g) continue;
      if (shows && (!shows.bed(r.b) || !shows.garden(r.g))) continue;
      const info = earlyOf(eng, p, r, today);
      if (!info) continue;
      const group = cropGroup(r.c);
      const unit = placeNoun(eng, r.b);
      const key = `${group}|${unit}|${r.g.id}|${info.to}|${info.day}`;
      let entry = groups.get(key);
      if (!entry) {
        entry = {
          group,
          unit,
          garden: r.g,
          info,
          crop: r.c,
          beds: new Set(),
          plantings: [],
        };
        groups.set(key, entry);
      }
      entry.beds.add(r.b.id);
      entry.plantings.push({ p, r, b: r.b });
    }
    const out = [];
    for (const entry of groups.values()) {
      entry.plantings.sort((a, b) =>
        String(a.b.bed).localeCompare(String(b.b.bed), undefined, { numeric: true })
      );
      out.push(entry);
    }
    return out;
  }

  /** Seed shortages for the next sowing of each counted variety, resolved by varietyId. */
  function seedShortages(eng, today, inventory, seedStock, shows) {
    const req = SL.required(eng, { today });
    const waitingRows = req.rows.filter(
      r =>
        r.variety &&
        r.waiting > 0 &&
        (r.unit === 'seeds' || r.unit === 'g') &&
        (!shows || r.items.some(it => shows.planting(it.p)))
    );
    if (!waitingRows.length) return { items: [], unavailable: false };
    if (!inventory || !Array.isArray(inventory.lots) || typeof seedStock !== 'function') {
      return { items: [], unavailable: true };
    }
    const stock = SL.stock(inventory);
    const candidateIds = new Set();
    for (const row of waitingRows) {
      const total = stock['v:' + row.variety.id + '|' + row.unit];
      if (!total) continue;
      if (row.toSow > total.onHand) candidateIds.add(row.variety.id);
    }
    const items = [];
    let unavailable = false;
    for (const varietyId of candidateIds) {
      const reply = seedStock({ varietyId });
      if (!reply || reply.status === 'unavailable') {
        unavailable = true;
        continue;
      }
      if (reply.status !== 'stock' || !Array.isArray(reply.summary)) continue;
      const v = eng.variety(varietyId);
      const crop = v ? eng.crop(v.cropId) : null;
      for (const s of reply.summary) {
        if (!s || !s.next || s.next.unknown || !(s.next.short > 0)) continue;
        items.push({
          varietyId,
          variety: v,
          varietyName: v ? v.name : reply.variety,
          crop,
          unit: s.unit,
          day: s.next.day,
          need: s.next.need,
          have: s.onHand,
          onOrder: s.onOrder,
          short: s.next.short,
        });
      }
    }
    return { items, unavailable: unavailable && !items.length };
  }

  /** Build the ordered "what needs me" report (read-only). seedEngine: the plantings seed is counted for, with the whole of a sowing shared with a part left out. */
  function read(opts) {
    const {
      engine: eng,
      seedEngine = eng,
      today,
      tasks = [],
      settleCount = 0,
      inventory = null,
      seedStock = null,
      shows = null,
    } = opts || {};
    if (!eng || !eng.plan || !SL.realDay(today)) {
      return {
        today: today || '',
        lead: 'Nothing is late.',
        list: [],
        hot: false,
        lateCount: 0,
        nextJob: null,
        missing: { seeds: false },
      };
    }
    const hotCutoff = E.d2s(E.addDays(E.s2d(today), HOT_DAYS));
    const openJobs = (Array.isArray(tasks) ? tasks : [])
      .filter(
        t =>
          t &&
          (t.state === 'open' || t.state === 'part') &&
          (typeof t.items !== 'function' || t.items().length > 0)
      )
      .sort((a, b) => String(a.due).localeCompare(String(b.due)));
    const lateJobs = openJobs.filter(t => !t.before && t.due < today);
    const nextJobs = openJobs.filter(t => t.due >= today);
    const nextJob = nextJobs[0] || null;

    const list = [];

    // 1. Late jobs
    if (lateJobs.length) {
      const first = lateJobs[0];
      const firstMember = first.line?.members?.[0] || (typeof first.items === 'function' ? first.items()[0] : null);
      list.push({
        kind: 'late',
        hot: true,
        late: true,
        count: lateJobs.length,
        day: first.due,
        title: first.title,
        crop: first.crop || firstMember?.r?.c || null,
        variety: first.line?.variety || null,
        name: `${many(lateJobs.length, 'job')} late`,
        why: `${first.title}, due ${dayShort(first.due)}`,
        action: { kind: 'tasks', label: 'Tasks' },
      });
    }

    // 2. Ground booked twice or longer than its bed (settleCount)
    const spots = Number.isFinite(settleCount) && settleCount > 0 ? Math.round(settleCount) : 0;
    if (spots > 0) {
      list.push({
        kind: 'settle',
        hot: true,
        late: true,
        count: spots,
        mark: '!',
        name: `${many(spots, 'spot')} to settle on the map`,
        why: 'Booked twice, or longer than the bed',
        action: { kind: 'settle', label: 'Show' },
      });
    }

    // 3. By day: seed short for next sowing, and plantings going in before their first safe day
    const dated = [];
    const seeds = seedShortages(seedEngine, today, inventory, seedStock, shows);
    for (const s of seeds.items) {
      dated.push({
        kind: 'seed',
        day: s.day,
        hot: s.day <= hotCutoff,
        late: s.day < today,
        crop: s.crop,
        variety: s.variety,
        varietyId: s.varietyId,
        unit: s.unit,
        short: s.short,
        need: s.need,
        have: s.have,
        onOrder: s.onOrder,
        name: `${s.varietyName}: ${unitWord(s.short, s.unit)} short`,
        why: `${dayShort(s.day)} needs ${qtyWord(s.need, s.unit)}, you have ${qtyWord(s.have, s.unit)}${s.onOrder ? ` · ${qtyWord(s.onOrder, s.unit)} on order` : ''}`,
        action: { kind: 'seeds', label: 'Order', varietyId: s.varietyId },
        from: 'Your seed count and that sowing',
      });
    }
    for (const o of earlyGroups(eng, today, shows)) {
      const count = o.beds.size;
      const first = o.plantings[0];
      dated.push({
        kind: 'early',
        day: o.info.day,
        to: o.info.to,
        days: o.info.days,
        frost: o.info.frost,
        beds: count,
        group: o.group,
        gardenId: o.garden.id,
        garden: o.garden.name,
        what: many(count, `${o.group} ${o.unit}`),
        plantingIds: o.plantings.map(x => x.p.id),
        hot: o.info.day <= hotCutoff,
        late: false,
        crop: o.crop,
        name: `${many(count, `${o.group} ${o.unit}`)} ${count === 1 ? 'goes' : 'go'} in ${many(o.info.days, 'day')} early`,
        why: `${o.garden.name}, ${dayShort(o.info.day)}. ${o.info.frost ? 'Last frost there' : 'Safe from'} ${dayShort(o.info.to)}`,
        action: {
          kind: 'planting',
          label: 'Show',
          plantingId: first.p.id,
          bedId: first.b.id,
          day: o.info.day,
        },
        from: 'The season as planned',
      });
    }
    dated.sort(
      (a, b) =>
        String(a.day).localeCompare(String(b.day)) ||
        (a.kind === b.kind ? 0 : a.kind === 'seed' ? -1 : 1) ||
        a.name.localeCompare(b.name)
    );
    list.push(...dated);

    // 4. Beds open a month or more in summer (May 15 to Sep 15)
    const gaps = summerGaps(eng, today, shows);
    if (gaps.length) {
      const top = gaps[0];
      const topDate = E.d2s(top.from);
      list.push({
        kind: 'gaps',
        hot: false,
        late: false,
        count: gaps.length,
        mark: String(gaps.length),
        bedId: top.b.id,
        garden: eng.gardenOf(top.b).name,
        bed: String(top.b.bed),
        full: top.full,
        date: topDate,
        longestDays: top.days,
        name:
          gaps.length === 1
            ? `${bedLabel(eng, top.b)} stands open`
            : `${many(gaps.length, 'bed')} stand open in summer`,
        why: `Longest: ${bedLabel(eng, top.b)}, ${top.full ? 'open all summer' : many(top.days, 'day')}`,
        action: { kind: 'bed', label: 'Show', bedId: top.b.id, date: topDate },
        from: 'The season as planned',
      });
    }

    const lead = lateJobs.length
      ? `${many(lateJobs.length, 'job')} late. Start there.`
      : nextJob
        ? `Nothing is late. Next is ${lowerFirst(nextJob.title)}, ${dayShort(nextJob.due)}.`
        : 'Nothing is late.';

    return {
      today,
      lead,
      list,
      hot: list.some(item => item.hot),
      lateCount: lateJobs.length,
      nextJob,
      missing: { seeds: seeds.unavailable },
    };
  }

  return { read, earlyOf, summerGaps, cropGroup, HOT_DAYS, GAP_MIN_DAYS };
});
