/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* The Crates page (DESIGN.md, "Crates"): the crates of a group that are planted on one day, drawn from above under their net with every plant where it
 * stands, how many plants go in a square, and how several flowers share the same crates. A change waits on the page until its one green key puts
 * it in the plan, as one step.
 *
 * js/cratejob.js says which plantings stand together and what a change does to the plan, js/cratepic.js draws the crates; the windows are those of
 * js/towersheets.js. On a phone the sets, one set and one crate take turns; how far a set is planted is kept on that phone until it is recorded.
 *
 *   LRFCratesPage.open({ day, gardens })     the crates planted on a day ('2027-03-01'), in the first of these gardens that has any
 *   LRFCratesPage.has(gardens)               has one of them crates a net can lie over
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, E = root.LRFEngine, P = root.LRFParts, Job = root.LRFCrateJob, Pic = root.LRFCratePic, Net = root.LRFNet, Sheets = root.LRFTowerSheets;
  const { $, h, s, add, clear, num, day: said, toast } = root.LRFUI;
  const PLANTED = 'lrf-next:crates-planted', SHOWN = 3, STRIP = 12;   // crates drawn large at once; the most the small row under them can show
  const ui = { bed: '', day: '', set: '', draft: null, from: 0, screen: 'list', paused: false };   // draft: the set as the grower has it now, none while the plan's own stands. from: the first crate drawn. screen, paused: what a phone shows
  let m = null, bareOf = null;
  const phone = () => P.onPhone(), here = () => App.state.view === 'crates' && App.state.ready;
  const plural = (n, one, many = `${one}s`) => `${num(n)} ${n === 1 ? one : many}`;
  const dayOf = iso => said(E.s2d(iso));
  const bedName = bed => String(bed.bed || m.eng.gardenOf(bed).name || 'Crates');

  // ── the job ──
  function faceOf(f) {
    const eng = App.state.engine, crop = eng.crop(f.cropId), v = eng.variety(f.varietyId), Say = root.LRFMapSay, word = Say.cropWord(crop.name);
    const own = v && (v.short || Say.varietyWord(v.name, crop.name));
    return { name: own || word, crop: word, leaf: Pic.leafOf(crop), photo: { varietyId: f.varietyId, cropId: f.cropId, color: eng.cropColor(crop), label: v ? v.name : crop.name } };
  }
  /** What a flower is called in this set: its crop, and its variety where the set has the crop twice. */
  function namesOf(flowers) {
    const faces = flowers.map(faceOf), many = new Map();
    for (const f of faces) many.set(f.crop, (many.get(f.crop) || 0) + 1);
    return faces.map(f => ({ ...f, short: many.get(f.crop) > 1 ? f.name : f.crop }));
  }
  const sign = set => JSON.stringify(set ? [set.n, set.how, set.done, set.flowers.map(f => f.p)] : null);
  function read() {
    const eng = App.state.engine, beds = Job.groupsOf(eng);
    const bed = beds.find(b => b.id === ui.bed) || beds[0] || null, days = bed ? Job.byDay(eng, bed.id) : new Map();
    ui.bed = bed ? bed.id : '';
    if (!ui.day) ui.day = nearest(days);
    const sets = Job.sets(eng, days.get(ui.day));
    const was = ui.draft ? sets.find(x => x.id === ui.draft.id) || null : sets.find(x => x.id === ui.set) || sets[0] || null;
    // the change was made on crates that are not those of the plan any more (another device, an Undo): put in now, it would take out what came since
    const old = ui.draft && ui.draft.flowers.some(f => f.p && JSON.stringify(eng.planting(f.p.id)) !== JSON.stringify(f.p));   // one that moves in was the plan's too
    if (ui.draft && (old || ui.on !== sign(was))) {
      ui.draft = null;
      toast(`The crates of ${dayOf(ui.day)} were changed in the plan, so the change that waited here is gone`);
      return read();
    }
    if (!ui.draft && ui.set && (!was || was.id !== ui.set)) ui.screen = 'list';   // the set on screen is gone: a phone never goes on planting another in its place
    m = { eng, beds, bed, days, sets, was, set: ui.draft || was, ops: [], next: eng, plants: [], short: 0, refused: null };
    if (m.set && ui.draft) {
      const set = m.set = Job.sound(eng, ui.draft), key = set.flowers.map(f => f.id).join();
      if (!bareOf || bareOf.eng !== eng || bareOf.key !== key || bareOf.set !== set.id) bareOf = { eng, key, set: set.id, plan: Job.without(eng, was, set, App.engineAfter) };
      const made = Job.changes(eng, bareOf.plan, was, set, ui.day);
      Object.assign(m, { ops: made.ops, refused: made.refused, plants: made.plantings });
      if (made.ops.length) m.next = App.engineAfter(made.ops);
      m.most = made.refused ? 0 : Job.most(bareOf.plan, set, made.plantings);
      if (was && !made.ops.length && !made.refused) ui.draft = null;   // back at what the plan has
    } else if (m.set) m.plants = m.set.flowers.map(f => f.p);
    if (m.set) {
      ui.set = m.set.id;
      m.faces = namesOf(m.set.flowers);
      m.calc = m.plants.map(p => m.next.calc(p));
      m.count = m.calc.reduce((n, r) => n + (r ? r.plants : 0), 0);
      m.drawing = Job.drawing(m.next, m.set);
      ui.from = Math.max(0, Math.min(ui.from, m.set.n - shownAt()));
    }
    return m;
  }
  /** Crates drawn large at once. Those that stand abreast under one net are drawn together. */
  const shownAt = () => (m.drawing.runsOn ? SHOWN * m.drawing.wide : SHOWN);
  /** The job a page with no day opens on: the next one, or the last. */
  function nearest(days) {
    const all = [...days.keys()], today = App.today();
    return all.find(d => d >= today) || all[all.length - 1] || today;
  }
  /** The grower's change: a copy of the set, changed, which waits for the green key. */
  function change(edit) {
    const set = m.set;
    if (!ui.draft) ui.on = sign(m.was);
    ui.draft = { ...edit({ ...set, flowers: set.flowers.map(f => ({ ...f })) }) };
    draw();
  }
  const setFlower = (i, what) => change(set => ({ ...set, flowers: set.flowers.map((f, k) => (k === i ? { ...f, ...what } : f)) }));
  /** Every flower of the set in as many crates. */
  const setCrates = n => change(set => ({ ...set, n, flowers: set.flowers.map(f => ({ ...f, n })) }));
  let fresh = 0;
  /** Another flower in the crates on screen. One planned for that day in crates of its own comes with its planting. */
  function join(cropId, varietyId, p) {
    change(set => ({ ...set, how: set.how || 'middle', flowers: [...set.flowers, { id: p ? p.id : `new-${++fresh}`, p: p || null, cropId, varietyId: varietyId || '', per: null, each: 1, n: set.n }] }));
  }
  /** Crates of their own for a flower. */
  function begin(cropId, varietyId) {
    const usual = Net.perOf(m.eng.crop(cropId).netPer);
    ui.on = sign(null);
    ui.from = 0;
    ui.draft = { id: `new|${++fresh}`, bed: m.bed, n: 1, how: '', mix: '', seat: undefined, done: false, begun: false, flowers: [{ id: `new-${fresh}`, p: null, cropId, varietyId: varietyId || '', per: usual || 1, each: 1, n: 1 }] };
    if (phone()) ui.screen = 'set';
    draw();
  }
  function cancel() {
    ui.draft = null;
    if (!m.was) ui.screen = 'list';
    draw();
  }
  const listed = names => (names.length < 3 ? names.join(' and ') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`);
  const wordsOf = () => listed([...new Set(m.faces.map(f => f.short))]);
  function plant() {
    const { set, ops, count, plants } = m, was = ui.draft, words = `${plural(set.n, 'crate')}, ${dayOf(ui.day)}: ${wordsOf()}`;
    ui.draft = null;   // the plan is drawn as it is saved, before commit gives its answer
    ui.set = `${set.bed.id}|${(plants[0].net && plants[0].net.mix) || plants[0].id}`;
    if (!App.commit(words, ops, { page: true })) {
      ui.draft = was;
      draw();
      return;
    }
    toast(`${words}, ${plural(count, 'plant')}`, { label: 'Undo', run: App.undo });
  }
  /** How the crates of the group stand is a fact about the group itself: it is saved at once. */
  function stand(gapFt) {
    const words = gapFt ? `${bedName(m.bed)}: crates 2 inches apart` : `${bedName(m.bed)}: crates touching`;
    if (App.updateBeds([m.bed.id], { potLayout: { ...(m.bed.potLayout || {}), gapFt } }, words)) toast(words, { label: 'Undo', run: App.undo });
  }

  // ── the days, the groups and the sets ──
  /** Another day or group comes on screen. A change that waited belongs to the one it was made on, so the grower hears that it went. */
  function turnTo(what) {
    if (Object.keys(what).every(k => ui[k] === what[k])) return;
    if (ui.draft) toast(`The change that waited on ${dayOf(ui.day)} is gone`);
    Object.assign(ui, what, { draft: null, set: '', from: 0 });
  }
  function go(day) {
    turnTo({ day });
    ui.screen = 'list';
    draw();
  }
  const beside = by => {
    const all = [...m.days.keys()];
    return by < 0 ? all.filter(d => d < ui.day).pop() : all.find(d => d > ui.day);
  };
  const turn = (icon, words, by) => P.key('', () => go(beside(by)), { icon, look: 'white', label: words, shut: !beside(by) || !!ui.draft });
  const turns = () => [turn('left', 'The planting before', -1), turn('right', 'The next planting', 1)];
  function calendar(e) {
    const year = App.planYear();
    root.LRFCard.pickDay(e.currentTarget, { title: 'Crates planted on', value: ui.day, min: `${year}-01-01`, max: `${year}-12-31`, pick: go, says: v => {
      const n = Job.sets(m.eng, m.days.get(v)).reduce((k, x) => k + x.n, 0);
      return [h('p', h('b', root.LRFUI.dayLong(E.s2d(v))), n ? ` ${plural(n, 'crate')} planted` : ' Nothing planted in these crates')];
    } });
  }
  const title = () => h('button.np-tw-day', { type: 'button', title: 'Pick a day from the calendar', dataset: { hook: 'crates-day' }, disabled: !!ui.draft, onclick: calendar }, root.LRFUI.own(bedName(m.bed), '', `, ${dayOf(ui.day)}`));
  const groups = () => (m.beds.length > 1 ? P.segment('Which crates', m.beds.map(b => [b.id, bedName(b)]), ui.bed, bed => {
    turnTo({ bed });
    draw();
  }) : null);
  const pick = set => {
    if (ui.draft || ui.set === set.id) return;
    ui.set = set.id;
    ui.from = 0;
    draw();
  };
  const small = (f, size) => h('span.np-ct-face', { style: { width: `${size}px`, height: `${size}px` } }, root.LRFThumbs.el({ ...f.photo, size }));
  function chip(set) {
    const faces = namesOf(set.flowers), name = set.flowers.length > 1 ? listed(faces.map(f => f.short)) : faces[0].name;
    return h('button.np-tw-chip.np-ct-chip', { type: 'button', 'aria-pressed': String(set.id === ui.set), disabled: !!ui.draft && set.id !== ui.set, dataset: { hook: 'crate-set', set: set.id }, 'aria-label': `${name}, ${plural(set.n, 'crate')}`, onclick: () => pick(set) },
      faces.slice(0, 3).map(f => small(f, 40)), h('b', num(set.n)), h('span', name), set.done ? P.icon('tick') : null);
  }
  /** The sets as they would stand: the one in hand as the grower has it, without those whose flower moves in with it. */
  function standingSets() {
    if (!ui.draft) return m.sets;
    const moved = new Set(m.set.flowers.map(f => f.id)), rest = m.sets.filter(x => x === m.was || !x.flowers.every(f => moved.has(f.id)));
    return m.was ? rest.map(x => (x === m.was ? m.set : x)) : [m.set, ...rest];
  }
  const chips = () => h('div.np-ct-chips', { role: 'group', 'aria-label': `Planted on ${dayOf(ui.day)}` }, standingSets().map(chip), P.key('Add', addSet, { look: 'white', shut: !!ui.draft, hook: 'crate-add' }));
  const keys = () => (ui.draft ? [P.key('Cancel', cancel, { look: 'quiet' }), P.key(`Plant ${plural(m.set.n, 'crate')}`, plant, { look: 'go', shut: !m.ops.length || m.refused || m.set.n > m.most, hook: 'crates-plant' })] : null);
  /** A flower that moves in from crates of its own stands in as many as the others from then on: said before the green key. */
  const recounted = () => m.set.flowers.flatMap((f, i) => {
    const before = f.p && !(m.was && m.was.flowers.some(x => x.id === f.id)) ? Math.round(m.eng.calc(f.p).len) : 0, now = f.n || m.set.n;
    return before && before !== now ? [`${m.faces[i].short} goes from ${plural(before, 'crate')} to ${num(now)}`] : [];
  });
  /** A flower of another day that stands in these crates now and would not after the change. */
  const parted = () => (m.was ? Job.parted(m.eng, m.next, m.was, m.plants) : []).map(p => `${faceOf(p).name}, planted ${dayOf(p.date)}, shares these crates now and would need crates of its own`);
  /** What stands in the way of the change, or else what it does to flowers beside these. */
  function shortWords() {
    if (!ui.draft) return null;
    const free = m.most ? `Only ${plural(m.most, 'crate')} free for as long as this stands` : 'No crate is free for as long as this stands';
    const stops = m.refused ? `${faceOf(m.refused).name} can’t be planted in these crates on ${dayOf(ui.day)}` : m.set.n > m.most ? free : '', tells = stops ? '' : [...recounted(), ...parted()].join('. ');
    return stops ? h('p.np-tw-short', { role: 'status' }, stops) : tells ? h('p.np-ct-told', { role: 'status' }, tells) : null;
  }

  // ── picking a flower ──
  /** The varieties to pick from, those of this group's crates first. */
  function flowersToPick() {
    const used = new Map();
    for (const list of m.days.values()) for (const { p } of list) used.set(p.varietyId, (used.get(p.varietyId) || 0) + 1);
    return Sheets.varieties(() => true).map(x => ({ ...x, used: used.get(x.v.id) || 0 })).sort((a, b) => b.used - a.used || a.crop.name.localeCompare(b.crop.name) || a.name.localeCompare(b.name));
  }
  function addSet() {
    const all = flowersToPick();
    Sheets.find('Plant more crates', { hook: 'crate-pick' }, q => (q ? [['Your varieties', all.filter(x => Sheets.matches(x, q))]] : [['In these crates this year', all.filter(x => x.used)], ['Your other varieties', all.filter(x => !x.used)]]), x => begin(x.crop.id, x.v.id));
  }
  function addFlower() {
    const all = flowersToPick(), mine = new Set(m.set.flowers.map(f => f.id));
    // what goes in on the same day in crates of its own can move in with these
    const beside = m.sets.filter(x => x.id !== m.set.id && x.flowers.length === 1 && !x.begun).map(x => x.flowers[0]).filter(f => f.varietyId && !mine.has(f.id)).map(f => ({ ...all.find(x => x.v.id === f.varietyId), p: f.p })).filter(x => x.v);
    Sheets.find('Another flower in these crates', { hook: 'crate-join' }, q => {
      const may = list => (q ? list.filter(x => Sheets.matches(x, q)) : list);
      return [[`Planted on ${dayOf(ui.day)} already: it moves in here`, may(beside)], ['Planted new', may(all.filter(x => q || x.used))]];
    }, x => join(x.crop.id, x.v.id, x.p));
  }
  /** One flower of the set: where it stands among the others, and out of these crates again. */
  function flowerSheet(id) {
    const at = () => m.set.flowers.findIndex(f => f.id === id);
    Sheets.show(m.faces[at()].name, m.faces[at()].crop, () => {
      const i = at();
      if (i < 0 || !m.set) return null;
      const many = m.set.flowers.length > 1, r = m.calc[i], f = m.set.flowers[i];
      return [h('p', `${plural(r ? r.plants : 0, 'plant')} in ${plural(f.n || m.set.n, 'crate')}`),
        many && i && m.set.how !== 'mixed' ? P.key('Stand it in the middle', () => {
          change(set => ({ ...set, how: set.how || 'middle', flowers: [set.flowers[i], ...set.flowers.filter((_, k) => k !== i)] }));
        }, { hook: 'crate-first' }) : null,
        many ? P.key('Take it out of these crates', () => {
          Sheets.shut();
          change(set => {
            const flowers = set.flowers.filter((_, k) => k !== i);
            return { ...set, flowers, n: Math.max(...flowers.map(x => x.n || set.n)) };
          });
        }, { hook: 'crate-out' }) : null];
    }, 'crate-flower-window');
  }

  // ── the drawing ──
  const saysOf = k => `Crate ${k + 1}: ${m.faces.map((f, i) => [m.drawing.crates[k].plants.filter(p => p.flower === i).length, f.short]).filter(([n]) => n).map(([n, name]) => `${n} ${name}`).join(', ')}`;
  /** The crates as large as the card lets them be, with the number of each over it, and the whole row small under them. */
  function bench(host) {
    const d = m.drawing, n = Math.min(shownAt(), m.set.n), [across, down] = Pic.room(d, n), more = m.set.n > n, wide = host.clientWidth - 32, high = host.clientHeight - 32 - (more ? 96 : 0) - 32, RULER = 44;
    const px = Math.max(8, Math.min((wide - 2 * RULER) / across, high / down, 24)), to = ui.from + n;
    const shown = Array.from({ length: n }, (_, i) => ui.from + i), alone = !d.runsOn;
    const heads = alone ? h('div.np-ct-heads', shown.map((k, i) => h('p', { style: { left: `${(Pic.OVER + i * (d.w + d.gap)) * px}px`, width: `${d.w * px}px` } }, h('b', `Crate ${k + 1}`), h('small', plural(d.crates[k].plants.length, 'plant'))))) : h('p.np-ct-heads', h('b', `Crates ${ui.from + 1} to ${to}`), h('small', plural(shown.reduce((k, c) => k + d.crates[c].plants.length, 0), 'plant')));
    const ruler = d.crates[0].net ? h('span.np-ct-ruler', { 'aria-hidden': 'true', style: { top: `${Pic.OVER * px}px`, height: `${Net.SQUARE * px}px` } }, h('b', '6 in')) : null;
    const step = by => {
      ui.from = Math.max(0, Math.min(m.set.n - n, ui.from + by * n));
      draw();
    };
    const strip = more && m.set.n <= STRIP && alone ? 3.2 : 0;
    add(clear(host), h('div.np-ct-bench', heads, h('div.np-ct-large', ruler, Pic.draw(d, { faces: m.faces, px, from: ui.from, to, label: shown.map(saysOf).join('. ') }))),
      more ? h('div.np-ct-strip', P.key('', () => step(-1), { icon: 'left', look: 'white', label: 'The crates before', shut: ui.from === 0 }),
        strip ? h('span.np-ct-row', Pic.draw(d, { faces: m.faces, px: strip, close: true }), h('i', { style: { left: `${(Pic.OVER + ui.from * (d.w + d.gap)) * strip - 4}px`, width: `${(n * (d.w + d.gap) - d.gap) * strip + 8}px` } })) : null,
        P.key('', () => step(1), { icon: 'right', look: 'white', label: 'The next crates', shut: to >= m.set.n, hook: 'crates-next' }), h('small', `Crates ${ui.from + 1} to ${to} of ${m.set.n}`)) : null);
  }

  // ── how many, and which where ──
  const PER = [['0.5', 'Every other'], ['1', '1'], ['2', '2']];
  function flowerRow(f, i) {
    const face = m.faces[i], r = m.calc[i], shut = m.set.begun, own = f.per && !PER.some(([v]) => +v === f.per) ? [[String(f.per), String(f.per)]] : [];
    const spare = r && r.cells > r.plants ? `, ${num(r.cells)} with spares` : '', by = f.per ? '' : `. ${plural(f.each, 'plant')} a crate, counted by hand`;
    const seg = P.segment(`${face.name}: plants in a square`, [...PER, ...own], f.per ? String(f.per) : '', v => setFlower(i, { per: +v }));
    if (shut) for (const b of seg.querySelectorAll('button')) b.disabled = true;
    seg.dataset.flower = f.id;
    return h('div.np-ct-flower', h('button', { type: 'button', dataset: { hook: 'crate-flower' }, 'aria-haspopup': 'dialog', disabled: shut || m.set.flowers.length < 2, onclick: () => flowerSheet(f.id) }, small(face, 52), h('span', h('b', face.name), h('small', `${plural(r ? r.plants : 0, 'plant')}${spare}${by}`))), seg);
  }
  const HOW = { middle: 'Tall in middle', lines: 'In lines', mixed: 'Mixed' };
  function arrangements() {
    const { set } = m;
    if (set.flowers.length < 2) return null;
    const lines = Job.linesOf(m.eng, m.bed), n = Math.min(SHOWN, set.n);
    return h('div.np-ct-hows', { role: 'group', 'aria-label': 'How the flowers share the crates' }, Net.ARRANGE.filter(how => Net.arrange(how, set.flowers.length, lines)).map(how => {
      const d = Job.drawing(m.next, { ...set, n, how, flowers: set.flowers.map(f => ({ ...f, n })) }), [across] = Pic.room(d, n);
      return h('button', { type: 'button', 'aria-pressed': String(how === set.how), disabled: set.begun, dataset: { hook: 'crate-how', how }, onclick: () => change(x => ({ ...x, how })) }, Pic.draw(d, { faces: m.faces, px: 104 / across, close: true }), h('b', HOW[how]));
    }));
  }
  function standing() {
    const gap = Net.standing(m.bed.potLayout, m.set.n).gap;
    return m.set.flowers.some(f => f.per) ? h('div.np-tw-row1', h('b', 'They stand'), P.segment('How the crates stand', [['0', 'Touching'], ['2', '2 in apart'], ...(gap && gap !== 2 ? [[String(gap), `${gap} in`]] : [])], String(gap), v => stand(v === '2' ? Job.APART : v === '0' ? 0 : gap / 12))) : null;
  }
  const crates = () => h('div.np-tw-row1', h('b', 'Crates'), m.set.begun ? h('b', num(m.set.n)) : P.stepper('Crates', m.set.n, '', by => setCrates(m.set.n + by), { least: 1, most: Math.max(1, ui.draft ? m.most : Math.floor(m.eng.capOf(m.bed))), typed: { id: 'np-ct-n', set: n => setCrates(Math.max(1, Math.min(Math.floor(m.eng.capOf(m.bed)), Math.round(n || 1)))) } }));
  /** What is recorded as planted stays as it is. Where only some of the flowers are, the page says why nothing here can be changed. */
  const held = () => (m.set.done ? null : h('p', 'Some of these flowers are recorded as planted, so the crates stay as they are.'));
  const settings = () => [h('div.np-ct-flowers', m.set.flowers.map(flowerRow)), m.set.begun ? held() : P.key('Another flower', addFlower, { look: 'quiet', icon: 'plus', hook: 'crate-flower-add' })];
  const amounts = () => [arrangements(), h('div.np-ct-last', standing(), crates())];

  function nothing() {
    const near = [beside(-1), beside(1)].filter(Boolean);
    return h('div.np-tw-none', h('p', m.bed ? `Nothing goes into ${bedName(m.bed)} on ${dayOf(ui.day)}.` : 'No garden of this farm has crates.'),
      m.bed ? h('div', P.key('Plant crates', addSet, { look: 'go' }), near.map(d => P.key(`See ${dayOf(d)}`, () => go(d), {}))) : null);
  }

  /** The same crates planted once more, for the weeks that run short. */
  const more = () => (!ui.draft && m.was && root.LRFShortWeeks.jobOf(m.eng, { day: ui.day, set: m.was }) ? root.LRFShortPage.key({ day: ui.day, bed: m.bed.id, set: m.was.id }) : null);

  // ── the page on a computer ──
  function wide() {
    const head = h('header.np-head', h('h1', m.bed ? title() : 'Crates'), m.bed ? h('div.np-tw-turns', turns()) : null, m.set ? h('p.np-ct-note', `${plural(m.set.n, 'crate')}, ${plural(m.count, 'plant')}${m.set.done ? ', planted' : ''}`) : null, h('div.np-keys', groups(), keys() || more()));
    if (!m.set) return { els: [head, h('section.np-card.np-tw-stand', nothing())] };
    const card = h('section.np-card.np-ct-stand', { 'aria-label': 'The crates' });
    return { els: [head, chips(), shortWords(), h('div.np-ct-two', card, h('section.np-card.np-ct-side', { 'aria-label': 'Plants in a square' }, h('div.np-ct-scroll', h('h3', 'Plants in a square'), settings()), amounts()))], fill: () => bench(card) };
  }

  // ── a phone ──
  const kept = () => {
    try {
      return JSON.parse(localStorage.getItem(PLANTED) || '{}') || {};
    } catch {
      return {};
    }
  };
  /** The steps a set is planted in, crate after crate and flower after flower: [{ crate, flower, plants }]. */
  const steps = () => m.drawing.crates.flatMap((c, crate) => m.faces.map((_, flower) => ({ crate, flower, plants: c.plants.filter(p => p.flower === flower).length })).filter(x => x.plants));
  // a mark names what its crates were to hold, so one left on a set that was changed since says nothing
  const mark = () => `${ui.day}|${m.set.id}|${m.set.n}|${m.set.how}|${m.set.flowers.map(f => `${f.id}:${f.per || f.each}`).join()}`;
  const upTo = () => (m.set.done ? Infinity : kept()[mark()] || 0);
  function keep(n) {
    const next = Object.fromEntries(Object.entries(kept()).filter(([k]) => !k.startsWith(`${ui.day}|${m.set.id}|`)));
    if (n) next[mark()] = n;
    try {
      localStorage.setItem(PLANTED, JSON.stringify(next));
    } catch {
      /* a phone that keeps nothing still records the whole set */
    }
  }
  /** Crates are planted from two weeks before the day planned: earlier than that a press is a slip. */
  const inTime = () => !ui.draft && App.today() >= E.d2s(E.addDays(E.s2d(ui.day), -14));
  function record() {
    const items = m.set.flowers.filter(f => !(f.p.done && f.p.done.field)).map(f => ({ id: f.p.id, kind: 'field' })), words = `${plural(m.set.n, 'crate')} planted: ${wordsOf()}`;
    if (!App.recordWork(items, { date: App.today() })) return;
    keep(0);
    ui.screen = 'list';
    ui.paused = false;
    draw();
    toast(words, { label: 'Undo', run: App.undo });
  }
  const goTo = screen => {
    ui.screen = screen;
    ui.paused = false;
    draw();
  };
  const line = set => {
    const faces = namesOf(set.flowers), n = Math.min(2, set.n), d = Job.drawing(m.eng, { ...set, n, flowers: set.flowers.map(f => ({ ...f, n: Math.min(n, f.n || n) })) }), [across, down] = Pic.room(d, n);
    return h('button.np-tw-line', { type: 'button', dataset: { hook: 'crate-set', set: set.id }, onclick: () => {
      ui.set = set.id;
      ui.from = 0;
      goTo('set');
    } }, h('span.np-ct-mini', Pic.draw(d, { faces, px: Math.min(96 / across, 72 / down), close: true })), h('span', h('b', set.flowers.length > 1 ? listed(faces.map(f => f.short)) : faces[0].name), h('small', plural(set.n, 'crate'))), set.done ? P.icon('tick') : null, P.icon('right'));
  };
  function compact() {
    if (!m.bed) return { els: [P.phoneHead('Crates', { back: () => root.LRFSowView.openPage('map') }), h('section.np-card', nothing())] };
    if (m.set && (ui.draft || ui.screen === 'set')) return setPage();
    if (m.set && ui.screen === 'crate' && !m.set.done) return cratePage();
    ui.screen = 'list';
    return { els: [P.phoneHead(title(), { note: plural(m.sets.reduce((n, x) => n + x.n, 0), 'crate'), back: () => root.LRFSowView.openPage('map'), keys: turns() }), groups(),
      m.sets.length ? h('div.np-tw-list', m.sets.map(line)) : h('section.np-card', nothing()), m.sets.length ? h('div.np-tw-foot', P.key('Plant more crates', addSet, { hook: 'crate-add' })) : null] };
  }
  /** A set on a phone: its row to run a finger along, and how it is planted. */
  function setPage() {
    const row = h('div.np-ct-run', { tabindex: 0, role: 'group', 'aria-label': 'The crates of this set' }), n = upTo();
    const start = m.set.done ? P.key('Undo', () => App.takeBackWork(m.set.flowers.map(f => ({ id: f.p.id, kind: 'field' }))), { label: 'Not planted: take the record back' }) : inTime() ? P.key(n ? 'Go on planting' : 'Start planting', () => goTo('crate'), { look: 'go', hook: 'crates-start' }) : null;
    return { els: [P.phoneHead(wordsOf(), { note: `${plural(m.set.n, 'crate')}, ${plural(m.count, 'plant')}${m.set.done ? ', planted' : ''}`, back: () => (ui.draft ? cancel() : goTo('list')) }), shortWords(),
      h('div.np-tw-list', row, h('section.np-card.np-ct-side', h('h3', 'Plants in a square'), settings(), amounts()), more()), ui.draft || start ? h('div.np-tw-foot', keys() || start) : null], fill: () => {
      const d = m.drawing, shown = Math.min(m.set.n, STRIP), [, down] = Pic.room(d, shown);
      add(row, Pic.draw(d, { faces: m.faces, px: 236 / down, to: shown, label: Array.from({ length: shown }, (_, k) => saysOf(k)).join('. ') }));
    } };
  }
  /** One crate between its neighbors, as large as the phone, the flower in hand lit and what is planted drawn as young plants. */
  function cratePage() {
    const all = steps(), n = Math.min(upTo(), all.length - 1), now = all[n], last = all[n - 1], paused = ui.paused && last && last.crate !== now.crate, at = paused ? last.crate : now.crate, many = m.faces.length > 1;
    const gone = (crate, flower) => all.findIndex(x => x.crate === crate && x.flower === flower) < n, area = h('div.np-ct-area');
    const on = () => {
      if (n + 1 >= all.length) return record();
      keep(n + 1);
      ui.paused = many && all[n + 1].crate !== now.crate;
      return draw();
    };
    const back = () => {
      keep(n - 1);
      ui.paused = false;
      draw();
    };
    const fill = () => {
      const d = m.drawing, from = Math.max(0, at - (d.runsOn ? d.wide : 1)), to = Math.min(m.set.n, at + 1 + (d.runsOn ? d.wide : 1)), mine = d.runsOn ? d.l : d.w, tall = d.runsOn ? d.w : d.l, px = Math.min(area.clientWidth / (mine + 2.5), area.clientHeight / (tall + 2 * Pic.OVER));
      const pic = Pic.draw(d, { faces: m.faces, px, from, to, lit: (k, f) => !paused && k === at && f === now.flower, planted: gone, label: saysOf(at) });
      const first = d.runsOn ? d.at % d.wide : 0, skip = d.runsOn ? Math.floor((first + from) / d.wide) : from, col = (d.runsOn ? Math.floor((first + at) / d.wide) : at) - skip, line = d.runsOn ? (first + at) % d.wide : 0;
      pic.style.left = `${area.clientWidth / 2 - (Pic.OVER + col * (mine + d.gap) + mine / 2) * px}px`;
      pic.style.top = `${area.clientHeight / 2 - (Pic.OVER + line * (tall + d.gap) + tall / 2) * px}px`;
      add(area, pic);
    };
    const inCrate = all.filter(x => x.crate === at), names = many ? inCrate.map(x => `${x.plants} ${m.faces[x.flower].short}`).join(', ') : plural(inCrate[0].plants, 'plant');
    const numbers = () => h('div.np-ct-numbers', { role: 'group', 'aria-label': 'Which crate' }, m.drawing.crates.map((_, k) => {
      const done = all.filter(x => x.crate === k).every(x => gone(x.crate, x.flower));
      return h('button', { type: 'button', 'aria-label': done ? `Crate ${k + 1} is planted` : `Planted up to crate ${k + 1}`, 'aria-current': k === at ? 'step' : null, dataset: done ? { done: '' } : {}, onclick: () => {
        keep(all.findIndex(x => x.crate === k));   // the crates before it are planted, this one is next
        ui.paused = false;
        draw();
      } }, done ? P.icon('tick') : String(k + 1));
    }));
    const flowers = () => h('div.np-ct-hand', inCrate.map(x => h('span', { dataset: { now: String(x === now), ...(gone(x.crate, x.flower) ? { done: '' } : {}) } }, small(m.faces[x.flower], 40), h('b', String(x.plants)), h('small', m.faces[x.flower].short))));
    return { els: [P.phoneHead(paused ? `Crate ${at + 1} planted` : `Crate ${at + 1} of ${m.set.n}`, { note: paused || !many ? names : `${inCrate.reduce((k, x) => k + x.plants, 0)} plants. ${m.faces[now.flower].short} now`, back: () => goTo('set') }), area,
      h('div.np-tw-foot', paused || !many ? numbers() : flowers(), n ? P.key('Undo', back, { big: true }) : null, paused ? P.key(`On to crate ${now.crate + 1}`, () => {
        ui.paused = false;
        draw();
      }, { look: 'go', big: true, hook: 'crate-planted' }) : P.key(many ? `${m.faces[now.flower].short} planted` : `Crate ${at + 1} planted`, on, { look: 'go', big: true, hook: 'crate-planted' }))], fill };
  }

  // ── drawing ──
  function draw() {
    if (!here()) return;
    const host = $('cratesWrap'), back = Sheets.held(host);
    const scroll = host.querySelector('.np-tw-list, .np-ct-scroll'), top = scroll ? scroll.scrollTop : 0, run = host.querySelector('.np-ct-run, .np-ct-chips'), left = run ? run.scrollLeft : 0, was = host.dataset.screen;
    read();
    const { els, fill } = phone() ? compact() : wide();
    host.dataset.screen = phone() ? ui.screen : '';
    add(clear(host), els);
    if (fill) fill();
    const now = host.querySelector('.np-tw-list, .np-ct-scroll'), along = host.querySelector('.np-ct-run, .np-ct-chips');
    if (was === host.dataset.screen) {
      if (now) now.scrollTop = top;
      if (along) along.scrollLeft = left;
    }
    const lit = along && along.querySelector('.np-ct-chip[aria-pressed="true"]');
    if (lit && (lit.offsetLeft < along.scrollLeft || lit.offsetLeft + lit.offsetWidth > along.scrollLeft + along.clientWidth)) along.scrollLeft = lit.offsetLeft - along.clientWidth / 3;
    back();
    Sheets.again();
  }
  function init() {
    App.on('view', draw);
    App.on('plan', draw);
    App.on('phone', draw);
    let soon = 0;
    root.addEventListener('resize', () => {
      clearTimeout(soon);
      soon = setTimeout(draw, 120);
    });
  }
  const inGardens = gardens => Job.groupsOf(App.state.engine).filter(b => !gardens || gardens.includes(b.gardenId));
  const has = gardens => inGardens(gardens).length > 0;
  function open({ day = '', gardens = null, bed = '' } = {}) {
    const mine = inGardens(gardens), one = mine.find(b => b.id === bed) || mine[0];
    turnTo({ day, bed: one ? one.id : '' });
    ui.screen = 'list';
    root.LRFSowView.openPage('crates');
    if (here()) draw();
  }
  root.LRFCratesPage = { init, open, has, draw, now: () => m, change, setCrates, setFlower, join, begin, flowerSheet };
})(window);
