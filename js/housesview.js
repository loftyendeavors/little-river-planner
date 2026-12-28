/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Every house and the fields side by side, the first page of Houses (#1306): what matters most now, what needs a yes, what is the grower's to do, the
 * night ahead, and a column for each house with the same thing at the same height in all: air, doors, water, feed, crop health. A house's name opens
 * its own page (js/housepage.js). It is made from the shared parts (js/parts.js, css/page-houses.css) and works nothing out: the headline and what needs
 * the grower are js/climateview.js's, what the rules would set is js/climateboard.js's, the water's week js/farmweek.js's, the tanks js/dosatrons.js's.
 *
 * On a phone it is one line a house, with what needs a yes and the night behind two keys at the thumb.
 *
 * start(view) gives back { draw(), rest(), focus(id) }. view: host, HOUSE, SET, BOARD, HAND, houses(), stands(h), said() (the headline: { said, away }),
 * dismiss(yes), needs() ({ open, done }) and settle(item, how), press(item), night() ({ low, rows }), high(), out(), read() (ask again), note() (why there is
 * nothing to read, or null), readWords(), signIn(), open(id, part), page(name), weather().
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, E = root.LRFEngine, P = root.LRFParts, K = root.LRFClimateKit, C = root.LRFClimateCharts, H = root.LRFHouses, D = root.LRFDosatrons;
  const { h, s, num, day } = UI;
  const FINDS = 3, MINE = 3, WIDE = 2400, NARROW = 1500, LONG = 44;   // LONG: a headline of more letters is set smaller, so that it keeps to a few lines
  const phone = () => document.body.classList.contains('phone');
  const deg = v => `${Math.round(v)}°`;
  const plural = (n, one, many = one + 's') => `${num(n)} ${n === 1 ? one : many}`;
  const today = () => H.dateKey(Date.now());
  /** The Dosatrons that feed some gardens, or all of them with no ids, the one that needs a fill first: { d, look, say, more, rank }. How long a fill lasts is said by the fills that ran out before it. */
  function feeds(ids) {
    const b = App.state.plan.lrfNext?.waterFeed || {};
    return D.all(b).filter(d => !ids || D.bedsFed(b, App.state.plan, d.id).some(bed => ids.includes(bed.gardenId))).map(d => {
      const levels = D.tanksOf(d).map(t => D.level(b, t)), empty = levels.filter(l => l.state === 'empty').length, filled = levels.filter(l => l.state === 'full').map(l => l.at).sort().at(-1), usual = D.usualDays(levels.find(l => l.lasted.length)?.lasted);
      const gone = filled ? Math.max(0, Math.floor((Date.now() - Date.parse(filled)) / 864e5)) : null, left = usual === null || gone === null ? null : usual - gone;
      if (empty) return { d, rank: 0, look: 'hot', say: levels.length < 2 ? 'Fill it today' : 'Fill both today', more: D.outOfStep(b, d) ? 'The two are out of step' : 'Plain water until then' };
      if (left !== null) return { d, rank: 1 + Math.max(0, left), look: left < 1 ? 'amb' : null, say: left < 1 ? 'Due for a fill' : `About ${plural(left, 'day')} left`, more: `Day ${num(gone)} of about ${num(usual)}` };
      return { d, rank: 900, look: null, say: gone === null ? 'Fill not marked yet' : gone ? `Filled ${plural(gone, 'day')} ago` : 'Filled today', more: gone === null ? 'Mark it at the next fill' : 'How long it lasts is not known yet' };
    }).sort((x, y) => x.rank - y.rank);
  }
  const DOOR = () => s('svg', { class: 'np-icon', viewBox: '0 0 24 24', 'aria-hidden': 'true' }, s('path', { d: 'M3 4.5h18M5.5 4.5V20h5.5V4.5M13 4.5V20h5.5V4.5M9 12v1.5M15 12v1.5' }));
  /** Keeps the keyboard's place when the page is drawn again: the key by the same name takes it. */
  const named = (el, name, hook) => {
    el.dataset.at = name;
    if (hook) el.dataset.hook = hook;
    return el;
  };

  function start(view) {
    const { HOUSE, SET, BOARD, HAND } = view, { of } = HOUSE;
    const at = { part: '', sheet: '', done: false, all: false };   // part: on a phone, '' the houses, 'yes' or 'night'. sheet: 'air' or 'doors', open over the page
    const page = h('div.np.np-ov', { tabIndex: -1, hidden: true, dataset: { hook: 'houses-page' } });
    view.host.append(page);
    let box = null;       // the window over the page
    const paints = [];    // [box, draw(box)], drawn once the page has its widths

    // ── what the plan has of a place ──
    const water = () => App.feature('water');
    /** The fields: every garden outside that the farm shows. */
    function fields() {
      if (!water()) return [];
      const inside = [...view.houses().map(x => of.garden(x.id)), ...of.bare().map(r => of.garden(r.id))].filter(Boolean).map(g => g.id), shows = App.shows();
      return App.state.plan.gardens.filter(g => g && g.active !== false && shows.garden(g) && !inside.includes(g.id));
    }
    const zonesIn = (rows, ids) => rows.filter(r => r.gardens.some(id => ids.includes(id)));
    const RANK = { 'Too dry': 0, 'Getting dry': 1, 'Too wet': 2, Ideal: 3 }, LOOK = { 'Too dry': 'hot', 'Getting dry': 'amb', Ideal: 'go', 'Too wet': 'blu' };
    const byNeed = rows => [...rows].sort((a, b) => (RANK[a.now?.state] ?? 4) - (RANK[b.now?.state] ?? 4) || (a.ends?.level ?? 999) - (b.ends?.level ?? 999));
    const zoneName = z => root.LRFWaterWeekView.shortName(z);
    const minutes = w => (w.minutesADay == null ? '' : w.runsADay > 3 ? `${num(w.minutesARun)} min × ${num(w.runsADay)} runs a day` : `${num(w.minutesADay)} min a day`);
    const findsIn = ids => ids.flatMap(id => root.LRFTodayFarm.findsOf(id, today()).map(f => ({ ...f, gardenId: id }))).sort((a, b) => b.worse - a.worse || b.date.localeCompare(a.date));

    // ── one thing in a column ──
    const cell = (kind, press, ...body) => (press ? h('button.np-ov-cell', { type: 'button', onclick: press, dataset: { cell: kind } }, body) : h('div.np-ov-cell', { dataset: { cell: kind } }, body));
    /** One cell over several lines of the page, where a place has one thing to say of them all. */
    const over = (el, lines) => {
      el.style.gridRow = `span ${lines}`;
      return el;
    };
    const said = (words, look, more) => [h('b', { 'data-look': look }, words), more ? h('small', more) : null];
    /** Opens water under the word it was pressed for, Houses or Field: they are two words in the bar. */
    const wet = (word, open) => () => {
      App.state.waterWord = word;
      open();
    };
    const week = () => {
      const w = root.LRFWaterView.forToday();
      if (w) w.open();
      else if (phone()) root.LRFSowView.openWater();
      else App.setView('water');
    };
    const toWater = id => wet('houses', () => root.LRFWaterView.openGarden(id)), toWeek = wet('houses', week), toFields = () => (phone() ? root.LRFSowView.openPage('fields') : App.setView('fields'));
    const toFeed = wet('houses', () => root.LRFWaterView.openDosatrons('feed'));
    const walk = id => root.LRFWalkView.open(id);

    /** How damp the air is and was: read now, and the hours of the last day it was over 85%. */
    function damp(x) {
      if (!K.hasHum(x)) return 'Humidity is not read here';
      const last = K.lastDay(x, C.DAMP);
      return [x.now.rh === null ? '' : `${Math.round(x.now.rh)}% humidity`, last && last.damp ? `over ${C.DAMP}% for ${plural(last.damp, 'hour')}` : ''].filter(Boolean).join(', ') || 'No humidity reading';
    }
    const isOld = x => !x.now || H.isOld(x, Date.now());
    const wordOf = (x, st = H.state(x, Date.now())) => (st.level !== 'ok' ? st.word : x.now.heatOn ? 'Heating' : 'Well');
    function airCell(x) {
      const st = H.state(x, Date.now()), old = isOld(x), other = K.otherHeat(x), name = K.viewName(x), piloted = BOARD.pilotSays(x), look = old ? 'old' : st.level === 'alert' ? 'alert' : null;
      const el = cell('air', null, P.dial({ name, tempF: old ? null : x.now.tempF, ...view.stands(x) }));
      if (look) el.dataset.look = look;
      if (old) {
        el.append(h('b', { 'data-look': 'hot' }, x.now ? `No reading since ${of.readAt(x)}` : 'No reading'), h('small', [x.now ? `It was ${deg(x.now.tempF)} then.` : '', other ? (x.ownThermostatF !== null ? `The boiler’s own thermostat still holds about ${deg(other.atF)}.` : `The backup heater still starts at ${deg(other.atF)}.`) : ''].filter(Boolean).join(' ')),
          named(P.key('Read again', view.read), 'read.' + x.id));
        return el;
      }
      el.append(h('b', { 'data-look': st.level === 'ok' ? 'go' : st.level === 'watch' ? 'amb' : null }, wordOf(x, st)), h('small', damp(x)), ...(piloted ? [h('small', piloted)] : []));
      if (innerWidth >= WIDE && !phone()) el.append(chart(x));
      return el;
    }
    /** The last 24 hours of a house, on one scale for all of them. */
    function chart(x) {
      const el = h('div.np-ov-spark');
      paints.push([el, () => C.drawSpark(el, x)]);
      return el;
    }
    /** The doors in a line: how they stand and what to do about it. A house kept shut by its net says so. */
    function doorsOf(id, x) {
      if (x) return HAND.doors(id);
      const { gear } = root.LRFHouseControls.records(root.LRFHousesData.filter(r => r.id === id), (App.state.plan.lrfNext || {}).houses)[0];
      return gear.doors && gear.net ? { say: gear.doors.n === 1 ? 'Its door stays shut' : 'Its doors stay shut', why: 'Netted against insects', rows: [] } : null;
    }
    /** The shade cloth in a word or two: what to do about it when its day is past, else that it is on; null with nothing to say. */
    function clothOf(id) {
      const c = HAND.cloth(id);
      return c && (c.late || c.isOn) ? { say: c.late ? c.say : 'Cloth on', late: c.late } : null;
    }
    const doorsCell = (id, x) => {
      const m = doorsOf(id, x), c = x && clothOf(id), cloth = c ? h('small', { 'data-look': c.late ? 'hot' : null }, c.say) : null;
      return m ? cell('doors', () => view.open(id), DOOR(), h('span', said(m.say, m.warn ? 'hot' : null, m.why), cloth)) : cell('doors', c ? () => view.open(id) : null, said('No door is set up', 'mut'), cloth);
    };
    /** A place's water: its driest zone on the scale from dry to wet, the others by name. */
    function waterCell(rows, id) {
      const [z, ...rest] = byNeed(rows);
      if (!z) return cell('water', toWater(id), said('No zone here', 'mut', 'Watered by hand'));
      if (!z.now) return cell('water', toWater(z.gardenId), said(zoneName(z), null, z.why[0]?.text || 'Not worked out yet'), h('small', minutes(z.thisWeek)));
      const dry = z.now.state !== 'Too dry' && z.ends && z.ends.state === 'Too dry', was = z.lastWeek, moved = was && was.minutesADay !== null && z.thisWeek.minutesADay !== null && was.minutesADay !== z.thisWeek.minutesADay ? `, was ${num(was.minutesADay)}` : '';
      return cell('water', toWater(z.gardenId), h('b', { 'data-look': dry ? 'hot' : LOOK[z.now.state] }, `${zoneName(z)}: ${dry ? 'dry by Sunday' : z.now.state.toLowerCase()}`), of.bandOf(z.now.state, z.now.level, z.refill), h('small', minutes(z.thisWeek) + moved),
        rest.slice(0, 3).map(r => h('small.np-ov-more', h('span', zoneName(r)), h('i', { 'data-look': r.now ? LOOK[r.now.state] : null }, r.now ? r.now.state : 'Not known'))), rest.length > 3 ? h('small', `${plural(rest.length - 3, 'more zone')}`) : null);
    }
    /** A place's water, feed and crop health: its two or three cells, by the lines they stand on. */
    function wetCells(rows, ids, waterCell, press, walkTo, places) {
      const bare = !rows.length && !feeds(ids).length;
      return bare ? { water: over(cell('water', press, said('Watered and fed by hand', null, 'No zone and no tank here')), 2), health: healthCell(ids, walkTo, places) } : { water: waterCell(rows), feed: feedCell(ids), health: healthCell(ids, walkTo, places) };
    }
    function feedCell(ids) {
      const [f, ...rest] = feeds(ids);
      return f ? cell('feed', toFeed, said(f.say, f.look, `${f.d.name}. ${f.more}`), rest.length ? h('small', `${plural(rest.length, 'more tank')}`) : null) : cell('feed', toFeed, said('No tank here', 'mut', 'Fed by hand, or not said yet'));
    }
    function healthCell(ids, press, places) {
      const finds = findsIn(ids), walked = ids.some(id => root.LRFWalkLog.walks(App.state.plan.lrfNext?.waterFeed, id).length);
      if (!finds.length) return cell('health', press, said(walked ? 'Nothing open' : 'Not walked yet', walked ? 'go' : 'mut', walked ? 'from the farm walk' : ''));
      return cell('health', press, finds.slice(0, FINDS).map(f => h('p.np-ov-more', h('b', f.name), h('small', { 'data-look': f.worse ? 'hot' : null }, places ? H.short(App.state.plan.gardens.find(g => g.id === f.gardenId)) : f.said))), finds.length > FINDS ? h('small', `${num(finds.length - FINDS)} more`) : null);
    }

    // ── the fields' column ──
    function outCell() {
      const out = view.out(), high = view.high(), low = view.night().low, yesterday = view.high(+E.addDays(new Date(), -1)), figure = (words, v) => (v == null ? null : h('p', h('small', words), h('b', deg(v)))), when = out && out.tag ? out.tag : 'now';   // a forecast and an old reading say what they are
      return h('div.np-ov-cell.np-ov-out', { dataset: { cell: 'air' } }, h('small', high === null ? `Outside, ${when}` : 'Outside today'), h('strong', high === null ? (out ? deg(out.v) : '–') : deg(high)), h('small', high === null ? (out ? '' : 'No forecast') : 'the high'),
        h('div', high === null ? null : figure(when[0].toUpperCase() + when.slice(1), out && out.v), figure('Tonight', low && low.v), figure('Yesterday', yesterday)), K.W ? named(P.key('Full forecast', view.weather), 'forecast', 'climate-weather') : null);
    }
    /** The outside zones: how many go too dry by Sunday, and the driest one's week, a bar a day over its dry line. */
    function fieldsWater(rows) {
      const known = rows.filter(r => r.now && r.ends), dry = known.filter(r => r.now.state === 'Too dry' || r.ends.state === 'Too dry'), [z] = byNeed(known).sort((a, b) => a.ends.level - a.refill - (b.ends.level - b.refill));
      if (!rows.length) return cell('water', toFields, said('No zone here', 'mut', 'Watered by hand'));
      if (!z) return cell('water', toFields, said(plural(rows.length, 'zone'), null, rows[0].why[0]?.text || 'Not worked out yet'));
      const days = z.days.slice(-7);
      return cell('water', toFields, h('b', { 'data-look': dry.length ? 'hot' : 'go' }, dry.length ? `${plural(dry.length, 'zone')} too dry by Sunday` : 'No zone too dry by Sunday'),
        h('span.np-ov-week', { role: 'img', 'aria-label': `${z.name}: ${days.map(d => `${day(E.s2d(d.date))} ${Math.round(d.pctFull)}%`).join(', ')}. Under ${Math.round(z.refill)}% it is too dry`, style: { '--dry': z.refill / 100 } },
          days.map(d => h('span', { 'data-now': d.date === today(), 'data-dry': d.pctFull < z.refill, 'data-ahead': d.date > today() }, h('i', { style: { height: `${Math.max(3, Math.min(100, d.pctFull))}%` } }), h('small', E.s2d(d.date).toLocaleDateString('en-US', { weekday: 'narrow' }))))), h('small', `Driest: ${z.name}`));
    }

    // ── the columns ──
    /** Every place as a column: { id, name, sub, pic, press, cells: { air, doors, water, feed, health } }. */
    function places(rows) {
      const waters = water(), out = fields(), ids = out.map(g => g.id);
      const list = [...view.houses().map(x => [x.id, x]), ...of.bare().map(r => [r.id, null])].map(([id, x]) => {
        const g = of.garden(id), name = x ? K.viewName(x) : g.name;
        return { id, name, sub: g ? of.crops(id) : '', pic: P.houseOf(name), press: () => view.open(id), cells: { air: x ? airCell(x) : cell('air', null, P.houseOf(name), said('No thermometer yet', null, 'Its air is not read')), doors: doorsCell(id, x),
          ...(g ? wetCells(zonesIn(rows, [g.id]), [g.id], mine => waterCell(mine, g.id), toWater(g.id), () => view.open(id)) : waters ? { water: over(cell('water', null, said('Not in the plan', 'mut')), 3) } : null) } };
      });
      const outside = { id: 'fields', name: out.length ? 'Fields' : 'Outside', sub: out.length ? plural(out.length, 'garden') : 'by the forecast', press: out.length ? toFields : null,
        cells: { air: over(outCell(), 2), ...(out.length ? wetCells(zonesIn(rows, ids), ids, fieldsWater, toFields, () => walk(findsIn(ids)[0]?.gardenId), true) : waters ? { water: over(cell('water'), 3) } : null) } };
      return [...list, outside];
    }
    const ROWS = () => [['air', 'Air', () => openSheet('air')], ['doors', 'Doors', () => openSheet('doors')], ...(water() ? [['water', 'Water', toWeek], ['feed', 'Feed', toFeed], ['health', 'Health', () => walk()]] : [])];
    function columns(rows) {
      const list = places(rows), lines = ROWS();
      return h('div.np-ov-cols', { style: { '--cols': list.length, '--lines': lines.length } }, h('div.np-ov-corner', readKey()), lines.map(([key, words, press], i) => named(h('button.np-ov-line', { type: 'button', style: { gridRow: i + 2 }, onclick: press }, words, P.icon('right')), 'line.' + key)),
        list.map((p, i) => h('section.np-ov-col', { style: { gridColumn: i + 2 }, 'aria-label': p.name, dataset: { hook: 'climate-card', place: p.id } },
          named(h(p.press ? 'button.np-ov-name' : 'div.np-ov-name', p.press ? { type: 'button', onclick: p.press, 'aria-label': `Open ${p.name}` } : {}, h('span', h('b', p.name, p.press ? P.icon('right') : null), p.sub ? h('small', p.sub) : null), p.pic || null), 'name.' + p.id),
          lines.map(([key]) => p.cells[key] && (p.cells[key].type === 'button' ? named(p.cells[key], `cell.${p.id}.${key}`) : p.cells[key])))));
    }

    // ── what matters most now, and what waits for the grower ──
    /** The key that brings the headline back stands where the one that put it away was. */
    function putAway(yes) {
      view.dismiss(yes);
      page.querySelector(`[data-at="${yes ? 'back' : 'away'}"]`)?.focus({ preventScroll: true });
    }
    /** The headline on a card: green for a thing to do, orange red for trouble, white where all is well. */
    function lead() {
      const { said: s, away } = view.said(), { open } = view.needs();
      if (!s) return null;
      if (away) return h('section.np-card.np-ov-away', { 'aria-label': 'Put away' }, h('p', s.short || 'The headline is put away until tomorrow'), named(P.key('Show', () => putAway(false), { look: 'quiet' }), 'back', 'climate-headline-back'));
      const item = open.find(i => i.id === s.item && i.wx), id = s.takes.map(t => view.houses().find(x => t.startsWith(x.id + '-'))).find(Boolean)?.id;
      return h('section.np-ov-lead', { 'data-look': s.level, 'data-long': s.text.length > LONG, 'aria-label': 'What matters most now', dataset: { hook: 'climate-headline' } }, h('h2', { role: 'status' }, s.text), s.more ? h('p', s.more) : null,
        h('div.np-ov-keys', s.takes.includes('all-silent') ? named(P.key('Read again', view.read, { look: 'white' }), 'lead.read') : item ? named(P.key('Done', () => view.settle(item, 'done'), { look: 'white', label: `Done: ${item.title}` }), 'lead.done') : id ? named(P.key(`Open ${K.viewName(view.houses().find(x => x.id === id))}`, () => view.open(id), { look: 'white' }), 'lead.open') : null,
          named(P.key('Not today', () => putAway(true), { look: 'quiet', label: 'Not today. It comes back when something else matters more, or tomorrow.' }), 'away', 'climate-headline-away')));
    }
    const yesRow = (title, words, key, press) => h('div.np-ov-row', { dataset: { hook: 'houses-yes' } }, h(press ? 'button' : 'p', press ? { type: 'button', onclick: press, dataset: { at: 'open.yes.water' } } : {}, h('b', title), words ? h('small', words) : null), key);
    /** What can be answered with one press: the water's extra run and its week, and what the rules would set in each house. Nothing is sent before. */
    function yeses() {
      const out = [], w = water() ? root.LRFWaterView.forToday() : null;
      if (w && w.extra) out.push(yesRow(w.extra.count > 1 ? plural(w.extra.count, 'zone') : w.name, `${w.extra.spread} min more ${w.extra.on === 'today' ? 'today' : `on ${w.extra.on}`}`, named(P.key(w.extra.count > 1 ? 'Approve all' : 'Approve', w.approve, { look: 'pale', shut: w.shut, label: 'Approve the extra run' }), 'yes.water', 'houses-approve-water'), toWeek));
      else if (w && w.week) out.push(yesRow('The week’s water', `${plural(w.week, 'zone')} to approve`, named(P.key('Open', toWeek), 'yes.week')));
      for (const x of view.houses()) {
        const asked = isOld(x) ? null : of.asks(x);
        if (!asked) continue;
        const { list, still, press } = asked, [m] = list, moves = m.to !== undefined && m.from !== undefined ? `, ${deg(m.from)} to ${deg(m.to)}` : '';
        out.push(h('div.np-ov-row', { dataset: { hook: 'climate-moves', house: x.id } }, h('button', { type: 'button', onclick: () => view.open(x.id), dataset: { at: 'open.yes.' + x.id } }, h('b', `${K.viewName(x)}: ${list.length > 1 ? plural(list.length, 'change') : m.title + moves}`), h('small', list.length > 1 ? list.map(q => q.title).join(', ') : `${m.why}.`)),
          named(P.key('Leave', () => {
            asked.leave();
            draw();
          }, { look: 'quiet', label: `Leave it: ${K.viewName(x)}` }), 'leave.' + x.id), named(P.key('Accept', press, { look: 'pale', shut: still, label: `Accept for ${K.viewName(x)}` }), 'accept.' + x.id, 'climate-accept')));
      }
      return out;
    }
    const ring = (words, done, press, name) => named(h('button.np-ov-ring', { type: 'button', 'aria-label': words, 'aria-pressed': String(done), onclick: press }, done ? P.icon('tick') : null), name);
    /** What only the grower can do or check, each with a ring to tick; what the headline says is not said again here. */
    function todos() {
      const { open } = view.needs(), { said: s, away } = view.said(), led = s && !away ? s.takes : [];
      const rows = open.filter(i => !led.includes(i.id)).map(i => {
        const x = i.house && view.houses().find(q => q.id === i.house), title = (x && !i.title.includes(K.viewName(x)) ? `${K.viewName(x)}: ` : '') + i.title;
        return h('div.np-ov-row', { 'data-look': i.level === 'alert' ? 'hot' : null, dataset: { hook: 'climate-need' } }, ring(`Done: ${i.title}`, false, () => view.settle(i, 'done'), 'done.' + i.id), h(i.wx || i.house ? 'button' : 'p', i.wx || i.house ? { type: 'button', onclick: () => view.press(i), dataset: { at: 'open.' + i.id } } : {}, h('b', title), h('small', i.text.split(/(?<=[.!?]) /)[0])),
          named(P.key('Not today', () => view.settle(i, 'gone'), { look: 'quiet', label: `Not today: ${i.title}` }), 'gone.' + i.id));
      });
      const tanks = water() ? D.all(App.state.plan.lrfNext?.waterFeed || {}).filter(d => D.tanksOf(d).some(t => D.level(App.state.plan.lrfNext.waterFeed, t).state === 'empty')) : [];
      return [...rows, ...tanks.map(d => h('div.np-ov-row', h('p', h('b', `Fill ${d.name}`), h('small', D.outOfStep(App.state.plan.lrfNext.waterFeed, d) ? 'Fill both tanks: the two are out of step' : 'Empty')), named(P.key('Open the fill', () => root.LRFWaterView.openDosatrons('feed', d.id)), 'fill.' + d.id)))];
    }
    /** The first few of what is the grower's to do, and a key for the rest. */
    function some(rows) {
      if (at.all || rows.length <= MINE + 1) return rows;
      return [...rows.slice(0, MINE), named(P.key(`${num(rows.length - MINE)} more`, () => {
        at.all = true;
        draw();
      }, { look: 'quiet' }), 'more')];
    }
    function doneToday() {
      const { done } = view.needs();
      if (!done.length) return null;
      const fold = named(P.key(`Done today: ${num(done.length)}`, () => {
        at.done = !at.done;
        draw();
      }, { look: 'quiet' }), 'done', 'climate-done');
      fold.setAttribute('aria-expanded', String(at.done));
      return [fold, at.done ? done.map(i => h('div.np-ov-row', { 'data-done': true, dataset: { hook: 'climate-need' } }, ring(`Mark not done: ${i.title}`, true, () => view.settle(i, ''), 'undo.' + i.id), h('p', h('b', i.title)))) : null];
    }
    function waits() {
      const go = phone() || !water() ? null : named(P.key('Start the walk', () => walk()), 'walk'), yes = yeses(), mine = todos(), done = doneToday(), asks = yes.length || !(mine.length || done);
      return h('section.np-card.np-ov-waits', { 'aria-label': 'Needs a yes, and yours to do', dataset: { hook: 'climate-needs' } }, asks ? h('header', h('h3', 'Needs a yes'), h('span', yes.length ? 'nothing is sent before' : 'nothing now')) : null, yes, mine.length || done ? h('h3', 'Yours to do') : null, some(mine), done, go);
    }
    function night() {
      const { low, rows } = view.night(), warm = rows.filter(r => r.held), known = rows.filter(r => r.v !== null), says = !known.length ? 'No forecast covers tonight.' : !warm.length ? 'No house needs heat.' : warm.length === rows.length && rows.length > 1 ? 'Every house needs heat.' : `${new Intl.ListFormat('en').format(warm.map(r => r.name))} ${warm.length > 1 ? 'need' : 'needs'} heat.`;
      return h('section.np-card.np-ov-night', { 'aria-label': 'Tonight', dataset: { hook: 'climate-night' } }, h('header', h('h3', 'Tonight'), low ? h('span', `${deg(low.v)} outside, ${low.when}`) : null), h('p', says), known.length ? rows.map(r => h('div.np-ov-row', h('p', h('b', r.name), h('small', [r.by, r.from].filter(Boolean).join(' '))), h('strong', { 'data-look': r.v !== null && r.v <= 34 ? 'hot' : null }, r.v === null ? '–' : deg(r.v)))) : null,
        known.length ? h('small', 'The lowest inside, estimated from the forecast') : null);
    }
    /** What is changed in a house and not sent, with its Send: one bar a house, over the foot of the page. */
    const bars = () => h('div.np-ov-sends', view.houses().map(x => {
      const bar = h('section.np-hs-send', { 'aria-label': `${K.viewName(x)}: changed and not sent`, dataset: { hook: 'houses-send' } });
      if (!x.settings || !SET.offered() || !BOARD.send(x, bar)) return null;
      bar.prepend(h('b', K.viewName(x)));
      return bar;
    }).filter(Boolean));

    // ── the windows over the page: every house's day, and every door ──
    function airBody() {
      return view.houses().map(x => {
        const d = K.dayStats(x, Date.now()), last = K.lastDay(x, C.DAMP), v = K.valuesAt(x, Date.now()) || {}, old = isOld(x), figure = (words, n) => h('p', h('small', words), h('b', n));
        return h('section.np-ov-day', { 'aria-label': K.viewName(x) }, h('header', h('h3', K.viewName(x)), h('span', old ? (x.now ? `No reading since ${of.readAt(x)}` : 'No reading') : K.headline(x).text)),
          h('div.np-facts', old ? null : figure('Inside', deg(x.now.tempF)), d.max === null ? null : figure('High today', deg(d.max)), d.min === null ? null : figure('Low today', deg(d.min)), last ? figure('24-hour average', deg(last.meanF)) : null, !old && v.dew != null ? figure('Dew point', deg(v.dew)) : null,
            last && last.hours ? figure(`Over ${C.DAMP}% humidity`, `${num(last.damp)} of ${num(last.hours)} h`) : null, d.usd != null ? figure('Gas today', K.money(d.usd)) : null), chart(x));
      });
    }
    const clothLine = id => {
      const c = clothOf(id);
      return c ? h('p', { 'data-look': c.late ? 'hot' : null }, c.say) : null;
    };
    function doorsBody() {
      const rows = view.houses().map(x => [x, HAND.doors(x.id)]).filter(([, m]) => m);
      return rows.length ? rows.map(([x, m]) => h('section.np-ov-day', { 'aria-label': K.viewName(x) }, h('header', h('h3', K.viewName(x)), h('span', { 'data-look': m.warn ? 'hot' : null }, m.say)), clothLine(x.id), m.rows.map(d => {
        const scale = P.scale(`${K.viewName(x)}, ${d.name === 'Door' ? 'door' : `${d.name.toLowerCase()} door`}`, root.LRFClimateHand.FAR, { chosen: d.known ? d.far : null, choose: d.set });
        scale.querySelectorAll('button').forEach(b => named(b, `${x.id}.${d.end}.${b.dataset.word}`));
        return h('div.np-hs-row', h('p', h('b', d.name), h('small', d.since), d.undo ? named(P.key('Undo', d.undo, { look: 'quiet' }), `${x.id}.${d.end}.undo`) : null), scale);
      }), m.rows.length ? null : h('p', m.why))) : h('p', 'No house has a door set up.');
    }
    function openSheet(which) {
      at.sheet = which;
      drawSheet();
    }
    function shutSheet() {
      at.sheet = '';
      if (!box) return;
      box.close();
      box.remove();
      box = null;
    }
    /** The window, drawn again where it stands. While a door is slid under a finger it waits: the press that ends it draws it. */
    function drawSheet() {
      if (!at.sheet || (box && box.querySelector('[data-held]'))) return;
      const air = at.sheet === 'air', body = h('div.np-ov-days', air ? airBody() : doorsBody());
      if (!box) {
        box = P.sheet(air ? 'The last 24 hours' : 'Doors', { note: h('small', air ? 'Every house on one scale' : 'You move them. Mark how each one stands'), close: shutSheet, hook: 'houses-' + at.sheet }, body);
        box.classList.add('np-ov-sheet');
        document.body.append(box);
        box.showModal();
      } else {
        const kept = document.activeElement?.dataset?.at, stood = box.querySelector('.np-ov-days').scrollTop;
        box.querySelector('.np-ov-days').replaceWith(body);
        body.scrollTop = stood;
        if (kept) box.querySelector(`[data-at="${CSS.escape(kept)}"]`)?.focus({ preventScroll: true });
      }
      paint();
    }

    // ── the page ──
    function paint() {
      for (const [el, run] of paints.splice(0)) if (el.isConnected) run();
    }
    const readKey = () => {
      const { words, look } = view.readWords();
      return named(h('button.np-ov-read', { type: 'button', 'data-look': look, title: 'When the houses were last read. Press to look again.', onclick: view.read }, words), 'again', 'climate-read');
    };
    /** Why there is nothing to read, or why what is shown was read before. */
    function notice() {
      const n = view.note();
      return n ? h('section.np-card.np-ov-note', { role: 'status', dataset: { hook: 'climate-note' } }, h('p', n.text), n.act ? named(P.key(n.act === 'signin' ? 'Cloud sync…' : 'Try again', n.act === 'signin' ? view.signIn : view.read, { look: 'go' }), 'note') : null) : null;
    }
    function laptop(rows) {
      if (!view.houses().length) return [P.head('Houses', {}), notice()];
      return [HOUSE.bar('all', 'now', id => id !== 'all' && view.open(id), part => part !== 'now' && view.page(part)), notice(), h('div.np-ov-page', { 'data-stacked': innerWidth < NARROW }, h('div.np-ov-side', lead(), waits(), night()), columns(rows)), bars()];
    }
    /** The houses at the top of a phone, each with its temperature: the farm in one look. */
    const strip = list => h('div.np-ov-strip', list.filter(p => p.pic).map(p => {
      const x = view.houses().find(q => q.id === p.id), old = !x || isOld(x), st = x && H.state(x, Date.now());
      return named(h('button', { type: 'button', onclick: p.press, 'aria-label': `Open ${p.name}${old ? '' : `, ${deg(x.now.tempF)}`}` }, old ? h('small', { 'data-look': x ? 'hot' : null }, 'no reading') : h('strong', { 'data-look': st.level === 'ok' ? null : 'hot' }, deg(x.now.tempF)), P.houseOf(p.name)), 'strip.' + p.id);
    }));
    /** A house or the fields on one line of a phone: how it stands and, of its water, what is not as it should be. */
    function phoneLine(p, x, rows) {
      const st = x && H.state(x, Date.now()), g = of.garden(p.id), mine = zonesIn(rows, p.id === 'fields' ? fields().map(f => f.id) : g ? [g.id] : []), tooDry = mine.filter(r => r.now?.state === 'Too dry' || r.ends?.state === 'Too dry').length, [z] = byNeed(mine), tip = x && HAND.doors(p.id), cloth = x && clothOf(p.id), hand = tip && tip.warn ? tip.say : cloth && cloth.late ? cloth.say : '';
      const soil = tooDry ? `${plural(tooDry, 'zone')} too dry by Sunday` : z && z.now ? (z.now.state === 'Ideal' ? 'Water is ideal' : `${zoneName(z)}: ${z.now.state.toLowerCase()}`) : '';
      const words = [x ? (isOld(x) ? (x.now ? `No reading since ${of.readAt(x)}` : 'No reading') : wordOf(x, st)) : '', hand || soil].filter(Boolean).join('. ') || p.sub;
      return named(h('button.np-hs-go', { type: 'button', onclick: p.press, 'data-look': st && st.level === 'alert' ? 'alert' : null, dataset: { hook: 'climate-card', place: p.id } }, h('span', h('b', p.name), h('small', { 'data-look': (st && st.level !== 'ok') || hand || tooDry ? 'hot' : null }, words)), P.icon('right')), 'name.' + p.id);
    }
    const goLine = (words, note, press, name, hook) => named(h('button.np-hs-go', { type: 'button', onclick: press }, h('span', h('b', words), h('small', note)), P.icon('right')), name, hook);
    function phonePage(rows) {
      const any = view.houses().length > 0, back = () => turn(''), high = view.high(), asks = any ? yeses().length : 0, mine = any ? todos().length : 0;
      if (any && at.part) return [P.phoneHead(at.part === 'yes' ? 'Waits for you' : 'Tonight', { back }), h('div.np-hs-stack', at.part === 'yes' ? waits() : [night(), h('section.np-card', outCell())]), bars()];
      const top = [P.phoneHead('Houses', { note: any ? h('span', high === null ? null : `Outside to ${deg(high)} today. `, readKey()) : null }), P.phoneSides('climate')];
      if (!any) return [top, h('div.np-hs-stack', notice())];
      const list = places(rows).filter(p => p.press), houses = view.houses(), xOf = id => houses.find(x => x.id === id);
      const thumb = [[asks || !mine ? 'Needs a yes' : 'Yours to do', 'yes', asks + mine], ['Tonight', 'night', 0], ...(water() ? [['Walk', 'walk', 0]] : [])].map(([words, part, n]) => named(P.key([words, n ? h('i.np-ov-count', num(n)) : null], () => (part === 'walk' ? walk() : turn(part)), { look: 'white', big: true }), 'part.' + part));
      return [top, strip(list), h('div.np-hs-stack', notice(), lead(), list.map(p => phoneLine(p, xOf(p.id), rows)), goLine('The last 24 hours', 'Every house on one scale', () => openSheet('air'), 'line.air'), goLine('Doors', 'Mark how each one stands', () => openSheet('doors'), 'line.doors'),
        goLine('This season’s settings', 'Moved from last season’s record', () => view.page('season'), 'season', 'climate-page-season'), goLine('Set up', 'What each house has', () => view.page('setup'), 'setup', 'climate-page-setup')), bars(), h('nav.np-hs-thumb', { 'aria-label': 'Of the houses' }, thumb)];
    }
    function turn(part) {
      at.part = part;
      draw();
      page.scrollTop = 0;
      page.focus({ preventScroll: true });
    }
    function draw() {
      const rows = water() && view.houses().length ? root.LRFWaterWeekView.week().rows : [], stood = page.scrollTop, kept = document.activeElement && page.contains(document.activeElement) ? document.activeElement.dataset.at : '';
      page.hidden = false;
      page.toggleAttribute('data-phone', phone());
      paints.length = 0;
      page.replaceChildren(...(phone() ? phonePage(rows) : laptop(rows)).flat(3).filter(Boolean));
      paint();
      page.scrollTop = stood;
      if (kept) page.querySelector(`[data-at="${CSS.escape(kept)}"]`)?.focus({ preventScroll: true });
      drawSheet();
    }
    /** Another page stands in its place. */
    function rest() {
      page.hidden = true;
      page.replaceChildren();
      shutSheet();
    }
    /** Escape on a phone: from what needs a yes or the night back to the houses. */
    function back() {
      if (page.hidden || !at.part) return false;
      turn('');
      return true;
    }
    SET.onDraw(() => {
      if (!page.hidden) draw();
    });
    let width = innerWidth;
    root.addEventListener('resize', () => {
      if (width === innerWidth || page.hidden) return;   // a phone's bars come and go with no change of width
      width = innerWidth;
      draw();
    });
    return { draw, rest, back, shown: () => !page.hidden, focus: id => page.querySelector(`[data-at="${CSS.escape('name.' + id)}"]`)?.focus({ preventScroll: true }) };
  }
  root.LRFHousesView = { start, feeds };
})(window);
