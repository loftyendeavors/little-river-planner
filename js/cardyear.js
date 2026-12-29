/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Little River Farm Planner — the crop card's first picture (#1123): the year. This planting in its bed, on one line of months,
 * its crop's other sowings above and below it, and every week from the crop's first pick to its last. On a bed's card of the Map it is
 * plain: the bed's own bars over one growing season, and the other sowings only once they are asked for.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, E = root.LRFEngine, K = root.LRFCardKit;
  const { h, clear, day, num, span } = UI;
  const DAY = 864e5;
  const LANE = 36, ROW = 17, HEAD = 28, HEIGHT = 110;   // the plate is this tall for every crop

  /** The crop's sowings through the plan, one for each day it goes in, and which of them this planting is. */
  function sowings(p) {
    const byDays = new Map();
    for (const q of App.state.plan.plantings) {
      if (q.cropId !== p.cropId || (q.failed && q.failed.on)) continue;
      const x = K.read(q);
      if (!x || x.r.established) continue;
      const key = `${+x.from}|${+x.r.first}|${+x.out}`;
      if (!byDays.has(key)) byDays.set(key, { x, all: [] });
      byDays.get(key).all.push(x);
    }
    const list = [...byDays.values()].sort((m, n) => m.x.from - n.x.from || m.x.r.first - n.x.r.first);
    const i = list.findIndex(g => g.all.some(x => x.p.id === p.id));
    return list.length > 1 && i >= 0 ? { list, i } : null;
  }

  /** Whole months, wide enough for every sowing of the crop and everything else in this bed. */
  function monthsShown(t, shown) {
    const { now, open, crew, mates } = t;
    const year = App.planYear(), y0 = +new Date(year, 0, 1), y1 = +new Date(year + 1, 0, 1), starts = [], ends = [];
    const put = x => {
      starts.push(+x.from);
      ends.push(+(x.free || y1));
    };
    if (t.plain && !t.nursery) {
      starts.push(+new Date(year, 3, 1));
      ends.push(+new Date(year, 11, 1));
    }
    if (t.nursery) ends.push(+new Date(year, 8, 1));
    if (now) {
      put(now);
      if (now.sow && (!t.plain || t.nursery)) starts.push(+now.sow);
    }
    if (open) {
      starts.push(+open.from);
      ends.push(+open.to);
    }
    for (const s of crew && (!t.plain || t.C.open === 'steps') ? crew.list : []) put(s.x);
    for (const o of mates) put(o);
    const first = new Date(K.clamp(Math.min(y1, ...starts), y0, y1 - 92 * DAY));
    const last = new Date(K.clamp(Math.max(y0, ...ends), +first + 92 * DAY, y1));
    const a = +new Date(first.getFullYear(), first.getMonth(), 1);
    const z = Math.min(y1, +new Date(last.getFullYear(), last.getMonth() + (last.getDate() > 1 ? 1 : 0), 1));
    return { a: roomForDays(t, shown, a, z, y0), z, y1 };
  }
  /** A month more at the left where a sowing's day would find no room beside its bar. */
  function roomForDays(t, shown, a, z, y0) {
    const tight = ({ s, k }) => {
      if (k === t.crew.i) return false;
      const at = d => K.clamp((+d - a) / (z - a), 0, 1) * t.W, need = K.textWidth('May 28') + 14;
      return at(s.x.from) < need && t.W - at(E.addDays(s.x.out, 1)) < need;
    };
    while (a > y0 && shown.some(tight)) {
      const d = new Date(a);
      a = +new Date(d.getFullYear(), d.getMonth() - 1, 1);
    }
    return a;
  }
  const xOf = (t, d) => K.clamp((+d - t.win.a) / (t.win.z - t.win.a), 0, 1) * t.W;
  const eachMonth = (t, fn) => {
    for (let d = new Date(t.win.a); +d < t.win.z; d = new Date(d.getFullYear(), d.getMonth() + 1, 1)) fn(d);
  };

  function monthHeads(t, drop) {
    const parts = [];
    eachMonth(t, d => {
      const left = xOf(t, d), width = xOf(t, new Date(d.getFullYear(), d.getMonth() + 1, 1)) - left, name = UI.MONTHS[d.getMonth()];
      parts.push(h('i.gc-month', { style: { left: left + 'px', width: width + 'px', top: drop + 6 + 'px' } }, h('b', width > 25 ? name.slice(0, 3) : name[0])));
    });
    return parts;
  }

  /** One of the crop's other sowings: a thin bar, pale while it grows and dark while it is picked, its day and bed beside it. */
  function thinRow(t, s, top) {
    const x = s.x, tone = K.toneOf(x.r), from = xOf(t, x.from), pick = xOf(t, x.r.harvestDays > 0 ? x.r.first : x.out);
    const end = Math.max(pick + 2, xOf(t, E.addDays(x.out, 1))), tower = x.r.tw;
    const when = day(x.r.harvestDays > 0 ? x.r.first : x.from);
    const where = s.all.length > 1 ? K.plural(s.all.length, tower ? 'tower' : 'bed') : x.r.b.gardenId === t.bed.gardenId ? `${tower ? 'tower' : 'bed'} ${x.r.b.bed}` : K.placeName(x.r.b);
    const both = K.textWidth(when) + 6 + K.textWidth(where), right = t.W - end - 14, left = from - 14, full = both <= right || both <= left;
    const onRight = full ? both <= right : right >= left;
    const at = onRight ? { left: end + 6 + 'px' } : { right: t.W - from + 6 + 'px' };
    const title = `${App.cropLabel(x.p)}: in ${day(x.from)}, ${x.r.harvestDays > 0 ? 'first picking ' + day(x.r.first) + ', ' : ''}${s.all.map(y => K.placeName(y.r.b)).join(', ')}`;
    return h('button.gc-step', { type: 'button', dataset: { hook: 'gc-step' }, title, style: { top: top + 'px', height: ROW + 'px' }, onclick: () => t.goSowing(s) },
      h('i.g', { style: { left: from + 'px', width: Math.max(1, end - from) + 'px', background: K.grown(tone) } }),
      h('i.p', { style: { left: pick + 'px', width: end - pick + 'px', background: tone } }),
      h('span', { style: at }, h('b', when), full ? ' ' + where : null));
  }

  /** The feet of the track one planting's own bar, nursery line and hatching take. */
  function ownSpan(t, x) {
    const left = xOf(t, x.sow || x.from), end = Math.max(xOf(t, x.from) + 4, xOf(t, E.addDays(x.out, 1)));
    return [t.plain ? xOf(t, x.from) : left, t.plain ? end : Math.max(end, xOf(t, x.free || t.win.z))];
  }
  /** The others of the bed through the year. A name is written only where nothing drawn over its bar covers it. */
  function neighbours(t, x, near) {
    const spans = near.map(o => [xOf(t, o.from), xOf(t, o.free || t.win.z)]), own = x ? ownSpan(t, x) : null;
    return near.map((o, i) => {
      const [l, r] = spans[i], width = r - l, name = K.shortName(o.r.c), tone = K.seen(K.toneOf(o.r), 2);
      if (width < 2) return null;
      const at = t.plain && own && own[0] <= l && own[1] > l ? own[1] : l;   // on the Map's card the name stands clear of a bar over its start
      const need = at + 16 + K.textWidth(name) * (t.plain ? 13 / 11 : 1), over = [...spans.slice(i + 1), ...(own ? [own] : [])];
      const clear_ = need <= r && !over.some(([a, b]) => b > a && a < need - 4 && b > at + 4);
      const picked = K.clamp(xOf(t, o.r.harvestDays > 0 ? o.r.first : o.out) - l, 0, width);
      return h('button.gc-near', { type: 'button', title: `${App.cropLabel(o.p)}, ${span(o.from, o.out)}`,
        style: { left: l + 'px', width: width + 'px', paddingLeft: at > l ? at - l + 8 + 'px' : null, background: t.plain ? null : `linear-gradient(90deg, ${K.mix(tone, '#ffffff', 0.8)} ${picked}px, ${K.mix(tone, '#ffffff', 0.62)} 0)` },
        dataset: { hook: 'gc-near', planting: o.p.id }, onclick: () => t.go(o.p.id) }, clear_ ? h('span', name) : null);
    });
  }
  /** This planting's own bar: the nursery line, growing pale, picking dark, the turnover hatched, and a clash in orange. */
  function ownBar(t, x, near) {
    const tone = K.toneOf(x.r), left = xOf(t, x.from), first = xOf(t, x.r.harvestDays > 0 ? x.r.first : x.out);
    const end = Math.max(left + 4, xOf(t, E.addDays(x.out, 1))), free = xOf(t, x.free || t.win.z), tray = x.sow ? xOf(t, x.sow) : left, parts = [];
    if (x.sow && !t.plain) parts.push(h('i.gc-tray', { title: App.nurseryWord(`In the nursery from ${day(x.sow)}`), style: { left: tray + 'px', width: Math.max(3, left - tray) + 'px', '--tone': tone } }));
    if (x.sow && t.nursery && left > tray) parts.push(h('i.gc-nursery', { style: { left: tray + 'px', width: left - tray + 'px' } }, left - tray > 66 ? App.nurseryWord('Nursery') : null));
    const bar = h('div.gc-bar' + (t.closed.plant ? '.set' : ''), { style: { left: left + 'px', width: end - left + 'px' }, dataset: { hook: 'gc-bar' }, title: t.closed.plant || (t.still ? null : 'Pull it to move it') },
      h('i', { style: { left: 0, width: first - left + 'px', background: t.plain ? null : K.grown(tone) } }, t.plain && first - left > 76 ? 'Growing' : null), h('i', { style: { left: first - left + 'px', right: 0, background: t.plain ? null : tone } }));
    if (!t.still && !t.closed.out && x.r.harvestDays > 0 && !x.r.tw && !K.eng().isPerennial(x.r.c)) {
      bar.append(h('button.gc-end', { type: 'button', 'aria-label': 'Picked for longer or shorter', title: 'Pull for how long it is picked', dataset: { grip: 'end', ...(end - first < 16 ? { slim: '' } : {}) } }));
    }
    parts.push(bar);
    if (x.free && free - end > 1 && !t.plain) parts.push(h('i.gc-rest', { style: { left: end + 'px', width: free - end + 'px', '--tone': tone }, title: `Bed ready ${day(x.free)}` }));
    for (const o of near) {
      const a = Math.max(+o.from, +x.from), b = Math.min(+(o.free || t.win.z), +(x.free || t.win.z));
      if (b > a && K.cross(o, x)) parts.push(h('i.gc-clash', { style: { left: xOf(t, a) + 'px', width: xOf(t, b) - xOf(t, a) + 'px' } }));
    }
    return parts;
  }
  /** The bed itself through the year: what stood in it before, this planting, what comes after. */
  function lane(t, x, top) {
    const tone = x && K.onWhite(K.toneOf(x.r)) < 2 ? '.pale' : '';
    const g = h('div.gc-lane' + tone, { style: { top: top + 'px', height: LANE + 'px' } });
    const meets = o => !t.now || K.cross(o, x) || +o.from >= +(t.now.free || t.now.out) || +(o.free || 0) <= +t.now.from;
    const near = t.mates.filter(o => +(o.free || t.win.y1) > t.win.a && +o.from < t.win.z && meets(o));
    UI.add(g, neighbours(t, x, near));
    if (x) UI.add(g, ownBar(t, x, near));
    else if (t.open) {
      const l = xOf(t, t.open.from), r = xOf(t, E.addDays(t.open.to, 1));
      g.append(h('div.gc-hole', { style: { left: l + 'px', width: r - l + 'px' } }, r - l > 90 ? `Open ${K.plural(t.open.days, 'day')}` : null));
    }
    return g;
  }

  /** Every week from the crop's first pick to its last: picked from, or nothing to pick, said where it falls. */
  function weeks(t, x, top) {
    const { crew, now } = t;
    const list = crew.list.map(s => (s.all.some(q => q.p.id === now.p.id) ? [...(s.all.length > 1 ? [s.all.find(q => q.p.id !== now.p.id)] : []), x] : [s.x])).flat().filter(q => q.r.harvestDays > 0);
    if (list.length < 2) return null;
    const lo = Math.min(...list.map(q => +q.r.first)), hi = Math.min(t.win.y1, Math.max(...list.map(q => +q.out))), tone = K.toneOf(now.r), runs = [];
    const monday = new Date(lo);
    monday.setDate(monday.getDate() - (monday.getDay() + 6) % 7);
    monday.setHours(0, 0, 0, 0);
    for (let from = monday, k = 0; +from <= hi && k < 60; k++) {
      const next = new Date(from);
      next.setDate(next.getDate() + 7);
      const on = list.some(q => +q.r.first < +next && +q.out >= +from), run = runs[runs.length - 1];
      if (run && run.on === on) {
        run.b = +next;
        run.n++;
      } else runs.push({ on, a: +from, b: +next, n: 1 });
      from = next;
    }
    const g = h('div.gc-weeks', { dataset: { hook: 'gc-weeks' }, style: { top: top + 'px' } },
      h('i.no', { style: { left: xOf(t, lo) + 'px', width: Math.max(2, xOf(t, hi + DAY) - xOf(t, lo)) + 'px' } }));
    let empty = 0;
    for (const run of runs) {
      const l = xOf(t, Math.max(run.a, lo)), width = Math.max(3, xOf(t, Math.min(run.b, hi + DAY)) - l);
      if (!run.on) empty += run.n;
      const title = run.on ? `Picked ${span(new Date(Math.max(run.a, lo)), new Date(Math.min(run.b - DAY, hi)))}` : `Nothing to pick ${span(new Date(run.a), new Date(run.b - DAY))}`;
      g.append(h('i' + (run.on ? '.on' : '.gap'), { title, style: { left: l + 'px', width: width + 'px', background: run.on ? K.grown(tone) : null } }));
    }
    if (x.r.harvestDays > 0) {
      const l = xOf(t, x.r.first);
      g.append(h('i.on.own', { style: { left: l + 'px', width: Math.max(3, xOf(t, Math.min(+x.out + DAY, t.win.z)) - l) + 'px', background: tone } }));
    }
    const others = crew.list.filter((_, k) => k !== crew.i).map(q => q.x).filter(q => q.r.harvestDays > 0).map(q => Math.round(xOf(t, q.r.first)));
    for (const at of new Set(others)) g.append(h('i.dot', { style: { left: at + 'px', background: K.seen(tone, 2.2) } }));
    g.append(h('p', h('span', `Picking, all ${num(crew.list.length)} sowings`), empty ? h('span', `${K.plural(empty, 'week')} without`) : null));
    return g;
  }

  /** The bed's track, its month lines and its bars. */
  function bedTrack(t, x, top) {
    const parts = [h('i.gc-track', { style: { top: top + 'px', height: LANE + 'px' } })];
    eachMonth(t, d => {
      if (+d > t.win.a) parts.push(h('i.gc-mark', { style: { left: xOf(t, d) + 'px', top: top + 'px', height: LANE + 'px' } }));
    });
    parts.push(lane(t, x, top));
    return parts;
  }
  function paint(t, x) {
    const single = !t.crew || (t.plain && t.C.open !== 'steps'), drop = single && !t.plain ? 14 : 0, parts = monthHeads(t, drop);   // one sowing alone: the same plate, its bar midway
    let top = HEAD + drop;
    if (single) {
      parts.push(...bedTrack(t, x, top));
      top += LANE;
    }
    for (const { s, k } of single ? [] : t.shown) {
      if (k === t.crew.i) {
        if (k !== t.shown[0].k) top += 6;
        parts.push(...bedTrack(t, x, top));
        top += LANE + 6;
      } else {
        parts.push(thinRow(t, s, top));
        top += ROW;
      }
    }
    const picking = !single && weeks(t, x, top + 4);
    if (picking) {
      parts.push(picking);
      top += 40;
    } else if (t.crew && !t.plain) top += 4;
    if (!t.plain) top = Math.max(top, HEIGHT);
    const pin = +App.state.date;
    if (pin > t.win.a && pin < t.win.z) {
      const tall = (t.crew && t.C.open === 'steps' ? top - 40 - HEAD : LANE) + 4;
      parts.push(h('i.gc-pin', { style: { left: xOf(t, pin) + 'px', top: HEAD + drop - 2 + 'px', height: tall + 'px' }, title: `The map's day, ${day(App.state.date)}` }));
    }
    clear(t.box);
    t.box.style.height = top + 'px';
    UI.add(t.box, parts);
  }

  /** The bar pulled for when, its end for how long: neither where that day is a record (K.closed). */
  function pulls(t) {
    const { now, box, env } = t;
    let pull = null;
    const change = n => (pull.end ? root.LRFPanels.edit.picked(K.eng(), now.p, Math.max(1, now.r.harvestDays + n))[0] : { date: E.d2s(E.addDays(E.s2d(now.p.date), n)) });
    box.addEventListener('pointerdown', ev => {
      const end = ev.target.closest('.gc-end'), bar = ev.target.closest('.gc-bar');
      if (ev.button || !(end || bar) || (end ? t.closed.out : t.closed.plant)) return;
      pull = { x: ev.clientX, end: !!end, n: 0 };
      box.setPointerCapture(ev.pointerId);
      ev.preventDefault();
    });
    box.addEventListener('pointermove', ev => {
      if (!pull) return;
      const perDay = t.W / ((t.win.z - t.win.a) / DAY), n = Math.round((ev.clientX - pull.x) / perDay);
      if (n === pull.n) return;
      pull.n = n;
      const tried = change(n), x = K.read(K.after(now.p, tried));
      if (!x) return;
      pull.change = tried;
      box.classList.add('pulling');
      const said = pull.end ? `Last picking ${day(x.out)}` : `${day(x.from)}, ${K.plural(Math.abs(n), 'day')} ${n > 0 ? 'later' : 'earlier'}`;
      env.live(x, said, { on: box, x: ev.clientX, up: -4 });
    });
    const drop = () => {
      if (!pull) return;
      const done = pull;
      pull = null;
      box.classList.remove('pulling');
      if (!done.n || !done.change) env.live(now);
      else if (!env.held(now, done.change)) env.keep(now.p, done.change, done.end ? 'Change harvest days' : 'Change date');
    };
    box.addEventListener('pointerup', drop);
    box.addEventListener('pointercancel', () => {
      if (!pull) return;
      pull = null;
      box.classList.remove('pulling');
      env.live(now);
    });
  }

  /** "Sowing 2 of 72", with the one before and after: pressed, every sowing is laid on the months. */
  function crewHead(t) {
    const { crew, env, C } = t, n = crew.list.length;
    const sum = K.together(crew.list.flatMap(s => s.all));
    const nav = (step, words, cls) => h('button.gc-back', { type: 'button', 'aria-label': words, title: words, disabled: !crew.list[crew.i + step], onclick: () => t.goSowing(crew.list[crew.i + step]) }, K.art(K.DOWN, cls));
    const title = `${C.open === 'steps' ? 'Only this one' : `All ${n} on the months`}${sum ? `, ${sum} together` : ''}`;
    return h('div.gc-crophead', nav(-1, 'The sowing before', '.gc-prev'),
      h('button.gc-all', { type: 'button', 'aria-pressed': String(C.open === 'steps'), title, dataset: { hook: 'gc-all' }, onclick: () => env.toggle('steps') }, `Sowing ${crew.i + 1} of ${n}`),
      nav(1, 'The next sowing', '.gc-next'));
  }

  /**
   * The year's plate. `now` is this planting (K.read), or null on open ground, where `open` is the opening.
   * env: { C, go(id), toggle(name), live(x, said, at), held(now, change), keep(p, change, label) }.
   * look: { plain, wide, nursery } for the card of the Map, whose own width the year is drawn to; nursery: from its sowing day on.
   * Returns { box, paint(x), head, at(day) }: at, how far along the year a day stands, in pixels.
   */
  function make(env, bed, now, open, look = {}) {
    const year = h('div.gc-year', { dataset: { hook: 'gc-season' } });
    const crew = now ? sowings(now.p) : null;
    const mates = K.eng().plantingsIn(bed.id).filter(p => !now || p.id !== now.p.id).map(K.read).filter(Boolean);
    const t = { env, C: env.C, bed, now, open, crew, mates, box: year, plain: !!look.plain, nursery: !!look.nursery, W: look.wide || K.plateWidth(), still: !now || now.r.tw || K.readOnly(), closed: now ? K.closed(now.p, now.r) : {} };
    t.go = env.go;
    t.goSowing = s => env.go((s.all.find(x => x.p.bedId === bed.id) || s.all[0]).p.id);
    t.shown = crew ? crew.list.map((s, k) => ({ s, k })).filter(q => env.C.open === 'steps' || q.k === crew.i) : [];
    t.win = monthsShown(t, t.shown);
    if (!t.still) pulls(t);
    paint(t, now);
    return { box: h('div.gc-plate', year), paint: x => paint(t, x), head: crew ? crewHead(t) : null, at: d => xOf(t, d) };
  }

  root.LRFCardYear = { make, sowings };
})(window);
