/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* The soil meters of a garden (#1493), a page of a garden on Water: its beds drawn to their length, each meter at its spot along one, and the
 * chosen meter's last week. Pressing a bed places a meter there. js/gardenwaterview.js opens the page and draws its head; js/soilmeter.js works
 * it out. Readings come from a file or the farm's own reader, and nothing here reaches a clock. */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, P = root.LRFParts, W = root.LRFWaterFeed, E = root.LRFEquipment, M = root.LRFSoilMeter, Z = root.LRFZoneSetup;
  const { h, num } = UI, eng = () => App.state.engine, zoneOf = () => E.farmTimeZone(App.state.plan);

  /** The page as it opens: on a meter it is asked for, else on the garden's first one. */
  function fresh(id, { meter = '' } = {}) {
    const all = M.standing(App.state.plan.lrfNext?.waterFeed || {}, id);
    return { mode: 'look', id: all.some(p => p.id === meter) ? meter : inOrder(all)[0]?.id || '', face: '', season: false, shown: 30, readOf: null, file: null, wrong: '', ...EMPTY };
  }
  const EMPTY = { source: null, bedId: '', zoneId: '', ft: null, away: 3, depth: '', hardware: '', note: '', when: '' };
  const inOrder = list => list.slice().sort((a, b) => Number(M.numberOf(a)) - Number(M.numberOf(b)));
  const sourceOf = ({ gateway, gatewayId, channel }) => ({ gateway, gatewayId, channel });
  const heading = m => (m.mode === 'look' ? 'Soil meters' : { place: 'Place a soil meter', move: 'Move a soil meter', replace: 'Replace a soil meter', spot: 'Where the meter stands' }[m.mode]);

  // ── words ──
  const lower = text => text[0].toLowerCase() + text.slice(1);
  const dayWords = (ms, how = { month: 'short', day: 'numeric' }) => new Date(ms).toLocaleDateString('en-US', { timeZone: zoneOf(), ...how });
  const hourWords = ms => new Date(ms).toLocaleTimeString('en-US', { timeZone: zoneOf(), hour: 'numeric', minute: '2-digit' }).toLowerCase();
  const whenWords = ms => `${dayWords(ms)}, ${hourWords(ms)}`;
  function ago(ms) {
    const minutes = Math.max(1, Math.round((Date.now() - ms) / 60000));
    return minutes < 60 ? `${minutes} min ago` : minutes < 24 * 60 ? `${Math.round(minutes / 60)} h ago` : whenWords(ms);
  }
  const feet = ft => `${num(ft, 1)} ft from the top`;
  const bedName = id => String(eng().bedOf(id)?.bed ?? '');
  /** The bed of a place, by the name it had where it is no longer on the Map. */
  const bedOn = p => bedName(p.bedId) || `${p.bedLabel}, gone from the Map`;
  const picture = path => root.LRF_BUNDLED?.pictures?.[path] || path;
  const READS = { soilmoisture: ['Moisture', '%', 0], temperature: ['Soil temperature', '°F', 0], ec: ['Soil EC', 'mS/cm', 2] };
  const reads = r => `${READS[r.kind][0]} ${num(r.value, READS[r.kind][2])}${r.unit === '%' ? '' : ' '}${r.unit}`;
  const meterWords = source => `${M.modelOf(source)}, number ${M.numberOf(source)}`;

  function page(v, t) {
    const { key, dial, slot, typed, count } = t, m = v.meter, all = Z.bedsOf(eng(), v.id), now = Date.now(), here = inOrder(M.standing(v.book, v.id));
    // the plan can change while the page is open: a meter taken out or moved on another device has no spot left to say
    if (m.mode === 'spot' && !here.some(p => p.id === m.id)) Object.assign(m, { ...EMPTY, mode: 'look', face: '', wrong: 'That meter was taken out or moved on another device.' });
    const wide = !v.phone && all.length <= 16, looking = m.mode === 'look', mine = here.find(p => p.id === m.id) || (looking && here[0]) || null, seen = looking && mine ? M.look(eng(), v.book, mine, now) : null;
    if (looking) Object.assign(m, { id: mine?.id || '', bedId: mine?.bedId || '', ft: mine?.fromTopFt ?? null });
    const set = change => {
      Object.assign(m, { wrong: '' }, change);
      v.ctx.redraw();
    };
    const put = change => {
      Object.assign(m, { wrong: '' }, change);
      typed();
    };
    const attempt = act => async () => {
      try {
        await act();
      } catch (error) {
        put({ wrong: error.message });
      }
    };
    const face = to => () => set({ face: to });
    const go = (mode, change = {}) => () => set({ ...EMPTY, face: '', mode, ...change });
    const keep = (done, label) => {
      if (!v.ctx.save(done.book, label, done.undoBook)) return false;
      set({ ...EMPTY, mode: 'look', face: '', id: done.placed?.id || done.placement?.id || m.id });
      return true;
    };
    /** Taken off the plan's books, with Undo in the message: a reading, a day's summary, or a place that was never right. */
    const strike = (id, label) => v.ctx.save({ ...v.book, voids: { ...v.book.voids, [id]: true } }, label, v.book);

    // ── its beds, to their length ──
    const long = Math.max(0, ...all.map(b => b.l || 0)), step = [1, 2, 5, 10, 20, 25, 50, 100, 200, 500].find(x => long / x <= 6) || 1000;
    const ticks = top => Array.from({ length: Math.floor(top / step) + 1 }, (_, i) => i * step);
    /** The meter a new place is offered: one that sends readings and stands nowhere, else the next number on the gateway. */
    function offered() {
      const known = M.sources(v.book), free = known.find(s => !s.on), gateway = known[0]?.gateway || '';
      return free || { gateway, gatewayId: known[0]?.gatewayId || null, channel: E.CHANNEL_OPTIONS.map(x => x[0]).find(channel => !known.some(s => E.sameProbeSource(s, { gateway, channel }))) || E.CHANNEL_OPTIONS[0][0] };
    }
    const spot = (bed, share) => (bed.l > 0 ? Math.round(Math.min(1, Math.max(0, share)) * bed.l) : null);
    /** Where along a bed a press fell. A key pressed on the keyboard falls in the middle, and the arrows go on from there. */
    function pressed(bed, e, across) {
      const lines = e.currentTarget?.querySelector('[data-lines]')?.getBoundingClientRect();
      if (!e.detail || !lines) return m.bedId === bed.id && m.ft !== null ? m.ft : spot(bed, 0.5);
      return spot(bed, across ? (e.clientX - lines.left) / lines.width : (e.clientY - lines.top) / lines.height);
    }
    function press(bed, e, across) {
      const pin = e.target.closest('[data-meter]')?.dataset.meter, on = here.filter(p => p.bedId === bed.id);
      if (v.shut && !pin) return;
      if (looking) {
        const picked = pin || (!e.detail && on.find(p => p.id !== m.id)?.id);
        if (picked) return go('look', { id: picked })();
        return go('place', { id: m.id, source: offered(), bedId: bed.id, ft: pressed(bed, e, across) })();
      }
      if (m.mode === 'spot' && bed.id !== mine.bedId) return put({ wrong: `${M.nameOf(v.book, mine)} stands in bed ${bedName(mine.bedId)}. To put it in another bed, press Move it.` });
      set({ bedId: bed.id, ft: pressed(bed, e, across) });
    }
    const nudge = bed => e => {
      const way = { ArrowUp: -1, ArrowLeft: -1, ArrowDown: 1, ArrowRight: 1 }[e.key];
      if (!way || looking || bed.id !== m.bedId || m.ft === null) return;
      e.preventDefault();
      set({ ft: Math.min(bed.l, Math.max(0, m.ft + way)) });
    };
    /** The meters of a bed, and the one in hand at its new spot. One that never said where it stands waits over the top of the bed. */
    function pins(bed, across) {
      const inHand = !looking && bed.id === m.bedId && m.ft !== null, moved = m.mode === 'move' || m.mode === 'spot';
      let waits = 0;   // those with no spot said yet stand side by side, so each can be pressed
      const pin = (ft, words, look, id) => h('em.np-w-pin', { 'data-look': look, 'data-lost': String(ft === null), dataset: id ? { hook: 'sm-pin', meter: id } : {}, style: ft === null ? { '--np-nth': waits++ } : { [across ? 'left' : 'top']: `${ft / bed.l * 100}%` } }, words);
      return [here.filter(p => p.bedId === bed.id && !(moved && p.id === m.id) && !(m.mode === 'replace' && p.id === m.id)).map(p => pin(bed.l > 0 ? p.fromTopFt ?? null : null, M.numberOf(p), looking && p.id === m.id ? 'on' : null, p.id)),
        inHand ? pin(m.ft, M.numberOf(m.source || mine), 'on') : null];
    }
    const label = bed => {
      const on = here.filter(p => p.bedId === bed.id).map(p => `${lower(M.nameOf(v.book, p))}${p.fromTopFt != null ? `, ${feet(p.fromTopFt)}` : ''}`);
      return [`Bed ${bed.bed}`, ...on, !looking && bed.id === m.bedId && m.ft !== null ? `chosen, ${feet(m.ft)}. The arrows move it` : ''].filter(Boolean).join(', ');
    };
    const bedKey = (bed, attrs, ...body) => h('button', { type: 'button', 'aria-pressed': String(bed.id === m.bedId), 'aria-label': label(bed), ...attrs, dataset: { hook: 'sm-bed', bed: bed.id, ...attrs.dataset }, onkeydown: nudge(bed) }, body);
    const dayOf = Z.shownOn(eng(), v.id, v.day), linesOf = bed => (eng().isSoilBed(bed) ? Z.linesIn(eng(), bed, v.day) : 0);
    function strips() {
      const last = all.findIndex(b => b.id === m.bedId) > all.length - 3;
      const strip = (bed, [no, lines, crop]) => {
        const picked = bed.id === m.bedId && m.ft !== null;
        lines.dataset.lines = '';
        lines.append(...pins(bed).flat().filter(Boolean), ...(picked ? [h('em.np-w-reach', { 'data-side': last ? 'left' : null, style: { height: `${m.ft / bed.l * 100}%` } }, h('b', feet(m.ft)))] : []));
        return bedKey(bed, { style: { '--np-long': bed.l > 0 ? bed.l / long : 1 }, onclick: e => press(bed, e) }, no, lines, crop);
      };
      return h('div.np-w-along', long ? h('div.np-w-feet', { 'aria-hidden': 'true' }, h('span', 'feet'), h('div', ticks(long).map(ft => h('span', { style: { top: `${ft / long * 100}%` } }, String(ft))))) : null,
        h('div', t.bedRow(all, dayOf, linesOf, strip, { picked: bed => bed.id === m.bedId })));
    }
    /** One bed on its side, where there is no room for them all at their length. */
    function lying(bed) {
      const lines = linesOf(bed) || 0;
      return h('div.np-w-lying', bedKey(bed, { onclick: e => press(bed, e, true) }, h('span', { dataset: { lines: '' } }, Array.from({ length: lines }, () => h('u')), pins(bed, true))),
        bed.l > 0 ? h('div', { 'aria-hidden': 'true' }, ticks(bed.l).map((ft, i, list) => h('span', { style: { left: `${ft / bed.l * 100}%` } }, `${ft}${i === list.length - 1 ? ' ft' : ''}`))) : null);
    }
    const tiles = () => h('div.np-w-bed-tiles', all.map(bed => {
      const holds = t.inBed(bed, dayOf(bed)), on = here.some(p => p.bedId === bed.id);
      return h('button', { type: 'button', 'aria-pressed': String(bed.id === m.bedId), 'aria-label': label(bed), dataset: { hook: 'sm-tile', bed: bed.id, held: String(on) }, onclick: () => (looking && on ? go('look', { id: here.find(p => p.bedId === bed.id).id })() : m.mode === 'spot' ? press(bed, { target: { closest: () => null } }) : set({ ...(looking ? { ...EMPTY, mode: 'place', source: offered() } : {}), bedId: bed.id, ft: null })) }, h('b', String(bed.bed)), holds?.tile());
    }));
    /** Meters whose bed is no longer on the Map have no pin, so they are named under the beds. */
    const astray = here.filter(p => !all.some(b => b.id === p.bedId)), adrift = () => (looking && astray.length ? h('div.np-w-which', astray.map(p => key(UI.own(M.nameOf(v.book, p), '', `, in bed ${bedOn(p)}`), go('look', { id: p.id }), { hook: 'sm-astray', look: p.id === m.id ? null : 'white' }))) : null);
    const across = all.some(b => b.orient === 'EW'), ground = all.find(b => b.id === m.bedId);
    const lead = h('p.np-w-ask-bed', !all.length ? 'This garden has no beds yet.' : looking ? (here.length ? 'Press a meter, or a bed to place one.' : 'No soil meter here yet. Press a bed to place one.')
      : !m.bedId ? 'Press its bed.' : m.mode === 'spot' ? (v.phone ? 'Press where it stands.' : 'Press the bed at the spot where the meter stands.') : v.phone ? 'Press where it goes.' : 'Press the bed at the spot where the meter goes.', looking || !long ? null : h('small', ` 0 is the end at the ${across ? 'left' : 'top'} of the Map.`));

    // ── a meter that stands ──
    const strip = (...words) => h('div.np-w-probe', h('img', { src: picture('pictures/meter-wh52.webp'), alt: '' }), h('div', words));
    const hears = ({ at, battery }) => [at === null ? h('p.np-w-heard', 'Not heard yet') : h('p.np-w-heard', { 'data-on': String(now - at < 20 * 60000) }, `Heard ${ago(at)}`), battery.status === 'unknown' ? null : h('p', { 'data-low': String(battery.low) }, battery.low ? 'Battery low' : 'Battery good')];
    function nextWords() {
      const { next, loss, line, heard } = seen, pace = loss ? `It loses about ${num(Math.max(1, loss), 0)}% a day.` : '';
      const day = next.days === null ? 'not this week' : next.days < 2 ? ['today', 'tomorrow'][next.days] : dayWords(now + next.days * M.DAY, { weekday: 'long' });
      return { deep: ['A deep meter', 'It shows if water passes the roots.'], 'left out': ['Left out for now', mine.steppedOut?.why || 'Its reading and the walk did not agree.'], marks: ['Not marked yet', `Its bed is watered at ${num(line, 0)}% of usable water, estimated.`],
        silent: heard.at === null ? ['No reading yet', 'Load a file of its readings.'] : [`Not heard since ${dayWords(heard.at)}`, 'Look at its battery and its gateway.'], early: ['Water next: not known yet', 'It takes a day of drying to tell.'] }[next.why] || [`Water next: ${day}`, pace];
    }
    /** One figure over its days: the ground is what the meter read, by the hour, and open where it wasn't heard. */
    function chart(points, get, { name, word, unit, places = 0, tone, low, high, line, hook }) {
      const tz = zoneOf(), hour = M.hourIn(tz), days = m.season ? Math.max(7, Math.round((Date.parse(v.day) - Date.parse(E.farmDayOf(Date.parse(mine.startAt), tz))) / M.DAY) + 1) : 7, first = Date.parse(v.day) - (days - 1) * M.DAY;
      const spans = new Map(), wideBy = days / 168, own = points.filter(p => get(p) !== null);
      for (const p of own) {
        const x = (Date.parse(E.farmDayOf(p.ms, tz)) - first) / M.DAY + hour(p.ms) / 24, slotAt = Math.floor(x / wideBy);
        if (x >= 0) spans.set(slotAt, [...(spans.get(slotAt) || []), [x, get(p)]]);
      }
      const mean = (list, i) => list.reduce((sum, p) => sum + p[i], 0) / list.length, drawn = [...spans.values()].map(list => [mean(list, 0), mean(list, 1)]), last = own.at(-1), values = drawn.map(p => p[1]);
      const line7 = drawn.flatMap((p, i) => (i && p[0] - drawn[i - 1][0] > Math.max(1.5, wideBy * 2) ? [[(p[0] + drawn[i - 1][0]) / 2, null], p] : [p]));
      const card = inside => h('section.np-w-chart', { 'aria-label': name, dataset: { hook, tone } }, h('p', h('b', name), h('span', word), last ? h('strong', num(get(last), places), h('small', unit)) : null), inside);
      if (drawn.length < 2) return card(h('p.np-w-said', drawn.length ? 'One reading so far.' : m.season ? 'No readings yet.' : 'Not heard in the last seven days.'));
      const top = Math.max(...values), foot = Math.min(...values), by = [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50].find(x => (top - (low ?? foot)) / x <= 3) || 100, floor = low ?? Math.floor(foot / by) * by - by / 2, roof = high ?? Math.max(top + by / 2, floor + by * 2);
      const scale = [];
      for (let y = Math.ceil(floor / (high ? 50 : by)) * (high ? 50 : by); y <= Math.min(roof, high ? 100 : roof); y += high ? 50 : by) scale.push([y, num(y, by < 1 ? 1 : 0)]);
      const each = Math.ceil(days / 7), dayOfX = x => first + x * M.DAY + M.DAY / 2, named = x => new Date(dayOfX(x)).toLocaleDateString('en-US', { timeZone: 'UTC', ...(m.season && days > 7 ? { month: 'short', day: 'numeric' } : { weekday: 'short' }) });
      return card(P.land({ label: `${name}, ${m.season ? 'since it was placed' : 'last seven days'}`, from: 0, to: days, low: floor, high: roof, tall: v.phone ? 72 : 60, sheets: [{ tone, points: line7 }], scale, line, pins: [{ x: drawn.at(-1)[0], sheet: 0, name: 'Now', figure: `${num(get(last), places)} ${unit}` }],
        places: Array.from({ length: days }, (_, i) => i).filter(i => (days - 1 - i) % each === 0).map(i => [i + 0.5, named(i), i === days - 1 ? 'strong' : null]) }));
    }
    function charts() {
      const wet = seen.estimated ? { name: 'Moisture', word: 'as the sensor reads it', get: p => p.sensor } : { name: 'Water for the roots', word: seen.state ? lower(seen.state) : '', get: p => p.pct, low: 0, high: 112, line: { at: seen.line, words: 'Time to water' } };
      return [chart(seen.points, wet.get, { ...wet, unit: '%', tone: 'water', hook: 'sm-wet' }), seen.points.some(p => p.temp !== null) ? chart(seen.points, p => p.temp, { name: 'Soil temperature', word: seen.warmest ? `warmest ${seen.warmest}` : '', unit: '°F', tone: 'warm', hook: 'sm-temp' }) : null,
        seen.points.some(p => p.ec !== null) ? chart(seen.points, p => p.ec, { name: 'Soil EC', word: seen.ecAtWatering ? `${seen.ecAtWatering} when you water` : '', unit: 'mS/cm', places: 1, low: 0, hook: 'sm-ec' }) : null];
    }
    const wrong = () => slot(h('div.np-w-wrong', { role: 'alert' }), () => (m.wrong ? h('p', m.wrong) : null));
    const more = () => key('More about it', face('more'), { hook: 'sm-more', look: 'quiet' });
    const lost = mine && eng().bedOf(mine.bedId)?.l > 0 && mine.fromTopFt == null;
    function lookFace() {
      const [next, why] = nextWords(), odd = seen.health.anomaly.status === 'suspect' ? seen.health.anomaly.detail : M.clashing(v.book).has(mine.id) ? 'Two of its places share a time, so its readings can’t be told apart. Remove the wrong one under More about it.' : '';
      return [v.phone ? null : h('header.np-w-named', h('div', h('b', `${seen.name}, in bed ${bedOn(mine)}`), h('small', [mine.fromTopFt == null ? '' : feet(mine.fromTopFt), `since ${dayWords(Date.parse(mine.startAt))}`].filter(Boolean).join(', '))), more()),
        lost ? h('div.np-w-lost', h('p', h('b', `Where along bed ${bedName(mine.bedId)} does it stand?`), ' Its readings stay as they are.'), key('Say where', go('spot', { bedId: mine.bedId }), { hook: 'sm-say-where', shut: v.shut })) : null,
        strip(h('b', `Ecowitt ${seen.model}`), h('div', hears(seen.heard)), h('p.np-w-next', { dataset: { hook: 'sm-next' } }, next, seen.next.why === 'marks' ? key('Mark it', scale, { hook: 'sm-mark', shut: v.shut }) : null), h('small', why)),
        odd ? h('p.np-w-amb', { dataset: { hook: 'sm-odd' } }, odd) : null, charts()];
    }
    const scale = () => root.LRFMeterView.openScaleSheet(mine.id, { returnToCard: v.ctx.redraw });
    const out = at => attempt(() => {
      const done = M.takeOut(v.book, mine.id, { at, now: Date.now() });
      if (v.ctx.save(done.book, `${seen.name} · taken out of bed ${bedOn(mine)}`, done.undoBook)) set({ face: '' });
    });
    const lookKeys = () => [key('Move it', go('move', M.drawn(mine, 'move')), { hook: 'sm-move', look: 'go', big: true, shut: v.shut }), key('Took it out', e => (e.detail > 1 ? null : out('')()), { hook: 'sm-out', look: 'pale', big: true, shut: v.shut }),
      key('Replace', go('replace', M.drawn(mine, 'replace')), { hook: 'sm-replace', look: v.phone ? 'white' : null, big: true, shut: v.shut })];

    // ── one being placed ──
    function tile(name, figure, unit, places, at) {
      return h('div.np-w-reads', h('b', name), figure === null ? h('p.np-w-said', 'No reading yet') : [h('strong', num(figure, places), h('small', unit)), h('small', now - at < 20 * 60000 ? 'reads now' : `read ${ago(at)}`)]);
    }
    const field = (name, value, change, { hook, words, type = 'text', ...more }) => h('label.np-w-field', h('span', name, words ? h('small', words) : null), h('input.np-input', { type, inputmode: type === 'number' ? 'decimal' : null, value: value ?? '', ...more, dataset: { hook }, oninput: e => change(e.target.value) }));
    const isKnown = source => M.sources(v.book).some(s => E.sameProbeSource(s, source));
    const same = (a, b) => a.channel === b.channel && a.gateway === b.gateway;
    function whichMeter() {
      const known = M.sources(v.book), added = !isKnown(m.source), says = s => `${M.nameOf(v.book, s)}${s.on ? `, in bed ${bedOn(s.on)}` : ''}`;
      return h('select.np-input', { 'aria-label': 'Which meter', dataset: { hook: 'sm-which' }, onchange: e => {
        const picked = known[Number(e.target.value)];
        set(M.taken(v.book, m, picked ? sourceOf(picked) : { ...offered(), channel: E.CHANNEL_OPTIONS.map(x => x[0]).find(channel => !known.some(s => s.channel === channel)) }));
      } }, known.map((s, i) => h('option', { value: String(i), selected: !added && same(s, m.source) }, says(s))), h('option', { value: 'new', selected: added }, added ? M.nameOf(v.book, m.source) : 'Another meter…'));
    }
    function newMeter() {
      return [h('label.np-w-field', h('span', 'Its number', h('small', 'As Ecowitt lists it')), h('select.np-input', { dataset: { hook: 'sm-number' }, onchange: e => set(M.taken(v.book, m, { ...m.source, channel: e.target.value })) }, E.CHANNEL_OPTIONS.map(([channel]) => h('option', { value: channel, selected: channel === m.source.channel }, meterWords({ channel }))))),
        field('Its gateway', m.source.gateway, gateway => put(M.taken(v.book, m, { gateway, gatewayId: null, channel: m.source.channel })), { hook: 'sm-gateway', words: 'The name Ecowitt gives it' })];
    }
    function placeFace() {
      const sends = M.heard(v.book, m.source), holds = ground && t.inBed(ground, dayOf(ground)), zones = ground ? M.valves(v.book, v.id, ground.id) : [], stay = m.mode === 'spot';
      const zone = zones.find(z => z.id === m.zoneId) || zones[0], valve = z => (z.controller && z.station ? `station ${z.station}` : z.name);
      if (stay) return [h('header.np-w-named', h('b', `${M.nameOf(v.book, mine)}, in bed ${bedName(mine.bedId)}`), h('small', 'Its history goes on'))];
      return [h('header.np-w-named', h('div', h('b', ground ? `Bed ${ground.bed}${holds ? `, ${holds.name}` : ''}` : 'No bed yet'), h('small', !ground ? 'Press a bed' : zone ? `Watered by ${valve(zone)}` : 'On no valve yet')), whichMeter()),
        zones.length > 1 ? t.choice('Which valve waters it', zones.map(z => [z.id, z.name]), zone.id, zoneId => set({ zoneId }), 'sm-zone') : null, isKnown(m.source) ? null : newMeter(),
        strip(h('b', `Ecowitt ${M.modelOf(m.source)}`), h('small', 'Bury it to the mark on its body, in a hole you dug first.'), h('div', hears(sends))),
        h('div.np-w-tiles', tile('Moisture', sends.sensor, '%', 0, sends.at), tile('Soil temperature', sends.temp, '°F', 0, sends.at), tile('Soil EC', sends.ec, 'mS/cm', 1, sends.at),
          h('div.np-w-reads', h('b', 'From the drip line'), h('small', 'To the nearest one'), dial('Inches from the drip line', m.away, 1, away => put({ away }), { hook: 'sm-away', unit: 'in.', none: '–', first: 3 })))];
    }
    const save = attempt(() => {
      const done = M.put(eng(), v.book, m, { uid: App.uid, now: Date.now() }), placed = done.placed || done.placement;
      keep(done, `${M.nameOf(done.book, placed)} · bed ${bedName(placed.bedId)}${placed.fromTopFt === null ? '' : `, ${feet(placed.fromTopFt)}`}`);
    });
    const placeKeys = () => [key('Save', save, { hook: 'sm-save', look: 'go', big: true, shut: v.shut })];

    // ── more ──
    const top = (name, note) => h('header.np-w-back', key('', face(''), { hook: 'sm-back', icon: 'left', label: 'Back to the meter' }), h('p', h('b', name), h('small', note)));
    const local = iso => (d => new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16))(iso ? new Date(iso) : new Date());
    const isoOf = raw => {
      const date = new Date(raw);
      if (!raw || !Number.isFinite(+date) || +date > Date.now() + 60000) throw Error('Give a time up to now.');
      return date.toISOString();
    };
    const row = (name, note, ...keys) => h('div.np-w-row', h('p', h('b', name), h('small', note)), h('div', keys));
    function moreFace() {
      if (!looking) return [top('More about it', 'Kept when you save'), h('div.np-w-about', field('When', local(m.when), raw => (m.when = raw ? isoFrom(raw) : ''), { hook: 'sm-when', type: 'datetime-local', words: 'Its history here begins then' }), field('How deep, inches', m.depth, depth => (m.depth = depth), { hook: 'sm-depth', type: 'number', words: '12 or more is a deep meter' }),
        field('Its hardware ID', m.hardware, hardware => (m.hardware = hardware), { hook: 'sm-hardware' }), field('A note', m.note, note => (m.note = note), { hook: 'sm-note' })), wrong(), h('footer', key('Done', face(''), { hook: 'sm-more-done', big: true }))];
      const before = E.activePlacements(v.book).filter(p => p.gardenId === v.id && p.endAt != null).sort((a, b) => b.endAt.localeCompare(a.endAt));
      const facts = mine && [mine.depthIn == null ? '' : `${num(mine.depthIn, 1)} in. deep`, mine.distanceTapeIn == null ? '' : `${num(mine.distanceTapeIn, 1)} in. from the drip line`, mine.probeId ? `Hardware ID ${mine.probeId}` : '', mine.note || ''].filter(Boolean).join(', ');
      let left = local();
      return [top(mine ? `More about ${lower(seen.name)}` : 'Soil meters', facts || (mine ? `Gateway ${mine.gateway}` : v.name)),
        mine ? [row('Its charts', m.season ? 'Since it was placed' : 'The last seven days', key(m.season ? 'Last seven days' : 'Since it was placed', () => set({ season: !m.season, face: '' }), { hook: 'sm-season' })),
          seen.deep ? null : row('Its marks', seen.estimated ? 'Not marked yet' : `Marked ${dayWords(Date.parse(`${seen.bands.markedOn}T12:00:00Z`))}`, key(seen.estimated ? 'Mark it' : 'See its scale', scale, { hook: 'sm-scale' }))] : null,
        row('Readings', 'Each one, to look at or remove', key('Open', face('readings'), { hook: 'sm-readings' })), row('A file of readings', 'From Ecowitt or the farm’s reader', key('Load', () => set({ face: 'load', file: null }), { hook: 'sm-load', shut: v.shut })),
        mine ? [field('It came out earlier', left, raw => (left = raw), { hook: 'sm-out-at', type: 'datetime-local' }), h('div.np-w-which', key('Took it out then', attempt(() => out(isoOf(left))()), { hook: 'sm-out-then', shut: v.shut }),
          key('Written down by mistake', () => strike(mine.id, `${seen.name} · its place removed`), { hook: 'sm-strike', shut: v.shut }))] : null,
        before.length ? h('div.np-w-before', h('b', 'Stood here before'), before.map(p => row(`${M.nameOf(v.book, p)}, bed ${bedName(p.bedId) || `${p.bedLabel}, gone`}`, `${whenWords(Date.parse(p.startAt))} to ${whenWords(Date.parse(p.endAt))}`, key('Remove', () => strike(p.id, `${M.nameOf(v.book, p)} · an earlier place removed`), { hook: 'sm-before-strike', shut: v.shut })))) : null, wrong()];
    }
    const isoFrom = raw => (d => (Number.isFinite(+d) ? d.toISOString() : ''))(new Date(raw));
    function readingsFace() {
      // a file can be saved here for another meter, and a meter that was replaced or taken out leaves its readings: each is a choice away
      const kept = ['soil', 'soilDays'].flatMap(table => Object.values(v.book[table] || {})).filter(r => r && r.gardenId === v.id && !v.book.voids?.[r.id]), others = M.sources(v.book).filter(s => (mine && E.sameProbeSource(s, mine)) || kept.some(r => E.sameProbeSource(r, s)));
      const nameKey = s => `${s.gateway}|${s.channel}`, whose = m.readOf === '' ? null : others.find(s => nameKey(s) === m.readOf) || mine;
      const rows = table => Object.values(v.book[table] || {}).filter(r => kept.includes(r) && (!whose || E.sameProbeSource(r, whose))), places = E.activePlacements(v.book);
      const list = rows('soil').filter(r => READS[r.kind]).sort((a, b) => b.at.localeCompare(a.at)), days = rows('soilDays').sort((a, b) => b.date.localeCompare(a.date));
      const twin = r => list.some(x => x !== r && x.at === r.at && E.identity(x.gateway, x.channel, x) === E.identity(r.gateway, r.channel, r));
      const stood = r => (on => (on.status === 'matched' ? `bed ${bedName(on.placement.bedId) || on.placement.bedLabel}` : on.status === 'conflict' ? 'two places share this time' : 'in no bed yet'))(E.resolvePlacement(places, r, r.at));
      const says = (kind, [least, most, last, , many]) => `${READS[kind][0]} ${num(least, READS[kind][2])} to ${num(most, READS[kind][2])} ${READS[kind][1]}, last ${num(last, READS[kind][2])}, ${count(many, 'reading')}`;
      return [top('Readings', whose ? M.nameOf(v.book, whose) : v.name), others.length > 1 ? t.choice('Whose readings', [...others.map(s => [nameKey(s), M.nameOf(v.book, s)]), ['', 'All of them']], whose ? nameKey(whose) : '', readOf => set({ readOf, shown: 30 }), 'sm-whose') : null, list.length + days.length ? null : h('p.np-w-said', 'No readings are saved here yet.'),
        h('div.np-w-list', list.slice(0, m.shown).map(r => row(reads(r), [whose ? '' : M.nameOf(v.book, r), whenWords(Date.parse(r.at)), stood(r), twin(r) ? 'another report says otherwise' : ''].filter(Boolean).join(', '), key('Remove', () => strike(r.id, 'Reading removed'), { hook: 'sm-reading-strike', shut: v.shut }))),
          list.length > m.shown ? key('Show more', () => set({ shown: m.shown + 60 }), { hook: 'sm-shown' }) : null,
          days.map(r => row(E.dayLabel(r), [whose ? '' : M.nameOf(v.book, r), ...Object.entries(r.summary).map(([kind, x]) => says(kind, x)), days.some(x => x !== r && x.date === r.date && x.timeZone === r.timeZone && E.sameProbeSource(x, r)) ? 'another summary of this day says otherwise' : ''].filter(Boolean).join('. '), key('Remove', () => strike(r.id, 'Day’s readings removed'), { hook: 'sm-day-strike', shut: v.shut }))))];
    }
    function loadFace() {
      const f = m.file || (m.file = { probes: [], picked: '', gateway: '', payload: null, says: 'A snapshot from Ecowitt, or a day’s file from the farm’s reader.', turn: 0 }), local = location.origin === 'http://127.0.0.1:8741', probe = f.probes.find(p => p.key === f.picked);
      /** A file is read, or the farm's reader asked, and one of its channels chosen. A later one takes over from one still being read. */
      const read = get => async () => {
        const turn = ++f.turn;
        Object.assign(f, { probes: [], picked: '', payload: null, says: 'Reading…' });
        v.ctx.redraw();
        try {
          const payload = await get(), probes = E.readFile(payload, Date.now());
          if (turn !== f.turn) return;
          const own = mine && probes.find(p => E.sameProbeSource({ gateway: payload.gateway || mine.gateway, channel: p.key }, mine));
          Object.assign(f, { payload, probes, picked: own?.key || (probes.length === 1 ? probes[0].key : ''), gateway: payload.gateway ? E.gatewayName(payload.gateway) : mine?.gateway || M.gateways(v.book)[0] || '', says: 'Choose the meter it is about.' });
        } catch (error) {
          if (turn !== f.turn) return;
          f.says = error.message;
        }
        v.ctx.redraw();
      };
      const file = h('input.np-input', { type: 'file', accept: '.json,application/json', 'aria-label': 'A file of readings', dataset: { hook: 'sm-file' }, onchange: e => {
        const chosen = e.target.files[0];
        read(async () => {
          if (!chosen || chosen.size > 4 * 1024 * 1024) throw Error('Choose a file under 4 MB.');
          try {
            return JSON.parse(await chosen.text());
          } catch {
            throw Error('That file can’t be read. It should be one Ecowitt or the farm’s reader made.');
          }
        })();
      } });
      const ask = async () => {
        const answer = await fetch('/equipment-api/soil', { method: 'POST', headers: { 'content-type': 'application/json', 'x-lrf-reader': '1' }, body: '{}', signal: AbortSignal.timeout(16000) }), body = await answer.json();
        if (!answer.ok) throw Error(body.error || 'The farm’s reader could not reach Ecowitt.');
        return body;
      };
      function download() {
        const data = Object.fromEntries(f.probes.map(p => [p.key, Object.fromEntries(p.readings.map(r => [r.kind, { value: r.value, unit: r.unit, time: Date.parse(r.at) / 1000 }]))]));
        const url = URL.createObjectURL(new Blob([JSON.stringify({ code: 0, gateway: E.gatewayName(f.gateway), data })], { type: 'application/json' }));
        h('a', { href: url, download: 'Ecowitt-soil.json' }).click();
        setTimeout(() => URL.revokeObjectURL(url), 30000);
      }
      const day = probe?.day, today = day && (E.isLegacyUtcDay(day) ? new Date().toISOString().slice(0, 10) : E.farmDayOf(Date.now(), day.timeZone)), open = day && day.date >= today;
      const keepIt = attempt(() => {
        if (!probe?.readings.length) throw Error('Choose a meter that has readings in the file.');
        const b = v.book, rows = table => Object.values(b[table] || {}).filter(r => !b.voids?.[r.id]);
        if (day) {
          if (open) throw Error('That day isn’t over yet. Load it once it is.');
          const kept = E.dayRecord(rows('soilDays'), f.gateway, probe, v.id);
          if (b.voids?.[kept.id]) throw Error('This day was removed before.');
          const next = W.put(b, 'soilDays', kept);
          if (v.ctx.save(next, 'Day’s readings saved', { ...next, voids: { ...b.voids, [kept.id]: true } })) set({ face: '', file: null });
          return;
        }
        const add = E.candidates(rows('soil'), f.gateway, probe, v.id).filter(r => !b.voids?.[r.id]);
        if (!add.length) throw Error('These readings are saved already, or were removed before.');
        const next = { ...b, soil: { ...b.soil, ...Object.fromEntries(add.map(r => [r.id, r])) } };
        if (v.ctx.save(next, `${count(add.length, 'reading')} saved`, { ...next, voids: { ...b.voids, ...Object.fromEntries(add.map(r => [r.id, true])) } })) set({ face: '', file: null });
      });
      const span = ([least, most, last, at, many], kind) => `${READS[kind][0]} ${num(least, READS[kind][2])} to ${num(most, READS[kind][2])} ${READS[kind][1]}, last ${num(last, READS[kind][2])} at ${new Date(at * 1000).toLocaleTimeString('en-US', { timeZone: E.isLegacyUtcDay(day) ? 'UTC' : day.timeZone, hour: 'numeric', minute: '2-digit', timeZoneName: 'short' })}, ${count(many, 'reading')}`;
      return [top('A file of readings', v.name), file, local ? h('div.np-w-which', key('Read the gateway now', read(ask), { hook: 'sm-read-now' }), f.probes.length && !day ? key('Keep a copy', attempt(download), { hook: 'sm-copy' }) : null) : null, h('p.np-w-said', { role: 'status', dataset: { hook: 'sm-file-says' } }, f.says),
        f.probes.length ? h('div.np-w-about', h('label.np-w-field', h('span', 'Which meter'), h('select.np-input', { dataset: { hook: 'sm-file-meter' }, onchange: e => {
          f.picked = e.target.value;
          set({});
        } }, f.picked ? null : h('option', { value: '' }, 'Choose it'), f.probes.map(p => h('option', { value: p.key, selected: p.key === f.picked }, meterWords({ channel: p.key }))))),
        field('Its gateway', f.gateway, gateway => (f.gateway = gateway), { hook: 'sm-file-gateway', words: 'The same name as where it stands' })) : null,
        probe ? h('div.np-w-list', { dataset: { hook: 'sm-file-reads' } }, day ? [h('p', h('b', E.dayLabel(day))), Object.entries(day.summary).map(([kind, x]) => h('p', span(x, kind))), h('p.np-w-said', open ? 'That day isn’t over yet. Load it once it is.' : 'Only the day’s lowest, highest and last figures are kept.')]
          : [probe.readings.map(r => h('p', `${reads(r)}, ${whenWords(Date.parse(r.at))}`)), probe.battery ? h('p', E.formatBattery(probe.battery).label) : null], probe.missing.length ? h('p.np-w-said', `Not in it: ${probe.missing.join(', ')}`) : null) : null,
        wrong(), h('footer', key('Save these readings', keepIt, { hook: 'sm-file-save', look: 'go', big: true, shut: v.shut || !probe }))];
    }

    // ── the page ──
    const waiting = M.sources(v.book).filter(s => !s.on && Object.values(v.book.soil || {}).some(r => r.gardenId === v.id && !v.book.voids?.[r.id] && E.sameProbeSource(r, s)));
    const noneFace = () => [h('header.np-w-named', h('b', 'Soil meters'), h('small', 'None stands here yet')), waiting.map(s => h('p.np-w-said', { dataset: { hook: 'sm-waiting' } }, `${M.nameOf(v.book, s)} sends readings and stands in no bed yet. Press the bed where it is.`)), strip(h('b', 'Ecowitt WH52'), h('small', 'It reads water, warmth and EC in the soil, about once a minute.'))];
    const body = m.face ? { more: moreFace, readings: readingsFace, load: loadFace }[m.face]() : !looking ? placeFace() : mine ? lookFace() : noneFace();
    const keys = m.face ? null : !looking ? placeKeys() : mine ? lookKeys() : [], panel = (...inside) => h('section.np-card.np-w-side.np-w-setup.np-w-meter', { 'aria-label': 'The meter', dataset: { face: m.face || m.mode } }, inside);
    if (!v.phone) return h('div.np-w-two', h('section.np-card.np-w-zone.np-w-setup.np-w-meters', { 'aria-label': 'Its beds' }, lead, wide ? strips() : [ground ? lying(ground) : null, tiles()], adrift()), panel(body, m.face ? null : h('footer', wrong(), keys, m.mode === 'spot' || seen ? null : more())));
    if (m.face) return [panel(body)];
    const title = looking && mine ? h('header.np-w-named', h('b', `${seen.name}, in bed ${bedOn(mine)}`), h('small', mine.fromTopFt == null ? '' : feet(mine.fromTopFt))) : h('header.np-w-named', lead, m.ft === null ? null : h('b', feet(m.ft)));
    return [h('section.np-card.np-w-setup.np-w-meters', { 'aria-label': 'Its beds' }, title, ground ? lying(ground) : null, looking && mine ? h('details.np-w-others', { open: m.others, ontoggle: e => (m.others = e.target.open) }, h('summary', 'Another meter, or a bed to place one'), tiles()) : tiles(), adrift()),
      panel(body, m.mode === 'spot' ? null : more()), h('footer.np-w-foot', wrong(), keys)];
  }
  /** One step back within the page: from what is open beside the beds, else out of what is being placed. */
  const back = m => Object.assign(m, m.face ? { face: '' } : { ...EMPTY, mode: 'look' }, { wrong: '' });
  root.LRFSoilMeterView = { fresh, page, heading, back };
})(window);
