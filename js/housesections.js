/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* The five questions of the page of every house (js/housesview.js): Air, Doors, Water, Feed and Health. Each is a section with every house and the
 * fields side by side in it, in one order in all of them, so that one thing is compared across the farm and nothing has to be opened to see it.
 *
 * Nothing is worked out here: the air is js/climatekit.js's, the doors js/climatehand.js's, the week's move js/houseweek.js's, the water js/farmweek.js's,
 * the tanks js/dosatrons.js's, the diseases js/houserisk.js's. With nothing standing in a bed, water, feed and health are one card with the day they
 * begin. Only the doors are changed here, which the grower works by hand: a mark is written down and sent to no controller.
 *
 * start(view, page) gives back { list(), head(kind), el(kind, folded), rest(), outside(), fresh() }. view is js/housesview.js's own; page: chart(x) (a house's
 * last day), draw(), readKey() and showDay() (the window with every house's day). fresh() is called before each drawing, and all is read once for it.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, E = root.LRFEngine, P = root.LRFParts, K = root.LRFClimateKit, C = root.LRFClimateCharts, H = root.LRFHouses, D = root.LRFDosatrons;
  const { h, s, num, day } = UI;
  const FINDS = 3, MORE = 2, DAMP_LONG = 8;   // finds and further zones named in a place; hours of damp air a day that are marked
  const phone = () => document.body.classList.contains('phone');
  const deg = v => `${Math.round(v)}°`;
  const plural = (n, one, many = one + 's') => `${num(n)} ${n === 1 ? one : many}`;
  const listed = names => new Intl.ListFormat('en').format(names);
  const today = () => H.dateKey(Date.now());
  const isOld = x => !x.now || H.isOld(x, Date.now());
  const icon = d => s('svg', { class: 'np-icon', viewBox: '0 0 24 24', 'aria-hidden': 'true' }, s('path', { d }));
  /** Keeps the keyboard's place when the page is drawn again: the key by the same name takes it. */
  const named = (el, name, hook) => {
    el.dataset.at = name;
    if (hook) el.dataset.hook = hook;
    return el;
  };

  const LEAF = 'M5 19C5 9 11 5 20 4C20 14 15 19 8 18M5 21C6 16 9 12 14 9', WIND = 'M3 9h11a3 3 0 1 0-3-3M3 13h15a3 3 0 1 1-3 3M3 17h6';
  const SECTIONS = {
    air: { name: 'Air', sign: 'M12 14V5a2 2 0 0 0-4 0v9a4 4 0 1 0 4 0ZM16 6h3M16 10h3' },
    doors: { name: 'Doors', sign: 'M3 4.5h18M5.5 4.5V20h5.5V4.5M13 4.5V20h5.5V4.5M9 12v1.5M15 12v1.5' },
    water: { name: 'Water', sign: 'M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11Z' },
    feed: { name: 'Feed', sign: 'M5 9h14l-1.5 11h-11ZM8 9V6h8v3' },
    health: { name: 'Health', sign: LEAF }
  };
  /** What the farm walk finds that is no disease with a level of its own, by the picture it has. */
  const PESTS = { aphids: 't-aphids', thrips: 't-thrips', spiderMites: 't-mites', whitefly: 't-whitefly' };

  /** The Dosatrons that feed some gardens, or all of them with no ids, the one that needs a fill first: { d, look, say, more, rank }. How long a fill lasts is said by the fills that ran out before it. */
  function feeds(ids) {
    const b = App.state.plan.lrfNext?.waterFeed || {};
    return D.seen(b, App.state.plan, App.shows()).filter(d => !ids || D.bedsFed(b, App.state.plan, d.id).some(bed => ids.includes(bed.gardenId))).map(d => {
      const levels = D.tanksOf(d).map(t => D.level(b, t)), empty = levels.some(l => l.state === 'empty');
      if (empty) return { d, rank: 0, look: 'hot', say: levels.length < 2 ? 'Fill it today' : 'Fill both today', more: D.outOfStep(b, d) ? 'The two are out of step' : 'Plain water until then' };
      // Each tank runs from its own fill, for as long as what was put in it lasts: the first to run out is the one that counts.
      const filled = levels.filter(l => l.state === 'full').map(l => ({ days: l.days, gone: Math.max(0, Math.floor((Date.now() - Date.parse(l.at)) / 864e5)) }));
      const next = filled.filter(l => l.days !== null).sort((x, y) => x.days - x.gone - (y.days - y.gone))[0];
      if (next) {
        const left = Math.max(0, next.days - next.gone);
        return { d, rank: 1 + left, look: left < 1 ? 'amb' : null, say: left < 1 ? 'Due for a fill' : `About ${plural(left, 'day')} left`, more: `Day ${num(next.gone)} of about ${num(next.days)}` };
      }
      const gone = filled.length ? Math.max(...filled.map(l => l.gone)) : null;
      return { d, rank: UNKNOWN, look: null, say: gone === null ? 'Fill not marked yet' : gone ? `Filled ${plural(gone, 'day')} ago` : 'Filled today', more: gone === null ? 'Mark it at the next fill' : 'How long it lasts is not known yet' };
    }).sort((x, y) => x.rank - y.rank);
  }
  const DUE = 2, UNKNOWN = 900;   // a tank of a rank under DUE is empty, or has less than a day left

  /** Opens water under the word it was pressed for, Houses or Field: they are two words in the bar. */
  const wet = open => () => {
    App.state.waterWord = 'houses';
    open();
  };
  const toWeek = wet(() => {
    const w = root.LRFWaterView.forToday();
    if (w) w.open();
    else if (phone()) root.LRFSowView.openWater();
    else App.setView('water');
  });
  const toFeed = wet(() => root.LRFWaterView.openDosatrons('feed'));
  const toFields = () => (phone() ? root.LRFSowView.openPage('fields') : App.setView('fields'));

  function start(view, page) {
    const { of } = view.HOUSE, { HAND, BOARD } = view;
    const RISK = root.LRFHouseRisk.start({ garden: of.garden, name: id => nameOf(id), chart: () => null, draw: page.draw });
    const chosen = {}, stood = {};   // by house: the door that is marked, both where none is said. By door: how far it stood in its picture, so that it moves from there
    let read = {};                   // what this drawing has read, each thing once

    const once = (key, work) => (key in read ? read[key] : (read[key] = work()));
    const water = () => App.feature('water');
    const houseOf = id => view.houses().find(x => x.id === id);
    const nameOf = id => {
      const x = houseOf(id);
      return x ? K.viewName(x) : of.garden(id)?.name || '';
    };
    const gardenName = id => H.short(App.state.plan.gardens.find(g => g.id === id));
    /** The fields: every garden outside that the farm shows. */
    const fields = () => once('fields', () => {
      if (!water()) return [];
      const inside = houses().map(({ g }) => g?.id), shows = App.shows();
      return App.state.plan.gardens.filter(g => g && g.active !== false && shows.garden(g) && !inside.includes(g.id));
    });
    /** Every house, with its controller's reading (x) and its beds in the plan (g) where it has them. */
    const houses = () => once('houses', () => [...view.houses().map(x => ({ id: x.id, x })), ...of.bare().map(r => ({ id: r.id, x: null }))].map(p => ({ ...p, g: of.garden(p.id), name: nameOf(p.id) })));
    const week = () => once('week', () => root.LRFWaterWeekView.week().rows);
    const zonesIn = ids => week().filter(r => r.gardens.some(id => ids.includes(id)));
    const riskOf = ({ id, x }) => once('risk.' + id, () => RISK.brief(id, x));
    const findsIn = ids => ids.flatMap(id => root.LRFTodayFarm.findsOf(id, today()).map(f => ({ ...f, gardenId: id }))).sort((a, b) => b.worse - a.worse || b.date.localeCompare(a.date));

    // ── the words and figures the places are made of ──
    const say = (words, more, look) => h('p.np-ov-say', h('b', { 'data-look': look }, words), more ? h('small', more) : null);
    const quiet = words => h('p.np-ov-quiet', words);
    const line = (name, end) => h('p.np-ov-more', h('span', name), end);
    const fact = (words, v, look) => (v === null || v === undefined ? null : h('p', h('b', { 'data-look': look }, v), h('small', words)));
    const drawnHouse = name => h('div.np-ov-none', P.houseOf(name));

    // ── the air ──
    /** The dial, the day in three figures, its curve, and the week's one move where the house has one. */
    function air({ id, x, g, name }) {
      if (!x) return [drawnHouse(name), say('No thermometer yet', 'Its air is not read')];
      const old = isOld(x), dial = P.dial({ name, tempF: old ? null : x.now.tempF, ...view.stands(x) }, { ends: true });
      if (old) {
        const other = K.otherHeat(x), still = !other ? '' : x.ownThermostatF !== null ? `The boiler’s own thermostat still holds about ${deg(other.atF)}.` : `The backup heater still starts at ${deg(other.atF)}.`;
        return [dial, say(x.now ? `No reading since ${of.readAt(x)}` : 'No reading', [x.now ? `It was ${deg(x.now.tempF)} then.` : '', still].filter(Boolean).join(' '), 'hot'), named(P.key('Read again', view.read), 'read.' + id)];
      }
      const d = K.dayStats(x, Date.now()), last = K.hasHum(x) && K.lastDay(x, C.DAMP), w = g && of.weekOf(id), piloted = BOARD.pilotSays(x);
      return [dial, h('div.np-ov-facts', fact('high today', d.max === null ? null : deg(d.max)), fact('low', d.min === null ? null : deg(d.min)), last ? fact('damp air', !last.hours ? '–' : last.hours < 24 ? `${num(last.damp)} of ${num(last.hours)} h` : `${num(last.damp)} h`, last.damp >= DAMP_LONG ? 'blu' : null) : fact('gas today', d.usd ? K.money(d.usd) : null)),
        page.chart(x),
        piloted ? h('small', piloted) : null,
        w && w.air ? h('div.np-ov-move', icon(LEAF), h('p', h('b', w.title.replace(/, on the air$/, '')), h('small', `This week ${deg(w.air.day)} by day, ${deg(w.air.night)} by night`))) : null];
    }
    /** How a house stands, beside its name: only what is not as usual, and the heat while it runs. */
    function standing({ x }) {
      if (!x || isOld(x)) return null;
      const st = H.state(x, Date.now());
      return st.level !== 'ok' ? { words: st.word, look: st.level === 'alert' ? 'hot' : 'amb' } : x.now.heatOn ? { words: 'Heating', look: 'mut' } : null;
    }
    /** The air outside: now, the day in three figures and its curve. */
    function outside() {
      const out = view.out(), high = view.high(), { low } = view.night(), wind = view.wind();
      return [h('div.np-ov-sky', h('strong', out ? deg(out.v) : '–'), h('span', out ? `outside ${out.tag || 'now'}` : 'no reading outside')),
        h('div.np-ov-facts', fact('high today', high === null ? null : deg(high)), fact('tonight', low ? deg(low.v) : null), fact('mph gusts', wind ? num(wind.gust) : null)),
        hill(),
        K.W ? named(P.key('Full forecast', view.weather), 'forecast', 'climate-weather') : null];
    }
    /** Today outside, hour by hour, as one soft hill with a mark at this hour. */
    function hill() {
      const from = new Date(Date.now()).setHours(0, 0, 0, 0), hour = (Date.now() - from) / 36e5;
      const hours = Array.from({ length: 24 }, (_, i) => [i, K.outAt(from + i * 36e5)]).filter(([, v]) => Number.isFinite(v));
      if (hours.length < 6) return null;   // too few hours for a curve
      const all = hours.map(([, v]) => v), low = Math.min(...all) - 2, high = Math.max(...all) + 1, X = i => i / 23 * 240, Y = v => 70 - (v - low) / (high - low) * 58;
      const near = hours.reduce((a, b) => (Math.abs(b[0] - hour) < Math.abs(a[0] - hour) ? b : a)), edge = hours.map(([i, v], n) => `${n ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(v).toFixed(1)}`).join('');
      return h('div.np-ov-hill', { role: 'img', 'aria-label': `Outside today, ${deg(Math.min(...all))} to ${deg(Math.max(...all))}` },
        s('svg', { viewBox: '0 0 240 72', preserveAspectRatio: 'none' }, s('path', { d: `${edge}L${X(hours.at(-1)[0])} 72H${X(hours[0][0])}Z` })),
        h('i', { style: { left: `${near[0] / 23 * 100}%`, top: `${Y(near[1])}px` } }), h('div', ['6 am', 'noon', '6 pm'].map(t => h('small', t))));
    }

    // ── the doors ──
    /** How a house's doors stand and what to do about them. A house without a controller has what Set up says of its net. */
    const doorsOf = ({ id, x }) => once('doors.' + id, () => {
      if (x) return HAND.doors(id);
      const { gear } = root.LRFHouseControls.records(root.LRFHousesData.filter(r => r.id === id), (App.state.plan.lrfNext || {}).houses)[0];
      return gear.doors && gear.net ? { say: gear.doors.n === 1 ? 'Its door stays shut' : 'Its doors stay shut', why: 'Netted against insects', rows: [] } : null;
    });
    /** The shade cloth where it is on, or its day is past. */
    const clothOf = ({ id, x }) => once('cloth.' + id, () => {
      const c = x && HAND.cloth(id);
      return c && (c.late || c.isOn) ? { say: c.late ? c.say : 'Cloth on', late: c.late } : null;
    });
    const stands = d => (!d.known ? 'not marked' : d.far === 1 ? 'open' : d.far ? 'half open' : 'shut');
    const doorPic = (el, ...drawn) => {
      el.innerHTML = root.LRFClimateHand.picture(...drawn);
      return el;
    };
    /** One door as it stands. A press picks it, so that Shut, Half and Open mark it alone. */
    function door(id, d, m, pick, both) {
      const key = `${id}.${d.end}`, was = stood[key] ?? d.far;
      const el = named(doorPic(both ? h('button.np-ov-door', { type: 'button', 'aria-pressed': String(pick === d.end), 'aria-label': `${d.name} door, ${stands(d)}. Press to mark it alone`, onclick: () => {
        chosen[id] = pick === d.end ? '' : d.end;
        page.draw();
      } }) : h('span.np-ov-door'), m.leaves, d.far, d.to, m.green), key);
      el.style.setProperty('--o', was);
      stood[key] = d.far;
      if (was !== d.far) requestAnimationFrame(() => {
        el.getBoundingClientRect();
        el.style.setProperty('--o', d.far);
      });
      return el;
    }
    /** What is said under the doors: what they ask for, else what they do to the air now and since when they stand so. */
    function doorWords(m) {
      if (!m.rows.some(d => d.known)) return ['Not marked yet', 'Say how they stand'];
      if (!m.plain) return [m.say, m.why];
      const times = m.rows.map(d => d.since), mine = times.every(t => t.startsWith('you, ')), one = new Set(times).size === 1, bare = times.map(t => t.replace('you, ', ''));
      const since = one && mine ? `You marked ${m.rows.length > 1 ? 'them' : 'it'} ${bare[0]}` : one ? times[0][0].toUpperCase() + times[0].slice(1) : mine ? `You marked ${m.rows.map((d, i) => `${d.end} ${bare[i]}`).join(', ')}` : m.rows.map(d => `${d.name}: ${d.since}`).join('. ');
      return [m.dries === 'dries' ? 'The air outside is drying the house' : m.dries === 'wets' ? 'The air outside is no drier' : m.say, since];
    }
    function doors(place) {
      const { id, name } = place, m = doorsOf(place), c = clothOf(place), cloth = c ? h('p.np-ov-cloth', { 'data-look': c.late ? 'hot' : null }, c.say) : null;
      if (!m || !m.rows.length) return [h('div.np-ov-doors', h('figure', doorPic(h('span.np-ov-door'), 1, 0, null, false))), say(m ? m.say : 'No door is set up', m ? m.why : ''), m && m.ask ? named(P.key('Say its size', () => view.open(id, 'doors')), 'size.' + id) : null, cloth];
      const both = m.rows.length > 1, pick = both ? chosen[id] || '' : m.rows[0].end, acts = m.rows.filter(d => !pick || d.end === pick), same = acts.every(d => d.known && d.far === acts[0].far);
      const pics = m.rows.map(d => door(id, d, m, pick, both));
      const scale = P.scale(`${name}, ${!both ? 'the door' : pick ? `the ${pick} door` : 'both doors'}`, root.LRFClimateHand.FAR, { chosen: same ? acts[0].far : null, choose: far => m.press(acts.map(d => d.end), far), slide: u => pics.forEach((el, i) => acts.includes(m.rows[i]) && el.style.setProperty('--o', u / 2)) });
      scale.querySelectorAll('button').forEach(b => named(b, `${id}.far.${b.dataset.word}`));
      const [words, more] = doorWords(m);
      return [h('div.np-ov-doors', m.rows.map((d, i) => h('figure', pics[i], h('figcaption', h('b', d.name), ` ${stands(d)}`)))), scale,
        h('div.np-ov-top', say(words, more, m.warn ? 'hot' : null), m.undo ? named(P.key('Undo', m.undo, { look: 'quiet', label: `Undo the doors of ${name}` }), `${id}.undo`) : null), cloth];
    }
    function windOutside() {
      const { GUST } = root.LRFClimateHand, wind = view.wind(), much = wind && wind.gust >= GUST;
      return [h('div.np-ov-gust', icon(WIND), h('p', h('strong', wind ? num(wind.gust) : '–'), ' mph', h('small', 'strongest gust in 24 hours'))),
        say(!wind ? 'The wind is not known' : much ? 'Too much wind for open doors' : 'Calm enough for open doors', wind ? `Doors stay shut from ${GUST} mph` : '', much ? 'hot' : null)];
    }

    // ── the water ──
    const RANK = { 'Too dry': 0, 'Getting dry': 1, 'Too wet': 2, Ideal: 3 };
    const byNeed = rows => [...rows].sort((a, b) => (RANK[a.now?.state] ?? 4) - (RANK[b.now?.state] ?? 4) || (a.ends?.level ?? 999) - (b.ends?.level ?? 999));
    const zoneName = z => root.LRFWaterWeekView.shortName(z);
    const minutes = w => (w.minutesADay === null || w.minutesADay === undefined ? '' : w.runsADay > 3 ? `${num(w.minutesARun)} min × ${num(w.runsADay)} runs a day` : `${num(w.minutesADay)} min a day`);
    const goesDry = z => !!z.now && (z.now.state === 'Too dry' || z.ends?.state === 'Too dry');
    const weekWord = z => (!z.now ? ['Not known', 'mut'] : z.now.state === 'Too dry' ? ['Too dry', 'hot'] : goesDry(z) ? ['Dry by Sunday', 'hot'] : z.now.state === 'Too wet' ? ['Too wet', 'blu'] : z.now.state === 'Getting dry' ? ['Getting dry', 'amb'] : ['Good all week', 'go']);
    /** A zone's week: seven pillars, one a day, filled to the water its soil holds, with a line where it is too dry. */
    function pillars(z) {
      const days = z.days.slice(-7), wave = v => {
        const y = 100 - Math.max(3, Math.min(100, v));
        return `M0 ${y + 3}C25 ${y - 3} 30 ${y - 3} 50 ${y}S80 ${y + 3} 100 ${y - 1.2}V100H0Z`;
      };
      return h('div.np-ov-pillars', { role: 'img', 'aria-label': `${z.name}: ${days.map(d => `${day(E.s2d(d.date))} ${Math.round(d.pctFull)}%`).join(', ')}. Under ${Math.round(z.refill)}% it is too dry` },
        h('div', days.map(d => s('svg', { viewBox: '0 0 100 100', preserveAspectRatio: 'none' }, s('path', { 'data-look': d.pctFull < z.refill ? 'dry' : d.date < today() ? 'past' : null, d: wave(d.pctFull) }))), h('i', { style: { bottom: `${z.refill}%` } })),
        h('p', days.map(d => h('small', { 'data-now': d.date === today() }, E.s2d(d.date).toLocaleDateString('en-US', { weekday: 'narrow' })))));
    }
    /** The colors of the pillars, once a page: js/housesview.js draws them before the sections. */
    const shades = () => s('svg', { class: 'np-ov-shades', width: 0, height: 0, 'aria-hidden': 'true' }, s('defs', ['now', 'past', 'dry', 'sun'].map(n => s('linearGradient', { id: 'np-ov-' + n, x1: 0, y1: 0, x2: 0, y2: 1 }, s('stop', { offset: 0 }), s('stop', { offset: 1 })))));
    /** The zone that needs the most, with its week; the others by name. */
    function waterOf(ids) {
      const [z, ...rest] = byNeed(zonesIn(ids));
      if (!z) return [say('Watered by hand', 'No clock and no zone here')];
      if (!z.now) return [say(zoneName(z), z.why[0]?.text || 'Not worked out yet'), h('small', minutes(z.thisWeek))];
      const [words, look] = weekWord(z), runs = minutes(z.thisWeek);
      return [h('div.np-ov-top', h('strong', `${Math.round(z.now.level)}%`), say(words, zoneName(z), look)), pillars(z), runs ? h('p.np-ov-min', P.icon('drop'), runs) : null,
        rest.slice(0, MORE).map(r => {
          const [w, l] = weekWord(r);
          return line(zoneName(r), h('b', { 'data-look': l }, w));
        }), rest.length > MORE ? h('small', plural(rest.length - MORE, 'more zone')) : null];
    }

    // ── the feed ──
    function feedOf(ids) {
      const F = root.LRFFeedView, [f, ...rest] = feeds(ids);
      if (!f) return [quiet('Fed by hand')];
      const m = F.model(f.d), level = t => (t.pct === null || t.pct === undefined ? null : t.pct);
      return [h('div.np-ov-top', m.tankStates.map(t => F.unit({ width: 60, pct: t.pct, words: level(t) === null ? '–' : level(t) >= 100 ? 'full' : `${level(t)}%`, size: 26, liquidColor: F.liquid(m, t), ariaLabel: `${f.d.name}, tank ${t.index}: ${level(t) === null ? 'level not known' : `${level(t)}%`}` })), say(f.say, f.more, f.look)),
        f.rank === 0 ? named(P.key('Open the fill', wet(() => root.LRFWaterView.openDosatrons('feed', f.d.id)), { look: 'go' }), 'fillit.' + f.d.id) : null, rest.length ? h('small', plural(rest.length, 'more tank')) : null];
    }

    // ── the crops' health ──
    const plate = (src, name, under) => h('div.np-ov-ill', src ? h('img', { src, alt: '' }) : h('span.np-ov-nopic', icon(LEAF)), h('p', h('b', name), under));
    /** What the farm walk found and is still open, the newest first. */
    function foundIn(ids) {
      const finds = findsIn(ids), [one, ...rest] = finds;
      if (!one) return ids.some(id => root.LRFWalkLog.walks(App.state.plan.lrfNext?.waterFeed, id).length) ? [say('Nothing open', 'from the farm walk')] : [say('Not walked yet', 'The farm walk writes down what is found here')];
      return [plate(PESTS[one.code] ? root.LRFHouseRisk.picture(`find-${PESTS[one.code]}`) : '', one.name, h('small', { 'data-look': one.worse ? 'hot' : null }, one.said)), say(one.place || gardenName(one.gardenId), 'Look again on the next walk'), foundLines(rest.slice(0, FINDS - 1), ids)];
    }
    const foundLines = (finds, ids) => finds.map(f => line(f.name, h('small', { 'data-look': f.worse ? 'hot' : null }, ids.length > 1 ? gardenName(f.gardenId) : f.said)));
    /** The disease a house is most open to, what it looks like and what to do; the next ones; and what the walk found that is none of them. */
    function health(place) {
      const ids = [place.g.id], risk = riskOf(place), [one, ...others] = risk?.list || [];
      if (!one) return foundIn(ids);
      return [plate(one.pic, one.name, one.pill), say(one.act, one.here ? `Found here. ${one.when}` : one.when),
        others.filter(t => t.tone !== 'none' || t.here).sort((a, b) => b.here - a.here).slice(0, FINDS).map(t => line(t.here ? `${t.name}, found here` : t.name, t.pill)), foundLines(findsIn(ids).filter(f => !risk.tells(f.code)).slice(0, 1), ids)];
    }

    // ── what each section says first, and its keys ──
    const HEADS = {
      air() {
        const off = view.houses().filter(x => H.state(x, Date.now()).level !== 'ok'), blind = houses().some(p => !p.x);
        return { say: off.length > 1 && off.length === view.houses().length ? 'Every house needs a look' : off.length ? `${listed(off.map(K.viewName))} ${off.length > 1 ? 'need' : 'needs'} a look` : blind ? 'Every house with a thermometer is where it should be' : 'Every house is where it should be', look: off.length ? 'hot' : null, keys: () => [page.readKey(), named(P.key('Last 24 hours', page.showDay), 'sec.air')] };
      },
      doors() {
        const asks = houses().flatMap(p => [doorsOf(p)?.warn ? doorsOf(p).say : '', clothOf(p)?.late ? clothOf(p).say : ''].filter(Boolean).map(words => `${p.name}: ${words}`));
        return { say: asks.length ? asks[0] + (asks.length > 1 ? `, and ${num(asks.length - 1)} more` : '') : 'You move them, and mark them here', look: asks.length ? 'hot' : null };
      },
      water() {
        const rows = week(), known = rows.filter(r => r.now), dry = known.filter(goesDry), soaked = known.filter(r => r.now.state === 'Too wet'), blank = rows.length > known.length ? `, and ${num(rows.length - known.length)} not worked out` : '';
        const words = dry.length ? `${plural(dry.length, 'zone')} too dry by Sunday` : !rows.length ? 'No zone is set up' : !known.length ? 'No zone is worked out yet' : soaked.length ? `${soaked.length > 1 ? `${plural(soaked.length, 'zone')} are` : `${zoneName(soaked[0])} is`} too wet${blank || ', and nothing goes dry'}` : `No zone goes dry by Sunday${blank}`;
        return { say: words, look: dry.length ? 'hot' : soaked.length ? 'blu' : null, keys: () => [named(P.key('This week', toWeek), 'sec.water')] };
      },
      feed() {
        const all = feeds(), due = all.filter(f => f.rank < DUE), blank = all.filter(f => f.rank === UNKNOWN).length;
        return { say: due.length ? `${due[0].d.name}: ${due[0].say.toLowerCase()}${due.length > 1 ? `, and ${num(due.length - 1)} more` : ''}` : blank ? `How long ${blank > 1 ? `${num(blank)} feeds last` : 'a feed lasts'} is not known yet` : all.length ? 'No tank is due' : 'No tank is set up', look: due.length ? 'hot' : null, keys: () => [named(P.key('Open feed', toFeed), 'sec.feed')] };
      },
      health() {
        const told = houses().filter(p => p.g).map(p => ({ p, risk: riskOf(p) })).filter(r => r.risk), bad = told.flatMap(({ p, risk }) => risk.list.filter(t => t.tone === 'bad').map(t => ({ t, p })))[0], open = bad ? 0 : findsIn([...fields(), ...houses().map(p => p.g).filter(Boolean)].map(g => g.id)).length;
        const words = bad ? `${bad.t.name} risk is high in ${bad.p.name}` : told.some(r => r.risk.air === 'reading') ? 'Reading the last nights’ air' : told.some(r => r.risk.air === 'missed') ? 'Not every disease risk could be read' : told.some(r => r.risk.air === 'running') ? 'Last night is not over yet' : open ? `${plural(open, 'find')} open from the farm walk` : told.some(r => r.risk.air === 'read') ? (told.some(r => r.risk.air === 'none') ? 'No disease risk is high where the humidity is read' : 'No disease risk is high') : told.length ? 'No house reads its humidity, so look on the walk' : 'Nothing open from the farm walk';
        return { say: words, look: bad ? 'hot' : null, keys: () => [named(P.key('Start the walk', () => root.LRFWalkView.open()), 'sec.health')] };
      }
    };
    const head = kind => once('head.' + kind, HEADS[kind]);

    // ── a section ──
    const PANELS = { air, doors, water: p => waterOf([p.g.id]), feed: p => feedOf([p.g.id]), health };
    /** What a house with no beds in the plan has to say of its water: only that; feed and health the same in fewer words. */
    const unplanned = (kind, name) => (kind === 'water' ? [drawnHouse(name), say('Not in the plan yet', 'Its beds or benches bring in water, feed and health')] : [quiet('Not in the plan yet')]);
    /** The fields, or what is outside for the air and the doors. */
    function ground(kind) {
      const ids = fields().map(g => g.id), body = kind === 'air' ? outside() : kind === 'doors' ? windOutside() : kind === 'water' ? waterOf(ids) : kind === 'feed' ? feedOf(ids) : foundIn(ids);
      return ['air', 'doors'].includes(kind) ? { id: 'fields', name: 'Outside', press: K.W ? view.weather : null, body } : ids.length ? { id: 'fields', name: 'Fields', press: toFields, body } : null;
    }
    function places(kind) {
      const plan = !['air', 'doors'].includes(kind), list = houses().filter(p => !phone() || !plan || p.g);
      return [...list.map(p => ({ ...p, press: () => view.open(p.id), word: kind === 'air' ? standing(p) : null, old: !!p.x && isOld(p.x), body: plan && !p.g ? unplanned(kind, p.name) : PANELS[kind](p) })), ground(kind)].filter(Boolean);
    }
    /** One section. folded: on a phone it stands under a key that already says its name and its first words. */
    function el(kind, folded) {
      const { say: words, look, keys } = head(kind), { name } = SECTIONS[kind];
      return h('section.np-ov-sec', { 'aria-label': name, dataset: { sec: kind } }, folded ? null : h('header', h('h3', name), h('p', { 'data-look': look }, words), keys ? h('div', keys()) : null),
        h('div.np-ov-places', { style: { '--cols': houses().length + 1 } }, places(kind).map(p => h('div.np-ov-place', { 'data-look': p.old ? 'old' : p.word?.look === 'hot' ? 'alert' : null, dataset: { place: p.id, hook: kind === 'air' ? 'climate-card' : undefined } },
          h('div.np-ov-whose', p.press ? named(h('button.np-ov-who', { type: 'button', onclick: p.press }, p.name, P.icon('right')), `who.${kind}.${p.id}`) : h('b.np-ov-who', p.name), p.word ? h('b', { 'data-look': p.word.look }, p.word.words) : null), p.body))));
    }

    // ── with nothing growing ──
    /** Whether anything stands in a bed today. */
    const growing = () => once('growing', () => App.state.plan.gardens.some(g => g.active !== false && root.LRFCore.units(App.state.engine, g.id, today()).climate.occupants.length));
    /** The next planting that goes into a bed: { p, on, gardenId }, or null. */
    function firstPlanting() {
      const eng = App.state.engine, now = today();
      return App.state.plan.plantings.map(p => ({ p, on: eng.calc(p)?.field, gardenId: eng.bedOf(p.bedId)?.gardenId })).filter(x => x.gardenId && E.validDate(x.on)).map(x => ({ ...x, on: E.d2s(x.on) })).filter(x => x.on >= now).sort((a, b) => a.on.localeCompare(b.on))[0] || null;
    }
    /** A low sun over four rows of hills. */
    function scenery() {
      const W = 1200, n = v => v.toFixed(1), ridge = (y, tall, turn) => {
        const pts = Array.from({ length: 9 }, (_, i) => [i * W / 8, y + tall * Math.sin(i * 1.35 + turn) + tall * 0.5 * Math.sin(i * 2.3 + turn * 2)]);
        return s('path', { d: pts.slice(1).reduce((d, [x, y2], i) => `${d}C${n((pts[i][0] + x) / 2)} ${n(pts[i][1])} ${n((pts[i][0] + x) / 2)} ${n(y2)} ${n(x)} ${n(y2)}`, `M0 ${n(pts[0][1])}`) + 'V260H0Z' });
      };
      return s('svg', { class: 'np-ov-scene', viewBox: `0 0 ${W} 260`, preserveAspectRatio: 'xMidYMax slice', 'aria-hidden': 'true' }, s('circle', { cx: 960, cy: 84, r: 66 }), s('circle', { cx: 960, cy: 84, r: 38 }), ridge(150, 22, 0), ridge(182, 18, 1.3), ridge(214, 14, 2.4), ridge(246, 8, 4));
    }
    /** One card in place of water, feed and health until the first crop goes into a bed. */
    function rest() {
      const first = firstPlanting();
      return h('section.np-ov-sec.np-ov-rest', { 'aria-label': 'Water, feed and health', dataset: { sec: 'rest' } }, scenery(),
        h('h3', first ? `Water, feed and health rest until ${E.s2d(first.on).toLocaleDateString('en-US', { month: 'long', day: 'numeric' })}` : 'Water, feed and health rest'),
        h('p', first ? `The first planting goes into ${App.state.plan.gardens.find(g => g.id === first.gardenId).name}. Each comes back here that day.` : 'Nothing is planned in a bed yet.'),
        first ? named(P.key('See the first planting', () => {
          App.setView('map');
          App.setDate(E.s2d(first.on));
          App.select({ type: 'planting', id: first.p.id });
        }, { look: 'go' }), 'first') : null);
    }

    return { houses, water, outside, shades, head, el, rest,
      fresh: () => {
        read = {};
      },
      /** The sections there are now, in their order; `resting` where water, feed and health are the one card. */
      list: () => Object.keys(SECTIONS).filter(k => ['air', 'doors'].includes(k) || (water() && growing())),
      resting: () => water() && !growing() };
  }
  root.LRFHouseSections = { start, feeds, SECTIONS, toWeek, named, plural, deg, listed, isOld, icon };
})(window);
