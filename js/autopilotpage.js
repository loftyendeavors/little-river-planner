/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Autopilot (#1376): every ask for a yes on one page. Water's week and its extra runs, what the rules would set in each house, and a recipe for the next
 * fill, each with how much, why, where it stands on its scale, when, and two answers. The figures and the answers are This week's (js/waterweekview.js),
 * Climate's (js/housepage.js) and Feed's (js/feedview.js); nothing is worked out here.
 *
 * Nothing is sent from this page. A yes to water or to a recipe is kept in the plan. A yes to a house's settings has the greenhouse service write them out
 * and opens that house, where Send stands.
 *
 * A house on Hold keeps its asks here in gray, without keys, and is not asked about its air anywhere else. Hold is a choice of this browser. Dry soil and
 * tanks go on being said on Water, so that a hold that was forgotten never hides them.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, P = root.LRFParts, H = root.LRFHouses, W = root.LRFWaterWeekView.page, D = root.LRFDosatrons;
  const { h, s, num } = UI;
  const VIEW = 'autopilot', HOLD = 'lrf-next:autopilot-hold';
  const at = { open: '' };   // on a phone, the ask whose zones are unfolded
  let page = null, from = '';   // from: the page it was opened from
  const phone = () => P.onPhone(), shown = () => App.state.ready && App.state.view === VIEW;
  const on = () => root.LRFClimateView.on() || root.LRFWaterView.on();
  const listed = names => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);
  const span = figures => (lo => hi => (lo === hi ? num(lo) : `${num(lo)} to ${num(hi)}`))(Math.min(...figures))(Math.max(...figures));
  const percent = level => `${num(level, 0)}%`, deg = f => `${num(f)}°`;
  const inLine = name => name[0].toLowerCase() + name.slice(1);
  /** Keeps the keyboard's place when the page is drawn again: the key by the same name takes it. */
  const named = (el, name) => {
    el.dataset.at = name;
    return el;
  };

  // ── the houses on Hold ──
  function held() {
    try {
      const list = JSON.parse(localStorage.getItem(HOLD) || '[]');
      return new Set(Array.isArray(list) ? list : []);
    } catch {
      return new Set();
    }
  }
  /** Is a house on Hold: by its garden in the plan, with Water on or off, or by its own id where the plan has none. */
  const holds = id => held().has(id);
  function hold(id, yes) {
    const list = held();
    if (yes) list.add(id);
    else list.delete(id);
    try {
      localStorage.setItem(HOLD, JSON.stringify([...list]));
    } catch {
      UI.toast('This browser keeps nothing, so the house could not be put on Hold.');
    }
    root.LRFPanels.drawLoose();
    draw();
  }

  // ── what asks ──
  /**
   * An ask: { id, sign, title, figure, why, read, scale or says, when, zones, yes, press, leave, see, shut, hold }. read is the reading in words, [figure, words];
   * scale is for strip(); says stands in its place where no good range is known: [[figure, words], …], the last one with a yes. hold: the house on Hold.
   */
  const dayOf = (v, iso) => (iso === v.day ? 'Today' : root.LRFEngine.s2d(iso).toLocaleDateString('en-US', { weekday: 'short', month: 'long', day: 'numeric' }));
  const under = z => (z.row.now && W.sundayOf(z) ? W.sundayOf(z).level - z.row.refill : Infinity);
  const soil = (z, a, b, bad) => ({ bands: ['Soil too dry', 'Ideal', 'Too wet'], from: { at: W.placeOn(a[0], z.row.refill), figure: percent(a[0]), words: a[1], bad }, to: { at: W.placeOn(b[0], z.row.refill), figure: percent(b[0]), words: b[1], bad: b[0] < z.row.refill } });
  const soilRead = z => (z.row.now ? [percent(z.row.now.level), `soil, too dry under ${percent(z.row.refill)}`] : null);
  const byHand = zones => (new Set(zones.map(z => z.row.clock)).size > 1 ? 'you set the clocks' : 'you set the clock');
  function waterAsks(v) {
    const out = [], offline = new Set(v.offline.map(c => c.name)), zoneLine = (z, words) => ({ name: W.nameOf(z), words, off: offline.has(z.row.clock) });
    if (v.waits.length) {
      const zones = v.waits.map(id => v.byId.get(id)), [z] = [...zones].sort((a, b) => under(a) - under(b)), minutes = zones.map(x => x.row.thisWeek.minutesADay).filter(x => x != null);
      const moves = Object.entries(v.week.approval.houses).filter(([, x]) => x.plan?.move?.kind === 'move').map(([id]) => W.placeOf(id));
      const kept = [...new Set(zones.map(x => x.gardenId).filter(holds))].map(W.placeOf);
      out.push({ id: 'week', sign: 'drip', title: `Water ${zones.length === 1 ? W.nameOf(z) : `${num(zones.length)} zones`} this week,`, figure: minutes.length ? `${span(minutes)} min a day` : 'minutes not set',
        why: [z.row.now ? `${W.nameOf(z)} is at ${percent(z.row.now.level)}.` : '', moves.length ? `With this week’s one move for ${listed(moves)}.` : '', kept.length ? `${listed(kept)} ${kept.length > 1 ? 'are' : 'is'} in it, on Hold or not: the week is approved as one.` : ''].filter(Boolean).join(' '), read: soilRead(z),
        scale: z.row.now ? soil(z, [z.row.now.level, 'now'], [W.sundayOf(z).level, 'Sunday'], z.row.now.level < z.row.refill) : null, when: ['This week', byHand(zones)],
        zones: zones.map(x => zoneLine(x, W.minutesOf(x.row.thisWeek))), yes: zones.length === 1 ? 'Approve' : `Approve all ${num(zones.length)}`, press: () => W.approveWeek(v), see: () => root.LRFWaterView.openPart('This week'), shut: v.shut });
    }
    for (const ask of v.asks.filter(x => x.kind === 'extra')) {
      const free = W.freeIn(ask), waits = free.filter(z => !holds(z.gardenId));
      const row = (zones, on) => {
        const [z] = [...zones].sort((a, b) => a.ask.left.level - a.row.refill - (b.ask.left.level - b.row.refill)), one = zones.length === 1;
        return { id: `extra.${ask.key}.${on}`, sign: 'drip', title: `Water ${one ? W.nameOf(z) : `${num(zones.length)} zones`}`, figure: `${span(zones.map(x => x.ask.minutes))} min more`,
          why: `${W.cause(ask.item)}${one || !z.row.now ? '' : ` ${W.nameOf(z)} is at ${percent(z.row.now.level)}.`}`, read: soilRead(z), scale: soil(z, [z.ask.left.level, 'Sunday if left'], [z.ask.ends.level, 'with water'], z.ask.left.level < z.row.refill),
          when: [dayOf(v, ask.item.on), byHand(zones)], zones: one && !offline.has(z.row.clock) ? [] : zones.map(x => zoneLine(x, `${num(x.ask.minutes)} min`)), yes: one ? 'Approve' : `Approve all ${num(zones.length)}`,
          press: () => W.answer(v, ask.item, zones, 'approved'), leave: () => W.answer(v, ask.item, zones, 'declined'), shut: v.shut, hold: on };
      };
      if (waits.length) out.push(row(waits, ''));
      for (const id of new Set(free.filter(z => holds(z.gardenId)).map(z => z.gardenId))) out.push(row(free.filter(z => z.gardenId === id), W.placeOf(id)));
    }
    return out;
  }
  function airAsks(houses) {
    return houses.filter(x => x.ask).map(x => {
      const { list, still, press, leave } = x.ask, [m] = list, many = list.length > 1, moves = m.from !== undefined && m.to !== undefined, own = q => (q.from !== undefined && q.to !== undefined ? `${deg(q.from)} to ${deg(q.to)}` : 'Change');
      return { id: `air.${x.id}`, sign: 'roof', title: many ? x.name + ',' : `${x.name}: ${inLine(m.title)}`, figure: many ? `${num(list.length)} changes` : moves ? `${deg(m.to)}, not ${deg(m.from)}` : '', why: `${m.why}.`,
        read: many ? ['', list.map(q => q.title).join(', ')] : moves ? [deg(m.from), `now, ${deg(m.to)} with your yes`] : null, says: many || !moves ? null : [[deg(m.from), 'now'], [deg(m.to), 'with your yes']],
        when: ['Once sent', 'on its own page'], zones: many ? list.map(q => ({ name: q.title, words: own(q) })) : [], yes: 'Approve', shut: still, hold: holds(x.key) ? x.name : '', leave: () => {
          leave();
          draw();
        }, press: () => {
          x.open();
          press();
        } };
    });
  }
  /** A place on the scale of an element's own aim, 0 to 100: the good range stands from 30 to 85, as Ideal does for soil. */
  const placeIn = ([lo, hi], v) => (v < lo ? 30 * Math.max(0.1, v / lo) : v <= hi ? 30 + 55 * (v - lo) / (hi - lo || 1) : Math.min(97, 85 + 15 * (v - hi) / (hi * 0.4)));
  function feedAsks(models) {
    return models.filter(m => m.pendingSuggestion).map(m => {
      const sug = m.pendingSuggestion, { recipe } = sug, [x] = recipe, one = recipe.length === 1, [c] = sug.change, el = c && m.guide.elements.find(e => e.el === c.el), aim = el?.aim, name = el && root.LRFFeedView.ELEMENT_NAMES[el.el];
      const lb = q => `${q.lbFullTank < 0 ? '−' : one ? '' : '+'}${num(Math.abs(q.lbFullTank), 2)} lb`, houses = [...new Set(m.feeds.gardenIds)], on = houses.length && houses.every(holds), days = m.daysToFill, now = el && [`${num(el.ppm)} ppm`, `${inLine(name)} in the feed`];
      const after = el && el.ppm + c.ppm;
      return { id: `feed.${m.d.id}`, sign: 'feed', title: one ? `${x.lbFullTank < 0 ? 'Take out' : 'Add'} ${inLine(x.product)}, ${m.d.name},` : `Change the recipe, ${m.d.name},`, figure: one ? lb(x).replace('−', '') : `${num(recipe.length)} fertilizers`, why: sug.backsIt, read: now || null,
        scale: aim ? { bands: [`${name} low`, `Good, ${num(aim[0])} to ${num(aim[1])} ppm`, 'High'], from: { at: placeIn(aim, el.ppm), figure: now[0], words: 'now', bad: el.ppm < aim[0] || el.ppm > aim[1] }, to: { at: placeIn(aim, after), figure: `${num(after)} ppm`, words: 'with it' } } : null,
        says: el && !aim ? [now, [`${num(after)} ppm`, 'with it']] : null, when: [days ? `The fill in ${num(days)} ${days === 1 ? 'day' : 'days'}` : days === 0 ? 'Today’s fill' : 'The next fill', `${one ? `you mix tank ${x.tank}` : 'you mix it'}`],
        zones: one ? [] : recipe.map(q => ({ name: `${q.product}, tank ${q.tank}`, words: lb(q) })), yes: 'Approve', press: () => root.LRFFeedView.answer(m, 'approved'), leave: () => root.LRFFeedView.answer(m, 'declined'), shut: !!App.windowState(), hold: on ? listed(houses.map(W.placeOf)) : '' };
    });
  }
  /** What was said yes to and can still be taken back: { id, title, words, undo }. */
  function given(v, models) {
    const out = [], shut = !!App.windowState();
    if (v && v.week.approved && !v.waits.length && W.approvedOn(v) === 'Approved today') out.push({ id: 'week', title: 'The week’s water', words: 'Kept in the plan. Set the minutes on the clocks: nothing is sent to them.', undo: () => W.undoWeek(v) });
    for (const ask of v ? v.asks.filter(x => x.kind === 'extra') : []) {
      const zones = ask.zones.filter(z => z.ask.answer), one = zones.length === 1;
      if (zones.length) out.push({ id: `extra.${ask.key}`, title: `Water ${one ? W.nameOf(zones[0]) : `${num(zones.length)} zones`}`, words: `${span(zones.map(z => z.ask.minutes))} min more ${W.dayWord(v, ask.item.on)}, kept in the plan. Set it on ${one ? 'its clock' : 'the clocks'}: nothing is sent to ${one ? 'it' : 'them'}.`, undo: () => W.answer(v, ask.item, zones, 'open') });
    }
    for (const m of models.filter(x => x.acceptedSuggestion)) {
      out.push({ id: `feed.${m.d.id}`, title: `${m.d.name}: the new recipe`, words: 'You mix it at the next fill. Feed says how much of each.', undo: () => (root.LRFFeedView.undoes(root.LRFFeedView.answerLabel(m, 'approved')) ? App.undo() : root.LRFFeedView.answer(m, 'declined')) });
    }
    return out.map(x => ({ ...x, shut }));
  }
  /** Why an ask may be missing: no forecast, or a house that is not read. */
  function unknown(v, houses) {
    const gone = houses ? houses.filter(x => x.old).map(x => x.name) : [];
    return [v && v.blind && v.zones.length ? `${W.noForecast(v) || v.blind} No extra water is asked for without one.` : '', houses && !houses.length ? 'The houses have not been read yet, so nothing is suggested for their air.' : gone.length ? `${listed(gone)} ${gone.length > 1 ? 'have' : 'has'} no new reading, so nothing is suggested for ${gone.length > 1 ? 'their' : 'its'} air.` : ''].filter(Boolean);
  }
  function read() {
    const v = root.LRFWaterView.forAutopilot(), houses = root.LRFClimateView.forAutopilot(), models = v ? D.seen(App.state.plan.lrfNext?.waterFeed || {}, App.state.plan, App.shows()).map(root.LRFFeedView.model) : [];
    const asks = [...(v ? waterAsks(v) : []), ...airAsks(houses || []), ...feedAsks(models)], inside = root.LRFCore.houseIds(App.state.engine), places = new Map((houses || []).map(x => [x.key, x.name]));
    for (const id of [...(v ? v.zones.map(z => z.gardenId) : []), ...models.flatMap(m => m.feeds.gardenIds)]) if (inside.includes(id) && !places.has(id) && W.gardenOf(id)) places.set(id, W.placeOf(id));
    return { asks: [...asks.filter(a => !a.hold), ...asks.filter(a => a.hold)], done: given(v, models), unknown: unknown(v, houses), places: [...places], houses: houses || [] };
  }

  // ── the page ──
  /* what an ask is about, 64 by 64: drip on its line, a roof vent lifted, a Dosatron on its tank */
  const PIPE = 'M5 13H59';
  const SIGNS = {
    drip: () => [s('path', { d: PIPE, class: 'np-ap-pipe' }), [19, 45].map(x => [s('path', { d: `M${x} 18V24` }), s('path', { d: `M${x} 32c6 8 9.500 11.500 9.500 16.500a9.500 9.500 0 0 1-19 0c0-5 3.500-8.500 9.500-16.500Z`, class: 'np-ap-blue' })])],
    roof: () => [s('path', { d: 'M10 58V32L32 16L54 32V58Z', class: 'np-ap-pale' }), s('path', { d: 'M30 16L56 8', class: 'np-ap-pipe' })],
    feed: () => [s('path', { d: 'M6 21H58', class: 'np-ap-pipe' }), s('path', { d: 'M23 27V13a9 9 0 0 1 18 0V27Z', class: 'np-ap-blue' }), s('path', { d: 'M32 28V50' }), s('path', { d: 'M16.500 47H47.500L46 59H18Z', class: 'np-ap-green' }), s('path', { d: 'M14.500 36H49.500L46 59H18Z' })]
  };
  const tile = a => h('i.np-ap-tile', { dataset: { sign: a.sign } }, s('svg', { viewBox: '0 0 64 64', 'aria-hidden': 'true' }, SIGNS[a.sign]()));
  /** The reading on its scale: the open ring is where it stands, or goes if left; the full one where a yes takes it. */
  function strip({ bands, from: a, to: b }) {
    const [lo, hi] = a.at <= b.at ? [a, b] : [b, a], left = `max(0px, min(calc(${lo.at}% - 72px), calc(100% - 264px)))`, words = x => h('b', { 'data-look': x.bad ? 'hot' : x === b ? 'go' : null, style: { left: x === lo ? left : `min(calc(100% - 128px), max(calc(${hi.at}% - 32px), calc(${left} + 136px)))` } }, x.figure, ' ', h('small', x.words));
    const spot = (x, kind) => h('i', { dataset: { kind, tone: x.bad ? 'hot' : 'good' }, style: { left: `${x.at}%` } }), said = x => `${x.figure} ${x.words}${x.bad ? ', outside the good range' : ''}.`;
    return h('div.np-ap-scale', { role: 'img', 'aria-label': `${said(a)} ${said(b)}` }, h('p', words(lo), words(hi)),
      h('div.np-w-soil', h('i'), h('i'), h('i'), h('i', { dataset: { kind: 'reach', tone: 'good' }, style: { left: `${lo.at}%`, width: `${hi.at - lo.at}%` } }), spot(a, 'left'), spot(b, 'more')), h('div.np-ap-bands', bands.map(x => h('small', x))));
  }
  const reading = a => (a.scale ? strip(a.scale) : a.says ? h('p.np-ap-says', a.says.map(([figure, words], i) => h('span', h('b', { 'data-look': i ? 'go' : null }, figure), ' ', h('small', words)))) : h('p.np-ap-says'));
  function keysOf(a, first) {
    if (a.hold) return h('p.np-ap-held', `${a.hold} is on Hold`);
    const big = phone(), no = a.leave ? P.key('Leave it', a.leave, { hook: 'ap-leave', shut: a.shut, big, label: `Leave it: ${a.title}` }) : P.key('See it', a.see, { big, label: 'See the week in Water' });
    return h('div.np-ap-keys', named(no, `no.${a.id}`), named(P.key(big ? 'Approve' : a.yes, a.press, { hook: 'ap-approve', look: first ? 'go' : 'pale', shut: a.shut, big, label: `${a.yes}: ${a.title} ${a.figure}` }), `yes.${a.id}`));
  }
  const titleOf = a => h('h2', { 'data-own': true }, a.title, a.figure ? [' ', h('em', a.figure)] : null);
  const OFF = n => `${n === 1 ? 'Its clock is' : 'Their clocks are'} offline`;
  function zoneLine(a) {
    const off = a.zones.filter(z => z.off).length;
    return a.zones.length ? h('div.np-ap-zones', a.zones.map(z => h('p', { 'data-off': z.off || null }, h('small', { 'data-own': true }, z.name), h('b', z.words))), off ? h('p.np-ap-off', OFF(off)) : null) : null;
  }
  const readLine = a => (a.read ? h('p.np-ap-read', a.read[0] ? h('b', a.read[0]) : null, a.read[0] ? ' ' : null, a.read[1]) : null);
  const row = (a, first) => h('article.np-ap-ask', { 'aria-label': a.title, 'data-held': a.hold ? '' : null, dataset: { hook: 'ap-ask', ask: a.id } }, tile(a), h('div.np-ap-what', titleOf(a), h('p', a.why), readLine(a)), reading(a), h('p.np-ap-when', h('b', a.when[0]), h('small', a.when[1])), keysOf(a, first), zoneLine(a));
  function phoneCard(a, first) {
    const open = at.open === a.id, off = a.zones.filter(z => z.off).length;
    const fold = a.zones.length ? named(P.key('', () => {
      at.open = open ? '' : a.id;
      draw();
    }, { icon: open ? 'up' : 'down', look: 'quiet', hook: 'ap-fold', label: open ? 'Fold it up' : 'See each one' }), `fold.${a.id}`) : null;
    if (fold) fold.setAttribute('aria-expanded', String(open));
    return h('article.np-card.np-ap-card', { 'aria-label': a.title, 'data-held': a.hold ? '' : null, dataset: { hook: 'ap-ask', ask: a.id } }, tile(a), h('div.np-ap-what', titleOf(a), readLine(a) || h('p', a.why), off && !open ? h('p.np-ap-off', a.zones.length === 1 ? OFF(1) : `${num(off)} with ${off === 1 ? 'its' : 'their'} clock offline`) : null), fold, open ? [h('p.np-ap-why', a.why), zoneLine(a)] : null,
      h('footer', h('p.np-ap-when', h('b', a.when[0]), h('small', a.when[1])), keysOf(a, first)));
  }
  const doneRow = x => h('section.np-card.np-ap-done', { 'aria-label': `Approved: ${x.title}`, dataset: { hook: 'ap-done' } }, h('i', P.icon('tick')), h('p', h('b', { 'data-own': true }, x.title), h('small', x.words)), named(P.key('Undo', x.undo, { look: 'pale', hook: 'ap-undo', shut: x.shut, label: `Undo: ${x.title}` }), `undo.${x.id}`));
  function houseCard(places) {
    if (!places.length) return null;
    return h('section.np-card.np-ap-houses', { 'aria-label': 'Suggestions by house', dataset: { hook: 'ap-houses' } }, h('div', h('h3', 'Suggestions by house'), h('small', 'Hold is kept on this device. Water and Feed still say what is dry or empty.')), places.map(([id, name]) => {
      const seg = P.segment(`Suggestions for ${name}`, [['on', 'Suggest'], ['hold', 'Hold']], holds(id) ? 'hold' : 'on', to => hold(id, to === 'hold'));
      [...seg.children].forEach((b, i) => named(b, `${i ? 'hold' : 'on'}.${id}`));
      return h('div', { dataset: { house: id } }, h('b', { 'data-own': true }, name), seg);
    }));
  }
  /** What Autopilot keeps to and what it changed by itself stand with a house's own controls, and only where the greenhouse service gives them. */
  const DOORS = [['limits', 'Limits'], ['log', 'What it did']];
  const doors = m => DOORS.map(([kind, words]) => [words, m.houses.find(x => x[kind])?.[kind], kind]).filter(([, open]) => open);
  function laptop(m, says) {
    const back = named(P.key(backTo()[1], leave, { icon: 'left', look: 'white', label: `Back to ${backTo()[1]}` }), 'back');
    const head = h('header.np-head', back, h('h1', 'Autopilot'), h('span', { role: 'status' }, m.asks.length ? says : ''), h('div.np-keys', doors(m).map(([words, open, kind]) => named(P.key(words, open, { look: 'white' }), kind))));
    return [head, m.asks.length ? h('section.np-card.np-ap-list', { 'aria-label': 'What asks for a yes' }, m.asks.map((a, i) => row(a, !i))) : h('section.np-card.np-ap-none', h('h2', says))];
  }
  const phonePage = (m, says) => [P.phoneHead('Autopilot', { note: h('span', { role: 'status' }, says), back: leave }), m.asks.map((a, i) => phoneCard(a, !i))];
  function draw() {
    if (!shown() || !page) return;
    if (!on()) return leave();
    const m = read(), n = m.asks.filter(a => !a.hold).length, says = n ? `${num(n)} ${n === 1 ? 'waits' : 'wait'} for your yes` : 'Nothing waits for your yes';
    const stood = page.scrollTop, kept = page.contains(document.activeElement) ? document.activeElement.dataset.at : '';
    page.toggleAttribute('data-phone', phone());
    page.replaceChildren(...[phone() ? phonePage(m, says) : laptop(m, says), m.unknown.length ? h('p.np-ap-unknown', { dataset: { hook: 'ap-unknown' } }, m.unknown.join(' ')) : null, m.done.map(doneRow), houseCard(m.places),
      phone() && doors(m).length ? h('nav.np-topkeys.np-ap-doors', { 'aria-label': 'Of Autopilot' }, doors(m).map(([words, open, kind]) => named(P.key(words, open, { look: 'white' }), kind))) : null].flat(3).filter(Boolean));
    page.scrollTop = stood;
    if (kept) (page.querySelector(`[data-at="${CSS.escape(kept)}"]:not(:disabled)`) || page).focus({ preventScroll: true });
    return undefined;
  }

  // ── the ways in and out ──
  const tabOf = view => document.querySelector(`[data-view-btn="${view}"]`);
  /** The page the way back leads to, with its name: the one it was opened from, where that is still switched on. */
  function backTo() {
    const view = [from, 'climate', 'water'].find(x => x && tabOf(x) && !tabOf(x).hidden) || (phone() ? 'sow' : 'map');
    return [view, tabOf(view).textContent.trim()];
  }
  /** The page before this one, for its way back. */
  function passed() {
    if (App.state.view !== VIEW) from = App.state.view;
  }
  const go = view => (phone() ? root.LRFSowView.openPage(view) : App.setView(view));
  function leave() {
    go(backTo()[0]);
  }
  const open = () => go(VIEW);
  /** The word of the bar it stands under: Houses while the farm has one there, else Field. */
  const wordNow = () => (tabOf('climate').hidden && !root.LRFWaterView.wordsNow().includes('houses') ? 'field' : 'houses');
  /** The page comes on screen: the houses and the forecast are read as Climate has them read, and the clocks as This week has them. */
  function arrive() {
    if (!shown()) return page?.replaceChildren();
    if (!page) document.getElementById('autopilotView').append(page = h('div.np.np-ap', { tabIndex: -1, dataset: { hook: 'autopilot-page' } }));
    root.LRFClimateView.lend({ open: shown, read: draw });
    draw();
    root.LRFWaterView.clocksRead();
    return undefined;
  }
  function init() {
    App.on('view', passed);
    App.on('view', arrive);
    for (const event of ['plan', 'phone', 'sync']) App.on(event, draw);
  }
  root.LRFAutopilotPage = { init, draw, open, on, holds, wordNow };
})(window);
