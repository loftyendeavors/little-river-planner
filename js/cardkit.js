/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Little River Farm Planner — what the crop card's parts share (#1123): a change tried on a copy of a planting, the crop's
 * colour made to stand clear, a figure with its name, and the few words of a crop. The card works out no figure of its own:
 * every one is the engine's.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, E = root.LRFEngine;
  const { h, day, num } = UI;
  const eng = () => App.state.engine;
  const plural = (n, word) => `${num(n)} ${word}${Math.abs(n) === 1 ? '' : 's'}`;
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const readOnly = () => !!App.windowState();

  // ── the card's measures: both plates and both lines of figures are one width ──
  const PAD = 12;
  const cardWidth = () => Math.min(384, root.innerWidth - 24);
  const inWidth = () => cardWidth() - 32;       // inside the card's margins
  const plateWidth = () => inWidth() - 2 * PAD; // inside a plate: the year's track and the bed's top

  // ── a change tried and not yet in the plan: worked out by the engine on a copy ──
  function after(p, change) {
    const q = { ...p };
    for (const [key, value] of Object.entries(change || {})) {
      if (value == null || value === '') delete q[key];
      else q[key] = value;
    }
    if (change && change.date && !change.sowOn) delete q.sowOn;   // a sowing day set by hand belongs to the date it was set against
    return q;
  }
  /** Whether a change would leave the planting's own record as it is: nothing to save, and no step to undo. */
  function same(p, change) {
    const bare = v => (v == null || v === '' ? null : JSON.stringify(v));
    return Object.entries(change).every(([key, value]) => bare(value) === bare(p[key]));
  }
  /** The day it comes out of its ground, and the first day the ground is free again (null: it stays). */
  function outOf(p, r) {
    const m = eng().removalOf && eng().removalOf(p, r);
    return m && E.validDate(m.out) ? m.out : r.last;
  }
  function freeOf(p, r) {
    const through = eng().occupancyThrough(p, r);
    return through === Infinity ? null : E.addDays(through, 1);
  }
  /** One planting as the card draws it: { p, r, from, sow, out, free }, or null where it cannot be worked out. */
  function read(p) {
    const r = p && eng().calc(p);
    return r ? { p, r, from: r.field, sow: r.sow && r.sow < r.field ? r.sow : null, out: outOf(p, r), free: freeOf(p, r) } : null;
  }
  const clashes = (p, r) => eng().conflicts(p, r).filter(o => o.p && o.p.id !== p.id);
  /** Whether two plantings of a bed want the same feet and rows of it. */
  function cross(a, b) {
    const f = eng().footprint(a.p, a.r), g = eng().footprint(b.p, b.r);
    if (!f || !g) return eng().conflicts(b.p, b.r).some(o => o.p && o.p.id === a.p.id);
    return f.a0 < g.a1 - 0.01 && g.a0 < f.a1 - 0.01 && f.x0 < g.x1 - 0.01 && g.x0 < f.x1 - 0.01;
  }
  /** The bed with some of its plantings changed: enough of an engine to ask what holds which ground, and when. */
  const bedWith = plantings => E.create({ ...eng().plan, plantings }, eng().lib, { sowing: false });
  /**
   * Why the plan would refuse this change to a planting, or null: the rule every saved change meets (js/rails.js refusal), so a
   * clash that is already there may stay, and only one that is new or lasts longer is refused. `among`: the bed as it would stand.
   */
  function refused(p, q, among = eng()) {
    const tried = { ...among, planting: id => (id === p.id ? q : among.planting(id)) };
    return root.LRFRails.refusal(eng(), tried, [p.id]);
  }
  const refusedSays = no => (no.other ? `Runs into the ${joined(eng().calc(no.other))}` : no.kind === 'too-long' ? 'Longer than the bed' : 'The bed rests then');
  /** Whether a change would lose a planting its share of the bed's rows: the engine then reads it as taking the whole bed. */
  function losesRows(p, q) {
    const was = eng().calc(p), is = eng().calc(q);
    return !!(q.bedLayout && was && was.layout && is && !is.layout);
  }
  /** What stops a change, in words, or ''. */
  function stops(p, q) {
    const no = refused(p, q);
    return no ? refusedSays(no) : losesRows(p, q) ? 'Its rows of the bed cannot be kept so' : '';
  }
  /** The nearest day to the one asked for, back toward the plan's own, on which the plan would take it. */
  function nearest(p, change) {
    if (!change.date) return null;
    const to = E.s2d(change.date), by = E.dayDiff(to, E.s2d(p.date)), step = Math.sign(by);
    for (let n = 1; n < Math.abs(by); n++) {
      const c = { ...change, date: E.d2s(E.addDays(to, -step * n)) }, x = read(after(p, c));
      if (x && !refused(p, x.p)) return c;
    }
    return null;
  }
  /** Whether a planting may be moved to make way: nothing recorded on it, and as good where it goes, in its own year. */
  function mayMove(o, y) {
    const e = eng();
    if (root.LRFRails.fixed(e, { p: o.p }) || root.LRFTrays.locked(e.plan, o.p)) return false;
    return y.r.harvestDays >= o.r.harvestDays && y.from.getFullYear() === o.from.getFullYear() && !root.LRFSuccession.seasonTrouble(e, y.p, y.r);
  }
  /** One planting moved past what stands in its way in `among`: itself where nothing does, null where it cannot be. */
  function clearOf(among, o) {
    let y = o;
    for (;;) {
      const no = refused(o.p, y.p, among);
      if (!no) return y;
      const inWay = among.conflicts(y.p, y.r).filter(c => (no.other ? c.p && c.p.id === no.other.id : c.rest));
      const through = Math.max(...inWay.map(c => +c.through));
      if (!Number.isFinite(through)) return null;   // it stays, or the planting is too long for its bed
      y = read(after(o.p, { date: E.d2s(E.addDays(new Date(through), 1)) }));
      if (!y || !mayMove(o, y)) return null;
    }
  }
  /**
   * What follows it in the bed moved on, each only past what is moved into its own ground: one step, one Undo. Taken in the order
   * they go in, so each meets the ones moved before it. Null where one of them cannot move, or a clash would be left or made.
   */
  function pushed(p, change) {
    const e = eng(), x = read(after(p, change)), was = read(p);
    if (!x || !x.free || +x.free <= +(was.free || 0)) return null;
    const moved = new Map([[p.id, x.p]]), ops = [{ before: p, after: x.p }], who = [], bed = e.plantingsIn(p.bedId);
    let among = bedWith([x.p]);
    for (const o of bed.filter(q => q.id !== p.id).map(read).filter(o => o && +o.from >= +was.from).sort((a, b) => a.from - b.from)) {
      const y = clearOf(among, o);
      if (!y) return null;
      if (y === o) continue;
      moved.set(o.p.id, y.p);
      ops.push({ before: o.p, after: y.p });
      who.push(joined(o.r));
      among = bedWith([...moved.values()]);
    }
    if (!who.length || root.LRFRails.refusal(e, bedWith(bed.map(q => moved.get(q.id) || q)), [...moved.keys()])) return null;
    return { ops, who };
  }

  // ── the days that are records and no longer plans ──
  const TAKE_BACK = 'To change it, take the work back under Every figure and step';
  /**
   * Which of a planting's days are closed to a press or a pull, each with the words why: { sow, plant, pick, out }. A day is closed
   * once its work is recorded or later work is (LRFWeek.steps, the engine's removalOf), a harvest is, or the planting has failed.
   */
  function closed(p, r) {
    const e = eng(), Week = root.LRFWeek, lost = e.failedOn(p);
    if (lost) {
      const why = `It failed ${day(lost)}. Take the mark off to change its days`;
      return { sow: why, plant: why, pick: why, out: why };
    }
    const work = (kind, did) => {
      const st = Week.step(e, p, kind);
      if (st && st.done) return `${did} ${day(E.s2d(st.done))}, as recorded. ${TAKE_BACK}`;
      return picked || (st && st.passed ? `Later work is recorded. ${TAKE_BACK}` : '');   // a harvest closes the earlier work too, and is what has to be taken back first
    };
    const picked = App.harvestEntries().some(x => x.plantingId === p.id) || root.LRFSeedLib.doneDate(p, 'harvest') ? 'A harvest is recorded on it. Take that back first to change this day' : '';
    const removed = (e.removalOf(p, r) || {}).actual, out = removed ? `Out ${day(removed)}, as recorded. ${TAKE_BACK}` : '';
    const direct = !r.plannedSow && r.c.method !== 'TP' && !r.bulbs;
    return { sow: work('sow', 'Sown'), plant: work('field', direct ? 'Sown' : 'Planted'), pick: picked || out, out };
  }

  // ── the words for a crop ──
  const shortName = c => c.name.replace(/ \(.*\)/, '');
  const niceName = r => r.c.vname || r.c.name;
  /** A crop as it is said inside a sentence: "the cabbage", "the tomatoes". */
  function joined(r) {
    const n = shortName(r.c);
    return /^(Tomato|Potato)$/.test(n) ? n.toLowerCase() + 'es' : n.toLowerCase();
  }
  const inch = n => `${num(n, 1)} in`;
  const halfNumber = n => num(Math.round(n * 2) / 2, 1);
  const cash = n => '$' + Number(n).toFixed(2).replace(/\.00$/, '');
  const placeName = b => App.bedLabel(b).replace(' · ', ' ');

  /** Show the quantity with enough decimals that shown amount × price agrees with the rounded dollars (the figure itself never moves). */
  function shownAmount(F, units, unit, price, personal) {
    const base = F.amount(units, unit, 'produce');
    if (personal || !(price > 0) || !(units > 0)) return base;
    const dollars = Math.round(units * price);
    if (Math.round(F.shown(units) * price) === dollars) return base;
    for (const d of [1, 2, 3]) {
      const scale = 10 ** d;
      const v = Math.round(units * scale) / scale;
      if (Math.round(v * price) === dollars) {
        const w = F.unitWord(v, unit, 'produce');
        return `${num(v, d)}${w ? ' ' + w : ''}`;
      }
    }
    return base;
  }
  /** Its plants, with those that went in first where they were counted: "40 of 60". */
  const plantsSaid = (p, r) => (eng().setOut(p) == null ? '' : `${UI.num(eng().setOut(p))} of `) + UI.num(r.plants);
  /** What a planting is sold as (engine.soldOf), a part for each thing, those it gives none of left out; null where nothing is picked. */
  function soldParts(p, r) {
    const e = eng(), y = e.yieldOf(p, r), parts = y && (e.soldOf(p, r, y) || [y]);
    if (!parts) return null;
    const given = parts.filter(s => s.units > 0);
    return given.length ? given : parts.slice(0, 1);
  }
  /**
   * What a planting comes to, as the forecast counts it; null where nothing is picked. `total` and `money` are of all it is sold as.
   * `units`, `unit` and `price` are of the one thing it is sold as, and null where it is sold as several (`parts`), whose amounts
   * stand side by side in `amount`.
   */
  function worth(p, r) {
    const parts = soldParts(p, r), F = root.LRFForecast;
    if (!parts) return null;
    const personal = F.useOf(eng(), p).personal, one = parts.length === 1 ? parts[0] : {}, total = parts.reduce((n, s) => n + s.units * (s.price || 0), 0);
    const said = parts.map(s => shownAmount(F, s.units, s.unit, s.price, personal)).map(text => (/\d$/.test(text) ? text + ' each' : text));
    return { amount: said.join(' + '), money: personal ? 'Personal use' : UI.dollars(total), total, units: one.units ?? null, unit: one.unit ?? null, price: one.price ?? null, thing: one.thing || null,
      personal, parts: parts.length > 1 ? parts : null };
  }
  /** What several plantings give together: a figure for each unit they are sold by. */
  function together(list) {
    const sums = new Map();
    for (const s of list.flatMap(x => soldParts(x.p, x.r) || [])) sums.set(s.unit, (sums.get(s.unit) || 0) + s.units);
    return [...sums].map(([unit, units]) => root.LRFForecast.amount(units, unit, 'produce')).join(' + ');
  }
  /** The same in words where every one of them has its yields; '' where one doesn't, since a sum without it says too little. */
  const forecastOf = list => (list.every(x => soldParts(x.p, x.r)?.every(s => s.set)) ? together(list) : '');

  // ── colour: the crop's own, deepened until it is seen on what it is drawn on ──
  let pen = null;
  const ink = () => (pen = pen || document.createElement('canvas').getContext('2d'));
  function hexOf(colour) {
    ink().fillStyle = '#888';
    pen.fillStyle = colour;
    return pen.fillStyle;
  }
  function textWidth(text) {
    ink().font = '600 11px "Instrument Sans", sans-serif';
    return pen.measureText(text).width;
  }
  function channels(colour) {
    if (/^rgb/.test(colour)) return colour.match(/\d+/g).map(Number);
    let s = hexOf(colour).replace('#', '');
    if (s.length === 3) s = s.replace(/./g, '$&$&');
    return [0, 2, 4].map(i => parseInt(s.slice(i, i + 2), 16));
  }
  function mix(a, b, t) {
    const p = channels(a), q = channels(b);
    return `rgb(${p.map((v, i) => Math.round(v + (q[i] - v) * t)).join(' ')})`;
  }
  /** How far a colour stands from white, as contrast is counted. */
  function onWhite(colour) {
    const n = channels(colour).map(v => (v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    return 1.05 / (0.2126 * n[0] + 0.7152 * n[1] + 0.0722 * n[2] + 0.05);
  }
  function seen(tone, least = 3) {
    let c = tone;
    for (let k = 1; k < 12 && onWhite(c) < least; k++) c = mix(tone, '#13241c', k * 0.07);
    return c;
  }
  /** The pale of a crop while it grows: as light as it can be and still be seen. */
  function grown(tone) {
    let k = 0.52;
    while (k > 0 && onWhite(mix(tone, '#ffffff', k)) < 1.35) k -= 0.06;
    return mix(tone, '#ffffff', Math.max(0, k));
  }
  const toneOf = r => hexOf(eng().cropColor(r.c));

  // ── drawing ──
  const NS = 'http://www.w3.org/2000/svg';
  function svgEl(tag, attributes, ...kids) {
    const n = document.createElementNS(NS, tag);
    for (const [key, value] of Object.entries(attributes || {})) if (value != null) n.setAttribute(key, value);
    for (const kid of kids.flat()) if (kid != null) n.append(kid);
    return n;
  }
  /** A drawing written in the source as markup, never from the plan. */
  function art(markup, className) {
    const span = h('span' + (className || ''));
    span.innerHTML = markup;
    return span;
  }
  const CREST = '<svg viewBox="0 0 100 100" aria-hidden="true"><path fill="#10231c" d="M19 87Q42 60 25 41L62 24Q69 31 72 39Q80 40 87 48Q80 47 74 51C81 63 72 68 68 58Q65 69 81 87Q51 108 19 87Z"/><path fill="#fff" stroke="#10231c" stroke-width="4.8" stroke-linejoin="round" d="M32 57Q25 53 30 44Q20 48 16 55C7 50 11 35 23 30Q16 31 11 36C9 20 29 10 47 17Q44 13 37 12C46 0 68 3 71 17Q83 12 88 26L82 25Q91 37 79 41Q78 36 73 33Q74 38 70 41L61 36Q58 45 46 47Q35 48 32 57Z"/><circle cx="64.5" cy="45.5" r="3.2" fill="#fff"/></svg>';
  const MIC = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>';
  const DOWN = '<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 4.5 6 8l3.5-3.5"/></svg>';

  // ── a figure: its name over it, a word under it; pressed, it is typed where it stands, or opens what changes it ──
  /**
   * o: { under, press(anchor), type: { value, set(text), unit }, off, warn, key, title, why }. In a window only reading, no press;
   * nor with `why`, which says why the figure is closed.
   */
  function cell(label, value, o = {}) {
    const body = [h('small', UI.units(label)), h('b', value), o.under != null ? h('small.u', o.under) : null];
    const attributes = { dataset: { hook: 'gc-cell', cell: o.key || '' }, title: o.why || null }, tone = (o.off ? '.off' : '') + (o.warn ? '.warn' : '');
    if (readOnly() || o.why || (!o.type && !o.press)) return h('div.gc-cell' + tone, attributes, body);
    const button = h('button.gc-cell' + tone, { type: 'button', ...attributes, title: o.title || 'Press to change' }, body);
    button.onclick = () => (o.press ? o.press(button) : typeInto(button, label, o));
    return button;
  }
  /**
   * A box opened now: whether the plan is still the one it was opened on. A box taken off the page as the card is drawn again loses
   * the keyboard, which would save it: over a change of another device, taken in meanwhile, it saves nothing.
   */
  function sincePlan() {
    const { plan } = App.state;
    return () => App.state.plan === plan;
  }
  function typeInto(button, label, o) {
    const input = h('input', { type: 'number', step: 'any', min: 0, value: o.type.value, 'aria-label': label });
    const box = h('div.gc-cell.typing', h('small', UI.units(label)), input, o.under != null ? h('small.u', o.type.unit || '') : null);
    const current = sincePlan();
    let done = false;
    const end = keep => {
      if (done) return;
      done = true;
      const taken = keep && current() && !input.validity.badInput && input.value !== String(o.type.value);   // what is no number is not an emptied box
      if (taken) o.type.set(input.value);
      else if (box.isConnected) box.replaceWith(button);
    };
    input.onkeydown = ev => {
      ev.stopPropagation();
      if (ev.key !== 'Enter' && ev.key !== 'Escape') return;
      ev.preventDefault();
      end(ev.key === 'Enter');
      if (button.isConnected) button.focus({ preventScroll: true });
    };
    input.onblur = () => end(true);
    button.replaceWith(box);
    input.focus({ preventScroll: true });
    input.select();
  }
  const dayDiffWords = (later, earlier) => plural(E.dayDiff(later, earlier), 'day');

  root.LRFCardKit = { eng, plantsSaid, plural, clamp, readOnly, PAD, inWidth, plateWidth, after, same, read, outOf, freeOf, clashes, cross, refused, stops, nearest, pushed, closed,
    shortName, niceName, joined, inch, halfNumber, cash, placeName, soldParts, worth, together, forecastOf, shownAmount, hexOf, textWidth, mix, onWhite, seen, grown, toneOf,
    svgEl, art, CREST, MIC, DOWN, cell, sincePlan, dayDiffWords, day };
})(window);
