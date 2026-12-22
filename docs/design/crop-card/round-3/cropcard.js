/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* The crop card, design round 3 (Dec 22, 2026): one card for a bed and what grows in it. Its harvest and revenue; one picture of the
 * year, with this planting in its bed among its crop's other sowings, on one line of months; how it is raised; the bed seen across its
 * width, every drip line in inches from the rows beside it; the next job; Scout. A drawing: js/card.js hands it the pick and its own helpers. */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, E = root.LRFEngine, { h, clear, day, num, span } = UI, DAY = 864e5;
  const C = { open: '', ask: false, trial: null, fit: null, key: '', H: null, line: null, focus: null };
  const CW = () => Math.min(384, root.innerWidth - 24);
  const eng = () => App.state.engine, plural = (n, w) => `${num(n)} ${w}${Math.abs(n) === 1 ? '' : 's'}`, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const svg = (html, cls) => { const s = h('span' + (cls || '')); s.innerHTML = html; return s; };
  const CREST = '<svg viewBox="0 0 100 100" aria-hidden="true"><path fill="#10231c" d="M19 87Q42 60 25 41L62 24Q69 31 72 39Q80 40 87 48Q80 47 74 51C81 63 72 68 68 58Q65 69 81 87Q51 108 19 87Z"/><path fill="#fff" stroke="#10231c" stroke-width="4.8" stroke-linejoin="round" d="M32 57Q25 53 30 44Q20 48 16 55C7 50 11 35 23 30Q16 31 11 36C9 20 29 10 47 17Q44 13 37 12C46 0 68 3 71 17Q83 12 88 26L82 25Q91 37 79 41Q78 36 73 33Q74 38 70 41L61 36Q58 45 46 47Q35 48 32 57Z"/><circle cx="64.5" cy="45.5" r="3.2" fill="#fff"/></svg>';
  const MIC = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>';
  const DOWN = '<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 4.5 6 8l3.5-3.5"/></svg>';

  // ── a change tried and not yet in the plan: worked out by the engine on a copy ──
  const after = (p, change) => { const q = { ...p }; for (const [k, v] of Object.entries(change || {})) { if (v == null || v === '') delete q[k]; else q[k] = v; } if (change && change.date && !change.sowOn) delete q.sowOn; return q; };
  const read = q => { const r = eng().calc(q); return r && { p: q, r, from: r.field, sow: r.sow && r.sow < r.field ? r.sow : null, out: outOf(q, r), free: freeOf(q, r) }; };
  const outOf = (p, r) => { const m = eng().removalOf && eng().removalOf(p, r); return m && E.validDate(m.out) ? m.out : r.last; };
  const freeOf = (p, r) => { const t = eng().occupancyThrough(p, r); return t === Infinity ? null : E.addDays(t, 1); };
  const clashes = (p, r) => eng().conflicts(p, r).filter(o => o.p && o.p.id !== p.id);
  /** The nearest day to the one asked for, back toward the plan's own, on which it stands clear of every other crop in the bed. */
  function nearest(p, change) {
    if (!change.date) return null; const to = E.s2d(change.date), from = E.s2d(p.date), by = E.dayDiff(from, to), step = Math.sign(by);
    for (let n = 1; n < Math.abs(by); n++) { const c = { ...change, date: E.d2s(E.addDays(to, step * n)) }, x = read(after(p, c)); if (x && !clashes(x.p, x.r).length) return c; }
    return null;
  }
  /** What stands after it in the same ground, moved on just far enough: one step, one Undo. Null where the season has no room. */
  function pushed(p, change) {
    const e = eng(), x = read(after(p, change)), was = read(p); if (!x || !x.free) return null;
    const ops = [{ before: p, after: x.p }], who = []; let edge = x.free;
    for (const o of e.plantingsIn(p.bedId).filter(q => q.id !== p.id).map(read).filter(o => o && +o.from >= +was.from && cross(o, x)).sort((a, b) => a.from - b.from)) {
      if (+o.from >= +edge) break; if (root.LRFRails.fixed(e, { p: o.p })) return null;
      const y = read(after(o.p, { date: E.d2s(E.addDays(E.s2d(o.p.date), E.dayDiff(edge, o.from))) })); if (!y || !(y.r.harvestDays >= o.r.harvestDays) || root.LRFSuccession.seasonTrouble(e, y.p, y.r)) return null;
      ops.push({ before: o.p, after: y.p }); who.push(joined(o.r)); if (!y.free) break; edge = y.free;
    }
    return who.length && +x.free > +(was.free || 0) ? { ops, who } : null;
  }
  function held(now, change) {
    const x = read(after(now.p, change)), hit = x && clashes(x.p, x.r); if (!hit || !hit.length) return false;
    const c = nearest(now.p, change); C.over = { id: now.p.id, bad: true, text: `Runs into the ${joined(eng().calc(hit[0].p))}`, act: c ? `${day(E.s2d(c.date))} fits` : '', change: c, label: 'Change date' }; const m = !c && pushed(now.p, change); if (m) Object.assign(C.over, { act: m.who.length > 1 ? 'Move the rest too' : `Move the ${m.who[0]} too`, ops: m.ops });
    C.H.draw(); return true;
  }
  const cross = (a, b) => { const f = eng().footprint(a.p, a.r), g = eng().footprint(b.p, b.r); if (!f || !g) return eng().conflicts(b.p, b.r).some(o => o.p && o.p.id === a.p.id); return (f.a0 < g.a1 - .01 && g.a0 < f.a1 - .01 && f.x0 < g.x1 - .01 && g.x0 < f.x1 - .01); };
  const keep = (p, change, label) => { C.trial = null; const ok = App.updatePlanting(p.id, change, label); if (!ok) C.H.draw(); return ok; };
  const worth = (p, r) => { const e = eng(), F = root.LRFForecast, y = e.yieldOf(p, r); if (!y) return null;
    const sold = e.soldOf(p, r, y) || [y], personal = F.useOf(e, p).personal; const say = F.amount(y.units, y.unit, 'produce'); return { amount: /\d$/.test(say) ? say + ' each' : say, money: personal ? 'Personal use' : UI.dollars(sold.reduce((n, x) => n + x.units * (x.price || 0), 0)), units: y.units, unit: y.unit, price: y.price, personal }; };

  function mix(a, b, t) { const n = s => { s = hexOf(s).replace('#', ''); if (s.length === 3) s = s.replace(/./g, '$&$&'); return [0, 2, 4].map(i => parseInt(s.slice(i, i + 2), 16)); }, p = n(a), q = n(b); return `rgb(${p.map((v, i) => Math.round(v + (q[i] - v) * t)).join(' ')})`; }
  let probe; const pen = () => (probe = probe || document.createElement('canvas').getContext('2d')), hexOf = c => { pen().fillStyle = '#888'; probe.fillStyle = c; return probe.fillStyle; };
  const wide = t => { pen().font = '600 11px "Instrument Sans", sans-serif'; return probe.measureText(t).width; };
  const toneOf = r => hexOf(eng().cropColor(r.c));
  const NS = 'http://www.w3.org/2000/svg';
  const S_ = (tag, at, ...kids) => { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(at || {})) if (v != null) n.setAttribute(k, v); for (const c of kids.flat()) if (c != null) n.append(c); return n; };
  const cash = n => '$' + Number(n).toFixed(2).replace(/\.00$/, '');
  const inch = n => `${num(n, 1)} in`, half = n => num(Math.round(n * 2) / 2, 1);
  const placeName = b => App.bedLabel(b).replace(' · ', ' ');

  // ── the year: this planting in its bed, among its crop's other sowings, on one line of months ──
  /** The crop's sowings through the plan, one for each day it goes in, and which of them this planting is. */
  function sowings(p) {
    const map = new Map();
    for (const q of App.state.plan.plantings) { if (q.cropId !== p.cropId || (q.failed && q.failed.on)) continue; const x = read(q); if (!x || x.r.established) continue; const k = `${+x.from}|${+x.r.first}|${+x.out}`; if (!map.has(k)) map.set(k, { x, all: [] }); map.get(k).all.push(x); }
    const list = [...map.values()].sort((m, n) => m.x.from - n.x.from || m.x.r.first - n.x.r.first), i = list.findIndex(g => g.all.some(x => x.p.id === p.id));
    return list.length > 1 && i >= 0 ? { list, i } : null;
  }
  const LANE = 28, ROW = 17, HEAD = 20, SHOWN = 5;
  function chart(bed, now, open) {
    const e = eng(), W = CW(), year = App.planYear(), Y0 = +new Date(year, 0, 1), Y1 = +new Date(year + 1, 0, 1), box = h('div.cc-year', { dataset: { hook: 'cc-season' } });
    const crew = now ? sowings(now.p) : null, mates = e.plantingsIn(bed.id).filter(p => !now || p.id !== now.p.id).map(read).filter(Boolean);
    let most = SHOWN, shown = [], cur = now, all = null;
    const pick = () => { const a0 = crew ? clamp(crew.i - (most >> 1), 0, Math.max(0, crew.list.length - most)) : 0; shown = crew ? crew.list.map((s, k) => ({ s, k })).filter(q => C.open === 'steps' || (q.k >= a0 && q.k < a0 + most)) : []; if (all) all.hidden = crew.list.length <= most; }; pick();
    // whole months, wide enough for every sowing of the crop and everything else in this bed
    const win = (() => {
      const starts = [], ends = [], put = x => { starts.push(+x.from); ends.push(+(x.free || Y1)); };
      if (now) { put(now); if (now.sow) starts.push(+now.sow); } if (open) { starts.push(+open.from); ends.push(+open.to); } for (const s of crew ? crew.list : []) put(s.x); for (const o of mates) put(o);
      const a = new Date(clamp(Math.min(...starts), Y0, Y1 - 92 * DAY)), z = new Date(clamp(Math.max(...ends), +a + 92 * DAY, Y1)); const w = { a: +new Date(a.getFullYear(), a.getMonth(), 1), z: Math.min(Y1, +new Date(z.getFullYear(), z.getMonth() + (z.getDate() > 1 ? 1 : 0), 1)) };
      // a month more at the left where a sowing's day would find no room beside its bar
      const tight = ({ s, k }) => { if (k === crew.i) return false; const at = d => clamp((+d - w.a) / (w.z - w.a), 0, 1) * W, need = wide('May 28') + 14; return at(s.x.from) < need && W - at(E.addDays(s.x.out, 1)) < need; };
      while (w.a > Y0 && shown.some(tight)) { const d = new Date(w.a); w.a = +new Date(d.getFullYear(), d.getMonth() - 1, 1); } return w;
    })();
    const X = d => clamp((+d - win.a) / (win.z - win.a), 0, 1) * W, perDay = W / ((win.z - win.a) / DAY);
    const meets = (o, x) => cross(o, x) || +o.from >= +(now.free || now.out) || +(o.free || 0) <= +now.from;
    const go_ = s => go((s.all.find(x => x.p.bedId === bed.id) || s.all[0]).p.id);

    /** One of the crop's other sowings: a thin bar, pale while it grows and dark while it is picked, its first pick day and its bed beside it. */
    function thin(s, top) {
      const x = s.x, t = toneOf(x.r), f = X(x.from), q = X(x.r.harvestDays > 0 ? x.r.first : x.out), z = Math.max(q + 2, X(E.addDays(x.out, 1))), tw = x.r.tw;
      const when = day(x.r.harvestDays > 0 ? x.r.first : x.from), where = s.all.length > 1 ? plural(s.all.length, tw ? 'tower' : 'bed') : x.r.b.gardenId === bed.gardenId ? `${tw ? 'tower' : 'bed'} ${x.r.b.bed}` : placeName(x.r.b), both = wide(when) + 6 + wide(where), right = W - z - 14, left = f - 14, full = both <= right || both <= left, onRight = full ? both <= right : right >= left;
      const st = onRight ? { left: z + 6 + 'px' } : { right: W - f + 6 + 'px' };
      return h('button.cc-step', { type: 'button', dataset: { hook: 'cc-step' }, title: `${App.cropLabel(x.p)}: in ${day(x.from)}, ${x.r.harvestDays > 0 ? 'first pick ' + day(x.r.first) + ', ' : ''}${s.all.map(y => placeName(y.r.b)).join(', ')}`, style: { top: top + 'px', height: ROW + 'px' }, onclick: () => go_(s) },
        h('i.g', { style: { left: f + 'px', width: Math.max(1, z - f) + 'px', background: mix(t, '#ffffff', .5) } }), h('i.p', { style: { left: q + 'px', width: z - q + 'px', background: t } }), h('span', { style: st }, h('b', when), full ? ' ' + where : null));
    }
    /** The bed itself through the year: what stood in it before, this planting, what comes after. The bar is pulled for when, its end for how long. */
    function lane(x, top) {
      const g = h('div.cc-lane', { style: { top: top + 'px', height: LANE + 'px' } }), near = mates.filter(o => +(o.free || Y1) > win.a && +o.from < win.z && (!now || meets(o, x))); let lo = W, hi = 0; const taken = (l, r) => { lo = Math.min(lo, l); hi = Math.max(hi, r); };
      for (const o of near) {
        const t = toneOf(o.r), l = X(o.from), r = X(o.free || win.z), w = r - l; if (w < 2) continue; taken(l, r); const name = short(o.r.c);
        g.append(h('button.cc-near', { type: 'button', title: `${App.cropLabel(o.p)}, ${span(o.from, o.out)}`, style: { left: l + 'px', width: w + 'px', background: mix(t, '#ffffff', .78) }, dataset: { hook: 'cc-near', planting: o.p.id }, onclick: () => go(o.p.id) }, w > 24 ? root.LRFThumbs.el({ varietyId: o.p.varietyId, cropId: o.p.cropId, color: t, label: o.r.c.name, size: 18 }) : null, w > 34 + wide(name) ? h('span', name) : null));
      }
      if (x) {
        const t = toneOf(x.r), l = X(x.from), first = X(x.r.harvestDays > 0 ? x.r.first : x.out), end = Math.max(l + 4, X(E.addDays(x.out, 1))), free = X(x.free || win.z), tray = x.sow ? X(x.sow) : l; taken(Math.min(tray, l), Math.max(end, free));
        if (x.sow) g.append(h('i.cc-tray', { title: `In trays from ${day(x.sow)}`, style: { left: tray + 'px', width: Math.max(3, l - tray) + 'px', '--tone': t } }));
        const bar = h('div.cc-bar', { style: { left: l + 'px', width: end - l + 'px' }, dataset: { hook: 'cc-bar' }, title: 'Pull it to move it' }, h('i', { style: { left: 0, width: first - l + 'px', background: mix(t, '#ffffff', .5) } }), h('i', { style: { left: first - l + 'px', right: 0, background: t } }));
        if (now && x.r.harvestDays > 0 && !x.r.tw && !e.isPerennial(x.r.c)) bar.append(h('button.cc-end', { type: 'button', 'aria-label': 'Picked for longer or shorter', title: 'Pull for how long it is picked', dataset: { grip: 'end' } }));
        g.append(bar); if (x.free && free - end > 1) g.append(h('i.cc-rest', { style: { left: end + 'px', width: free - end + 'px' }, title: `Bed ready ${day(x.free)}` }));
        for (const o of near) { const a = Math.max(+o.from, +x.from), b = Math.min(+(o.free || win.z), +(x.free || win.z)); if (b > a && cross(o, x)) g.append(h('i.cc-clash', { style: { left: X(a) + 'px', width: X(b) - X(a) + 'px' } })); }
      } else if (open) { const l = X(open.from), r = X(E.addDays(open.to, 1)); taken(l, r); g.append(h('div.cc-hole', { style: { left: l + 'px', width: r - l + 'px' } }, r - l > 90 ? `Open ${plural(open.days, 'day')}` : null)); }
      const name = placeName(bed), need = wide(name) + 20; if (W - hi > need) g.append(h('span.cc-where', { style: { right: '10px' } }, name)); else if (lo > need) g.append(h('span.cc-where', { style: { left: '10px' } }, name));
      return g;
    }
    /** Every week from the crop's first pick to its last: picked from, or nothing to pick, said where it falls. */
    function weeks(x, top) {
      const list = crew.list.map(s => (s.all.some(q => q.p.id === now.p.id) ? [...(s.all.length > 1 ? [s.all.find(q => q.p.id !== now.p.id)] : []), x] : [s.x])).flat().filter(q => q.r.harvestDays > 0); if (list.length < 2) return null;
      const wk = 7 * DAY, lo = Math.min(...list.map(q => +q.r.first)), hi = Math.min(Y1, Math.max(...list.map(q => +q.out))), runs = [], d0 = new Date(lo), t = toneOf(now.r); d0.setDate(d0.getDate() - (d0.getDay() + 6) % 7); d0.setHours(0, 0, 0, 0);
      for (let w = d0, k = 0; +w <= hi && k < 60; k++) { const n = new Date(w); n.setDate(n.getDate() + 7); const on = list.some(q => +q.r.first < +n && +q.out >= +w), r = runs[runs.length - 1]; if (r && r.on === on) { r.b = +n; r.n++; } else runs.push({ on, a: +w, b: +n, n: 1 }); w = n; }
      const g = h('div.cc-weeks', { dataset: { hook: 'cc-weeks' }, style: { top: top + 'px' } }); let empty = 0;
      for (const r of runs) { const l = X(Math.max(r.a, lo)), z = X(Math.min(r.b, hi + DAY)), w = Math.max(2, z - l), say = [`${plural(r.n, 'week')} with no pick`, `${r.n} wk`, String(r.n)].find(s => wide(s) + 3 < w); if (!r.on) empty += r.n; g.append(h('i' + (r.on ? '.on' : '.no'), { title: r.on ? `Picked ${span(new Date(Math.max(r.a, lo)), new Date(Math.min(r.b - DAY, hi)))}` : `Nothing to pick ${span(new Date(r.a), new Date(r.b - DAY))}`, style: { left: l + 'px', width: w + 'px', background: r.on ? t : null } }, r.on ? null : say || null)); }
      const word = 'Picked', at = X(lo); if (at > wide(word) + 16) g.append(h('span', { style: { right: W - at + 6 + 'px' } }, word)); else if (W - X(hi) > wide(word) + 16) g.append(h('span', { style: { left: X(hi) + 8 + 'px' } }, word)); g.dataset.empty = empty; return g;
    }
    function paint(x) {
      cur = x; const parts = []; let top = HEAD;
      for (let d = new Date(win.a), k = 0; +d < win.z; d = new Date(d.getFullYear(), d.getMonth() + 1, 1), k++) { const l = X(d), w = X(new Date(d.getFullYear(), d.getMonth() + 1, 1)) - l, m = UI.MONTHS[d.getMonth()]; parts.push(h('i.cc-month' + (d.getMonth() % 2 ? '.odd' : ''), { style: { left: l + 'px', width: w + 'px' } }, h('b', w > 25 ? m.slice(0, 3) : m[0]))); }
      if (!crew) { const room = now && now.sow ? 9 : 2; parts.push(lane(x, top + room)); top += room + LANE + 6; }
      for (const { s, k } of shown) if (k === crew.i) { const room = now.sow ? 9 : 3; parts.push(lane(x, top + room)); top += room + LANE + 3; } else { parts.push(thin(s, top)); top += ROW; }
      const w = crew && weeks(x, top + 5); if (w) { parts.push(w); top += 25; } else if (crew) top += 4;
      const pin = App.state.date; if (+pin > win.a && +pin < win.z) parts.push(h('i.cc-pin', { style: { left: X(pin) + 'px' }, title: `The map's day, ${day(pin)}` }));
      clear(box); box.style.height = top + 'px'; UI.add(box, parts);
    }
    if (now && !now.r.tw) {
      let pull = null;
      box.addEventListener('pointerdown', ev => { const end = ev.target.closest('.cc-end'), bar = ev.target.closest('.cc-bar'); if (ev.button || !(end || bar)) return; pull = { x: ev.clientX, end: !!end, n: 0 }; box.setPointerCapture(ev.pointerId); ev.preventDefault(); });
      box.addEventListener('pointermove', ev => {
        if (!pull) return; const n = Math.round((ev.clientX - pull.x) / perDay); if (n === pull.n) return; pull.n = n;
        const change = pull.end ? { hw: Math.max(1, now.r.harvestDays + n), harvestMode: 'window' } : { date: E.d2s(E.addDays(E.s2d(now.p.date), n)) }, x = read(after(now.p, change));
        if (!x) return; pull.change = change; box.classList.add('pulling'); C.live(x, pull.end ? `Last pick ${day(x.out)}` : `${day(x.from)}, ${plural(Math.abs(n), 'day')} ${n > 0 ? 'later' : 'earlier'}`);
      });
      const drop = () => { if (!pull) return; const d = pull; pull = null; box.classList.remove('pulling'); if (d.n && d.change && held(now, d.change)) return; if (d.n && d.change) keep(now.p, d.change, d.end ? 'Change harvest days' : 'Change date'); else C.live(now); };
      box.addEventListener('pointerup', drop); box.addEventListener('pointercancel', () => { if (pull) { pull = null; box.classList.remove('pulling'); C.live(now); } });
    }
    paint(now);
    let head = null;
    if (crew) { const n = crew.list.length, ys = crew.list.flatMap(s => s.all).map(x => e.yieldOf(x.p, x.r)).filter(Boolean), sum = ys.reduce((k, y) => k + y.units, 0), nav = (d, w, s) => h('button.cc-back', { type: 'button', 'aria-label': w, title: w, disabled: !crew.list[crew.i + d], onclick: () => go_(crew.list[crew.i + d]) }, s);
      head = h('div.cc-crophead', h('b', `${short(now.r.c)} sowing ${crew.i + 1} of ${n}`), h('span', ys.length ? `${root.LRFForecast.amount(sum, ys[0].unit, 'produce')} in all` : ''), all = h('button.cc-all', { type: 'button', 'aria-pressed': String(C.open === 'steps'), dataset: { hook: 'cc-all' }, onclick: () => toggle('steps') }, C.open === 'steps' ? 'Fewer' : `All ${n}`), nav(-1, 'The sowing before', '‹'), nav(1, 'The next sowing', '›')); pick(); }
    /** One neighbour fewer, where the card would not fit its window otherwise; never fewer than one either side. */
    const fewer = () => { if (!crew || C.open === 'steps' || most <= 3 || shown.length <= 3) return false; most = Math.min(most, shown.length) - 1; pick(); paint(cur); return true; };
    return { box, paint, head, fewer };
  }

  // ── its bed, seen across its width: the rows, the drip lines between them, and the inches from each line to the row beside it ──
  /** The width of a bed's top, in inches, set in one place: the bed's own, else its garden's, else the farm's, else the width it is drawn at. */
  const TOP = { farm: () => App.state.plan.settings || {}, garden: id => (App.state.plan.gardens || []).find(g => g.id === id) || {}, bed: id => App.state.plan.beds.find(b => b.id === id) || {} }, sized = v => (Number.isFinite(v) && v > 0 ? v : null);
  const topOf = b => sized(TOP.bed(b.id).topIn) || sized(TOP.garden(b.gardenId).topIn) || sized(TOP.farm().bedTopIn) || b.w * 12;
  /** Where the rows lie across the bed's top, in inches from its edge, and whether they fit at the spacing asked for. */
  function rowsAcross(bed, x) {
    const W = topOf(bed), f = eng().footprint(x.p, x.r), n = f && f.rows ? f.rows.total : Math.max(1, x.r.rows || 1), need = (n - 1) * x.r.rowSp, fits = need <= W + .1, gap = n < 2 ? 0 : fits ? x.r.rowSp : W / n, a = (W - (n - 1) * gap) / 2;
    return { W, gap, at: Array.from({ length: n }, (_, k) => a + k * gap), from: f && f.rows ? f.rows.start : 0, count: f && f.rows ? f.rows.count : n, need, fits, n };
  }
  /** Where the lines lie until one is moved, each as the row it belongs to and the inches from it: as many lines as rows, 2 in beside each, all on the one side;
   *  twice as many, 4 in either side; one fewer, midway between rows; otherwise evenly over the bed. */
  function usual(n, R) {
    const to = (row, off) => ({ row, off }), beside = y => R.at.reduce((b, v, k) => (Math.abs(v - y) < Math.abs(R.at[b] - y) ? k : b), 0);
    if (n === R.n) return R.at.map((y, k) => to(k, y + 2 > R.W - 1 ? -2 : 2));
    if (n === 2 * R.n) { const d = R.n > 1 ? Math.min(4, R.gap / 3) : 4; return R.at.flatMap((_, k) => [to(k, -d), to(k, d)]); }
    if (n === R.n - 1) return R.at.slice(1).map((_, k) => to(k, R.gap / 2));
    return Array.from({ length: n }, (_, k) => { const y = (k + .5) * R.W / n, b = beside(y); return to(b, y - R.at[b]); });
  }
  const tidy = v => Math.round(v * 10) / 10, laid = (U, R) => U.map(u => tidy(clamp(R.at[u.row] + u.off, .5, R.W - .5))), same = (a, b) => a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) < .06);
  /** How many lines, and where. A place that was pulled is kept in inches from the middle of the bed, so it holds by the rows when the top is made wider or narrower; it stands with the count it was pulled at, and is let go when count or rows change. */
  function tapeOf(x, now, R) {
    const W = root.LRFWaterFeed; if (!W) return { n: 0, at: [], usual: [], U: [] };
    const tried = now && x.p !== now.p && (x.p.tapeLines !== now.p.tapeLines || x.p.tapeAt !== now.p.tapeAt), l = tried ? { lines: x.p.tapeLines, by: x.p } : W.linesOf(eng(), now ? now.p : x.p, x.r.first || x.from), n = l.lines || 0, U = n ? usual(n, R) : [], u = laid(U, R);
    const own = l.by && Array.isArray(l.by.tapeAt) && l.by.tapeAt.length === n && l.by.tapeAt.every(v => Math.abs(v) < R.W / 2) ? l.by.tapeAt.map(v => tidy(v + R.W / 2)) : null; return { n, U, usual: u, at: own || u, moved: !!own && !same(own, u), W: R.W };
  }
  const beside = (y, R) => R.at.reduce((b, v) => (Math.abs(v - y) < Math.abs(b - y) ? v : b), R.at[0]);
  /** Every line laid as the one at i lies: as far from its own row, on the same side of it. */
  function alike(T, R, i) { const u = T.U[i], rel = T.at[i] - R.at[u.row], side = v => Math.sign(v.off) || (R.at[v.row] < R.W / 2 ? 1 : -1), out = Math.sign(rel || 1) * side(u); return T.U.map(v => tidy(clamp(R.at[v.row] + side(v) * out * Math.abs(rel), .5, R.W - .5))); }
  const placed = (T, at) => ({ tapeLines: T.n, tapeLinesAt: new Date().toISOString(), tapeAt: same(at, T.usual) ? null : at.map(v => tidy(v - T.W / 2)) });
  const PLAN = { gut: 40, top: 20, h: 72, band: 26 };
  function ground(bed, now) {
    const e = eng(), W = CW() - 32, cap = e.capOf(bed) || 1, box = h('div.cc-bed', { dataset: { hook: 'cc-bed' } }), soil = e.isSoilBed(bed); let pull = null, kept = null;
    const others = x => (x && soil ? e.plantingsIn(bed.id).filter(p => p.id !== x.p.id && (!now || p.id !== now.p.id)).map(read).filter(o => o && +o.from < +(x.free || x.out) && +(o.free || 1e15) > +x.from && e.footprint(o.p, o.r) && !cross(o, x)) : []);
    /** The bed's length and who has which feet of it: only where it is shared, or part of it is empty. */
    function strip(x, mates) {
      const mine = e.footprint(x.p, x.r) || { a0: 0, a1: cap, x0: 0, x1: 1 }; if (!mates.length && mine.a1 - mine.a0 > cap - .1) return null;
      const s = h('div.cc-strip'), st = (f, c) => ({ left: f.a0 / cap * 100 + '%', width: (Math.min(cap, f.a1) - f.a0) / cap * 100 + '%', top: f.x0 * 100 + '%', height: (f.x1 - f.x0) * 100 + '%', background: c });
      for (const o of mates) { const f = e.footprint(o.p, o.r); s.append(h('button', { type: 'button', title: `${App.cropLabel(o.p)}, ${num(f.a0, 1)} to ${num(f.a1, 1)} ft`, style: st(f, mix(toneOf(o.r), '#ffffff', .6)), onclick: () => go(o.p.id) })); }
      s.append(h('i', { style: st(mine, toneOf(x.r)) })); if (now && !e.isPerennial(x.r.c)) s.append(h('button.cc-grip', { type: 'button', 'aria-label': 'Longer or shorter in the bed', title: 'Pull for the length', style: { left: mine.a1 / cap * 100 + '%' }, dataset: { grip: 'ft' } }));
      return s;
    }
    function plan(x, mates) {
      const R = rowsAcross(bed, x), T = tapeOf(x, now, R), { gut, top, h: H, band } = PLAN, L = W - gut, k = L / R.W, X = v => v * k, foot = top + H, g = S_('svg', { width: W, height: foot + (T.n ? band : 0), viewBox: `0 0 ${W} ${foot + (T.n ? band : 0)}`, role: 'group', 'aria-label': `${R.n} rows ${inch(x.r.rowSp)} apart, ${T.n ? plural(T.n, 'drip line') : 'no drip lines set'}` });
      const tick = (a, b, c, d) => g.append(S_('line', { x1: a, y1: b, x2: c, y2: d, class: 'dim' })), say = (t, a, b, m, cls) => g.append(S_('text', { x: a, y: b, 'text-anchor': m || 'middle', class: cls || '' }, t));
      g.append(S_('rect', { x: .5, y: top, width: L - 1, height: H, rx: 4, class: 'bed' }));
      // along the row the drawing is closed up where plants stand far apart, so there are always two to measure between
      const ky = Math.min(k, (H - 26) / x.r.inRow), step = x.r.inRow * ky, y0 = top + (step > H - 36 ? 13 : Math.max(8, Math.min(step / 2, 14)));
      T.at.forEach(v => { g.append(S_('line', { x1: X(v), x2: X(v), y1: top + 1, y2: foot, class: 'tape' })); for (let q = top + 7; q < foot - 5; q += Math.max(9, 12 * ky)) g.append(S_('circle', { cx: X(v), cy: q, r: 2.2, class: 'drop' })); });
      R.at.forEach((v, i) => {
        const o = i >= R.from && i < R.from + R.count ? x : mates.find(m => { const f = e.footprint(m.p, m.r), c = (i + .5) / R.n; return f.x0 <= c && f.x1 >= c && f.x1 - f.x0 < .99; }); if (!o) return;
        const t = toneOf(o.r), s = o.r.inRow * ky, rad = clamp(Math.min(s, (R.gap || 20) * k) * .28, 2, 8), dim = o === x ? 1 : .35; if (s < 4) return g.append(S_('line', { x1: X(v), x2: X(v), y1: top + 4, y2: foot - 4, stroke: t, 'stroke-width': 4, opacity: dim }));
        for (let q = y0; q < foot - 3; q += s) g.append(S_('circle', { cx: X(v), cy: q, r: rad, fill: t, opacity: dim }));
      });
      // measured on it: row to row over the first two, plant to plant at the side, and under it the inches to and from each drip line
      if (!R.fits) say(`${num(R.n)} rows need ${inch(R.need)}, the bed top is ${inch(R.W)}`, 0, 12, 'start', 'bad');
      else if (R.n > 1) { const i = clamp(R.from, 0, R.n - 2), a = X(R.at[i]), b = X(R.at[i + 1]), t = inch(x.r.rowSp), inside = b - a > wide(t) + 14; tick(a, 9, a, 17); tick(b, 9, b, 17); if (inside) { const m = (a + b) / 2, w = wide(t) / 2 + 4; tick(a, 13, m - w, 13); tick(m + w, 13, b, 13); say(t, m, 17); } else { tick(a, 13, b, 13); say(t, b + 6, 17, 'start'); } }
      const y1 = Math.min(foot - 3, y0 + step); if (step > 3) { tick(L + 4, y0, L + 10, y0); tick(L + 4, y1, L + 10, y1); tick(L + 7, y0, L + 7, y1); } say(inch(x.r.inRow), L + 13, clamp((y0 + y1) / 2 + 4, top + 10, foot), 'start');
      if (T.n) {
        const marks = [...R.at.map(v => ({ v })), ...T.at.map((v, i) => ({ v, i }))].sort((a, b) => a.v - b.v);
        R.at.forEach(v => tick(X(v), foot + 2, X(v), foot + 9));
        marks.slice(1).forEach((m, j) => { const p = marks[j]; if (m.i == null && p.i == null) return; const t = half(m.v - p.v), w = (m.v - p.v) * k; if (w > wide(t) + 1) say(t, X((m.v + p.v) / 2), foot + 22, 'middle', 'wet'); });
        say('inches', W, foot + 22, 'end', 'off');
        T.at.forEach((v, i) => { const l = i ? (T.at[i - 1] + v) / 2 * k : 0, r = i < T.n - 1 ? (T.at[i + 1] + v) / 2 * k : L, a = Math.max(l, X(v) - 22), b = Math.min(r, X(v) + 22), off = v - beside(v, R);
          g.append(S_('g', now ? { class: 'line', 'data-tape': i, tabindex: 0, role: 'slider', 'aria-label': `Drip line ${i + 1}`, 'aria-valuenow': v, 'aria-valuemin': 0, 'aria-valuemax': R.W, 'aria-valuetext': Math.abs(off) < .06 ? 'on the row' : `${half(Math.abs(off))} inches from the row` } : { class: 'line' }, S_('rect', { x: a, y: top, width: Math.max(8, b - a), height: H + band, class: 'grab' }), S_('circle', { cx: X(v), cy: foot, r: 6, class: 'knob' }))); });
      }
      kept = { R, T, k }; return g;
    }
    /** Under the drawing: how many lines, while none is set; a line that was moved, matched by the rest or put back. */
    function under(x) {
      if (!now || !kept) return null; const { R, T } = kept, p = now.p;
      if (!T.n) return h('div.cc-lines', h('span', 'Drip lines'), [1, 2, 3, 4, 5, 6].map(n => h('button', { type: 'button', 'aria-label': plural(n, 'drip line'), dataset: { hook: 'cc-lines' }, onclick: () => { if (!App.setLines(p.id, n)) C.H.draw(); } }, String(n))));
      if (x !== now || !T.moved) return null;
      const i = C.line && C.line.id === p.id && C.line.i < T.n ? C.line.i : T.at.reduce((b, v, j) => (Math.abs(v - T.usual[j]) > Math.abs(T.at[b] - T.usual[b]) ? j : b), 0), all = alike(T, R, i);
      return h('div.cc-lines', !same(all, T.at) ? h('button.w', { type: 'button', dataset: { hook: 'cc-match' }, title: 'Every line as far from its row as the one you moved', onclick: () => keep(p, placed(T, all), 'Match the drip lines') }, 'Same for every line') : null, h('button.w', { type: 'button', dataset: { hook: 'cc-usual' }, onclick: () => keep(p, placed(T, T.usual), 'Put the drip lines back') }, 'Back to usual'));
    }
    function sites(x) {
      const n = Math.max(1, Math.round(x.r.tw ? x.r.plants : x.r.len || 1)), t = toneOf(x.r), rows = x.r.tw ? 3 : n > 24 ? 3 : n > 10 ? 2 : 1, per = Math.ceil(Math.min(n, 60) / rows), hgt = rows * 18 + 6, g = S_('svg', { width: W, height: hgt, viewBox: `0 0 ${W} ${hgt}`, 'aria-hidden': 'true' }), w = Math.min(24, W / per);
      for (let i = 0; i < Math.min(n, 60); i++) { const cx = (i % per + .5) * w, cy = 12 + Math.floor(i / per) * 18; if (!x.r.tw) g.append(S_('rect', { x: cx - 8, y: cy - 7, width: 16, height: 14, rx: 3, class: 'pot' })); g.append(S_('circle', { cx, cy, r: 4.5, fill: t })); }
      return g;
    }
    function paint(x) {
      clear(box); if (!x) return; if (!soil) return box.append(sites(x)); const mates = others(x), g = plan(x, mates); UI.add(box, [strip(x, mates), h('div.cc-plan', g, kept.R.fits || !now ? h('button.cc-top', { type: 'button', 'aria-haspopup': 'dialog', dataset: { hook: 'cc-top' }, title: 'The width of the bed top. Set for every bed in one place', onclick: ev => tops(bed, ev.currentTarget) }, `bed top ${inch(kept.R.W)}`) : h('button.cc-top.bad', { type: 'button', 'aria-haspopup': 'dialog', dataset: { hook: 'cc-top' }, 'aria-label': `Bed top ${inch(kept.R.W)}, change it`, onclick: ev => tops(bed, ev.currentTarget) }, 'Bed top')), under(x)]);
      if (pull && pull.by === 'tape') { const n = g.querySelector(`[data-tape="${pull.i}"]`); if (n) n.classList.add('on'); }
      if (now && C.focus && C.focus.id === now.p.id) { const i = C.focus.i; C.focus = null; requestAnimationFrame(() => { const n = document.querySelector(`.cc-bed [data-tape="${i}"]`); if (n) n.focus({ preventScroll: true }); }); }
    }
    /** Line i laid at so many inches across, a whole number of inches from the row beside it, never past the line next to it. */
    function at_(i, v) { const { R, T } = kept, at = T.at.slice(), row = beside(v, R), lo = i ? at[i - 1] + 1 : .5, hi = i < T.n - 1 ? at[i + 1] - 1 : R.W - .5; at[i] = tidy(clamp(row + Math.round(v - row), lo, hi)); const off = at[i] - beside(at[i], R); return { at, said: Math.abs(off) < .06 ? 'On the row' : `${half(Math.abs(off))} in from the row` }; }
    if (now && soil) {
      box.addEventListener('pointerdown', ev => {
        const b = ev.target.closest('[data-grip]'), t = ev.target.closest('[data-tape]'); if (!(b || t) || ev.button) return;
        if (b) pull = { by: 'ft' }; else { const i = +t.dataset.tape, s = box.querySelector('svg').getBoundingClientRect(); pull = { by: 'tape', i, from: kept.T.at.slice(), left: s.left, grab: (ev.clientX - s.left) / kept.k - kept.T.at[i], base: kept }; t.classList.add('on'); }
        box.setPointerCapture(ev.pointerId); ev.preventDefault();
      });
      box.addEventListener('pointermove', ev => {
        if (!pull) return; let change, said;
        if (pull.by === 'ft') { const b = box.getBoundingClientRect(), f = e.footprint(now.p, now.r), to = clamp(Math.round((ev.clientX - b.left) / b.width * cap), Math.ceil(f.a0) + 1, cap); change = root.LRFPanels.edit.length(e, now.p, to - f.a0)[0]; said = `${num(to - f.a0, 1)} ft`; }
        else { kept = pull.base; const q = at_(pull.i, (ev.clientX - pull.left) / kept.k - pull.grab); change = same(q.at, pull.from) ? null : placed(pull.base.T, q.at); said = q.said; }
        if (said === pull.said && !!change === !!pull.change) return; pull.said = said; pull.change = change; const x = change ? read(after(now.p, change)) : now; if (x) C.live(x, said);
      });
      box.addEventListener('pointerup', () => { if (!pull) return; const d = pull; pull = null; if (d.change && d.by === 'ft' && held(now, d.change)) return; if (d.by === 'tape') C.line = { id: now.p.id, i: d.i }; if (d.change) keep(now.p, d.change, d.by === 'ft' ? 'Change length' : 'Move a drip line'); else C.live(now); });
      box.addEventListener('pointercancel', () => { if (pull) { pull = null; C.live(now); } });
      box.addEventListener('keydown', ev => { const t = ev.target.closest('[data-tape]'), d = { ArrowLeft: -1, ArrowRight: 1 }[ev.key]; if (!t || !d) return; ev.preventDefault(); ev.stopPropagation(); const i = +t.dataset.tape, q = at_(i, kept.T.at[i] + d); if (same(q.at, kept.T.at)) return; C.line = C.focus = { id: now.p.id, i }; keep(now.p, placed(kept.T, q.at), 'Move a drip line'); });
    }
    paint(now); return { box, paint, lines: x => (soil ? tapeOf(x, now, rowsAcross(bed, x)) : null), shape: () => kept };
  }

  // ── the width of every bed's top, in one place: one for the farm, a garden's or a bed's own where it differs ──
  let sheet = null; const fold = () => { if (sheet) { sheet.remove(); sheet = null; } };
  document.addEventListener('pointerdown', ev => { if (sheet && !sheet.contains(ev.target) && !ev.target.closest('.cc-top, .toast, [class*=toast]')) fold(); }, true);
  document.addEventListener('keydown', ev => { if (sheet && ev.key === 'Escape') { ev.stopPropagation(); fold(); } }, true);
  function tops(bed, anchor) {
    if (sheet) return fold(); const e = eng(), plan = () => App.state.plan, soil = () => plan().beds.filter(b => b.active !== false && b.w > 0 && e.isSoilBed(b)), openG = new Set(bed ? [bed.gardenId] : []);
    const card = document.querySelector('.lrf-card:has(> .cc)'), box = sheet = h('div.cc-tops', { role: 'dialog', 'aria-label': 'Bed tops', dataset: { hook: 'cc-tops' } }), list = h('div.cc-toplist');
    const set = (kind, before, key, v, name) => { const n = v === '' ? null : Math.round(+v * 2) / 2; if (n != null && !(n >= 6 && n <= 120)) return paint(); if ((sized(before[key]) || null) === n) return; const next = { ...before }; if (n == null) delete next[key]; else next[key] = n; App.commit(n == null ? `${name}: bed top as the rest` : `${name}: bed top ${inch(n)}`, [{ kind, before, after: next }], { unchecked: true }); paint(); };
    const field = (label, own, rest, save, key) => { const i = h('input', { type: 'number', min: 6, max: 120, step: 'any', value: own || '', placeholder: rest || '', 'aria-label': `${label}, bed top in inches`, dataset: { top: key } }); i.onchange = () => save(i.value); i.onkeydown = ev => { if (ev.key === 'Enter') { ev.preventDefault(); i.blur(); } }; return i; };
    function paint() {
      const at = list.scrollTop, farm = TOP.farm(), F = sized(farm.bedTopIn), beds = soil(), gardens = (plan().gardens || []).filter(g => beds.some(b => b.gardenId === g.id)); clear(list);
      UI.add(list, [h('div.cc-toprow.farm', h('b', 'Every bed'), field('Every bed', F, F ? '' : '', v => set('settings', TOP.farm(), 'bedTopIn', v, 'Every bed'), 'farm'))]);
      for (const g of gardens) {
        const mine = beds.filter(b => b.gardenId === g.id).sort((a, b) => String(a.bed).localeCompare(String(b.bed), 'en', { numeric: true })), G = sized(g.topIn), was = [...new Set(mine.map(b => b.w * 12))], odd = mine.filter(b => sized(b.topIn)).length, on = openG.has(g.id);
        list.append(h('div.cc-toprow', h('button', { type: 'button', 'aria-expanded': String(on), dataset: { garden: g.id }, onclick: () => { if (on) openG.delete(g.id); else openG.add(g.id); paint(); } }, svg(DOWN, '.cc-down'), h('span', g.name), odd ? h('small', plural(odd, 'bed') + (odd === 1 ? ' differs' : ' differ')) : null), field(g.name, G, F || (was.length === 1 ? was[0] : ''), v => set('garden', TOP.garden(g.id), 'topIn', v, g.name), 'g:' + g.id)));
        if (on) list.append(h('div.cc-topbeds', mine.map(b => h('div' + (bed && b.id === bed.id ? '.here' : ''), h('span', b.bed), field(placeName(b), sized(b.topIn), G || F || b.w * 12, v => set('bed', TOP.bed(b.id), 'topIn', v, placeName(b)), 'b:' + b.id)))));
      }
      list.scrollTop = at;
    }
    paint(); UI.add(box, [h('header', h('b', 'Bed tops', h('small', 'inches')), h('button.cc-back', { type: 'button', 'aria-label': 'Close', onclick: fold }, '×')), list]); document.body.append(box);
    const c = (card || anchor).getBoundingClientRect(), w = box.offsetWidth, left = c.left - w - 8; box.style.left = (left > 8 ? left : Math.max(8, (innerWidth - w) / 2)) + 'px'; box.style.top = Math.max(8, Math.min(c.top, innerHeight - box.offsetHeight - 8)) + 'px';
    const here = list.querySelector('.here'); if (here) list.scrollTop = Math.max(0, here.offsetTop - 120);
  }

  // ── a day pressed: the one calendar, which says first what the day would do ──
  const solve = (p, change, test) => { for (let n = 1; n < 400; n++) { const x = read(after(p, change(n))); if (x && test(x)) return change(n); } return null; };
  function changeDay(kind, x, anchor) {
    const p = x.p;
    if (kind === 'plant') return C.H.openCalendar(p, anchor);
    const first = kind === 'pick', from = first ? x.r.first : x.out;
    const to = v => first ? solve(p, n => ({ dtm: n, timingMode: 'manual' }), y => +y.r.first >= +E.s2d(v)) : { hw: Math.max(1, E.dayDiff(E.s2d(v), x.r.first) + 1), harvestMode: 'window' };
    C.H.pickDay(anchor, { title: first ? 'First pick' : 'Last pick', sub: App.cropLabel(p), value: E.d2s(from), min: E.d2s(E.addDays(first ? x.from : x.r.first, 1)),
      says: v => { const y = read(after(p, to(v))); if (!y) return ['That day cannot be worked out.']; const w = worth(y.p, y.r); return [h('p', h('b', day(E.s2d(v)))), h('p', first ? `${plural(E.dayDiff(y.r.first, y.from), 'day')} in the bed before picking` : `Picked for ${plural(y.r.harvestDays, 'day')}`), h('p', `Bed ready ${y.free ? day(y.free) : 'later'}`), w ? h('p', w.amount) : null]; },
      pick: v => keep(p, to(v), first ? 'Change days to harvest' : 'Change harvest days') });
  }
  function sowDay(p, x, anchor) {
    C.H.pickDay(anchor, { title: 'Sow on', sub: App.cropLabel(p), value: E.d2s(x.sow), max: E.d2s(E.addDays(x.from, -1)), says: v => [h('p', h('b', day(E.s2d(v)))), h('p', `${plural(E.dayDiff(x.from, E.s2d(v)), 'day')} in the tray before planting`)], pick: v => { if (!App.planSowings([p.id], v)) C.H.draw(); } });
  }
  const go = id => { C.open = C.open === 'steps' ? 'steps' : ''; C.ask = false; C.trial = null; C.stay = id; App.select({ type: 'planting', id }); };

  // ── the name pressed: the crop's varieties, with their pictures ──
  let pop = null; const shut = () => { if (pop) { pop.remove(); pop = null; } };
  document.addEventListener('pointerdown', ev => { if (pop && !pop.contains(ev.target) && !ev.target.closest('.cc-name')) shut(); }, true);
  function varieties(p, anchor) {
    if (pop) return shut(); const e = eng(), b = anchor.getBoundingClientRect();
    const row = v => h('button', { type: 'button', role: 'menuitemradio', 'aria-checked': String((v ? v.id : null) === (p.varietyId || null)), onclick: () => { shut(); keep(p, { varietyId: v ? v.id : null, variety: null }, 'Change variety'); } }, v ? root.LRFThumbs.el({ varietyId: v.id, cropId: p.cropId, color: e.cropColor(e.crop(p.cropId)), label: v.name, size: 40 }) : h('i.cc-none'), h('span', v ? v.name : 'No variety chosen'));
    pop = h('div.cc-pop', { role: 'menu', style: { left: b.left - 8 + 'px', top: b.bottom + 4 + 'px' } }, e.varietiesOf(p.cropId).map(row), row(null)); document.body.append(pop);
    const r = pop.getBoundingClientRect(); if (r.right > innerWidth - 8) pop.style.left = innerWidth - 8 - r.width + 'px'; if (r.bottom > innerHeight - 8) pop.style.maxHeight = innerHeight - 8 - r.top + 'px';
  }

  // ── Scout: one place, at the card's foot. She tries a thing on the two pictures; it is his to keep. Every figure is the engine's ──
  const Q = s => String(s).toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9.]+/g, ' ').trim();
  const WORDS = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, ten: 10, couple: 2 };
  function understand(text, x) {
    const p = x.p, q = Q(text), e = eng(), N = '(\\d+(?:\\.\\d+)?|an?|one|two|three|four|five|six|seven|eight|ten|couple)(?: of)?', n = m => WORDS[m] || +m; let m;
    if (/^why|how come/.test(q)) return { say: why(x) };
    if ((m = q.match(new RegExp(`${N} (day|week)s? (later|earlier|sooner|back|forward|after|before)`))) || (m = q.match(new RegExp(`(?:push|delay|hold|bring|pull).*?${N} (day|week)s?`)))) {
      const back = /earlier|sooner|bring|pull|before/.test(q), k = n(m[1]) * (m[2] === 'week' ? 7 : 1) * (back ? -1 : 1);
      return { change: { date: E.d2s(E.addDays(E.s2d(p.date), k)) }, label: 'Change date' };
    }
    if (!/pick|harvest/.test(q) && (m = q.match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]* (\d{1,2})\b/))) { const d = new Date(App.planYear(), 'janfebmaraprmayjunjulaugsepoctnovdec'.indexOf(m[1]) / 3, +m[2]); return { change: { date: E.d2s(d) }, label: 'Change date' }; }
    if (/pick|harvest/.test(q) && (m = q.match(new RegExp(`${N} (day|week)s?`)))) return { change: { hw: n(m[1]) * (m[2] === 'week' ? 7 : 1), harvestMode: 'window' }, label: 'Change harvest days' };
    if (/drip|tape|line/.test(q) && e.isSoilBed(x.r.b)) {
      const R = rowsAcross(x.r.b, x), T = tapeOf(x, x, R);
      if (T.n && (m = q.match(new RegExp(`${N} (?:in|inch|inches)\\b`)))) { const d = n(m[1]), side = u => Math.sign(u.off) || (R.at[u.row] < R.W / 2 ? 1 : -1); return { change: placed(T, T.U.map(u => tidy(clamp(R.at[u.row] + side(u) * d, .5, R.W - .5)))), label: 'Move the drip lines', told: `Every line ${inch(d)} from its row` }; }
      if ((m = q.match(new RegExp(`${N} (?:drip|tape|lines?)`)))) { const c = clamp(Math.round(n(m[1])), 1, 6); return { change: { tapeLines: c, tapeLinesAt: new Date().toISOString(), tapeAt: null }, label: 'Change drip lines', told: plural(c, 'drip line') }; }
    }
    if ((m = q.match(new RegExp(`${N} (?:in|inch|inches)\\b`)))) return /row|between/.test(q) && !/in (the|a) row/.test(q) ? { change: { rowSp: n(m[1]), ...(p.tapeAt ? { tapeAt: null } : {}) }, label: 'Change row spacing' } : { change: { inRow: n(m[1]) }, label: 'Change spacing in the row' };
    if (/\bhalf\b/.test(q)) return { change: root.LRFPanels.edit.length(e, p, x.r.cap / 2)[0], label: 'Change length' };
    if (/\b(whole|full|all)\b.*\bbed\b/.test(q)) return { change: root.LRFPanels.edit.length(e, p, '')[0], label: 'Change length' };
    if ((m = q.match(new RegExp(`${N} (?:ft|feet|foot)`)))) return { change: root.LRFPanels.edit.length(e, p, n(m[1]))[0], label: 'Change length' };
    if ((m = q.match(new RegExp(`${N} rows?`)))) { const f = e.footprint(p, x.r), t = f && f.rows ? f.rows.total : x.r.rows; return { change: root.LRFRails.rowsChange(e, p, f && f.rows ? f.rows.start : 0, Math.min(t, n(m[1])), t), label: 'Change rows' }; }
    const v = e.varietiesOf(p.cropId).find(o => Q(o.name).split(' ')[0].length > 2 && q.includes(Q(o.name).replace(/ f1$/, ''))) || e.varietiesOf(p.cropId).find(o => { const w = Q(o.name).split(' ')[0]; return w.length > 3 && q.split(' ').includes(w); });
    if (v) return { change: { varietyId: v.id, variety: null }, label: 'Change variety', name: v.name };
    return null;
  }
  const why = x => { const r = x.r, d = E.dayDiff(r.first, x.from); return x.r.harvestDays > 0 ? `${day(x.from)} and ${plural(d, 'day')} is ${day(r.first)}. ${root.LRFPanels.daysSaid(eng(), x.p, r).split('. ')[0].replace(/\.$/, '')}.` : 'Nothing is picked from it.'; };
  const short = c => c.name.replace(/ \(.*\)/, '');
  const nice = r => r.c.vname || r.c.name;
  const joined = r => { const n = r.c.name.replace(/ \(.*\)/, ''); return /^(Tomato|Potato)$/.test(n) ? n.toLowerCase() + 'es' : n.toLowerCase(); };
  /** What a tried change comes to, against the plan: only what moves. */
  function told(was, x, said) {
    const a = worth(was.p, was.r), b = worth(x.p, x.r), hit = clashes(x.p, x.r), out = [];
    if (x.p.varietyId !== was.p.varietyId) out.push(nice(x.r));
    if (+x.r.first !== +was.r.first || +x.out !== +was.out) out.push(`Pick ${span(x.r.first, x.r.last)}`);
    if (a && b && a.amount !== b.amount) { const d = b.units - a.units; out.push(`${d > 0 ? '+' : '−'}${root.LRFForecast.amount(Math.abs(d), b.unit, 'produce')}`); }
    return hit.length ? { text: `Runs into the ${joined(eng().calc(hit[0].p))}`, bad: true } : { text: out.join(', ') || said || (x.r.rowSp !== was.r.rowSp ? `Rows ${inch(x.r.rowSp)} apart` : 'Nothing changes'), bad: false };
  }
  function notice(x) {
    const e = eng(), hit = clashes(x.p, x.r), warn = e.dateWarnings(x.p, x.r)[0];
    if (hit.length) {
      const o = e.calc(hit[0].p);
      for (let n = 1; n < 90; n++) for (const k of [n, -n]) { const change = { date: E.d2s(E.addDays(E.s2d(x.p.date), k)) }, y = read(after(x.p, change)); if (y && !clashes(y.p, y.r).length && !root.LRFSuccession.seasonTrouble(e, y.p, y.r)) return { bad: true, text: `In the way of the ${joined(o)}`, act: `${plural(n, 'day')} ${k > 0 ? 'later' : 'earlier'}`, change, label: 'Change date' }; }
      return { bad: true, text: `In the way of the ${joined(o)}`, act: '' };
    }
    if (warn) return { bad: true, text: UI.plainDays(warn.t) };
    const m = e.isSoilBed(x.r.b) && e.removalOf(x.p, x.r);
    if (m && m.freeFrom) { const o = C.H.openings(x.r.b).find(q => +q.opening.from >= +x.out && +q.opening.from <= +E.addDays(m.freeFrom, 2)); if (o && o.fits.length) return { text: `Then ${plural(o.opening.days, 'day')} open`, act: `${o.fits[0].crop.name.replace(/ \(.*\)/, '')} fits`, next: { opening: o.opening, fit: o.fits[0] } }; }
    return null;
  }
  function scout(x) {
    const box = h('div.cc-scout', { dataset: { hook: 'cc-scout' } }), face = svg(CREST, '.cc-crest');
    const say = (...kids) => { clear(box); UI.add(box, [face, ...kids]); };
    const offer = t => { const y = read(after(x.p, t.change)); if (!y) return say(h('p', 'That cannot be worked out here.'), again()); const s = told(x, y, t.told); C.live(y); box.dataset.state = s.bad ? 'bad' : 'try';
      const c = s.bad && nearest(x.p, t.change), hold = s.bad && clashes(y.p, y.r).length;
      say(h('p', h('b', s.text)), hold ? (!c && (C.more = pushed(x.p, t.change)) ? h('button.cc-act', { type: 'button', dataset: { hook: 'cc-act' }, onclick: () => { const m = C.more; C.ask = false; if (!App.commit('Move ' + joined(x.r) + ' and what follows', m.ops)) C.H.draw(); } }, C.more.who.length > 1 ? 'Move the rest too' : `Move the ${C.more.who[0]} too`) : c ? h('button.cc-act', { type: 'button', dataset: { hook: 'cc-act' }, onclick: () => offer({ ...t, change: c }) }, `${day(E.s2d(c.date))} fits`) : null) : h('button.cc-keep', { type: 'button', dataset: { hook: 'cc-keep' }, onclick: () => { C.ask = false; keep(x.p, t.change, t.label); } }, 'Keep'), h('button.cc-back', { type: 'button', 'aria-label': 'Put it back', title: 'Put it back', onclick: () => { C.live(x); rest(); } }, '×')); };
    const again = () => h('button.cc-back', { type: 'button', 'aria-label': 'Close', onclick: () => { C.ask = false; rest(); } }, '×');
    function ask() {
      C.ask = true; box.dataset.state = 'ask';
      const input = h('input', { type: 'text', maxLength: 160, 'aria-label': 'Tell Scout what to change', placeholder: 'A week later, drip 3 in from the rows…', dataset: { hook: 'cc-ask' }, onkeydown: ev => { ev.stopPropagation(); if (ev.key === 'Enter') { const t = understand(input.value, x); if (!t) { const s = input.value; C.ask = false; rest(); hand(s); } else if (t.say) { box.dataset.state = 'say'; say(h('p', t.say), again()); } else offer(t); } if (ev.key === 'Escape') { C.ask = false; rest(); } } });
      const mic = h('button.cc-back', { type: 'button', 'aria-label': 'Speak to Scout', title: 'Speak', onclick: () => { const b = document.getElementById('pvoice'); if (b) b.click(); } }); mic.innerHTML = MIC;
      say(input, mic); input.focus({ preventScroll: true });
    }
    const hand = s => { const b = document.getElementById('pinput'), m = document.getElementById('pmark'); if (m) m.click(); if (b) { b.value = s; b.dispatchEvent(new Event('input', { bubbles: true })); } };
    function rest() {
      const n = C.note || null; delete box.dataset.state; face.onclick = ask; face.title = 'Tell Scout what to change';
      if (!n) return say(h('button.cc-tell', { type: 'button', dataset: { hook: 'cc-tell' }, onclick: ask }, 'Tell Scout what to change'));
      box.dataset.state = n.bad ? 'bad' : 'has';
      const act = n.act ? h('button.cc-act', { type: 'button', dataset: { hook: 'cc-act' }, onpointerenter: () => { if (n.change) C.live(read(after(x.p, n.change))); }, onpointerleave: () => { if (n.change) C.live(x); }, onclick: () => { if (n.ops) { if (!App.commit(n.act, n.ops)) C.H.draw(); } else if (n.change) keep(x.p, n.change, n.label); else { C.fit = { id: n.next.opening.id, cropId: n.next.fit.crop.id }; App.select({ type: 'opening', id: n.next.opening.id, bedId: x.r.b.id }); } } }, n.act) : null;
      say(h('p', h('b', n.text)), act);
    }
    C.note = C.over && C.over.id === x.p.id ? C.over : notice(x); C.over = null; rest(); return box;
  }

  // ── the next job, and all of them where it is pressed ──
  const jobs = x => (C.open === 'work' ? h('div.cc-more', C.H.workBody(x.p, x.r), root.LRFPanels.sowingNote(x.r, x.p), eng().isPerennial(x.r.c) && !x.r.rack ? h('label.cc-box', h('span', 'Stand planted in'), root.LRFPanels.standBox(eng(), x.p, x.r, { name: 'cc-stand', onFail: C.H.draw })) : null) : null);
  const toggle = k => { C.open = C.open === k ? '' : k; C.H.draw(); };

  // ── a figure of the sheet: its name over it, a word under it; pressed, it is typed where it stands, or opens the calendar ──
  function cell(label, value, o = {}) {
    const body = [h('small', label), h('b', value), o.under != null ? h('small.u', o.under) : null], at = { dataset: { hook: 'cc-cell', cell: o.key || '' } };
    if (!o.type && !o.press) return h('div.cc-cell' + (o.off ? '.off' : ''), at, body);
    const b = h('button.cc-cell', { type: 'button', title: o.title || 'Press to change', ...at }, body);
    b.onclick = ev => { if (o.press) return o.press(ev.currentTarget);
      const input = h('input', { type: 'number', step: 'any', min: 0, value: o.type.value, 'aria-label': label }); let done = false;
      const end = ok => { if (done) return; done = true; if (ok && input.value !== String(o.type.value)) o.type.set(input.value); else if (box.isConnected) box.replaceWith(b); };
      input.onkeydown = q => { q.stopPropagation(); if (q.key !== 'Enter' && q.key !== 'Escape') return; q.preventDefault(); end(q.key === 'Enter'); if (b.isConnected) b.focus({ preventScroll: true }); }; input.onblur = () => end(true);
      const box = h('div.cc-cell.typing', h('small', label), input, o.under != null ? h('small.u', o.type.unit || '') : null); b.replaceWith(box); input.focus({ preventScroll: true }); input.select(); };
    return b;
  }
  /** The round tick of a step, on the figure it belongs to: open on the next one, filled once it is done. */
  function ticked(c, x, kind) {
    const jobs = root.LRFWeek.steps(eng(), x.p), j = jobs.find(q => q.kind === kind), next = jobs.find(q => !q.done && !q.passed && !q.skipped); if (!j || !(j.done || j === next)) return c;
    const w = C.H.jobWords(x.p, x.r, j);
    return h('div.cc-ticked', c, h('button.cc-tick', { type: 'button', 'aria-label': j.done ? `${w[1]} ${day(E.s2d(j.done))}` : `${w[1]} on…`, title: j.done ? `${w[1]} ${day(E.s2d(j.done))}` : `Next: ${w[0].toLowerCase()}. Press when it is done`, dataset: { hook: 'cc-tick', ...(j.done ? { done: '' } : {}) }, onclick: ev => (j.done ? toggle('work') : C.H.recordStep(x.p, x.r, j, ev.currentTarget)) }));
  }
  /** How it is raised, as the engine has it: the tray, pot or sheet, how many, and the day each step falls. A step it does not have is not named. */
  function raised(x) {
    const e = eng(), r = x.r, s = r.sowing, b = s && (s.batch || s), g = b && b.trayGroup, jobs = root.LRFWeek.steps(e, x.p), on = k => { const j = jobs.find(q => q.kind === k); return j ? day(j.done ? E.s2d(j.done) : j.planned) : null; }, toWork = { press: () => toggle('work'), title: 'Every step, the seed and the trays' };
    if (x.sow && s && !s.error) {
      const pots = s.medium === 'pots', wool = s.medium === 'rockwool', size = num(r.c.potSize || 4.5, 2) + ' in', up = on('potup');
      const many = num(Math.max(.1, r.trays), 1) + (wool ? ' sheet' : ' plug tray') + (r.trays > 1 ? 's' : ''), to = [`Pot up, ${size}`, `To ${size} pot`, `${size} pot`].find(t => wide(t) < (CW() - 32) / 5 - 10) || 'Pot up';
      return [cell(pots ? plural(r.cells, 'pot') : wool ? 'Rockwool' : many, pots ? size : wool ? many : `${num((s.tray || {}).cells || r.c.tray)}-cell`, { ...toWork, title: g ? 'The trays are shared with other sowings of the same day' : '' }), cell('Seeds', num(r.seeds), toWork), cell('Plants', num(r.plants), { off: true }), up ? ticked(cell(to, up, { ...toWork, title: `Potted up into ${size} pots` }), x, 'potup') : null, on('harden') ? ticked(cell('Harden off', on('harden'), toWork), x, 'harden') : null];
    }
    if (r.bulbs) { const what = r.c.id === 'potato' ? 'Seed pieces' : 'Bulbs'; return [cell('Planted', what, toWork), cell('How many', num(r.bulbs), toWork)]; }
    if (r.seeds) return [cell('Sown', 'Direct', toWork), cell(r.c.id === 'potato' ? 'Seed pieces' : 'Seeds', num(r.seeds), toWork), r.physicalLength ? cell('A row ft', num(r.seeds / Math.max(1, r.rows * r.physicalLength), 1), { off: true }) : null, cell('Plants', num(r.plants), { off: true })];
    return [cell('Planted as', r.established ? 'Standing' : 'Plants', toWork), cell('Plants', num(r.plants), toWork)];
  }

  // ── the card ──
  function crop(p, r) {
    const e = eng(), H = C.H, x = read(p), bed = r.b, P = root.LRFPanels, soil = e.isSoilBed(bed), Ed = P.edit;
    if (C.key !== p.id) { C.key = p.id; C.ask = false; C.fit = null; if (!(C.open === 'steps' && C.stay === p.id)) C.open = ''; }
    const S = chart(bed, x), G = ground(bed, x), bubble = h('span.cc-bubble', { hidden: true, role: 'status' });
    const put = (change, label) => { if (change && held(x, change)) return; if (!change || !App.updatePlanting(p.id, change, label)) H.draw(); }, one = ed => (ed ? put(...ed) : H.draw()), let_go = p.tapeAt ? { tapeAt: null } : {};
    function rows(y) {
      const w = worth(y.p, y.r), R = y.r, f = e.footprint(y.p, R), lay = f && f.rows, money = w && !w.personal ? w.units * w.price : 0, d = (a, b) => plural(E.dayDiff(a, b), 'day'), live = y !== x;
      const T = G.lines(y), wet = T && T.n, was = G.lines(x), mark = (c, moved) => { if (live && moved) c.classList.add('diff'); return c; }, base = worth(x.p, x.r);
      const unit = w && w.unit && w.unit !== 'each' ? w.unit : 'piece';
      const top = [mark(cell('Harvest', w ? w.amount : 'None'), w && base && w.amount !== base.amount), mark(cell('Revenue', w ? (w.personal ? 'Personal' : w.money) : ''), w && base && w.money !== base.money),
        w && w.price ? h('button.cc-price', { type: 'button', title: 'On Crop data', dataset: { hook: 'cc-price' }, onclick: () => H.toCropData(p, r) }, h('span', `${cash(w.price)} a ${unit}`), soil && money ? h('span', `${cash(money / R.physicalLength)} a bed ft`) : R.plants ? h('span', `${num(w.units / R.plants, 2)} a plant`) : null) : null];
      const goesIn = ticked(mark(cell(R.c.method === 'TP' || R.bulbs || y.sow ? 'Plant' : 'Sow', day(y.from), { press: a => changeDay('plant', x, a), key: 'plant', under: y.sow ? d(y.from, y.sow) : UI.DAYS[y.from.getDay()] }), +y.from !== +x.from), x, 'field');
      const when = [y.sow ? ticked(mark(cell('Sow', day(y.sow), { press: a => sowDay(p, x, a), title: 'Change the sowing day', under: UI.DAYS[y.sow.getDay()], key: 'sow' }), +y.sow !== +x.sow), x, 'sow') : null,
        goesIn,
        R.harvestDays > 0 ? mark(cell('First pick', day(R.first), { press: a => changeDay('pick', x, a), key: 'pick', under: d(R.first, y.from) }), +R.first !== +x.r.first) : cell('First pick', 'None', { off: true, under: '' }),
        R.harvestDays > 0 ? mark(cell('Last pick', day(y.out), { press: a => changeDay('out', x, a), key: 'out', under: plural(R.harvestDays, 'day') }), +y.out !== +x.out) : cell('Out', day(y.out), { off: true, under: '' }),
        cell('Bed free', y.free ? day(y.free) : 'Stays', { off: true, under: y.free ? plural(Math.max(0, E.dayDiff(y.free, y.out) - 1), 'day') : '' })];
      const lie = !soil ? [cell(R.tw ? 'Sites' : R.rack ? 'Trays' : 'Containers', num(R.tw ? R.plants : R.len)), !R.tw && R.len ? cell('Each holds', num(R.plants / R.len, 1), { off: true }) : null]
        : [mark(cell('Length', `${num(R.physicalLength, 1)} ft`, { type: { value: +num(R.physicalLength, 1).replace(/,/g, ''), set: v => one(Ed.length(e, p, v)) }, key: 'ft', title: `Of ${num(R.cap, 1)} ft. Press to change` }), R.physicalLength !== x.r.physicalLength),
          lay ? cell('Rows', `${lay.count} of ${lay.total}`, { press: () => toggle('rows'), key: 'rows' }) : mark(cell('Rows', num(R.rows), { type: { value: R.rows, set: v => put({ rowsPerBed: clamp(Math.round(+v) || 1, 1, 24), ...let_go }, 'Change rows') }, key: 'rows' }), R.rows !== x.r.rows),
          mark(cell('Row to row', inch(R.rowSp), { type: { value: R.rowSp, set: v => put({ rowSp: +v || null, ...let_go }, 'Change row spacing') }, key: 'rowSp' }), R.rowSp !== x.r.rowSp),
          mark(cell('In the row', inch(R.inRow), { type: { value: R.inRow, set: v => put({ inRow: +v || null }, 'Change spacing in the row') }, key: 'inRow' }), R.inRow !== x.r.inRow),
          !wet ? null : mark(cell('Drip lines', wet, { type: { value: wet || '', set: v => { const n = Math.round(+v); if (n >= 1 && n <= 6) { if (!App.updatePlanting(p.id, { tapeLines: n, tapeLinesAt: new Date().toISOString(), ...let_go }, 'Change drip lines')) H.draw(); } else H.draw(); } }, key: 'drip', title: 'How many, 1 to 6. Pull one on the drawing to move it' }), was && wet !== was.n)];
      return { top, when, lie };
    }
    const T = h('div.cc-five.lead'), W_ = h('div.cc-five'), R_ = h('div.cc-five'), L_ = h('div.cc-five'), fill = y => { const v = rows(y); for (const [b, k] of [[T, v.top], [W_, v.when], [R_, raised(y)], [L_, v.lie]]) { clear(b); UI.add(b, k); } };
    C.live = (y, said) => { if (!y) return; S.paint(y); G.paint(y); fill(y); bubble.hidden = !said; bubble.textContent = said || ''; }; fill(x);
    const totalRows = soil ? (e.footprint(p, r).rows || {}).total || r.rows : 0, failed = p.failed && p.failed.on;
    const extra = C.open === 'rows' && soil ? h('div.cc-more', P.rowPicker(p, e.footprint(p, r), totalRows, (c, l) => { if (!App.updatePlanting(p.id, c, l)) H.draw(); })) : C.open === 'several' ? h('div.cc-more', P.severalPart(e, p, r, H.draw), P.matesBox(e, p)) : null;
    return shell([
      h('header.cc-head', root.LRFThumbs.el({ varietyId: p.varietyId, cropId: p.cropId, color: e.cropColor(r.c), label: nice(r), size: 52 }),
        h('div.cc-title', h('button.cc-name' + ((r.c.vname || r.c.name).length > 22 ? '.long' : ''), { type: 'button', 'aria-haspopup': 'menu', dataset: { hook: 'cc-name' }, title: 'Change the variety', onclick: ev => varieties(p, ev.currentTarget) }, words(r.c.vname || r.c.name)), h('p', `${r.c.vname ? short(r.c) + ', ' : ''}${App.bedLabel(bed)}`)), H.dots(() => menu(p, bed)), H.cross(), bubble),
      failed ? h('div.cc-failed', h('b', `Failed ${day(E.s2d(failed))}`), h('button.cc-act', { type: 'button', onclick: () => App.markFailed(p.id, null) }, 'Take the mark off')) : null,
      T, h('div.cc-time', S.head, S.box, W_), R_, h('div.cc-lie', G.box, L_), extra, jobs(x), scout(x)], S);
  }
  function menu(p, bed) {
    const a = C.H.plantingMenu(p), b = C.H.bedMenu(bed), take = ['succession', 'fail', 'wait'], items = a.items.filter(i => i && take.includes(i[0]));
    return { title: a.title, sub: App.bedLabel(bed), items: [...items, eng().isSoilBed(bed) ? ['several', 'Several varieties in this bed…', () => toggle('several')] : null, eng().isSoilBed(bed) ? ['tops', 'Bed tops…', () => tops(bed, C.box)] : null, ['use', root.LRFForecast.useOf(eng(), p).personal ? 'Count it as sold' : 'For personal use', () => App.setUse('planting', [p.id], root.LRFForecast.useOf(eng(), p).personal ? 'commercial' : 'personal')], null, ...b.items.filter(i => i && ['layout', 'water'].includes(i[0])), App.state.view === 'map' ? null : ['map', 'Show on the Map', () => { App.setView('map'); C.H.openBedFromMap(bed.id, p.id); }], null, ...a.items.filter(i => i && i[0] === 'remove')].filter((i, k, l) => i || (k && l[k - 1])) };
  }
  const words = t => { const w = String(t).split(' '), last = w.pop(); return [w.length ? w.join(' ') + ' ' : '', h('span.cc-last', last, svg(DOWN, '.cc-down'))]; };
  const shell = (kids, S) => { const box = C.box = h('div.cc', { dataset: { hook: 'cc' } }, kids); if (S) queueMicrotask(() => { const w = box.parentElement; while (w && w.scrollHeight > w.clientHeight + 1 && S.fewer()); }); return [box]; };

  /** Open ground: the same sheet, and what fits as a table. One pointed at is tried on the drawings; one pressed stays, and is planted. */
  function bare(bed, o, fits) {
    const e = eng(), H = C.H, S = chart(bed, null, o), G = ground(bed, null), key = 'open ' + o.id; C.note = null;
    if (C.key !== key) { C.key = key; if (!C.fit || C.fit.id !== o.id) C.fit = null; C.sort = ''; }
    const list = fits.map(t => { const x = read(t.p), w = worth(x.p, x.r); return { t, x, w, cash: w && !w.personal ? w.units * w.price : 0 }; }); if (C.sort === 'cash') list.sort((a, b) => b.cash - a.cash); if (C.sort === 'first') list.sort((a, b) => a.x.r.first - b.x.r.first);
    let sel = C.fit && list.find(q => q.t.crop.id === C.fit.cropId) || null; const W_ = h('div.cc-five'), L_ = h('div.cc-five'), lie = h('div.cc-lie', G.box, L_), add = h('button.cc-add', { type: 'button', dataset: { hook: 'cc-add' }, onclick: () => { if (!sel) return; const q = { ...sel.t.p, id: App.uid() }; C.fit = null; if (App.addPlantings([q], `Plant ${sel.t.crop.name}`, { page: true })) App.select({ type: 'planting', id: q.id }); } }), addrow = h('div.cc-scout', add);
    const best = list.find(q => !q.t.frost && !q.t.rotation && (q.t.covered == null || q.t.covered < .25)), foot = best ? h('div.cc-scout', { dataset: { hook: 'cc-scout', state: 'has' } }, svg(CREST, '.cc-crest'), h('p', h('b', short(best.t.crop)), h('small', best.t.covered < .05 || best.t.covered == null ? 'None in the plan then' : 'Little of it in the plan then')), h('button.cc-act', { type: 'button', onpointerenter: () => show(best, true), onpointerleave: () => show(sel, true), onclick: () => press(best) }, 'Try it')) : null;
    const show = (q, peek) => {
      S.paint(q ? q.x : null); G.paint(q ? q.x : null); clear(W_); clear(L_); if (!peek) lie.hidden = !q; const x = q && q.x, d = (a, b) => plural(E.dayDiff(a, b), 'day');
      UI.add(W_, x ? [cell('Sow', day(x.sow || x.from), { under: x.sow ? 'in trays' : 'direct' }), cell('Plant', day(x.from), { under: x.sow ? d(x.from, x.sow) : '' }), cell('First pick', day(x.r.first), { under: d(x.r.first, x.from) }), cell('Last pick', day(x.out), { under: plural(x.r.harvestDays, 'day') }), cell('Bed free', x.free ? day(x.free) : 'Stays', { under: '' })] : [cell('Free from', day(o.from), { under: UI.DAYS[o.from.getDay()] }), cell('Until', day(o.to), { under: UI.DAYS[o.to.getDay()] }), cell('Open', plural(o.days, 'day'), { under: '' }), cell('Length', `${num(o.length, 1)} ft`, { under: '' }), cell('Fit', plural(list.length, 'crop'), { under: '' })]);
      if (x) UI.add(L_, [cell('Rows', num(x.r.rows)), cell('Row to row', inch(x.r.rowSp)), cell('In the row', inch(x.r.inRow)), cell('Plants', num(x.r.plants)), cell('A bed ft', q.cash ? cash(q.cash / x.r.physicalLength) : '')]);
      addrow.hidden = !sel; if (foot) foot.hidden = !!sel; if (sel) add.textContent = `Plant ${short(sel.t.crop).toLowerCase()}`; for (const b of body.children) b.setAttribute('aria-pressed', String(!!sel && b.dataset.crop === sel.t.crop.id));
    };
    const press = q => { sel = sel === q ? null : q; C.fit = sel ? { id: o.id, cropId: q.t.crop.id } : null; show(sel); };
    const by = (k, w, cls) => h('button' + (cls || ''), { type: 'button', 'aria-pressed': String((C.sort || '') === k), title: k ? 'Sort by this' : 'What the plan has least of first', onclick: () => { C.sort = k; H.draw(); } }, w);
    const body = h('div.cc-table', list.map(q => h('button.cc-tr', { type: 'button', 'aria-pressed': 'false', dataset: { hook: 'cc-fit', crop: q.t.crop.id }, onpointerenter: ev => { if (ev.pointerType === 'mouse') show(q, true); }, onpointerleave: () => show(sel, true), onclick: () => press(q) }, root.LRFThumbs.el({ cropId: q.t.crop.id, color: e.cropColor(q.t.crop), label: q.t.crop.name, size: 28 }), h('span', short(q.t.crop)), h('span', day(q.x.r.first)), h('span', q.w ? q.w.amount : ''), h('b', q.w && !q.w.personal ? q.w.money : ''))));
    const card = shell([h('header.cc-head.bare', h('div.cc-title', h('h2', App.bedLabel(bed)), h('p', `${num(bed.w, 1)} × ${num(bed.l, 1)} ft, open`)), H.dots(() => ({ title: App.bedLabel(bed), sub: '', items: H.bedMenu(bed).items.filter(i => i && i[0] !== 'open') })), H.cross()),
      h('div.cc-time', S.box, W_), lie, list.length ? h('div', h('div.cc-tr.th', by('', 'What fits', '.wide'), by('first', 'First pick'), h('span', 'Harvest'), by('cash', 'Revenue')), body) : h('p.cc-none-fit', 'Too short for any crop on your list.'), foot, addrow]);
    show(sel); return card;
  }
  /** What a pick opens: the crop itself; for a bed, what stands in it on the map's day, else its open ground then, else what comes next. */
  function parts(what, H) {
    C.H = H; const e = eng();
    if (what.kind === 'planting') return crop(what.p, what.r);
    const bed = what.bed; if (!bed || !e.isSoilBed(bed)) return null;
    const list = H.openings(bed);
    if (what.kind === 'opening') { const o = list.find(q => q.opening.id === App.state.sel.id); if (o) return bare(bed, o.opening, o.fits); }
    const d = +App.state.date, all = e.plantingsIn(bed.id).map(read).filter(Boolean).sort((a, b) => a.from - b.from), inIt = all.find(q => +q.from <= d && d < +(q.free || 1e15));
    if (inIt) return crop(inIt.p, inIt.r);
    const o = list.find(q => +q.opening.from <= d && d <= +q.opening.to) || list[0]; if (o) return bare(bed, o.opening, o.fits);
    const next = all.find(q => +q.from > d) || all[all.length - 1]; return next ? crop(next.p, next.r) : null;
  }
  root.LRFCropCard = { parts, state: C, understand, read, usual, rowsAcross, tapeOf, alike, topOf, tops };
})(window);
