/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* The Nursery's Benches (#1301): the season as hills first, then the benches under them as they stand on a day. A tray pressed says its
 * crop, the day it was sown and the day it moves out; the day is slid along the season and the benches fill and empty with it.
 * The counts are the engine's (benchDay) and the season's (LRFBench.figures). Which bench a tray stands on is not recorded: the benches of
 * a kind are filled in the order of the list (LRFNursery.floor), and the page says so.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, E = root.LRFEngine, N = root.LRFNursery, P = root.LRFParts, T = root.LRFTrays;
  const { h, s, num, clear, day } = UI;
  const FULL = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const STANDS = { live: ['live tray', 'live trays'], tray: ['tray', 'trays'], rockwool: ['sheet', 'sheets'], pot: ['tray of pots', 'trays of pots'], crate: ['crate', 'crates'] };
  const ROOM = { heated: 'under heat', unheated: 'without heat', outside: 'outside' };
  // What lies over a tray's color, as cells across and down it: the plastic between plugs, a sheet round its seedlings, a tray round its pots.
  const MARKS = { tray: [3, 6, 0.1], rockwool: [3, 6, 0.27], pot: [2, 4, 0.4] };
  const DAY = 864e5, SOON = 7;   // days: a tray that moves out within them is said first
  const phone = () => document.body.classList.contains('phone');
  const d = iso => E.s2d(iso), iso = date => E.d2s(date);
  const plural = (n, one, many = one + 's') => `${num(n)} ${n === 1 ? one : many}`;
  const long = date => `${MONTH[date.getMonth()]} ${date.getDate()}`;
  const between = (a, b) => Math.round((b - a) / DAY);
  const cropName = crop => (crop ? T.short(crop.name) : 'A crop no longer in the library');

  // what is open beside the benches: { crop, lot }, a crop's key and the sowing of it that was pressed; and the kind of bench the season shows
  let open = null, kind = 'heated', watch = null;

  // ── a day on the benches ──
  const colors = new WeakMap();
  /** Every crop keeps one of the trays' twelve colors through the season, given in the order they are first sown. */
  function colorOf(eng, cropId) {
    if (!colors.has(eng)) {
      const at = new Map();
      for (const it of eng.benchItems().slice().sort((a, b) => a.from - b.from)) if (!at.has(it.p.cropId)) at.set(it.p.cropId, `var(--np-fruit-${at.size % 12 + 1})`);
      colors.set(eng, at);
    }
    return colors.get(eng).get(cropId) || 'var(--np-fruit-1)';
  }
  /** The crops on a day, each with its sowings by the day they move out: { key, stand, crop, cropId, n, lots: [{ id, from, to, n, on: { heated … }, members }] }. */
  function cropsOn(eng, row) {
    const crops = new Map();
    for (const item of row.items) {
      const key = `${item.kind}|${item.p.cropId}`, sowing = item.r.sowing, shared = (item.kind === 'tray' || item.kind === 'rockwool') && sowing && sowing.trayGroup;
      const one = crops.get(key) || { key, stand: item.kind, cropId: item.p.cropId, crop: eng.crop(item.p.cropId), color: colorOf(eng, item.p.cropId), n: 0, lots: new Map() };
      const from = item.r.sow || item.r.field, to = item.release;
      // one sowing can go out to several beds on several days: each day is a line of its own
      const id = [(shared && shared.id) || (sowing && sowing.batchId) || item.p.id, from ? iso(from) : '', to ? iso(to) : ''].join('|');
      const lot = one.lots.get(id) || { id, from, to, n: 0, on: { heated: 0, unheated: 0, outside: 0 }, members: [] };
      for (const k of N.KIND_IDS) {
        lot.on[k] += item.space[k];
        lot.n += item.space[k];
        one.n += item.space[k];
      }
      lot.members.push(item);
      one.lots.set(id, lot);
      crops.set(key, one);
    }
    for (const one of crops.values()) one.lots = [...one.lots.values()].sort((a, b) => a.to - b.to || a.from - b.from);
    return crops;
  }
  /** An outside bench has its own season in the year. */
  function openOn(sp, date) {
    const part = v => (/^\d{2}-\d{2}$/.test(String(v || '')) ? String(v) : v && E.validDate(d(v)) ? String(v).slice(5) : '');
    const md = iso(date).slice(5), from = part(sp && sp.from), to = part(sp && sp.to);
    return from && to && from > to ? (md >= from || md <= to) : (!from || md >= from) && (!to || md <= to);
  }
  function dayOn(date) {
    const eng = App.seenEngine(), row = eng.benchDay(date, true), crops = cropsOn(eng, row);
    const spaces = new Map(((App.state.plan.nursery && App.state.plan.nursery.spaces) || []).filter(Boolean).map(sp => [sp.id, sp]));
    const list = eng.benchList().map(b => (b.active && b.kind === 'outside' && !openOn(spaces.get(b.id), date) ? { ...b, active: false, closed: true } : b));
    const loads = Object.fromEntries(N.KIND_IDS.map(k => [k, [...crops.values()].map(c => ({ stand: c.stand, key: c.key, n: c.lots.reduce((n, l) => n + l.on[k], 0) })).filter(x => x.n > 1e-9)]));
    const set = N.floor(list, row.pools, loads);
    // a crop's whole trays on a kind of bench, dealt to its sowings by their share, the first to move out first
    for (const k of N.KIND_IDS) {
      const count = new Map(), given = new Map();
      for (const b of set.benches) if (b.kind === k) for (const [, n, key] of b.parts) count.set(key, (count.get(key) || 0) + n);
      for (const b of set.benches) if (b.kind === k) b.trays = b.parts.flatMap(([stand, n, key]) => Array.from({ length: n }, () => {
        const crop = crops.get(key), i = given.get(key) || 0, all = crop.lots.reduce((sum, l) => sum + l.on[k], 0);
        given.set(key, i + 1);
        let left = (i + 0.5) / count.get(key) * all;
        const lot = crop.lots.find(l => (left -= l.on[k]) < 0) || crop.lots.at(-1);
        return { stand, crop, lot };
      }));
    }
    return { eng, date, row, crops, set, used: N.KIND_IDS.reduce((n, k) => n + set.kinds[k].used, 0), cap: N.KIND_IDS.reduce((n, k) => n + set.kinds[k].cap, 0),
      // counted bench by bench kind: room outside is no room for a tray that needs heat
      short: N.KIND_IDS.reduce((n, k) => n + Math.max(0, set.kinds[k].over), 0) };
  }

  // ── the benches, drawn from above ──
  function marks() {
    const defs = s('defs');
    for (const [stand, [nx, ny, part]] of Object.entries(MARKS)) for (const turned of [false, true]) {
      const w = 1 / (turned ? ny : nx), y = 1 / (turned ? nx : ny), rx = w * part, ry = y * part, cell = `M0 0H${w}V${y}H0Z`;
      const path = stand === 'tray' ? `${cell}M${rx} ${ry}H${w - rx}V${y - ry}H${rx}Z` : `${cell}M${w / 2 - rx} ${y / 2}a${rx} ${ry} 0 1 0 ${rx * 2} 0a${rx} ${ry} 0 1 0 ${-rx * 2} 0Z`;
      defs.append(s('pattern', { id: `np-bp-${stand}-${turned ? 'w' : 't'}`, 'data-stand': stand, width: w, height: y, patternUnits: 'objectBoundingBox', patternContentUnits: 'objectBoundingBox' }, s('path', { 'fill-rule': 'evenodd', d: path })));
    }
    return s('svg.np-bp-defs', { width: 0, height: 0, 'aria-hidden': 'true' }, defs);
  }
  function trayDrawing(box, tray, turned) {
    const rim = Math.min(box.width, box.height) * 0.09, inner = { x: box.x + rim, y: box.y + rim, width: box.width - rim * 2, height: box.height - rim * 2, rx: rim * 0.6 };
    return s('g.np-bp-tray', { 'data-stand': tray.stand, 'data-crop': tray.crop.key, 'data-lot': tray.lot.id, style: { '--np-bp-tone': tray.crop.color } },
      s('rect', { class: 'np-bp-rim', ...box, rx: rim * 1.8 }), s('rect', { class: 'np-bp-in', ...inner }), MARKS[tray.stand] ? s('rect', { ...inner, fill: `url(#np-bp-${tray.stand}-${turned ? 'w' : 't'})` }) : null);
  }
  /** A bench as its trays lie on it (LRFNursery.benchGrid), in feet; one out of use, or that holds nothing, at its own size. */
  function sizeOf(b) {
    const grid = N.benchGrid(b.w, b.l, b.cap);
    if (!b.active || !grid.across) return { grid: null, gap: 0, long: b.l, wide: b.w };
    const gap = Math.min(grid.sw, grid.sl) * 0.08;
    return { grid, gap, long: grid.along * grid.sl - gap * 2, wide: grid.across * grid.sw - gap * 2 };
  }
  function benchEl(b) {
    const { grid, gap, long: l, wide } = sizeOf(b), pic = s('svg', { viewBox: `0 0 ${l} ${wide}`, 'aria-hidden': 'true' });
    for (let i = 0; grid && i < b.cap; i++) {
      const box = { x: Math.floor(i / grid.across) * grid.sl, y: i % grid.across * grid.sw, width: grid.sl - gap * 2, height: grid.sw - gap * 2 }, tray = b.trays[i];
      pic.append(tray ? trayDrawing(box, tray, grid.sl > grid.sw) : s('rect', { class: 'np-bp-place', ...box, rx: gap * 1.6 }));
    }
    const said = b.active ? `${num(b.used)} of ${num(b.cap)}` : b.closed ? 'closed on this day' : 'out of use';
    const names = [...new Set(b.trays.map(t => t.crop))].map(c => `${cropName(c.crop)} ${num(b.trays.filter(t => t.crop === c).length)}`);
    // on a phone a tray is too small for a finger: the whole bench is the key, and its crops open under its row
    return h(phone() ? 'button.np-bp-bench' : 'figure.np-bp-bench', { type: phone() ? 'button' : null, dataset: { bench: b.id }, 'data-off': !b.active, 'aria-label': `${b.name}, ${said}${names.length ? `: ${names.join(', ')}` : ''}` },
      h(phone() ? 'span.np-bp-name' : 'figcaption.np-bp-name', h('b', b.name), h('span', said)), h('div', { style: { '--np-long': l } }, pic));
  }
  /** One house's benches of a kind. With nothing on them that day it is one line: its name, and the room free. */
  function houseEl(name, k, list, several) {
    const used = list.reduce((n, b) => n + b.used, 0), cap = list.reduce((n, b) => n + (b.active ? b.cap : 0), 0);
    return h('section.np-bp-house', { dataset: { pool: k }, 'data-empty': !used }, h('header', h('h3', { 'data-own': !!name }, name || N.kindName(k)), name && several ? h('small', ROOM[k]) : null, h('span', used ? `${num(used)} of ${num(cap)}` : `all ${num(cap)} free`)),
      used ? h('div.np-bp-benches', list.map(benchEl)) : null);
  }
  function floorsEl(m) {
    const shown = N.KIND_IDS.filter(k => m.set.benches.some(b => b.kind === k) || m.set.kinds[k].used > 0), out = [];
    for (const k of shown) {
      const houses = new Map();
      for (const b of m.set.benches) if (b.kind === k) houses.set(b.area || '', [...(houses.get(b.area || '') || []), b]);
      for (const [name, list] of houses) out.push(houseEl(name, k, list, shown.length > 1));
      const over = m.set.kinds[k].over;
      if (over > 0) out.push(h('p.np-bp-over', `${plural(over, 'tray')} ${over === 1 ? 'has' : 'have'} no room ${ROOM[k]}`));
    }
    if (m.row.hardenIn > 0.05) out.push(h('p.np-bp-note', `${plural(Math.round(m.row.hardenIn) || 1, 'tray')} hardening off stay under heat: no room outside.`));
    return h('div.np-bp-floors', { id: 'bnFloor' }, out);
  }
  /** One scale for every bench, in pixels a foot, so a long bench reads as long: as large as it goes without another row. */
  function fit(host) {
    if (watch) watch.disconnect();
    const lay = () => {
      const rows = [...host.querySelectorAll('.np-bp-benches')];
      if (!rows.length) return;
      const wide = rows[0].clientWidth, gap = 12, pad = phone() ? 16 : 24, longs = rows.map(row => [...row.querySelectorAll('.np-bp-bench > div')].map(el => Number(el.style.getPropertyValue('--np-long')))), most = Math.max(...longs.flat());
      const rowsAt = foot => longs.reduce((n, list) => {
        let left = 0;
        for (const l of list) {
          const w = l * foot + pad;
          if (w > left) {
            n++;
            left = wide;
          }
          left -= w + gap;
        }
        return n;
      }, 0);
      // as many to a row as leaves the longest bench 15 pixels a foot, four at the most and two on a phone
      let across = phone() ? 2 : 4;
      while (!phone() && across > 2 && (wide - gap * (across - 1)) / across - pad < most * 15) across--;
      let foot = ((wide - gap * (across - 1)) / across - pad - 1) / most;
      if (!phone()) for (const rowsNow = rowsAt(foot); foot < 40 && (foot + 0.25) * most + pad < wide && rowsAt(foot + 0.25) <= rowsNow;) foot += 0.25;
      host.style.setProperty('--np-foot', `${foot}px`);
    };
    watch = new ResizeObserver(lay);
    watch.observe(host);
    lay();
  }

  // ── beside the benches: what stands there, or the crop that was pressed ──
  const outWords = lots => {
    const [a, b] = [lots[0].to, lots.at(-1).to];
    return +a === +b ? `Out ${day(a)}` : `Out ${day(a)} to ${day(b)}`;
  };
  const tile = (eng, crop, big) => P.tile({ varietyId: crop.lots[0].members[0].p.varietyId || undefined, cropId: crop.cropId, color: crop.color, label: cropName(crop.crop) }, big);
  const nameOf = c => `${cropName(c.crop)}${c.stand === 'tray' ? '' : c.stand === 'live' ? ' live trays' : c.stand === 'rockwool' ? ' sheets' : c.stand === 'pot' ? ' pots' : ' crates'}`;
  const whole = n => Math.max(1, Math.round(n));
  /** The crops on one bench, each with the sowings that stand on it. */
  function cropsAt(bench) {
    const out = new Map();
    for (const { crop, lot } of bench.trays) {
      const one = out.get(crop.key) || { ...crop, n: 0, lots: [] };
      one.n++;
      if (!one.lots.includes(lot)) one.lots.push(lot);
      out.set(crop.key, one);
    }
    return out;
  }
  function listEl(m, pick, bench) {
    const all = [...(bench ? cropsAt(bench) : m.crops).values()].filter(c => c.n > 1e-9).sort((a, b) => a.lots[0].to - b.lots[0].to || b.n - a.n), soon = c => between(m.date, c.lots[0].to) <= SOON;
    const rows = list => list.map(c => h('button.np-bp-row', { type: 'button', dataset: { crop: c.key, hook: 'bench-crop' }, onclick: () => pick(c.key, null) },
      h('i', { style: { background: c.color } }), tile(m.eng, c), h('span', h('b', nameOf(c)), h('small', outWords(c.lots))), h('b.np-num', num(whole(c.n)))));
    const first = all.filter(soon), rest = all.filter(c => !soon(c));
    return [h('header', h('h3', { 'data-own': !!bench }, bench ? bench.name : all.length ? 'On the benches' : 'Nothing on the benches'), all.length ? h('span', plural(all.length, 'crop')) : null),
      h('div.np-bp-scroll', first.length ? [h('h4', 'Moving out this week'), rows(first)] : null, rest.length ? [first.length ? h('h4', 'Staying longer') : null, rows(rest)] : null)];
  }
  function lotEl(m, crop, lot, first) {
    const { eng, date } = m, all = Math.max(1, between(lot.from, lot.to)), gone = Math.min(all, Math.max(0, between(lot.from, date))), left = between(date, lot.to);
    const names = [...new Set(lot.members.map(x => (eng.variety(x.p.varietyId) || {}).name).filter(Boolean))], beds = [...new Map(lot.members.map(x => [x.p.bedId, x])).values()];
    const labels = beds.map(x => (x.r.b ? App.bedLabel(x.r.b) : '')).filter(Boolean), gardens = [...new Set(labels.map(x => x.split(' · ')[0]))];
    const places = labels.length < 2 ? labels.map(UI.bedSaid) : gardens.length === 1 ? [`${num(labels.length)} places in ${gardens[0]}`] : gardens;
    const n = whole(lot.n);
    return h('section.np-bp-lot', { dataset: { lot: lot.id }, 'data-first': !!first }, h('header', h('b', names.join(', ') || cropName(crop.crop)), h('span', plural(n, ...STANDS[crop.stand]))),
      h('div.np-bp-way', { role: 'img', 'aria-label': `Day ${num(gone)} of ${num(all)} on the benches` }, h('i', { style: { width: `${gone / all * 100}%`, background: crop.color } }), h('u', { style: { left: `${gone / all * 100}%` } })),
      h('dl', h('div', h('dt', lot.from > date ? 'To sow' : 'Sown'), h('dd', day(lot.from))), h('div', h('dt', 'Moves out'), h('dd', day(lot.to), h('small', left <= 0 ? 'today' : left === 1 ? 'tomorrow' : `in ${num(left)} days`)))),
      places.length ? h('footer', h('span', crop.stand === 'live' ? null : `To ${places.slice(0, 2).join(' and ')}${places.length > 2 ? ` and ${num(places.length - 2)} more` : ''}`),
        phone() || crop.stand === 'live' ? null : Object.assign(P.key('Show on the Map', () => {
          App.setView('map');
          App.select({ type: 'planting', id: beds[0].p.id });
        }, { look: 'quiet', hook: 'bench-to-map' }))) : null);
  }
  function cropEl(m, crop, pick, bench) {
    const lots = open.lot ? [...crop.lots.filter(l => l.id === open.lot), ...crop.lots.filter(l => l.id !== open.lot)] : crop.lots, on = m.set.benches.filter(b => (bench ? b === bench : b.trays.some(t => t.crop === crop))).map(b => b.name);
    const close = P.key('', () => pick(null), { icon: 'close', label: 'Back to every crop', hook: 'bench-crop-close' });
    return [h('header.np-bp-crop', tile(m.eng, crop, true), h('div', h('h3', nameOf(crop)), h('small', `${plural(whole(crop.n), ...STANDS[crop.stand])}${on.length ? ` on ${on.slice(0, 2).join(' and ')}${on.length > 2 ? ` and ${num(on.length - 2)} more` : ''}` : ''}`)), close),
      h('div.np-bp-scroll', lots.map(l => lotEl(m, crop, l, l.id === open.lot)))];
  }

  // ── the season ──
  const seasons = new WeakMap();
  /** How the fullest day of each week divides between vegetables, microgreens and flowers, on a kind of bench: [[…], …] a week. */
  function shares(fig, k) {
    const eng = App.seenEngine(), held = seasons.get(fig) || {};
    if (!seasons.has(fig)) seasons.set(fig, held);
    return held[k] || (held[k] = fig.weeks.map(w => {
      const out = { produce: 0, micro: 0, flower: 0 };
      if (!w.pools || !(w.pools[k].used > 1e-9)) return out;
      for (const it of eng.benchDay(w.pools[k].date, true).items) out[root.LRFForecast.groupOf(eng.crop(it.p.cropId), eng.unitOf(eng.crop(it.p.cropId)))] += it.space[k];
      return out;
    }));
  }
  function answer(fig, k) {
    const pool = fig.pools[k], t = pool.tightest, where = k === 'heated' ? 'heated benches' : k === 'unheated' ? 'benches without heat' : 'outside benches';
    if (!t || !(t.used > 1e-9)) return { title: `The ${where} stand empty all season`, note: '' };
    const note = ['Fullest ', h('b', long(t.date)), pool.cap ? `, ${num(t.used, 0)} of ${num(t.cap)}` : `, ${plural(Math.round(t.used), 'tray')}`];
    if (!pool.cap) return { title: `No ${where} are listed`, note };
    if (pool.over.length) return { title: `The ${where} are ${plural(Math.ceil(t.used - t.cap - 1e-9), 'tray')} short on ${long(t.date)}`, note, over: true };
    return { title: t.cap - t.used < 0.05 ? `The ${where} are full on ${long(t.date)}` : `The ${where} have room all season`, note };
  }
  function seasonEl(m, fig, slide, land) {
    const kinds = fig.shown.filter(k => fig.pools[k].used);
    if (!kinds.length) return null;
    if (!kinds.includes(kind)) kind = kinds[0];
    const k = kind, weeks = fig.weeks, first = d(weeks[0].week), X = date => between(first, date) / 7, parts = shares(fig, k), cap = fig.pools[k].cap, said = answer(fig, k), t = fig.pools[k].tightest;
    const groups = [['produce', 'veg'], ['micro', 'micro'], ['flower', 'flower']].filter(([g]) => parts.some(p => p[g] > 1e-9)), sum = (p, n) => groups.slice(0, n + 1).reduce((a, [g]) => a + p[g], 0);
    const sheets = groups.map(([, tone], n) => ({ tone, points: parts.map((p, i) => [i + 0.5, sum(p, n)]) })).reverse(), top = Math.max(t.used, cap), step = [10, 20, 50, 100, 200, 500].find(x => top / x <= 4) || 1000;
    const months = [];
    weeks.forEach((w, i) => {
      const at = d(w.week);
      if (!months.length || months.at(-1).m !== at.getMonth()) months.push({ m: at.getMonth(), from: i, to: i + 1 });
      else months.at(-1).to = i + 1;
    });
    const chart = P.land({ label: said.title, from: 0, to: weeks.length, tall: 148, sheets, shade: months.filter((_, i) => i % 2).map(x => [x.from, x.to]),
      scale: Array.from({ length: 5 }, (_, i) => i * step).filter(v => v <= top && (!cap || v === 0 || cap - v > step * 0.3)).map(v => [v, num(v)]).concat(cap ? [[cap, num(cap)]] : []),
      line: cap ? { at: cap, words: 'Full' } : undefined, pins: [{ x: Math.max(0, weeks.findIndex(w => w.pools && w.pools[k].date && +w.pools[k].date === +t.date)) + 0.5, figure: num(t.used, 0), name: 'Fullest', look: said.over ? 'needs' : undefined }],
      places: months.filter(x => x.to - x.from > 1).map(x => [(x.from + x.to) / 2, UI.MONTHS[x.m]]) });
    // the day is slid along the hills: the slider lies over the whole drawing, so a press anywhere is that day
    const last = weeks.length * 7 - 1, words = date => `${UI.DAYS[date.getDay()]} ${day(date)}`, flag = h('output', { 'aria-hidden': 'true' }), mark = h('div.np-bp-day', { 'aria-hidden': 'true' }, flag);
    const put = date => {
      const x = X(date) / weeks.length, on = x >= 0 && x <= 1;
      mark.hidden = !on;
      if (!on) return;
      mark.style.left = `${(x + 0.5 / 7 / weeks.length) * 100}%`;
      mark.dataset.side = x > (phone() ? 0.5 : 0.82) ? 'left' : 'right';
      // near the fullest day the two labels would lie over each other: the day's own stays, and the heading names the fullest
      chart.toggleAttribute('data-near', Math.abs(between(t.date, date)) < (phone() ? 100 : 40));
      const used = App.seenEngine().benchDay(date).pools[k].used;
      clear(flag).append(h('b', phone() ? day(date) : words(date)), ` ${num(used, 0)}${cap ? ` of ${num(cap)}` : ''}`);
      range.setAttribute('aria-valuetext', `${words(date)}: ${num(used, 0)}${cap ? ` of ${num(cap)}` : ''} trays`);
    };
    const dateAt = () => E.addDays(first, Number(range.value));
    const range = h('input', { type: 'range', id: 'bnSlide', min: 0, max: last, step: 1, value: Math.min(last, Math.max(0, between(first, m.date))), 'aria-label': 'The day the benches are shown on', dataset: { hook: 'bench-slide' },
      oninput: () => {
        put(dateAt());
        slide(dateAt());
      }, onchange: () => land(dateAt()) });
    // a finger put on the chart to scroll the page picks a day before the scroll begins: the day it was is put back
    let was = range.value;
    range.addEventListener('pointerdown', () => { was = range.value; });
    range.addEventListener('pointercancel', () => {
      range.value = was;
      put(dateAt());
      slide(dateAt());
    });
    put(m.date);
    chart.querySelector('.np-land-view').append(mark, range);
    const NAMES = { produce: 'Vegetables', micro: 'Microgreens', flower: 'Flowers' };
    return h('section.np-card.np-bp-season', { id: 'bnRoom', 'aria-label': said.title }, h('header', { dataset: { hook: 'bench-reading' } }, h('h3', { 'data-over': !!said.over, 'data-own': true }, said.title), h('span', said.note),
      groups.length > 1 ? h('ul', groups.map(([g, tone]) => h('li', { dataset: { tone } }, NAMES[g]))) : null,
      kinds.length > 1 ? P.segment('Which benches', kinds.map(x => [x, N.kindName(x)]), k, to => {
        kind = to;
        root.LRFTraysView.render();
      }) : null), chart);
  }

  // ── the page ──
  const titleOf = date => `${FULL[date.getDay()]}, ${long(date)}`;
  const roomWords = m => (!m.cap ? plural(m.used, 'tray') : m.short ? `${plural(m.used, 'tray')}, ${num(m.short)} without room` : `${num(m.used)} of ${num(m.cap)} trays, ${num(Math.max(0, m.cap - m.used))} free`);
  const shortDay = m => `${UI.DAYS[m.date.getDay()]} ${day(m.date)}, ${!m.cap ? plural(m.used, 'tray') : m.short ? `${num(m.short)} without room` : `${num(m.used)} of ${num(m.cap)}`}`;
  /** On a phone the head is the page's own: the day and the room under the name, and a day back or on. */
  function phoneTop(m) {
    const V = root.LRFTraysView, by = (n, icon, label) => P.key('', () => V.benchesOn(iso(E.addDays(m.date, n))), { icon, look: 'white', label });
    return P.phoneHead('Nursery', { note: h('span', { id: 'bnSaid' }, `${shortDay(m)}`), keys: h('div.np-trio', by(-1, 'left', 'The day before'), by(1, 'right', 'The next day')) });
  }
  function draw(at) {
    const date = d(root.LRFTraysView.benchesDay()), fig = root.LRFBench.figures();
    let m = dayOn(date);
    const floors = h('div.np-card.np-bp-room'), side = h('aside.np-card.np-bp-side', { 'aria-label': 'What stands on the benches' }), page = h('div.np.np-bp', { 'data-phone': phone() });
    const light = (key, lot, soft) => {
      page.toggleAttribute('data-lit', !!key);
      for (const el of floors.querySelectorAll('.np-bp-tray')) {
        const mine = !!key && el.dataset.crop === key;
        el.toggleAttribute('data-on', mine);
        el.toggleAttribute('data-one', mine && !!lot && el.dataset.lot === lot);
      }
      page.toggleAttribute('data-soft', !!soft);
    };
    const rest = () => light(open && open.crop, open && open.lot);
    const under = h('section.np-bp-under', { 'aria-label': 'On this bench' });
    const beside = () => {
      const bench = open && open.bench ? m.set.benches.find(b => b.id === open.bench && b.trays.length) : null, crops = bench ? cropsAt(bench) : m.crops;
      if (open && open.bench && !bench) open = null;
      if (open && open.crop && !crops.has(open.crop)) open = bench ? { bench: bench.id } : null;
      if (open && open.lot && !crops.get(open.crop).lots.some(l => l.id === open.lot)) open.lot = null;
      const says = open && open.crop ? cropEl(m, crops.get(open.crop), pick, bench) : listEl(m, pick, bench);
      under.remove();
      for (const el of floors.querySelectorAll('button.np-bp-bench')) el.setAttribute('aria-expanded', String(!!bench && el.dataset.bench === bench.id));
      if (bench) {
        clear(under).append(...says.filter(Boolean));
        const at = floors.querySelector(`[data-bench="${CSS.escape(bench.id)}"]`), all = [...at.parentElement.children], i = all.indexOf(at);
        under.dataset.at = String(i % 2);
        (all[i % 2 ? i : i + 1] || at).after(under);
      }
      clear(side).append(...(bench ? listEl(m, (crop, lot) => pick(crop, lot, true)) : says).filter(Boolean));
      side.toggleAttribute('data-open', !!open && !bench);
      rest();
    };
    function pick(crop, lot, fromAll) {
      const was = open, bench = was && was.bench && !fromAll ? { bench: was.bench } : null;
      open = crop && !(was && was.crop === crop && was.lot === lot) ? { ...bench, crop, lot } : bench;
      beside();
      const at = bench ? under : side, to = open && open.crop ? at.querySelector('.np-bp-crop > .np-key') : was && was.crop && at.querySelector(`[data-crop="${CSS.escape(was.crop)}"]`);
      if (to) to.focus({ preventScroll: true });
      if (phone() && !bench && open) side.scrollIntoView({ block: 'nearest' });
    }
    const floor = () => {
      const el = floorsEl(m);
      clear(floors).append(marks(), el);
      fit(floors);
    };
    const near = e => e.target.closest && e.target.closest('.np-bp-tray, .np-bp-row');
    page.addEventListener('pointerover', e => {
      const el = near(e);
      if (el && e.pointerType === 'mouse') light(el.dataset.crop, el.dataset.lot, true);
    });
    page.addEventListener('pointerout', e => near(e) && rest());
    floors.addEventListener('click', e => {
      const bench = e.target.closest('button.np-bp-bench');
      if (bench) {
        open = open && open.bench === bench.dataset.bench ? null : { bench: bench.dataset.bench };
        beside();
        return;
      }
      const el = e.target.closest('.np-bp-tray');
      if (el) pick(el.dataset.crop, el.dataset.lot);
    });
    const slide = to => {
      m = dayOn(to);
      floor();
      beside();
      root.LRFTraysView.benchTitle(titleOf(to), phone() ? shortDay(m) : roomWords(m));
    };
    const listed = m.set.benches.length > 0;
    floor();
    beside();
    const add = P.key('Add benches', () => root.LRFTraysView.setTab('setup'), { look: 'go', hook: 'bench-add' });
    add.id = 'bnEdit';
    const none = h('div.np-bp-none', h('b', 'No benches are entered'), phone() ? h('span', 'They are added on a computer') : add);
    if (!listed) clear(floors).append(none);
    if (phone()) page.append(phoneTop(m));
    page.append(floors, side);
    at.append(page);
    fit(floors);
    // over the benches, so the day is slid with the benches in sight, and the hills keep their place while the benches change height
    const season = seasonEl(m, fig, slide, to => root.LRFTraysView.benchesOn(iso(to)));
    if (season) floors.before(season);
  }
  /** The head's words for the day on the benches: its title, which opens the calendar, and the room. */
  const head = () => {
    const m = dayOn(d(root.LRFTraysView.benchesDay()));
    return { title: titleOf(m.date), note: roomWords(m) };
  };
  root.LRFBenchPage = { draw, head, dayOn, forget: () => (open = null) };
})(window);
