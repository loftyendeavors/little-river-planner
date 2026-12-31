/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* "Look Back" (#1701): the side of the Forecast that says how good it was, and how far ahead each crop can be promised. The figures are
 * js/lookback.js's. The one thing saved here is the grower's answer to a promise (js/promise.js). One crop at a time, a bar a week: the white
 * bar is what was forecast, and it fills with what was picked. Until a crop has three weeks to go by, the page says from which day it can be read.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, P = root.LRFParts, E = root.LRFEngine, F = root.LRFForecast, Log = root.LRFForecastLog, Look = root.LRFLookBack, Promised = root.LRFPromise;
  const { h, num } = UI, LEADS = Look.LEADS, WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven'];
  const HEAD = 44;       // px kept free over the highest bar, for the figures of the week that is pressed
  const state = { key: '', of: '', press: 0, lead: LEADS, week: '', open: false };   // the crop, the one drawn last, the distance pressed for it (0: none), the distance and the week on screen; open: on a phone, a crop is open
  const reads = new WeakMap();

  const bookOf = () => (App.state.plan.lrfNext || {}).waterFeed;
  /** Whether the planner has kept anything to look back on yet. */
  const has = () => App.state.ready && Log.read(bookOf()).length > 0;
  function season(model, entries) {
    const book = bookOf(), kept = (book || {}).forecasts, sales = (App.state.plan.lrfNext || {}).sales, today = App.today(), was = reads.get(model);
    if (was && was.kept === kept && was.sales === sales && was.today === today) return was.led;
    const led = Look.read(model, App.state.engine, book, { entries, sales: root.LRFSales.live(sales), today });
    reads.set(model, { kept, sales, today, led });
    return led;
  }

  // ── words ──
  const nameOf = row => UI.cropName(row.name), PROPER = /^(Swiss|Asian|Brussels|Chinese|Thai|Italian|French)\b/, low = name => (PROPER.test(name) ? name : name.charAt(0).toLowerCase() + name.slice(1));
  const ahead = k => `${WORDS[k] || k} ${k === 1 ? 'week' : 'weeks'}`, upper = words => words.charAt(0).toUpperCase() + words.slice(1), pct = x => `${Math.round(Math.abs(x) * 100)}%`;
  const big = n => num(n, n < 10 ? 1 : 0), day = key => UI.day(E.s2d(key)), unitOf = row => F.unitWord(2, row.unit, row.group) || 'each', of = (n, one) => `${num(n)} ${n === 1 ? one : one + 's'}`;
  const sum = list => list.reduce((n, x) => n + x, 0), gap = x => x.off[LEADS - 1], less = x => (gap(x) < 0 ? 'less' : 'more');
  const answer = x => (x.kind === 'yield' ? `${nameOf(x)} gave ${pct(gap(x))} ${less(x)} than forecast.` : x.good ? `Promise ${low(nameOf(x))} ${ahead(x.good)} ahead.` : `Don’t promise ${low(nameOf(x))} ahead.`);
  const blank = w => (w.picked > 0 ? `${big(w.picked)} picked, ${w.said.every(n => n === null) ? 'no forecast kept' : 'not counted'}` : w.said.some(n => n > 0) ? 'not counted' : 'nothing to pick');   // a week that says nothing either way
  function why(x) {
    if (x.kind === 'yield') return `${gap(x) < 0 ? 'Under' : 'Over'} at every distance, even one week before. So it’s the yield, not the season.${x.weeks.some(w => w.state === 'told' && !w.picked) ? ' Weeks with nothing picked are left out of that.' : ''}`;
    if (x.kind === 'good') return `${x.held[LEADS - 1]} of ${of(x.n[LEADS - 1], 'week')} came in as forecast, even seven weeks before.`;
    const k = x.good, blind = x.unseen[k], low = x.n[k] - x.held[k] - blind, all = of(x.n[k], 'week');
    return `${upper(ahead(k + 1))} before, ${low ? `${low} of ${all} came in short` : `${blind} of ${all} ${blind === 1 ? 'was' : 'were'} not forecast`}${low && blind ? `, and ${blind} more ${blind === 1 ? 'was' : 'were'} not forecast` : ''}.`;
  }
  const short = x => (x.kind === 'yield' ? `${pct(gap(x))} ${less(x)}` : x.good ? of(x.good, 'week') : 'Not ahead');

  // ── how far ahead kitchens are told an amount ──
  const said = x => (App.feature('restaurants') ? Promised.answer(App.state.plan, x.key) : null);
  /** Whether a promise is still to be answered: none yet, or one that reaches further than the crop has held. */
  const asks = x => App.feature('restaurants') && x.kind === 'later' && x.good > 0 && (said(x) === null || said(x) > x.good);
  /** An answer that stands: a promise wherever there is one, and one that was left while the page still advises it. */
  const stands = x => !asks(x) && (said(x) > 0 || (said(x) === 0 && x.kind === 'later' && x.good > 0));
  function answered(x, weeks) {
    const what = weeks === null ? `Take back the promise of ${low(nameOf(x))}` : weeks ? `Promise ${low(nameOf(x))} ${ahead(weeks)} ahead` : `Leave ${low(nameOf(x))} as it is`;
    if (App.commit(what, [{ kind: 'settings', before: App.state.plan.settings, after: Promised.put(App.state.plan.settings, x.key, weeks) }], { unchecked: true, page: true })) (document.querySelector('.np-lb-keys button') || document.querySelector('.np-lb-held button'))?.focus({ preventScroll: true });
  }
  function promiseKeys(led, x, pick) {
    const was = said(x);
    if (asks(x)) return h('div.np-lb-keys.np-lb-ask', P.key(`Promise ${of(x.good, 'week')} ahead`, () => answered(x, x.good), { look: 'go', hook: 'lb-promise' }), was === null ? P.key('Leave it', () => answered(x, 0), { hook: 'lb-leave' }) : null,
      h('p', `${was ? `It is promised ${ahead(was)} ahead now. ` : ''}Earlier than that, kitchens see “likely” and no amount.`));
    if (!stands(x)) return null;
    const i = led.rows.indexOf(x), next = pick && [...led.rows.slice(i + 1), ...led.rows.slice(0, i)].find(asks);
    return h('div.np-lb-keys', h('p.np-lb-done', P.icon('tick'), was ? `Promised ${ahead(was)} ahead` : 'Left as it is'), P.key('Undo', () => answered(x, null), { hook: 'lb-take-back' }), next ? P.key(nameOf(next), () => pick(next), { look: 'go', hook: 'lb-next' }) : null);
  }

  /** The promises that stand for crops this page has no answer for, each with its Undo: a crop not picked yet this year, one with too few weeks, one sold by another unit since. */
  function standing(led) {
    if (!App.feature('restaurants')) return null;
    const rows = Object.keys(App.state.plan.settings?.promised || {}).filter(key => Promised.weeksOf(App.state.plan, key) && !led.rows.some(r => r.key === key)).map(key => {
      const [cropId, unit, thing] = key.split('|'), crop = App.state.engine.crop(cropId);
      return { key, cropId, color: crop?.color, name: thing || crop?.name || cropId, unit };
    }).sort((a, b) => a.name.localeCompare(b.name) || String(a.unit).localeCompare(String(b.unit)));
    const line = r => h('div.np-lb-crop.np-lb-held', { dataset: { hook: 'lb-held', key: r.key } }, P.tile({ cropId: r.cropId, color: r.color, label: r.name }),
      h('b', { 'data-own': true }, nameOf(r), rows.some(x => x !== r && x.cropId === r.cropId) ? ` (${r.unit})` : ''), h('span', `${of(said(r), 'week')} ahead`), P.key('Undo', () => answered(r, null), { hook: 'lb-held-undo', label: `Take back the promise of ${low(nameOf(r))}` }));
    return rows.length ? [h('h3', 'Still promised'), h('div', rows.map(line))] : null;
  }

  // ── the list ──
  const photo = (row, size) => h('span.np-lb-photo', root.LRFThumbs.el({ cropId: row.cropId, color: row.color, label: row.name, size, cls: 'fill' }));
  const GROUPS = [['later', 'Wait before you promise'], ['yield', 'The yield is off'], ['good', 'Good seven weeks ahead']];
  function list(led, x, pick) {
    const good = led.rows.filter(r => r.kind === 'good').length, all = led.rows.length;
    const line = r => h('button.np-lb-crop', { type: 'button', 'aria-current': String(r === x), dataset: { hook: 'lb-crop', key: r.key }, onclick: () => pick(r) }, P.tile({ cropId: r.cropId, color: r.color, label: r.name }), h('b', { 'data-own': true }, nameOf(r)), stands(r) ? h('span', { 'data-off': 'false' }, P.icon('tick'), said(r) ? of(said(r), 'week') : 'Left') : h('span', { 'data-off': String(r.kind !== 'good') }, short(r)));
    return h('section.np-lb-list', { 'aria-label': 'Every crop' },
      h('h2.np-lb-ans', { 'data-own': true }, good === all ? `You can promise ${all === 1 ? 'your one crop' : `all ${num(all)} crops`} seven weeks ahead.` : good ? `You can promise ${num(good)} of ${num(all)} crops seven weeks ahead.` : 'No crop can be promised seven weeks ahead.'),
      standing(led),
      GROUPS.map(([kind, words]) => [words, led.rows.filter(r => r.kind === kind)]).filter(g => g[1].length).map(([words, rows]) => [h('h3', words), h('div', rows.map(line))]),
      h('p.np-lb-foot', `A week is good when you picked at least ${pct(Look.GOOD)} of its forecast.${led.few.length ? ` ${of(led.few.length, 'crop')} ${led.few.length === 1 ? 'has' : 'have'} too few weeks to say.` : ''}`));
  }

  // ── one crop ──
  /** The seven distances, each a bar filled to its share of good weeks; the ones to rely on are dark. */
  function leads(x, press) {
    const off = x.kind === 'yield', same = x.n.every(n => n === x.n[0]), full = off ? Math.max(1, ...x.off.map(v => 1 + v)) : 1;
    const cell = k => {
      const i = k - 1, share = off ? 1 + x.off[i] : x.held[i] / x.n[i], says = off || !same ? pct(share) : num(x.held[i]);
      return h('button', { type: 'button', 'aria-pressed': String(k === state.lead), 'data-good': String(!off && share >= Look.MOST - 1e-9), dataset: { hook: 'lb-lead', lead: k }, onclick: () => press(k),
        'aria-label': `${upper(ahead(k))} before: ${off ? `${says} of the forecast picked` : `${x.held[i]} of ${of(x.n[i], 'week')} good`}` },
      h('span', h('i', { style: { height: `${100 * share / full}%` } }), full > 1 ? h('u', { style: { bottom: `${100 / full}%` } }) : null, h('em', says)), h('b', num(k)));
    };
    return h('div.np-lb-leads', { role: 'group', 'aria-label': 'How long before' }, h('p', h('b', 'Weeks before'), h('span', off ? ', and how much came of the forecast' : same ? `, and how many of ${num(x.n[0])} were good` : ', and how many were good')), h('div', Array.from({ length: LEADS }, (_, i) => cell(LEADS - i))));
  }
  /** The week that says most: the one that fell furthest short of its forecast, or the fullest where none did. */
  function telling(x) {
    const told = x.weeks.filter(w => w.state === 'told' && w.said[state.lead - 1] !== null), lost = w => w.said[state.lead - 1] - w.picked;
    const worst = told.reduce((a, b) => (lost(b) > lost(a) ? b : a), told[0]);
    return worst.picked < Look.GOOD * worst.said[state.lead - 1] ? worst.key : told.reduce((a, b) => (b.picked > a.picked ? b : a), told[0]).key;
  }
  const STEPS = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2500, 5000];
  /** The season's bars, a week each and the months a little apart. `place` sets what another distance or another week changes. */
  function chart(x, sales, phone) {
    const top = Math.max(...x.weeks.flatMap(w => [w.picked, w.sold, ...w.said.map(v => v || 0)])), step = STEPS.find(s => top / s <= 4.5) || top / 4, scale = [];
    for (let v = step; v <= top; v += step) scale.push(v);
    const months = [];
    for (const w of x.weeks) {
      const m = E.s2d(w.key).getMonth();
      if (!months.length || months[months.length - 1].m !== m) months.push({ m, weeks: [] });
      months[months.length - 1].weeks.push(w);
    }
    const bars = new Map();
    function week(w) {
      const said = h('i.np-lb-said'), came = h('i.np-lb-came'), sold = sales ? h('i.np-lb-sold') : null, line = h('i.np-lb-line'), figure = h('em', big(w.picked)), el = h('div.np-lb-week', { 'data-state': w.state }, h('div', w.state === 'none' ? null : [said, w.state === 'told' ? [came, sold, line, figure] : null]), h('small', num(E.s2d(w.key).getDate())));
      bars.set(w.key, { w, el, said, came, sold, line, figure });
      return el;
    }
    const pin = h('p.np-lb-pin', { 'aria-hidden': 'true' }), slide = h('input', { type: 'range', min: 0, max: x.weeks.length - 1, step: 1, 'aria-label': 'Week', dataset: { hook: 'lb-week' } });
    const marks = scale.map(v => [h('span', num(v)), h('hr'), v]), field = h('div.np-lb-field', h('div.np-lb-steps', marks.map(m => m[1])),
      h('div.np-lb-months', { 'aria-hidden': 'true' }, months.map(m => h('div', { style: { flex: `${m.weeks.length} 1 0` } }, m.weeks.map(week), h('b', m.weeks.length > (phone ? 2 : 1) ? UI.MONTHS[m.m] : '')))), pin, slide);
    const el = h('div.np-lb-bars', h('div.np-lb-scale', { 'aria-hidden': 'true' }, marks.map(m => m[0])), field);
    function place() {
      const tall = field.querySelector('.np-lb-week > div').clientHeight;
      if (!tall) return;
      const high = top * tall / (tall - HEAD), k = state.lead - 1, px = v => v / high * tall, share = v => `${100 * v / high}%`;
      for (const [label, rule, v] of marks) label.style.bottom = rule.style.bottom = share(v);
      for (const [key, b] of bars) {
        const said = b.w.said[k], told = b.w.state === 'told', over = Math.max(said || 0, b.w.picked);
        b.el.toggleAttribute('data-at', key === state.week);
        b.said.style.height = share(said || 0);
        if (!told) continue;
        b.el.toggleAttribute('data-unsaid', said === null);
        b.el.toggleAttribute('data-short', said !== null && !Look.cameIn(b.w, k));
        b.el.toggleAttribute('data-gap', px((said || 0) - b.w.picked) > 8);   // room for the white above it: the two then stand as one bar with one edge
        b.came.style.height = share(b.w.picked);
        if (b.sold) b.sold.style.height = share(b.w.sold);
        b.line.style.height = share(said || 0);
        b.line.style.opacity = said && b.w.picked > said + 0.02 * high ? 1 : 0;   // the forecast's edge would lie hidden in a fuller bar
        // the figure stands in the foot of its bar; over a bar too low for it, in the white one where that has the room
        const small = px(b.w.picked) < 26;
        b.figure.toggleAttribute('data-over', small);
        b.figure.style.bottom = small ? `${(px((said || 0) - b.w.picked) > 22 ? px(b.w.picked) : px(over)) + 2}px` : '';
      }
      const { w, el: on } = bars.get(state.week), said = w.said[k], unit = unitOf(x), i = x.weeks.indexOf(w);
      const got = w.state === 'unwritten' ? 'nothing written down' : w.state === 'none' ? blank(w) : `${big(w.picked)} picked`, was = said === null ? 'no forecast kept' : `${big(said)} forecast`;
      slide.value = i;
      slide.setAttribute('aria-valuetext', `Week of ${day(w.key)}: ${w.state === 'none' ? got : `${said === null ? was : `${big(said)} ${unit} forecast ${ahead(state.lead)} before`}, ${got}${sales && w.state === 'told' ? `, ${big(w.sold)} sold` : ''}`}`);
      pin.replaceChildren(h('span', day(w.key)), ` ${upper(got)}${w.state === 'none' ? '' : `, ${was}`}`);
      const a = on.getBoundingClientRect(), f = field.getBoundingClientRect(), half = pin.offsetWidth / 2;
      pin.style.left = `${Math.max(half + 4, Math.min(f.width - half - 4, a.left - f.left + a.width / 2))}px`;
    }
    const to = key => {
      state.week = key;
      place();
    };
    slide.addEventListener('input', () => to(x.weeks[+slide.value].key));
    // a press opens the bar under the finger, which is not where a slider of even steps would put it: the months stand apart
    slide.addEventListener('pointerdown', e => {
      const middle = r => r.left + r.width / 2, far = b => Math.abs(middle(b.el.getBoundingClientRect()) - e.clientX);
      e.preventDefault();
      slide.focus({ preventScroll: true });
      to([...bars.values()].reduce((a, b) => (far(b) < far(a) ? b : a)).w.key);
    });
    new ResizeObserver(place).observe(field);
    return { el, place };
  }
  /** What the season came to, over the weeks this distance can be judged by. It is also the key to the bars. */
  function sums(x, sales) {
    const el = h('ul.np-lb-sums');
    const draw = () => {
      const told = x.weeks.filter(w => w.state === 'told' && w.said[state.lead - 1] !== null), unit = unitOf(x);
      const line = (kind, n, words, more) => h('li', h('i', { 'data-kind': kind }), h('b', big(n)), h('span', `${unit} ${words}`, more ? h('small', ` ${more}`) : null));
      const k = state.lead - 1, poor = x.n[k] - x.held[k], how = !x.unseen[k] ? 'short' : x.unseen[k] === poor ? 'not forecast' : 'short or not forecast';
      el.replaceChildren(line('said', sum(told.map(w => w.said[state.lead - 1])), 'forecast', `${ahead(state.lead)} before`), line(sales || !x.held[k] ? 'came' : 'sold', sum(told.map(w => w.picked)), 'picked'), ...(sales ? [line('sold', sum(told.map(w => w.sold)), 'sold')] : poor ? [h('li', x.held[k] ? h('i', { 'data-kind': 'came' }) : null, h('b', num(poor)), h('span', `${poor === 1 ? 'week' : 'weeks'} ${how}`))] : []));
    };
    draw();
    return { el, draw };
  }
  /** A yield that is off is changed where the planner asks about yields, from December on (js/yieldask.js). */
  function yieldKey(x) {
    const led = root.LRFYieldAsk.asking(), next = App.planYear() + 1;
    if (led && led.asked.some(a => a.row.key === x.key)) return h('div.np-lb-keys', P.key('Use my own yield', () => root.LRFHarvestView.askYields(), { look: 'go', hook: 'lb-yield' }), h('p', `For the plan of ${next}. ${App.planYear()} stays as it was forecast.`));
    if (x.group === 'micro' || x.key.split('|')[2]) return null;   // yields the question leaves out
    return App.today() < `${App.planYear()}-12-01` ? h('div.np-lb-keys', h('p', `From December 1 the planner goes through the yields that were off, for the plan of ${next}.`)) : null;
  }
  function crop(led, x, phone, pick) {
    if (state.of !== x.key) Object.assign(state, { of: x.key, press: 0 });
    state.lead = state.press || (x.kind === 'later' ? x.good + 1 : LEADS);   // the first distance that did not hold is the one the answer speaks of
    if (!x.weeks.some(w => w.key === state.week)) state.week = telling(x);
    const bars = chart(x, led.sales, phone), total = sums(x, led.sales);
    const far = leads(x, k => {
      state.press = state.lead = k;
      for (const b of far.querySelectorAll('[data-lead]')) b.setAttribute('aria-pressed', String(+b.dataset.lead === k));
      total.draw();
      bars.place();
    });
    return h('section.np-lb-one', { 'aria-label': nameOf(x), 'data-tone': x.group, 'data-sales': String(led.sales), dataset: { hook: 'lb-one' } },
      h('div.np-lb-lead', h('div.np-lb-top', photo(x, 128), h('div', h('h2.np-lb-ans', { 'data-own': true }, answer(x)), h('p', why(x)))), far), total.el, bars.el,
      x.missing ? h('p.np-lb-note', `${of(x.missing, 'week')} ${x.missing === 1 ? 'has' : 'have'} no harvest written down. ${x.missing === 1 ? 'Its bar stands empty and is' : 'Their bars stand empty and are'} not counted.`) : null, x.kind === 'yield' ? yieldKey(x) : null, promiseKeys(led, x, phone ? null : pick));
  }

  // ── before there is a season to look back on ──
  function early(led) {
    const from = led.from, few = led.few.length, late = !!from && from.day <= App.today(), since = Log.read(bookOf())[0].week;
    const card = (row, title, ...said) => h('section.np-lb-early', { dataset: { hook: 'lb-early' } }, row ? photo(row, 320) : null, h('div', h('h2.np-lb-ans', { 'data-own': true }, title), said, standing(led)));
    const rule = h('p.np-lb-mut', 'A crop needs three weeks of picking, written down, before this page advises anything.');
    if (late) return card(from.row, 'No crop has enough weeks to compare yet.', h('p', few ? `${of(few, 'crop')} ${few === 1 ? 'has' : 'have'} too few weeks to compare. A week counts when its harvest is written down and its forecast was kept in the weeks before.` : 'Write down what you pick, and it is set beside its forecast here.'), rule);
    if (from) return card(from.row, `Look back from ${day(from.day)}.`, h('p', `${nameOf(from.row)} ${/s$/.test(nameOf(from.row)) ? 'are' : 'is'} the first crop to compare, picked from the week of ${day(from.week)}. What the Forecast says of each week has been kept since ${day(since)}, once a week.`), rule);
    return card(null, `Nothing to look back on in ${App.planYear()}.`, h('p', `What the Forecast says of each week has been kept since ${day(since)}. No crop of this plan has three weeks of picking that were forecast seven weeks before.`), rule);
  }

  /** The page under the Forecast's head. again: draws the Forecast's page anew, which on a phone turns from the list to a crop and back. */
  function page(model, entries, phone, again) {
    const led = season(model, entries);
    if (!led.rows.length) return early(led);
    let x = led.rows.find(r => r.key === state.key) || led.rows[0];
    const el = h('div.np-lb', { dataset: { hook: 'look-back' } });
    const pick = r => {
      Object.assign(state, { key: r.key, of: '', week: '', open: true });
      if (phone) {
        again();
        document.getElementById('harvestView').scrollTop = 0;
        root.scrollTo(0, 0);
        return;
      }
      x = r;
      for (const b of el.querySelectorAll('.np-lb-crop')) b.setAttribute('aria-current', String(b.dataset.key === r.key));
      el.lastElementChild.replaceWith(crop(led, x, phone, pick));
    };
    UI.add(el, phone && state.open ? null : list(led, x, pick), phone && !state.open ? null : crop(led, x, phone, pick));
    return el;
  }
  const opened = () => state.open;
  function close() {
    state.open = false;
  }
  root.LRFLookBackPage = { has, page, opened, close };
})(window);
