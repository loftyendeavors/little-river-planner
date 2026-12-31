/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* "Sold" (#347): the side of the Forecast that sets what sold last year beside what this year's plan has to sell. The figures are js/soldlast.js's.
 * A row to a crop: last year over the plan, which fills with what has sold so far. A crop opens its months and who bought it.
 *
 * Two things are saved here, each one step with its Undo: a crop left out of the comparison, and a file of last year's invoices (js/salesfile.js).
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, P = root.LRFParts, F = root.LRFForecast, Sold = root.LRFSoldLast, File = root.LRFSalesFile;
  const { h, num, MONTHS } = UI, WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'], ROOM = 1.22, MOST = 4 * 1024 * 1024;
  const LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const state = { crop: '', month: -1, all: false, open: false };   // the crop and the month on screen; all: the crops near last year are listed too; open: on a phone, a crop is open
  const own = () => (App.state.ready && App.state.plan.lrfNext) || {}, books = () => App.feature('restaurants') && !App.friendsFarm() && !App.isSample();
  /** Whether the side stands: once there are sales to show, and before that on the farm that keeps its invoices in the books. */
  const has = () => App.state.ready && (books() || root.LRFSales.live(own().sales).length > 0);

  // ── words ──
  const money = v => `$${num(Math.round(v))}`, signed = v => `${v < 0 ? '−' : '+'}${money(Math.abs(v))}`, nameOf = r => UI.cropName(r.name);
  const count = (n, one) => `${num(n)} ${n === 1 ? one : `${one}s`}`, and = list => (list.length > 1 ? `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}` : list[0] || '');

  // ── the list ──
  const photo = (r, size) => h('span.np-sl-photo', root.LRFThumbs.el({ cropId: r.cropId, color: r.color, label: r.name, size, cls: 'fill' }));
  const width = share => ({ style: { width: `${Math.max(0, Math.min(100, 100 * share))}%` } });
  /** How much of the plan has sold. With nothing planned, all that sold stands past the plan. */
  const filled = (sold, plan) => (plan > 0 ? Math.min(1, sold / plan) : sold > 0 ? 1 : 0);
  function list(led, x, pick, again) {
    const top = Math.max(1, ...led.on.map(r => Math.max(r.P, r.L))), n = led.up.length, more = led.up.reduce((s, r) => s + r.more, 0);
    const line = (r, ...inside) => h('button.np-sl-crop', { type: 'button', 'aria-current': String(r === x), dataset: { hook: 'sl-crop', key: r.cropId }, onclick: () => pick(r),
      'aria-label': `${nameOf(r)}: ${money(r.L)} sold last year, ${money(r.P)} planned${led.now ? `, ${money(r.S)} sold so far` : ''}` }, photo(r, 52), h('b', { 'data-own': true }, nameOf(r)), inside);
    function turn() {
      state.all = !state.all;
      again();
    }
    const row = r => line(r, h('span.np-sl-duo', r.L > 0 ? h('i.np-sl-last', width(r.L / top)) : null, r.P > 0 || r.S > 0 ? h('i.np-sl-plan', width(Math.max(r.P, r.P ? 0 : r.S) / top), h('u', width(filled(r.S, r.P)))) : null), h('span.np-sl-more', signed(r.more)));
    const part = (words, rows, how = row) => (rows.length ? [h('h3', words), h('div', rows.map(how))] : null);
    const sum = (kind, v, words) => h('li', h('i', { class: `np-sl-${kind}` }), h('b', money(v)), h('span', words));
    return h('section.np-sl-list', { 'aria-label': 'Every crop' },
      h('h2.np-sl-ans', { 'data-own': true }, n ? `${WORDS[n] || num(n)} ${n > 1 ? 'crops have' : 'crop has'} to sell ${money(Math.round(more / 100) * 100)} more than last year.` : 'No crop that sold last year has to sell much more.'),
      h('ul.np-sl-sums', sum('last', led.sums.last, `sold in ${led.before}`), sum('plan', led.sums.plan, `planned for ${led.year}`), led.now ? sum('sold', led.sums.sold, 'sold so far') : null),
      n ? P.key(App.feature('restaurants') ? `Send kitchens ${n > 1 ? `these ${(WORDS[n] || num(n)).toLowerCase()}` : 'this one'}` : `Send a list of ${n > 1 ? `these ${(WORDS[n] || num(n)).toLowerCase()}` : 'this one'}`, () => root.LRFHarvestView.shareCrops(led.up.map(r => r.cropId)), { look: 'go', hook: 'sl-send' }) : null,
      part('More than you sold', led.up), part('Less than you sold', led.down), part(`Not sold in ${led.before}`, led.fresh), state.all ? part(`Within ${money(Sold.NEAR)} of last year`, led.same) : null,
      led.same.length ? P.key(state.all ? 'Show fewer' : `Show ${num(led.same.length)} more, within ${money(Sold.NEAR)}`, turn, { hook: 'sl-all' }) : null,
      part('Not compared', led.out, r => line(r, h('span.np-sl-mut', `${money(r.P)} planned`))),
      led.other.worth >= 1 ? h('p.np-sl-mut', `${money(led.other.worth)} more was sold in ${led.before} under names with no crop of their own, such as ${and(led.other.names.slice(0, 2).map(w => `“${w}”`))}. No crop above holds it.`) : null,
      led.other.now >= 1 ? h('p.np-sl-mut', `${money(led.other.now)} of what has sold so far has no crop of its own either, and is in no sum above.`) : null);
  }

  // ── one crop ──
  const STEPS = [10, 25, 50, 100, 200, 250, 500, 1000, 2000, 2500, 5000, 10000];
  /** The months that hold anything of a crop, in a row, and never fewer than six, so that a short season keeps the width of a bar. */
  function monthsOf(r) {
    const any = r.plan.map((v, m) => (v + r.last[m] + r.sold[m] >= 1 ? m : -1)).filter(m => m >= 0);
    let a = any.length ? any[0] : 4, b = any.length ? any[any.length - 1] : 9;
    for (let turn = 0; b - a < 5; turn++) {
      if (turn % 2 ? a > 0 : b >= 11) a--;
      else b++;
    }
    return Array.from({ length: b - a + 1 }, (_, i) => a + i);
  }
  function answer(r, led) {
    const name = nameOf(r), gaps = Sold.gaps(r), two = gaps.slice(0, 2).filter(g => g[1] * r.more > 0).map(g => g[0]).sort((a, b) => a - b), share = r.more ? (gaps[0][1] + gaps[1][1]) / r.more : 0;
    if (r.apart) return [`${name}: not compared with last year.`, `Its ${led.before} sales count in no figure at the left.`];
    if (!r.L) return [`${name}: none sold in ${led.before}, ${money(r.P)} to sell.`, r.P > 0 ? `The first is due in ${LONG[r.plan.findIndex(v => v >= 1)]}.` : 'Nothing is planned.'];
    if (Math.abs(r.more) <= Sold.NEAR) return [`${name}: about what you sold last year.`, `${money(r.L)} sold in ${led.before}, ${money(r.P)} planned for ${led.year}.`];
    if (!r.P) return [`${name}: ${money(r.L)} sold last year, and none planned.`, `Most sold in ${LONG[r.last.indexOf(Math.max(...r.last))]}.`];
    return [r.more > 0 ? `${name}: ${money(r.more)} more to sell than last year.` : `${name}: ${money(-r.more)} less planned than you sold.`,
      share >= 0.5 ? `${share >= 0.995 ? 'All' : 'Most'} of ${r.more > 0 ? 'the extra' : 'the drop'} is in ${and(two.map(m => LONG[m]))}.` : `The biggest gap is in ${LONG[gaps[0][0]]}.`];
  }
  /** A crop's months. alone: last year's by themselves, where there is no plan to set them against. */
  function chart(r, led, alone) {
    const months = monthsOf(r), beside = !r.apart && r.L > 0, today = App.today(), past = m => `${led.year}-${String(m + 1).padStart(2, '0')}` < today.slice(0, 7);
    const high = Math.max(10, ...months.map(m => Math.max(r.plan[m], r.plan[m] ? 0 : r.sold[m], beside ? r.last[m] : 0))) * (alone ? 1.3 : ROOM), step = STEPS.find(s => high / s <= 5) || high / 4, scale = [];
    for (let v = step; v < high * 0.97; v += step) scale.push(v);
    const tall = v => ({ style: { height: `${100 * v / high}%` } }), foot = v => ({ style: { bottom: `${100 * v / high}%` } });
    if (!months.includes(state.month)) state.month = months.includes(Sold.gaps(r)[0][0]) ? Sold.gaps(r)[0][0] : months[0];
    function says(m) {
      if (alone) return money(r.last[m]);
      const sold = led.now && r.sold[m] >= 1, first = sold ? `${money(r.sold[m])} sold` : `${money(r.plan[m])} planned`;
      return `${first}, ${beside && (!sold || past(m)) ? `${money(r.last[m])} last year` : sold ? `${money(r.plan[m])} planned` : ''}`.replace(/, $/, '');
    }
    function press(m) {
      state.month = m;
      place();
    }
    const pin = h('p.np-sl-pin', { 'aria-hidden': 'true' });
    const bars = months.map(m => h('button.np-sl-month', { type: 'button', 'aria-pressed': String(m === state.month), 'aria-label': `${LONG[m]}: ${beside ? `${money(r.last[m])} last year` : ''}${alone ? '' : `${beside ? ', ' : ''}${money(r.plan[m])} planned`}${led.now ? `, ${money(r.sold[m])} sold` : ''}`, dataset: { hook: 'sl-month', month: m }, onclick: () => press(m) },
      h('span', beside ? h('i.np-sl-last', tall(r.last[m])) : null, alone ? null : h('i.np-sl-plan', tall(r.plan[m] || r.sold[m]), h('u', tall(high * filled(r.sold[m], r.plan[m]))))), h('b', months.length > 9 ? [h('span', MONTHS[m]), h('small', LONG[m][0])] : MONTHS[m])));
    const field = h('div.np-sl-field', h('div.np-sl-steps', scale.map(v => h('hr', foot(v)))), h('div.np-sl-months', bars), pin);
    function place() {
      if (!field.isConnected || !months.includes(state.month)) return;   // another crop is on screen, with its own month
      for (const [i, b] of bars.entries()) b.setAttribute('aria-pressed', String(months[i] === state.month));
      const on = bars[months.indexOf(state.month)].getBoundingClientRect(), f = field.getBoundingClientRect();
      pin.replaceChildren(h('span', LONG[state.month]), ` ${says(state.month)}`);
      const half = pin.offsetWidth / 2;
      pin.style.left = `${Math.min(f.width - half - 4, Math.max(half + 4, on.left - f.left + on.width / 2))}px`;   // where it is wider than the bars it runs over the scale, never off the card
    }
    new ResizeObserver(place).observe(field);   // its first word comes once the bars stand on the page
    return h('div.np-sl-bars', h('div.np-sl-scale', { 'aria-hidden': 'true' }, scale.map(v => h('span', foot(v), v >= 1000 ? `$${num(v / 1000, 1)}k` : `$${v}`))), field);
  }
  function who(r, led) {
    if (!r.who.length) return h('p.np-sl-mut', led.now ? 'No kitchen has bought it yet.' : `No kitchen bought it in ${led.before}.`);
    const cell = (v, none) => h('td', v >= 0.5 ? money(v) : h('span.np-sl-mut', none)), was = r.L > 0;
    return h('table.np-sl-who', h('tr', h('th', 'Who bought it'), was ? h('th', String(led.before)) : null, led.now ? h('th', `${led.year} so far`) : null),
      r.who.map(b => h('tr', h('td', { 'data-own': !!b.name }, b.name || 'No name in the books'), was ? cell(b.last, 'None') : null, led.now ? cell(b.now, 'None yet') : null)));
  }
  /** Leave a crop's sales of last year out of the comparison, or take them in again. */
  function leave(r, led) {
    const was = own().saleApart || {}, after = Sold.setApart(own(), led.before, r.cropId, r.apart ? '' : App.today()), name = nameOf(r);
    const label = r.apart ? `${name} compared with ${led.before} again` : `${name} not compared with ${led.before}`;
    if (App.commit(label, [{ kind: 'own', key: 'saleApart', before: was, after }], { unchecked: true })) UI.toast(`${label}.`, { label: 'Undo', run: App.undo });
  }
  function crop(r, led) {
    const [says, why] = answer(r, led);
    return h('section.np-sl-one', { 'aria-label': nameOf(r), dataset: { hook: 'sl-one' } }, h('div.np-sl-top', photo(r, 168), h('div', h('h2.np-sl-ans', { 'data-own': true }, says), h('p.np-sl-mut', why))), chart(r, led), who(r, led),
      r.L > 0 ? h('div.np-sl-keys', P.key(r.apart ? 'Compare with last year' : 'Don’t compare with last year', () => leave(r, led), { hook: 'sl-leave' })) : null);
  }

  // ── a file of last year's invoices ──
  /** Asks for the file, says what is in it, and takes it in as one step. The plan as it stood is kept first. */
  function bringIn() {
    const pick = h('input', { type: 'file', accept: '.json,application/json', hidden: true, dataset: { hook: 'sl-file' }, onchange: async () => {
      const file = pick.files[0];
      pick.remove();
      if (!file) return;
      try {
        if (file.size > MOST) throw Error('This file is too large to be a year of sales.');
        await take(File.check(await file.text().then(JSON.parse).catch(() => null)));
      } catch (error) {
        App.refuse(error.message);
      }
    } });
    document.body.append(pick);
    pick.click();
  }
  async function take(file) {
    const before = App.state.plan.settings.year - 1;   // Sold and every reader of the season's sales go by the plan's own year
    if (file.year !== before) throw Error(`This file holds the sales of ${file.year}, and this plan is set beside ${before}. Nothing was read.`);
    const read = () => File.bring(own(), file, { today: App.today() }), got = read();
    if (got.same) return UI.toast(`The sales of ${got.year} are in the plan already. Nothing was added.`);
    const news = [got.added ? `${count(got.added, 'sale')} added` : '', got.changed ? `${count(got.changed, 'sale')} put right` : '', got.removed ? `${count(got.removed, 'sale')} taken out` : ''].filter(Boolean).join(', ') || 'only names change';
    state.month = got.months.indexOf(Math.max(...got.months));
    const ok = await UI.confirm({ title: `${money(got.worth)} sold in ${got.year}`, confirmLabel: 'Bring it in',
      body: `${count(got.invoices, 'invoice')}${got.added === got.lines ? '' : `: ${news}`}. Nothing in your plan changes.`,
      detail: h('div.np-sl-told', chart(whole([], got.months), { year: got.year, now: false }, true)) });
    state.month = -1;   // the page's own charts open on their own month
    if (!ok) return false;
    if (!(await App.snapshot(`Before the sales of ${got.year}`, { quiet: true }))) return App.refuse('The plan as it is now could not be kept first, so nothing was brought in.');
    const { after } = read(), was = own();   // read again: another device's changes may have come in meanwhile
    const label = `Sales of ${got.year} brought in`;
    if (!App.commit(label, Object.keys(after).filter(key => after[key] !== was[key]).map(key => ({ kind: 'own', key, before: was[key] || (Array.isArray(after[key]) ? [] : {}), after: after[key] })), { unchecked: true })) return false;
    UI.toast(`${label}: ${money(got.worth)}.`, { label: 'Undo', run: App.undo });
    return true;
  }
  /** The months of many crops as one, for a chart of the whole farm. */
  function whole(rows, last = new Array(12).fill(0)) {
    const by = key => last.map((_, m) => rows.reduce((n, r) => n + r[key][m], 0)), sum = list => list.reduce((n, v) => n + v, 0), plan = by('plan'), sold = by('sold');
    return { plan, last, sold, P: sum(plan), L: sum(last), S: sum(sold), apart: false };
  }
  /** Before last year is in: what the plan has to sell, month by month, and the key that sets last year beside it. */
  function early(led) {
    const all = whole(led.rows);
    return h('section.np-sl-early', { dataset: { hook: 'sl-early' } }, h('div', h('h2.np-sl-ans', `${money(all.P)} planned for ${led.year}`), books() ? h('p.np-sl-mut', `See it beside what you sold in ${led.before}.`) : null),
      books() ? P.key('Bring in last year’s sales', bringIn, { look: 'go', hook: 'sl-bring', big: true }) : null, all.P >= 1 ? chart(all, led) : null);
  }

  /** The page under the Forecast's head. again: draws the Forecast's page anew, which on a phone turns from the list to a crop and back. */
  function page(model, entries, phone, again) {
    const led = Sold.read(model, App.state.engine, own());
    if (!led.any) return early(led);   // no sale of last year is known, which is not none sold
    let x = led.rows.find(r => r.cropId === state.crop) || led.up[0] || led.down[0] || led.fresh[0] || led.same[0] || led.out[0];
    if (!x) return early(led);
    state.crop = x.cropId;   // the crop on screen stays there when it is left out, or when the figures change
    const el = h('div.np-sl', { dataset: { hook: 'sold' } });
    const pick = r => {
      Object.assign(state, { crop: r.cropId, month: -1, open: true });
      if (phone) {
        again();
        document.getElementById('harvestView').scrollTop = 0;
        root.scrollTo(0, 0);
        return;
      }
      x = r;
      for (const b of el.querySelectorAll('.np-sl-crop')) b.setAttribute('aria-current', String(b.dataset.key === r.cropId));
      el.lastElementChild.replaceWith(crop(x, led));
    };
    UI.add(el, phone && state.open ? null : list(led, x, pick, again), phone && !state.open ? null : crop(x, led));
    return el;
  }
  const opened = () => state.open;
  function close() {
    state.open = false;
  }
  root.LRFSoldPage = { has, page, opened, close, bringIn, books };
})(window);
