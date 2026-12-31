/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Water, This week: what needs the grower first, then a card a garden, the driest first, and the garden pressed in full at the right (from the foot
 * on a phone). A garden's week is seven pillars, one a day, filled to the water its soil holds: pale for the days gone, blue for today and what is
 * ahead, orange where it is too dry, green for what an extra run brings. One thin line across them marks where the ground is too dry.
 *
 * The week, its words and what a press keeps are js/waterweekview.js's; a garden's feed is what Feed says of its Dosatron (js/feedview.js). The
 * page works no figure out, and says so where one is not known. A yes is kept in the plan. Nothing on this page reaches a clock. */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, P = root.LRFParts, A = root.LRFAdviceLog, K = root.LRFWalkLog, F = root.LRFCore, E = root.LRFEquipment, D = root.LRFDosatrons;
  const { at, look, weekday, monthDay, count, minutesOf, gardenOf, placeOf, nameOf, shortName, dayWord, sundayOf, approvedOn, daysOf, answerOf, whyExtra, cause, noForecast, approveWeek, undoWeek, answer, isOut, leaveOut, freeIn } = root.LRFWaterWeekView.page;
  const { h, s, num } = UI;
  const book = () => App.state.plan.lrfNext?.waterFeed || {};
  const now = () => new Date().toISOString();
  const s2d = iso => root.LRFEngine.s2d(iso), inDays = (iso, n) => root.LRFEngine.d2s(root.LRFEngine.addDays(s2d(iso), n));
  const percent = level => `${num(level, 0)}%`;
  const listed = names => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);
  const span = figures => (lo => hi => (lo === hi ? num(lo) : `${num(lo)} to ${num(hi)}`))(Math.min(...figures))(Math.max(...figures));

  // ── what a press opens ──
  function press(v, what) {
    at.pressed = what;
    at.sheet = v.phone;
    v.ctx.redraw();
    if (!v.phone) document.querySelector('.np-ww-panel')?.scrollIntoView({ block: 'nearest' });
  }
  function unfold(v, what) {
    if (!at.open.delete(what)) at.open.add(what);
    v.ctx.redraw();
  }
  const key = (words, act, look) => P.key(words, act, look);

  // ── the gardens ──
  /** A zone with nothing growing on it takes no water, so it rests in a list of its own. */
  const rests = z => !z.row.crops.length && !z.ask;
  /** Too dry, in the whole percents the page shows, so that no pillar marked 50% is called drier than 50%. */
  const under = (z, level) => Math.round(level) < Math.round(z.row.refill);
  /** The first day from today that ends too dry on the minutes a zone has; '' for none. A zone that asks for an extra run always has one. */
  function dryDay(v, z) {
    const { here, today } = daysOf(v, z), ahead = here.slice(today), waits = z.ask && !z.ask.answer;
    return (ahead.find(d => under(z, d.pctFull)) || (waits ? ahead.find(d => d.pctFull < z.row.refill) : null))?.date || '';
  }
  /** How a zone stands, in two or three words. */
  function stands(v, z) {
    if (!z.row.now) return { words: 'Can’t tell' };
    const dry = dryDay(v, z);
    if (under(z, z.row.now.level)) return { tone: 'hot', words: 'Too dry now' };
    if (dry) return { tone: 'hot', words: dry === v.day ? 'Dry tonight' : `Dry ${weekday(dry)}`, ahead: true };
    return z.row.now.state === 'Too wet' ? { tone: 'blu', words: 'Too wet' } : { tone: 'good', words: 'Good all week' };
  }
  const over = z => (z.row.now ? z.row.now.level - z.row.refill : Infinity);
  /**
   * The zones that water something, a garden to a card and the driest first in both. A zone whose extra run is answered keeps its place, so that no
   * card moves away under a press.
   */
  function gardensOf(v) {
    const by = new Map(), needs = z => (z.ask || (z.row.now && dryDay(v, z)) ? 0 : 1), drier = (a, b) => needs(a) - needs(b) || over(a) - over(b) || a.name.localeCompare(b.name);
    for (const z of v.zones.filter(x => !rests(x)).sort(drier)) by.set(z.gardenId, [...(by.get(z.gardenId) || []), z]);
    return [...by].map(([id, zones]) => ({ id, name: placeOf(id), zones }));
  }

  // ── a week as pillars ──
  /** The colors a pillar is filled with, once for the page and its sheet. */
  const SHADES = [['now', '#58a3e0', '#1c5596'], ['past', '#b5d3ea', '#8fb9dc'], ['dry', '#e2733c', '#c8400c'], ['run', '#8fd0b0', '#4f9f7a']];
  const shades = () => s('svg.np-ww-shades', { width: 0, height: 0, 'aria-hidden': 'true' }, s('defs', SHADES.map(([name, top, foot]) =>
    s('linearGradient', { id: 'np-ww-' + name, x1: 0, y1: 0, x2: 0, y2: 1 }, s('stop', { offset: 0, 'stop-color': top }), s('stop', { offset: 1, 'stop-color': foot })))));
  /** Water up to a level of 0 to 100, its surface a small wave. */
  function water(level, shade, crest) {
    const y = 100 - Math.max(0, Math.min(100, level));
    return s('path', { fill: `url(#np-ww-${shade})`, d: `M0 ${y + crest}C25 ${y - crest} 30 ${y - crest} 50 ${y}S80 ${y + crest} 100 ${y - crest * 0.4}V100H0Z` });
  }
  /** Seven days of a zone: { date, level, run, past, now, dry }. run is the level with the extra run that waits. A level nobody knows is null. */
  function sevenOf(v, z) {
    if (!z.row.now) return Array.from({ length: 7 }, (_, i) => inDays(v.week.monday, i)).map(date => ({ date, level: null, now: date === v.day, past: date < v.day }));
    const { here, today, asked, left } = daysOf(v, z);
    return here.map((d, i) => ({ date: d.date, minutes: d.minutes, level: left[i][1], past: i < today, now: i === today, dry: under(z, left[i][1]), run: asked && d.date >= z.item.on ? asked.days.find(x => x.date === d.date).pctFull : null }));
  }
  const pillar = (d, crest) => s('svg', { viewBox: '0 0 100 100', preserveAspectRatio: 'none' }, d.run == null ? null : water(d.run, 'run', crest), d.level == null ? null : water(d.level, d.dry ? 'dry' : d.past ? 'past' : 'now', crest));
  const notRead = z => z.row.why[0]?.text || 'Its soil isn’t worked out yet.';
  function soilWords(v, z) {
    const { row, ask } = z;
    if (!z.row.now) return `${nameOf(z)}: ${notRead(z)}`;
    const left = sundayOf(z), more = ask && !ask.answer && !ask.blockedBy ? ask.ends : null;
    return `${nameOf(z)}, usable water left: now ${percent(row.now.level)}, ${row.now.state}. Sunday ${percent(left.level)}, ${left.state}` + (more ? `, or ${percent(more.level)}, ${more.state}, with the extra run` : '') + `. Under ${percent(row.refill)} it is too dry.`;
  }
  const lineAt = z => (z.row.now ? h('i.np-ww-line', { style: { bottom: z.row.refill + '%' } }) : null);
  const smallWeek = (v, z, crest) => h('span.np-ww-week', { role: 'img', 'aria-label': soilWords(v, z) }, sevenOf(v, z).map(d => pillar(d, crest)), lineAt(z));
  /** The garden pressed: each day's level said on its pillar, and its minutes under it. */
  function bigWeek(v, z) {
    const { row, ask, item } = z, days = sevenOf(v, z), asked = days.some(d => d.run != null), given = ask?.answer ? item.on : '';
    const mins = d => (d.run != null && d.date === item.on ? `+${num(ask.minutes)} min` : d.date === given ? `+${num(ask.minutes)} min` : !d.minutes ? 'No run' : `${num(d.minutes, 0)} min`);
    // a level stands over its water, and inside it where the pillar has no room over it or the extra run stands there
    const said = (level, inside, look) => h('b', { dataset: { look }, style: inside ? { top: `calc(${100 - level}% + var(--np-space-4))` } : { bottom: `calc(${level}% + var(--np-space-4))` } }, percent(level));
    return h('div.np-ww-big', h('p.np-ww-legend', asked ? [h('span', h('i', { dataset: { shade: 'run' } }), 'With the extra run'), h('span', h('i', { dataset: { shade: 'dry' } }), 'If left')] : null, h('span', h('i', { dataset: { shade: 'line' } }), `Too dry below ${percent(row.refill)}`)),
      h('div.np-ww-week', { role: 'img', 'aria-label': soilWords(v, z) }, days.map(d => h('span', pillar(d, 3), d.run != null ? said(d.run, d.run > 84, 'run') : null, said(d.level, d.run != null || d.level > 84, d.run != null || d.level > 84 ? d.dry ? 'dry' : 'in' : d.past ? 'past' : null))), lineAt(z)),
      h('ol.np-ww-days', days.map(d => h('li', { 'aria-current': d.now ? 'date' : null }, h('b', weekday(d.date, 'short')), h('small', { 'data-more': (d.run != null && d.date === item.on) || d.date === given }, mins(d))))));
  }

  // ── what a garden is fed ──
  let fed = null;
  /** Feed's own reading of a Dosatron, taken once each time the page is drawn: a tank's days are counted from the hour it was filled. */
  function tankOf(v, d) {
    if (fed?.v !== v) fed = { v, by: new Map() };
    if (!fed.by.has(d.id)) fed.by.set(d.id, root.LRFFeedView.model(d));
    return fed.by.get(d.id);
  }
  /** The Dosatrons behind some zones, the one that runs out first in front; [] where nobody has said what feeds them, or it is plain water. */
  function tanksOf(v, zones) {
    const beds = [...new Set(zones.flatMap(z => book().zones?.[z.id]?.beds || []))].map(id => App.state.engine.bedOf(id)).filter(Boolean);
    const found = new Map(beds.map(b => D.sourceOf(book(), b)?.dosatron).filter(Boolean).map(d => [d.id, d]));
    return [...found.values()].map(d => tankOf(v, d)).sort((a, b) => (a.daysToFill ?? Infinity) - (b.daysToFill ?? Infinity));
  }
  const feedName = m => D.FORMULAS[m.d.formula]?.name || book().products?.[m.d.productId]?.name || '';
  const isDue = m => m.hasStrength && (m.emptySlots.length > 0 || m.daysToFill === 0);
  const tanksWord = m => (m.pair ? 'tanks' : 'tank');
  /** A tank, full or down to its last inch. */
  const tankPic = low => s('svg.np-ww-tank', { viewBox: '0 0 58 64', 'aria-hidden': 'true', 'data-low': !!low }, s('path', { d: 'M9 14h40l-4 46H13z' }), s('path', { d: low ? 'M12.6 54h32.8L45 60H13z' : 'M10.6 33c7-4 12 3 19 0s12-3 17.8 0L45 60H13z' }), s('rect', { x: 6, y: 9, width: 46, height: 6, rx: 3 }));
  /** brief: the days alone, where the card's extra minutes take the room of the feed's name. */
  function feedNote(v, g, brief) {
    const [m] = tanksOf(v, g.zones);
    if (!m) return null;
    const due = isDue(m), words = due ? `${m.pair ? 'Tanks' : 'Tank'} ${m.emptySlots.length ? 'empty' : 'due today'}` : m.daysToFill == null ? feedName(m) : [count(m.daysToFill, 'day'), brief ? '' : feedName(m)].filter(Boolean).join(' of ');
    return words ? h('em', { 'data-tone': due ? 'hot' : null }, tankPic(due), h('span', words)) : null;
  }
  function fedBy(v, m) {
    const n = m.hasStrength ? D.strength(book(), m.d).n : null, mix = [feedName(m), n == null ? '' : `${num(n, 0)} ppm nitrogen`].filter(Boolean).join(' at ');
    const out = !m.hasStrength ? 'Its strength is not set' : m.emptySlots.length ? `${m.emptySlots.length < m.tankStates.length ? 'One tank is' : m.pair ? 'Its tanks are' : 'Its tank is'} empty` : m.daysToFill == null ? 'When it runs out is not known yet'
      : m.daysToFill === 0 ? 'Due to be filled today' : `The tank runs out ${weekday(inDays(v.day, m.daysToFill))}, ${monthDay(inDays(v.day, m.daysToFill))}`;
    return h('div.np-ww-fed', { 'data-tone': isDue(m) ? 'hot' : null }, tankPic(isDue(m)), h('p', h('b', `Fed by ${m.d.name}`), h('small', [mix, out].filter(Boolean).join('. '))), key('Open Feed', () => v.ctx.feed(m.d.id), { look: 'white', hook: 'ww-feed' }));
  }

  // ── a garden's card ──
  const SHOWN = 3;   // the zones of a garden that have room to be drawn on its card
  function gardenCard(v, g) {
    const { zones } = g, [first] = zones, many = zones.length > 1, shown = zones.slice(0, SHOWN), it = stands(v, zones.find(z => stands(v, z).tone === 'hot') || first);
    const low = zones.filter(z => z.row.now).sort((a, b) => a.row.now.level - b.row.now.level)[0], minutes = [...new Set(zones.map(z => z.row.thisWeek.minutesADay).filter(x => x != null).map(x => num(x)))];
    const more = zones.filter(z => z.ask && !z.ask.blockedBy), kept = more.filter(z => z.ask.answer || !isOut(z.item, z)), next = kept.find(z => !z.ask.answer) || kept[0], runs = next ? kept.filter(z => z.item.on === next.item.on) : [];
    const extra = !more.length ? null : !kept.length ? h('strong', { 'data-out': true }, 'Left out') : h('strong', `+${[...new Set(runs.map(z => num(z.ask.minutes)))].join(', ')} ${dayWord(v, next.item.on, 'short')}`, runs.every(z => z.ask.answer) ? P.icon('tick') : null);
    const at_ = zones.some(z => z.id === pressedZone(v)?.id) && !leakPressed(v);
    return h('button.np-ww-card', { type: 'button', 'aria-pressed': v.phone ? null : String(at_), dataset: { hook: 'ww-row', garden: g.id }, onclick: () => press(v, first.id) },
      h('span.np-ww-name', h('b', g.name), h('em', { 'data-tone': it.tone }, it.words)),
      h('span.np-ww-mid', h('span.np-ww-now', low ? h('b', percent(low.row.now.level)) : h('b', { 'data-none': true }, '–'), h('small', low ? (many ? `${shortName(low)} now` : 'now') : first.row.thisWeek.state === 'no valve' ? 'by hand' : 'not known')),
        h('span.np-ww-weeks', { 'data-zones': shown.length }, shown.map(z => h('span', smallWeek(v, z, many ? 0 : 3.4), many ? h('small', shortName(z)) : h('span.np-ww-letters', sevenOf(v, z).map(d => h('i', { 'data-now': d.now }, weekday(d.date, 'narrow')))))))),
      h('span.np-ww-foot', P.icon('drop'), h('span', minutes.length ? `${minutes.join(', ')} min` : 'Not set'), extra, zones.length > SHOWN ? h('span', `${zones.length} zones`) : null, feedNote(v, g, many && kept.length)),
      root.LRFCropFeedView.garden(g.id));
  }

  // ── the garden pressed ──
  const leakPressed = v => v.asks.find(ask => ask.key === at.pressed)?.leak;
  const pressedZone = v => v.byId.get(at.pressed) || gardensOf(v)[0]?.zones[0] || null;
  const clockOf = row => (row.clock ? `${row.clock}, station ${row.station}` : 'No clock: run by hand');
  /** Three totals that say why: what the crop uses, the rain that counts, and the minutes. Under cover, and with no rain in the forecast, it is the water its valve gives. */
  function totals(v, z) {
    const { inches, thisWeek: is, lastWeek: was } = z.row, runs = is.runsADay > 3, figure = (words, under) => h('p', h('b', words), h('small', under));
    const before = !was ? '' : was.minutesADay === is.minutesADay && was.runsADay === is.runsADay ? ', as last week' : `, was ${runs && was.minutesARun === is.minutesARun ? was.runsADay : was.runsADay > 3 ? minutesOf(was) : num(was.minutesADay)}`;
    const dry = !v.read.rain || F.houseIds(App.state.engine).includes(z.gardenId);
    return h('div.np-ww-totals', inches ? [figure(`${num(inches.drew / 7, 2)} in`, 'used a day'), figure(`${num(dry ? inches.toGoOn : inches.rain, 2)} in`, `${dry ? 'water' : 'rain'} this week`)] : null,
      figure(is.minutesADay == null ? 'Not set' : runs ? `${num(is.minutesARun)} min × ${is.runsADay}` : `${num(is.minutesADay)} min`, (runs ? 'runs a day' : 'a day') + before));
  }
  /** What stands between the zone and its water: an extra run answered or not to be had, a week not approved, minutes that are not this week's own. */
  function standing(v, z) {
    const { ask, item, row } = z, max = row.atMax ? `Held at its longest run: it wanted ${num(row.atMax.wanted, 0)} min. ` : '';
    if (ask?.blockedBy) return h('p.np-ww-stand', { 'data-tone': 'amb' }, 'It needs more water, and has had all the runs a day it may take.');
    if (ask?.answer) return h('div.np-ww-stand', { 'data-tone': 'good' }, h('p', P.icon('tick'), `${num(ask.minutes)} min more ${dayWord(v, item.on)}, approved`), key('Undo', () => answer(v, item, [z], 'open'), { hook: 'ww-zone-undo', shut: v.shut }));
    if (ask) return ask.atMax ? h('p.np-ww-stand', `The extra run is its longest: it wanted ${num(ask.atMax.wanted, 0)} min.`) : null;
    if (v.waits.includes(z.id)) return h('p.np-ww-stand', max + 'Not approved yet. It goes with the week.');
    const words = row.thisWeek.state === 'held' ? 'It keeps last week’s minutes.' : row.thisWeek.state === 'draft' ? 'A draft: its clock isn’t on this account yet.' : max;
    return words ? h('p.np-ww-stand', words) : null;
  }
  /** The keys under it. Each opens in place; by hand means nothing here starts a clock. Leave out is there while its extra run is one of several. */
  function zoneKeys(v, z) {
    const { ask, item } = z, beds = book().zones?.[z.id]?.beds || [], meters = E.activePlacements(book()).filter(p => beds.includes(p.bedId));
    const bedName = p => App.state.engine.bedOf(p.bedId)?.bed ?? p.bedId, several = ask && !ask.answer && z.among.filter(x => !x.ask.answer && !x.ask.blockedBy).length > 1;
    const tab = (what, words, hook) => key(words, () => {
      const was = at.open.has(what);
      for (const other of ['hand', 'meters']) at.open.delete(other);
      if (!was) at.open.add(what);
      v.ctx.redraw();
    }, { hook, on: at.open.has(what) });
    const toGarden = opts => {
      at.sheet = false;
      v.ctx.garden(z.gardenId, opts);
    };
    return [h('div.np-ww-keys', tab('hand', 'By hand', 'ww-hand'), several || (ask && isOut(item, z)) ? key(isOut(item, z) ? 'Put back' : 'Leave out', () => {
      leaveOut(item, z);
      v.ctx.redraw();
    }, { hook: 'ww-zone-out', shut: v.shut }) : null, meters.length ? tab('meters', 'Meters ' + meters.length, 'ww-meters') : null, key('What it got', () => toGarden(), { hook: 'ww-garden' })),
    at.open.has('hand') ? h('div.np-ww-opened', h('p', 'Run it on its clock or at the valve, then record it. The planner starts nothing.'),
      key('Write down a watering', () => v.ctx.record(z.id), { hook: 'ww-record', shut: v.shut }), key('Open Clocks', () => v.ctx.open('Clocks'), { hook: 'ww-to-clocks' })) : null,
    at.open.has('meters') ? h('div.np-ww-opened', meters.map(p => key(UI.own(bedName(p), 'Bed '), () => toGarden({ show: 'meters', meter: p.id }), { hook: 'ww-meter' }))) : null];
  }
  function whyList(v, z) {
    const { ask, item, row } = z, skips = row.thisWeek.skipDays, why = row.why.map(x => x.text);
    if (ask) why.unshift(whyExtra(v, item));
    if (skips.length) why.push(`No run ${skips.map(d => weekday(d)).join(' or ')}${row.thisWeek.state === 'steer' ? ', for this week’s move' : ''}.`);
    if (row.now && row.estimated && row.refill != null) why.push(`Its line at ${percent(row.refill)} is an estimate, until a soil meter in it is marked full and refill point.`);
    return h('ul.np-ww-why', why.map(x => h('li', x)));
  }
  function zonePanel(v, z, close) {
    const { row } = z, g = gardensOf(v).find(x => x.zones.includes(z)) || { name: placeOf(z.gardenId), zones: [z] }, it = stands(v, z), says = z.row.now && answerOf(v, z), asked = z.ask && !z.ask.answer && !z.ask.blockedBy, why = at.open.has('why');
    return h('section.np-card.np-ww-panel', { 'aria-label': nameOf(z), dataset: { zone: z.id } }, h('header', h('h3', { 'data-own': true }, g.name), h('small', clockOf(row)), close),
      g.zones.length > 1 ? P.segment('Its zones', g.zones.map(x => [x.id, root.LRFUI.own(shortName(x))]), z.id, id => press(v, id)) : null,
      h('div.np-ww-says', h('h2', { 'data-tone': it.tone, 'data-own': true }, it.words + (it.ahead && asked ? ' if left' : '')), key('Why', () => unfold(v, 'why'), { hook: 'ww-why', look: 'quiet', on: why || null })),
      says ? h('p.np-ww-source', [it.ahead || it.words === 'Good all week' ? '' : says.more, row.measured ? 'As its meter reads' : 'An estimate, not a reading'].filter(Boolean).join('. ')) : h('p.np-ww-source', notRead(z)),
      why ? whyList(v, z) : null, says ? bigWeek(v, z) : null, totals(v, z), standing(v, z), tanksOf(v, [z]).map(m => fedBy(v, m)), zoneKeys(v, z));
  }
  /** The garden pressed, or the leak pressed, with the leak's own card and its place on the farm. */
  function panel(v) {
    const leak = leakPressed(v), z = pressedZone(v), close = v.phone ? key('', () => {
      at.sheet = false;
      v.ctx.redraw();
    }, { hook: 'ww-close', icon: 'close', label: 'Close' }) : null;
    if (!leak) return z ? zonePanel(v, z, close) : null;
    let shown = leak, card = v.ctx.leakCard(leak, v.ctx.alerts);
    // a drop on the map brings its leak's card; the map stays as it is, with the drop's own words open
    return h('section.np-card.np-ww-panel', { 'aria-label': 'Leak' }, h('header', h('h3', 'Leak'), close), card, v.ctx.leakMap(v.ctx.alerts, item => {
      if (item === shown) return;
      const next = v.ctx.leakCard(item, v.ctx.alerts);
      card.replaceWith(next);
      [shown, card] = [item, next];
      at.pressed = v.asks.find(ask => ask.leak === item)?.key || at.pressed;
    }));
  }

  /** Under the zone pressed, what its last watering did at its meter. Rain is known for a day only once it was read, and there is none under cover. */
  function lastWatering(v) {
    const z = leakPressed(v) ? null : pressedZone(v), inside = z && F.houseIds(App.state.engine).includes(z.gardenId);
    return z ? root.LRFLastWateringView.card(z, { phone: v.phone, weekday, today: v.day, redraw: v.ctx.redraw, rainOn: day => (inside ? 0 : (d => (d?.rainFrom ? d.rainIn : null))(v.read.days.find(d => d.date === day))) }) : null;
  }

  // ── what needs the grower ──
  const hills = () => s('svg.np-ww-hills', { viewBox: '0 0 640 130', preserveAspectRatio: 'none', 'aria-hidden': 'true' }, s('path', { d: 'M0 78C90 30 170 34 262 66s210 22 378-44v108H0z', fill: '#fff', opacity: 0.07 }),
    s('path', { d: 'M0 104C120 62 230 70 330 92s200 6 310-34v72H0z', fill: '#fff', opacity: 0.08 }), s('path', { d: 'M0 122C150 92 280 98 390 110s170 0 250-18v38H0z', fill: '#062a18', opacity: 0.32 }));
  /** The card that leads: the one thing to answer first, or that nothing waits. */
  const leadCard = ({ title, words, why, keys = [], note }) => h('section.np-ww-lead', { 'aria-label': 'Needs you', dataset: { hook: 'wf-needs' } }, hills(), h('h2', { 'data-own': true }, title), h('p', words), why ? h('p', why) : null,
    keys.length || note ? h('div', keys, note ? h('small', note) : null) : null);
  const NOT_SENT = 'Nothing is sent to the clocks';
  const SET_THEM = 'Set the minutes on the clocks: nothing is sent to them.';
  function weekLead(v) {
    const rows = v.waits.map(id => v.byId.get(id).row), tally = way => rows.filter(r => r.change?.way === way).length;
    const parts = [['more for', tally('more')], ['less for', tally('less')], ['no change for', tally('same')]].filter(([, n]) => n).map(([word, n]) => `${word} ${n}`).join(', ');
    const steers = Object.entries(v.week.approval.houses).filter(([, x]) => x.plan?.move?.kind === 'move').map(([id]) => placeOf(id));
    return leadCard({ title: v.week.approved ? `${count(v.waits.length, 'zone')} new in the week` : 'Approve the week’s water', words: [parts ? `${parts[0].toUpperCase()}${parts.slice(1)}.` : '', steers.length ? `With this week’s one move for ${listed(steers)}.` : '',
      v.later ? `${count(v.later, 'zone')} may need an extra run. That comes up once the week is approved.` : ''].filter(Boolean).join(' '),
    keys: [key(`Approve ${count(v.waits.length, 'zone')}`, () => approveWeek(v), { hook: 'ww-approve-week', look: 'go', shut: v.shut })], note: NOT_SENT });
  }
  const namesOf = zones => (zones.length === 1 ? nameOf(zones[0]) : `${zones.length} zones`);
  const onDay = (v, item) => (item.on === v.day ? 'today' : `on ${weekday(item.on)}`), givenTitle = (v, item, zones) => `${namesOf(zones)} run${zones.length === 1 ? 's' : ''} longer ${onDay(v, item)}`;
  const runTitle = (v, item, zones) => `Run ${namesOf(zones)} longer ${onDay(v, item)}`;
  function extraWords(zones) {
    const short = zones.filter(z => z.ask.ends.level < z.row.refill).length, minutes = span(zones.map(z => z.ask.minutes)), one = zones.length === 1;
    return short === zones.length ? `${minutes} more minutes${one ? '' : ' each'} is all their longest run allows, and ${one ? 'it still ends' : 'they still end'} too dry.`.replace('their', one ? 'its' : 'their')
      : `${minutes} more minutes keep${minutes === '1' ? 's' : ''} ${one ? 'it' : 'each one'} from going dry${short ? `, but for ${short} held at ${short === 1 ? 'its' : 'their'} longest run` : ''}.`;
  }
  function extraLead(v, ask) {
    const { item } = ask, mine = freeIn(ask), waiting = ask.zones.filter(z => !z.ask.answer && !z.ask.blockedBy), out = waiting.length - mine.length, zones = mine.length ? mine : waiting;
    return leadCard({ title: runTitle(v, item, zones), words: `${cause(item)} ${extraWords(zones)}${out ? ` ${out} left out.` : ''}`, why: at.open.has('why:' + ask.key) ? whyExtra(v, item) : '',
      keys: [key(`Approve ${mine.length === 1 ? 'the run' : `${mine.length} runs`}`, () => answer(v, item, mine, 'approved'), { hook: 'ww-approve', look: 'go', shut: v.shut || !mine.length }),
        key('Leave it', () => answer(v, item, mine, 'declined'), { hook: 'ww-leave', shut: v.shut || !mine.length }), key('Why', () => unfold(v, 'why:' + ask.key), { hook: 'ww-ask-why', look: 'quiet' })], note: NOT_SENT });
  }
  function doneLead(v, ask) {
    const { item, zones } = ask, one = zones.length === 1;
    return leadCard({ title: givenTitle(v, item, zones), words: `${item.came ? cause(item) + ' ' : ''}Approved, ${span(zones.map(z => z.ask.minutes))} more minutes${one ? '' : ' each'}.${item.came ? '' : ' ' + SET_THEM}`,
      keys: [key('Undo', () => answer(v, item, zones, 'open'), { hook: 'ww-undo', shut: v.shut }), key('Open Clocks', () => v.ctx.open('Clocks'), { hook: 'ww-to-clocks', look: 'quiet' })] });
  }
  /** Nothing to answer: whether the farm holds to Sunday, as far as anyone can say. */
  function calmLead(v) {
    const zones = v.zones.filter(z => !rests(z)), read = zones.filter(z => z.row.now), dry = read.filter(z => stands(v, z).tone === 'hot'), keys = [key('Open Clocks', () => v.ctx.open('Clocks'), { hook: 'ww-to-clocks' })];
    if (v.blind && v.ctx.waiting) return leadCard({ title: v.blind, words: '', keys });
    if (!read.length) return leadCard({ title: 'Can’t tell what needs water', words: `Every zone keeps the minutes it has until ${v.blind ? 'there is a forecast' : 'its soil can be worked out'}.`, keys });
    if (dry.length) return leadCard({ title: `${namesOf(dry)} go${dry.length === 1 ? 'es' : ''} dry by Sunday`, words: 'No extra run waits for you. Press a garden to see its week.', keys });
    const unread = zones.length - read.length;
    return leadCard({ title: 'No zone needs more water', words: !unread ? 'None goes too dry by Sunday on the minutes it has.' : `None of the ${read.length} that can be worked out goes too dry by Sunday. The other${unread === 1 ? ' keeps its' : `s keep their`} minutes.`, keys });
  }
  const waitsFor = ask => ask.kind === 'extra' && ask.zones.some(z => !z.ask.answer && !z.ask.blockedBy);
  /** What the lead says, and the extra run it takes from the list of the rest. */
  function lead(v) {
    if (v.waits.length) return { el: weekLead(v) };
    const next = v.asks.find(waitsFor), done = v.asks.find(ask => ask.done);
    return next ? { el: extraLead(v, next), ask: next } : done ? { el: doneLead(v, done), ask: done } : { el: calmLead(v) };
  }

  /** One more thing to see to: its picture, its words and its one key. see opens what it is about. */
  const askCard = ({ pic, tone, title, words, main, others, see, hook }) => h('section.np-ww-ask', { 'aria-label': title }, h('i', { 'data-tone': tone }, pic), see ? h('button', { type: 'button', dataset: { hook }, onclick: see }, h('b', title), h('small', words)) : h('p', h('b', title), h('small', words)), main, others);
  const pale = (words, act, look) => key(words, act, { look: 'pale', ...look });
  function leakAsk(v, ask) {
    const { leak } = ask, on = v.ctx.leakWords(leak);
    return askCard({ pic: P.icon('drop'), tone: 'leak', title: `${on.verdict}, ${leak.name}`, words: [on.place, leak.open ? 'Not counted: it runs as approved.' : ''].filter(Boolean).join('. '), main: pale(on.act, () => v.ctx.checkLeak(leak), { hook: 'wf-check-leak' }), see: () => press(v, ask.key), hook: 'ww-see-leak' });
  }
  function taskAsk(v, { task }) {
    const there = K.tasks(book()).some(t => !t.done && t.gardenId === task.gardenId && t.text === task.text);
    return askCard({ pic: P.icon('drop'), tone: 'hot', title: task.kind === 'zone-off' ? 'Zone off' : 'Check the flow', words: task.text, main: there ? h('strong', 'On To do')
      : pale('Add a To do', () => v.ctx.save(K.task(book(), { id: App.uid(), text: task.text, gardenId: task.gardenId, date: v.day, at: now() }), 'Added a To do'), { hook: 'wf-water-todo', shut: v.shut }) });
  }
  const extraAsk = (v, ask) => askCard({ pic: P.icon('drop'), tone: 'hot', title: runTitle(v, ask.item, freeIn(ask)), words: `${cause(ask.item)} ${span(freeIn(ask).map(z => z.ask.minutes))} min more.`, main: pale('Approve', () => answer(v, ask.item, freeIn(ask), 'approved'), { hook: 'ww-approve-other', shut: v.shut }) });
  /** An extra run already approved that no other key here takes back: another day's, or a zone's that asks again for the day after. */
  function givenAsk(v, ask, led) {
    const zones = !ask.done ? ask.zones.filter(z => z.ask.answer && v.byId.get(z.id).item !== ask.item) : ask === led ? [] : ask.zones;
    return !zones.length ? null : askCard({ pic: P.icon('tick'), title: givenTitle(v, ask.item, zones), words: `${ask.item.came ? cause(ask.item) + ' ' : ''}Approved, ${span(zones.map(z => z.ask.minutes))} min more${zones.length === 1 ? '' : ' each'}`,
      main: pale('Undo', () => answer(v, ask.item, zones, 'open'), { hook: 'ww-undo-other', shut: v.shut }) });
  }
  /** The tanks that are empty, or due today, on one card: one trip fills them. */
  function tanksAsk(v) {
    const due = D.seen(book(), App.state.plan, App.shows()).map(d => tankOf(v, d)).filter(isDue), [m] = due;
    if (!m) return null;
    const empty = due.filter(x => x.emptySlots.length).length, own = name => name + (/s$/.test(name) ? '’' : '’s');
    return askCard({ pic: tankPic(true), tone: 'hot', title: due.length === 1 ? `Fill ${own(m.d.name)} ${tanksWord(m)}` : `Fill ${due.length} Dosatrons’ tanks`, words: [due.length > 1 ? `${listed(due.map(x => x.d.name))}.` : '', empty === due.length ? 'Empty' : empty ? `${empty} empty, the rest due today` : 'Due today'].filter(Boolean).join(' '), main: pale('Open Feed', () => v.ctx.feed(m.d.id), { hook: 'ww-fill' }) });
  }
  /** To do and Not doing it are the same answer to the planner's ask, so it is not asked again. Done ticks the job itself. */
  function carriedAsk(v, x) {
    const letGo = fate => A.answerChange(book(), x.gardenId, v.day, { module: 'hand', what: 'ask', unitId: x.id, fate, to: null, at: now() }), open = at.open.has('left:' + x.id);
    return askCard({ pic: P.icon('undo'), title: x.text, words: [`${placeOf(x.gardenId)}, asked ${monthDay(x.asked)}`, x.note].filter(Boolean).join('. '), main: h('span', pale('Done', () => v.ctx.save(K.tick(book(), x.id, v.day, now()), 'Done: ' + x.text), { hook: 'ww-done', shut: v.shut }),
      key('', () => unfold(v, 'left:' + x.id), { hook: 'ww-left-more', icon: 'more', label: 'More answers', look: 'quiet', on: open || null })),
    others: open ? h('div', key('Move to To do', () => v.ctx.save(letGo('held'), 'Moved to To do'), { hook: 'ww-todo', shut: v.shut }), key('Not doing it', () => v.ctx.save(letGo('declined'), 'Not doing it: ' + x.text), { hook: 'ww-not-doing', shut: v.shut })) : null });
  }
  const asksOf = (v, led) => [...v.asks.filter(ask => ask.kind === 'leak').map(ask => leakAsk(v, ask)), ...v.asks.filter(ask => ask !== led && waitsFor(ask) && freeIn(ask).length).map(ask => extraAsk(v, ask)), tanksAsk(v),
    ...v.asks.filter(ask => ask.kind === 'task').map(ask => taskAsk(v, ask)), ...v.carried.map(x => carriedAsk(v, x)), ...v.asks.filter(ask => ask.kind === 'extra').map(ask => givenAsk(v, ask, led))].filter(Boolean);

  // ── what has nothing to press ──
  const clockTime = ms => (ms ? new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: E.farmTimeZone(App.state.plan) }).toLowerCase() : 'an earlier day');
  function quietLines(v) {
    const { alerts } = v.ctx, line = (sign, words, dataset) => h('p', { dataset: dataset || {} }, P.icon(sign), h('span', words)), grows = v.zones.some(z => !rests(z));
    const fixed = v.zones.filter(z => alerts.states[z.id]?.held && !alerts.states[z.id].open), unmarked = (alerts.unmarkedMeters || []).filter(m => App.shows().inGarden(m.gardenId)).length;
    const gone = noForecast(v), stands = v.week.approved ? 'The approved minutes stand.' : 'Every zone keeps last week’s minutes.';
    return [
      grows && v.blind ? line('clock', gone ? `${gone} ${stands}` : v.blind, { hook: 'ww-no-forecast' }) : null,
      grows && v.read.forecast && v.week.approved ? line('tick', 'Every zone was checked against today’s forecast.') : null,
      ...v.offline.filter(c => c.waiting).map(c => line('clock', [h('b', `Waiting for ${c.name}, `), `offline since ${clockTime(c.since)}: ${count(c.waiting, 'change')}. ${c.waiting === 1 ? 'It goes' : 'They go'} when it is back.`])),
      v.toTodo.length ? line('tick', `${count(v.toTodo.length, 'job')} from the week before moved to To do.`) : null,
      ...fixed.map(z => line('tick', `${nameOf(z)}: leak fixed. Its inches count again from the repair, and its week is sized next Monday.`)),
      unmarked ? line('drop', `The leak check by a rise in the soil is off until ${unmarked === 1 ? 'the soil meter is' : unmarked + ' soil meters are'} marked full and refill point.`, { hook: 'wf-meter-rise-off' }) : null
    ].filter(Boolean);
  }
  const offlineWords = (v, brief) => v.offline.map(c => c.name).join(' and ') + ' offline' + (!brief && v.offline.length === 1 && v.offline[0].since ? ` since ${clockTime(v.offline[0].since)}` : '') + (w => (w ? `, ${w} waiting` : ''))(v.offline.reduce((n, c) => n + c.waiting, 0));
  const offlineKey = (v, brief) => (v.offline.length ? key(offlineWords(v, brief), () => v.ctx.open('Clocks'), { hook: 'ww-offline', look: 'white' }) : null);

  const autopilotKey = () => key('Autopilot', root.LRFAutopilotPage.open, { hook: 'ww-autopilot', look: 'pale' });

  // ── what stands under the gardens ──
  const HANDS = 3;
  function byHand(v) {
    const all = v.week.byHand.filter(g => App.shows().garden(gardenOf(g.gardenId))), open = at.open.has('by-hand'), shown = open || all.length <= HANDS + 1 ? all : all.slice(0, HANDS);
    if (!all.length) return null;
    return h('section.np-ww-row', { 'aria-label': 'By hand, no valve' }, h('p', h('b', 'By hand'), h('small', 'No valve')), h('div', shown.map(g => key(UI.own(placeOf(g.gardenId)), () => v.ctx.garden(g.gardenId), { hook: 'ww-garden' })),
      shown.length < all.length ? key(`+${all.length - shown.length}`, () => unfold(v, 'by-hand'), { hook: 'ww-hand-more', label: `${all.length - shown.length} more` }) : null));
  }
  /** The pages that keep the waterings, soil readings, feed totals and lab tests, until each has its place in the new look. */
  const records = v => h('section.np-ww-row', { 'aria-label': 'Records' }, h('p', h('b', 'Records'), h('small', 'Waterings, soil readings, what each garden was fed, lab tests')),
    h('div', v.phone ? autopilotKey() : null, key('Irrigation', () => v.ctx.open('Irrigation'), { hook: 'ww-irrigation' }), key('Fertility', () => v.ctx.open('Fertility'), { hook: 'ww-fertility' })));
  function resting(v) {
    const zones = v.zones.filter(rests), houses = F.houseIds(App.state.engine), inside = zones.filter(z => houses.includes(z.gardenId)).length, open = at.open.has('resting');
    if (!zones.length) return null;
    return h('section.np-ww-row', { 'aria-label': 'Zones resting', 'data-open': open }, h('button', { type: 'button', 'aria-expanded': String(open), dataset: { hook: 'ww-resting' }, onclick: () => unfold(v, 'resting') }, h('b', `${count(zones.length, 'zone')} resting`),
      h('small', [inside ? `Houses ${inside}` : '', zones.length - inside ? `Field ${zones.length - inside}` : ''].filter(Boolean).join(', ')), P.icon(open ? 'up' : 'down')),
    open ? h('div', zones.map(z => key(UI.own(nameOf(z)), () => v.ctx.garden(z.gardenId), { hook: 'ww-rest-zone' }))) : null);
  }

  // ── with nothing to water ──
  /** Hills under a low sun, a bed's rows running up one of them. near: the front hill in its deeper green, for a farm that is starting. */
  function scene(near) {
    const W = 1659, n = x => x.toFixed(1), top = (y, a, k) => Array.from({ length: 9 }, (_, i) => [i * W / 8, y + a * Math.sin(i * 1.35 + k) + a * 0.5 * Math.sin(i * 2.3 + k * 2)]);
    const edge = pts => pts.slice(1).reduce((d, [x, y], i) => `${d}C${n((pts[i][0] + x) / 2)} ${n(pts[i][1])} ${n((pts[i][0] + x) / 2)} ${n(y)} ${n(x)} ${n(y)}`, `M0 ${n(pts[0][1])}`) + 'V430H0Z';
    const ridge = (y, a, fill, k) => s('path', { d: edge(top(y, a, k)), fill });
    return s('svg.np-ww-scene', { viewBox: `0 0 ${W} 430`, preserveAspectRatio: 'xMidYMax slice', 'aria-hidden': 'true' }, s('circle', { cx: 1330, cy: 118, r: 92, fill: '#fff', opacity: 0.35 }), s('circle', { cx: 1330, cy: 118, r: 54, fill: '#fffdf2' }),
      ridge(250, 30, '#c3dccd', 0), ridge(292, 26, '#a4cab3', 1.3), ridge(330, 22, near ? '#5f9f7d' : '#86b89c', 2.4), s('clipPath', { id: 'np-ww-field' }, s('path', { d: edge(top(330, 22, 2.4)) })),
      s('g', { 'clip-path': 'url(#np-ww-field)' }, Array.from({ length: 26 }, (_, i) => s('path', { d: `M${600 + i * 62} 430C${760 + i * 48} 380 ${960 + i * 30} 340 ${1090 + i * 17} 296`, fill: 'none', stroke: '#fff', 'stroke-opacity': n(0.3 - Math.abs(i - 13) * 0.012), 'stroke-width': 2.5 }))),
      ridge(392, 14, near ? '#2c7a50' : '#5f9f7d', 4));
  }
  const landscape = (title, words, near, ...keys) => h('section.np-ww-land', { 'aria-label': title }, scene(near), h('h2', { 'data-own': true }, title), h('p', words), h('div', keys));
  /** The first planting that goes into a bed with a zone, today or later: { p, bed, on }; null for none planned. */
  function firstPlanting(v) {
    const eng = App.state.engine, beds = new Set(v.zones.flatMap(z => book().zones?.[z.id]?.beds || []));
    return App.state.plan.plantings.filter(p => beds.has(p.bedId)).map(p => ({ p, bed: eng.bedOf(p.bedId), on: eng.calc(p)?.field })).filter(x => root.LRFEngine.validDate(x.on)).map(x => ({ ...x, on: root.LRFEngine.d2s(x.on) }))
      .filter(x => x.on >= v.day).sort((a, b) => a.on.localeCompare(b.on))[0] || null;
  }
  function restLand(v) {
    const first = firstPlanting(v), clocks = key('Check the clocks', () => v.ctx.open('Clocks'), { look: 'white', big: true, hook: 'ww-to-clocks' });
    if (!first) return landscape('Nothing to water now', 'Nothing grows in a bed with a zone, and no planting is planned in one yet.', false, clocks);
    const year = first.on <= inDays(v.day, 364) ? '' : `, ${first.on.slice(0, 4)}`;
    return landscape(`Nothing to water until ${monthDay(first.on)}${year}`, `Watering starts with the first planting, in ${placeOf(first.bed.gardenId).replaceAll(' ', '\u00a0')}. Its minutes are sized the Monday before.`, false, key('See the first planting', () => {
      App.setView('map');
      App.setDate(s2d(first.on));
      App.select({ type: 'planting', id: first.p.id });
    }, { look: 'go', big: true, hook: 'ww-first-planting' }), clocks);
  }
  const startLand = v => landscape('Set up your first zone', 'A zone is the beds one valve waters. Press its beds, name its clock and station, and the planner sizes its minutes every Monday.', true,
    key('Pick the beds', () => v.ctx.setUp(), { look: 'go', big: true, hook: 'ww-set-up', shut: v.shut }), key('Write down a watering', () => v.ctx.record(''), { look: 'white', big: true, hook: 'ww-record', shut: v.shut }));

  // ── the page ──
  const TABS = [['This week', 'This week'], ['Feed', 'Feed'], ['Clocks', 'Clocks']];
  const weekWords = v => (v.week.approved ? `${approvedOn(v)}. Next: Monday, ${monthDay(inDays(v.week.monday, 7))}` : v.waits.length ? 'This week isn’t approved yet' : '');
  const undoKey = v => (v.week.approved ? key('Undo', () => undoWeek(v), { hook: 'ww-week-undo', look: 'quiet', label: 'Undo the week’s approval', shut: v.shut }) : null);
  function draw(v) {
    const gardens = gardensOf(v), quiet = quietLines(v), notes = quiet.length ? h('section.np-ww-quiet', { 'aria-label': 'Checked' }, quiet) : null;
    const head = v.phone ? [P.phoneHead('Water', { note: `${weekday(v.day)}, ${monthDay(v.day)}`, keys: offlineKey(v, true) }), P.phoneTabs('Water page', TABS, 'This week', v.ctx.open)]
      : P.head('Water', { tabs: TABS, view: 'This week', open: v.ctx.open, keys: [h('span', weekWords(v)), undoKey(v), offlineKey(v), autopilotKey()] });
    const foot = v.phone && weekWords(v) ? h('div.np-ww-end', h('p', weekWords(v)), undoKey(v)) : null;
    if (!gardens.length) return [shades(), head, h('div.np-ww-bare', v.zones.length ? restLand(v) : startLand(v), asksOf(v), resting(v), v.zones.length ? byHand(v) : null, records(v), notes), leakPressed(v) && !v.phone ? panel(v) : null, foot];
    const first = lead(v), asks = asksOf(v, first.ask);
    return [shades(), head, h('div.np-ww-body', h('div.np-ww-main', h('div.np-ww-top', { 'data-asks': Math.min(asks.length, 2) }, first.el, asks.slice(0, 2)), asks.length > 2 ? h('div.np-ww-rest', asks.slice(2)) : null, h('div.np-ww-cards', gardens.map(g => gardenCard(v, g)))),
      h('div.np-ww-side', v.phone ? null : [panel(v), lastWatering(v)], byHand(v)), h('div.np-ww-under', resting(v), records(v), notes)), foot];
  }

  let sheet = null;
  function leave() {
    const was = sheet;
    at.sheet = false;
    sheet = null;
    was?.close();
    was?.remove();
  }
  /** The garden or the leak pressed on a phone, up from the foot over the page. It stays while a press in it changes it, and goes with a leak that is answered. */
  function drawSheet(v) {
    if (!v.phone || !at.sheet || !(v.byId.has(at.pressed) || v.asks.some(ask => ask.key === at.pressed))) return leave();
    const body = [panel(v), lastWatering(v)].filter(Boolean);
    if (sheet) {
      const held = root.LRFDosatronView.focused(sheet);
      sheet.replaceChildren(...body);
      held();
      return undefined;
    }
    // Escape and the phone's Back close it by themselves
    const own = sheet = h('dialog.np.np-w-sheet', { 'aria-label': 'Garden', onclose: () => {
      if (sheet === own) leave();
    }, onclick: e => {
      if (e.target === own) leave();
    } }, body);
    document.body.append(sheet);
    sheet.showModal();
    return undefined;
  }
  function render(host, ctx) {
    const v = look(ctx), held = root.LRFDosatronView.focused(host);
    host.toggleAttribute('data-phone', v.phone);
    host.replaceChildren(...draw(v).flat(Infinity).filter(Boolean));
    held();
    drawSheet(v);
  }
  root.addEventListener('lrf:leak-walk', leave);   // the walk opens on the page, so an open sheet would cover it
  root.LRFWaterWeekPage = { render, leave };
})(window);
