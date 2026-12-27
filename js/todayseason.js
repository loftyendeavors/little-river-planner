/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* What the season asks for on Today (#1299): the zones that go too dry by Sunday, the crops that run out and the bed that fills their weeks, and
 * the revenue the plan brings in. Every figure is its own page's: Water's This week (js/waterweekview.js), the Forecast's (js/weekstofill.js,
 * js/harvestview.js) and Crops' prices. Each card is drawn only when it is shown, because a hill takes longer than a line of words.
 * A card: { id, name, needs, title, note, icon, open, wide, el, small }. wide: it takes two columns where there are two. small(): for one column.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, E = root.LRFEngine, F = root.LRFForecast, P = root.LRFParts, Fill = root.LRFWeeksToFill;
  const { h, num, day } = UI;
  const SOON = 14, KEYS = 4;   // days: a last day to sow that is near. The most crops named in the head
  const LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const phone = () => document.body.classList.contains('phone');
  const monthName = d => (innerWidth < 1400 ? UI.MONTHS : LONG)[d.getMonth()];   // in full where the cards are wide enough for it
  const long = d => `${monthName(d)} ${d.getDate()}`;
  /** Two days as words: "August 2 to September 12", or "August 2 to 31". */
  const reach = (a, b, say = long) => `${say(a)} to ${a.getMonth() === b.getMonth() ? b.getDate() : say(b)}`;
  const plural = (n, one, many = one + 's') => `${num(n)} ${n === 1 ? one : many}`;
  const foot = (lead, note, ...keys) => h('footer', h('p', lead ? h('b', lead) : null, note ? h('small', note) : null), keys);
  function keyOf(words, press, look) {
    const key = P.key(words, press, look);
    key.dataset.hook = look.hook;
    return key;
  }
  /** A round step that puts two or three lines under the highest figure. */
  function stepOf(top) {
    const rough = top / 2.2, ten = 10 ** Math.floor(Math.log10(Math.max(1, rough)));
    return ([5, 2, 1].find(n => n * ten <= rough) || 1) * ten;
  }
  const lines = (top, words) => [1, 2, 3, 4].map(n => n * stepOf(top)).filter(v => v <= top).map(v => [v, words(v)]);
  /** Every other month, for the pale bands behind a chart from day a to day b. */
  const shades = months => months.filter((_, i) => i % 2).map(c => [c.i0, c.i1 + 1]);

  /** How tall a chart may stand in a card of a height, beside what else the card holds. */
  const tallIn = (high, rest, least) => Math.max(least, Math.min(260, (high || root.LRFTodayFarm.heightIn(2)) - rest - (innerHeight < 1000 ? 0 : 28)));   // a card has less round its words on a laptop (css/page-today.css)

  // ── the crops that run out ──
  let chosen = null;   // the crop whose weeks are drawn, by its row
  /** Is nothing picked yet this year? Then the page is for planning, and what runs out leads it. Live trays are cut all winter and are no sign of it. */
  function before(now) {
    const m = Fill.model(), season = F.season(m, m.rows.filter(r => r.group !== 'micro'));
    return !!season && now < E.d2s(m.date(season.i0));
  }
  /** The weeks of a crop that are drawn, a week over at both ends: { weeks: [{ start, i0, i1, n, more, none }], from, to }. more: what the bed on offer adds. */
  function weeksOf(m, gap, gaps, offer) {
    const all = F.periods(m, 'week').map(c => ({ ...c, n: F.sum(gap.row.days, c.i0, c.i1) - F.sum(gap.row.carried, c.i0, c.i1) })), gives = new Map(offer ? Fill.gives({ ...gap, offer }).map(c => [c.i0, c.n]) : []);
    for (const c of all) Object.assign(c, { more: gives.get(c.i0) || 0, none: !(c.n > 0.05) && gaps.some(g => c.start >= g.from && c.start <= g.to) });
    const on = all.map((c, i) => (c.n > 0.05 || c.more > 0.05 ? i : -1)).filter(i => i >= 0), weeks = all.slice(Math.max(0, on[0] - 1), on.at(-1) + 2);
    return { weeks, from: weeks[0].i0, to: weeks.at(-1).i1 + 1 };
  }
  /** The hills of a crop, one garden on another, so the whole is the week's picking: the sheets back to front. */
  function hillsOf(m, row, weeks) {
    const by = new Map();
    for (const x of row.plantings) {
      const garden = App.seenEngine().bedOf(x.p.bedId)?.gardenId || '', mine = by.get(garden) || weeks.map(() => 0);
      weeks.forEach((c, k) => {
        for (let i = Math.max(c.i0, x.lo); i <= Math.min(c.i1, x.lo + x.avail.length - 1); i++) mine[k] += (x.avail[i - x.lo] || 0) - (x.carry[i - x.lo] || 0);
      });
      by.set(garden, mine);
    }
    const sum = weeks.map(() => 0);
    return [...by.values()].map(mine => mine.map((n, k) => (sum[k] += n))).reverse().map(total => ({ points: weeks.map((c, k) => [mid(c), Math.max(0, total[k])]) }));
  }
  const mid = c => (c.i0 + c.i1 + 1) / 2;
  function runoutChart(gap, gaps, offer, small, high) {
    const m = Fill.model(), { row } = gap, { weeks, from, to } = weeksOf(m, gap, gaps, offer), unit = F.unitWord(2, row.unit, row.group), said = n => num(n, n > 0 && n < 1 ? 1 : 0), first = m.index(gap.from), last = m.index(gap.to), out = (first + last + 1) / 2;
    const hills = hillsOf(m, row, weeks), top = Math.max(...weeks.map(c => c.n + c.more)), sheets = [...(offer ? [{ outline: true, points: weeks.map(c => [mid(c), c.n + c.more]) }] : []), ...hills], back = offer ? 1 : 0, months = F.periods(m, 'month', from, to - 1);
    const best = list => list.reduce((a, c) => (c.n > (a ? a.n : 0) ? c : a), null), peaks = small ? [best(weeks.filter(c => c.i0 < first)), best(weeks.filter(c => c.i0 > last))].filter(Boolean) : [];
    const at = c => (Math.max(from, c.i0) + Math.min(to, c.i1 + 1)) / 2;   // the middle of what is drawn of a month
    const bed = offer ? App.bedLabel(offer.bed).replace(' · ', ' ') : '', inMonth = c => F.sum(row.days, c.i0, c.i1) - F.sum(row.carried, c.i0, c.i1), lookOf = (c, n) => (n > 0.05 ? 'strong' : c.i1 >= first && c.i0 <= last ? 'needs' : 'quiet');
    const adds = offer ? weeks.reduce((n, c) => n + c.more, 0) : 0, named = months.filter(c => Math.min(to, c.i1) - Math.max(from, c.i0) > 9);   // a few days of a month have no room for its name
    const chart = P.land({ label: `${UI.cropName(row.name)} a week: none ${reach(gap.from, gap.to)}`, from, to, tall: small ? 124 : tallIn(high, 228, 88), shade: shades(months), sheets, light: [{ x: out, kind: 'none' }], scale: [...(small ? [] : [[0, '0']]), ...lines(top, v => `${num(v)}${row.unit === 'lb' ? ' lb' : ''}`)],
      pins: [{ x: out, sheet: back, name: small ? 'None' : 'None for', figure: plural(gap.weeks, 'week'), look: 'needs' }, ...peaks.map(c => ({ x: mid(c), sheet: back, figure: `${said(c.n)} ${unit}` }))],
      over: small ? null : named.map(c => [Math.max(from, c.i0), named.length > 8 ? UI.MONTHS[c.start.getMonth()] : monthName(c.start)]), places: small ? named.map(c => [at(c), UI.MONTHS[c.start.getMonth()]]) : weeks.map(c => [mid(c), c.start.getDate()]),
      rows: small ? [{ name: unit, cells: named.map(c => [at(c), said(inMonth(c)), lookOf(c, inMonth(c))]) }]
        : [{ name: [UI.cropName(row.name), unit].filter(Boolean).join(', '), cells: weeks.map(c => (c.n > 0.05 ? [mid(c), said(c.n), 'strong'] : c.none ? [mid(c), '0', 'needs'] : null)).filter(Boolean), total: `${num(row.total - row.carriedTotal)} ${unit}` },
          ...(offer ? [{ sheet: 0, name: bed, bars: barOf(m, offer, from, weeks.find(c => c.more > 0.05)?.i0 - 3), cells: weeks.filter(c => c.more > 0.05).map(c => [mid(c), said(c.more)]), total: `+${num(adds)} ${unit}` }] : [])] });
    return small && offer ? [chart, h('p.np-adds', h('i'), `${bed} adds `, h('b', `${said(adds)} ${unit}`))] : chart;
  }
  /** From the day it is sown to just before the first week it is picked, as far as that lies on the chart. */
  function barOf(m, offer, from, to) {
    const start = Math.max(from, m.index(offer.sow)), days = to - start;
    return days > 27 ? [{ from: start, to, words: days > 62 ? `sown ${day(offer.sow)}, growing` : 'growing', quiet: true }] : [];
  }
  function footOf(gap, offer, busy, small, more) {
    const crop = UI.cropName(gap.row.name).toLowerCase(), go = keyOf(`Plan ${crop}`, () => Fill.plan(gap), { hook: 'runout-plan', look: 'go', big: phone() });
    if (!offer) return foot(busy ? 'Looking for an open bed that fits' : small ? '' : 'No open bed fills these weeks', busy ? '' : gap.why, go);
    const variety = App.state.engine.variety(offer.varietyId), today = E.d2s(offer.sow) <= App.today(), bed = App.bedLabel(offer.bed).replace(' · ', ' '), filled = Fill.gives({ ...gap, offer }).filter(c => c.start >= gap.from && c.start <= gap.to), whole = filled.length >= gap.weeks;
    return foot(`Sow ${variety ? variety.name : crop}${variety && !small ? ` ${crop}` : ''} ${offer.nursery ? 'in trays for' : 'in'} ${bed} ${today ? 'today' : `by ${small ? day(offer.sow) : long(offer.sow)}`}`,
      small && more ? `${plural(more, 'more crop runs', 'more crops run')} out` : `Picked ${reach(offer.firstPick, offer.lastPick, small ? day : long)}${whole ? '' : `, ${num(filled.length)} of the ${num(gap.weeks)} weeks`}`, go);
  }
  const waiting = new Map();   // the cards on the page that still wait for their bed, and what draws each again
  /** The beds are known: each card that waited is drawn where it stands. The jobs beside it are left alone, because one may be under the grower's finger. */
  function bedsKnown() {
    const cards = [...waiting].filter(([el]) => el.isConnected);
    waiting.clear();
    for (const [el, make] of cards) {
      const next = make();
      if (next) el.replaceWith(next);
      else el.remove();
    }
    root.LRFToday.asks();
  }
  /** The crops with three weeks or more of none still to come, the first day to sow leading, and the crop pressed with its weeks. */
  function runout(now, high) {
    const { rows, work } = Fill.now(bedsKnown);
    if (!rows.size) return null;
    const list = [...rows.values()].map(gaps => gaps[0]), order = Fill.bySowing(rows);
    list.sort((a, b) => order(a.row, b.row));
    const offerOf = g => g.offer || (work ? g.was : null), first = list[0], offer = offerOf(first), titleOf = (gap, say) => `No ${UI.cropName(gap.row.name).toLowerCase()} ${reach(gap.from, gap.to, say)}`;
    const make = small => {
      const gap = (!small && list.find(g => g.row.key === chosen)) || first, gaps = rows.get(gap.row.key), many = list.length > 1, named = list.slice(0, KEYS);
      if (!named.includes(gap)) named.splice(-1, 1, gap);
      const keys = small || !many ? null : [h('div.np-crop-keys', { role: 'group', 'aria-label': 'Crops that run out' }, named.map((g, i) => {
        const key = keyOf([UI.cropName(g.row.name), h('span', i ? num(g.weeks) : plural(g.weeks, 'week'))], () => {
          chosen = g.row.key;
          root.LRFSowView.render();
        }, { hook: 'runout-crop', on: g === gap, label: `${UI.cropName(g.row.name)}, ${plural(g.weeks, 'week')} with none` });
        key.dataset.key = `runout-${g.row.key}`;
        return key;
      })), list.length > named.length ? P.key(`All ${num(list.length)}`, () => App.setView('harvest'), { look: 'quiet', label: 'Every crop that runs out, on the Forecast' }) : null];
      const title = many && !small && before(now) ? `${num(list.length)} crops run out in ${App.planYear()}` : titleOf(gap, small ? day : long);
      const el = h('section.np-card.np-rest-card.np-runout', { 'aria-label': 'Running out', 'data-small': small, dataset: { hook: 'today-runout', crop: gap.row.cropId } }, h('header', h('h3', title), keys || (small ? null : h('span', 'Running out'))), h('div', runoutChart(gap, gaps, offerOf(gap), small, high)), footOf(gap, offerOf(gap), !!work, small, list.length - 1));
      if (work) {
        waiting.set(el, () => {
          const known = runout(now, high);
          return known && (small ? known.small() : known.el);
        });
      }
      return el;
    };
    return { id: 'runout', name: 'Running out', needs: !!offer && offer.sow <= E.addDays(E.s2d(now), SOON), title: titleOf(first, day), note: offer ? `Sow by ${day(offer.sow)}` : '', icon: 'season', open: () => App.setView('harvest'), wide: true, small: () => make(true), get el() {
      return make(false);
    } };
  }

  // ── the season's revenue ──
  const TONES = { produce: 'veg', micro: 'micro', flower: 'flower' };
  const money = n => `$${num(n)}`, short = v => `$${root.LRFHarvestView.tight(money(v), v)}`;
  function revenue(high) {
    const m = Fill.model(), season = m.rows.reduce((n, r) => n + r.worth, 0), s = F.season(m);
    if (!s || season < 1) return null;
    const { all, unsure } = root.LRFHarvestView.pricesOf(m), count = rows => new Set(rows.map(r => r.cropId)).size, prices = count(all), open = count(unsure), title = `${money(season)} projected`;
    return { id: 'revenue', name: 'Revenue', needs: false, title, note: open ? `${plural(open, 'price')} to confirm` : 'Every price is confirmed', icon: 'harvest', open: () => (open ? root.LRFCropView.ask() : App.setView('harvest')), get el() {
      return draw();
    }, small: () => draw(true) };
    function draw(few) {
      const months = F.periods(m, 'month', s.i0, s.i1), from = months[0].i0, to = months.at(-1).i1 + 1, weeks = F.periods(m, 'week', from, to - 1), worth = (rows, c) => rows.reduce((n, r) => n + F.sum(r.value, c.i0, c.i1), 0);
      const kinds = F.GROUPS.map(([g, name]) => ({ g, name, rows: m.rows.filter(r => r.group === g) })).map(k => ({ ...k, worth: k.rows.reduce((n, r) => n + r.worth, 0) })).filter(k => k.worth >= 1);
      const total = weeks.map(() => 0), sheets = kinds.map(k => ({ tone: TONES[k.g], points: weeks.map((c, i) => [mid(c), (total[i] += worth(k.rows, c))]) })).reverse(), top = Math.max(...total), best = weeks[total.indexOf(top)];
      return h('section.np-card.np-rest-card.np-revenue', { 'aria-label': 'Revenue', dataset: { hook: 'today-revenue' } }, h('header', h('h3', title), h('span', 'Revenue a week')),
        h('div', P.land({ label: `${title}. The fullest week begins ${long(best.start)}`, from, to, tall: few ? 88 : tallIn(high, 200, 96), shade: shades(months), sheets, scale: lines(top, short), pins: [{ x: mid(best), name: day(best.start), figure: short(top), look: 'strong' }],
          places: months.map(c => [mid(c), UI.MONTHS[c.start.getMonth()]]), rows: [{ cells: months.map(c => [c, worth(m.rows, c)]).map(([c, n]) => [mid(c), n >= 1 ? short(n) : '', 'strong']) }] }),
        h('p.np-kinds', kinds.map(k => h('span', h('i', { 'data-tone': TONES[k.g] }), k.name, h('b', short(k.worth)))))),
        open ? foot(open < prices ? `${num(open)} of ${plural(prices, 'price')} to confirm` : `${plural(prices, 'price')} to confirm`, open < prices ? `${plural(prices - open, 'is', 'are')} confirmed` : '', P.key('Check prices', () => root.LRFCropView.ask())) : foot('Every price is confirmed', '', P.key('Open the forecast', () => App.setView('harvest'))));
    }
  }

  // ── the water ──
  /** The zones that go too dry by Sunday, the driest by day, and a yes to the extra run they need. The yes is kept in the plan; nothing here reaches a clock. */
  function zones(high) {
    const w = root.LRFWaterView.forToday();
    if (!w) return null;
    const { extra } = w, title = w.dry ? `${plural(w.dry, 'zone')} too dry by Sunday` : 'No zone goes too dry by Sunday', needs = !!extra || (w.dry > 0 && w.week > 0);
    const run = extra ? `${num(extra.minutes)} min more ${extra.on === 'today' ? 'today' : `on ${extra.on}`}` : w.week ? 'This week isn’t approved yet' : '', open = () => w.open();
    const draw = few => h('section.np-card.np-rest-card.np-zones', { 'aria-label': 'Water', dataset: { hook: 'today-zones' } }, h('header', h('h3', title), h('span', 'Water')), h('div', h('p.np-mut', w.zones > 1 ? `${w.name}, the driest` : w.name), w.chart(few ? 104 : tallIn(high, 208, 96))),
      extra ? foot(run, extra.count > 1 ? `${extra.spread} in ${extra.count === w.dry ? `all ${num(extra.count)}` : plural(extra.count, 'zone')}, set by hand` : 'Set by hand', keyOf('Leave', w.leave, { hook: 'today-water-leave', look: 'quiet', shut: w.shut }), keyOf('Approve', w.approve, { hook: 'today-water-approve', look: 'go', shut: w.shut }))
        : foot(run, w.week ? `${plural(w.week, 'zone')} to approve` : `${plural(w.zones, 'zone')} checked`, P.key('Open Water', open)));
    return { id: 'zones', name: 'Water', needs, title, note: run, icon: 'drop', open, get el() {
      return draw();
    }, small: () => draw(true) };
  }

  /** The cards with something to say. high: the height one has, in points; none given, half the page. */
  const list = (now, high) => [runout(now, high), zones(high), revenue(high)].filter(Boolean);
  root.LRFTodaySeason = { list, before };
})(window);
