/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Fill Short Weeks (DESIGN.md, "Fill Short Weeks"): a crop of the towers or the crates week by week, with how much there is to pick in each, and
 * the planting that fills the week pressed. The towers of a day, or one set of crates, are planted once more on the day that brings that week
 * the most. Nothing is in the plan until one of the two keys is pressed, and each is one step that Undo takes back.
 *
 * js/shortweeks.js finds the plantings, a little at a time, so that a press is never kept waiting; js/suweeks.js says the amounts.
 *
 *   LRFShortPage.open({ day })              the towers planted on a day ('2027-05-06')
 *   LRFShortPage.open({ day, bed, set })    a set of crates of a group (js/cratejob.js, sets)
 *   LRFShortPage.whereIs(planting)          what open() takes for this planting, or null where it can't be planted once more from here
 *   LRFShortPage.key(where)                 the key that opens it, for the pages of the towers and the crates
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, E = root.LRFEngine, F = root.LRFForecast, S = root.LRFSuccession, P = root.LRFParts, Short = root.LRFShortWeeks, Towers = root.LRFTowerJob, Crates = root.LRFCrateJob, Pic = root.LRFTowerPic;
  const { $, h, s, add, clear, num, day: said, toast } = root.LRFUI;
  const SLICE = 12;   // ms of looking before the page may answer a press
  const START = { head: 100, stem: 40 };   // what a week is short under, until the grower says otherwise; any other unit starts at half a usual week
  const ui = { from: null, week: '', until: null, least: new Map() };   // from: { day, bed, set }; until: the last day on the page; week: the first day of the week pressed, '' until one is; least: by crop and unit
  let m = null, turn = 0;
  const phone = () => P.onPhone(), here = () => App.state.view === 'short' && App.state.ready;
  const plural = (n, one, many = `${one}s`) => `${num(n)} ${n === 1 ? one : many}`;
  const span = (a, z) => (E.d2s(a) === E.d2s(z) ? said(a) : a.getMonth() === z.getMonth() ? `${said(a)} to ${num(z.getDate())}` : `${said(a)} to ${said(z)}`);
  const capital = words => words.replace(/(^|\s)([a-z])/g, (_, gap, letter) => gap + letter.toUpperCase());
  const cropWord = id => root.LRFMapSay.cropWord(m.eng.crop(id).name);

  // ── what the page knows ──
  const setOf = (eng, { day, bed, set }) => Crates.sets(eng, Crates.byDay(eng, bed).get(day)).find(x => x.id === set) || null;
  /** The crop's row in the Forecast, by the unit it is mostly sold in. */
  const rowOf = (model, cropId) => model.rows.filter(r => r.cropId === cropId && !r.thing && r.total > 0).sort((a, b) => b.total - a.total)[0] || null;
  function startAt(row, model) {
    if (START[row.unit]) return START[row.unit];
    if (row.group === 'flower' && F.unitWord(2, row.unit, row.group) === 'stems') return START.stem;
    const half = S.usualWeek(S.weeksOf(model, row)) / 2;
    return half >= 20 ? Math.round(half / 10) * 10 : Math.max(1, Math.round(half));
  }
  /** A crop's row and the weeks the page has for it: { row, weeks }, or null where there are none. until: the page's last week, where it has one. */
  function weeksFor(cropId, until) {
    const model = root.LRFWeeksToFill.model(), row = rowOf(model, cropId);
    const weeks = row ? Short.weeksOf(model, row, { today: App.today(), until: until || new Date(App.planYear(), 9, 24), whole: !until }) : [];
    return weeks.length ? { row, weeks } : null;
  }
  function read() {
    const eng = App.state.engine, today = App.today();
    if (m && m.eng === eng && m.today === today && m.from === ui.from) return m;
    const { from } = ui, set = from && from.bed ? setOf(eng, from) : null, job = from && (!from.bed || set) ? Short.jobOf(eng, { day: from.day, set }) : null;
    m = { eng, today, from, set, job, row: null, weeks: [], found: new Map(), fill: null };
    const had = job && weeksFor(job.cropId, ui.until);
    if (!had) return m;
    const { row, weeks } = had, year = App.planYear();
    ui.until = weeks[weeks.length - 1].to;   // what is planted here can be picked later still: the page's last week stays
    return Object.assign(m, { row, weeks, key: `${job.cropId}|${row.unit}`, finder: Short.finder(eng, job, { row, weeks, year, today, engineAfter: App.engineAfter }) });
  }
  const least = () => ui.least.get(m.key) || startAt(m.row, root.LRFWeeksToFill.model());
  const low = w => w.have < least();
  const amount = n => F.amount(F.sendShown(n, m.row.unit), m.row.unit, m.row.group), figure = n => root.LRFSuWeeks.figure(n, m.row);
  const unit = () => F.unitWord(2, m.row.unit, m.row.group);
  const weekOf = iso => m.weeks.find(w => E.d2s(w.from) === iso) || null;

  // ── looking for the plantings ──
  /** Works a generator a little at a time while the page is up and nothing newer is asked, then draws what it found. */
  function later(work, found) {
    const mine = m, ask = turn;
    const go = () => {
      if (m !== mine || ask !== turn || !here()) return;
      const until = performance.now() + SLICE;
      let step;
      do step = work.next(); while (!step.done && performance.now() < until);
      if (!step.done) {
        setTimeout(go, 0);
        return;
      }
      found(step.value);
      draw();
    };
    setTimeout(go, 0);
  }
  /** What is still to be found for what is on screen: first the plantings that fill every week they can, then the one for the week pressed. */
  function seek() {
    turn++;
    const w = week(), asks = low(w) && !m.found.has(w);
    if (asks && weekOf(ui.week) === w) return later(m.finder.look(w), x => m.found.set(w, x));   // a week the grower pressed comes first
    if (!m.fill || m.fill.least !== least()) {
      const at = least();
      return later(m.finder.fill(at), x => {
        m.fill = { ...x, least: at };
      });
    }
    return asks ? later(m.finder.look(w), x => m.found.set(w, x)) : undefined;
  }
  /** The week on screen: the one pressed, or the first short one that can be filled. */
  function week() {
    const pressed = weekOf(ui.week);
    if (pressed) return pressed;
    const filled = m.fill && m.weeks.find((w, i) => low(w) && m.fill.all[i] >= m.fill.least);
    return filled || m.weeks.find(low) || m.weeks[0];
  }

  // ── the changes ──
  function plant(plantings, words) {
    const n = plantings.length, ops = plantings.flatMap(x => x.ops);
    ui.week = '';
    if (App.commit(words, ops, { page: true })) toast(n === 1 ? `${plural(plantings[0].n, m.job.kind)} planted on ${said(plantings[0].field)}` : `${plural(n, 'planting')} added`, { label: 'Undo', run: App.undo });
    else draw();
  }
  function step(way) {
    const at = least(), by = at + Math.min(0, way) >= 20 ? 10 : 1;
    ui.least.set(m.key, Math.max(1, at + way * by));
    draw();
  }
  function press(w) {
    ui.week = E.d2s(w.from);
    draw();
  }
  function close() {
    const { day, bed } = ui.from || {};
    if (bed) root.LRFCratesPage.open({ day, bed });
    else root.LRFTowersPage.open({ day });
  }

  // ── the weeks ──
  const wave = (level, tone) => s('path', { 'data-tone': tone, d: `M0 ${100 - level}C18 ${97 - level} 32 ${97 - level} 50 ${100 - level}S82 ${103 - level} 100 ${100 - level}V101H0Z` });
  function tile(w, { on, adds, level }) {
    const all = w.have + adds, short = low(w), new_ = adds >= 0.5;
    const words = `Week of ${said(w.from)}: ${w.have > 0.5 ? amount(w.have) : 'nothing'} to pick${short ? ', short' : ''}${new_ ? `, ${amount(all)} with this planting` : ''}`;
    return h('button.np-sw-week', { type: 'button', title: words, 'aria-label': words, 'aria-pressed': String(on), dataset: { hook: 'short-week', week: E.d2s(w.from), set: E.d2s(w.from), short: String(short) }, onclick: () => press(w) },
      s('svg', { viewBox: '0 0 100 100', preserveAspectRatio: 'none', 'aria-hidden': 'true' }, new_ ? wave(level(all), 'adds') : null, w.have > 0.5 ? wave(level(w.have), short ? 'short' : 'planned') : null),
      h('small', phone() ? num(w.from.getDate()) : said(w.from)), h('b', w.have > 0.5 ? figure(w.have) : '0'));
  }
  function board(now, found) {
    const adds = i => (found ? found.own[i] : 0), top = Math.max(1, ...m.weeks.map((w, i) => w.have + adds(i))), level = n => 8 + 60 * n / top, months = [];
    for (const [i, w] of m.weeks.entries()) {
      const key = w.from.getMonth(), last = months[months.length - 1], el = tile(w, { on: w === now, adds: adds(i), level });
      if (last && last.key === key) last.tiles.push(el);
      else months.push({ key, name: w.from.toLocaleDateString('en-US', { month: months.length > 6 || m.weeks.length > 30 ? 'short' : 'long' }), tiles: [el] });
    }
    return h('section.np-sw-months', { 'aria-label': 'What there is to pick, week by week', style: { '--np-sw-n': months.length } }, months.map(x => h('div', h('h2', x.name), h('div.np-sw-col', x.tiles))));
  }
  const legend = () => h('p.np-sw-key', [['planned', 'Planned'], ['short', 'Short'], ['adds', 'This Would Add']].map(([tone, words]) => h('span', h('i', { dataset: { tone } }), words)));

  // ── the card of the week pressed ──
  const varietyWord = ({ cropId, varietyId }) => {
    const crop = m.eng.crop(cropId), v = m.eng.variety(varietyId);
    return (v && (v.short || root.LRFMapSay.varietyWord(v.name, crop.name))) || cropWord(cropId);
  };
  /** Its varieties with their plants; those of one count are said together. */
  function insideWords(found) {
    const by = new Map();
    for (const x of Short.inside(found)) by.set(x.plants, [...(by.get(x.plants) || []), varietyWord(x)]);
    return [...by].map(([n, names]) => h('span', h('b', names.length > 1 ? `${num(n)} Each: ` : `${num(n)} `), names.join(', ')));
  }
  function startWords(found) {
    const { sheets, trays, pots, bulbs } = Short.starts(found);
    return [sheets ? plural(sheets, 'Rockwool Sheet') : '', ...trays.map(t => `${plural(t.n, 'Plug Tray')} Of ${num(t.cells)}`), pots ? plural(pots, 'Pot') : '', bulbs ? plural(bulbs, 'Bulb') : ''].filter(Boolean).join(', ');
  }
  /** "Row 2, 9 to 16": where it goes. */
  function placeWords(found) {
    const beds = found.beds.map(id => m.eng.bedOf(id));
    if (m.job.kind === 'crate') return beds[0].bed || m.eng.gardenOf(beds[0]).name;
    const gardens = new Map();
    for (const b of beds) gardens.set(b.gardenId, [...(gardens.get(b.gardenId) || []), b]);
    return [...gardens].map(([, list]) => {
      const all = Towers.towersOf(m.eng).filter(t => t.bed.gardenId === list[0].gardenId).map(t => t.id), at = list.map(b => all.indexOf(b.id)).sort((a, b) => a - b), runs = [];
      for (const i of at) {
        const last = runs[runs.length - 1];
        if (last && last[1] === i - 1) last[1] = i;
        else runs.push([i, i]);
      }
      const name = i => m.eng.bedOf(all[i]).bed;
      return `${String(m.eng.gardenOf(list[0]).name).replace(/^towers?\s+/i, '').replace(/#\s*/g, '')}, ${runs.map(([a, z]) => (a === z ? name(a) : `${name(a)} to ${name(z)}`)).join(', ')}`;
    }).join('; ');
  }
  function picture(high) {
    const { job, eng } = m;
    if (job.kind === 'crate') {
      const f = job.kinds[0], crop = eng.crop(f.cropId);
      return h('span.np-sw-photo', { style: { width: `${high}px`, height: `${high}px` } }, root.LRFThumbs.el({ varietyId: f.varietyId, cropId: f.cropId, color: eng.cropColor(crop), label: crop.name, size: high }));
    }
    const total = Math.floor(eng.capOf(eng.bedOf(job.bed))), plants = new Map(), ring = Math.max(4, Math.round(total / 9)), leaves = job.kinds.map(l => Pic.leafOf(eng.crop(l.cropId), eng.variety(l.varietyId)));
    for (let n = 0; n < total; n++) plants.set(n, { leaf: leaves[Math.floor(n / ring) % leaves.length], grown: 1.16 });
    return Pic.draw({ total, high, plants, label: '' });
  }
  const line = (term, words) => (words && words.length ? h('div', h('dt', term), h('dd', words)) : null);
  function filling(found, w) {
    const high = phone() ? 112 : Math.max(88, Math.min(m.job.kind === 'crate' ? 170 : 300, root.innerHeight - 670));
    return [h('div.np-sw-scene', picture(high), h('dl.np-sw-then', line('Now', amount(w.have) || '0'), line('With This', [h('b', figure(w.have + found.own[m.weeks.indexOf(w)])), h('span', unit())]))),
      h('dl.np-sw-facts', line('Sow', +found.sow < +found.field ? said(found.sow) : ''), line('Plant', said(found.field)), line('Pick', span(found.first, found.last)), line('Start', startWords(found)), line(m.job.kind === 'crate' ? 'Group' : 'Towers', placeWords(found)), line('Plants', insideWords(found)))];
  }
  /** Where a week's picking stands: the most first, and what is left in one line. */
  function pickedFrom(w) {
    const all = Short.fromWhere(m.eng, m.row, w), shown = all.slice(0, 5), rest = all.slice(5).reduce((n, x) => n + x.n, 0), name = x => (x.bed && x.bed.bed) || m.eng.gardenOf({ gardenId: x.gardenId }).name;
    return all.length ? h('dl.np-sw-facts', shown.map(x => line(name(x), amount(x.n))), rest ? line('Other Places', amount(rest)) : null) : null;
  }
  function card(w, found) {
    const looking = low(w) && !m.found.has(w), shorts = m.weeks.filter(low).length, fill = m.fill && m.fill.least === least() ? m.fill : null;
    const title = !low(w) ? 'Enough To Pick' : found ? `Plant ${capital(plural(found.n, m.job.kind))}` : looking ? 'Looking For Room' : 'Nothing Fits This Week';
    const why = !low(w) ? `${amount(w.have)}, picked from:` : looking || found ? '' : `${w.have > 0.5 ? `${amount(w.have)} to pick. ` : ''}${m.job.personal ? `These ${m.job.kind}s are for personal use, and a week here counts what is grown to sell.` : `No ${m.job.kind}s are open in time for ${m.job.n === 1 ? 'it' : `all ${num(m.job.n)}`}.`}`;
    return h('section.np-sw-card', { 'aria-label': 'The week pressed', 'aria-busy': String(looking) }, h('header', h('small', `Week of ${said(w.from)}`), h('h2', title)), why ? h('p', why) : null, h('div.np-sw-body', found ? filling(found, w) : low(w) ? null : pickedFrom(w)),
      h('div.np-sw-keys', found ? P.key('Plant It', () => plant([found], `${plural(found.n, m.job.kind)} of ${cropWord(m.job.cropId)} for the week of ${said(w.from)}`), { hook: 'short-plant' }) : null,
        fill && fill.filled ? P.key(fill.filled < shorts ? `Fill ${num(fill.filled)} Of ${num(shorts)} Short Weeks` : `Fill ${shorts === 1 ? 'The Short Week' : `All ${num(shorts)} Short Weeks`}`, () => plant(fill.plantings, `Short weeks of ${cropWord(m.job.cropId)} filled`), { hook: 'short-fill' }) : null));
  }

  // ── drawing ──
  function draw() {
    if (!here()) return;
    const host = $('shortWrap'), back = root.LRFTowerSheets.held(host), top = host.scrollTop;
    read();
    if (!m.weeks.length) {
      add(clear(host), phone() ? P.phoneHead('Fill Short Weeks', { back: close }) : h('header.np-head', h('h1', 'Fill Short Weeks'), h('div.np-keys', P.key('', close, { icon: 'close', look: 'white', label: 'Close' }))),
        h('section.np-card.np-tw-none', h('p', m.job ? `Nothing of ${cropWord(m.job.cropId)} is left to pick this year.` : 'What was to be planted once more is not in the plan any more.')));
      return;
    }
    const w = week(), found = low(w) ? m.found.get(w) || null : null, shorts = m.weeks.filter(low).length, count = shorts ? `${num(shorts)} Short Week${shorts === 1 ? '' : 's'}` : 'No Short Weeks', what = `${cropWord(m.job.cropId)}, ${unit()} to pick each week`;
    const under = h('div.np-sw-least', h('b', 'Short Is Under'), P.stepper('Short is under', num(least()), unit(), step, { least: 1 }));
    if (phone()) add(clear(host), P.phoneHead('Fill Short Weeks', { note: `${what}. ${count}`, back: close }), card(w, found), under, legend(), board(w, found));
    else add(clear(host), h('header.np-head', h('div.np-sw-title', h('h1', 'Fill Short Weeks'), h('p', what)), legend(), h('b.np-sw-count', { dataset: { short: String(shorts > 0) } }, count), under, P.key('', close, { icon: 'close', look: 'white', label: 'Close' })), h('div.np-sw-two', board(w, found), card(w, found)));
    host.scrollTop = top;
    back();
    seek();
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
  function open({ day, bed = '', set = '' }) {
    Object.assign(ui, { from: { day, bed, set }, week: '', until: null });
    m = null;
    root.LRFSowView.openPage('short');
    $('shortWrap').scrollTop = 0;
  }
  // ── the ways in ──
  /** Where a planting of a tower or a crate is found again: { day } or { day, bed, set }. Null for any other, for one nothing is sold from, and where the year has no weeks left to fill. */
  function whereIs(p) {
    const eng = App.state.engine, r = p && eng.calc(p), crop = r && eng.crop(p.cropId);
    if (!r || crop.micro || !(r.harvestDays > 0) || !E.validDate(r.field)) return null;
    const day = E.d2s(E.validDate(r.planned) ? r.planned : r.field);
    const left = job => job && !job.personal && weeksFor(job.cropId);   // the crop the page is about is the one the day's towers, or the set, have most of
    if (eng.isTower(r.b)) return left(Short.jobOf(eng, { day, set: null })) ? { day } : null;
    if (!Crates.groupsOf(eng).some(b => b.id === p.bedId)) return null;
    const set = Crates.sets(eng, Crates.byDay(eng, p.bedId).get(day)).find(x => x.flowers.some(f => f.id === p.id));
    return set && left(Short.jobOf(eng, { day, set })) ? { day, bed: p.bedId, set: set.id } : null;
  }
  const key = (where, more) => P.key('Fill Short Weeks', () => open(where), { look: 'white', hook: 'short-weeks', ...more });
  root.LRFShortPage = { init, open, draw, whereIs, key, now: () => m, week, least };
})(window);
