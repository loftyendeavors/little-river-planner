/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* What every bed says on the Map (#1389): the plan read for one day and one question, as plain values that js/mapdraw.js draws.
 *
 * No figure and no rule of its own. What stands in a bed, what follows and whether its ground is open is js/bedyear.js; projected revenue and
 * use are the forecast's (LRFMapLens.figures and .said); where the rows lie is js/bedlines.js; two plantings on one ground, the engine's.
 *
 *   const say = LRFMapSay.of(engine, lay)     one reader for an engine and where its beds stand (LRFMapLay.read)
 *   say.garden(garden, day, ask, front)       { spec, key }: what the painter draws, and a word that changes only when the picture does
 *   say.inFront(kind, day, spot)              the beds that come forward while the others step back: 'week', 'open', 'run' with what Successions would plant, or 'crop' with a spot:
 *                                             { lit, show, words, coming, title, note }. For 'week' the third is the one kind of job to show ('first', 'last' or 'in';
 *                                             none: all), and it says { only, jobs: [{ what, count, from, to, photos }] } in place of a note. While the grower plants or moves, js/mapplant.js and
 *                                             js/mapmove.js give their own, with { tier: how well each bed suits, 1 to 4 (4: only a part of it
 *                                             is free), on: the bed the grower has chosen, laid: [{ bed, p, r }] drawn as if they stood there, gone: the
 *                                             plantings that are lifted off their beds }
 *   say.opened(garden, day, ask, front)       { spec, key } of the garden opened (js/mapopen.js); say.rows(garden): the same as rows on one scale
 *   say.headline(garden, day)                 what is said beside an opened garden's name
 *   say.card(id, day, planting)               what a bed's card says; say.crateCard(crop, day): the same for a crop's crates
 *   say.onFarm(day)                           every crop with its varieties and how many beds each stands in; say.spot(crop, variety, day): one of them
 *   say.name(garden, day, ask)                [the count beside a garden's name, a shorter one]
 *   say.sample(day)                           up to three beds that show the questions best; say.sampled(beds, day, ask, sheet): the spec that lays them out in one small garden
 *   say.pointed(id, day, ask)                 what is said of a bed under the pointer: { number, name, rest }
 *   say.kin(id, day)                          the other beds the same variety stands in
 *   say.marks(day)                            every bed's state in a word, to tell which changed between two days
 *   say.open(day), say.week(day)              how many beds are open; how many have something to do in the seven days from it
 *   say.planted                               for each day of the year, how many beds are planted
 *   say.fullest, say.season                   the fullest day; the first and last day of the growing season
 *   say.photos()                              the varieties whose pictures the Map can need; say.towers: does a tower garden stand on it?
 *   say.together(garden, day)                 the towers that stand together when their garden is opened: lists of their ids, the first to be picked first
 *   say.work(ms)                              reads ahead; true once nothing is left (js/bedyear.js)
 *
 * A day is counted from January 1 of the plan's year, which is 0. `ask` is one of QUESTIONS.
 */
(function (root) {
  'use strict';
  const E = root.LRFEngine, UI = root.LRFUI, BedYear = root.LRFBedYear;
  /** The questions: [the key, its name, what it asks]. Water, Fertility and Health answer for today alone (js/mapcare.js); The Year moves the day, on a foot and in colors of its own (js/mapyear.js). */
  const QUESTIONS = [['name', 'Variety', 'What is in it'], ['date', 'Next date', 'When picking starts, or ends'], ['next', 'What follows', 'The next crop and its day, or open'],
    ['money', 'Projected revenue', 'Dollars a bed foot'], ['use', 'In use', 'Share of the season'],
    ['water', 'Water', 'How full each bed is today'], ['fertility', 'Fertility', 'The season’s nitrogen, and who is behind'], ['health', 'Health', 'Trouble, and beds to look at today'],
    ['year', 'The Year', 'Every bed from January to December']];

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
      if (!x) known.set(p.id, x = reckon(p, r));
      return x;
    }
    function reckon(p, r) {
      const crop = eng.crop(p.cropId) || {}, variety = eng.variety(p.varietyId), bed = eng.bedOf(p.bedId), soil = eng.isSoilBed(bed), full = variety ? varietyWord(variety.name, crop.name) : '';
      const across = soil ? root.LRFBedLines.rowsAcross(eng, bed, p, r) : null, mine = across ? across.at.slice(across.from, across.from + across.count) : [];
      return { id: p.id, crop: cropWord(crop.name), full, name: (variety && variety.short) || full || cropWord(crop.name), cropId: p.cropId, varietyId: p.varietyId || '',
        rows: mine.map(v => Math.round(v * 10) / 10), free: across && across.count < across.n ? across.at.filter((_, i) => i < across.from || i >= across.from + across.count) : [],
        across: across ? across.W : 0, spread: Math.max(4.5, Math.min(16, +r.inRow || 8)), clash: null, p, r };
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
    function partsOf(b, day, front) {
      const cap = eng.capOf(b.bed), fromHead = b.level ? !b.flip : b.flip, here = on(b.id, day).crops, laid = !front || !front.laid ? [] : front.laid.filter(l => l.bed === b.id).map(l => ({ ...Y.laid(l.p, l.r, dateOf[day]), x: l.x = l.x || { ...reckon(l.p, l.r), clash: [] } }));
      return [...(front && front.gone ? here.filter(c => !front.gone.has(c.p.id)) : here), ...laid].map(c => {
        const x = c.x || planting(c.p, c.r), a = c.place && cap ? c.place.a0 / cap : 0, z = c.place && cap ? Math.min(1, c.place.a1 / cap) : 1;
        return { x, name: x.name, photos: [photoOf(x)], grown: grownStep(c.grown), pick: c.picking, next: c.next, none: c.none, f0: fromHead ? a : 1 - z, f1: fromHead ? z : 1 - a, spread: x.spread, rows: x.rows, free: x.free, across: x.across };
      }).sort((p, q) => p.f0 - q.f0);
    }
    /** One planting's part of its bed: { at: which of the bed's parts, f0, f1: where along the bed, crops: its word }. Null: it stands elsewhere, or not yet. */
    function partOf(b, day, id) {
      const all = partsOf(b, day), at = all.findIndex(p => p.x.id === id), p = all[at];
      return p ? { at, f0: p.f0, f1: p.f1, crops: cropsSaid([p.x.crop]) } : null;
    }
    /** The planting under a point of its bed (x, y from its corner, on a bed of w by h): along the bed, and where several share its length, by their rows. */
    function plantingAt(id, day, [x, y], [w, h]) {
      const level = w > h, along = level ? x / w : 1 - y / h, side = level ? y / h : x / w, all = partsOf(lay.bed(id), day);
      const off = p => Math.round(Math.max(p.f0 - along, along - p.f1, 0) * 1000) + (p.rows.length ? Math.min(...p.rows.map(a => Math.abs(a / (p.across || 42) - side))) : 1);
      const one = all.sort((p, q) => off(p) - off(q))[0];
      return one ? one.x.id : null;
    }
    const cropsOf = parts => [...new Set(parts.map(p => p.x.crop))];
    const send = ({ x, next: _, none: __, ...part }) => ({ ...part, crop: x.crop });
    const whole = parts => (parts.length === 1 ? [{ ...parts[0], f0: 0, f1: 1 }] : parts.length ? [{ ...parts[0], f0: 0, f1: 1, rows: [], photos: parts.map(p => photoOf(p.x)) }] : parts);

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
      if (ask === 'use') return { word: [percent(x.share)], more: x.share, fill: x.share };
      const per = Math.round(x.per);
      return { word: per > 0 ? [`$${per}${soil ? '/ft' : '/pot'}`, `$${per}`] : ['$0'], more: Math.sqrt(Math.min(1, Math.max(0, x.per) / figures().top.ground)) };
    }

    // ── one bed's answer to the question ──
    /** What is said where no pick is to come: a young stand or a cover crop is not picked at all this year. */
    const over = parts => (parts.length && parts.every(p => p.none) ? 'No pick' : 'Done');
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
    /** Beds that come forward, on a bed's own answer: open ground with a line round it, a bed with its job of the week, a crop as it is. */
    const forward = (id, front) => (front ? { lit: front.lit.has(id), show: front.show.has(id), ...(front.words.has(id) ? { word: front.words.get(id) } : {}), ...(front.coming.has(id) ? { coming: front.coming.get(id) } : {}),
      ...(front.tier && front.tier.has(id) ? { tier: front.tier.get(id) } : {}), ...(front.on === id ? { on: true } : {}) } : {});
    const left = (id, front) => !!front && !!front.gone && on(id, front.day).crops.some(c => front.gone.has(c.p.id));
    const flagged = (id, parts, day) => (root.LRFCard && root.LRFCard.ringed(id)) || parts.some(p => clashes(p.x, dateOf[day]));
    function bedSays(b, day, ask, front) {
      const parts = partsOf(b, day, front), state = parts.length ? 'crop' : on(b.id, day).open || left(b.id, front) || (front && front.lit.has(b.id)) ? 'open' : 'rest';
      const out = { id: b.id, q: b.q, level: b.level, number: b.number, called: b.called, state, crops: cropsSaid(cropsOf(parts)), parts: parts.map(send), clash: flagged(b.id, parts, day) };
      if (ask === 'next') out.follow = followOf(b, parts, day);
      else if (ask === 'money' || ask === 'use') Object.assign(out, figured(b, ask), { parts: whole(parts).map(send) });
      else if (root.LRFMapCare.is(ask)) Object.assign(out, root.LRFMapCare.bed(b, ask));
      else if (ask === 'date' && parts.length) {
        const n = next(parts);
        // a day alone is the first pick; the last one always says "To", or nothing where that has no room
        Object.assign(out, { word: !n ? [over(parts)] : n[0] === 'To' ? [`To ${said(n[1])}`] : [said(n[1])], parts: whole(parts).map(send) });
      }
      return out;
    }
    /** A tower as it stands on the day (js/mapcrates.js): what grows in which of its ports, and how far. turn: neighbors with the same plants are not the same picture. */
    function towerOf(b, parts) {
      const total = eng.capOf(b.bed), { sections, per } = root.LRFTowers.kindOf(total), ports = p => eng.portsOf(p.p, b.bed) || (p.r.plants < total ? Array.from({ length: Math.max(0, p.r.plants) }, (_, n) => n) : null);
      // a plant with twice the room grows half as large again: as on the Towers page
      const full = p => (p.p.ports && !['all', 'own'].includes(p.p.ports.scheme) && (ports(p) || { length: total }).length * 2 <= total ? 1.6 : 1.16);
      return { sections, per, total, turn: b.line * 3 + lay.bed(b.id).garden.beds.findIndex(t => t.id === b.id) % 3, parts: parts.map(({ x, pick, grown }) => ({ leaf: root.LRFTowerPic.leafOf(eng.crop(x.cropId), eng.variety(x.varietyId)), grown: Math.round(full(x) * (pick ? 1 : 0.52 + 0.48 * grown) * 100) / 100, at: ports(x) })) };
    }
    /** When a tower is picked, for the order of a row: now, on its day, on no day that is known, or never while it is open. */
    const dueOf = ([part]) => (!part ? Infinity : part.pick ? 0 : part.next ? +part.next.on : Number.MAX_VALUE);
    function towerSays(b, day, ask, front) {
      const parts = partsOf({ ...b, level: true }, day, front), x = parts[0], out = { id: b.id, q: b.q, line: b.line, parts: parts.map(send), tower: towerOf(b, parts), due: dueOf(parts), say: [''] };
      if (ask === 'money') {
        const v = figures().of(b.id).revenue;
        return { ...out, more: Math.sqrt(Math.max(0, v) / figures().top.towers), say: [`${UI.dollars(v)} each`, UI.dollars(v)] };
      }
      if (ask === 'use') return { ...out, more: figures().of(b.id).share, say: [percent(figures().of(b.id).share)] };
      if (ask === 'next') {
        const after = Y.after(b.id, dateOf[day]);
        return { ...out, due: after && !after.open ? +after.on : Infinity, say: after && !after.open ? [`${planting(after.crops[0].p, after.crops[0].r).name} ${said(after.on)}`, said(after.on)] : [''] };
      }
      if (!x) return out;
      const n = ask === 'date' ? next(parts) : null;
      return { ...out, say: ask === 'date' ? (n ? [`${n[0]} ${said(n[1])}`, said(n[1])] : [over(parts)]) : [x.name, x.x.crop] };
    }

    // ── crates: which crate a planting stands in is not in the plan, so a crop's crates stand together, in the order they are planted ──
    let crates = null;
    /** How many crates these plantings are: those that several flowers stand in together are counted once. */
    const cratesOf = list => root.LRFCrateJob.together(eng, list);
    function crateCrops() {
      if (crates) return crates;
      const crops = new Map();
      for (const bed of lay.gardens.filter(g => g.holds).flatMap(g => g.holds)) for (const p of eng.plantingsIn(bed.id)) {
        const r = eng.calc(p);
        if (!r || eng.neverInGround(p, r)) continue;
        const windows = eng.isCoverCrop(r.c) ? [] : eng.pickWindows(p, r), stand = eng.standKey(p), c = crops.get(p.cropId) || { cropId: p.cropId, bed: bed.id, crop: planting(p, r).crop, n: 0, plantings: [] };
        const same = stand && c.plantings.find(x => x.stand === stand);
        if (same) {   // a stand is kept as one record a season: the same crates every time
          same.through = [same.through, eng.shownThrough(p, r)].reduce((x, y) => (x > y ? x : y));
          same.from = Math.min(same.from, dayOf(eng.occupancyFrom(p, r)));
          if (windows.length) Object.assign(same, { first: Math.min(same.first, dayOf(windows[0][0])), last: Math.max(same.last === Infinity ? -Infinity : same.last, dayOf(windows[windows.length - 1][1])) });
          continue;
        }
        c.plantings.push({ p, r, stand, n: r.len, varietyId: p.varietyId, from: dayOf(eng.occupancyFrom(p, r)), first: windows.length ? dayOf(windows[0][0]) : Infinity, last: windows.length ? dayOf(windows[windows.length - 1][1]) : Infinity, through: eng.shownThrough(p, r) });
        crops.set(p.cropId, c);
      }
      for (const c of crops.values()) c.n = cratesOf(c.plantings);
      crates = [...crops.values()].sort((a, b) => a.crop.localeCompare(b.crop));
      for (const x of crates.flatMap(c => c.plantings)) x.through = x.through === Infinity ? Infinity : dayOf(x.through);
      return crates;
    }
    /** The variety with the most crates that has a picture. */
    function cratePhoto(c) {
      const n = new Map();
      for (const x of c.plantings) if (root.LRFThumbs.pic(x.varietyId)) n.set(x.varietyId, (n.get(x.varietyId) || 0) + x.n);
      return [...n].sort((a, b) => b[1] - a[1]).map(x => x[0])[0] || root.LRFThumbs.varietyOf(c.cropId);
    }
    const unpicked = (c, day) => over(c.plantings.filter(x => x.from <= day && x.through >= day).map(x => ({ none: x.first === Infinity })));
    function crateSays(c, day, ask) {
      const sum = test => cratesOf(c.plantings.filter(test)), stands = x => x.from <= day && x.through >= day, picked = x => stands(x) && x.first <= day && x.last >= day;
      const out = { id: `c${c.cropId}`, crop: c.crop, photo: cratePhoto(c), n: c.n, standing: sum(stands), picking: sum(picked), later: sum(x => x.from > day), done: sum(x => x.through < day), say: [c.crop] };
      const least = list => (list.length ? Math.min(...list) : null), coming = least(c.plantings.filter(x => x.from > day).map(x => x.from)), pick = least(c.plantings.filter(x => stands(x) && x.first > day && x.first < DAYS).map(x => x.first));
      const date = d => said(E.addDays(JAN1, d));
      if (ask === 'money') return { ...out, say: [UI.dollars(figures() && c.revenue)], more: Math.sqrt(c.revenue / c.n / figures().top.crates) };
      if (ask === 'use') {
        const { from, to } = season, share = c.plantings.reduce((n, x) => n + x.n * Math.max(0, Math.min(to, x.through + 1) - Math.max(from, x.from)), 0) / c.n / Math.max(1, to - from);
        return { ...out, say: [percent(share)], more: share, fill: share };
      }
      if (ask === 'next' && coming != null) return { ...out, say: [`Next ${date(coming)}`, date(coming)] };
      if (ask !== 'date') return out;
      const t = out.picking ? ['To', Math.max(...c.plantings.filter(picked).map(x => x.last))] : pick != null ? ['Pick', pick] : coming != null ? ['From', coming] : null;
      return { ...out, say: t ? [`${t[0]} ${date(t[1])}`, date(t[1])] : [unpicked(c, day)] };
    }

    // ── a garden ──
    const same = b => [b.care ? JSON.stringify(b.care) : '', b.lit ? '+' : '', b.show ? 's' : '', b.tier || '', b.on ? 'on' : '', (b.coming || []).join(), b.state, b.word || '', b.more ?? '', b.clash ? '!' : '', b.follow ? JSON.stringify(b.follow) : '', ...b.parts.map(p => p.photos.join('+') + p.name + p.grown + p.pick + p.f0.toFixed(2))].join('|');
    function garden(g, day, question, front) {
      const ask = front ? 'name' : question, spec = { kind: g.kind, house: g.house, below: g.below, thick: g.thick, sheet: g.sheet, beds: [], front: !!front };
      if (g.kind === 'crates') {
        spec.crops = crateCrops().map(c => crateSays(c, day, ask));
        return { spec, key: front ? 'front' : JSON.stringify(spec.crops) };
      }
      spec.beds = g.beds.map(b => ({ ...(g.kind === 'towers' ? towerSays(b, day, ask, front) : bedSays(b, day, ask, front)), ...forward(b.id, front) }));
      if (g.fold) spec.rows = true;
      if (g.kind === 'towers') spec.dated = ask === 'date' || ask === 'next';   // its day is what is asked, not how many there are
      return { spec, key: (front ? 'front' : ask) + spec.beds.map(b => same(b) + (b.say || '') + (b.tower ? JSON.stringify([b.due, b.tower.parts]) : '')).join(';') };
    }
    // ── a few of the grower's own beds, for the menu of the questions ──
    /**
     * Three beds that answer the questions in different words: other crops, one that is picked and one that still grows, one followed by a crop and one
     * by open ground, other money and another share of the season. Out of one garden where one has three, so that they are beds the grower knows side by side.
     */
    function sample(day) {
      const all = beds.flatMap(b => {
        const parts = partsOf(b, day);
        if (parts.length !== 1) return [];
        const [part] = parts, after = Y.after(b.id, dateOf[day]), quarter = ask => Math.round(figured(b, ask).more * 4);
        return [{ b, photo: !!root.LRFThumbs.pic(part.photos[0]), said: [part.name, `pick ${part.pick}`, after ? `then ${!!after.open}` : '', `money ${quarter('money')}`, `use ${quarter('use')}`].filter(Boolean) }];
      });
      const picked = list => {
        const out = [], had = new Set(), worth = x => (x.photo ? 2 : 0) + x.said.filter(w => !had.has(w)).length;
        let sum = 0;
        for (let left = list; left.length && out.length < 3; left = left.filter(x => !out.includes(x))) {
          const best = left.reduce((a, x) => (worth(x) > worth(a) ? x : a));
          sum += worth(best);
          out.push(best);
          best.said.forEach(w => had.add(w));
        }
        return { sum, beds: list.filter(x => out.includes(x)).map(x => x.b) };
      };
      const each = lay.gardens.map(g => picked(all.filter(x => lay.bed(x.b.id).garden === g))).filter(x => x.beds.length === 3);
      return (each.length ? each.reduce((a, x) => (x.sum > a.sum ? x : a)) : picked(all)).beds;
    }
    /** Those beds as rows of one small garden, sheet its box, read from the left as a level garden is; without their numbers and flags. */
    function sampled(list, day, ask, sheet) {
      const edge = sheet[3] / 15, gap = edge * 0.75, thick = (sheet[3] - 2 * edge - (list.length - 1) * gap) / list.length;
      const level = list.map((b, i) => ({ ...b, level: true, flip: false, number: '', q: [sheet[0] + edge, sheet[1] + edge + i * (thick + gap), sheet[2] - 2 * edge, thick] }));
      const { spec } = garden({ kind: 'beds', beds: level, thick, sheet }, day, ask, null);
      for (const b of spec.beds) b.clash = false;
      return { ...spec, lift: true };
    }
    const openIn = (list, day) => list.filter(b => !on(b.id, day).crops.length && on(b.id, day).open).length;
    /** Where nothing can go in on a day (winter), the first day after it that something can, as said; '' where there is none. */
    const firsts = new Map();
    function openFrom(day) {
      if (!firsts.has(day)) {
        let d = day + 1;
        while (d < DAYS && !openIn(beds, d)) d++;
        firsts.set(day, d < DAYS ? said(dateOf[d]) : '');
      }
      return firsts.get(day);
    }
    function name(g, day, ask) {
      if (root.LRFMapCare.is(ask)) return root.LRFMapCare.name(g, ask);
      if (root.LRFMapYear.is(ask)) return root.LRFMapYear.name(g, day);
      if (ask === 'money') {
        const v = g.kind === 'crates' ? crateCrops().reduce((n, c) => n + (figures() && c.revenue), 0) : g.beds.reduce((n, b) => n + figures().of(b.id).revenue, 0);
        return [UI.dollars(v), v ? `$${(v / 1000).toFixed(1)}k` : '$0'];
      }
      if (g.kind !== 'beds' || ask === 'next') return [];
      if (ask === 'use') {
        const feet = g.beds.reduce((n, b) => n + figures().of(b.id).cap, 0);
        return feet ? [percent(g.beds.reduce((n, b) => n + figures().of(b.id).share * figures().of(b.id).cap, 0) / feet)] : [];
      }
      const n = openIn(g.beds, day);
      return n ? [n === g.beds.length ? 'All open' : `${n} open`] : [];
    }

    // ── the beds that come forward: this week, open ground, a crop looked for ──
    const none = () => ({ lit: new Set(), show: new Set(), words: new Map(), coming: new Map() });
    /** The next date of a bed, as a number: its last pick while it is picked, its first before that, the end of open ground. NaN for none. */
    function dueOn(id, day) {
      const parts = partsOf(lay.bed(id), day), picking = parts.filter(p => p.pick && p.next), waiting = parts.filter(p => p.next), { open } = on(id, day);
      if (!parts.length) return open ? +open.to : NaN;
      return picking.length ? Math.max(...picking.map(p => p.next.on)) : waiting.length ? Math.min(...waiting.map(p => p.next.on)) : NaN;
    }
    /** The same as short as it can be said: "to Nov 1" while it is picked, "Aug 4" before that, "to Sep 4" for open ground. */
    function due(id, day) {
      const parts = partsOf(lay.bed(id), day), { open } = on(id, day), next = dueOn(id, day);
      if (!parts.length) return open ? lower(openTo(open, id)).replace('until', 'to') : '';
      return Number.isNaN(next) ? '' : `${parts.some(p => p.pick && p.next) ? 'to ' : ''}${said(new Date(next))}`;
    }
    const count = (n, word) => `${n.toLocaleString('en-US')} ${word}${n === 1 ? '' : 's'}`;
    function inFront(kind, day, sought) {
      const out = { ...none(), kind };
      if (kind === 'open') {
        for (const b of beds) if (!on(b.id, day).crops.length && on(b.id, day).open) out.lit.add(b.id);
        const feet = beds.filter(b => out.lit.has(b.id) && eng.isSoilBed(b.bed)).reduce((n, b) => n + eng.capOf(b.bed), 0);
        out.rows = lay.rooms.filter(g => g.kind === 'beds').flatMap(g => {
          const open = g.beds.filter(b => out.lit.has(b.id));
          if (!open.length) return [];
          const first = open.reduce((a, b) => (dayOf(on(b.id, day).open.to) < dayOf(on(a.id, day).open.to) ? b : a));
          return [{ garden: g.id, name: g.name, detail: count(open.length, 'bed'), quiet: lower(openTo(on(first.id, day).open, first.id)).replace('until', 'to') }];
        });
        const from = out.lit.size ? '' : openFrom(day);
        return { ...out, title: 'Open ground', note: from ? `None yet: the first from ${from}` : `${count(out.lit.size, 'bed')}${feet ? `, ${Math.round(feet).toLocaleString('en-US')} ft` : ''}` };
      }
      if (kind === 'run') {
        const all = sought.filter(s => lay.bed(s.bed.id)), x = planting(sought[0].p, sought[0].r);
        for (const { bed, p, r } of all) {
          const d = said(eng.occupancyFrom(p, r));
          out.lit.add(bed.id);
          if (!out.words.has(bed.id)) out.words.set(bed.id, [`Plant ${d}`, d]);
        }
        out.rows = all.map(({ bed, p, r }) => ({ bed: bed.id, name: where(bed.id), quiet: 'Plant ', word: said(eng.occupancyFrom(p, r)) }));
        return { ...out, title: [x.full, x.crop].filter(Boolean).join(' '), note: `${count(sought.length, 'planting')} being planned in Successions, none added yet` };
      }
      if (kind === 'crop') {
        for (const id of sought.now) out.show.add(id);
        out.rows = sought.now.map(id => ({ bed: id, name: where(id), quiet: due(id, day) }));
        return { ...out, title: sought.name, note: sought.note };
      }
      const week = beds.map(b => ({ b, w: Y.week(b.id, dateOf[day]) })).filter(x => x.w), only = week.some(x => x.w.what === sought) ? sought : '', rows = [];
      for (const { b, w } of week) {
        const d = said(w.on), x = planting(w.p, w.r);
        rows.push({ what: w.what, at: +w.on, bed: b.id, planting: w.p.id, photo: { varietyId: photoOf(x), cropId: x.cropId, color: eng.cropColor(w.r.c), label: x.full || x.crop }, name: x.name, detail: where(b.id), quiet: { first: 'Pick ', last: 'Last pick ', in: 'Plant ' }[w.what], word: d });
        if (only && w.what !== only) continue;
        out.show.add(b.id);
        out.words.set(b.id, w.what === 'first' ? [`Pick ${d}`, d] : w.what === 'last' ? [`Last pick ${d}`, `Last ${d}`] : [`${x.crop}, ${d}`, `Plant ${d}`, x.crop]);
        if (w.what === 'in') out.coming.set(b.id, [photoOf(x)]);
      }
      out.rows = rows.sort((p, q) => p.at - q.at);
      const jobs = ['first', 'last', 'in'].flatMap(what => {
        const mine = rows.filter(r => r.what === what), photos = new Map(mine.map(r => [r.photo.varietyId || r.photo.label, r.photo]));
        return mine.length ? [{ what, count: mine.length, from: mine[0].word, to: mine[mine.length - 1].word, photos: [...photos.values()] }] : [];
      });
      return { ...out, title: `${said(dateOf[day])} to ${said(E.addDays(dateOf[day], 6))}`, jobs, only };
    }
    /** Every planting of a bed, a tower or a crate with its days, counted from January 1. */
    function standsIn(id) {
      return eng.plantingsIn(id).flatMap(p => {
        const r = eng.calc(p);
        if (!r || eng.neverInGround(p, r)) return [];
        const windows = eng.pickWindows(p, r), through = eng.shownThrough(p, r);
        return [{ bed: id, x: planting(p, r), from: dayOf(eng.occupancyFrom(p, r)), through: through === Infinity ? Infinity : dayOf(through), first: windows.length ? dayOf(windows[0][0]) : Infinity, last: windows.length ? dayOf(windows[windows.length - 1][1]) : Infinity }];
      });
    }
    let stands = null;
    const standing = () => (stands = stands || beds.flatMap(b => standsIn(b.id)));
    /** What stands on the farm, by crop, the most beds first; then what is still to come, and what is done. */
    function onFarm(day) {
      const crops = new Map(), entry = (map, key, name, x) => {
        if (!map.has(key)) map.set(key, { name, crop: x.crop, photo: photoOf(x), color: eng.cropColor(x.r.c), now: new Set(), later: new Set(), varieties: new Map() });
        return map.get(key);
      };
      for (const s of standing()) {
        const crop = entry(crops, s.x.crop, s.x.crop, s.x), both = [crop, ...(s.x.full ? [entry(crop.varieties, s.x.full, s.x.full, s.x)] : [])], now = s.from <= day && s.through >= day;
        for (const o of both) {
          if (now) {
            o.now.add(s.bed);
            if (root.LRFThumbs.pic(photoOf(s.x))) o.photo = photoOf(s.x);
          } else if (s.from > day) o.later.add(s.bed);
        }
      }
      return [...crops.values()].sort((a, b) => b.now.size - a.now.size || a.name.localeCompare(b.name));
    }
    /** The beds a crop or a variety stands in. later: the first day it does, where it doesn't yet; null: it is done for the year. */
    function spot(crop, variety, day) {
      const all = standing().filter(s => s.x.crop === crop && (!variety || s.x.full === variety)), here = all.filter(s => s.from <= day && s.through >= day), to = all.filter(s => s.from > day && s.from < DAYS), now = new Set(here.map(s => s.bed));
      const picking = here.some(s => s.first <= day && s.last >= day), first = Math.min(...here.filter(s => s.first > day).map(s => s.first)), kinds = new Set(here.map(s => s.x.full).filter(Boolean)).size, more = new Set(to.map(s => s.bed)).size;
      return { crop, variety, name: variety || crop, now: [...now], later: to.length ? Math.min(...to.map(s => s.from)) : null,
        note: [count(now.size, 'bed'), kinds > 1 ? `${kinds} varieties` : '', picking ? 'picking now' : first < DAYS ? `first pick ${said(dateOf[first])}` : '', more ? `${more} more to plant` : ''].filter(Boolean).join(', ') };
    }

    // ── a garden opened ──
    const until = ({ next: n, none }) => (!n ? over([{ none }]) : n.what === 'last' ? `Until ${said(n.on)}` : `Pick ${said(n.on)}`);
    const lower = w => w.charAt(0).toLowerCase() + w.slice(1);
    /** Ground that stays open to the end of what can still go in there needs no day: in a field that is the day outdoor planting ends. */
    const closing = id => (eng.envOf(eng.bedOf(id)) === 'field' ? Math.min(season.to, season.closes) : season.to);
    const openTo = (o, id) => (dayOf(o.to) >= closing(id) ? 'All season' : `Until ${said(o.to)}`);
    /** When most of a garden comes free on one same day, that is said once, for the garden. */
    function restOf(g, day) {
      if (g.kind !== 'beds') return null;
      const days = new Map(), busy = g.beds.filter(b => on(b.id, day).crops.length);
      for (const b of busy) {
        const after = Y.after(b.id, dateOf[day]);
        if (after && after.open) days.set(said(after.on), (days.get(said(after.on)) || 0) + 1);
      }
      const [most] = [...days].sort((a, b) => b[1] - a[1]);
      return most && most[1] > 1 && most[1] >= busy.length * 0.6 ? { day: most[0], all: most[1] === busy.length } : null;
    }
    function headline(g, day) {
      if (g.kind === 'towers') return count(g.beds.length, 'tower');
      if (g.kind === 'crates') {
        const all = crateCrops().flatMap(c => c.plantings).filter(x => x.from <= day && x.through >= day);
        return `${cratesOf(all)} of ${count(g.holds.reduce((n, b) => n + (+b.count || 0), 0), 'crate')} planted`;
      }
      const n = openIn(g.beds, day), rest = restOf(g, day);
      if (n) return n === g.beds.length ? 'All open' : `${n} open${rest ? `, ${rest.all ? 'the rest' : 'most of the rest'} from ${rest.day}` : ''}`;
      return rest ? `${rest.all ? 'Open' : 'Most open'} from ${rest.day}` : '';
    }
    function openedBed(b, day, ask, rest, front) {
      const parts = partsOf(b, day, front), open = on(b.id, day).open, says = bedSays(b, day, 'name', front), reason = front && front.words.has(b.id) && (front.tier || front.speaks) ? front.words.get(b.id) : null, after = Y.after(b.id, dateOf[day]), figure = ask === 'money' || ask === 'use' ? figured(b, ask) : null;
      const days = [...new Set(parts.map(until))], full = [...new Set(parts.map(p => p.x.full).filter(Boolean))], picking = parts.some(p => p.pick);
      const then = !after || front || (after.open && rest && rest.day === said(after.on)) ? null
        : after.open ? ['Then open', said(after.on)] : [`Then ${lower(both([...new Set(after.crops.map(c => planting(c.p, c.r).crop))]))}`, said(after.on)];
      return { ...says, q: null, crops: null, parts: parts.map(p => ({ ...send(p), full: p.x.full, when: until(p) })), more: figure ? figure.more : null, fill: figure ? figure.fill : null,
        crop: front && front.heads && front.heads.has(b.id) ? front.heads.get(b.id) : parts.length ? cropsSaid(cropsOf(parts))[0] : says.state === 'open' ? 'Open' : 'Resting', varieties: !parts.length ? [] : full.length ? full : b.called ? [b.called] : [],
        when: reason ? reason[reason.length - 1] : figure ? figure.word[0] : parts.length ? (days.length === 1 ? days[0] : picking ? 'Picking now' : `Pick ${said(new Date(Math.min(...parts.filter(p => p.next).map(p => p.next.on))))}`) : open ? openTo(open, b.id) : '',
        hot: (picking && !figure && !front) || !!reason, then: parts.length ? then : null, ...forward(b.id, front) };
    }
    function openedTower(b, day, ask, front) {
      const { say, ...t } = towerSays(b, day, ask, front);
      return { ...t, q: null, when: ask === 'money' || ask === 'use' ? say[0] : towerWhen(b, day, front), ...forward(b.id, front) };
    }
    /** What towers that are picked on the same day say together under them. */
    function towerWhen(b, day, front) {
      const [part] = partsOf({ ...b, level: true }, day, front);
      return !part ? 'Open' : part.pick ? 'Picking Now' : part.next ? `Pick ${said(part.next.on)}` : part.x.name;
    }
    /** The towers that stand together when their garden is opened, the first to be picked first: lists of their ids. */
    function together(g, day) {
      const groups = new Map();
      for (const b of g.beds) {
        const when = towerWhen(b, day), o = groups.get(when) || { due: dueOf(partsOf({ ...b, level: true }, day)), ids: [] };
        o.ids.push(b.id);
        groups.set(when, o);
      }
      return [...groups.values()].sort((a, b) => (a.due === b.due ? 0 : a.due - b.due)).map(o => o.ids);
    }
    function openedCrates(c, day, ask) {
      const out = crateSays(c, day, ask), next = test => {
        const days = c.plantings.filter(test);
        return days.length ? days : null;
      };
      const date = d => said(E.addDays(JAN1, d)), stand = x => x.from <= day && x.through >= day, coming = next(x => x.from > day), picked = next(x => stand(x) && x.first <= day && x.last >= day), pick = next(x => stand(x) && x.first > day && x.first < DAYS);
      const more = coming ? `More from ${date(Math.min(...coming.map(x => x.from)))}` : '', first = pick ? date(Math.min(...pick.map(x => x.first))) : '';
      const lines = ask === 'money' ? [UI.dollars(c.revenue), `${UI.dollars(c.revenue / c.n)} a crate`] : ask === 'use' ? [out.say[0], ''] : picked ? [`Picking, to ${date(Math.max(...picked.map(x => x.last)))}`, first ? `Then pick ${first}` : more]
        : first ? [`Pick ${first}`, more] : coming ? [`From ${date(Math.min(...coming.map(x => x.from)))}`, ''] : [unpicked(c, day), ''];
      return { ...out, sub: count(c.n, 'crate'), lines, hot: !!picked && ask !== 'money' && ask !== 'use' };
    }
    function opened(g, day, question, front) {
      const ask = front ? 'name' : question, spec = { kind: g.kind, house: g.house, front: !!front, beds: [] };
      if (g.kind === 'crates') spec.rows = crateCrops().map(c => openedCrates(c, day, ask));
      else {
        const rest = restOf(g, day);
        spec.beds = g.beds.map(b => (g.kind === 'towers' ? openedTower(b, day, ask, front) : openedBed(b, day, ask, rest, front)));
      }
      return { spec, key: JSON.stringify(spec) };
    }
    /** Do some of its beds hold several crops end to end, at any time of the year? */
    const beside = g => g.kind === 'beds' && standing().some(s => g.beds.some(b => b.id === s.bed) && ((eng.footprint(s.x.p, s.x.r) || {}).a0 || 0) > 0.01);

    // ── a garden as rows: every bed's year on one scale ──
    const SCALE = 90;   // April 1, where the scale begins
    function stepsOf(id) {
      return Y.year(id).map(s => {
        const from = dayOf(s.from), to = s.to === Infinity ? DAYS : Math.min(DAYS, dayOf(s.to));
        if (s.open) {
          const early = from <= Math.max(season.from, SCALE) + 1, late = to >= closing(id);
          const words = early && late ? 'Open all season' : early ? `Open to ${said(s.to)}` : late ? `Open from ${said(s.from)}` : `Open ${said(s.from)} to ${said(s.to)}`;
          return { open: true, from, to, said: [words, early ? 'Open' : said(s.from)] };
        }
        const xs = s.crops.map(c => planting(c.p, c.r)), kinds = [...new Set(xs.map(x => x.full).filter(Boolean))], crop = both([...new Set(xs.map(x => x.crop))]), first = Math.min(...s.crops.flatMap(c => eng.pickWindows(c.p, c.r).slice(0, 1).map(w => dayOf(w[0]))));
        return { open: false, from, to, first: first === Infinity ? null : first, photos: [...new Set(xs.map(photoOf))], said: [kinds.length === 1 ? `${crop}, ${kinds[0]}` : kinds.length ? `${crop}, ${kinds.length} varieties` : crop, xs[0].name, xs[0].crop] };
      }).filter(s => s.to >= SCALE);
    }
    /** What stood in a bed before that day, in the plan's year: the plantings of its last crop there. */
    function stood(id, day) {
      const gone = Y.year(id).filter(s => !s.open && s.to !== Infinity && dayOf(s.to) < day && dayOf(s.to) >= 0).pop();
      return gone ? gone.crops.map(c => planting(c.p, c.r)) : null;
    }
    /** A bed by its whole name: "Front Field North 10". */
    const where = id => {
      const b = lay.bed(id);
      return b.garden.kind === 'towers' ? `${b.garden.name}, tower ${b.bed.bed}` : b.number ? UI.bedSaid(`${b.garden.name} · ${b.number}`) : b.called && b.called !== b.garden.name ? `${b.garden.name}, ${b.called}` : b.garden.name;
    };
    const byNumber = new Intl.Collator('en', { numeric: true }).compare;
    function rows(g) {
      const spec = { kind: 'rows', house: g.house, rows: [] };
      if (g.kind === 'towers') {
        const groups = new Map();   // towers planted on the same days are one row
        for (const b of g.beds) {
          const steps = stepsOf(b.id), key = b.line + JSON.stringify(steps), had = groups.get(key);
          if (had) had.n += 1;
          else groups.set(key, { id: b.id, line: b.line, n: 1, steps });
        }
        spec.rows = [...groups.values()].map(r => ({ id: r.id, steps: r.steps, label: `Row ${r.line + 1}, ${count(r.n, 'tower')}` }));
      } else spec.rows = g.beds.slice().sort((a, b) => byNumber(String(a.bed.bed), String(b.bed.bed))).map(b => ({ id: b.id, label: b.number || b.called, steps: stepsOf(b.id) }));
      return { spec, key: JSON.stringify(spec.rows) };
    }
    const months = Array.from({ length: 9 }, (_, i) => [dayOf(new Date(YEAR, 3 + i, 1)), 3 + i]);

    // ── a bed's card ──
    const placeOf = b => (b.garden.kind === 'towers' ? `tower ${b.bed.bed}` : b.number ? `bed ${b.number}` : b.garden.name), longPlace = b => (b.number ? `${b.garden.name} bed ${b.number}` : b.garden.name);
    const SEASON = 'This season', BRIEF = { 'For your own use': 'Own use', 'No price set': 'No price' };   // on the card of one crop three figures stand side by side
    /** Its projected revenue as the forecast has it; where it earns nothing, why. */
    function earns(b) {
      if (root.LRFApp?.crew) return null;   // no money on a helper's phone, not even at the prices the planner comes with
      const x = figures().of(b.id);
      if (x.revenue > 0) return [SEASON, UI.dollars(x.revenue)];
      if (x.grown === 'personal') return [SEASON, 'For your own use'];
      return x.unpriced && x.unpriced.length ? [SEASON, 'No price set'] : null;
    }
    function card(id, day, wanted) {
      const b = lay.bed(id), here = on(id, day).crops;
      if (!here.length) return null;
      const parts = partsOf(b, day), x = parts[0].x, after = Y.after(id, dateOf[day]), date = d => said(E.addDays(JAN1, d)), place = placeOf(b), earned = b.garden.kind === 'towers' ? null : earns(b), total = earned && earned[1];
      const then = after && !after.open ? both([...new Set(after.crops.map(c => planting(c.p, c.r).crop))]) : '', photo = p => ({ varietyId: p.x.varietyId, cropId: p.x.cropId, color: eng.cropColor(p.x.r.c), label: p.x.full || p.x.crop });
      const old = x.p.established === true, planted = said(eng.occupancyFrom(x.p, x.r));
      if (parts.length > 1) {
        const together = new Set(parts.map(p => +eng.occupancyFrom(p.x.p, p.x.r))).size === 1, across = parts.filter(p => Math.abs(p.f0 - parts[0].f0) < 0.01).reduce((n, p) => n + p.rows.length, 0), varieties = new Set(parts.map(p => p.x.full || p.x.id)).size;
        return { id, planting: (parts.find(p => p.x.id === wanted) || parts[0]).x.id, date: dateOf[day], place, total, name: cropsSaid(cropsOf(parts))[0], sub: `${varieties === parts.length ? `${varieties} varieties` : count(parts.length, 'planting')}, ${longPlace(b)}`,
          figures: [together ? ['Planted', old ? 'In an earlier year' : planted] : null, across ? ['Rows', `${across}, plants ${UI.num(x.r.inRow, 1)} in. apart`] : null, after ? ['Then', `${then || 'Open'}, ${said(after.on)}`] : null, earned].filter(Boolean),
          several: parts.map(p => ({ id: p.x.id, name: p.x.full || p.x.crop, photo: photo(p), when: lower(until(p)), on: p.x.id === wanted })) };
      }
      const mine = standsIn(id).find(s => s.x.id === x.id), picked = mine && mine.first < Infinity;
      return { id, planting: x.id, date: dateOf[day], name: x.full || x.crop, place, total, sub: x.full ? `${x.crop}, ${longPlace(b)}` : longPlace(b), photo: photo(parts[0]),
        led: !picked ? (mine && mine.through < DAYS ? `In the bed to ${date(mine.through)}` : 'Stays in the bed') : mine.first === mine.last ? `Pick ${date(mine.first)}` : `Pick ${date(mine.first)} to ${date(mine.last)}`,
        facts: [[old ? 'Earlier' : planted, 'Planted'], earned && [BRIEF[earned[1]] || earned[1], earned[0]], after && [said(after.on), `Then ${then ? lower(then) : 'open'}`]].filter(Boolean) };
    }
    /** A crop's crates: every planting that stands there now, or the next to go in. */
    function crateCard(id, day) {
      const c = crateCrops().find(x => `c${x.cropId}` === id);
      if (!c) return null;
      figures();
      const says = openedCrates(c, day, 'name'), stand = c.plantings.filter(x => x.from <= day && x.through >= day), shown = (stand.length ? stand : c.plantings.filter(x => x.from > day)).slice().sort((a, b) => a.first - b.first || a.from - b.from), date = d => said(E.addDays(JAN1, d));
      return { id, bed: c.bed, name: c.crop, sub: `${says.sub}, ${says.standing} planted`, several: shown.map(x => {
        const p = planting(x.p, x.r);
        return { id: x.p.id, name: p.full || p.crop, photo: { varietyId: p.varietyId, cropId: p.cropId, color: eng.cropColor(x.r.c), label: p.full || p.crop },
          when: x.from > day ? `plant ${date(x.from)}` : x.first <= day && x.last >= day ? `until ${date(x.last)}` : x.first < DAYS && x.first > day ? `pick ${date(x.first)}` : x.first === Infinity ? 'no pick' : 'done' };
      }), figures: root.LRFApp?.crew ? [] : [[SEASON, UI.dollars(c.revenue)]] };
    }

    // ── a bed under the pointer ──
    /** label: the two lines of its tag beside the bed, what stands there and until when. name and rest say it in full, for a screen reader. */
    function pointed(id, day, ask) {
      const b = lay.bed(id), here = on(id, day), number = b.number;
      if (ask === 'money' || ask === 'use') {
        const [head, ...rest] = root.LRFMapLens.said(b.bed, ask === 'money' ? 'revenue' : 'use').split(' · ');
        return { number, name: head, rest: rest.join(', '), label: [head, rest.join(', ')] };
      }
      const year = root.LRFMapYear.shows() && root.LRFMapYear.pointed(id, day);
      if (year) return year;
      const care = root.LRFMapCare.is(ask) && b.garden.kind === 'beds' && root.LRFMapCare.pointed(id, ask);
      if (care) {
        const { name } = pointed(id, day, 'name');
        return { number, name, rest: care, label: [name, care] };
      }
      if (!here.crops.length) {
        const name = b.garden.kind === 'towers' || here.open ? 'Open' : 'Resting', rest = here.open ? `to ${said(here.open.to)}` : '';
        return { number, name, rest, label: [name, rest] };
      }
      const parts = partsOf({ ...b, level: true }, day), x = parts[0].x, n = next(parts), several = new Set(parts.map(p => p.x.varietyId || p.x.cropId)).size > 1;
      const when = n ? `${n[0] === 'To' ? 'until' : 'pick'} ${said(n[1])}` : over(parts) === 'Done' ? 'done for the year' : 'not picked this year', booked = parts.some(p => clashes(p.x, dateOf[day])) ? ', booked twice' : '';
      if (several) return { number, name: both(cropsOf(parts)), rest: `${[...new Set(parts.map(p => p.x.full))].filter(Boolean).join(', ')}, ${when}${booked}`, label: [both(cropsOf(parts)), `${when}${booked}`] };
      return { number, name: x.full || x.crop, rest: `${x.full ? `${x.crop}, ` : ''}${when}${booked}`, label: [x.full ? `${x.full} ${lower(x.crop)}` : x.crop, `${when}${booked}`] };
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
    const closes = E.monthDayDate(YEAR, dates.dates.lastOutdoorField);
    const season = { from: first.length ? dayOf(new Date(Math.min(...first))) : 90, to: E.validDate(frost) ? dayOf(frost) : 304, closes: E.validDate(closes) ? dayOf(closes) : 273 }, full = Y.fullest(ground);
    const isOpen = (id, day) => !on(id, day).crops.length && !!on(id, day).open;
    /** The first day of the plan's year a planting stands in its bed: the day itself where it does. */
    function dayFor(p, day) {
      const s = standsIn(p.bedId).find(x => x.x.id === p.id);
      if (!s || (s.from <= day && s.through >= day)) return day;
      return s.through < 0 || s.from >= DAYS ? null : Math.max(0, s.from);
    }
    return { garden, towers: lay.gardens.some(g => g.kind === 'towers'), sample, sampled, isOpen, stood, where, due, dueOn, planting, dayFor, cropsOn: (id, day) => on(id, day).crops.map(c => c.p), stepsOf, inFront, onFarm, spot, opened, together, beside, rows, months, headline, card, crateCard, crates: crateCrops, crateRows: () => crateCrops().map(c => ({ id: `c${c.cropId}`, n: c.n })), crateBedOf: id => (crateCrops().find(c => `c${c.cropId}` === id) || {}).bed, name, pointed, kin, marks, planted, season, fullest: full ? dayOf(full.on) : null, days: DAYS, beds, dateOf, dayOf, said, next,
      open: day => openIn(beds, day), openFrom, week: day => ground.filter(b => Y.week(b.id, dateOf[day])).length, work: ms => Y.work(ms),
      total: () => UI.dollars(figures().total), use: () => percent(figures().use), figured, partsOf, partOf, plantingAt, followOf,
      photos: () => [...new Set([...beds, ...lay.gardens.flatMap(g => [...g.beds, ...(g.holds || [])])].flatMap(b => eng.plantingsIn(b.id)).map(p => p.varietyId || root.LRFThumbs.varietyOf(p.cropId)))].filter(Boolean) };
  }

  /** The gardens where at least half the beds hold several crops end to end some time in the year: the Map sets those beds wider apart, for their names. */
  function several(eng, shows) {
    const parted = b => eng.isSoilBed(b) && eng.plantingsIn(b.id).some(p => {
      const r = eng.calc(p), at = r && eng.footprint(p, r);
      return !!at && at.a0 > 0.01;
    });
    return eng.plan.gardens.filter(g => g.active !== false && shows.garden(g)).filter(g => {
      const beds = eng.plan.beds.filter(b => b.gardenId === g.id && b.active !== false && eng.isSoilBed(b));
      return beds.length > 0 && beds.filter(parted).length * 2 >= beds.length;
    }).map(g => g.id);
  }

  let last = null;
  /** The reader for an engine as it stands with these beds: kept until either changes. */
  function of(eng, lay) {
    if (!last || last.eng !== eng || last.lay !== lay) last = { eng, lay, reader: read(eng, lay) };
    return last.reader;
  }
  root.LRFMapSay = { of, several, QUESTIONS, cropWord, varietyWord, plural };
})(window);
