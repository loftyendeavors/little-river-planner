/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* The crop card, design round 10 (Dec 22, 2026): one card for a bed and what grows in it. Its harvest and revenue; one picture of the
 * year, with this planting in its bed among its crop's other sowings, on one line of months; how it is raised; the bed seen across its
 * width, every drip line in inches from the rows beside it; the next job; Scout. A drawing: js/card.js hands it the pick and its own helpers. */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, E = root.LRFEngine, { h, clear, day, num, span } = UI, DAY = 864e5;
  const C = { open: '', ask: false, trial: null, fit: null, key: '', H: null, line: null, focus: null };
  const CW = () => Math.min(384, root.innerWidth - 24);
  const IN = () => CW() - 32;   // inside the card's margins: both plates and both lines of figures are this wide
  const PAD = 12, INNER = () => IN() - 2 * PAD;   // inside a plate: the year's track and the bed's top, both white, are this wide and stand on the same two edges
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
  /** How far a colour stands from white, as contrast is counted; and the crop's own colour, deepened until it is seen there. */
  const onWhite = c => { const n = (/^rgb/.test(c) ? c.match(/\d+/g).map(Number) : [1, 3, 5].map(i => parseInt(hexOf(c).slice(i, i + 2), 16))).map(v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return 1.05 / (.2126 * n[0] + .7152 * n[1] + .0722 * n[2] + .05); };
  const seen = (t, least = 3) => { let c = t; for (let k = 1; k < 12 && onWhite(c) < least; k++) c = mix(t, '#13241c', k * .07); return c; };
  const grown = t => { let k = .52; while (k > 0 && onWhite(mix(t, '#ffffff', k)) < 1.35) k -= .06; return mix(t, '#ffffff', Math.max(0, k)); };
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
  const LANE = 36, ROW = 17, HEAD = 28, YEAR = 110;
  function chart(bed, now, open) {
    const e = eng(), W = INNER(), year = App.planYear(), Y0 = +new Date(year, 0, 1), Y1 = +new Date(year + 1, 0, 1), box = h('div.gc-year', { dataset: { hook: 'gc-season' } }), plate = h('div.gc-plate', box);
    const crew = now ? sowings(now.p) : null, mates = e.plantingsIn(bed.id).filter(p => !now || p.id !== now.p.id).map(read).filter(Boolean);
    let shown = [];
    const pick = () => { shown = crew ? crew.list.map((s, k) => ({ s, k })).filter(q => C.open === 'steps' || q.k === crew.i) : []; }; pick();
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
      return h('button.gc-step', { type: 'button', dataset: { hook: 'gc-step' }, title: `${App.cropLabel(x.p)}: in ${day(x.from)}, ${x.r.harvestDays > 0 ? 'first picking ' + day(x.r.first) + ', ' : ''}${s.all.map(y => placeName(y.r.b)).join(', ')}`, style: { top: top + 'px', height: ROW + 'px' }, onclick: () => go_(s) },
        h('i.g', { style: { left: f + 'px', width: Math.max(1, z - f) + 'px', background: grown(t) } }), h('i.p', { style: { left: q + 'px', width: z - q + 'px', background: t } }), h('span', { style: st }, h('b', when), full ? ' ' + where : null));
    }
    /** The bed itself through the year: what stood in it before, this planting, what comes after. The bar is pulled for when, its end for how long. */
    function lane(x, top) {
      const g = h('div.gc-lane' + (x && onWhite(toneOf(x.r)) < 2 ? '.pale' : ''), { style: { top: top + 'px', height: LANE + 'px' } }), near = mates.filter(o => +(o.free || Y1) > win.a && +o.from < win.z && (!now || meets(o, x))); let lo = W, hi = 0; const taken = (l, r) => { lo = Math.min(lo, l); hi = Math.max(hi, r); };
      for (const o of near) {
        const t = seen(toneOf(o.r), 2), l = X(o.from), r = X(o.free || win.z), w = r - l; if (w < 2) continue; taken(l, r); const name = short(o.r.c);
        g.append(h('button.gc-near', { type: 'button', title: `${App.cropLabel(o.p)}, ${span(o.from, o.out)}`, style: { left: l + 'px', width: w + 'px', background: `linear-gradient(90deg, ${mix(t, '#ffffff', .8)} ${clamp(X(o.r.harvestDays > 0 ? o.r.first : o.out) - l, 0, w)}px, ${mix(t, '#ffffff', .62)} 0)` }, dataset: { hook: 'gc-near', planting: o.p.id }, onclick: () => go(o.p.id) }, w > 16 + wide(name) ? h('span', name) : null));
      }
      if (x) {
        const t = toneOf(x.r), l = X(x.from), first = X(x.r.harvestDays > 0 ? x.r.first : x.out), end = Math.max(l + 4, X(E.addDays(x.out, 1))), free = X(x.free || win.z), tray = x.sow ? X(x.sow) : l; taken(Math.min(tray, l), Math.max(end, free));
        if (x.sow) g.append(h('i.gc-tray', { title: `In the nursery from ${day(x.sow)}`, style: { left: tray + 'px', width: Math.max(3, l - tray) + 'px', '--tone': t } }));
        const bar = h('div.gc-bar', { style: { left: l + 'px', width: end - l + 'px' }, dataset: { hook: 'gc-bar' }, title: 'Pull it to move it' }, h('i', { style: { left: 0, width: first - l + 'px', background: grown(t) } }), h('i', { style: { left: first - l + 'px', right: 0, background: t } }));
        if (now && x.r.harvestDays > 0 && !x.r.tw && !e.isPerennial(x.r.c)) bar.append(h('button.gc-end', { type: 'button', 'aria-label': 'Picked for longer or shorter', title: 'Pull for how long it is picked', dataset: { grip: 'end', ...(end - first < 16 ? { slim: '' } : {}) } }));
        g.append(bar); if (x.free && free - end > 1) g.append(h('i.gc-rest', { style: { left: end + 'px', width: free - end + 'px', '--tone': t }, title: `Bed ready ${day(x.free)}` }));
        for (const o of near) { const a = Math.max(+o.from, +x.from), b = Math.min(+(o.free || win.z), +(x.free || win.z)); if (b > a && cross(o, x)) g.append(h('i.gc-clash', { style: { left: X(a) + 'px', width: X(b) - X(a) + 'px' } })); }
      } else if (open) { const l = X(open.from), r = X(E.addDays(open.to, 1)); taken(l, r); g.append(h('div.gc-hole', { style: { left: l + 'px', width: r - l + 'px' } }, r - l > 90 ? `Open ${plural(open.days, 'day')}` : null)); }
      return g;
    }
    /** Every week from the crop's first pick to its last: picked from, or nothing to pick, said where it falls. */
    function weeks(x, top) {
      const list = crew.list.map(s => (s.all.some(q => q.p.id === now.p.id) ? [...(s.all.length > 1 ? [s.all.find(q => q.p.id !== now.p.id)] : []), x] : [s.x])).flat().filter(q => q.r.harvestDays > 0); if (list.length < 2) return null;
      const wk = 7 * DAY, lo = Math.min(...list.map(q => +q.r.first)), hi = Math.min(Y1, Math.max(...list.map(q => +q.out))), runs = [], d0 = new Date(lo), t = toneOf(now.r); d0.setDate(d0.getDate() - (d0.getDay() + 6) % 7); d0.setHours(0, 0, 0, 0);
      for (let w = d0, k = 0; +w <= hi && k < 60; k++) { const n = new Date(w); n.setDate(n.getDate() + 7); const on = list.some(q => +q.r.first < +n && +q.out >= +w), r = runs[runs.length - 1]; if (r && r.on === on) { r.b = +n; r.n++; } else runs.push({ on, a: +w, b: +n, n: 1 }); w = n; }
      const g = h('div.gc-weeks', { dataset: { hook: 'gc-weeks' }, style: { top: top + 'px' } }, h('i.no', { style: { left: X(lo) + 'px', width: Math.max(2, X(hi + DAY) - X(lo)) + 'px' } })); let empty = 0;
      for (const r of runs) { const l = X(Math.max(r.a, lo)), w = Math.max(3, X(Math.min(r.b, hi + DAY)) - l); if (!r.on) empty += r.n; g.append(h('i' + (r.on ? '.on' : '.gap'), { title: r.on ? `Picked ${span(new Date(Math.max(r.a, lo)), new Date(Math.min(r.b - DAY, hi)))}` : `Nothing to pick ${span(new Date(r.a), new Date(r.b - DAY))}`, style: { left: l + 'px', width: w + 'px', background: r.on ? grown(t) : null } })); }
      if (x.r.harvestDays > 0) { const l = X(x.r.first); g.append(h('i.on.own', { style: { left: l + 'px', width: Math.max(3, X(Math.min(+x.out + DAY, win.z)) - l) + 'px', background: t } })); }
      for (const q of new Set(crew.list.filter((_, k) => k !== crew.i).map(q => q.x).filter(q => q.r.harvestDays > 0).map(q => Math.round(X(q.r.first))))) g.append(h('i.dot', { style: { left: q + 'px', background: seen(t, 2.2) } }));
      g.append(h('p', h('span', `Picking, all ${num(crew.list.length)} sowings`), empty ? h('span', `${plural(empty, 'week')} without`) : null)); g.dataset.empty = empty; return g;
    }
    function paint(x) {
      const parts = [], single = !crew, drop = single ? 14 : 0; let top = HEAD + drop;   // one sowing alone: the same plate, its bar midway
      for (let d = new Date(win.a), k = 0; +d < win.z; d = new Date(d.getFullYear(), d.getMonth() + 1, 1), k++) { const l = X(d), w = X(new Date(d.getFullYear(), d.getMonth() + 1, 1)) - l, m = UI.MONTHS[d.getMonth()]; parts.push(h('i.gc-month', { style: { left: l + 'px', width: w + 'px', top: drop + 6 + 'px' } }, h('b', w > 25 ? m.slice(0, 3) : m[0]))); }
      const bed_ = () => { parts.push(h('i.gc-track', { style: { top: top + 'px', height: LANE + 'px' } }), lane(x, top)); for (let d = new Date(win.a); +d < win.z; d = new Date(d.getFullYear(), d.getMonth() + 1, 1)) if (+d > win.a) parts.splice(-1, 0, h('i.gc-mark', { style: { left: X(d) + 'px', top: top + 'px', height: LANE + 'px' } })); top += LANE; };
      if (!crew) bed_();
      for (const { s, k } of shown) if (k === crew.i) { if (k !== shown[0].k) top += 6; bed_(); top += 6; } else { parts.push(thin(s, top)); top += ROW; }
      const w = crew && weeks(x, top + 4); if (w) { parts.push(w); top += 40; } else if (crew) top += 4; top = Math.max(top, YEAR);
      const pin = App.state.date; if (+pin > win.a && +pin < win.z) parts.push(h('i.gc-pin', { style: { left: X(pin) + 'px', top: HEAD + drop - 2 + 'px', height: (crew && C.open === 'steps' ? top - 40 - HEAD : LANE) + 4 + 'px' }, title: `The map's day, ${day(pin)}` }));
      clear(box); box.style.height = top + 'px'; UI.add(box, parts);
    }
    if (now && !now.r.tw) {
      let pull = null;
      box.addEventListener('pointerdown', ev => { const end = ev.target.closest('.gc-end'), bar = ev.target.closest('.gc-bar'); if (ev.button || !(end || bar)) return; pull = { x: ev.clientX, end: !!end, n: 0 }; box.setPointerCapture(ev.pointerId); ev.preventDefault(); });
      box.addEventListener('pointermove', ev => {
        if (!pull) return; const n = Math.round((ev.clientX - pull.x) / perDay); if (n === pull.n) return; pull.n = n;
        const change = pull.end ? { hw: Math.max(1, now.r.harvestDays + n), harvestMode: 'window' } : { date: E.d2s(E.addDays(E.s2d(now.p.date), n)) }, x = read(after(now.p, change));
        if (!x) return; pull.change = change; box.classList.add('pulling'); C.live(x, pull.end ? `Last picking ${day(x.out)}` : `${day(x.from)}, ${plural(Math.abs(n), 'day')} ${n > 0 ? 'later' : 'earlier'}`, { on: box, x: ev.clientX, up: -4 });
      });
      const drop = () => { if (!pull) return; const d = pull; pull = null; box.classList.remove('pulling'); if (d.n && d.change && held(now, d.change)) return; if (d.n && d.change) keep(now.p, d.change, d.end ? 'Change harvest days' : 'Change date'); else C.live(now); };
      box.addEventListener('pointerup', drop); box.addEventListener('pointercancel', () => { if (pull) { pull = null; box.classList.remove('pulling'); C.live(now); } });
    }
    paint(now);
    let head = null;
    if (crew) { const n = crew.list.length, ys = crew.list.flatMap(s => s.all).map(x => e.yieldOf(x.p, x.r)).filter(Boolean), sum = ys.reduce((k, y) => k + y.units, 0), nav = (d, w, s) => h('button.gc-back', { type: 'button', 'aria-label': w, title: w, disabled: !crew.list[crew.i + d], onclick: () => go_(crew.list[crew.i + d]) }, svg(DOWN, s));
      head = h('div.gc-crophead', nav(-1, 'The sowing before', '.gc-prev'), h('button.gc-all', { type: 'button', 'aria-pressed': String(C.open === 'steps'), title: `${C.open === 'steps' ? 'Only this one' : `All ${n} on the months`}${ys.length ? `, ${root.LRFForecast.amount(sum, ys[0].unit, 'produce')} together` : ''}`, dataset: { hook: 'gc-all' }, onclick: () => toggle('steps') }, `Sowing ${crew.i + 1} of ${n}`), nav(1, 'The next sowing', '.gc-next')); }
    return { box: plate, paint, head };
  }

  // ── its bed, seen across its width: the rows, the drip lines between them, and the inches from each line to the row beside it ──
  /** The width of a bed's top, in inches: the bed's own, else the one set for every bed, and never wider than the bed. Both are set in Edit layout. */
  const sized = v => (Number.isFinite(v) && v > 0 ? v : null), bedNow = b => App.state.plan.beds.find(q => q.id === b.id) || b;
  const topOf = b => Math.min(b.w * 12, sized(bedNow(b).topIn) || sized((App.state.plan.settings || {}).bedTopIn) || b.w * 12);
  const editTop = (bed, p) => root.LRFMapEdit.open({ bedId: bed.id, returnToBed: true, returnToPlanting: p && p.id, field: 'leTop' });
  /** Where the rows lie across the bed's top, in inches from its edge, and whether they fit at the spacing asked for: where they do not, they are drawn as far apart as the bed allows. */
  function rowsAcross(bed, x) {
    const W = topOf(bed), f = eng().footprint(x.p, x.r), n = f && f.rows ? f.rows.total : Math.max(1, x.r.rows || 1), need = (n - 1) * x.r.rowSp, fits = need <= W + .1, gap = n < 2 ? 0 : fits ? x.r.rowSp : Math.max(W / n, (W - 9) / (n - 1)), a = (W - (n - 1) * gap) / 2;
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
  const PLAN = { h: 138, top: 26, strip: 38, foot: 12, gutter: 52, right: 58 };   // the plate's height never changes; the gutter at the bed's end holds the drip lines' knobs and inches, the ground at the right the inches between rows
  function ground(bed, now) {
    const e = eng(), W = INNER(), cap = e.capOf(bed) || 1, box = h('div.gc-bed', { dataset: { hook: 'gc-bed' } }), soil = e.isSoilBed(bed); let pull = null, kept = null;
    const others = x => (x && soil ? e.plantingsIn(bed.id).filter(p => p.id !== x.p.id && (!now || p.id !== now.p.id)).map(read).filter(o => o && +o.from < +(x.free || x.out) && +(o.free || 1e15) > +x.from && e.footprint(o.p, o.r) && !cross(o, x)) : []);
    /** The bed's length and who has which feet of it: only where it is shared, or part of it is empty. */
    function strip(x, mates) {
      const mine = e.footprint(x.p, x.r) || { a0: 0, a1: cap, x0: 0, x1: 1 }; if (!mates.length && mine.a1 - mine.a0 > cap - .1) return null;
      const s = h('div.gc-strip'), st = (f, c) => ({ left: f.a0 / cap * 100 + '%', width: (Math.min(cap, f.a1) - f.a0) / cap * 100 + '%', top: f.x0 * 100 + '%', height: (f.x1 - f.x0) * 100 + '%', background: c });
      for (const o of mates) { const f = e.footprint(o.p, o.r); s.append(h('button', { type: 'button', title: `${App.cropLabel(o.p)}, ${num(f.a0, 1)} to ${num(f.a1, 1)} ft`, style: st(f, mix(toneOf(o.r), '#ffffff', .6)), onclick: () => go(o.p.id) })); }
      s.append(h('i', { style: st(mine, toneOf(x.r)) })); if (now && !e.isPerennial(x.r.c)) s.append(h('button.gc-grip', { type: 'button', 'aria-label': 'Longer or shorter in the bed', title: 'Pull for the length', style: { left: mine.a1 / cap * 100 + '%' }, dataset: { grip: 'ft' } }));
      return s;
    }
    /** The bed looked down on as it lies in the field: its rows run along it, from its end at the left, to one scale both ways, so every plant stands at its true spacing. A long bed runs on past the plate and its rows fade out; a short one ends where it ends. Each drip line runs out past the bed's end to its knob and its inches from the row beside it. */
    function plan(x, mates) {
      const R = rowsAcross(bed, x), T = tapeOf(x, now, R), wideIn = IN(), tall = PLAN.h, Y0 = strip(x, mates) ? PLAN.strip : PLAN.top, H = tall - PLAN.foot, k = (H - Y0) / R.W, Y = v => Y0 + v * k, x0 = T.n ? PLAN.gutter : PAD, id = `gc-top-${++uid}`, across = R.n > 1;
      const bedEnd = x0 + cap * 12 * k, runs = bedEnd > wideIn - PAD, cropEnd = x0 + Math.min(cap, x.r.physicalLength || cap) * 12 * k, room = wideIn - (across ? PLAN.right : PAD), fades = cropEnd > room, end = Math.min(cropEnd, room);
      const g = S_('svg', { width: wideIn, height: tall, viewBox: `0 0 ${wideIn} ${tall}`, role: 'group', 'aria-label': `${R.n} rows ${inch(x.r.rowSp)} apart, ${T.n ? plural(T.n, 'drip line') : 'no drip lines set'}` });
      g.append(S_('defs', {}, S_('linearGradient', { id: id + 's', x1: 0, x2: 0, y1: 0, y2: 1 }, S_('stop', { offset: 0, class: 'soil-edge' }), S_('stop', { offset: .16, class: 'soil' }), S_('stop', { offset: .84, class: 'soil' }), S_('stop', { offset: 1, class: 'soil-edge' })),
        S_('linearGradient', { id: id + 'f', gradientUnits: 'userSpaceOnUse', x1: end - 36, x2: end, y1: 0, y2: 0 }, S_('stop', { offset: 0, 'stop-color': '#fff' }), S_('stop', { offset: 1, 'stop-color': '#000' })), S_('mask', { id: id + 'm', maskUnits: 'userSpaceOnUse', x: 0, y: 0, width: wideIn, height: tall }, S_('rect', { width: fades ? end : wideIn, height: tall, fill: fades ? `url(#${id}f)` : '#fff' }))));
      g.append(S_('rect', { x: x0, y: Y0, width: (runs ? wideIn + 20 : bedEnd) - x0, height: H - Y0, rx: 8, class: 'ground', fill: `url(#${id}s)` }));
      const into = S_('g', {}), crop_ = S_('g', { class: 'crop' }), gap = (R.gap || R.W), near = T.n ? Math.min(...T.usual.map(v => Math.abs(v - beside(v, R))).filter(v => v > .1), 1e3) * k : 1e3; let first = x0, st = 1, wide_ = 2;
      R.at.forEach((v, i) => {
        const o = i >= R.from && i < R.from + R.count ? x : mates.find(m => { const f = e.footprint(m.p, m.r), c = (i + .5) / R.n; return f.x0 <= c && f.x1 >= c && f.x1 - f.x0 < .99; }); if (!o) return;
        const t = seen(toneOf(o.r), 2.9), s = Math.max(.6, o.r.inRow * k), own = Math.min(o.r.inRow, gap) * k, r = Math.max(1.5, Math.min(own * .37, 15, Math.max(near - (own < 14 ? 1.6 : 3.5), own * (own < 14 ? .26 : .16)))), a = x0 + Math.max(r + 6, s / 2), row = S_('g', { opacity: o === x ? 1 : .4 }); if (o === x) { first = a; st = s; wide_ = r; }
        row.append(S_('line', { x1: x0 + 5, x2: end, y1: Y(v), y2: Y(v), stroke: t, 'stroke-width': 1, opacity: .45, mask: `url(#${id}m)` })); const skip = Math.max(1, Math.ceil(1.5 / s));   // plants closer than a pixel and a half are a line, not a thousand dots
        for (let q = a; q < end - (fades ? r : r / 2); q += s * skip) { const left = fades ? clamp((end - q - r) / 52, .12, 1) : 1; row.append(S_('circle', { cx: +q.toFixed(1), cy: +Y(v).toFixed(1), r: +r.toFixed(1), fill: t, ...(left < 1 ? { 'fill-opacity': +left.toFixed(2) } : {}) })); } crop_.append(row);
      }); into.append(crop_);
      const tapes = S_('g', { mask: `url(#${id}m)` }); T.at.forEach((v, i) => tapes.append(S_('line', { x1: x0 - 12, x2: end, y1: Y(v), y2: Y(v), class: 'tape', 'data-of': i }))); g.append(tapes, into);   // the plants stand over the tape, as leaves do
      // the inches keep clear of each other where lines lie close; the knobs stay on their lines
      const off = T.at.map(v => v - beside(v, R)), ys = T.at.map(Y), closest = Math.min(...ys.slice(1).map((y, i) => y - ys[i]), 99), knob = clamp(closest / 2 - .5, 2.5, 5.5), lay = ys.slice(); for (let n = 0; n < 40; n++) for (let i = 1; i < lay.length; i++) { const d = 12 - (lay[i] - lay[i - 1]); if (d > 0) { lay[i - 1] -= d / 2; lay[i] += d / 2; } }
      T.at.forEach((v, i) => { const a = i ? (ys[i - 1] + ys[i]) / 2 : ys[i] - 14, b = i < T.n - 1 ? (ys[i + 1] + ys[i]) / 2 : ys[i] + 14, top = Math.max(a, ys[i] - 14), said = half(Math.abs(off[i]));
        g.append(S_('g', { class: 'line', 'data-of': i, ...(now ? { 'data-tape': i, tabindex: 0, role: 'slider', 'aria-orientation': 'vertical', 'aria-label': `Drip line ${i + 1}`, 'aria-valuenow': v, 'aria-valuemin': 0, 'aria-valuemax': R.W, 'aria-valuetext': Math.abs(off[i]) < .06 ? 'on the row' : `${said} inches from the row` } : {}) }, S_('title', {}, 'Pull it, or press to type its inches from the row'), S_('rect', { x: 2, y: top, width: x0 + 14, height: Math.max(6, Math.min(b, ys[i] + 14) - top), rx: 4, class: 'grab' }), S_('circle', { cx: x0 - 13, cy: ys[i], r: knob, class: 'knob' }), S_('text', { x: x0 - 22, y: lay[i] + 4, 'text-anchor': 'end', class: 'wet' }, `${said} in`))); });
      const off_ = R.fits ? '' : ' bad'; let a = first; while (a < x0 + 26 && st > 0) a += st; const tight = st < 14, y1 = Y(R.at[Math.min(R.from, R.n - 1)]);
      if (a + st < end) { if (!tight) for (const q of [a, a + st]) g.append(S_('line', { x1: q, x2: q, y1: Y0 - 7, y2: y1 - wide_ - 2, class: 'dim-ext' })); g.append(measure(a, a + st, Y0 - 11, inch(x.r.inRow), false, wideIn, 'inRow')); }
      if (across) { const j = clamp(R.from, 0, R.n - 2), at = Math.min(end + 12, wideIn - 46); g.append(measure(Y(R.at[j]), Y(R.at[j + 1]), at, inch(x.r.rowSp), true, 1, 'rowSp', off_)); }
      kept = { R, T, k, Y, x0, inRow: a + st < end }; return g;
    }
    /** A length measured: a line with an arrow at both ends and the inches on it; where two marks stand too close for that, the arrows point in from outside. Pressed, its figure under the drawing is typed. */
    function measure(a, b, at, word, up, room, key, cls = '', turned = false) {
      const g = S_('g', { class: 'dim' + cls, 'data-dim': key, 'aria-hidden': 'true' }), w = wide(word), line = (p, q) => g.append(S_('line', up ? { x1: at, x2: at, y1: p, y2: q } : { x1: p, x2: q, y1: at, y2: at })), head = (p, d) => g.append(S_('path', { d: up ? `M${at - 3} ${p - 4 * d}L${at} ${p}L${at + 3} ${p - 4 * d}` : `M${p - 4 * d} ${at - 3}L${p} ${at}L${p - 4 * d} ${at + 3}` }));
      const text = (x, anchor) => g.append(S_('text', { x, y: (up ? (a + b) / 2 : at) + 4, 'text-anchor': anchor }, word)), tight = b - a < 14;
      if (tight) { line(a - 10, a); line(b, b + 10); head(a, 1); head(b, -1); } else { const m = (a + b) / 2, h_ = w / 2 + 4; if (!up && b - a >= w + 28) { line(a, m - h_); line(m + h_, b); } else line(a, b); head(a, -1); head(b, 1); }
      if (turned) { const m = (a + b) / 2, x = at + room * 9; g.append(S_('text', { x, y: m, transform: `rotate(-90 ${x} ${m})`, 'text-anchor': 'middle', 'dominant-baseline': 'central' }, word)); }
      else if (up) text(at + room * 7, room > 0 ? 'start' : 'end'); else if (!tight && b - a >= w + 28) text((a + b) / 2, 'middle'); else { const x = b + (tight ? 14 : 6); x + w < room - 4 ? text(x, 'start') : text(a - (tight ? 14 : 6), 'end'); }
      if (now) g.addEventListener('click', () => { const n = C.box.querySelector(`.gc-lie [data-cell="${key}"]`); if (n && n.click) n.click(); });
      return g;
    }
    /** Under the drawing, once a line was moved: the rest matched to it, or all put back. */
    function under(x) {
      if (!now || !kept) return null; const { R, T } = kept, p = now.p;
      if (!T.n) return null;
      if (x !== now || !T.moved) return null;
      const i = C.line && C.line.id === p.id && C.line.i < T.n ? C.line.i : T.at.reduce((b, v, j) => (Math.abs(v - T.usual[j]) > Math.abs(T.at[b] - T.usual[b]) ? j : b), 0), all = alike(T, R, i);
      return h('div.gc-lines', !same(all, T.at) ? h('button.w', { type: 'button', dataset: { hook: 'gc-match' }, title: 'Every line as far from its row as the one you moved', onclick: () => keep(p, placed(T, all), 'Match the drip lines') }, 'Same for every line') : null, h('button.w', { type: 'button', dataset: { hook: 'gc-usual' }, onclick: () => keep(p, placed(T, T.usual), 'Put the drip lines back') }, 'Back to usual'));
    }
    /** A tower's sites on its white face, or its containers standing on the floor: the plate, the white and the plants of a bed. */
    function sites(x) {
      const n = Math.max(1, Math.round(x.r.tw ? x.r.plants : x.r.len || 1)), t = seen(toneOf(x.r), 2.2), H = PLAN.h, many = Math.min(n, 60), rows = [1, 2, 3, 4].reduce((b, r) => { const z = q => Math.min(52, W / Math.ceil(many / q), (H - 2 * PAD) / q) * (many % q ? .7 : 1); return z(r) > z(b) + .5 ? r : b; }, 1), per = Math.ceil(many / rows), g = S_('svg', { width: IN(), height: H, viewBox: `0 0 ${IN()} ${H}`, 'aria-hidden': 'true' }), w = Math.min(52, W / per), tall = Math.min(44, (H - 2 * PAD) / rows), x0 = (IN() - w * per) / 2, y0 = (H - tall * rows) / 2, own = clamp(Math.min(w, tall) * .42, 4, 19), tw = x.r.tw;
      if (tw) g.append(S_('rect', { x: PAD, y: PAD, width: W, height: H - 2 * PAD, rx: 8, class: 'face' }));
      for (let i = 0; i < many; i++) { const cx = x0 + (i % per + .5) * w, cy = y0 + (Math.floor(i / per) + .5) * tall, r = tw ? own * .82 : own * .7; if (!tw) g.append(S_('circle', { cx, cy, r: own, class: 'face' })); g.append(S_('circle', { cx, cy, r, fill: t })); }
      return g;
    }
    function paint(x) {
      clear(box); if (!x) return; if (!soil) return box.append(h('div.gc-plate.gc-plan', sites(x))); const mates = others(x), g = plan(x, mates); UI.add(box, [h('div.gc-plate.gc-plan', g, strip(x, mates)), under(x)]);
      if (pull && pull.by === 'tape') { const n = g.querySelector(`[data-tape="${pull.i}"]`); if (n) n.classList.add('on'); }
      if (now && C.focus && C.focus.id === now.p.id) { const i = C.focus.i; C.focus = null; requestAnimationFrame(() => { const n = document.querySelector(`.gc-bed [data-tape="${i}"]`); if (n) n.focus({ preventScroll: true }); }); }
    }
    /** Line i laid at so many inches across, a whole number of inches from the row beside it, never past the line next to it. */
    function at_(i, v) { const { R, T } = kept, at = T.at.slice(), row = beside(v, R), lo = i ? at[i - 1] + 1 : .5, hi = i < T.n - 1 ? at[i + 1] - 1 : R.W - .5; at[i] = tidy(clamp(row + Math.round(v - row), lo, hi)); const off = at[i] - beside(at[i], R); return { at, said: Math.abs(off) < .06 ? 'On the row' : `${half(Math.abs(off))} in from the row` }; }
    /** A line pressed, not pulled: its inches from its row are typed where they stand, on the side it lies. */
    function typeLine(i) {
      const { R, T, Y, x0 } = kept, row = beside(T.at[i], R), side = Math.sign(T.at[i] - row) || 1, was = half(Math.abs(T.at[i] - row)), plate = box.querySelector('.gc-plan'); let done = false;
      const n = h('input.gc-inches', { type: 'number', step: .5, min: 0, value: was, 'aria-label': `Drip line ${i + 1}, inches from its row`, style: { top: Y(T.at[i]) - 10 + 'px', width: x0 - 12 + 'px' } });
      const end = ok => { if (done) return; done = true; const v = +n.value, lo = i ? T.at[i - 1] + 1 : .5, hi = i < T.n - 1 ? T.at[i + 1] - 1 : R.W - .5; n.remove(); if (!ok || n.value === '' || !(v >= 0) || String(v) === String(was)) return; const at = T.at.slice(); at[i] = tidy(clamp(row + side * v, lo, hi)); C.line = { id: now.p.id, i }; keep(now.p, placed(T, at), 'Move a drip line'); };
      n.onkeydown = q => { q.stopPropagation(); if (q.key === 'Enter' || q.key === 'Escape') { q.preventDefault(); end(q.key === 'Enter'); } }; n.onblur = () => end(true); plate.append(n); n.focus({ preventScroll: true }); n.select();
    }
    if (now && soil) {
      // a finger on a knob pulls the line; anywhere else on the bed it scrolls the card
      box.addEventListener('touchstart', ev => { if (ev.target.closest('[data-tape]')) ev.preventDefault(); }, { passive: false });
      box.addEventListener('pointerdown', ev => {
        const b = ev.target.closest('[data-grip]'), t = ev.target.closest('[data-tape]'); if (!(b || t) || ev.button) return;
        if (b) pull = { by: 'ft' }; else { const i = +t.dataset.tape; pull = { by: 'tape', i, from: kept.T.at.slice(), y: ev.clientY, fine: ev.pointerType === 'touch' ? 2.5 : 1, base: kept }; t.classList.add('on'); }
        box.setPointerCapture(ev.pointerId); ev.preventDefault();
      });
      box.addEventListener('pointermove', ev => {
        if (!pull) return; let change, said;
        if (pull.by === 'ft') { const b = (box.querySelector('.gc-strip') || box).getBoundingClientRect(), f = e.footprint(now.p, now.r), to = clamp(Math.round((ev.clientX - b.left) / b.width * cap), Math.ceil(f.a0) + 1, cap); change = root.LRFPanels.edit.length(e, now.p, to - f.a0)[0]; said = `${num(to - f.a0, 1)} ft`; }
        else { kept = pull.base; const q = at_(pull.i, pull.from[pull.i] + (ev.clientY - pull.y) / kept.k / pull.fine); if (Math.abs(ev.clientY - pull.y) > 3) pull.went = true; change = same(q.at, pull.from) ? null : placed(pull.base.T, q.at); said = q.said; }
        if (said === pull.said && !!change === !!pull.change) return; pull.said = said; pull.change = change; const x = change ? read(after(now.p, change)) : now; if (x) C.live(x, said, pull.by === 'ft' ? { on: box, x: ev.clientX, up: 16 } : { on: null });
      });
      box.addEventListener('pointerup', () => { if (!pull) return; const d = pull; pull = null; if (d.change && d.by === 'ft' && held(now, d.change)) return; if (d.by === 'tape' && !d.went && !d.change) { C.live(now); return typeLine(d.i); } if (d.by === 'tape') C.line = { id: now.p.id, i: d.i }; if (d.change) keep(now.p, d.change, d.by === 'ft' ? 'Change length' : 'Move a drip line'); else C.live(now); });
      box.addEventListener('pointercancel', () => { if (pull) { pull = null; C.live(now); } });
      box.addEventListener('keydown', ev => { const t = ev.target.closest('[data-tape]'), d = { ArrowUp: -1, ArrowLeft: -1, ArrowDown: 1, ArrowRight: 1 }[ev.key]; if (t && ev.key === 'Enter') { ev.preventDefault(); return typeLine(+t.dataset.tape); } if (!t || !d) return; ev.preventDefault(); ev.stopPropagation(); const i = +t.dataset.tape, q = at_(i, kept.T.at[i] + d); if (same(q.at, kept.T.at)) return; C.line = C.focus = { id: now.p.id, i }; keep(now.p, placed(kept.T, q.at), 'Move a drip line'); });
    }
    paint(now); return { box, paint, lines: x => (soil ? tapeOf(x, now, rowsAcross(bed, x)) : null), shape: () => kept };
  }

  // ── a day pressed: the one calendar, which says first what the day would do ──
  const solve = (p, change, test) => { for (let n = 1; n < 400; n++) { const x = read(after(p, change(n))); if (x && test(x)) return change(n); } return null; };
  function changeDay(kind, x, anchor) {
    const p = x.p;
    if (kind === 'plant') return C.H.openCalendar(p, anchor);
    const first = kind === 'pick', from = first ? x.r.first : x.out;
    const to = v => first ? solve(p, n => ({ dtm: n, timingMode: 'manual' }), y => +y.r.first >= +E.s2d(v)) : { hw: Math.max(1, E.dayDiff(E.s2d(v), x.r.first) + 1), harvestMode: 'window' };
    C.H.pickDay(anchor, { title: first ? 'First picking' : 'Last picking', sub: App.cropLabel(p), value: E.d2s(from), min: E.d2s(E.addDays(first ? x.from : x.r.first, 1)),
      says: v => { const y = read(after(p, to(v))); if (!y) return ['That day cannot be worked out.']; const w = worth(y.p, y.r); return [h('p', h('b', day(E.s2d(v)))), h('p', first ? `${plural(E.dayDiff(y.r.first, y.from), 'day')} in the bed before picking` : `Picked for ${plural(y.r.harvestDays, 'day')}`), h('p', `Bed ready ${y.free ? day(y.free) : 'later'}`), w ? h('p', w.amount) : null]; },
      pick: v => keep(p, to(v), first ? 'Change days to harvest' : 'Change harvest days') });
  }
  function sowDay(p, x, anchor) {
    C.H.pickDay(anchor, { title: 'Sow on', sub: App.cropLabel(p), value: E.d2s(x.sow), max: E.d2s(E.addDays(x.from, -1)), says: v => [h('p', h('b', day(E.s2d(v)))), h('p', `${plural(E.dayDiff(x.from, E.s2d(v)), 'day')} in the tray before planting`)], pick: v => { if (!App.planSowings([p.id], v)) C.H.draw(); } });
  }
  const go = id => { C.open = C.open === 'steps' ? 'steps' : ''; C.ask = false; C.trial = null; C.stay = id; App.select({ type: 'planting', id }); };

  // ── the name pressed: the crop's varieties, with their pictures ──
  let uid = 0, pop = null; const shut = () => { if (pop) { pop.remove(); pop = null; } };
  document.addEventListener('pointerdown', ev => { if (pop && !pop.contains(ev.target) && !ev.target.closest('.gc-name')) shut(); }, true);
  function varieties(p, anchor) {
    if (pop) return shut(); const e = eng(), b = anchor.getBoundingClientRect();
    const row = v => h('button', { type: 'button', role: 'menuitemradio', 'aria-checked': String((v ? v.id : null) === (p.varietyId || null)), onclick: () => { shut(); keep(p, { varietyId: v ? v.id : null, variety: null }, 'Change variety'); } }, v ? root.LRFThumbs.el({ varietyId: v.id, cropId: p.cropId, color: e.cropColor(e.crop(p.cropId)), label: v.name, size: 40 }) : h('i.gc-none'), h('span', v ? v.name : 'No variety chosen'));
    pop = h('div.gc-pop', { role: 'menu', style: { left: b.left - 8 + 'px', top: b.bottom + 4 + 'px' } }, e.varietiesOf(p.cropId).map(row), row(null)); document.body.append(pop);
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
  /** The crop of its own family that stood in this bed last. */
  const mateBefore = x => eng().plantingsIn(x.p.bedId).filter(q => q.id !== x.p.id).map(read).filter(o => o && +o.from < +x.from && o.r.c.family === x.r.c.family && o.r.c.id !== x.r.c.id).sort((a, b) => b.from - a.from)[0];
  /** The engine's sentence where a button beside it says the day to move to: the rule alone. */
  const rule = t => UI.plainDays(t).replace(/^(\w+)-season field planting starts (.+?) here; this goes in .+$/, '$1-season crops go out from $2').replace(/^Outdoor planting ends (.+?); this goes in .+$/, 'Outdoor planting ends $1').replace(/^Goes out .+?, before the last-frost planning date (.+?) in .+$/, 'Frost is possible until $1');
  function notice(x) {
    const n = pressing(x); if (!eng().isSoilBed(x.r.b)) return n; const R = rowsAcross(x.r.b, x); if (R.fits) return n;
    const text = `${num(R.n)} rows need ${inch(R.need)}, the bed top is ${inch(R.W)}`; if (n && n.bad) return { ...n, more: `Rows need ${inch(R.need)}, the top is ${inch(R.W)}` };
    return { bad: true, text, act: 'Bed top', top: true };
  }
  function pressing(x) {
    const e = eng(), hit = clashes(x.p, x.r), warn = e.dateWarnings(x.p, x.r)[0];
    if (hit.length) {
      const o = e.calc(hit[0].p);
      for (let n = 1; n < 90; n++) for (const k of [n, -n]) { const change = { date: E.d2s(E.addDays(E.s2d(x.p.date), k)) }, y = read(after(x.p, change)); if (y && !clashes(y.p, y.r).length && !root.LRFSuccession.seasonTrouble(e, y.p, y.r)) return { bad: true, text: `In the way of the ${joined(o)}`, act: `${plural(n, 'day')} ${k > 0 ? 'later' : 'earlier'}`, change, label: 'Change date' }; }
      return { bad: true, text: `In the way of the ${joined(o)}`, act: '' };
    }
    if (warn) {
      for (let n = 1; n < 45; n++) for (const k of [n, -n]) { const change = { date: E.d2s(E.addDays(E.s2d(x.p.date), k)) }, y = read(after(x.p, change)); if (y && !e.dateWarnings(y.p, y.r).length && !clashes(y.p, y.r).length && y.r.harvestDays >= x.r.harvestDays * .8) return { bad: true, text: rule(warn.t), act: `Move to ${day(E.s2d(change.date))}`, change, label: 'Change date' }; }
      return { bad: true, text: UI.plainDays(warn.t) };
    }
    const kin = e.warnings(x.p, x.r).find(w => w.k === 'rotation'); if (kin) { const o = mateBefore(x); return { bad: false, text: `Same family as the ${o ? joined(o.r) : 'crop'} before it`, act: '' }; }
    const m = e.isSoilBed(x.r.b) && e.removalOf(x.p, x.r);
    if (m && m.freeFrom) { const o = C.H.openings(x.r.b).find(q => +q.opening.from >= +x.out && +q.opening.from <= +E.addDays(m.freeFrom, 2)); if (o && o.fits.length) return { text: `Then ${plural(o.opening.days, 'day')} open`, act: `${o.fits[0].crop.name.replace(/ \(.*\)/, '')} fits`, next: { opening: o.opening, fit: o.fits[0] } }; }
    return null;
  }
  function scout(x) {
    const box = h('div.gc-scout', { dataset: { hook: 'gc-scout' } }), face = svg(CREST, '.gc-crest');
    const say = (...kids) => { clear(box); UI.add(box, [face, ...kids]); };
    const offer = t => { const y = read(after(x.p, t.change)); if (!y) return say(h('p', 'That cannot be worked out here.'), again()); const s = told(x, y, t.told); C.live(y); box.dataset.state = s.bad ? 'bad' : 'try';
      const c = s.bad && nearest(x.p, t.change), hold = s.bad && clashes(y.p, y.r).length;
      say(h('p', h('b', s.text)), hold ? (!c && (C.more = pushed(x.p, t.change)) ? h('button.gc-act', { type: 'button', dataset: { hook: 'gc-act' }, onclick: () => { const m = C.more; C.ask = false; if (!App.commit('Move ' + joined(x.r) + ' and what follows', m.ops)) C.H.draw(); } }, C.more.who.length > 1 ? 'Move the rest too' : `Move the ${C.more.who[0]} too`) : c ? h('button.gc-act', { type: 'button', dataset: { hook: 'gc-act' }, onclick: () => offer({ ...t, change: c }) }, `${day(E.s2d(c.date))} fits`) : null) : h('button.gc-keep', { type: 'button', dataset: { hook: 'gc-keep' }, onclick: () => { C.ask = false; keep(x.p, t.change, t.label); } }, 'Keep'), h('button.gc-back', { type: 'button', 'aria-label': 'Put it back', title: 'Put it back', onclick: () => { C.live(x); rest(); } }, '×')); };
    const again = () => h('button.gc-back', { type: 'button', 'aria-label': 'Close', onclick: () => { C.ask = false; rest(); } }, '×');
    function ask() {
      C.ask = true; box.dataset.state = 'ask';
      const input = h('input', { type: 'text', maxLength: 160, 'aria-label': 'Tell Scout what to change', placeholder: 'A week later, drip 3 in from the rows…', dataset: { hook: 'gc-ask' }, onkeydown: ev => { ev.stopPropagation(); if (ev.key === 'Enter') { const t = understand(input.value, x); if (!t) { const s = input.value; C.ask = false; rest(); hand(s); } else if (t.say) { box.dataset.state = 'say'; say(h('p', t.say), again()); } else offer(t); } if (ev.key === 'Escape') { C.ask = false; rest(); } } });
      const mic = h('button.gc-back', { type: 'button', 'aria-label': 'Speak to Scout', title: 'Speak', onclick: () => { const b = document.getElementById('pvoice'); if (b) b.click(); } }); mic.innerHTML = MIC;
      say(input, mic); input.focus({ preventScroll: true });
    }
    const hand = s => { const b = document.getElementById('pinput'), m = document.getElementById('pmark'); if (m) m.click(); if (b) { b.value = s; b.dispatchEvent(new Event('input', { bubbles: true })); } };
    function rest() {
      const n = C.note || null; delete box.dataset.state; face.onclick = ask; face.title = 'Tell Scout what to change';
      if (!n) return say(h('button.gc-tell', { type: 'button', dataset: { hook: 'gc-tell' }, onclick: ask }, 'Tell Scout what to change'));
      box.dataset.state = n.bad ? 'bad' : 'has';
      const act = n.act ? h('button.gc-act' + (n.top ? '.gc-top' : ''), { type: 'button', dataset: { hook: 'gc-act' }, onpointerenter: () => { if (n.change) C.live(read(after(x.p, n.change))); }, onpointerleave: () => { if (n.change) C.live(x); }, onclick: () => { if (n.top) editTop(x.r.b, x.p); else if (n.ops) { if (!App.commit(n.act, n.ops)) C.H.draw(); } else if (n.change) keep(x.p, n.change, n.label); else { C.fit = { id: n.next.opening.id, cropId: n.next.fit.crop.id }; App.select({ type: 'opening', id: n.next.opening.id, bedId: x.r.b.id }); } } }, n.act) : null;
      say(h('p', h('b', n.text), n.more ? h('button.gc-top', { type: 'button', title: 'The bed top is set in Edit layout', onclick: () => editTop(x.r.b, x.p) }, n.more) : null), act);
    }
    C.note = C.over && C.over.id === x.p.id ? C.over : notice(x); C.over = null; rest(); return box;
  }

  // ── the next job, and all of them where it is pressed ──
  function jobs(x, one) {
    if (C.open !== 'work') return null; const e = eng(), r = x.r, w = worth(x.p, r), soil = e.isSoilBed(r.b), unit = w && w.unit && w.unit !== 'each' ? w.unit : 'piece';
    const rest = [soil ? cell('Length', `${num(r.physicalLength, 1)} ft`, { type: { value: +num(r.physicalLength, 1).replace(/,/g, ''), set: v => one(root.LRFPanels.edit.length(e, x.p, v)) }, key: 'ft', title: `Of ${num(r.cap, 1)} ft. Press to change` }) : null, cell('Bed free', x.free ? day(x.free) : 'Stays', { off: true }), ...raised(x),
      w && w.price ? cell(`Price a ${unit}`, cash(w.price), { press: () => C.H.toCropData(x.p, r), title: 'On Crop data', key: 'price' }) : null, w && w.price && !w.personal && soil ? cell('A bed ft', cash(w.units * w.price / r.physicalLength), { off: true }) : null];
    const body = C.H.workBody(x.p, r), steps = body.find(n => n.matches('.schedule')), seed = body.find(n => n.matches('.card-sow')), at = k => steps && steps.querySelector(`[data-job="${k}"]`), up = at('potup'), home = at('sow') || at('field');
    if (seed && home) home.append(seed); if (up) up.querySelector('span').firstChild.after(`, ${num(r.c.potSize || 4.5, 2)} in`);
    return h('div.gc-more', h('div.gc-five', rest), body.filter(n => n !== seed || !home), root.LRFPanels.sowingNote(r, x.p), e.isPerennial(r.c) && !r.rack ? h('label.gc-box', h('span', 'Stand planted in'), root.LRFPanels.standBox(e, x.p, r, { name: 'gc-stand', onFail: C.H.draw })) : null);
  }
  /** What it is sown in, in a word or two, said with the sowing day. */
  function vessel(x) { const s = x.r.sowing; if (!s || s.error) return ''; return s.medium === 'pots' ? `${num(x.r.c.potSize || 4.5, 2)} in pots` : s.medium === 'rockwool' ? 'rockwool' : `${num((s.tray || {}).cells || x.r.c.tray)}-cell`; }
  const rate = r => (r.physicalLength && r.seeds ? `${num(r.seeds / Math.max(1, r.rows * r.physicalLength), 1)} a ft` : '');
  /** What is planted out: the pot it was moved up to where it has one, else how many plants. */
  function goes(x) { const up = root.LRFWeek.steps(eng(), x.p).some(j => j.kind === 'potup'); return up ? `${num(x.r.c.potSize || 4.5, 2)} in pots` : x.r.plants ? plural(Math.round(x.r.plants), 'plant') : ''; }
  const toggle = k => { C.open = C.open === k ? '' : k; C.H.draw(); if (C.open && C.open !== 'steps') requestAnimationFrame(() => { const m = document.querySelector('.gc-more'); if (m) m.scrollIntoView({ block: 'start', behavior: still() ? 'auto' : 'smooth' }); }); };

  // ── a figure of the sheet: its name over it, a word under it; pressed, it is typed where it stands, or opens the calendar ──
  function cell(label, value, o = {}) {
    const c = cell_(label, value, o); if (o.warn) c.classList.add('warn'); return c;
  }
  function cell_(label, value, o) {
    const body = [h('small', label), h('b', value), o.under != null ? h('small.u', o.under) : null], at = { dataset: { hook: 'gc-cell', cell: o.key || '' } };
    if (!o.type && !o.press) return h('div.gc-cell' + (o.off ? '.off' : ''), at, body);
    const b = h('button.gc-cell' + (o.off ? '.off' : ''), { type: 'button', title: o.title || 'Press to change', ...at }, body);
    b.onclick = ev => { if (o.press) return o.press(ev.currentTarget);
      const input = h('input', { type: 'number', step: 'any', min: 0, value: o.type.value, 'aria-label': label }); let done = false;
      const end = ok => { if (done) return; done = true; if (ok && input.value !== String(o.type.value)) o.type.set(input.value); else if (box.isConnected) box.replaceWith(b); };
      input.onkeydown = q => { q.stopPropagation(); if (q.key !== 'Enter' && q.key !== 'Escape') return; q.preventDefault(); end(q.key === 'Enter'); if (b.isConnected) b.focus({ preventScroll: true }); }; input.onblur = () => end(true);
      const box = h('div.gc-cell.typing', h('small', label), input, o.under != null ? h('small.u', o.type.unit || '') : null); b.replaceWith(box); input.focus({ preventScroll: true }); input.select(); };
    return b;
  }
  /** The round tick of a step, on the figure it belongs to: open on the next one, filled once it is done. */
  function ticked(c, x, kind) {
    const jobs = root.LRFWeek.steps(eng(), x.p), j = jobs.find(q => q.kind === kind), next = jobs.find(q => !q.done && !q.passed && !q.skipped); if (!j || !(j.done || (j === next && +j.planned <= Date.now() + 7 * DAY))) return c;
    const w = C.H.jobWords(x.p, x.r, j);
    return h('div.gc-ticked', c, h('button.gc-tick', { type: 'button', 'aria-label': j.done ? `${w[1]} ${day(E.s2d(j.done))}` : `${w[1]} on…`, title: j.done ? `${w[1]} ${day(E.s2d(j.done))}` : `Next: ${w[0].toLowerCase()}. Press when it is done`, dataset: { hook: 'gc-tick', ...(j.done ? { done: '' } : {}) }, onclick: ev => (j.done ? toggle('work') : C.H.recordStep(x.p, x.r, j, ev.currentTarget)) }));
  }
  /** How many it takes, as the engine has it. What the face of the card or a step already says is not said again. */
  function raised(x) {
    const r = x.r, s = r.sowing, g = s && (s.batch || s).trayGroup, off = { off: true }, plants = (x.sow || r.c.method === 'TP' || r.bulbs) && /plant/.test(goes(x)) ? null : cell('Plants', num(r.plants), off);   // on the card's face where it is planted out
    if (x.sow && s && !s.error) return [cell(s.medium === 'pots' ? 'Pots' : s.medium === 'rockwool' ? 'Sheets' : 'Plug trays', num(s.medium === 'pots' ? r.cells : Math.max(.1, r.trays), 1), { ...off, title: g ? 'Its share: the trays are shared with other sowings of the same day' : '' }), cell('Seeds', num(r.seeds), off), plants];
    if (r.bulbs) return [cell(r.c.id === 'potato' ? 'Seed pieces' : 'Bulbs', num(r.bulbs), off)];
    if (r.seeds) return [plants];
    return [plants];
  }

  // ── what moved, moves: the bars, the drip lines and the card's own height go from where they stood to where they stand. DESIGN.md's one speed and easing; nothing for a computer that asks for less ──
  const still = () => root.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let pace; const go240 = (n, frames, o) => { if (!pace) { const c = getComputedStyle(document.documentElement); pace = { duration: parseFloat(c.getPropertyValue('--speed-move')) || 240, easing: c.getPropertyValue('--ease').trim() || 'ease-out' }; } return n.animate(frames, { ...pace, ...o }); };
  const PARTS = ['.gc-track', '.gc-bar', '.gc-bar i:first-child', '.gc-bar i:nth-child(2)', '.gc-rest', '.gc-tray', '.gc-weeks', '.gc-weeks .own', '.gc-year', '.gc-pin'], EDGES = ['left', 'top', 'width', 'height'];
  function pose(box) {
    const at = {}; for (const q of PARTS) { const n = box.querySelector(q); if (!n) continue; at[q] = {}; for (const k of EDGES) if (n.style[k] && n.style[k] !== '0px') at[q][k] = n.style[k]; }
    return { at, tapes: [...box.querySelectorAll('.tape')].map(n => +n.getAttribute('y1')), plants: (box.querySelector('.gc-plan .crop') || {}).innerHTML || '' };
  }
  /** Called once the new card stands: from the pose before to this one. Another crop's pictures come up in place; the same crop's slide. */
  function moved(was, box, key) {
    const now = pose(box); C.pose = { ...now, ...key }; if (!was || still()) return; const same_ = was.crop === key.crop;
    if (!same_) { for (const n of box.querySelectorAll('.gc-plate > *')) go240(n, [{ opacity: 0 }, { opacity: 1 }]); return; }
    for (const q of PARTS) { const a = was.at[q], b = now.at[q], n = box.querySelector(q); if (!a || !b) continue; const k = EDGES.filter(e => a[e] && b[e] && a[e] !== b[e]); if (k.length) go240(n, [Object.fromEntries(k.map(e => [e, a[e]])), Object.fromEntries(k.map(e => [e, b[e]]))]); }
    if (was.open !== key.open) for (const n of box.querySelectorAll('.gc-step')) go240(n, [{ opacity: 0 }, { opacity: 1 }]);
    if (was.tapes.length === now.tapes.length) now.tapes.forEach((x, i) => { const d = was.tapes[i] - x; if (Math.abs(d) > .5) for (const n of box.querySelectorAll(`.gc-plan [data-of="${i}"]`)) go240(n, [{ transform: `translateY(${d}px)` }, { transform: 'none' }]); });
    if (was.plants !== now.plants) { const n = box.querySelector('.gc-plan .crop'); if (n) go240(n, [{ opacity: .3 }, { opacity: 1 }]); }
  }
  /** The card's own height, from what it was to what it is. */
  function sized_(box) { const card = box.closest('.lrf-card'); if (!card) return; const h1 = card.offsetHeight, h0 = C.tall; C.tall = h1; if (h0 && Math.abs(h0 - h1) > 1 && !still()) go240(card, [{ height: h0 + 'px' }, { height: h1 + 'px' }]); }

  // ── the card ──
  function crop(p, r) {
    const e = eng(), H = C.H, x = read(p), bed = r.b, P = root.LRFPanels, soil = e.isSoilBed(bed), Ed = P.edit;
    if (C.key !== p.id) { C.key = p.id; C.ask = false; C.fit = null; if (!(C.open === 'steps' && C.stay === p.id)) C.open = ''; }
    const S = chart(bed, x), G = ground(bed, x), bubble = h('span.gc-bubble', { hidden: true, role: 'status' });
    const put = (change, label) => { if (change && held(x, change)) return; if (!change || !App.updatePlanting(p.id, change, label)) H.draw(); }, one = ed => (ed ? put(...ed) : H.draw()), let_go = p.tapeAt ? { tapeAt: null } : {};
    function rows(y) {
      const w = worth(y.p, y.r), R = y.r, f = e.footprint(y.p, R), lay = f && f.rows, money = w && !w.personal ? w.units * w.price : 0, d = (a, b) => plural(E.dayDiff(a, b), 'day'), live = y !== x;
      const T = G.lines(y), wet = T && T.n, was = G.lines(x), mark = (c, moved) => { if (live && moved) c.classList.add('diff'); return c; }, base = worth(x.p, x.r);
      const top = [h('button.gc-worth', { type: 'button', title: 'Every figure and step', dataset: { hook: 'gc-worth' }, onclick: () => toggle('work') }, mark(h('b', w ? (w.personal ? w.amount : w.money) : 'Nothing to pick'), w && base && w.money !== base.money), w && !w.personal ? mark(h('span', w.amount), w && base && w.amount !== base.amount) : w ? h('span', 'for the house') : null, svg(DOWN, '.gc-down' + (C.open === 'work' ? '.up' : '')))];
      const kind = y.sow ? vessel(y) : '', goesIn = y.sow || R.c.method === 'TP' || R.bulbs ? 'Plant' : 'Sow direct';
      const when = [y.sow ? ticked(mark(cell('Sow', day(y.sow), { under: kind, press: a => sowDay(p, x, a), title: `Change the sowing day. ${d(y.from, y.sow)} in the nursery`, key: 'sow' }), +y.sow !== +x.sow), x, 'sow') : null,
        ticked(mark(cell(goesIn === 'Plant' ? 'Plant' : 'Sow', day(y.from), { under: goesIn === 'Plant' ? goes(y) : 'direct', press: a => changeDay('plant', x, a), key: 'plant' }), +y.from !== +x.from), x, 'field'),
        goesIn === 'Sow direct' && R.seeds ? mark(cell('Seeds', num(R.seeds), { under: rate(R), key: 'seeds' }), R.seeds !== x.r.seeds) : null,
        R.harvestDays > 0 ? mark(cell('First picking', day(R.first), { under: `in ${d(R.first, y.from)}`, press: a => changeDay('pick', x, a), key: 'pick', title: `${d(R.first, y.from)} from ${y.sow ? 'planting' : 'sowing'}` }), +R.first !== +x.r.first) : cell('First picking', 'None', { off: true }),
        R.harvestDays > 0 ? mark(cell('Last picking', day(y.out), { under: `for ${plural(R.harvestDays, 'day')}`, press: a => changeDay('out', x, a), key: 'out', title: `Picked for ${plural(R.harvestDays, 'day')}` }), +y.out !== +x.out) : cell('Out', day(y.out), { off: true })];
      const lie = !soil ? [cell(R.tw ? 'Sites' : R.rack ? 'Trays' : 'Containers', num(R.tw ? R.plants : R.len)), !R.tw && R.len ? cell('Each holds', num(R.plants / R.len, 1), { off: true }) : null]
        : [lay ? cell('Rows', `${lay.count} of ${lay.total}`, { press: () => toggle('rows'), key: 'rows' }) : mark(cell('Rows', num(R.rows), { type: { value: R.rows, set: v => put({ rowsPerBed: clamp(Math.round(+v) || 1, 1, 24), ...let_go }, 'Change rows') }, key: 'rows' }), R.rows !== x.r.rows),
          mark(cell('Between rows', inch(R.rowSp), { warn: !(G.shape() || { R: { fits: true } }).R.fits, type: { value: R.rowSp, set: v => put({ rowSp: +v || null, ...let_go }, 'Change row spacing') }, key: 'rowSp' }), R.rowSp !== x.r.rowSp),
          mark(cell('In-row', inch(R.inRow), { type: { value: R.inRow, set: v => put({ inRow: +v || null }, 'Change spacing in the row') }, key: 'inRow' }), R.inRow !== x.r.inRow),
          mark(cell('Drip lines', wet || 'Add', { off: !wet, type: { value: wet || '', set: v => { const n = Math.round(+v); if (n >= 1 && n <= 6) { if (!App.updatePlanting(p.id, { tapeLines: n, tapeLinesAt: new Date().toISOString(), ...let_go }, 'Change drip lines')) H.draw(); } else H.draw(); } }, key: 'drip', title: 'How many, 1 to 6. Pull one on the drawing to move it' }), was && wet !== was.n)];
      return { top, when, lie };
    }
    const T = h('div.gc-lead'), W_ = h('div.gc-five'), L_ = h('div.gc-five'), fill = y => { const v = rows(y); for (const [b, k] of [[T, [...v.top, S.head]], [W_, v.when], [L_, v.lie]]) { clear(b); UI.add(b, k); } };
    const pulled = () => C.box.querySelector('.pulling, .line.on');
    C.live = (y, said, at) => { if (!y) return; const was = C.pose; S.paint(y); G.paint(y); fill(y); if (said || pulled()) C.pose = { ...pose(C.box), crop: was && was.crop, open: C.open }; else moved(was, C.box, { crop: p.cropId, open: C.open }); bubble.hidden = !said; bubble.textContent = said || ''; bubble.classList.toggle('heard', !at || !at.on); if (!said || !at || !at.on) return;
      const card = C.box.getBoundingClientRect(), on = at.on.getBoundingClientRect(), half = bubble.offsetWidth / 2 + 8; bubble.style.left = clamp(at.x - card.left, half, card.width - half) + 'px'; bubble.style.top = on.top - card.top + (at.up || 0) + 'px'; }; fill(x);
    const totalRows = soil ? (e.footprint(p, r).rows || {}).total || r.rows : 0, failed = p.failed && p.failed.on;
    const extra = C.open === 'rows' && soil ? h('div.gc-more', P.rowPicker(p, e.footprint(p, r), totalRows, (c, l) => { if (!App.updatePlanting(p.id, c, l)) H.draw(); })) : C.open === 'several' ? h('div.gc-more', P.severalPart(e, p, r, H.draw), P.matesBox(e, p)) : null;
    return shell([
      h('header.gc-head', root.LRFThumbs.el({ varietyId: p.varietyId, cropId: p.cropId, color: e.cropColor(r.c), label: nice(r), size: 52 }),
        h('div.gc-title', h('button.gc-name', { type: 'button', 'aria-haspopup': 'menu', dataset: { hook: 'gc-name' }, title: 'Change the variety', onclick: ev => varieties(p, ev.currentTarget) }, words(r.c.vname || r.c.name)), h('p', `${r.c.vname ? short(r.c) + ', ' : ''}${App.bedLabel(bed).replace(/ · /g, '\u00a0· ').replace(/ (\S+)$/, '\u00a0$1')}${soil && r.physicalLength < r.cap - .1 ? `, ${num(r.physicalLength, 1)} of ${num(r.cap, 1)} ft` : ''}`)), H.dots(() => menu(p, bed)), H.cross()),
      failed ? h('div.gc-failed', h('b', `Failed ${day(E.s2d(failed))}`), h('button.gc-act', { type: 'button', onclick: () => App.markFailed(p.id, null) }, 'Take the mark off')) : null,
      bubble, T, h('div.gc-time', S.box, W_), h('div.gc-lie', G.box, L_), extra, jobs(x, one), scout(x)], p.cropId);
  }
  function menu(p, bed) {
    const a = C.H.plantingMenu(p), b = C.H.bedMenu(bed), take = ['succession', 'fail', 'wait'], items = a.items.filter(i => i && take.includes(i[0]));
    return { title: a.title, sub: App.bedLabel(bed), items: [['work', 'Every figure and step', () => toggle('work')], ...items, eng().isSoilBed(bed) ? ['top', `Bed top, ${inch(topOf(bed))}…`, () => editTop(bed, p)] : null, eng().isSoilBed(bed) ? ['several', 'Several varieties in this bed…', () => toggle('several')] : null, ['use', root.LRFForecast.useOf(eng(), p).personal ? 'Count it as sold' : 'For personal use', () => App.setUse('planting', [p.id], root.LRFForecast.useOf(eng(), p).personal ? 'commercial' : 'personal')], null, ...b.items.filter(i => i && ['layout', 'water'].includes(i[0])), App.state.view === 'map' ? null : ['map', 'Show on the Map', () => { App.setView('map'); C.H.openBedFromMap(bed.id, p.id); }], null, ...a.items.filter(i => i && i[0] === 'remove')].filter((i, k, l) => i || (k && l[k - 1])) };
  }
  const words = t => { const w = String(t).split(' '), last = w.pop(); return [w.length ? w.join(' ') + ' ' : '', h('span.gc-last', last, svg(DOWN, '.gc-down'))]; };
  const shell = (kids, crop) => {
    const box = C.box = h('div.gc', { dataset: { hook: 'gc' } }, kids), was = C.pose; if (!document.querySelector('.lrf-card:not(.leaving) > .gc')) C.tall = 0;
    // the card's height is read before anything in it is under way
    const first = !C.tall; requestAnimationFrame(() => { if (C.box !== box || !box.isConnected) return; sized_(box); moved(first ? null : was, box, { crop, open: C.open }); }); return [box];
  };

  /** Open ground: the same sheet, and what fits as a table. One pointed at is tried on the drawings; one pressed stays, and is planted. */
  function bare(bed, o, fits) {
    const e = eng(), H = C.H, S = chart(bed, null, o), G = ground(bed, null), key = 'open ' + o.id; C.note = null;
    if (C.key !== key) { C.key = key; if (!C.fit || C.fit.id !== o.id) C.fit = null; C.sort = ''; }
    const list = fits.map(t => { const x = read(t.p), w = worth(x.p, x.r); return { t, x, w, cash: w && !w.personal ? w.units * w.price : 0 }; }); if (C.sort === 'cash') list.sort((a, b) => b.cash - a.cash); if (C.sort === 'first') list.sort((a, b) => a.x.r.first - b.x.r.first);
    let sel = C.fit && list.find(q => q.t.crop.id === C.fit.cropId) || null; const W_ = h('div.gc-five'), L_ = h('div.gc-five'), lie = h('div.gc-lie', G.box, L_), add = h('button.gc-add', { type: 'button', dataset: { hook: 'gc-add' }, onclick: () => { if (!sel) return; const q = { ...sel.t.p, id: App.uid() }; C.fit = null; if (App.addPlantings([q], `Plant ${sel.t.crop.name}`, { page: true })) App.select({ type: 'planting', id: q.id }); } }), addrow = h('div.gc-scout', add);
    const best = list.find(q => !q.t.frost && !q.t.rotation && (q.t.covered == null || q.t.covered < .25)), foot = best ? h('div.gc-scout', { dataset: { hook: 'gc-scout', state: 'has' } }, svg(CREST, '.gc-crest'), h('p', h('b', short(best.t.crop)), h('small', best.t.covered < .05 || best.t.covered == null ? 'None in the plan then' : 'Little of it in the plan then')), h('button.gc-act', { type: 'button', onpointerenter: () => show(best, true), onpointerleave: () => show(sel, true), onclick: () => press(best) }, 'Try it')) : null;
    const show = (q, peek) => {
      S.paint(q ? q.x : null); G.paint(q ? q.x : null); clear(W_); clear(L_); if (!peek) lie.hidden = !q; const x = q && q.x;
      UI.add(W_, x ? [x.sow ? cell('Sow', day(x.sow), { under: vessel(x) }) : null, cell(x.sow || x.r.c.method === 'TP' ? 'Plant' : 'Sow', day(x.from), { under: x.sow || x.r.c.method === 'TP' ? goes(x) : 'direct' }), !x.sow && x.r.seeds ? cell('Seeds', num(x.r.seeds), { under: rate(x.r) }) : null, cell('First picking', day(x.r.first), { under: `in ${plural(E.dayDiff(x.r.first, x.from), 'day')}` }), cell('Last picking', day(x.out), { under: `for ${plural(x.r.harvestDays, 'day')}` })] : [cell('Free from', day(o.from)), cell('Until', day(o.to)), cell('Open', plural(o.days, 'day')), cell('Length', `${num(o.length, 1)} ft`)]);
      if (x) UI.add(L_, [cell('Rows', num(x.r.rows)), cell('Between rows', inch(x.r.rowSp)), cell('In-row', inch(x.r.inRow)), cell('Plants', num(x.r.plants))]);
      addrow.hidden = !sel; if (foot) foot.hidden = !!sel; if (sel) add.textContent = `Plant ${short(sel.t.crop).toLowerCase()}`; for (const b of body.children) b.setAttribute('aria-pressed', String(!!sel && b.dataset.crop === sel.t.crop.id));
    };
    const press = q => { sel = sel === q ? null : q; C.fit = sel ? { id: o.id, cropId: q.t.crop.id } : null; show(sel); };
    const by = (k, w, cls) => h('button' + (cls || ''), { type: 'button', 'aria-pressed': String((C.sort || '') === k), title: k ? 'Sort by this' : 'What the plan has least of first', onclick: () => { C.sort = k; H.draw(); } }, w);
    const body = h('div.gc-table', list.map(q => h('button.gc-tr', { type: 'button', 'aria-pressed': 'false', dataset: { hook: 'gc-fit', crop: q.t.crop.id }, onpointerenter: ev => { if (ev.pointerType === 'mouse') show(q, true); }, onpointerleave: () => show(sel, true), onclick: () => press(q) }, root.LRFThumbs.el({ cropId: q.t.crop.id, color: e.cropColor(q.t.crop), label: q.t.crop.name, size: 28 }), h('span', short(q.t.crop)), h('span', day(q.x.r.first)), h('span', q.w ? q.w.amount : ''), h('b', q.w && !q.w.personal ? q.w.money : ''))));
    const card = shell([h('header.gc-head.bare', h('div.gc-title', h('h2', App.bedLabel(bed)), h('p', `${num(bed.w, 1)} × ${num(bed.l, 1)} ft, open`)), H.dots(() => ({ title: App.bedLabel(bed), sub: '', items: H.bedMenu(bed).items.filter(i => i && i[0] !== 'open') })), H.cross()),
      h('div.gc-time', S.box, W_), lie, list.length ? h('div', h('div.gc-tr.th', by('', 'What fits', '.wide'), by('first', 'First picking'), h('span', 'Harvest'), by('cash', 'Revenue')), body) : h('p.gc-none-fit', 'Too short for any crop on your list.'), foot, addrow]);
    show(sel); return card;
  }
  /** What a pick opens: the crop itself; for a bed, what stands in it on the map's day, else its open ground then, else what comes next. */
  function parts(what, H) {
    C.H = H; const e = eng();
    if (what.kind === 'planting') return crop(what.p, what.r);
    const bed = what.bed; if (!bed || !(e.isSoilBed(bed) || e.isTower(bed))) return null;
    const list = e.isSoilBed(bed) ? H.openings(bed) : [];
    if (what.kind === 'opening') { const o = list.find(q => q.opening.id === App.state.sel.id); if (o) return bare(bed, o.opening, o.fits); }
    const d = +App.state.date, all = e.plantingsIn(bed.id).map(read).filter(Boolean).sort((a, b) => a.from - b.from), inIt = all.find(q => +q.from <= d && d < +(q.free || 1e15));
    if (inIt) return crop(inIt.p, inIt.r);
    const o = list.find(q => +q.opening.from <= d && d <= +q.opening.to) || list[0]; if (o) return bare(bed, o.opening, o.fits);
    const next = all.find(q => +q.from > d) || all[all.length - 1]; return next ? crop(next.p, next.r) : null;
  }
  root.LRFCropCard = { parts, state: C, understand, read, usual, rowsAcross, tapeOf, alike, topOf };
})(window);
