/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* A greenhouse's own page, opened from Climate, from Today and from the row of houses (#1306): its air and set points, its doors and shade cloth, its
 * vents and heat, the root zone of its beds, the farm walk's finds in it, the diseases it is open to (js/houserisk.js), the day it has behind it and the night ahead. It is made from the shared
 * parts (js/parts.js, css/page-house.css) and works nothing out: what is set and sent is js/climateset.js's, the switches js/climateboard.js's,
 * the doors and the cloth js/climatehand.js's, the charts js/climatecharts.js's. A house with no controller has its water and its crops only.
 *
 * On a phone it is three pages, Air, Water and Crops, with the heat and the last days a press further in.
 *
 * start(view) gives back { open(id, part), close(), draw(), at(), of }. part 'leaf-mold' opens its disease risk on that one, 'starts' What comes on when (js/housestarts.js), 'controls' the page
 * behind it with every other setting (js/climateboard.js). of: what the page of every house (js/housesview.js) says of one in the same words. view: host, SET, BOARD, HAND, WEEK, houses(),
 * houseOf(id), stands(h) (where its heat and its vents start), needs(h) and settle(item, how), weather(), tonight(h) and gas(h) (in words),
 * read() (ask the houses again), season(id), setup(id, thing), opened(id), closed(id).
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, E = root.LRFEngine, P = root.LRFParts, K = root.LRFClimateKit, C = root.LRFClimateCharts, H = root.LRFHouses, S = root.LRFClimateSet;
  const { h, num, day } = UI, { STAGE, FIELD, START, MOST } = S;
  const DAMP = C.DAMP, WAITS = 'lrf-next:climate-moves', OLDEST = 20, WET = 96;   // a reading older than OLDEST minutes offers to read again; over WET percent a root zone is too wet, as on the season's chart
  const phone = () => document.body.classList.contains('phone');
  const deg = v => `${Math.round(v)}°`;
  const cap = text => text[0].toUpperCase() + text.slice(1);
  /** Keeps the keyboard's place when a part is drawn again: the key by the same name takes it. */
  const named = (el, name) => {
    el.dataset.at = name;
    return el;
  };

  function start(view) {
    const { SET, BOARD, HAND } = view;
    const at = { id: null, part: 'air', sub: '', board: '', side: 'heat', chart: 'temp', starts: '', thing: '', cloth: false, why: false };
    const page = h('div.np.np-hs', { hidden: true, tabIndex: -1, dataset: { hook: 'climate-house-page' } });
    const boardHost = h('div.cl.np-hs-board'), startsHost = h('div');
    view.host.append(page);
    let waiting = false;

    // ── which houses there are ──
    const placed = id => {
      const house = root.LRFHousesData.find(r => r.id === id);
      return house && root.LRFWaterSeason ? root.LRFWaterSeason.resolveGarden(App.state.engine, house) : null;
    };
    const garden = id => (App.feature('water') ? placed(id) : null);
    /** The name a house's Hold is kept under. */
    const holdKey = id => placed(id)?.id || id;
    const bare = () => root.LRFHousesData.filter(r => r.offController && garden(r.id));   // no controller: water and crops only
    const nameOf = id => (view.houseOf(id) ? K.viewName(view.houseOf(id)) : garden(id)?.name || root.LRFHousesData.find(r => r.id === id).name);
    const order = () => [...view.houses().map(x => x.id), ...bare().map(r => r.id)];
    const go = id => (id === 'all' ? close() : open(id));
    function placeRow(id) {
      const x = view.houseOf(id);
      if (!x) return { id, name: nameOf(id) };
      const st = H.state(x, Date.now()), old = !x.now || H.isOld(x, Date.now());
      return { id, name: nameOf(id), figure: old ? '' : deg(x.now.tempF), note: st.level === 'ok' ? '' : st.word, bad: st.level !== 'ok' };
    }

    /** A press on the line brings another page with a line of its own: the key pressed is found again there, so the keyboard goes on from it. */
    function stay(press, to, at) {
      press(to);
      if (!document.activeElement.offsetParent) [...document.querySelectorAll(`.np-hs-bar [data-at="${at}"]`)].find(b => b.offsetParent)?.focus({ preventScroll: true });
    }
    const PAGES = [['now', 'Now'], ['season', 'Season'], ['setup', 'Set up']];
    /**
     * The line at the top of every page of Houses, in one place on all of them: which house, and what to show of it. which: a house, or 'all'; part: 'now',
     * 'season' or 'setup'; pick(id) and turnTo(part) are what a press does.
     */
    function bar(which, part, pick, turnTo) {
      const here = order(), unmet = part === 'setup' ? root.LRFHousesData.filter(r => r.offController && !here.includes(r.id)).map(r => r.id) : [];   // a house with no controller and no garden in the plan has only its Set up
      const rows = [{ id: 'all', name: 'All houses' }, ...[...here, ...unmet].map(placeRow)], names = P.places(rows, which, id => stay(pick, id, 'place.' + id)), pages = P.segment('What to show', PAGES, part, to => stay(turnTo, to, 'page.' + to));
      [...names.children].forEach((b, i) => named(b, 'place.' + rows[i].id));
      [...pages.children].forEach((b, i) => Object.assign(named(b, 'page.' + PAGES[i][0]).dataset, { hook: 'climate-page-' + PAGES[i][0] }));
      return h('div.np-hs-bar', names, pages);
    }
    const barHere = () => bar(at.id, 'now', go, part => (part === 'season' ? view.season(at.id) : part === 'setup' ? view.setup(at.id) : at.board && turn('')));

    // ── the air, and what it is set to ──
    /** When a house was last read: "2:15 pm", with the day where it was not today. */
    function readAt(x) {
      if (!x.now) return '';
      const t = new Date(Date.parse(x.now.at)), time = t.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).toLowerCase(), was = H.dateKey(t.getTime()), now = Date.now();
      return was === H.dateKey(now) ? time : `${time} ${was === H.dateKey(+E.addDays(new Date(now), -1)) ? 'yesterday' : `on ${day(E.s2d(was))}`}`;
    }
    /** What the air is doing; of an old reading only until when it is known. */
    const lead = x => (H.isOld(x, Date.now()) ? { text: `Read until ${readAt(x)}`, sub: '' } : K.headline(x));
    /** What stands in a house now, from the plan: "Tomatoes, 4 beds". */
    function crops(id) {
      const g = garden(id), eng = App.state.engine;
      if (!g) return '';
      const here = root.LRFCore.units(eng, g.id, H.dateKey(Date.now())).climate.occupants, names = [...new Set(here.map(o => o.cropId))].map(c => UI.cropName(eng.crop(c).name)), beds = new Set(here.map(o => o.bedId)).size;
      return names.length ? `${names.length > 3 ? `${num(names.length)} crops` : names.join(', ')}, ${num(beds)} bed${beds === 1 ? '' : 's'}` : 'Nothing planted now';
    }
    function humidity(x) {
      const last = K.lastDay(x, DAMP), old = H.isOld(x, Date.now());
      if (!K.hasHum(x)) return h('p.np-hs-damp', 'This house has no humidity sensor');
      return h('p.np-hs-damp', x.now.rh === null || old ? null : h('b', `${Math.round(x.now.rh)}% humidity`), last && last.hours ? h('span', last.damp ? `Over ${DAMP}% for ${num(last.damp)} of the last ${num(last.hours)} hours` : `Never over ${DAMP}% in the last ${num(last.hours)} hours`) : null);
    }
    /** With no reading to go by: when it was last read, and that nothing can be sent. The dial draws no figure, so an old one is never taken for now. */
    function unread(x) {
      const other = K.otherHeat(x);
      return h('div.np-hs-unread', h('b', x.now ? `No reading since ${readAt(x)}` : 'No reading from this house'),
        h('p', x.now ? `It was ${deg(x.now.tempF)} then. Nothing you change here can be sent.` : 'Nothing can be sent to it.'),
        other ? h('p', x.ownThermostatF !== null ? `The boiler’s own thermostat still holds about ${deg(other.atF)}.` : `The backup heater still starts at ${deg(other.atF)} by itself.`) : null,
        named(P.key('Read again', view.read, { look: 'go' }), 'read'));
    }
    const waits = () => {
      try {
        return JSON.parse(localStorage.getItem(WAITS) || '{}') || {};
      } catch {
        return {};
      }
    };
    /** What the rules would move in a house and has not been left: { list, still, press, leave }, or null. Left, it stays away until tomorrow or until they would move something else. */
    function askOf(x) {
      const { list, still, press } = BOARD.moves(x), key = JSON.stringify([H.dateKey(Date.now()), list.map(m => [m.id, m.key, m.to])]);
      if (!list.length || waits()[x.id] === key) return null;
      return { list, still, press, leave() {
        try {
          localStorage.setItem(WAITS, JSON.stringify({ ...waits(), [x.id]: key }));
        } catch {
          /* a browser that keeps nothing asks again at the next drawing */
        }
        root.LRFPanels.drawLoose();
      } };
    }
    const held = x => root.LRFAutopilotPage.holds(holdKey(x.id));
    /** The same, but nothing for a house on Hold (js/autopilotpage.js). */
    const asks = x => (held(x) ? null : askOf(x));
    /** What the rules would move, with one yes. */
    function move(x) {
      const asked = asks(x);
      if (!asked) return null;
      const { list, still, press } = asked, leave = () => {
        asked.leave();
        draw();
      };
      const shown = list.filter(m => m.to !== undefined);
      return h('div.np-hs-move', { dataset: { hook: 'climate-moves' } }, list.map(m => h('p', h('b', m.to === undefined || m.from === undefined ? m.title : `${m.title}, ${deg(m.from)} to ${deg(m.to)}`), at.why ? h('small', `${m.why}.`) : null)),
        h('div', named(P.key(shown.length === 1 && list.length === 1 ? `Accept ${deg(shown[0].to)}` : list.length > 1 ? `Accept all ${num(list.length)}` : 'Accept', press, { shut: still, look: SET.changed(x).length ? 'white' : 'go' }), 'accept'), named(P.key('Leave it', leave, { look: 'quiet' }), 'leave'),
          named(P.key(at.why ? 'Hide why' : 'Why?', () => {
            at.why = !at.why;
            draw();
          }, { look: 'quiet' }), 'why')));
    }
    /** The farm model's word on this house's week, in the words Water and the walk use, and the air it holds the house at. Read only: a key here would be a second place to set the air. */
    const weekOf = id => {
      const x = view.houseOf(id), g = garden(id), old = x && (!x.now || H.isOld(x, Date.now()));
      return g && root.LRFHouseWeek.say({ ...root.LRFHouseWeek.now(g.id), steer: x && x.settings ? x.settings.set.steer : null, silent: old ? (x.now ? `This house has not been read since ${readAt(x)}` : 'This house is not read') : '' });
    };
    function weekCard(id) {
      const w = weekOf(id), row = (words, key) => h('div.np-hs-row', h('p', h('b', words), w.air.from[key] === null ? null : h('small', `${deg(w.air.from[key])} without the move`)), h('b.np-hs-figure', deg(w.air[key])));
      return w && h('section.np-card.np-hs-week', { 'aria-label': 'This week', dataset: { hook: 'house-week' } }, h('header', h('h3', 'This week')), h('b', w.title), w.says.map(words => h('p.np-hs-line', words)), w.air ? [row('Day air', 'day'), row('Night air', 'night')] : null);
    }
    function airCard(x) {
      const st = H.state(x, Date.now()), old = !x.now || H.isOld(x, Date.now()), age = K.readingAgeMin(x), piloted = BOARD.pilotSays(x);
      return h('section.np-card.np-hs-air', { 'aria-label': 'Air', 'data-bad': old || st.level === 'alert' }, phone() ? null : h('header', h('div', h('h2', { 'data-own': true }, K.viewName(x)), h('p', [crops(x.id), x.now ? `read at ${readAt(x)}` : ''].filter(Boolean).join(', '))), h('span.np-hs-state', { 'data-look': st.level }, st.level === 'ok' ? 'Well' : st.word)),
        old ? [P.dial({ name: K.viewName(x), tempF: null, ...view.stands(x) }, { ends: true }), unread(x)] : [P.dial({ name: K.viewName(x), tempF: x.now.tempF, ...view.stands(x) }, { ends: true }), humidity(x), age > OLDEST ? h('p.np-hs-damp', named(P.key('Read again', view.read, { look: 'quiet' }), 'read')) : null],
        piloted ? h('p.np-hs-damp', piloted) : null, held(x) ? h('p.np-hs-damp', 'Its suggestions are on Hold') : null, old ? null : move(x), phone() ? null : setPoints(x));
    }
    const step = (name, words, value, by, o = {}) => {
      const el = P.stepper(words, value, '', by, o);
      el.querySelectorAll('button').forEach((b, i) => named(b, name + (i ? '1' : '-1')).toggleAttribute('disabled', !!o.still || (i ? o.at >= o.most : o.at <= o.least)));
      el.toggleAttribute('data-moved', !!o.moved);
      return el;
    };
    /** One part of the day: its set point, the hour it begins, and the way back to what it was before the last change. */
    function stageRow(x, [from, degrees, key], live) {
      const p = SET.value(x, 'prog1'), old = SET.was(x, 'prog1'), no = SET.still(x), lo = SET.minSetF(x), tied = key === 'dif' && SET.follows(x), now = key === SET.running(x), rec = SET.historyOf(x.id)[key], name = STAGE[key], moved = p[FIELD[key]] !== old[FIELD[key]], begins = `from ${SET.clockOfText(p[START[key]])}`;
      const row = h('div.np-hs-row', { dataset: { stage: key } }, h('p', h('b', name), h('small', now ? 'now, ' : null, !live ? begins : named(h('button.np-hs-link', { type: 'button', disabled: no, 'aria-expanded': String(at.starts === key), 'aria-label': `${name} begins ${begins}. Change it`, onclick: () => {
        at.starts = at.starts === key ? '' : key;
        draw();
      } }, begins), 'hours' + key), moved ? `, was ${deg(old[FIELD[key]])}` : null)),
      !live ? h('b.np-hs-figure', deg(degrees)) : tied ? h('span.np-hs-tied', 'as Night', named(P.key('Change', () => SET.setTo(x, 'dif', degrees + 1, true), { shut: no, label: 'Give pre-dawn a set point of its own' }), 'apart'))
        : step('sp-' + key, `${name} set point`, deg(degrees), way => SET.nudge(view.houseOf(x.id), key, way), { moved, still: no || lo === null, least: lo, most: MOST, at: degrees }));
      const starts = live && at.starts === key ? h('div.np-hs-row', h('p', `${name} begins`), step('st-' + key, `${name} begins`, SET.clockOfText(p[START[key]]), way => SET.startTo(view.houseOf(x.id), key, from + way * 15), { moved: p[START[key]] !== old[START[key]], still: no })) : null;
      const was = live && rec && Number.isFinite(rec.was) && Number.isFinite(rec.to) ? h('div.np-hs-was', { dataset: { hook: 'climate-was' } }, h('p', `${name} set point ${rec.to} °F, was ${rec.was} until ${SET.clockAt(rec.at)}`),
        SET.canPutBack(x, key, rec) ? named(P.key('Put back', () => SET.putBack(view.houseOf(x.id), key), { shut: no }), 'back' + key) : null) : null;
      if (was && was.lastChild.matches('button')) was.lastChild.dataset.hook = 'climate-put-back';
      return [row, starts, was];
    }
    /** The set points of the day, or where the vents, louvers and fans start. */
    function setPoints(x) {
      if (!x.now) return null;
      const live = SET.offered() && !!x.settings && K.stagesOf(x).length === 3, stages = x.settings ? [...K.stagesOf(x, SET.draft(x.id))].sort((a, b) => ['day', 'nite', 'dif'].indexOf(a[2]) - ['day', 'nite', 'dif'].indexOf(b[2])) : [], cool = x.settings ? BOARD.starts(x) : [], side = cool.length ? at.side : 'heat', safe = SET.failSafeF(x);
      const choose = way => {
        at.side = way;
        draw();
      };
      return h('div.np-hs-set', { dataset: { hook: 'climate-set-points' } }, h('header', h('h3', 'Set points'), cool.length ? P.segment('Set points for', [['heat', 'Heat'], ['cool', 'Vents']], side, choose) : null),
        side === 'cool' ? cool.map(t => h('div.np-hs-row', h('p', h('b', t.name), h('small', `${t.vent ? 'opens' : 'starts'} over, ${STAGE[SET.running(x) || 'day'].toLowerCase()}${t.moved ? `, was ${deg(t.was)}` : ''}`)), t.can ? step('cool-' + t.id, `${t.name} starts over`, deg(t.at), t.by, { moved: t.moved, still: SET.still(x) }) : h('b.np-hs-figure', deg(t.at))))
          : stages.length ? stages.map(row => stageRow(x, row, live)) : x.now.setF === null ? null : h('div.np-hs-row', h('p', h('b', 'At the last reading')), h('b.np-hs-figure', deg(x.now.setF))),
        side === 'heat' && safe !== null ? h('p.np-hs-line', { dataset: { hook: 'climate-failsafe' } }, `Fail-safe holds ${safe} °F.`) : null);
    }

    // ── the doors and the shade cloth, worked by hand ──
    const pictures = {};   // how far each door last stood in its picture, so that it moves from there
    function doorway(id, d, m) {
      const was = pictures[id + d.end] ?? d.far, pic = h('button.np-hs-door', { type: 'button', 'aria-label': `${d.name === 'Door' ? 'Door' : d.name + ' door'}, ${d.known ? (d.far === 1 ? 'open' : d.far ? 'half open' : 'shut') : 'not marked'}. Press to mark it ${d.far ? 'shut' : 'open'}`, onclick: () => d.set(d.far ? 0 : 1) });
      pic.innerHTML = root.LRFClimateHand.picture(m.leaves, d.far, d.to, m.green);
      pic.style.setProperty('--o', was);
      pictures[id + d.end] = d.far;
      if (was !== d.far) requestAnimationFrame(() => {
        pic.getBoundingClientRect();
        pic.style.setProperty('--o', d.far);
      });
      return named(pic, d.end + '.picture');
    }
    function doorsCard(id) {
      const m = HAND.doors(id), c = HAND.cloth(id);
      if (!m && !c) return null;
      const pics = m ? m.rows.map(d => doorway(id, d, m)) : [];
      const rowOf = (d, i) => {
        const scale = P.scale(d.name === 'Door' ? 'Door' : `${d.name} door`, root.LRFClimateHand.FAR, { chosen: d.known ? d.far : null, choose: d.set, slide: u => pics[i].style.setProperty('--o', u / 2) });
        scale.querySelectorAll('button').forEach(b => named(b, `${d.end}.${b.dataset.word}`).toggleAttribute('data-asked', d.to === Number(b.dataset.word) && d.far !== d.to));
        return h('div.np-hs-row', h('p', h('b', d.name), h('small', d.since), d.undo ? named(h('button.np-hs-link', { type: 'button', onclick: d.undo }, 'Undo'), d.end + '.undo') : null), scale);
      };
      return h('section.np-card.np-hs-doors', { 'aria-label': 'Doors', dataset: { hook: 'climate-hand' } }, h('header', h('h3', m ? 'Doors' : 'Shade cloth'), h('span', 'you move them')),
        pics.length ? h('div.np-hs-pics', pics) : null, m ? m.rows.map(rowOf) : null,
        m && (m.say || m.why) ? h('div.np-hs-say', { 'data-look': m.warn ? 'hot' : null }, h('p', h('b', m.say), h('small', [m.why, m.figure ? `${m.figure} ${m.effect}.` : ''].filter(Boolean).join(' '))), m.ask ? named(P.key('Say its size', () => view.setup(id, 'doors')), 'size') : null) : null,
        c ? clothRow(c) : null);
    }
    function clothRow(c) {
      const main = c.keys.filter(k => !k.quiet), quiet = c.keys.filter(k => k.quiet), hook = k => named(k.quiet ? P.key(k.words, k.press, { look: 'quiet' }) : P.key(k.words, k.press), k.id);
      const more = named(P.key(at.cloth ? 'Hide' : 'Days', () => {
        at.cloth = !at.cloth;
        draw();
      }, { look: 'quiet' }), 'cloth.why');
      more.setAttribute('aria-expanded', String(at.cloth));
      return h('div.np-hs-cloth', { dataset: { hook: 'climate-cloth' } }, h('p', h('b', { 'data-look': c.late ? 'hot' : null }, c.say), h('small', c.why)),
        h('div.np-hs-keys', main.map(hook), c.onTodo ? h('span', { role: 'status' }, 'On To do for both days') : null, quiet.map(hook), more), at.cloth ? clothDays(c) : null);
    }
    /** The cloth's season on one line, its two days to press, and why they are these. */
    function clothDays(c) {
      const d = c.days, why = c.reasons(), place = v => `${(8 + v * 84).toFixed(2)}%`, end = way => named(h('button', { type: 'button', style: { left: place(d[way].at) }, 'data-did': d[way].did, 'aria-haspopup': 'dialog', 'aria-label': `${d[way].words}. Press to change the day`, onclick: e => d[way].press(e.currentTarget) }, d[way].day), 'cloth.' + way);
      const curve = h('figure');
      curve.innerHTML = why.course;
      return h('div.np-hs-why', d ? h('div.np-hs-season', h('i', { style: { left: place(d.on.at), right: `calc(100% - ${place(d.off.at)})` } }), d.now >= 0 ? h('s', { style: { left: place(d.now) } }, h('small', 'Today')) : null, end('on'), end('off'), d.was === null ? null : h('em', { style: { left: place(d.was) } }, '2026: late July until very late')) : null,
        c.light === null ? null : h('p', h('b', `Takes ${c.light}% of July’s light`)), c.seen ? h('p', c.seen) : null, why.course ? [curve, h('small', 'Gray is what the cloth takes from a clear July day')] : null, why.says.map(text => h('p', text)));
    }

    // ── the vents and the heat ──
    function heatCard(x) {
      const rows = x.settings ? BOARD.rows(x) : [], other = K.otherHeat(x), shut = x.settings && SET.offered() ? BOARD.closing(x) : null, no = SET.offered() ? SET.gate(x) : 'Shown as they stand. Nothing can be sent from here yet.', arm = SET.state(x.id).arm === 'hold';
      const close = shut ? named(P.key(shut.word, shut.press, { shut: shut.still || !shut.press, look: shut.windy ? 'go' : null }), 'shut') : null;
      const lock = SET.offered() && x.sends && !SET.isBlocked(x) && SET.quiet(x) ? named(P.key(!x.hold ? 'Lock settings' : arm ? 'Press again to unlock' : 'Unlock settings', () => SET.guard(x, 'hold', x.id + (x.hold ? ' off' : ' on'), x.hold), { look: 'quiet' }), 'hold') : null;
      if (close) close.dataset.hook = 'climate-shut';
      if (lock) lock.dataset.hook = 'climate-hold';
      const controls = named(P.key('What comes on when', () => turn('starts')), 'controls');
      controls.dataset.hook = 'climate-controls';
      return h('section.np-card.np-hs-heat', { 'aria-label': 'Vents and heat' }, h('header', h('h3', 'Vents and heat'), close),
        rows.length && x.now && H.isOld(x, Date.now()) ? h('p.np-hs-line', { 'data-look': 'hot', dataset: { hook: 'house-as-of' } }, `As it stood at ${readAt(x)}. It may have changed since.`) : null,
        shut && (shut.windy || shut.state !== 'open' || /by hand/.test(shut.note)) ? h('p.np-hs-line', { 'data-look': shut.windy ? 'hot' : null }, shut.note) : null,
        h('div.np-hs-things', rows.map(t => thing(x, t)), other ? h('div.np-hs-thing', h('p', h('span', other.name), h('b', `from ${deg(other.atF)}`))) : null, x.now ? h('div.np-hs-thing', h('p', h('span', 'Alarm'), h('b', { 'data-look': x.now.alarm ? 'hot' : null }, x.now.alarm || (H.isOld(x, Date.now()) ? 'Not known' : 'None')))) : null),
        !x.settings ? h('p.np-hs-line', x.now ? 'The greenhouse service does not give this house’s settings yet. They are in HeadGrower.' : 'No reading from this house.') : null,
        no ? h('p.np-hs-line', { dataset: { hook: 'climate-gate' } }, no) : null, SET.isBlocked(x) && !SET.state(x.id).said ? SET.clearButton(x) : null, h('div.np-hs-keys', x.settings ? controls : null, lock));
    }
    /** One thing the controller works: how it stands, and behind a press whether the controller may work it. */
    function thing(x, t) {
      const here = at.thing === t.id;
      const head = named(h('button', { type: 'button', 'aria-expanded': String(here), onclick: () => {
        at.thing = here ? '' : t.id;
        draw();
      } }, h('span', t.name), h('b', { 'data-look': t.look === 'stray' ? 'hot' : t.look === 'off' ? 'amb' : null }, t.word === 'Standing by' ? 'Off' : t.word), h('small', t.look === 'auto' || t.look === 'on' ? 'Auto' : ''), P.icon(here ? 'up' : 'down')), 'thing.' + t.id);
      if (!here) return h('div.np-hs-thing', { dataset: { thing: t.id } }, head);
      const pick = P.segment(t.name, [['auto', 'Auto'], ['off', t.offWord]], t.off ? 'off' : 'auto', way => {
        if ((way === 'off') !== t.off) t.turn(way === 'off');
      });
      pick.querySelectorAll('button').forEach((b, i) => {
        named(b, `${t.id}.${i ? 'off' : 'auto'}`).disabled = !t.can || (!!i && !!t.locked);
      });
      return h('div.np-hs-thing', { 'data-open': true, dataset: { thing: t.id } }, head, h('div', h('p', t.locked && t.can ? t.locked : cap(t.more)), pick));
    }

    // ── its water and its crops ──
    /** A root zone on its scale from dry to wet, with the ideal part between. */
    const bandOf = (words, level, refill) => h('i.np-hs-band', { role: 'img', 'aria-label': `${words}, ${Math.round(level)}% of what it holds`, style: { '--low': `${refill + root.LRFCore.IDEAL_ABOVE_REFILL}%`, '--high': `${WET}%` } }, h('i', { style: { left: `${Math.max(2, Math.min(98, level))}%` } }));
    const daySaid = iso => (iso === H.dateKey(Date.now()) ? 'today' : day(E.s2d(iso)));
    function waterCard(id) {
      const g = garden(id);
      if (!g) return null;
      const { zones } = root.LRFWaterSeason.collectHouseSeason(App.state.engine, { ...root.LRFHousesData.find(r => r.id === id), gardenId: g.id }, { today: H.dateKey(Date.now()) }), read = zones.filter(z => z.evenings.length);
      const week = read.length < zones.length ? root.LRFWaterWeekView.week().rows : [];   // a zone nobody has read or felt stands as This week estimates it, and says so
      return h('section.np-card.np-hs-water', { 'aria-label': 'Water', dataset: { hook: 'house-water' } }, h('header', h('h3', 'Water'), h('span', 'root zone')), zones.map(z => {
        const guess = z.evenings.length ? null : week.find(r => r.zoneId === z.zoneId)?.now, last = z.evenings.at(-1) || (guess ? { level: guess.level } : null), band = last ? root.LRFCore.rootZoneState(last.level, z.refill) : '';
        return h('div.np-hs-zone', h('p', h('b', z.zoneName), h('small', z.zoneSub), h('strong', { 'data-look': band === 'Ideal' ? 'go' : band ? 'hot' : null }, band || 'Not known')),
          last ? bandOf(band, last.level, z.refill) : null,
          h('small', guess ? 'An estimate, not a reading' : last ? `${{ meter: 'By its meters', walk: 'Felt on the walk', balance: 'By the daily balance' }[last.source] || 'Read'} ${daySaid(last.date)}` : 'No meter, and not felt on a walk yet'));
      }), h('div.np-hs-keys', named(P.key('Open Water', () => (phone() ? root.LRFSowView.openWater() : App.setView('water'))), 'water'), read.length && phone() && (view.houseOf(id) || {}).now ? named(P.key('Each evening', () => sub('past', 'root')), 'evenings') : null));
    }
    function cropsCard(id) {
      const g = garden(id);
      if (!g) return null;
      const finds = root.LRFTodayFarm.findsOf(g.id, H.dateKey(Date.now())), most = 6;
      return h('section.np-card.np-hs-crops', { 'aria-label': 'Crop health', dataset: { hook: 'house-crops' } }, h('header', h('h3', 'Crop health'), h('span', crops(id))),
        finds.length ? h('div.np-hs-finds', finds.slice(0, most).map(f => h('p', h('b', f.name), h('small', { 'data-look': f.worse ? 'hot' : null }, [f.place, f.said].filter(Boolean).join(', '))))) : h('p.np-hs-line', 'Nothing found on the farm walk is still open.'),
        h('div.np-hs-keys', named(P.key('Open the walk', () => root.LRFWalkView.open(g.id)), 'walk'), finds.length > most ? h('span', `${num(finds.length - most)} more there`) : null));
    }

    // ── the days behind, and what is ahead ──
    const charts = [];   // [box, draw(box)], drawn once the page has its widths
    const chart = (paint, look) => {
      const box = h('div.np-hs-chart', { 'data-look': look });
      charts.push([box, paint]);
      return box;
    };
    const RISK = root.LRFHouseRisk.start({ garden, name: nameOf, chart, draw });
    /** A mouse over the day's chart, or a finger along it, is told what each hour was. */
    function follow(box, day) {
      if (!day) return;
      const say = e => day.hover(e.clientX - box.getBoundingClientRect().left);
      box.addEventListener('pointerdown', say);
      box.addEventListener('pointermove', say);
      box.addEventListener('pointerleave', day.unhover);
    }
    const CHARTS = {
      temp: { name: 'Temperature', paint: x => {
        const key = h('p.np-hs-key', [['in', 'Inside'], ['out', 'Outside'], ...(K.hasHum(x) ? [['dew', 'Dew point']] : []), ['set', 'Set point'], ...(SET.draft(x.id) ? [['draft', 'Your change']] : [])].map(([look, words]) => h('span', { 'data-look': look }, words)));
        return [chart(box => follow(box, C.drawDay(box, x, SET.draft(x.id))), 'day'), key];
      } },
      rh: { name: 'Humidity', on: K.hasHum, paint: x => chart(box => C.drawRh(box, x)) },
      ends: { name: 'Highs and lows', paint: x => chart(box => C.drawWeek(box, x)) },
      gas: { name: 'Gas', paint: x => {
        const g = view.gas(x);
        return [h('p.np-hs-line', h('b', g.title), ` ${g.today}`), chart(box => C.drawGas(box, x)), h('p.np-hs-line', g.says)];
      } },
      week: { name: 'The week ahead', on: () => !!view.WEEK, paint: x => {
        const box = chart(el => {
          view.WEEK.mount(el, x);
          view.WEEK.draw(el, x);
        }, 'own');
        box.dataset.hook = 'climate-week';
        return [box, h('p.np-hs-line.np-hs-unless', 'The week ahead is worked out from last season’s record of this house, once that has been read.')];
      } },
      root: { name: 'Root zone', on: x => !!garden(x.id), paint: x => chart(box => root.LRFWaterSeason.mount(box, x), 'own') }
    };
    function facts(x) {
      const today = K.dayStats(x, Date.now()), last = K.lastDay(x, DAMP), now = K.valuesAt(x, Date.now()) || {}, out = C.outNow(), old = H.isOld(x, Date.now());
      const rows = [out && ['Outside', deg(out.v)], today.max !== null && ['High today', deg(today.max)], today.min !== null && ['Low today', deg(today.min)], last && ['24-hour average', deg(last.meanF)], !old && now.dew != null && ['Dew point', deg(now.dew)], !old && x.now.vpdKpa !== null && ['VPD', `${num(x.now.vpdKpa, x.now.vpdKpa < 0.2 ? 2 : 1)} kPa`]].filter(Boolean);
      return h('div.np-facts', rows.map(([words, figure]) => h('p', h('small', words), h('b', figure))));
    }
    function pastCard(x) {
      if (!x.now) return null;
      const has = Object.entries(CHARTS).filter(([, c]) => !c.on || c.on(x)), whole = innerWidth >= 2400, one = has.some(([key]) => key === at.chart) ? at.chart : 'temp', said = lead(x);
      const choose = key => {
        at.chart = key;
        draw();
      };
      const pick = P.segment('Show', has.map(([key, c]) => [key, c.name]), one, choose);
      pick.querySelectorAll('button').forEach((b, i) => named(b, 'chart.' + has[i][0]));
      return h('section.np-card.np-hs-past', { 'aria-label': 'The last days', dataset: { hook: 'house-past' } }, h('header', h('div', h('h3', { 'data-own': true }, said.text), said.sub ? h('p', said.sub) : null), whole ? null : pick), facts(x),
        whole ? h('div.np-hs-charts', has.map(([, c]) => h('div', h('h4', c.name), c.paint(x)))) : CHARTS[one].paint(x),
        K.W ? named(P.key('Full forecast', view.weather, { look: 'quiet' }), 'forecast') : null);
    }
    function tonightCard(x) {
      const t = view.tonight(x);
      return h('section.np-card.np-hs-tonight', { 'aria-label': 'Tonight' }, h('header', h('h3', 'Tonight'), t.low ? h('span', `${deg(t.low.v)} outside, ${t.low.when}`) : null), h('p.np-hs-line', t.says || (x.now ? 'No forecast covers tonight.' : 'Its night can’t be worked out without a reading.')),
        t.warned ? named(P.key(t.warned, view.weather, { look: 'quiet' }), 'warned') : null);
    }
    const more = id => h('section.np-card.np-hs-more', { 'aria-label': 'Its season and what it has' }, view.houseOf(id) ? h('div.np-hs-row', h('p', h('b', 'This season’s settings'), h('small', 'moved from last season’s record')), named(P.key('Open', () => view.season(id), { label: 'Open the season’s settings' }), 'season')) : null,
      h('div.np-hs-row', h('p', h('b', 'What the house has'), h('small', view.houseOf(id) && view.houseOf(id).structure ? view.houseOf(id).structure : 'heat, vents, doors, cloth and size')), named(P.key('Set up', () => view.setup(id)), 'setup')));

    // ── what needs the grower here ──
    function needsCard(x) {
      const list = view.needs(x);
      return list.length ? h('section.np-hs-needs', { 'aria-label': 'Needs you' }, list.map(item => h('div', { 'data-look': item.level === 'alert' ? 'hot' : null, dataset: { hook: 'climate-need' } }, h('p', h('b', item.title), h('small', item.text)),
        named(P.key('Not today', () => view.settle(item, 'gone'), { look: 'quiet', label: `Hide until tomorrow: ${item.title}` }), 'gone.' + item.id), named(P.key('Done', () => view.settle(item, 'done'), { label: `Done: ${item.title}` }), 'done.' + item.id)))) : null;
    }
    /** What is changed and not sent, with its Send: over the foot of the page until it is sent or let go. */
    function sendBar(x) {
      const bar = h('section.np-hs-send', { 'aria-label': 'Changed and not sent' });
      return x && x.settings && SET.offered() && BOARD.send(x, bar) ? bar : null;
    }

    // ── the page ──
    const column = (...cards) => {
      const all = cards.filter(Boolean);
      return all.length ? h('div.np-hs-col', all) : null;
    };
    function laptop(id, x) {
      const wide = innerWidth >= 2400, narrow = innerWidth < 1400, doors = x && doorsCard(id), heat = x && heatCard(x), water = waterCard(id), crop = cropsCard(id), night = x && tonightCard(x), past = x && pastCard(x), rest = more(id), risk = RISK.card(id, x), week = weekCard(id);
      if (!x) return [h('div.np-hs-grid', { style: { '--cols': narrow ? 3 : 4 } }, narrow ? null : column(h('section.np-card.np-hs-bare', { 'aria-label': 'Air' }, h('header', h('h3', 'Air')), P.houseOf(nameOf(id)), h('b', 'No thermometer yet'), h('p.np-hs-line', 'Its air is not read. Its water and its crops come from the plan and the farm walk.'))), column(water), column(week, crop), column(rest)), risk];
      if (!water) return h('div.np-hs-grid', { style: { '--cols': narrow ? 3 : 4 } }, column(airCard(x)), column(doors, heat), h('div.np-hs-col', { 'data-wide': !narrow }, past, night, rest));   // with Water off the days stand beside the air, and no gap is left
      const pair = (a, b) => h('div.np-hs-grid', { style: { '--cols': 2 } }, a, b);
      if (!wide && !narrow) return h('div.np-hs-grid', { style: { '--cols': 4 } }, column(airCard(x), week), column(doors, heat), h('div.np-hs-col', { 'data-wide': true }, pair(water, crop), risk, past, pair(night, rest)));
      const cols = wide ? [[airCard(x)], [week, doors], [heat, night], [water], [crop, rest]] : [[airCard(x), week], [doors, heat], [water, crop, night, rest]];
      return [h('div.np-hs-grid', { style: { '--cols': cols.length } }, cols.map(cards => column(...cards))), risk, past];
    }
    function sub(name, which) {
      at.sub = name;
      if (which) at.chart = which;
      draw();
      page.scrollTop = 0;
    }
    const phoneRow = (words, note, press, name) => named(h('button.np-hs-go', { type: 'button', onclick: press }, h('span', h('b', words), h('small', note)), P.icon('right')), name);
    function phonePage(id, x) {
      const ids = order(), n = ids.indexOf(id), next = way => P.key('', () => open(ids[(n + way + ids.length) % ids.length]), { icon: way < 0 ? 'left' : 'right', look: 'white', label: way < 0 ? 'The house before' : 'The next house' });
      const st = x && H.state(x, Date.now()), part = x ? at.part : at.part === 'air' ? 'water' : at.part, parts = [x ? ['air', 'Air'] : null, ...(garden(id) ? [['water', 'Water'], ['crops', 'Crops']] : [])].filter(Boolean), title = nameOf(id);
      const note = at.sub === 'heat' ? 'Heat and vents' : at.sub === 'past' ? 'The last days' : x ? `${st.level === 'ok' ? 'Well' : st.word}${x.now ? ` at ${readAt(x)}` : ''}` : crops(id);
      const head = P.phoneHead(UI.own(title), { note, back: at.sub ? () => sub('') : close, keys: at.sub ? null : h('div.np-trio', next(-1), next(1)) });
      const body = at.sub === 'heat' ? [h('section.np-card', setPoints(x)), heatCard(x)] : at.sub === 'past' ? [pastCard(x), tonightCard(x), more(id)]
        : part === 'water' ? [waterCard(id), x ? null : more(id)] : part === 'crops' ? [x ? null : weekCard(id), cropsCard(id), RISK.card(id, x)]
          : [needsCard(x), airCard(x), weekCard(id), doorsCard(id), phoneRow('Heat and vents', x.hold ? 'Settings are locked' : 'Set points, vents, heat, close up for wind', () => sub('heat'), 'heat'), x.now ? phoneRow('The last days', lead(x).text, () => sub('past'), 'past') : more(id)];
      return [head, at.sub || parts.length < 2 ? null : h('nav.np-topkeys', { 'aria-label': 'Of this house' }, parts.map(([key, words]) => {
        const b = named(P.key(words, () => {
          at.part = key;
          draw();
          page.scrollTop = 0;
        }, { look: 'white', big: true }), 'part.' + key);
        if (key === part) b.setAttribute('aria-current', 'page');
        return b;
      })), h('div.np-hs-stack', body)];
    }
    const STARTS = root.LRFHouseStarts.start({ SET, BOARD, houseOf: view.houseOf, controls: () => turn('controls') });
    const top = (title, back, words, ...keys) => (phone() ? P.phoneHead(title, { note: nameOf(at.id), back, keys }) : h('header.np-hs-top', named(P.key(words, back, { icon: 'left', look: 'white', label: `Back to ${words}` }), 'close'), h('h2', title), keys));
    /** What comes on when, and behind it the switches, the vents' steps and what is set once a season. */
    function drawBoard(x) {
      page.toggleAttribute('data-phone', phone());
      if (at.board === 'starts') {
        const parts = [phone() ? null : barHere(), top('What comes on when', () => turn(''), nameOf(x.id), phone() ? null : named(P.key('Controls', () => turn('controls'), { look: 'white' }), 'controls'))].filter(Boolean);
        if (startsHost.isConnected && page.children.length === parts.length + 1) parts.forEach((el, i) => page.children[i].replaceWith(el));
        else page.replaceChildren(...parts, startsHost);
        STARTS.draw(startsHost, x, page.clientHeight - (startsHost.offsetTop - page.offsetTop) - 12);
        return;
      }
      if (!boardHost.isConnected || !boardHost.firstChild) {
        boardHost.replaceChildren(h('div.cl-scroll'));
        page.replaceChildren(...(phone() ? [] : [barHere()]), top('Controls', () => turn('starts'), 'What comes on when'), boardHost);
        BOARD.mount(boardHost.firstChild);
      } else if (!phone()) {
        const kept = document.activeElement.closest('.np-hs-bar') ? document.activeElement.dataset.at : '';
        page.querySelector('.np-hs-bar').replaceWith(barHere());   // its temperatures are read again every minute, as on the other pages
        if (kept) page.querySelector(`[data-at="${CSS.escape(kept)}"]`)?.focus({ preventScroll: true });
      }
      BOARD.board(x);
    }
    /** Draws the page again where it stands. While a door is slid under a finger it waits: the press that ends it draws it. */
    function draw() {
      if (!at.id || waiting) return;
      if (page.querySelector('[data-held]')) {
        waiting = true;
        setTimeout(() => {
          waiting = false;
          draw();
        }, 400);
        return;
      }
      const x = view.houseOf(at.id), kept = document.activeElement && page.contains(document.activeElement) ? document.activeElement.dataset.at : '', stood = page.scrollTop;
      if (!x && !garden(at.id)) {
        close();
        return;
      }
      if (at.board && x) {
        drawBoard(x);
        return;
      }
      charts.length = 0;
      page.dataset.house = at.id;
      page.toggleAttribute('data-phone', phone());
      page.replaceChildren(...[phone() ? phonePage(at.id, x) : [barHere(), x ? needsCard(x) : null, laptop(at.id, x)], sendBar(x)].flat(3).filter(Boolean));
      for (const [box, paint] of charts) paint(box);
      page.scrollTop = stood;
      const again = kept && page.querySelector(`[data-at="${CSS.escape(kept)}"]`);
      if (again) again.focus({ preventScroll: true });
    }
    function turn(board) {
      at.board = board;
      STARTS.rest();
      boardHost.replaceChildren();
      draw();
      page.scrollTop = 0;
      page.focus({ preventScroll: true });
    }
    function open(id, part) {
      const same = at.id === id;
      if (!view.houseOf(id) && !garden(id)) return;
      if (!same) Object.assign(at, { id, sub: '', starts: '', thing: '', cloth: false, why: false });
      if (!same || part) at.board = ['starts', 'controls'].includes(part) && (view.houseOf(id) || {}).settings ? part : '';
      boardHost.replaceChildren();
      if (part === 'leaf-mold') {
        Object.assign(at, { part: 'crops', sub: '' });
        RISK.pick(id, 'tomato-leaf-mold');
      }
      page.hidden = false;
      view.opened(id);
      draw();
      if (part === 'leaf-mold') page.querySelector('.np-rk')?.scrollIntoView({ block: 'start' });
      if (same) return;
      if (part !== 'leaf-mold') page.scrollTop = 0;
      page.focus({ preventScroll: true });
    }
    function close(quiet) {
      const { id } = at;
      if (!id) return;
      Object.assign(at, { id: null, board: '', sub: '' });
      page.hidden = true;
      page.replaceChildren();
      view.closed(id, quiet === true);
    }
    /** Escape, a step at a time: the controls, What comes on when, a page further in on a phone, the house. */
    function back() {
      if (!at.id) return false;
      if (at.board) turn(at.board === 'controls' ? 'starts' : '');
      else if (at.sub) sub('');
      else close();
      return true;
    }
    SET.onDraw(x => {
      if (x.id === at.id) draw();
    });
    let width = innerWidth;
    root.addEventListener('resize', () => {
      if (width === innerWidth) return;   // a phone's bars come and go with no change of width
      width = innerWidth;
      draw();
    });
    return { open, close, back, draw, bar, at: () => at.id, of: { garden, bare, readAt, asks, askOf, holdKey, weekOf } };
  }
  root.LRFHousePage = { start };
})(window);
