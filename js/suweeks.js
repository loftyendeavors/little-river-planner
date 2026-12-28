/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* The harvest of one crop week by week, for Successions on the Map (js/mapsuccession.js): what the plan gives already, what the plantings
 * in hand would add, the weeks with none, and more than is wanted. The figures are the Forecast's own; this file adds them up and draws them.
 *
 *   LRFSuWeeks.read(eng, { cropId, unit, thing, mine, gone })   mine: [{ p, r }] not in the plan; gone: plantings of the plan left out of it
 *   LRFSuWeeks.chart(weeks, { n, want, marks, too })            the bars, n of them; marks: one numbered disc a sowing
 *   LRFSuWeeks.squares(list, a, z, blocks), .months(list, a, z)   a crop's season as one line of squares, and the months over it
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, E = root.LRFEngine, F = root.LRFForecast, S = root.LRFSuccession;
  const { h, day, num } = UI, TINY = 1e-6;
  const MONTH = { long: new Intl.DateTimeFormat('en-US', { month: 'long' }), short: new Intl.DateTimeFormat('en-US', { month: 'short' }) };
  const model = () => root.LRFWeeksToFill.model();
  const groups = () => (App.state.plan.lrfNext || {}).groups;
  const same = (a, b) => a.cropId === b.cropId && a.unit === b.unit && (a.thing || '') === (b.thing || '');

  /** The forecast of these plantings and no others. */
  function alone(eng, list, year, soldOnly = false) {
    const of = new Map(list.map(x => [x.p, x.r])), only = { ...eng, plan: { ...eng.plan, plantings: list.map(x => x.p) }, calc: q => of.get(q) || eng.calc(q) };
    const sold = F.build(only, { year, use: 'commercial' });
    return soldOnly || sold.rows.some(r => r.total > TINY) ? sold : F.build(only, { year });   // in a bed for the grower's own table nothing is sold, and it is still picked
  }
  /** Every week of the plan's year: what the plan gives (have), what is in hand (own), and whether it is one of three or more running with none. */
  function read(eng, { cropId, unit, thing = '', mine = [], gone = [] }) {
    const all = model(), ask = { cropId, unit, thing }, row = all.rows.find(r => same(r, ask)) || null, sum = (r, w) => (r ? F.sum(r.days, w.i0, w.i1) : 0);
    const own = mine.length ? alone(eng, mine, App.planYear()).rows.find(r => same(r, ask)) || null : null, less = gone.length ? alone(eng, gone, App.planYear(), true).rows.find(r => same(r, ask)) || null : null;
    const empty = row && row.total > TINY ? S.emptyWeeks(eng, all, row) : [];
    const list = F.periods(all, 'week').map((w, i) => ({ i, from: w.start, to: w.end, have: Math.max(0, sum(row, w) - sum(less, w)), own: sum(own, w), none: empty.some(g => w.start <= g.to && w.end >= g.from) }));
    for (const w of list) {
      w.all = w.have + w.own;
      w.filled = w.none && w.own > TINY;
    }
    return { list, row, own, unit, group: F.groupOf(eng.crop(cropId), unit, groups()), at: d => list.findIndex(w => w.from <= d && E.addDays(w.from, 6) >= d) };
  }
  const amount = (n, x) => F.amount(F.sendShown(n, x.unit), x.unit, x.group);
  const figure = (n, x) => num(F.sendShown(n, x.unit), n < 10 ? 1 : 0);
  /** The week a day falls in; the year's last one for a day after it. */
  const last = (x, d) => (d > x.list[x.list.length - 1].from ? Math.max(x.at(d), x.list.length - 1) : x.at(d));
  /** The weeks to show, n of them: those that are picked, with what stands round them. */
  function around(x, n, from, to) {
    const a = Math.max(0, x.at(from)), z = Math.max(a, last(x, to)), spare = Math.max(0, n - (z - a + 1)), start = Math.max(0, Math.min(x.list.length - n, a - Math.min(3, Math.floor(spare / 2))));
    return x.list.slice(start, start + n);
  }

  /**
   * One bar a week. Dark green is in hand, light green the rest of the plan; peach stands for more than twice what is wanted, with its
   * figure; salmon for a week that still has none. want: the amount wanted a week, 0 for none. marks: [{ n, week, late, on }].
   */
  function chart(list, x, { want = 0, marks = [], too = null, filled = true, was = null, labels = 1 } = {}) {
    const heavy = w => want > 0 && w.all > want * 2 + TINY, most = Math.max(...list.map(w => Math.max(w.all, was ? was.get(w.i) || 0 : 0)), want * 1.05, TINY), pct = v => `${(v / most * 100).toFixed(2)}%`;
    const season = list.map((w, k) => (w.all > TINY || w.none ? k : -1)).filter(k => k >= 0), first = season[0], last = season[season.length - 1];
    const col = (w, k) => {
      const full = w.all > TINY, held = heavy(w) ? want : Infinity, have = Math.min(w.have, held), own = Math.min(w.own, Math.max(0, held - have)), over = w.all - have - own, mine = marks.filter(m => m.week === w.i), before = was && was.get(w.i);
      const says = `Week of ${day(w.from)}: ${full ? amount(w.all, x) : 'none'}${w.own > TINY && w.have > TINY ? `, ${amount(w.own, x)} of it from these` : ''}`;
      return h('div', { title: says, dataset: { none: w.none && !full ? '' : 'no', out: !full && !w.none && (k < first || k > last || first == null) ? '' : 'no' } },
        before > TINY && Math.abs(before - w.all) > TINY ? h('i.np-su-was', { style: { height: pct(before) } }) : null,
        full ? h('span.np-su-bar', { style: { height: pct(w.all) } }, [['over', over], ['own', own], ['have', have]].filter(([, v]) => v > TINY).map(([part, v]) => h('i', { dataset: { part }, style: { flexGrow: String(v / w.all) } })))
          : h('i.np-su-nil', w.none ? { style: { height: want ? pct(want) : '24%' } } : null),
        heavy(w) ? h('b', { style: { bottom: pct(w.all) } }, figure(w.all, x)) : null,
        mine.length ? h('span.np-su-marks', { dataset: { low: w.own / most < 0.24 ? '' : 'no' } }, mine.map(m => h('i.np-su-disc', { dataset: { on: m.on === false ? 'no' : '' } }, num(m.n)))) : null);
    };
    let month = -1;
    const words = list.map((w, k) => {
      const shows = k % labels === 0, fresh = w.from.getMonth() !== month || labels > 1;
      if (shows) month = w.from.getMonth();
      return h('small', shows ? (fresh ? day(w.from) : num(w.from.getDate())) : '');
    });
    const done = list.map((w, k) => (w.filled ? k : -1)).filter(k => k >= 0), run = done.length ? [done[0], done[done.length - 1]] : null, peach = list.map((w, k) => (heavy(w) ? k : -1)).filter(k => k >= 0);
    const right = peach.length && list.length - 1 - peach[peach.length - 1] >= 3, over = run ? Math.max(want, ...list.slice(run[0], run[1] + 1).filter(w => !heavy(w)).map(w => w.all)) : 0;
    return h('div.np-su-chart', { role: 'img', 'aria-label': `${amount(list.reduce((n, w) => n + w.own, 0), x)} picked in these weeks${done.length ? `, ${done.length} empty weeks filled` : ''}`, style: { '--weeks': list.length }, dataset: { want: want ? '' : 'no' } },
      want ? h('p.np-su-want', { style: { '--at': (want / most).toFixed(4) } }, h('b', F.amount(want, x.unit, x.group)), h('small', 'wanted')) : null,
      h('div.np-su-plot', list.map(col), want ? h('i.np-su-line', { style: { bottom: pct(want) } }) : null,
        filled && run ? h('b.np-su-filled', { style: { left: `${run[0] / list.length * 100}%`, width: `${(run[1] - run[0] + 1) / list.length * 100}%`, bottom: pct(over) } }, `${num(done.length)} empty week${done.length === 1 ? '' : 's'} filled`) : null,
        too && right ? h('p.np-su-too', { style: { left: `${(peach[peach.length - 1] + 1) / list.length * 100}%` } }, h('b', 'Too much'), h('small', too)) : null),
      h('div.np-su-days', words));
  }

  /** A crop's season as one line of squares, from week a to week z: pale where it gives some, deeper where it gives most. blocks: [{ from, to, words }] stand over weeks with none. */
  function squares(list, a, z, blocks = []) {
    const most = Math.max(...list.slice(a, z + 1).map(w => w.all), TINY), out = [];
    for (let i = a; i <= z; i++) {
      const block = blocks.find(b => b.a <= i && b.z >= i), at = i - a + 1;
      if (block) {
        out.push(h('span.np-su-gap', { style: { gridColumn: `${at} / span ${Math.min(z, block.z) - i + 1}` } }, block.words));
        i = block.z;
      } else if (list[i].all > TINY) out.push(h('i', { style: { gridColumn: String(at) }, dataset: { most: list[i].all > most * 0.6 ? '' : 'no', own: list[i].own > TINY ? '' : 'no' } }));
    }
    return h('div.np-su-squares', { style: { '--weeks': z - a + 1 } }, out);
  }
  /** The months over the squares, each over the first of its weeks. One that has no room before the next is left out. */
  function months(list, a, z) {
    const out = [];
    for (let i = a; i <= z; i++) {
      const m = list[i].from.getMonth(), starts = i === a || m !== list[i - 1].from.getMonth(), left = [...Array(4)].findIndex((_, k) => !list[i + k] || list[i + k].from.getMonth() !== m || i + k > z);
      if (starts && (left < 0 || left >= 3 || (i !== a && z - i >= 1))) out.push(h('span', { style: { gridColumn: `${i - a + 1} / span ${Math.min(4, z - i + 1)}` } }, MONTH[root.LRFParts.onPhone() ? 'short' : 'long'].format(list[i].from)));
    }
    return h('div.np-su-months', { style: { '--weeks': z - a + 1 } }, out);
  }

  /** What stands behind the weeks with more than twice what is wanted: "3 beds in Pool Garden, sown Jul 12". '' when it can't be said in a line. */
  function whyTooMuch(eng, x, weeks, cropId, want) {
    const heavy = weeks.filter(w => want > 0 && w.all > want * 2 + TINY && w.have > want);
    if (!heavy.length) return '';
    const from = heavy[0].from, to = heavy[heavy.length - 1].to, beds = eng.plan.plantings.filter(p => p.cropId === cropId).map(p => ({ p, r: eng.calc(p) })).filter(({ r }) => r && r.harvestDays > 0 && r.first <= to && r.last >= from);
    if (!beds.length) return '';
    const sown = beds.map(({ r }) => r.sow || r.field).sort((a, b) => a - b), gardens = new Set(beds.map(({ r }) => (r.g || {}).name)), places = new Set(beds.map(({ r }) => r.b.id)).size, noun = beds.every(({ r }) => eng.spaceKind(r.b) === 'bed') ? 'bed' : 'place', many = `${num(places)} ${noun}${places === 1 ? '' : 's'}${gardens.size === 1 ? ` in ${[...gardens][0]}` : ''}`;
    return `${many}, sown ${+sown[0] === +sown[sown.length - 1] ? day(sown[0]) : `${day(sown[0])} to ${day(sown[sown.length - 1])}`}`;
  }

  root.LRFSuWeeks = { read, chart, around, last, squares, months, whyTooMuch, amount, figure };
})(window);
