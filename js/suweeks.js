/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* The harvest of one crop week by week, for Successions on the Map (js/mapsuccession.js): what the plan gives already, what the plantings
 * in hand would add, the weeks with none, and more than is wanted. The figures are the Forecast's own; this file adds them up and draws them.
 *
 *   LRFSuWeeks.read(eng, { cropId, unit, thing, mine, gone })   mine: [{ p, r }] not in the plan; gone: plantings of the plan left out of it
 *   LRFSuWeeks.chart(list, x, { want, marks, … })                the weeks as hills, one a planting, with every week's figure and the beds that feed it under them
 *   LRFSuWeeks.chips(list)                                       what its two greens stand for
 *   LRFSuWeeks.squares(list, a, z, blocks), .months(list, a, z)   a crop's season as one line of squares, and the months over it
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, E = root.LRFEngine, F = root.LRFForecast, S = root.LRFSuccession, Parts = root.LRFParts;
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
  /**
   * Every week of the plan's year: what the plan gives (have), what is in hand (own), and whether it is one of three or more running with none.
   * feeds: each planting behind those weeks, the ones in hand first, then by their first day: { id, bed, own, i0, i1: the days it gives, weeks: how much in each }.
   */
  function read(eng, { cropId, unit, thing = '', mine = [], gone = [] }) {
    const all = model(), ask = { cropId, unit, thing }, row = all.rows.find(r => same(r, ask)) || null, out = new Set(gone.map(q => q.p.id));
    const own = mine.length ? alone(eng, mine, App.planYear()).rows.find(r => same(r, ask)) || null : null;
    const empty = row && row.total > TINY ? S.emptyWeeks(eng, all, row) : [], weeks = F.periods(all, 'week');
    const feed = (q, isOwn) => ({ id: q.p.id, bed: q.p.bedId, own: isOwn, i0: q.i0, i1: q.i1, weeks: weeks.map(w => F.share(q, w.i0, w.i1)) });
    const by = (a, b) => a.i0 - b.i0 || a.i1 - b.i1, sum = (list, i) => list.reduce((n, q) => n + q.weeks[i], 0);
    const added = (own ? own.plantings : []).map(q => feed(q, true)).sort(by), stays = (row ? row.plantings : []).filter(q => !out.has(q.p.id)).map(q => feed(q, false)).sort(by);
    const list = weeks.map((w, i) => ({ i, i0: w.i0, i1: w.i1, from: w.start, to: w.end, have: sum(stays, i), own: sum(added, i), none: empty.some(g => w.start <= g.to && w.end >= g.from) }));
    for (const w of list) {
      w.all = w.have + w.own;
      w.filled = w.none && w.own > TINY;
    }
    return { list, row, own, unit, feeds: [...added, ...stays], keeps: [row, own].some(r => r && r.keeps > 0), group: F.groupOf(eng.crop(cropId), unit, groups()), at: d => list.findIndex(w => w.from <= d && E.addDays(w.from, 6) >= d) };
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

  const heavy = (w, want) => want > 0 && w.all > want * 2 + TINY;
  /** What the greens of the hills stand for; beside the card's answer. */
  function chips(list, { filled = true } = {}) {
    const n = filled ? list.filter(w => w.filled).length : 0, chip = (tone, words) => h('span', h('i', { dataset: { tone } }), words);
    return h('div.np-su-chips', n ? chip('new', `${num(n)} empty week${n === 1 ? '' : 's'} filled`) : null, list.some(w => w.have > TINY) ? chip('plan', 'In the plan') : null);
  }

  const HILLS = { own: 5, plan: 4 };   // more hills than this are too thin to tell apart, so neighbors in time share one
  const shared = (feeds, most) => {
    const size = Math.ceil(feeds.length / most) || 1, out = [];
    for (let i = 0; i < feeds.length; i += size) out.push(feeds.slice(i, i + size));
    return out;
  };
  /** The heights on the scale, each at least 18 px from the next. With an amount wanted they are that and its multiples. */
  function heights(want, most, high, tall, x) {
    const clear = v => v / high * tall >= 18, base = F.counted(x.unit) ? 1 : 0.1, steps = want > 0 ? [1, 2, 3, 4, 5, 10, 20, 50].map(k => k * want) : [1, 10, 100, 1000, 10000].flatMap(ten => [1, 2, 5].map(k => k * ten * base));
    const step = steps.find(v => clear(v) && most / v < 5) || most, out = want > 0 ? [want] : [];
    for (let v = step; v <= most + TINY; v += step) if (v !== want && (!want || clear(v - want))) out.push(v);
    return out.map(v => [v, `${F.amount(v, x.unit, x.group)}${v === want && !Parts.onPhone() ? ' wanted' : ''}`]);
  }

  /**
   * The beds behind the weeks as bars, on `most` lines or fewer. Beds side by side that give on nearly the same days share a bar; where that is still
   * too many lines, bars that overlap in one garden are joined, and then any that overlap. What is in hand is never joined to what the plan has.
   */
  function bedLines(feeds, most, place) {
    const open = (list, tie) => {
      const out = [];
      for (const f of list) {
        const had = out.find(o => o.own === f.own && tie(o, f));
        if (had) Object.assign(had, { i0: Math.min(had.i0, f.i0), i1: Math.max(had.i1, f.i1), beds: [...had.beds, ...f.beds.filter(b => !had.beds.includes(b))] });
        else out.push({ ...f });
      }
      return out;
    };
    const garden = o => place(o.beds[0]).garden, one = (a, b) => garden(a) === garden(b), near = (a, b) => Math.abs(a.i0 - b.i0) <= 3 && Math.abs(a.i1 - b.i1) <= 3, over = (a, b) => a.i0 <= b.i1 && b.i0 <= a.i1;
    const lay = bars => {
      const lines = [];
      for (const b of bars) {
        const free = lines.find(l => l.every(o => !over(o, b)));
        if (free) free.push(b);
        else lines.push([b]);
      }
      return lines;
    };
    const alone = feeds.map(f => ({ own: f.own, i0: f.i0, i1: f.i1, beds: [f.bed] })), byDay = alone.slice().sort((a, b) => a.i0 - b.i0);
    const ways = [() => open(alone, (a, b) => one(a, b) && near(a, b)), () => open(byDay, (a, b) => !a.own && one(a, b) && (near(a, b) || over(a, b))), () => open(byDay, (a, b) => !a.own && over(a, b)), () => open(byDay, over)];
    let lines = [];
    for (const way of ways) {
      lines = lay(way().sort((a, b) => b.own - a.own || a.i0 - b.i0));
      if (lines.length <= most) break;
    }
    return lines;
  }
  /** What a bar says, in the longest words that fit it: "Pool Garden 4, 5, 6", "beds 4, 5, 6", "3 beds". */
  function bedWords(beds, wide, place) {
    const at = beds.map(place), gardens = new Set(at.map(p => p.garden)), numbers = at.every(p => p.number) ? at.map(p => p.number).sort((a, b) => String(a).localeCompare(String(b), 'en', { numeric: true })).join(', ') : '';
    const ways = [beds.length === 1 ? at[0].name : gardens.size === 1 && numbers ? `${at[0].garden} ${numbers}` : '', gardens.size === 1 && numbers ? `bed${beds.length === 1 ? '' : 's'} ${numbers}` : '', beds.length > 1 && gardens.size === 1 ? `${at[0].garden}, ${num(beds.length)} beds` : '', beds.length > 1 ? `${num(beds.length)} beds` : ''].filter(Boolean);
    return ways.find(w => w.length * LETTER + 16 <= wide) || '';   // cut short, "6 beds" would read as an amount
  }
  const LETTER = 7, ROW = 22;   // the width of a letter in a bar, on the average; the height of a row (css/parts.css)

  /**
   * The weeks as hills, one a planting: dark green in hand, in front, light green the rest of the plan behind them. Under them each week's figure,
   * what of it is in hand, and the beds it comes from. A week with more than twice what is wanted is marked, and so is one that still has none.
   * want: the amount wanted a week, 0 for none.  marks: [{ n, id, week }], a number on the hill of its sowing.  was: each week as it is before the change, by its number.
   * mine: the name of the row of what is in hand.  adds: that row is added to the plan.  place: a bed's { garden, number, name }.
   * size: { tall: the hills' height, or high: that of the hills and their rows together, wide: px a week, labels: a date on every which week, lines: of beds, plain: the hills alone }
   */
  function chart(list, x, { want = 0, marks = [], was = null, mine = 'New', adds = true, place, size }) {
    const { wide, labels, lines, plain } = size, n = list.length, phone = Parts.onPhone(), before = was && list.map(w => was.get(w.i) || 0), moved = before && list.some((w, k) => Math.abs(before[k] - w.all) > TINY);
    const most = Math.max(...list.map((w, k) => Math.max(w.all, moved ? before[k] : 0)), want * 1.05, TINY), added = list.some(w => w.own > TINY);
    const inView = x.feeds.filter(f => list.some(w => f.weeks[w.i] > TINY)), beds = lines ? bedLines(inView, lines, place) : [];
    const tall = size.tall || Math.max(60, Math.min(300, size.high - 6 - ROW * (2 + (moved || added ? 1 : 0) + beds.length))), high = most * tall / (tall - (plain ? 4 : Math.min(40, tall * 0.3)));   // free over the fullest week, for its mark
    const stack = [...shared(inView.filter(f => f.own), HILLS.own), ...shared(inView.filter(f => !f.own), HILLS.plan)];
    let under = list.map(() => 0);
    const hills = stack.map(feeds => {
      under = under.map((v, k) => v + feeds.reduce((t, f) => t + f.weeks[list[k].i], 0));
      return { feeds, tone: feeds[0].own ? 'new' : 'plan', points: under.map((v, k) => [k, v]) };
    }).reverse();
    if (!hills.length) hills.push({ feeds: [], tone: 'plan', points: list.map((w, k) => [k, 0]) });
    const wasAt = moved ? 0 : -1, sheets = [...(moved ? [{ feeds: [], tone: 'was', points: before.map((v, k) => [k, v]) }] : []), ...hills], top = sheets.length - hills.length;
    const months = [];
    for (const [k, w] of list.entries()) {
      const m = w.from.getMonth(), last = months[months.length - 1];
      if (last && last.m === m) last.z = k + 0.5;
      else months.push({ m, a: k - 0.5, z: k + 0.5 });
    }
    const picture = { label: `${amount(list.reduce((t, w) => t + w.all, 0), x)} in these weeks, ${amount(list.reduce((t, w) => t + w.own, 0), x)} of it ${adds ? 'new' : mine.toLowerCase()}`, from: -0.5, to: n - 0.5, high, tall, sheets, shade: months.filter(q => q.m % 2 === 0).map(q => [q.a, q.z]), line: want ? { at: want } : null };
    if (plain) return Parts.land(picture);

    const fullest = values => values.reduce((a, v, k) => (v > values[a] ? k : a), 0), peak = fullest(list.map(w => w.all)), much = heavy(list[peak], want), open = list.map((w, k) => (w.none && !(w.all > TINY) ? k : -1)).filter(k => k >= 0);
    const pins = marks.map(m => ({ x: list.findIndex(w => w.i === m.week), sheet: sheets.findIndex(q => q.feeds.some(f => f.id === m.id)), figure: num(m.n) })).filter(p => p.x >= 0 && p.sheet >= 0);
    if (much) pins.push({ x: peak, sheet: top, name: 'Too much', figure: amount(list[peak].all, x), look: 'needs' });
    const eased = moved && Math.max(...before) > list[peak].all * 1.05 ? fullest(before.map((v, k) => v - list[k].all)) : -1;   // the week that is relieved the most
    if (eased >= 0) pins.push({ x: eased, sheet: wasAt, name: 'Was', figure: amount(before[eased], x) });
    const light = [...(much ? [{ x: peak, kind: 'hot' }] : []), ...(open.length ? [{ x: (open[0] + open[open.length - 1]) / 2, kind: 'none' }] : [])];

    // whole figures where a week gives ten or more; a last pound of one keeps its tenth, except on a phone, which has no room for it
    const tenths = v => list[peak].all < 10 || (v < 1 && !phone), figure = v => num(F.sendShown(v, x.unit), v < 10 && tenths(v) ? 1 : 0);
    const figures = [...list.map(w => figure(w.all)), ...(adds && !phone ? list.map(w => `+${figure(w.own)}`) : [])], every = Math.max(...figures.map(f => f.length)) * (LETTER + 1.5) + 4 > wide ? labels : 1;
    const row = (name, values, more) => ({ name, cells: values.map(([words, look], k) => (k % every === 0 ? [k, words, look] : null)).filter(Boolean), ...more });
    // a row's total stands only where every week of it is in sight: beside some of them it would read as the season's
    const total = (pick, sign = '') => (x.list.every(w => pick(w) <= TINY || list.includes(w)) ? sign + amount(list.reduce((t, w) => t + pick(w), 0), x) : ''), unit = F.unitWord(2, x.unit, x.group), day0 = list[0].i0 - (list[0].from.getDay() + 6) % 7, at = d => Math.min(n - 0.5, Math.max(-0.5, (d - day0) / 7 - 0.5));
    const rows = [row(phone ? '' : `${x.keeps ? 'To sell' : 'Picked'}${unit ? `, ${unit}` : ''}`, list.map(w => [figure(w.all), heavy(w, want) || (w.none && !(w.all > TINY)) ? 'needs' : w.all > TINY ? 'strong' : 'quiet']), phone ? {} : { total: total(w => w.all) })];
    if (!phone) {
      if (moved) rows.push(row('Was', before.map(v => [figure(v), 'quiet']), { sheet: wasAt }));
      else if (added) rows.push(row(mine, list.map(w => [w.own > TINY ? `${adds ? '+' : ''}${figure(w.own)}` : '']), { sheet: sheets.length - 1, total: total(w => w.own, adds ? '+' : '') }));
      rows.push(...beds.map((line, i) => ({ name: i ? '' : 'From beds', rule: !i, bars: line.map(b => ({ from: at(b.i0), to: at(b.i1 + 1), words: bedWords(b.beds, (at(b.i1 + 1) - at(b.i0)) * wide, place), quiet: !b.own })) })));
    }
    let month = -1;
    const places = list.map((w, k) => {
      if (k % labels) return null;
      const fresh = w.from.getMonth() !== month || labels > 1;
      month = w.from.getMonth();
      return [k, fresh ? day(w.from) : num(w.from.getDate())];
    }).filter(Boolean);
    return Parts.land({ ...picture, scale: heights(want, most, high, tall, x), pins, light, places, rows });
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
      if (starts && (left < 0 || left >= 3 || (i !== a && z - i >= 1))) out.push(h('span', { style: { gridColumn: `${i - a + 1} / span ${Math.min(4, z - i + 1)}` } }, MONTH[Parts.onPhone() ? 'short' : 'long'].format(list[i].from)));
    }
    return h('div.np-su-months', { style: { '--weeks': z - a + 1 } }, out);
  }

  root.LRFSuWeeks = { read, chart, chips, around, last, squares, months, amount, figure };
})(window);
