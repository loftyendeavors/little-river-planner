/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* What every bed says on the Map (#1389): the plan read for one day and one question, as plain values that js/mapdraw.js draws.
 *
 * No figure and no rule of its own. What stands in a bed, what follows and whether its ground is open is js/bedyear.js; projected revenue and
 * use are the forecast's (LRFMapLens.figures and .said); where the rows lie is js/bedlines.js; two plantings on one ground, the engine's.
 *
 *   const say = LRFMapSay.of(engine, lay)     one reader for an engine and where its beds stand (LRFMapLay.read)
 *   say.garden(garden, day, ask)              { spec, key }: what the painter draws, and a word that changes only when the picture does
 *   say.name(garden, day, ask)                [the count beside a garden's name, a shorter one]
 *   say.pointed(id, day, ask)                 what is said of a bed under the pointer: { number, name, rest }
 *   say.kin(id, day)                          the other beds the same variety stands in
 *   say.marks(day)                            every bed's state in a word, to tell which changed between two days
 *   say.open(day), say.week(day)              how many beds are open; how many have something to do in the seven days from it
 *   say.planted                               for each day of the year, how many beds are planted
 *   say.fullest, say.season                   the fullest day; the first and last day of the growing season
 *   say.photos()                              the varieties whose pictures the Map can need
 *   say.work(ms)                              reads ahead; true once nothing is left (js/bedyear.js)
 *
 * A day is counted from January 1 of the plan's year, which is 0. `ask` is one of QUESTIONS.
 */
(function (root) {
  'use strict';
  const E = root.LRFEngine, UI = root.LRFUI, BedYear = root.LRFBedYear;
  /** The five questions: [the key, its name, what it asks]. */
  const QUESTIONS = [['name', 'Variety', 'What is in it'], ['date', 'Next date', 'First or last pick'], ['next', 'What follows', 'Next crop, or open'],
    ['money', 'Projected revenue', 'The season, a bed foot'], ['use', 'In use', 'Share of the season']];

  // ── words ──
  /** Habits and forms a crop's name carries in brackets that say nothing on a map; any other stands before the crop: "Cherry tomatoes". */
  const HABIT = /^(in)?determinate$|^vining$|^bush$|^branching$|^single([ -]stem)?$|^head$|^leaf$/i;
  const COUNTED = /(tomato|potato|onion|shallot|pepper|cucumber|bean|pea|radish|carrot|beet|turnip|eggplant|leek|melon|berry|dahlia|zinnia|marigold|sunflower|strawflower|button|susan)$/i;
  const plural = w => (/berry$/i.test(w) ? w.replace(/y$/i, 'ies') : /(tomato|potato|radish)$/i.test(w) ? `${w}es` : COUNTED.test(w) ? `${w}s` : w);
  function cropWord(name) {
    const m = /^(.*?)\s*\(([^)]*)\)\s*$/.exec(String(name || '')), base = plural(m ? m[1] : String(name || ''));
    return !m || HABIT.test(m[2]) ? base : `${m[2].charAt(0).toUpperCase()}${m[2].slice(1)} ${base.charAt(0).toLowerCase()}${base.slice(1)}`;
  }
  /** The names of a bed's crops, and shorter ways to say them: "Cherry and grape tomatoes", "Cherry and grape", "Tomatoes"; "Strawflowers", "Strawflower". */
  function cropsSaid(names) {
    if (!names.length) return [];
    const last = names.map(n => n.split(' ').pop().toLowerCase()), one = names.length === 1;
    if (one) return [names[0], names[0].replace(/ies$/, 'y').replace(/oes$/, 'o').replace(/([^aeious])s$/, '$1')];
    if (!last.every(w => w === last[0])) return [both(names)];
    const short = names.map(n => n.split(' ').slice(0, -1).join(' ')), noun = last[0];
    return short.every(Boolean) ? [`${both(short)} ${noun}`, both(short), noun.charAt(0).toUpperCase() + noun.slice(1)] : [both(names), noun.charAt(0).toUpperCase() + noun.slice(1)];
  }
  const both = names => names.map((n, i) => (i ? n.charAt(0).toLowerCase() + n.slice(1) : n)).join(' and ');
  /** A variety's name without the marks of the trade (F1, Mix, ®) and without its crop's own word at the end: "Katrina" for Katrina Mini Cucumber. */
  function varietyWord(name, crop) {
    const word = root.LRFThumbs.tidyName(name).replace(/ (Mix|1)$/, ''), noun = String(crop || '').replace(/\s*\(.*$/, '').split(' ').pop();
    return (noun.length > 2 && word.replace(new RegExp(`(\\s+Mini)?\\s+${noun.replace(/[^\p{L}]/gu, '.')}$`, 'iu'), '')) || word;
  }
  /** A crop grows in steps of a quarter, so that its bed is not painted again every day. */
  const grownStep = share => Math.floor(share * 4 + 1e-6) / 4;

  function read(eng, lay) {
    const Y = BedYear.of(eng), dates = root.LRFFarmDates.read(eng), YEAR = dates.year, JAN1 = new Date(YEAR, 0, 1), DAYS = E.dayDiff(new Date(YEAR, 11, 31), JAN1) + 1;
    const dateOf = Array.from({ length: DAYS }, (_, d) => E.addDays(JAN1, d)), dayOf = date => E.dayDiff(date, JAN1);
    const said = date => (date === Infinity ? '' : UI.day(date));
    const beds = lay.gardens.filter(g => g.kind === 'beds').flatMap(g => g.beds), ground = beds.map(b => b.bed);

    // ── a planting, worked out once ──
    const known = new Map();
    function planting(p, r) {
      let x = known.get(p.id);
      if (x) return x;
      const crop = eng.crop(p.cropId) || {}, variety = eng.variety(p.varietyId), bed = eng.bedOf(p.bedId), soil = eng.isSoilBed(bed), full = variety ? varietyWord(variety.name, crop.name) : '';
      const across = soil ? root.LRFBedLines.rowsAcross(eng, bed, p, r) : null, mine = across ? across.at.slice(across.from, across.from + across.count) : [];
      x = { id: p.id, crop: cropWord(crop.name), full, name: (variety && variety.short) || full || cropWord(crop.name), cropId: p.cropId, varietyId: p.varietyId || '',
        rows: mine.map(v => Math.round(v * 10) / 10), free: across && across.count < across.n ? across.at.filter((_, i) => i < across.from || i >= across.from + across.count) : [],
        across: across ? across.W : 0, spread: Math.max(4.5, Math.min(16, +r.inRow || 8)), clash: null, p, r };
      known.set(p.id, x);
      return x;
    }
    /** The variety whose picture stands for a planting: its own, or the one that pictures its crop. Asked each time: pictures can arrive later. */
    const photoOf = x => x.varietyId || root.LRFThumbs.varietyOf(x.cropId);
    /** What else is booked on the ground of a planting, by the days it stands there. */
    function clashes(x, date) {
      if (!x.clash) x.clash = eng.conflicts(x.p, x.r).map(o => [o.from, o.through]);
      return x.clash.some(([from, through]) => from <= date && date <= through);
    }

    // ── a bed on a day ──
    let kept = { day: -1, on: new Map() }, before = kept;
    function on(id, day) {
      if (kept.day !== day) {
        const again = before.day === day ? before : { day, on: new Map() };
        before = kept;
        kept = again;
      }
      let x = kept.on.get(id);
      if (!x) {
        x = Y.on(id, dateOf[day]);
        kept.on.set(id, x);
      }
      return x;
    }
    /** The parts of a bed from its head on: from the south in an upright bed, from the west in a level one. */
    function partsOf(b, day) {
      const cap = eng.capOf(b.bed), fromHead = b.level ? !b.flip : b.flip;
      return on(b.id, day).crops.map(c => {
        const x = planting(c.p, c.r), a = c.place && cap ? c.place.a0 / cap : 0, z = c.place && cap ? Math.min(1, c.place.a1 / cap) : 1;
        return { x, name: x.name, photos: [photoOf(x)], grown: grownStep(c.grown), pick: c.picking, next: c.next, f0: fromHead ? a : 1 - z, f1: fromHead ? z : 1 - a, spread: x.spread, rows: x.rows, free: x.free, across: x.across };
      }).sort((p, q) => p.f0 - q.f0);
    }
    const cropsOf = parts => [...new Set(parts.map(p => p.x.crop))];
    const send = ({ x, next: _, ...part }) => ({ ...part, crop: x.crop });
    const whole = parts => (parts.length > 1 ? [{ ...parts[0], f0: 0, f1: 1, rows: [], photos: parts.map(p => photoOf(p.x)) }] : parts);

    // ── the figures: the forecast's own, asked for when a question needs them ──
    let money = null;
    function figures() {
      if (money) return money;
      const { spaces } = root.LRFMapLens.figures(), top = list => Math.max(1e-9, ...list), of = id => spaces.get(id) || { per: 0, share: 0, revenue: 0, entries: [], cap: 0 };
      const soil = beds.filter(b => eng.isSoilBed(b.bed)), towers = lay.gardens.filter(g => g.kind === 'towers').flatMap(g => g.beds);
      const feet = soil.reduce((n, b) => n + of(b.id).cap, 0), crates = crateCrops();
      for (const c of crates) c.revenue = lay.gardens.filter(g => g.holds).flatMap(g => g.holds).reduce((n, b) => n + of(b.id).entries.filter(e => e.p.cropId === c.cropId).reduce((m, e) => m + e.inYear * e.price, 0), 0);
      money = { of, top: { ground: top(soil.map(b => of(b.id).per)), towers: top(towers.map(b => of(b.id).revenue)), crates: top(crates.map(c => c.revenue / c.n)) },
        total: [...beds, ...towers].reduce((n, b) => n + of(b.id).revenue, 0) + crates.reduce((n, c) => n + c.revenue, 0), use: feet ? soil.reduce((n, b) => n + of(b.id).share * of(b.id).cap, 0) / feet : 0 };
      return money;
    }
    const percent = share => `${Math.round(share * 100)}%`;
    function figured(b, ask) {
      const x = figures().of(b.id), soil = eng.isSoilBed(b.bed);
      if (ask === 'use') return { word: [percent(x.share)], more: x.share };
      const per = Math.round(x.per);
      return { word: per > 0 ? [`$${per}${soil ? '/ft' : '/pot'}`, `$${per}`] : ['$0'], more: Math.sqrt(Math.min(1, Math.max(0, x.per) / figures().top.ground)) };
    }

    // ── one bed's answer to the question ──
    function next(parts) {
      const picking = parts.filter(p => p.pick && p.next), waiting = parts.filter(p => p.next && !p.pick);
      if (picking.length) return ['To', new Date(Math.max(...picking.map(p => p.next.on)))];
      return waiting.length ? ['Pick', new Date(Math.min(...waiting.map(p => p.next.on)))] : null;
    }
    function followOf(b, parts, day) {
      const open = on(b.id, day).open, after = Y.after(b.id, dateOf[day]);
      const crops = after && !after.open ? after.crops.map(c => planting(c.p, c.r)) : [];
      return { now: parts.length ? { photos: parts.flatMap(p => p.photos), pick: parts.some(p => p.pick), grown: Math.max(...parts.map(p => p.grown)) } : open ? { open: true } : null,
        words: parts.length ? [[...new Set(parts.map(p => p.name))].join(', '), ...cropsSaid(cropsOf(parts))] : null,
        then: !after ? null : after.open ? { open: true, text: 'Open', day: said(after.on) } : { photos: crops.map(photoOf), text: both([...new Set(crops.map(x => x.crop))]), day: said(after.on) } };
    }
    function bedSays(b, day, ask) {
      const parts = partsOf(b, day), state = parts.length ? 'crop' : on(b.id, day).open ? 'open' : 'rest';
      const out = { id: b.id, q: b.q, level: b.level, number: b.number, called: b.called, state, crops: cropsSaid(cropsOf(parts)), parts: parts.map(send), clash: parts.some(p => clashes(p.x, dateOf[day])) };
      if (ask === 'next') out.follow = followOf(b, parts, day);
      else if (ask === 'money' || ask === 'use') Object.assign(out, figured(b, ask), { parts: whole(parts).map(send) });
      else if (ask === 'date' && parts.length) {
        const n = next(parts);
        // a day alone is the first pick; the last one always says "To", or nothing where that has no room
        Object.assign(out, { word: !n ? ['Done'] : n[0] === 'To' ? [`To ${said(n[1])}`] : [said(n[1])], parts: whole(parts).map(send) });
      }
      return out;
    }
    function towerSays(b, day, ask) {
      const parts = partsOf({ ...b, level: true }, day), x = parts[0], out = { id: b.id, q: b.q, line: b.line, parts: parts.map(send), say: [''] };
      if (ask === 'money') {
        const v = figures().of(b.id).revenue;
        return { ...out, more: Math.sqrt(Math.max(0, v) / figures().top.towers), say: [`${UI.dollars(v)} each`, UI.dollars(v)] };
      }
      if (ask === 'use') return { ...out, more: figures().of(b.id).share, say: [percent(figures().of(b.id).share)] };
      if (ask === 'next') {
        const after = Y.after(b.id, dateOf[day]);
        return { ...out, say: after && !after.open ? [`${planting(after.crops[0].p, after.crops[0].r).name} ${said(after.on)}`, said(after.on)] : [''] };
      }
      if (!x) return out;
      const n = ask === 'date' ? next(parts) : null;
      return { ...out, say: ask === 'date' ? (n ? [`${n[0]} ${said(n[1])}`, said(n[1])] : ['Done']) : [x.name, x.x.crop] };
    }

    // ── crates: which crate a planting stands in is not in the plan, so a crop's crates stand together, in the order they are planted ──
    let crates = null;
    function crateCrops() {
      if (crates) return crates;
      const crops = new Map();
      for (const bed of lay.gardens.filter(g => g.holds).flatMap(g => g.holds)) for (const p of eng.plantingsIn(bed.id)) {
        const r = eng.calc(p);
        if (!r || eng.neverInGround(p, r)) continue;
        const windows = eng.pickWindows(p, r), c = crops.get(p.cropId) || { cropId: p.cropId, crop: planting(p, r).crop, n: 0, plantings: [] };
        c.n += r.len;
        c.plantings.push({ n: r.len, varietyId: p.varietyId, from: dayOf(eng.occupancyFrom(p, r)), first: windows.length ? dayOf(windows[0][0]) : Infinity, last: windows.length ? dayOf(windows[windows.length - 1][1]) : Infinity, through: eng.shownThrough(p, r) });
        crops.set(p.cropId, c);
      }
      crates = [...crops.values()].sort((a, b) => a.crop.localeCompare(b.crop));
      for (const x of crates.flatMap(c => c.plantings)) x.through = x.through === Infinity ? Infinity : dayOf(x.through);
      return crates;
    }
    /** The variety with the most crates that has a picture. */
    function cratePhoto(c) {
      const n = new Map();
      for (const x of c.plantings) if (root.LRFThumbs.get(x.varietyId)) n.set(x.varietyId, (n.get(x.varietyId) || 0) + x.n);
      return [...n].sort((a, b) => b[1] - a[1]).map(x => x[0])[0] || root.LRFThumbs.varietyOf(c.cropId);
    }
    function crateSays(c, day, ask) {
      const sum = test => c.plantings.filter(test).reduce((n, x) => n + x.n, 0), stands = x => x.from <= day && x.through >= day, picked = x => stands(x) && x.first <= day && x.last >= day;
      const out = { crop: c.crop, photo: cratePhoto(c), n: c.n, standing: sum(stands), picking: sum(picked), later: sum(x => x.from > day), done: sum(x => x.through < day), say: [c.crop] };
      const least = list => (list.length ? Math.min(...list) : null), coming = least(c.plantings.filter(x => x.from > day).map(x => x.from)), pick = least(c.plantings.filter(x => stands(x) && x.first > day && x.first < DAYS).map(x => x.first));
      const date = d => said(E.addDays(JAN1, d));
      if (ask === 'money') return { ...out, say: [UI.dollars(figures() && c.revenue)], more: Math.sqrt(c.revenue / c.n / figures().top.crates) };
      if (ask === 'use') {
        const { from, to } = season, share = c.plantings.reduce((n, x) => n + x.n * Math.max(0, Math.min(to, x.through + 1) - Math.max(from, x.from)), 0) / c.n / Math.max(1, to - from);
        return { ...out, say: [percent(share)], more: share };
      }
      if (ask === 'next' && coming != null) return { ...out, say: [`Next ${date(coming)}`, date(coming)] };
      if (ask !== 'date') return out;
      const t = out.picking ? ['To', Math.max(...c.plantings.filter(picked).map(x => x.last))] : pick != null ? ['Pick', pick] : coming != null ? ['From', coming] : null;
      return { ...out, say: t ? [`${t[0]} ${date(t[1])}`, date(t[1])] : ['Done'] };
    }
    /** Five lines at the most: the two neighbors with the fewest crates share one, until they fit. */
    function crateLines() {
      const lines = crateCrops().map(c => [c]), sum = l => l.reduce((n, c) => n + c.n, 0);
      while (lines.length > 5) {
        const at = lines.slice(1).reduce((best, l, i) => (sum(l) + sum(lines[i]) < sum(lines[best]) + sum(lines[best + 1]) ? i : best), 0);
        lines.splice(at, 2, [...lines[at], ...lines[at + 1]]);
      }
      return lines;
    }

    // ── a garden ──
    const same = b => [b.state, b.word || '', b.more ?? '', b.clash ? '!' : '', b.follow ? JSON.stringify(b.follow) : '', ...b.parts.map(p => p.photos.join('+') + p.name + p.grown + p.pick + p.f0.toFixed(2))].join('|');
    function garden(g, day, ask) {
      const spec = { kind: g.kind, house: g.house, thick: g.thick, sheet: g.sheet, beds: [] };
      if (g.kind === 'crates') {
        spec.lines = crateLines().map(l => l.map(c => crateSays(c, day, ask)));
        return { spec, key: JSON.stringify(spec.lines) };
      }
      spec.beds = g.beds.map(b => (g.kind === 'towers' ? towerSays(b, day, ask) : bedSays(b, day, ask)));
      return { spec, key: ask + spec.beds.map(b => same(b) + (b.say || '')).join(';') };
    }
    const openIn = (list, day) => list.filter(b => !on(b.id, day).crops.length && on(b.id, day).open).length;
    function name(g, day, ask) {
      if (ask === 'money') {
        const v = g.kind === 'crates' ? crateCrops().reduce((n, c) => n + (figures() && c.revenue), 0) : g.beds.reduce((n, b) => n + figures().of(b.id).revenue, 0);
        return [UI.dollars(v), `$${(v / 1000).toFixed(1)}k`];
      }
      if (g.kind !== 'beds' || ask === 'next') return [];
      if (ask === 'use') {
        const feet = g.beds.reduce((n, b) => n + figures().of(b.id).cap, 0);
        return feet ? [percent(g.beds.reduce((n, b) => n + figures().of(b.id).share * figures().of(b.id).cap, 0) / feet)] : [];
      }
      const n = openIn(g.beds, day);
      return n ? [n === g.beds.length ? 'All open' : `${n} open`] : [];
    }

    // ── a bed under the pointer ──
    function pointed(id, day, ask) {
      const b = lay.bed(id), here = on(id, day), number = b.number;
      if (ask === 'money' || ask === 'use') {
        const [head, ...rest] = root.LRFMapLens.said(b.bed, ask === 'money' ? 'revenue' : 'use').split(' · ');
        return { number, name: head, rest: rest.join(', ') };
      }
      if (!here.crops.length) return { number, name: b.garden.kind === 'towers' || here.open ? 'Open' : 'Resting', rest: here.open ? `to ${said(here.open.to)}` : '' };
      const parts = partsOf({ ...b, level: true }, day), x = parts[0].x, n = next(parts), several = new Set(parts.map(p => p.x.varietyId)).size > 1;
      const when = n ? `${n[0] === 'To' ? 'until' : 'pick'} ${said(n[1])}` : 'done for the year', booked = parts.some(p => clashes(p.x, dateOf[day])) ? ', booked twice' : '';
      if (several) return { number, name: both(cropsOf(parts)), rest: `${[...new Set(parts.map(p => p.x.full))].filter(Boolean).join(', ')}, ${when}${booked}` };
      return { number, name: x.full || x.crop, rest: `${x.full ? `${x.crop}, ` : ''}${when}${booked}` };
    }
    function kin(id, day) {
      const here = on(id, day).crops[0], said = c => {
        const x = planting(c.p, c.r);
        return `${x.crop}|${x.full}`;   // by name: a variety can stand in the list twice, once for the field and once for the houses
      };
      if (!here) return [];
      const same = c => said(c) === said(here);
      return beds.filter(b => b.id !== id && on(b.id, day).crops.some(same)).map(b => b.id);
    }
    /** 0: nothing stands there, 1: growing, 2: being picked; and what it is. */
    function marks(day) {
      return new Map(beds.map(b => {
        const { crops, open } = on(b.id, day);
        return [b.id, crops.length ? [crops.some(c => c.picking) ? 2 : 1, crops.map(c => c.p.id + c.picking).join()] : [0, open ? 'open' : 'rest']];
      }));
    }

    const planted = new Int16Array(DAYS + 1), clampDay = d => Math.max(0, Math.min(DAYS, d));
    for (const b of ground) {
      const change = new Int16Array(DAYS + 1);
      for (const p of eng.plantingsIn(b.id)) {
        const r = eng.calc(p);
        if (!r || eng.neverInGround(p, r)) continue;
        const from = clampDay(dayOf(eng.occupancyFrom(p, r))), through = eng.shownThrough(p, r), to = through === Infinity ? DAYS : clampDay(dayOf(through) + 1);
        if (to <= from) continue;
        change[from] += 1;
        change[to] -= 1;
      }
      for (let d = 0, n = 0; d < DAYS; d++) {
        n += change[d];
        if (n > 0) planted[d] += 1;
      }
    }
    const frost = E.monthDayDate(YEAR, dates.dates.frostFirst), first = [dates.dates.firstCoolField, dates.dates.firstWarmField].map(md => E.monthDayDate(YEAR, md)).filter(E.validDate);
    const season = { from: first.length ? dayOf(new Date(Math.min(...first))) : 90, to: E.validDate(frost) ? dayOf(frost) : 304 }, full = Y.fullest(ground);
    return { garden, name, pointed, kin, marks, planted, season, fullest: full ? dayOf(full.on) : null, days: DAYS, beds, dateOf, dayOf, said, next,
      open: day => openIn(beds, day), week: day => ground.filter(b => Y.week(b.id, dateOf[day])).length, work: ms => Y.work(ms),
      total: () => UI.dollars(figures().total), use: () => percent(figures().use), figured, partsOf, followOf,
      photos: () => [...new Set([...beds, ...lay.gardens.flatMap(g => [...g.beds, ...(g.holds || [])])].flatMap(b => eng.plantingsIn(b.id)).map(p => p.varietyId || root.LRFThumbs.varietyOf(p.cropId)))].filter(Boolean) };
  }

  let last = null;
  /** The reader for an engine as it stands with these beds: kept until either changes. */
  function of(eng, lay) {
    if (!last || last.eng !== eng || last.lay !== lay) last = { eng, lay, reader: read(eng, lay) };
    return last.reader;
  }
  root.LRFMapSay = { of, QUESTIONS, cropWord };
})(window);
