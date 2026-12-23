/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Scout's look-ups (#1006). The AI names one record; the planner reads it here, with the figures its own pages show, and
   sends back only that. Read only. Each record is built field by field from the list the sync service also keeps, so a
   price, a customer, an order, an invoice or a grower's note has no way in. A record that is not there says so. */
window.LRFScoutReads = (() => {
  'use strict';
  const A = LRFApp,
    E = LRFEngine,
    G = LRFCropGuide;
  const MOST = { plantings: 10, next: 6, jobs: 14, week: 24 };
  const norm = s => LRFRiverActions.norm(s);
  const nice = d => (d && !isNaN(d) ? d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '');
  const single = s =>
    norm(s)
      .replace(/toes\b/g, 'to')
      .replace(/ies\b/g, 'y')
      .replace(/([^s])s\b/g, '$1');
  const tidy = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== '' && v != null && !(Array.isArray(v) && !v.length)));
  const page = id => {
    const tab = document.querySelector('nav.views [data-view-btn="' + id + '"]');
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

  const open = () => LRFSowView.tasks().filter(t => ['open', 'part'].includes(t.state) && t.items().length);
  const job = (t, withDay) => {
    const eng = A.seenEngine(),
      members = t.line.members || [];
    return tidy({
      day: withDay ? nice(E.s2d(t.due)) : '',
      job: t.title,
      variety: t.line.variety?.name,
      where: t.half === 'field' ? 'field' : 'nursery',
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
    if (r.status !== 'stock') return { gap: 'The seed count can’t be read. Check it in Seeds.' };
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

  const KINDS = { bed, crop, tasks: (_, d) => tasks(d), week: (_, d) => week(d), guide, stock };
  /** look: { kind, name, day }. Gives back { kind, asked, …the record } or { kind, asked, gap }. */
  async function read(look) {
    const kind = Object.hasOwn(KINDS, look?.kind) ? look.kind : null;
    if (!kind) return null;
    const asked = String(look.name || '').trim().slice(0, 80);
    const day = /^\d{4}-\d\d-\d\d$/.test(look.day || '') && E.validDate(E.s2d(look.day)) ? E.s2d(look.day) : E.s2d(A.today());
    if (['bed', 'crop'].includes(kind) && !page('map')) return { kind, asked, gap: 'The map is off on this farm.' };
    if (!asked && !['tasks', 'week'].includes(kind)) return { kind, asked, gap: 'Say which one.' };
    let got;
    try {
      got = await KINDS[kind](asked, day);
    } catch {
      got = { gap: 'That record can’t be read right now.' };
    }
    return { kind, asked, ...tidy(got) };
  }
  /** What was sent, in the grower's words, for the line under the answer. */
  const told = r =>
    ({ bed: r.place || r.asked, crop: r.name || r.asked, tasks: r.day ? 'jobs for ' + r.day : 'the day’s jobs', week: r.from ? 'jobs ' + r.from + ' to ' + r.to : 'the week’s jobs', guide: (r.crop || r.asked) + ' guide', stock: (r.variety || r.asked) + ' seed' })[r.kind];
  return { read, told };
})();
