/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* What the farm does (#1382): a switch for each part of the planner (js/features.js), with the dollars that go if it is left out, on the
 * farm's page (js/farmpage.js). A switch that is pressed only waits: under it stand the revenue by month and the crops that go, or come
 * back, and nothing is in the plan until the one green key, which names the part, is pressed. The dollars are the forecast's own
 * (js/forecast.js, goes): what would still be picked from today on. What is picked already stays counted, so it is on no switch.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, Parts = root.LRFParts, E = root.LRFEngine, F = root.LRFFeatures, FC = root.LRFForecast, UI = root.LRFUI, { h, num } = UI, { key } = Parts;
  const SIGNS = { greenhouses: 'houses', climate: 'sliders', water: 'drop', nursery: 'tray', towers: 'tower', crates: 'crate', restaurants: 'fork', pests: 'bug' };
  const EARNS = ['greenhouses', 'towers', 'crates'];   // the parts a crop can stand in
  const FEW = 5;                                       // crops listed before the rest are one line
  const many = (n, one) => `${num(n)} ${one}${n === 1 ? '' : 's'}`;
  const lower = f => f.name.charAt(0).toLowerCase() + f.name.slice(1);
  const round = n => Math.abs(n) >= 0.5;

  let waiting = {}, whole = false, asking = false;   // waiting: { key: on } not in the plan yet; whole: every crop that goes is listed
  const offered = () => F.rows(App.friendsFarm(), App.state.plan);
  const stands = f => (f.key in waiting ? waiting[f.key] : App.feature(f.key));

  /** What a part holds in this plan, in one figure; empty where it holds nothing yet. */
  function holds(part) {
    const { plan, engine } = App.state;
    if (part === 'climate') {
      const n = root.LRFHouseControls.records(root.LRFHousesData.filter(r => !r.offController), (plan.lrfNext || {}).houses).length;
      return n ? many(n, 'house') : '';
    }
    if (part === 'water') {
      const n = Object.keys(((plan.lrfNext || {}).waterFeed || {}).zones || {}).length;
      return n ? many(n, 'zone') : '';
    }
    if (part === 'greenhouses') {
      const n = new Set(plan.beds.filter(b => b.active !== false && F.partOf(engine, b) === part).map(b => b.gardenId)).size;
      return n ? many(n, 'house') : '';
    }
    if (part === 'nursery') {
      const n = engine.benchList().filter(b => b.active).length;
      return n ? (n === 1 ? '1 bench' : `${num(n)} benches`) : '';
    }
    if (part === 'restaurants') {
      const n = FC.buyers(plan).length;
      return n ? many(n, 'kitchen') : '';
    }
    if (part === 'pests') {
      const n = root.LRFPestsPage.record().filter(x => !x.walk).length;
      return n ? (n === 1 ? '1 entry' : `${num(n)} entries`) : '';
    }
    const n = plan.plantings.filter(p => p.bedId && F.partOf(engine, engine.bedOf(p.bedId)) === part).length;
    return n ? many(n, 'planting') : '';
  }
  /** The dollars a part would still bring in from today on. */
  const dollarsOf = part => (EARNS.includes(part) && App.feature(part) ? FC.goes(App.state.engine, part, E.today(), { year: App.planYear() }).worth : 0);

  /**
   * What the switches that wait do to the projected revenue: before and after by month, and each crop that goes or comes back; null where they
   * do nothing to it. The parts that go are taken out first and the ones that come back put in after, so a crop that stands in both is a line
   * in each, and what goes comes to what the switches say.
   */
  function moves() {
    const ask = { year: App.planYear(), use: 'commercial' }, now = App.state.engine, was = FC.kept(now, ask);
    const keys = way => Object.keys(waiting).filter(k => waiting[k] === way && App.feature(k) !== way), off = keys(false), on = keys(true);
    const next = parts => App.featuresAfter(Object.fromEntries(parts.map(k => [k, waiting[k]])));
    const kept = parts => FC.kept(App.engineAfter([{ kind: 'settings', before: App.state.plan.settings, after: next(parts).settings }]), ask);
    const less = off.length ? kept(off) : was, will = on.length ? kept([...off, ...on]) : less;
    const crops = [...cropsOf(was, less, off, false), ...cropsOf(less, will, on, true)].sort((a, b) => b.worth - a.worth || b.total - a.total);
    if (!crops.length) return null;
    const sum = m => m.rows.reduce((n, r) => n + r.worth, 0), byMonth = m => FC.MONTHS.map((_, k) => m.rows.reduce((n, r) => n + FC.sum(r.value, m.index(new Date(m.year, k, 1)), m.index(new Date(m.year, k + 1, 0))), 0));
    return { from: sum(was), to: sum(will), was: byMonth(was), will: byMonth(will), crops, picked: FC.goes(now, EARNS[0], E.today(), { year: App.planYear() }).picked };
  }
  /** The crops one forecast has more of than another, for the parts that make the difference: how much, what it is worth, and where it stands. */
  function cropsOf(was, will, parts, back) {
    const rows = new Map(), places = placesOf(parts);
    for (const [m, way] of [[was, -1], [will, 1]]) for (const r of m.rows) {
      const x = rows.get(r.key) || { back, cropId: r.cropId, name: r.name, unit: r.unit, group: r.group, color: r.color, places: places(r.cropId), total: 0, worth: 0 };
      x.total += (back ? way : -way) * r.total;
      x.worth += (back ? way : -way) * r.worth;
      rows.set(r.key, x);
    }
    return [...rows.values()].filter(x => round(x.worth) || Math.abs(x.total) > 0.05);
  }
  /** Where the crops of the parts in hand stand: each crop's gardens, the one with the most plantings first. */
  function placesOf(parts) {
    const { plan, engine } = App.state, by = new Map();
    for (const p of plan.plantings) {
      const bed = p.bedId && engine.bedOf(p.bedId), garden = bed && parts.includes(F.partOf(engine, bed)) && engine.gardenOf(bed);
      if (!garden) continue;
      const mine = by.get(p.cropId) || by.set(p.cropId, new Map()).get(p.cropId);
      mine.set(garden.name, (mine.get(garden.name) || 0) + 1);
    }
    return id => {
      const names = [...(by.get(id) || [])].sort((a, b) => b[1] - a[1]).map(x => x[0]);
      return names.length > 2 ? many(names.length, 'garden') : names.join(' and ');
    };
  }

  // ── the switches ──
  const made = new Map();
  const tiles = h('div.np-does-parts'), count = h('b'), heard = h('p.np-heard', { 'aria-live': 'polite' }), stay = h('p.np-does-stay', { hidden: true, role: 'status', dataset: { hook: 'parts-stay-open' } });   // heard: read out when a switch is pressed. stay: what a part left out does not stop
  const el = h('section.np-card.np-farm-card.np-does', { 'aria-label': 'What your farm does', dataset: { hook: 'farm-parts' } }, h('header', h('h2', 'What your farm does'), count), tiles, stay, heard);
  function part(f) {
    const id = `does-${f.key}`, note = h('small', { id: `${id}-note` }), worth = h('b.np-does-worth', { id: `${id}-worth` }), side = Parts.toggle(f.name, () => turn(f));
    side.dataset.hook = 'feature-switch';
    side.setAttribute('aria-describedby', `${id}-note ${id}-worth`);
    return { note, worth, side, el: h('div.np-does-part', { title: App.nurseryWord(f.line), dataset: { hook: 'feature-row', feature: f.key } }, Parts.icon(SIGNS[f.key]), h('b', f.name), note, worth, side) };
  }
  function turn(f) {
    const to = !stands(f);
    if (to === App.feature(f.key)) delete waiting[f.key];
    else waiting[f.key] = to;
    whole = false;
    draw();
  }
  /** Under a part's name: what it holds, and off, that it is kept. */
  function noteOf(f) {
    const what = holds(f.key);
    return stands(f) ? what || 'None yet' : what ? `${what} kept` : 'Off';
  }
  function drawParts(rows) {
    for (const f of rows) if (!made.has(f.key)) made.set(f.key, part(f));
    const els = rows.map(f => made.get(f.key).el), on = rows.filter(stands).length;
    if (els.length !== tiles.children.length || els.some((x, i) => x !== tiles.children[i])) tiles.replaceChildren(...els);
    el.hidden = !rows.length;
    count.textContent = `${on} of ${rows.length} on`;
    for (const f of rows) {
      const p = made.get(f.key), yes = stands(f), worth = dollarsOf(f.key), goes = !yes && App.feature(f.key);
      p.side.setAttribute('aria-checked', String(yes));
      Object.assign(p.el.dataset, { on: String(yes), goes: String(goes) });
      p.note.textContent = noteOf(f);
      p.worth.textContent = round(worth) ? `${goes ? '−' : ''}${UI.dollars(worth)}` : '';
    }
  }

  // ── what goes, or comes back ──
  const under = h('div.np-goes', { hidden: true, dataset: { hook: 'parts-goes' } });
  /** A month's dollars in as few letters as a column has room for. */
  const short = (n, fine) => (n < 50 ? `$${Math.round(n)}` : `${(n / 1000).toFixed(fine || n < 950 ? 1 : 0)}k`);
  /** The months from the first that earns to the last: what stays in green, and on top of it the piece that goes, or in a green line the piece that comes back. */
  function months(m) {
    const most = Math.max(...m.was, ...m.will, 1), on = m.was.map((v, i) => round(v) || round(m.will[i])), from = on.indexOf(true), to = on.lastIndexOf(true), today = E.today(), now = +today.slice(0, 4) === App.planYear() ? +today.slice(5, 7) - 1 : -1;
    const tall = v => `${(Math.max(0, v) / most * 100).toFixed(2)}%`;
    return h('div.np-goes-year', { role: 'img', 'aria-label': `Projected revenue by month: ${FC.MONTHS.slice(from, to + 1).map((name, k) => `${name} ${UI.dollars(m.was[from + k])}${round(m.will[from + k] - m.was[from + k]) ? ` to ${UI.dollars(m.will[from + k])}` : ''}`).join(', ')}` },
      FC.MONTHS.slice(from, to + 1).map((name, k) => {
        const was = m.was[from + k], will = m.will[from + k], stays = Math.min(was, will), piece = Math.abs(will - was), moved = round(piece), back = will > was;
        return h('div', { 'data-now': from + k === now, 'data-back': moved && back }, h('span', h('small', moved ? `${back ? '+' : '−'}${short(piece, true)}` : short(stays)), moved ? h('i', { style: { height: tall(piece) } }) : null,
          h('u', { style: { height: tall(stays) } }, moved && stays / most > 0.12 ? h('small', short(stays)) : null)), h('small', name.slice(0, 3)));
      }));
  }
  /** The rest of the crops. The key that is pressed goes, so the keyboard goes on at the first crop it brought. */
  function showAll() {
    whole = true;
    draw();
    under.querySelectorAll('.np-goes-crops > li')[FEW]?.focus({ preventScroll: true });
  }
  /** What some crops come to, by way: [{ back, by, word }], a way no dollar moves in left out (a flower with no price). */
  function ways(crops) {
    const by = back => crops.reduce((n, x) => n + (x.back === back ? x.worth : 0), 0);
    return [{ back: false, by: by(false), word: 'goes' }, { back: true, by: by(true), word: 'comes back' }].filter(x => round(x.by));
  }
  const saidWords = x => `${UI.dollars(x.by)} ${x.word}`;
  let drawnUnder = '';
  function drawUnder(m) {
    under.hidden = !m;
    const now = JSON.stringify(m && [m, whole]);
    if (now === drawnUnder) return;   // a redraw that changes nothing leaves the keyboard's place alone
    drawnUnder = now;
    if (!m) {
      heard.textContent = '';
      under.replaceChildren();
      return;
    }
    const goes = m.crops.some(x => !x.back), back = m.crops.some(x => x.back), both = goes && back, said = ways(m.crops), most = Math.max(...m.crops.map(x => x.worth), 1);
    const list = whole || m.crops.length <= FEW + 1 ? m.crops : m.crops.slice(0, FEW), rest = m.crops.slice(list.length);
    const title = round(m.to - m.from) ? `${UI.dollars(m.from)} to ${UI.dollars(m.to)}` : `Stays ${UI.dollars(m.to)}`, what = both ? 'What goes and comes back' : back ? 'What comes back' : 'What goes';
    const dollars = x => `${both && round(x.worth) ? (x.back ? '+' : '−') : ''}${UI.dollars(x.worth)}`;
    heard.textContent = `Projected revenue: ${title}. ${said.map(saidWords).join(', ')}`;
    under.replaceChildren(
      h('section.np-card', { 'aria-label': 'Projected revenue' }, h('header', h('h3', title), h('span', 'Projected revenue')), months(m),
        h('p.np-goes-sum', round(m.picked) ? h('span', h('b', UI.dollars(m.picked)), ' already picked, stays') : h('span'), h('span', said.map(x => h('b', { 'data-back': x.back }, saidWords(x)))))),
      h('section.np-card', { 'aria-label': what }, h('header', h('h3', what), back ? null : h('span', 'from today on')),
        h('ul.np-goes-crops', list.map(x => h('li', { 'data-back': x.back, tabindex: '-1' }, root.LRFThumbs.el({ cropId: x.cropId, color: x.color, label: x.name, size: 48 }), h('span', h('b', UI.cropName(x.name)), h('small', x.places)),
          h('span', FC.amount(x.total, x.unit, x.group)), h('i', { 'aria-hidden': 'true' }, h('u', { style: { width: `${x.worth / most * 100}%` } })), h('b', dollars(x))))),
        rest.length ? key(both ? [`${num(rest.length)} more`, ...ways(rest).map(saidWords)].join(', ') : `${many(rest.length, 'more crop')}, ${UI.dollars(rest.reduce((n, x) => n + x.worth, 0))}`, showAll, { hook: 'parts-more' }) : null));
  }

  // ── the one key that saves ──
  const keys = h('div.np-parts-keys', { hidden: true });
  const wanted = () => offered().filter(f => f.key in waiting);
  /** What the green key says: the part it leaves out or brings back, or how many are switched. */
  function saveWords(list) {
    const [one, ...more] = list;
    return more.length ? `Save ${list.length} changes` : `${waiting[one.key] ? 'Bring back' : 'Leave out'} ${lower(one)}`;
  }
  function save() {
    const changes = waiting, first = wanted()[0];
    waiting = {};
    if (!App.setFeatures(changes)) waiting = changes;
    draw();
    backTo(first);
  }
  function letGo() {
    const first = wanted()[0];
    waiting = {};
    draw();
    backTo(first);
  }
  /** Both keys go when one is pressed, so the keyboard goes back to the first switch that waited. */
  const backTo = f => made.get(f?.key)?.side.focus();
  let drawnKeys = '';
  function drawKeys(list) {
    const now = list.length ? saveWords(list) : '';
    keys.hidden = !list.length;
    if (now === drawnKeys) return;
    drawnKeys = now;
    keys.replaceChildren(...(list.length ? [key('Cancel', letGo, { look: 'white', hook: 'parts-cancel' }), key(now, save, { look: 'go', hook: 'parts-save' })] : []));
  }
  /** Beside a switch that waits, in the question on leaving: what it holds, and the dollars that go with it. */
  function whatOf(f) {
    const worth = dollarsOf(f.key), what = holds(f.key) && noteOf(f);
    return [what, !waiting[f.key] && round(worth) ? `−${UI.dollars(worth)}` : ''].filter(Boolean).join(', ');
  }
  /** Leaving the page with a switch waiting asks once: save it, leave without, or stay. */
  function ask(go, view) {
    const list = App.state.view === 'farm' && view !== 'farm' ? wanted() : [];
    if (!list.length) return false;
    if (asking) return true;
    asking = true;
    const done = how => {
      asking = false;
      dialog.close();
      dialog.remove();
      if (how === 'stay') return;
      if (how === 'save') save();
      else letGo();
      go();
    };
    const dialog = h('dialog.dialog.np.np-lay-leave', { id: 'partsLeave', 'aria-labelledby': 'partsLeaveTitle', oncancel: e => {
      e.preventDefault();
      done('stay');
    } }, h('h3', { id: 'partsLeaveTitle' }, `${saveWords(list)}?`), list.length > 1 ? h('ul', { dataset: { hook: 'parts-list' } }, list.map(f => h('li', Parts.icon(SIGNS[f.key]), h('b', `${f.name} ${waiting[f.key] ? 'on' : 'off'}`), h('small', whatOf(f))))) : h('p', 'Nothing is in the plan until you save it.'),
    h('div', key('Stay', () => done('stay'), { hook: 'parts-stay' }), key('Don’t save', () => done('drop'), { hook: 'parts-drop' }), key(saveWords(list), () => done('save'), { look: 'go', hook: 'parts-leave-save' })));
    document.body.append(dialog);
    dialog.showModal();
    dialog.querySelector('button:last-of-type').focus();
    return true;
  }

  /** What goes on though a part that waits is left out: said before it is saved. */
  function stays() {
    const said = [];
    // their links are the service's and not the plan's, so the switch can't shut them
    if (waiting.restaurants === false && root.LRFHarvestView.chefShown()) said.push('The kitchens’ own pages stay open. What they ask for or write waits, unseen, until Restaurants is back. To stop one, turn off its page on Kitchens first.');
    if (waiting.pests === false) {
      const m = root.LRFPestsPage.read();
      if (m.out.length || m.waits.length) said.push('What was sprayed still holds: until when to keep out and from when to pick go on being said until they end.');
      if (m.out.some(x => x.until === null) || m.waits.some(x => x.unknown)) said.push('One whose label was never entered holds until it is: enter it on Pests first.');
    }
    return said.join(' ');
  }

  function draw() {
    const rows = offered();
    for (const k of Object.keys(waiting)) if (!rows.some(f => f.key === k) || App.feature(k) === waiting[k]) delete waiting[k];   // switched meanwhile, by Undo or on another device
    const list = wanted(), words = stays();
    drawParts(rows);
    if (stay.textContent !== words) {
      stay.hidden = !words;
      stay.textContent = words;
    }
    drawUnder(list.length ? moves() : null);
    drawKeys(list);
    el.closest('.np-farm-page')?.toggleAttribute('data-goes', !under.hidden);
  }
  root.LRFFarmParts = { el, under, keys, draw, init: () => App.onLeave(ask) };
})(window);
