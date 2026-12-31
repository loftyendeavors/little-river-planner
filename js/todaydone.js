/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* What got done on a day, in photos (#1299): Today's page Done, and the page of any day gone by. A photo for each harvest, watering and job,
 * with its amount on it; pressed, its record opens beside the photos, or from the foot of a phone, to be put right or taken back. It reads
 * the records that Harvest, Water and Today keep and saves nothing of its own. A key with `data-act` is answered by js/sowview.js, as
 * everywhere on Today.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, E = root.LRFEngine, P = root.LRFParts, F = root.LRFForecast, PutOff = root.LRFTodayPutOff;
  const { h, num, day } = UI;
  const Water = () => root.LRFWaterFeed, Garden = () => root.LRFGardenWater;   // loaded after this file
  const Desk = () => root.LRFSowView.desk, Today = () => root.LRFToday, redraw = () => root.LRFSowView.render(), phone = () => P.onPhone();
  const d = iso => E.s2d(iso), plus = (iso, n) => E.d2s(E.addDays(d(iso), n)), diff = (a, b) => E.dayDiff(d(a), d(b));
  const weekday = iso => d(iso).toLocaleDateString('en-US', { weekday: 'long' });
  const plural = (n, word) => `${num(n)} ${word}${n === 1 ? '' : 's'}`;
  const book = () => App.state.plan.lrfNext?.waterFeed || {};
  /** A key js/sowview.js answers, by its data. */
  const act = (words, data, opts) => {
    const key = P.key(words, null, opts);
    Object.assign(key.dataset, data);
    return key;
  };

  const KINDS = [['pick', 'Picked'], ['water', 'Watered'], ['sow', 'Sown'], ['plant', 'Planted out'], ['other', 'Also done'], ['skip', 'Skipped']];
  const FEW = 3;   // waiting jobs shown one by one beside the photos; the day's own page has every one
  const LONG = 9;  // letters of an amount that leave room for a mark beside it on a photo

  // ── the records of a day ──
  /** An amount in its unit: "18 lb", "1 bunch". What is only counted has the figure alone. */
  const much = (n, unit) => [num(n, 3), F.unitWord(n, unit)].filter(Boolean).join(' ');
  const cullsOf = (n, unit) => (F.counted(unit) ? plural(n, 'cull') : `${much(n, unit)} culls`);
  function picked(k) {
    const eng = App.state.engine, shows = App.shows(eng);
    return App.harvestEntries().filter(x => x.date === k && (!x.plantingId || !eng.planting(x.plantingId) || shows.planting(eng.planting(x.plantingId)))).map(x => {
      const p = eng.planting(x.plantingId), crop = eng.crop(x.cropId || p?.cropId);
      return { id: `pick|${x.id}`, kind: 'pick', x, name: x.name, place: String(x.space || '').replace(' · ', ' '), n: x.marketable, unit: x.unit, says: x.marketable > 0 ? much(x.marketable, x.unit) : x.culls > 0 ? cullsOf(x.culls, x.unit) : 'No weight',
        sum: x.marketable > 0 ? { key: x.unit, n: x.marketable, says: n => much(n, x.unit) || `${num(n)} each` } : null, face: { varietyId: p?.varietyId || undefined, cropId: crop?.id, color: crop && eng.cropColor(crop), label: x.name }, fix: !App.crew };
    });
  }
  /** The crop whose photo stands for a watering: the first in its beds that day, by the bed's own order. */
  function cropIn(gardenId, beds, k) {
    const eng = App.state.engine, at = d(k), ids = (beds?.length ? beds : App.state.plan.beds.filter(b => b.gardenId === gardenId).map(b => b.id));
    for (const id of ids) for (const p of App.state.plan.plantings) {
      const r = p.bedId === id && eng.calc(p);
      if (r && r.field <= at && (eng.occupancyThrough(p, r) === Infinity || eng.occupancyThrough(p, r) >= at)) return { varietyId: p.varietyId || undefined, cropId: r.c.id, color: eng.cropColor(r.c), label: r.c.name };
    }
    return null;
  }
  const timeOf = at => (/T\d/.test(at) ? new Date(at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: root.LRFEquipment.farmTimeZone(App.state.plan) }) : '');
  function watered(k) {
    if (!App.feature('water')) return [];
    const eng = App.state.engine, shows = App.shows(eng), b = book();
    return Water().groups(b, 'run').filter(g => g.chosen.status !== 'Skipped' && Garden().dayOfRun(eng, g) === k).map(group => {
      const r = group.chosen, garden = App.state.plan.gardens.find(g => g.id === r.gardenId);
      if (!garden || !shows.garden(garden)) return null;
      const typed = Garden().typedAlone(b, group), minutes = group.elapsed ?? (group.workConflict ? null : r.elapsed), gallons = Water().water(group).gallons, unit = typed?.what === 'meter' || minutes == null ? 'gal' : 'min', n = unit === 'gal' ? gallons : minutes;
      const zone = b.zones?.[r.zoneId]?.name, doubt = group.unsettled.length > 0 || !!group.overlap;
      return { id: `water|${group.id}`, kind: 'water', group, name: garden.name, place: r.beds?.length ? plural(r.beds.length, 'bed') : zone || 'The whole garden', at: timeOf(r.at), n, unit, says: doubt ? 'In doubt' : n == null ? 'No amount' : `${num(n, unit === 'gal' ? 0 : 1)} ${unit}`, partial: doubt || n == null,
        gallons: unit === 'min' ? gallons : null, sum: doubt || n == null ? null : { key: unit, n, says: x => `${num(x, 1)} ${unit}` }, face: cropIn(r.gardenId, r.beds, k) || { label: garden.name }, fix: !!typed && !doubt, doubt };
    }).filter(Boolean).sort((p, q) => String(p.group.chosen.at).localeCompare(String(q.group.chosen.at)));
  }
  const one = unit => (unit === 'ft' ? unit : unit.replace(/s$/, ''));
  const jobSum = (n, unit) => (n > 0 ? { key: one(unit), n, says: x => `${num(x)} ${one(unit) === 'ft' || x === 1 ? one(unit) : `${one(unit)}s`}` } : null);
  /** The done jobs of a day, one a job, and one a press where several recorded it, so that each goes back by itself. */
  function jobRecords(m) {
    return m.done.flatMap(t => (Desk().pressesOf(t) || [null]).map((press, i) => {
      const skipped = t.state === 'skipped', went = skipped ? null : Desk().wentIn(t, press), mine = press && Desk().members(t).filter(x => press.items.some(y => y.id === x.p.id));
      const plants = press && t.id === 'plant' ? Math.round(mine.reduce((n, x) => n + x.r.plants, 0)) : null;
      const [n, unit] = plants ? [num(plants), plants === 1 ? 'plant' : 'plants'] : Today().amountOf(t), some = !!went && went.n !== went.of, figure = went ? went.n : Number(String(n).replace(/,/g, ''));
      const late = t.due < t.on ? diff(t.on, t.due) : 0, whole = !press || plants != null;   // a sowing shared by two presses has one amount, which stands on neither alone
      return { id: `job|${t.key}|${press ? press.items.map(x => x.id).sort().join() : ''}`, kind: skipped ? 'skip' : t.sow ? 'sow' : t.id === 'plant' ? 'plant' : 'other', t, press, name: t.line.name, verb: Today().nameOf(t), place: press ? press.place : Today().placeOf(t), crop: root.LRFTrays.short(t.line.crop.name),
        late, partial: some || skipped, says: skipped ? 'Skipped' : some ? `${num(went.n)} of ${num(went.of)}` : whole && n ? `${n} ${unit}`.trim() : 'Done', full: some ? `${num(went.n)} of ${num(went.of)} plants` : `${n} ${unit}`.trim(), sum: whole || !i ? jobSum(figure, unit || '') : null, face: Today().thumb(t.line) };
    }));
  }
  const houseRecords = m => m.house.filter(t => t.done).map(t => ({ id: `house|${t.id}`, kind: 'other', house: t, name: t.text, verb: t.text, place: t.place, says: 'Done', sum: null }));
  const drawn = new WeakMap();
  /** Everything recorded on the day of the page, in the order the photos stand. */
  function records(m) {
    if (!drawn.has(m)) drawn.set(m, [...picked(m.day), ...watered(m.day), ...jobRecords(m), ...houseRecords(m)]);
    return drawn.get(m);
  }
  /** What a kind adds up to, each unit by itself: pounds are never added to bunches. */
  function sumWords(list) {
    const by = new Map();
    for (const { sum } of list) if (sum) by.set(sum.key, { ...sum, n: (by.get(sum.key)?.n || 0) + sum.n });
    return [...by.values()].map(x => x.says(x.n)).join(', ');
  }
  /** Every job of the day that still waits, its own before the late ones. */
  const waitingOf = m => (m.live ? [...m.own, ...m.late] : []);
  function counts(m) {
    const done = m.done.filter(t => t.state !== 'skipped').length + m.house.filter(t => t.done).length;
    return { done, left: m.live ? m.own.length + m.house.filter(t => !t.done).length + root.LRFPestSay.jobs().length : 0, late: m.live ? m.late.length : 0 };
  }
  /** What was picked today, for the line that opens this page: ", 29 lb picked". */
  const pickedWords = k => {
    const words = sumWords(picked(k));
    return words ? `, ${words} picked` : '';
  };
  function titleOf(m) {
    const { done, left, late } = counts(m);
    if (!records(m).length && !left && !late) return m.live ? 'Nothing is recorded yet' : 'Nothing was recorded';
    if (left) return `${done ? num(done) : 'None'} of ${plural(done + left, 'job')} done`;
    return !done ? 'No jobs done' : m.live && !late && done > 1 ? `All ${num(done)} jobs are done` : `${plural(done, 'job')} done`;
  }

  // ── the photos ──
  /** What stands for a record: the crop's photo, or the sign of a job of a house. */
  const photoOf = x => (x.house ? h('span.np-rec-sign', Today().signOf(x.house)) : root.LRFThumbs.el({ ...x.face, size: 128, cls: 'fill' }));
  function tileEl(x) {
    const changed = saved() && at.id === x.id, mark = phone() || x.partial || x.says.length > LONG ? null : P.icon(x.fix && !changed ? 'pen' : 'tick'), late = x.late ? `${plural(x.late, 'day')} late` : '';
    return h('button.np-got', { type: 'button', 'aria-expanded': String(at?.id === x.id), 'aria-label': `${x.verb || x.name}, ${[x.place, x.says, late].filter(Boolean).join(', ')}. Open`, 'data-saved': !!changed, dataset: { rec: x.id, hook: 'done-photo' }, onclick: () => open(at?.id === x.id ? null : x.id) },
      h('span.np-shot', photoOf(x), h('b', x.says, mark)), h('span', x.name), h('small', late ? h('i', late) : null, late && x.place ? ', ' : '', x.place));
  }
  function wallEl(m) {
    return h('div.np-wall', KINDS.map(([kind, name]) => {
      const list = records(m).filter(x => x.kind === kind);
      return list.length ? h('section.np-sort', { 'data-kind': kind, 'data-alone': list.length < 3 ? '' : null, style: { '--np-n': String(list.length) } }, h('h3', name, h('span', { 'data-own': true }, list.length < 2 || kind === 'other' || kind === 'skip' ? '' : sumWords(list))), list.map(tileEl)) : null;
    }));
  }
  function mainEl(m) {
    const none = !records(m).length, { late } = counts(m), small = phone(), missed = m.unsown ? h('p', { dataset: { hook: 'tasks-missed' } }, `${plural(m.unsown, 'job')} of that day ${m.unsown === 1 ? 'was not done, and is' : 'were not done, and are'} on Today.`) : null;
    const words = none ? (m.live ? 'A photo stands here for each job, harvest and watering as it is recorded.' : '') : small ? '' : `Press a photo to open it or put it right.${late ? ` ${plural(late, 'job')} from before today ${late === 1 ? 'is' : 'are'} late.` : ''}`;
    return h('section.np-card', { 'aria-label': 'What got done', id: 'tkDone' }, small && !none ? null : h('h2', titleOf(m)), words ? h('p', words) : null, missed, none ? null : wallEl(m));
  }

  // ── beside the photos ──
  function waitRow(t, m) {
    const flag = Desk().says(t).flag, free = Desk().freeOn(t), late = t.due < m.now ? `${plural(diff(m.now, t.due), 'day')} late` : '';
    return [h('div.np-wait', { dataset: { line: t.key, kind: t.id, state: t.state, due: t.due, hook: 'done-waiting' } }, Today().ring(t, false), P.tile(Today().thumb(t.line)),
      h('p', h('b', Today().nameOf(t)), h('small', [late ? h('b.np-hot', late) : null, late ? ', ' : '', Today().amountOf(t).filter(Boolean).join(' '), ', ', Today().placeOf(t)]))),
    flag ? h('p.np-hot', flag) : null, PutOff.no([t.key]),
    free && free !== 'never' && free > m.now ? P.key(`Put it off to ${diff(free, m.now) < 7 ? weekday(free) : day(d(free))}`, () => PutOff.press([t.key], free, true), { look: 'go', hook: 'done-put-off' }) : null];
  }
  const houseRow = t => h('div.np-wait', { dataset: { line: t.id, kind: 'house', state: 'open', due: t.due } }, h('button.np-ring', { type: 'button', role: 'checkbox', 'aria-checked': 'false', 'aria-label': t.text, dataset: { act: 'house' } }, h('i', P.icon('tick'))), Today().signOf(t), h('p', h('b', t.text), h('small', t.place)));
  function waitingEl(m) {
    const { left, late } = counts(m), all = left + late, house = m.house.filter(t => !t.done), jobs = waitingOf(m).slice(0, FEW), rest = house.slice(0, FEW - jobs.length);
    if (!all) return null;
    return h('section.np-card', { 'aria-label': 'Still waiting' }, h('header', h('h3', 'Still waiting'), h('span', plural(all, 'job'))), jobs.map(t => waitRow(t, m)), rest.map(houseRow),
      all > jobs.length + rest.length ? act('See them all', { act: 'mode', mode: 'day' }, { look: 'pale' }) : null);
  }
  function tomorrowEl(m) {
    const k = plus(m.day, 1), on = Desk().on(k), all = [...on.own, ...on.house], row = t => (t.line
      ? h('div.np-wait', { 'data-plain': '' }, P.tile(Today().thumb(t.line)), h('p', h('b', Today().nameOf(t)), Desk().says(t).flag ? h('small', { 'data-look': 'hot' }, Desk().says(t).flag) : h('small', Today().placeOf(t))), h('span', Today().amountOf(t).filter(Boolean).join(' ')))
      : h('div.np-wait', { 'data-plain': '' }, Today().signOf(t), h('p', h('b', t.text), h('small', t.place))));
    return h('section.np-card', { 'aria-label': 'Tomorrow' }, h('header', h('h3', 'Tomorrow'), h('span', all.length ? plural(all.length, 'job') : 'No jobs')), all.slice(0, FEW).map(row), all.length > FEW ? h('p.np-mut', `and ${num(all.length - FEW)} more`) : null,
      act(`Open ${weekday(k)}`, { act: 'day', day: k }, { look: 'pale' }));
  }
  function missingEl(m) {
    const water = App.feature('water') && App.state.plan.gardens.length > 0;
    return h('section.np-card', { 'aria-label': 'Something missing?', 'data-short': '' }, h('header', h('h3', 'Something missing?')), h('p', `A harvest${water ? ' or a watering' : ''} from ${weekday(m.day)} can still be added.`),
      P.key('Add a harvest', () => root.LRFHarvestForm.open({ date: m.day }), { look: 'pale', hook: 'done-add-harvest' }), water ? P.key('Add a watering', () => root.LRFWaterView.writeWatering('', '', { day: m.day, back: () => Desk().toRecord(m.day) }), { look: 'pale', hook: 'done-add-water' }) : null);
  }

  // ── one record, opened ──
  /** The record that is open: { id, day, typed: { n, culls }, why, step, was }. step: the change just saved, which its Undo takes back. */
  let at = null;
  const saved = () => !!at?.step && at.step === App.state.undo.at(-1);
  function focus(sel) {
    document.querySelector(sel)?.focus({ preventScroll: true });
  }
  const tileOf = id => [...document.querySelectorAll('.np-got')].find(el => el.dataset.rec === id);
  function open(id) {
    const from = at?.id;
    at = id ? { id, day: root.LRFSowView.where().day, typed: {}, why: '' } : null;
    redraw();
    if (id && phone()) focus('.np-rec-one > header .np-key');
    else tileOf(id || from)?.focus({ preventScroll: true });
  }
  /** Close what is open. False where nothing is. */
  function shut() {
    if (!at) return false;
    open(null);
    return true;
  }
  /** Save a change; what it leaves behind is one step, which its own Undo takes back. */
  function keep(x, run) {
    const before = App.state.undo.at(-1), why = run(), step = App.state.undo.at(-1);
    at = why || step === before ? { ...at, why: why || 'It could not be saved.' } : { id: x.id, day: at.day, typed: {}, why: '', step, was: x.says };
    redraw();
    if (saved()) focus('.np-rec-one [data-close]');
  }
  function takeBack(x, run, words) {
    at = null;
    if (run()) UI.toast(words, { label: 'Undo', run: App.undo });
    redraw();
  }
  function headEl(x) {
    const under = x.t ? [x.crop === x.name ? '' : x.crop, x.place] : [x.place, x.at];
    return [h('header', h('p', h('b', x.verb || x.name), h('small', under.filter(Boolean).join(', '))), P.key('', shut, { icon: 'close', look: 'quiet', label: 'Close' })), h('div.np-shot', photoOf(x))];
  }
  const shell = (x, ...inside) => h('section.np-card.np-rec-one', { role: phone() ? 'dialog' : null, 'aria-modal': phone() ? 'true' : null, 'aria-label': x.verb || x.name, 'data-kind': x.kind, dataset: { hook: 'done-record', ...(x.t ? { line: x.t.key, state: x.t.state, kind: x.t.id } : x.house ? { line: x.house.id, state: 'done', kind: 'house' } : {}) } }, headEl(x), inside);
  const facts = rows => h('dl', rows.filter(Boolean).map(([name, value]) => h('div', h('dt', name), h('dd', value))));

  const closeKey = () => {
    const key = P.key('Close', shut, { look: 'go' });
    key.dataset.close = '1';
    return key;
  };
  function savedEl(x) {
    return shell(x, h('p.np-rec-saved', { role: 'status' }, P.icon('tick'), `Saved, ${x.says}`), h('p.np-mut', `Was ${at.was}`), h('div.np-two', P.key('Undo', () => {
      App.undo({ forStep: at.step, quiet: true });
      at = { id: x.id, day: at.day, typed: {}, why: '' };
      redraw();
    }, { look: 'pale', hook: 'done-undo' }), closeKey()));
  }
  /** A harvest's amount and culls, or a watering's minutes or gallons, typed over. */
  function amountEl(x) {
    const pick = x.kind === 'pick', counted = pick && F.counted(x.unit), was = { n: x.n ?? 0, culls: pick ? x.x.culls || 0 : 0 }, why = h('p.np-hot', { role: 'status' });
    const box = (name, label, named) => {
      const el = h('input', { type: 'number', min: 0, step: counted ? 1 : 'any', inputmode: 'decimal', placeholder: '0', 'aria-label': label, dataset: { box: name, ...named } });
      el.value = at.typed[name] ?? (was[name] ? String(was[name]) : '');
      return el;
    };
    const n = box('n', pick ? 'Amount picked' : x.unit === 'gal' ? 'Gallons' : 'Minutes of water', { hook: 'done-n' }), culls = pick ? box('culls', 'Culls', { hook: 'done-culls' }) : null, boxes = [n, culls].filter(Boolean), unit = pick ? F.unitWord(2, x.unit) : x.unit, save = P.key('Save', go, { look: 'go', hook: 'done-save' });
    const asked = () => ({ n: n.valueAsNumber || 0, culls: culls?.valueAsNumber || 0 });
    function look() {
      const now = asked(), typed = boxes.every(el => el.validity.valid), most = Math.max(Water().MAX_RUN_MINUTES[1], was.n), over = !pick && x.unit === 'min' && now.n > most, some = now.n + now.culls > 0;
      n.style.setProperty('--np-chars', String(Math.max(1, n.value.length)));
      n.parentElement.dataset.long = String(n.value.length > 4);
      why.textContent = !typed ? (counted ? 'Enter whole numbers, zero or more.' : 'Enter a number, zero or more.') : over ? `A run is ${num(most)} minutes at most.` : some ? at.why : `Nothing was ${pick ? 'picked' : 'watered'}? Then take it back.`;
      save.disabled = !typed || !some || over || (now.n === was.n && now.culls === was.culls);
      save.replaceChildren(...[save.disabled ? 'Save' : ['Save ', h('span', UI.units(now.n > 0 ? (pick ? much(now.n, x.unit) : `${num(now.n, 1)} ${x.unit}`) : cullsOf(now.culls, x.unit)))]].flat());
    }
    function go() {
      if (save.disabled) return;
      const now = asked();
      keep(x, () => (pick ? App.correctHarvest(x.x, { unit: x.unit, marketable: now.n, culls: now.culls }) : correctWater(x, now.n)));
    }
    boxes.forEach(el => {
      el.oninput = () => {
        at.typed[el.dataset.box] = el.value;
        at.why = '';
        look();
      };
      el.onfocus = () => el.select();
      el.onkeydown = e => {
        if (e.key === 'Enter' && !e.repeat) go();
      };
    });
    const label = h('label.np-rec-n', n, unit ? h('small', unit) : null);
    look();
    return shell(x, label, pick ? h('label.np-rec-culls', 'Culls', h('span', culls, unit)) : x.gallons != null ? h('p.np-mut', `${num(x.gallons, 0)} gallons`) : null, why,
      h('div.np-two', P.key('Take back', () => (pick ? takeBack(x, () => App.takeBackHarvest(x.x.id), 'Harvest entry taken back.') : takeBack(x, () => App.saveWaterFeed(Garden().without(book(), x.group), 'Take back a watering'), 'Watering taken back.')), { look: 'quiet', hook: 'done-back' }), save));
  }
  function correctWater(x, n) {
    const next = Garden().corrected(book(), x.group.id, n, { id: App.uid(), entered: new Date().toISOString() });
    if (!next) return 'It was changed on another device in the meantime. Close this and open it again to see how it stands.';
    return App.saveWaterFeed(next.after, 'Correct a watering', next.undo) ? '' : App.state.last?.text || 'It could not be saved.';
  }
  /** A watering the clock wrote, or one with several reports: its figures, and the way to its own page, where they are settled. */
  function clockedEl(x) {
    const r = x.group.chosen, stood = at.day, clock = x.group.reports.some(y => String(y.id).startsWith('hw:'));
    return shell(x, facts([[x.unit === 'gal' ? 'Gallons' : 'Minutes', x.doubt || x.n == null ? 'Not known' : num(x.n, x.unit === 'gal' ? 0 : 1)], x.gallons != null && !x.doubt ? ['Gallons', num(x.gallons, 0)] : null, x.at ? ['Started', x.at] : null]),
      h('p.np-mut', x.doubt ? 'Its reports don’t agree. Water shows them, to keep the right one.' : clock ? 'The clock reported this one, so its amount is not changed here.' : 'It is put right on its own page.'), P.key('Open in Water', () => root.LRFWaterView.openGarden(r.gardenId, { entry: x.group.id, back: () => Desk().toRecord(stood, x.id) }), { look: 'pale', hook: 'done-water' }));
  }
  function jobEl(x, m) {
    const { t, press } = x, skipped = t.state === 'skipped', mine = Desk().members(t).filter(y => !press || press.items.some(i => i.id === y.p.id)), by = root.LRFCrewToday.did(t, press);
    const first = (t.id === 'direct' || t.id === 'plant' || t.sow) && !skipped ? mine.map(y => y.r.first).filter(y => y && !Number.isNaN(+y)).sort((a, b) => a - b)[0] : null, places = Desk().places(t.key), there = places.find(y => mine.some(z => z.p.id === y.id)) || places[0];
    const dated = iso => `${UI.DAYS[d(iso).getDay()]}, ${day(d(iso))}`;
    return shell(x, facts([skipped ? null : [Desk().past(t), x.full || 'Done'], [skipped ? 'Skipped on' : 'On', dated(t.on)], x.late ? ['Was due', dated(t.due)] : null, first ? ['First picking', day(first)] : null, by ? ['Recorded by', [by.name, by.at].filter(Boolean).join(', ')] : null, Desk().says(t).note ? ['Note', Desk().says(t).note] : null]),
      h('div.np-two', act('Take back', press ? { act: 'back', ids: JSON.stringify(press.items.map(i => i.id)), hook: 'done-back' } : { act: 'tick', hook: 'done-back' }, { look: 'quiet', label: `Take back: ${x.verb}` }), there ? P.key('See the bed', () => Desk().toMap(t.key, there.id), { look: 'pale', hook: 'done-bed' }) : null));
  }
  const houseEl = x => shell(x, facts([['Done', `${UI.DAYS[d(x.house.done).getDay()]}, ${day(d(x.house.done))}`], x.house.who ? ['Recorded by', x.house.who] : null]), act(x.house.opens && !x.house.tells ? 'Open it' : 'Take back', { act: 'house', hook: 'done-back' }, { look: 'quiet' }));
  const openedEl = (x, m) => (saved() ? savedEl(x) : x.house ? houseEl(x) : x.t ? jobEl(x, m) : x.fix ? amountEl(x) : clockedEl(x));

  // ── the page ──
  /** What stands under the days. over: a card that has the side to itself, as a job being put off has. */
  function page(m, over) {
    if (at && (at.day !== m.day || !records(m).some(x => x.id === at.id))) at = null;
    const x = at && records(m).find(y => y.id === at.id), one = over || (x ? openedEl(x, m) : null), side = (...els) => h('div.np-rec-side', els);
    if (!phone()) return h('div.np-rec', mainEl(m), side(one || (m.live ? [waitingEl(m), tomorrowEl(m)] : missingEl(m))));
    const waits = m.live ? waitingEl(m) : null;
    return [h('div.np-rec', waits ? side(waits) : null, mainEl(m), side(m.live ? tomorrowEl(m) : missingEl(m))), one ? h('div.np-veil', { dataset: { act: 'shut' } }, one) : null];
  }
  /** The scroll and the box in hand, kept over a drawing of the page: the plan may be saved on another device while an amount is typed. */
  function holding(host) {
    const spots = ['.np-rec > .np-card', '.np-rec-side', '.np-rec-one'].map(sel => [sel, host.querySelector(sel)?.scrollTop || 0]), el = document.activeElement, box = el && host.contains(el) ? el.dataset.box : null, rec = el && host.contains(el) ? el.dataset.rec : null;
    return () => {
      for (const [sel, top] of spots) if (top) host.querySelector(sel)?.scrollTo(0, top);
      if (box) host.querySelector(`[data-box="${box}"]`)?.focus({ preventScroll: true });
      if (rec) tileOf(rec)?.focus({ preventScroll: true });
    };
  }
  /** The page is left: the open record is not drawn again when the grower comes back by another way. */
  const leave = () => {
    at = null;
  };
  root.LRFTodayDone = { page, titleOf, counts, pickedWords, holds: m => records(m).length > 0, holding, open, shut, leave, on: () => at?.id || '' };
})(window);
