/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* The Towers page (DESIGN.md, "Towers"): the towers planted on one day, each drawn with what stands in it, the varieties and how many of each,
 * and the rockwool sheets their plugs are sown in. A change waits on the page until its one green key puts it in the plan, as one step.
 *
 * js/towerjob.js lays the varieties over the towers and says what that changes, js/towerpic.js draws a tower, js/towersheets.js has the page's windows.
 * On a phone the list, one tower and the ports take turns; how far a tower is planted is kept on that phone until the tower is recorded.
 *
 *   LRFTowersPage.open({ day, bed })     the job of a day ('2027-05-06'), new towers taken from `bed` on
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, E = root.LRFEngine, P = root.LRFParts, Job = root.LRFTowerJob, Pic = root.LRFTowerPic, Towers = root.LRFTowers;
  const { $, h, s, add, clear, num, day: said, toast } = root.LRFUI;
  const PLANTED = 'lrf-next:towers-planted', PITCH = 164, HALF = 38, RUN = 22, NAMES = 76, LOW = 280;   // the least room across a tower has; in centimeters half its tank and half its plants; the room for names; the least tall it is drawn
  const TONES = ['var(--np-g1)', 'var(--np-g2)', 'var(--np-g3)', 'var(--np-g4)', 'var(--np-fruit-1)', 'var(--np-fruit-10)', 'var(--np-fruit-9)', 'var(--np-fruit-5)'];
  const ui = { day: '', from: '', lots: null, screen: 'list', at: '', lot: '' };   // lots: the varieties as the grower has them now, none while the plan's own stand. screen, at, lot: what a phone shows
  let m = null, bareOf = null;
  const phone = () => P.onPhone(), here = () => App.state.view === 'towers' && App.state.ready;
  const plural = (n, one, many = `${one}s`) => `${num(n)} ${n === 1 ? one : many}`;
  const dayOf = iso => said(E.s2d(iso));
  /** Where a tower stands, short: "Row 2, 14". */
  const place = t => `${String(t.garden.onMap && t.garden.onMap.name || t.garden.name).replace(/^towers?\s+/i, '').replace(/#\s*/g, '')}, ${t.bed.bed}`;
  const sum = (list, of) => list.reduce((n, x) => n + of(x), 0);

  // ── the job ──
  /** What a lot is called, and the cut-out that stands for it. */
  function face(lot) {
    const eng = App.state.engine, crop = eng.crop(lot.cropId), v = eng.variety(lot.varietyId), Say = root.LRFMapSay;
    return { name: (v && (v.short || Say.varietyWord(v.name, crop.name))) || Say.cropWord(crop.name), crop: Say.cropWord(crop.name), leaf: Pic.leafOf(crop, v), photo: { varietyId: lot.varietyId, cropId: lot.cropId, color: eng.cropColor(crop), label: v ? v.name : crop.name } };
  }
  function read() {
    const eng = App.state.engine, days = Job.byDay(eng);
    if (!ui.day) ui.day = nearest(days);
    const job = Job.read(eng, ui.day, days);
    const stands = JSON.stringify(job.towers.map(t => [t.id, t.total, t.fixed, t.parts.map(x => [x.p.id, x.key, x.at])]));
    // the change was made on towers that are not those of the plan any more (another device, an Undo): put in now, it would take out what came since
    if (ui.lots && ui.on !== stands) {
      ui.lots = null;
      toast(`The towers of ${dayOf(ui.day)} were changed in the plan, so the change that waited here is gone`);
    }
    ui.on = stands;
    m = { eng, days, job, lots: ui.lots || job.lots, towers: job.towers, short: [], open: 0, ops: [], next: eng };
    if (ui.lots) {
      if (!bareOf || bareOf.eng !== eng || bareOf.day !== ui.day) bareOf = { eng, day: ui.day, plan: Job.without(eng, job, App.engineAfter) };
      const lots = ui.lots, laid = Job.lay(job, lots, Job.freeFor(bareOf.plan, ui.day, lots, ui.from));
      Object.assign(m, laid, { ops: Job.changes(bareOf.plan, job, laid, lots) });
      if (m.ops.length) m.next = App.engineAfter(m.ops);
      if (!m.ops.length && !m.short.length && lots.every(l => l.plants)) ui.lots = null;   // back at what the plan has
    }
    m.towers = [...m.towers.filter(t => t.parts.length < 2), ...m.towers.filter(t => t.parts.length > 1)];
    m.face = new Map(m.lots.map((l, i) => [l.key, { ...face(l), tone: TONES[i % TONES.length], lot: l }]));
    m.count = key => sum(m.towers, t => sum(t.parts.filter(x => x.key === key), x => x.plants));
    m.plants = sum(m.towers, t => sum(t.parts, x => x.plants));
    m.at = m.towers.find(t => t.id === ui.at) || null;
    return m;
  }
  /** The job a page with no day opens on: the next one, or the last. */
  function nearest(days) {
    const all = [...days.keys()], today = App.today();
    return all.find(d => d >= today) || all[all.length - 1] || today;
  }
  const wool = () => m.wool || (m.wool = Job.wool(m.next, ui.day, App.today()));
  /** The grower's change: a copy of the varieties as they stand, changed, then laid over the towers again. */
  function change(edit) {
    const lots = m.lots.map(l => ({ ...l, plants: ui.lots ? l.plants : m.count(l.key) }));
    ui.lots = edit(lots) || lots;
    draw();
  }
  const setLot = (key, what) => change(lots => lots.map(l => (l.key === key ? { ...l, ...what } : l)));
  /** How many plants one tower holds of a lot, by its scheme: what a new variety begins with. */
  const oneTower = lot => Math.max(1, Towers.countOf(lot.scheme === 'own' ? { v: 1, scheme: 'own', at: lot.at } : { v: 1, scheme: lot.scheme }, m.towers[0] ? m.towers[0].total : 44) || 1);
  function addLot(cropId, varietyId) {
    const lot = { cropId, varietyId: varietyId || '', fixed: 0, scheme: 'all', at: null };
    lot.key = Job.keyOf(lot);
    if (m.lots.some(l => l.key === lot.key)) return;
    change(lots => [...lots, { ...lot, plants: oneTower(lot) }]);
  }
  const removeLot = key => change(lots => lots.flatMap(l => (l.key !== key ? [l] : l.fixed ? [{ ...l, plants: l.fixed }] : [])));
  function cancel() {
    ui.lots = null;
    draw();
  }
  function plant() {
    const n = m.plants, towers = m.towers.length, left = m.short.reduce((k, x) => k + x.plants, 0), ops = m.ops, had = m.job.towers.length;
    const was = ui.lots;
    ui.lots = null;   // the plan is drawn as it is saved, before commit gives its answer
    if (!App.commit(n ? `${plural(towers, 'tower')}, ${dayOf(ui.day)}: ${plural(n, 'plant')}` : `${plural(had, 'tower')} cleared, ${dayOf(ui.day)}`, ops, { page: true })) {
      ui.lots = was;
      draw();
      return;
    }
    toast(n ? `${plural(n, 'plant')} in ${plural(towers, 'tower')} on ${dayOf(ui.day)}${left ? `. ${plural(left, 'plant')} found no tower` : ''}` : `Nothing in the towers on ${dayOf(ui.day)} now`, { label: 'Undo', run: App.undo });
  }
  /** Another sowing's seed sown with this job's, so that one sheet fewer is opened. */
  function saveSheet() {
    const { save } = wool(), done = App.planSowings(save.ids, save.day);
    if (done) toast(`${save.lots.map(l => face(l).name).join(' and ')} sown on ${dayOf(save.day)}, not ${dayOf(save.from)}: ${plural(save.saves, 'sheet')} saved`, { label: 'Undo', run: App.undo });
  }

  // ── the days ──
  /** Another day comes on screen. A change that waited belongs to the day it was made on, so the grower hears that it went. */
  function turnTo(day) {
    if (ui.lots && ui.day && day !== ui.day) toast(`The change that waited on ${dayOf(ui.day)} is gone`);
    if (day !== ui.day) ui.lots = null;
    ui.day = day;
  }
  function go(day) {
    turnTo(day);
    ui.at = '';
    ui.screen = 'list';
    draw();
  }
  const beside = by => {
    const all = [...m.days.keys()];
    return by < 0 ? all.filter(d => d < ui.day).pop() : all.find(d => d > ui.day);
  };
  const turn = (icon, words, by) => P.key('', () => go(beside(by)), { icon, look: 'white', label: words, shut: !beside(by) || !!ui.lots });
  function calendar(e) {
    const year = App.planYear();
    root.LRFCard.pickDay(e.currentTarget, { title: 'Towers planted on', value: ui.day, min: `${year}-01-01`, max: `${year}-12-31`, pick: go, says: v => {
      const n = (m.days.get(v) || []).length;
      return [h('p', h('b', root.LRFUI.dayLong(E.s2d(v))), n ? ` ${plural(new Set(m.days.get(v).map(x => x.bed)).size, 'tower')} planted` : ' Nothing planted in the towers')];
    } });
  }
  const tight = () => phone() && root.innerWidth < 380;   // no room for the towers beside the day: they stand under it
  const title = () => h('button.np-tw-day', { type: 'button', title: 'Pick a day from the calendar', dataset: { hook: 'towers-day' }, disabled: !!ui.lots, onclick: calendar }, `${tight() ? '' : m.towers.length ? `${plural(m.towers.length, 'tower')}, ` : 'Towers, '}${dayOf(ui.day)}`);

  // ── the varieties ──
  const chip = lot => {
    const f = m.face.get(lot.key);
    return h('button.np-tw-chip', { type: 'button', dataset: { hook: 'tower-lot', lot: lot.key }, 'aria-haspopup': 'dialog', 'aria-label': `${f.name}, ${plural(m.count(lot.key), 'plant')}: change`, onclick: () => root.LRFTowerSheets.lot(lot.key) }, Pic.leaf(f.leaf), h('b', num(m.count(lot.key))), h('span', f.name));
  };
  const chips = () => h('div.np-tw-chips', { role: 'group', 'aria-label': 'What is planted' }, m.lots.map(chip), P.key('Add', () => root.LRFTowerSheets.add(), { look: m.lots.length ? 'white' : 'go', hook: 'tower-add' }));
  const shortWords = () => (m.short.length ? h('p.np-tw-short', { role: 'status' }, `No tower is free long enough for ${m.short.map(x => `${num(x.plants)} ${m.face.get(x.key).name}`).join(', ')}`) : null);
  const keys = () => (ui.lots ? [P.key('Cancel', cancel, { look: 'quiet' }), P.key(m.plants ? `Plant ${num(m.plants)}` : 'Clear the towers', plant, { look: 'go', shut: !m.ops.length, hook: 'towers-plant' })] : null);

  // ── a tower ──
  const SHARED = ['', '', 'Shared by two', 'Shared by three', 'Shared by four'];
  function plantsOf(t, upTo = Infinity) {
    const out = new Map(), per = Towers.kindOf(t.total).per;
    for (const part of t.parts) for (const n of part.at) if (n < upTo * per) out.set(n, { leaf: m.face.get(part.key).leaf, grown: part.at.length * 2 <= t.total && part.ports && part.ports.scheme !== 'all' && part.ports.scheme !== 'own' ? 1.6 : 1.16 });
    return out;
  }
  const saysOf = t => `${place(t)}: ${t.parts.map(x => `${plural(x.plants, 'plant')} of ${m.face.get(x.key).name}`).join(', ')}`;
  /** Beside a tower, each variety's sections and its name. Names that would touch stand under each other; the line keeps its place. */
  function runs(t, where, x, words) {
    const per = Towers.kindOf(t.total).per;
    let last = -Infinity;
    return t.parts.map((part, i) => {
      const from = Math.floor(part.at[0] / per), to = Math.floor(part.at[part.at.length - 1] / per) + 1, top = where.top + from * where.step + 3, tall = (to - from) * where.step - 6, [name, note] = words(part, i), y = Math.max(top + tall / 2 - 22, last);
      last = y + 48;
      return [h('i.np-tw-run', { dataset: { new: String(!!part.fresh) }, style: { left: `${x}px`, top: `${top}px`, height: `${tall}px` } }), h('span.np-tw-name', { style: { left: `${x + 12}px`, top: `${y}px` } }, h('b', name), h('small', note))];
    });
  }
  function tower(t, high) {
    const where = Pic.scale(t.total, high), mid = HALF * where.cm;
    return h('button.np-tw', { type: 'button', dataset: { hook: 'tower', tower: t.id }, 'aria-label': saysOf(t), style: { height: `${high + 28}px` }, onclick: () => root.LRFTowerSheets.tower(t.id) },
      h('span.np-tw-pic', { style: { left: `${mid - where.mid}px` } }, Pic.draw({ total: t.total, high, plants: plantsOf(t), label: '' })),
      runs(t, where, mid + RUN * where.cm + 8, part => [m.face.get(part.key).name, plural(part.plants, 'plant')]), h('b.np-tw-where', { style: { width: `${2 * mid}px` } }, place(t), t.fixed ? P.icon('tick') : null));
  }
  /** The towers of the job: on one line while they fit, else line under line. */
  function stand(host) {
    const wide = host.clientWidth - 32, tall = host.clientHeight - 68, across = Math.max(1, Math.floor(wide / PITCH)), n = m.towers.length, one = n <= across;
    // as tall as the card, and no taller than leaves the names their room; all to one scale, so that one with more sections stands taller
    const most = Math.max(...m.towers.map(t => Pic.tall(t.total))), cm = Math.max(LOW / most, Math.min(520 / most, (one ? tall - 32 : tall / 2 - 60) / most, (wide / (one ? n : across) - NAMES - 20) / (HALF + RUN))), groups = new Map();
    for (const t of m.towers) {
      const k = Math.min(t.parts.length, 5);
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(t);
    }
    host.dataset.lines = one ? 'one' : 'many';
    add(clear(host), [...groups].map(([k, list]) => h('section.np-tw-group', { style: { flexGrow: list.length } }, h('h3', k === 1 ? 'Whole towers' : SHARED[k] || 'Shared by several'), h('div.np-tw-row', list.map(t => tower(t, Math.round(cm * Pic.tall(t.total))))))));
  }

  // ── the rockwool ──
  /** A sheet as it lies: 14 rows of 7, each row in the color of what is sown in it. */
  function sheetPic(parts, tones, label, G) {
    const rows = parts.flatMap(x => Array(x.rows).fill(tones(x.key)));
    return s('svg', { class: 'np-tw-sheet', viewBox: `0 0 ${14 * G} ${7 * G}`, width: 14 * G, height: 7 * G, role: 'img', 'aria-label': label },
      Array.from({ length: 98 }, (_, i) => s('rect', { x: Math.floor(i / 7) * G + 0.8, y: (i % 7) * G + 0.8, width: G - 1.6, height: G - 1.6, rx: 2, style: { fill: rows[Math.floor(i / 7)] || 'none' }, 'data-open': String(!rows[Math.floor(i / 7)]) })));
  }
  const rowsWords = parts => {
    const n = sum(parts, x => x.rows);
    return n === 14 ? '' : n === 7 ? 'Half empty' : n < 7 ? `Only ${plural(n, 'row')} of 14` : `${plural(14 - n, 'row')} open`;
  };
  function sheets() {
    const { days, save } = wool(), out = [], tone = key => (m.face.has(key) ? m.face.get(key).tone : 'var(--np-edge)');
    const each = days.length > 1, size = sum(days, d => d.sheets.length) + (save ? 1 : 0) > 4 ? 8 : 10, sown = days.map(d => dayOf(d.day)).join(', ');
    let n = 0;
    for (const d of days) d.sheets.forEach((parts, i) => {
      const last = i === d.sheets.length - 1, few = last && i > 0 && sum(parts, x => x.rows) <= 3;   // so few rows that the grower may rather sow a little less than open it
      out.push(h('div.np-tw-wool', sheetPic(parts, tone, `Sheet ${n + 1}`, size), h('div', h('b', `Sheet ${++n}${each && i === 0 ? `, ${dayOf(d.day)}` : ''}`), parts.slice(0, 3).map(x => h('span', h('i', { style: { background: tone(x.key) } }), m.face.has(x.key) ? m.face.get(x.key).name : face(lotAt(d, x.key)).name)),
        last && rowsWords(parts) ? h('small', { dataset: few ? { hot: '' } : {} }, rowsWords(parts)) : null)));
    });
    if (!out.length) return null;
    const shown = phone() || out.length < 6 ? 8 : 4;   // on a computer they keep to one line, and the towers their height
    const other = save && !ui.lots ? h('div.np-tw-wool', sheetPic(save.sheets[save.sheets.length - 1], () => 'var(--np-edge)', 'Another sowing’s sheet', size), h('div', h('b', save.lots.map(l => face(l).name).slice(0, 2).join(', ')), h('small', `Sown ${dayOf(save.from)}`), h('small', rowsWords(save.sheets[save.sheets.length - 1])))) : null;
    return h('section.np-card.np-tw-wools', { 'aria-label': `Rockwool sheets, sown ${sown}`, dataset: { hook: 'tower-sheets' } }, h('div.np-tw-reel', out.slice(0, shown), out.length > shown ? h('small', `and ${plural(out.length - shown, 'more sheet')}`) : null, other),
      other ? P.key('Save a sheet', saveSheet, { hook: 'tower-save-sheet', label: `Save a sheet: sow it on ${dayOf(save.day)}, with this job` }) : each ? null : h('small.np-tw-sown', `Sown ${sown}`));
  }
  const lotAt = (d, key) => d.lots.find(l => l.key === key);

  // ── nothing on this day ──
  function nothing() {
    const near = [beside(-1), beside(1)].filter(Boolean), any = Job.towersOf(m.eng).length;
    return h('div.np-tw-none', h('p', any ? `Nothing goes into the towers on ${dayOf(ui.day)}.` : 'No garden of this farm has towers.'),
      any ? h('div', P.key('Add a crop', () => root.LRFTowerSheets.add(), { look: 'go' }), near.map(d => P.key(`See ${dayOf(d)}`, () => go(d), {}))) : null);
  }

  // ── the page on a computer ──
  function wide() {
    const head = h('header.np-head', h('h1', title()), h('div.np-tw-turns', turn('left', 'The planting before', -1), turn('right', 'The next planting', 1)), m.lots.length ? chips() : null, h('div.np-keys', keys()));
    const card = h('section.np-card.np-tw-stand', { 'aria-label': 'The towers' });
    return { els: [head, shortWords(), card, m.towers.length ? sheets() : null], fill: () => (m.towers.length ? stand(card) : add(card, nothing())) };
  }

  // ── a phone ──
  const kept = () => {
    try {
      return JSON.parse(localStorage.getItem(PLANTED) || '{}') || {};
    } catch {
      return {};
    }
  };
  const mark = t => `${ui.day}|${t.id}|${t.parts.map(x => `${x.key}:${x.at.length}`).join()}`, upTo = t => (t.parts.every(x => x.done && x.p.done.field) ? Infinity : kept()[mark(t)] || 0);
  function keep(t, sections) {
    const all = kept();
    // a mark names what its tower was to hold, so one left on a tower that was changed since says nothing; those of a tower's other plantings go
    const next = Object.fromEntries(Object.entries(all).filter(([k]) => !k.startsWith(`${ui.day}|${t.id}|`)));
    if (sections) next[mark(t)] = sections;
    else delete next[mark(t)];
    try {
      localStorage.setItem(PLANTED, JSON.stringify(next));
    } catch {
      /* a phone that keeps nothing still records the whole tower */
    }
  }
  const allIn = t => upTo(t) === Infinity;
  /** Towers are planted from two weeks before the day planned: earlier than that a press is a slip. */
  const inTime = () => !ui.lots && App.today() >= E.d2s(E.addDays(E.s2d(ui.day), -14));
  function recordTower(t) {
    const items = t.parts.filter(x => !(x.done && x.p.done.field)).map(x => ({ id: x.p.id, kind: 'field' })), done = App.recordWork(items, { date: App.today() });
    if (!done) return;
    keep(t, 0);
    read();
    const next = m.towers.find(x => !allIn(x));
    ui.at = next ? next.id : '';
    ui.screen = next ? 'tower' : 'list';
    draw();
    toast(`${place(t)} is planted`, { label: 'Undo', run: App.undo });
  }
  function takeBack(t) {
    const n = upTo(t);
    if (n === Infinity) App.takeBackWork(t.parts.map(x => ({ id: x.p.id, kind: 'field' })));
    else {
      keep(t, 0);
      draw();
    }
  }
  const goTo = (screen, at = ui.at) => {
    Object.assign(ui, { screen, at });
    draw();
  };
  const line = t => h('button.np-tw-line', { type: 'button', dataset: { hook: 'tower', tower: t.id }, onclick: () => goTo('tower', t.id) }, Pic.draw({ total: t.total, high: 88, plants: plantsOf(t), label: '' }),
    h('span', h('b', place(t)), h('small', t.parts.map(x => `${m.face.get(x.key).name} ${num(x.plants)}`).join(', '))), allIn(t) ? P.icon('tick') : upTo(t) ? h('small', `${upTo(t)} of ${Towers.kindOf(t.total).sections}`) : null, P.icon('right'));
  function small() {
    if (ui.screen === 'ports' && m.lots.some(l => l.key === ui.lot)) return portsPage();
    if (ui.screen === 'tower' && m.at) return towerPage(m.at);
    ui.screen = 'list';
    const left = m.towers.filter(t => !allIn(t)), foot = ui.lots ? keys() : left.length && inTime() ? [P.key(left.length < m.towers.length ? `Go on, ${plural(left.length, 'tower')} left` : 'Start planting', () => goTo('tower', left[0].id), { look: 'go' })] : null;
    return { els: [P.phoneHead(title(), { note: tight() ? plural(m.towers.length, 'tower') : m.plants ? plural(m.plants, 'plant') : '', back: () => root.LRFSowView.openPage('map'), keys: [turn('left', 'The planting before', -1), turn('right', 'The next planting', 1)] }), m.lots.length ? chips() : null, shortWords(),
      m.towers.length ? h('div.np-tw-list', m.towers.map(line), sheets()) : h('section.np-card', nothing()), foot ? h('div.np-tw-foot', foot) : null] };
  }
  /** One tower, as large as the phone: a press on a section says it is planted down to there. */
  function towerPage(t) {
    const k = Towers.kindOf(t.total), n = upTo(t), planted = Math.min(n, k.sections), may = inTime() && n !== Infinity, i = m.towers.indexOf(t) + 1;
    const holds = sum(t.parts, x => x.plants), inNow = sum(t.parts, x => x.at.filter(p => p < planted * k.per).length), area = h('div.np-tw-area');
    const fill = () => {
      const wideRoom = area.clientWidth, high = Math.max(area.clientHeight * 1.18, 420 * k.sections / 11), where = Pic.scale(t.total, high), mid = Math.min(136, wideRoom * 0.35), up = 6 - where.top;
      const numbers = Array.from({ length: k.sections }, (_, l) => h('button.np-tw-section', { type: 'button', disabled: !may, 'aria-label': `Planted down to section ${l + 1}`, dataset: { hook: 'tower-section', state: l < planted ? 'in' : l === planted ? 'now' : 'next' }, style: { top: `${up + where.top + l * where.step}px`, height: `${where.step}px`, '--np-mid': `${mid}px`, '--np-half': `${23 * where.cm}px` }, onclick: () => {
        keep(t, l + 1 === planted ? l : l + 1);
        draw();
      } }, h('b', String(l + 1))));
      // the part that is planted is one run, what is to come one for each variety
      const parts = t.parts.flatMap(x => {
        const gone = x.at.filter(p => p < planted * k.per), left = x.at.filter(p => p >= planted * k.per);
        return [gone.length ? { ...x, at: gone, plants: gone.length, gone: true } : null, left.length ? { ...x, at: left, plants: left.length, fresh: true } : null].filter(Boolean);
      });
      add(area, h('span.np-tw-pic', { style: { left: `${mid - where.mid}px`, top: `${up}px` } }, Pic.draw({ total: t.total, high, plants: plantsOf(t, planted), label: `${place(t)}, ${plural(inNow, 'plant')} in` })), numbers,
        runs({ ...t, parts }, { ...where, top: up + where.top }, mid + 23 * where.cm + 12, x => (x.gone ? [m.face.get(x.key).name, `${num(x.plants)} planted`] : [m.face.get(x.key).name, `${plural(x.plants, 'plant')}${sheetOf(x.key)}`])));
    };
    const words = n === Infinity ? `${plural(holds, 'plant')}, all planted` : `${num(inNow)} of ${num(holds)} planted`, idle = h('p.np-tw-wait', n === Infinity ? 'This tower is planted' : ui.lots ? 'Put the change in the plan first' : `Planned for ${dayOf(ui.day)}`);
    const next = m.towers[i];
    return { els: [P.phoneHead(`Tower ${i} of ${m.towers.length}`, { note: `${place(t)}. ${words}`, back: () => goTo('list'), keys: P.key('', () => root.LRFTowerSheets.tower(t.id), { icon: 'sliders', look: 'white', label: 'This tower' }) }), area,
      h('div.np-tw-foot', may ? [planted ? P.key('Undo', () => takeBack(t), { big: true }) : null, P.key(planted ? 'Rest planted' : 'All planted', () => recordTower(t), { look: 'go', big: true, hook: 'tower-planted' })] : [n === Infinity ? P.key('Undo', () => takeBack(t), { big: true, label: 'Not planted: take the record back' }) : idle, next ? P.key('Next tower', () => goTo('tower', next.id), { big: true }) : null])], fill };
  }
  /** On which sheet a variety's plugs lie. */
  function sheetOf(key) {
    const on = wool().days.flatMap(d => d.sheets).flatMap((parts, i) => (parts.some(x => x.key === key) ? [i + 1] : []));
    return on.length ? `, sheet ${on.length > 2 ? `${on[0]} to ${on[on.length - 1]}` : on.join(' and ')}` : '';
  }
  /** The ways to fill a tower, each with its picture, for one variety: the window on a computer and the page on a phone share it. */
  function ways(lot, total, chosen, choose, high = 88) {
    const own = lot.at && lot.at.length ? lot.at : null, all = [['all', 'Every port'], ['two', 'Two a section'], ['twoUp', 'Two, from the second up'], ['own', own ? 'Your own ports' : 'Pick the ports']];
    return h('div.np-tw-ways', { role: 'group', 'aria-label': 'Which ports' }, all.map(([scheme, words]) => {
      const rec = scheme === 'own' ? own && { v: 1, scheme, at: own } : { v: 1, scheme }, at = rec ? Towers.portsIn(rec, total) || [] : [], leaf = face(lot).leaf;
      return h('button', { type: 'button', 'aria-pressed': String(scheme === chosen), 'aria-label': `${words}${at.length ? `, ${plural(at.length, 'plant')} a tower` : ''}`, dataset: { hook: 'tower-way', way: scheme }, onclick: () => choose(scheme, at) }, Pic.draw({ total, high, plants: new Map(at.map(n => [n, { leaf, grown: scheme.startsWith('two') ? 1.6 : 1.16 }])), label: '' }), at.length ? h('b', String(at.length)) : h('span', 'Own'));
    }));
  }
  const WAY = { all: 'Every port', two: 'Two a section, opposite', twoUp: 'Two a section, none in the lowest', own: 'Your own ports' };
  let draft = null;   // the way in hand on the phone's page, until its key takes it
  function portsPage() {
    const lot = m.lots.find(l => l.key === ui.lot), f = m.face.get(lot.key), total = (m.towers.find(t => t.parts.some(x => x.key === lot.key)) || m.towers[0] || { total: 44 }).total;
    if (!draft || draft.key !== lot.key) draft = { key: lot.key, scheme: lot.scheme, at: lot.at };
    const mine = { ...lot, ...draft }, ports = draft.scheme === 'own' ? draft.at || [] : Towers.portsIn({ v: 1, scheme: draft.scheme }, total), area = h('div.np-tw-area'), back = () => {
      draft = null;
      goTo('list');
    };
    const fill = () => {
      const high = area.clientHeight * 1.1, where = Pic.scale(total, high), mid = Math.min(130, area.clientWidth * 0.34);
      add(area, h('span.np-tw-pic', { style: { left: `${mid - where.mid}px`, top: '0' } }, Pic.draw({ total, high, plants: new Map(ports.map(n => [n, { leaf: f.leaf, grown: draft.scheme.startsWith('two') ? 1.6 : 1.16 }])), label: '' })),
        h('div.np-tw-many', { style: { left: `${mid + 32 * where.cm}px` } }, h('b', WAY[draft.scheme]), h('strong', String(ports.length)), h('span', 'plants a tower'), draft.scheme === 'own' ? P.key('Pick the ports', () => root.LRFTowerSheets.own(mine, total, at => {
          draft = { key: lot.key, scheme: 'own', at };
          draw();
        }), {}) : null));
    };
    return { els: [P.phoneHead('Which ports?', { note: f.name, back }), area, h('div.np-tw-foot', ways(mine, total, draft.scheme, (scheme, at) => {
      draft = { key: lot.key, scheme, at: scheme === 'own' ? at : draft.at };
      if (scheme === 'own' && !at.length) root.LRFTowerSheets.own(mine, total, picked => {
        draft = { key: lot.key, scheme: 'own', at: picked };
        draw();
      });
      draw();
    }), P.key(ports.length ? `Plant ${ports.length} a tower` : 'Pick the ports', () => {
      const take = draft;
      draft = null;
      ui.screen = 'list';
      setWay(lot.key, take.scheme, take.at, total);
    }, { look: 'go', big: true, shut: !ports.length }))], fill };
  }
  /** Another way to fill its towers: the variety keeps as many towers as it has, and its count follows. */
  function setWay(key, scheme, at, total) {
    const lot = m.lots.find(l => l.key === key), was = oneOf(lot, total), now = oneOf({ scheme, at }, total), n = ui.lots ? lot.plants : m.count(key);
    setLot(key, { scheme, at: scheme === 'own' ? at : null, plants: Math.max(lot.fixed, Math.round(n / was * now)) });
  }
  const oneOf = (lot, total) => Math.max(1, Towers.countOf(lot.scheme === 'own' ? { v: 1, scheme: 'own', at: lot.at } : { v: 1, scheme: lot.scheme }, total) || total);

  // ── drawing ──
  function draw() {
    if (!here()) return;
    const host = $('towersWrap'), held = document.activeElement, nth = host.contains(held) && held.dataset.hook ? [...host.querySelectorAll(`[data-hook="${held.dataset.hook}"]`)].indexOf(held) : 0, hook = host.contains(held) && (held.dataset.lot ? `[data-lot="${root.CSS.escape(held.dataset.lot)}"]` : held.dataset.tower ? `[data-tower="${root.CSS.escape(held.dataset.tower)}"]` : held.dataset.hook ? `[data-hook="${held.dataset.hook}"]` : ''), list = host.querySelector('.np-tw-list, .np-tw-stand'), top = list ? list.scrollTop : 0, was = host.dataset.screen;
    read();
    const { els, fill } = phone() ? small() : wide();
    host.dataset.screen = phone() ? ui.screen : '';
    add(clear(host), els);
    if (fill) fill();
    const now = host.querySelector('.np-tw-list, .np-tw-stand');
    if (now && was === host.dataset.screen) now.scrollTop = top;
    if (hook) (hook.startsWith('[data-hook') ? host.querySelectorAll(hook)[nth] : host.querySelector(hook))?.focus({ preventScroll: true });
    root.LRFTowerSheets.again();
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
  function open({ day = '', bed = '' } = {}) {
    turnTo(day);
    Object.assign(ui, { from: bed, screen: 'list', at: '' });
    root.LRFSowView.openPage('towers');
    if (here()) draw();
  }
  root.LRFTowersPage = { init, open, draw, now: () => m, waits: () => !!ui.lots, place, plural, change, setLot, setWay, addLot, removeLot, ways, goPorts: key => {
    ui.lot = key;
    goTo('ports');
  } };
})(window);
