/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Little River Farm Planner — Scout at the foot of the crop card (#1123): one thing at a time, and the sentence typed to her.
 *
 * What is to settle in the bed comes first; then a crop in the way, a date rule broken, rows that do not fit the bed top,
 * seed short, the same family before it, and ground left open after it. A change she offers or reads from a sentence is tried
 * on the card's two pictures and saved only on the press that keeps it. Every figure is the engine's.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, E = root.LRFEngine, K = root.LRFCardKit, BL = root.LRFBedLines;
  const { h, clear, day, num, span } = UI;

  // ── what there is to say ──

  /** The crop of its own family that stood in this bed last. */
  function mateBefore(x) {
    return K.eng().plantingsIn(x.p.bedId).filter(q => q.id !== x.p.id).map(K.read)
      .filter(o => o && +o.from < +x.from && o.r.c.family === x.r.c.family && o.r.c.id !== x.r.c.id)
      .sort((a, b) => b.from - a.from)[0];
  }
  /** The engine's sentence where a button beside it says the day to move to: the rule alone. */
  const rule = text => UI.plainDays(text)
    .replace(/^(\w+)-season field planting starts (.+?) here; this goes in .+$/, '$1-season crops go out from $2')
    .replace(/^Outdoor planting ends (.+?); this goes in .+$/, 'Outdoor planting ends $1')
    .replace(/^Goes out .+?, before the last-frost planning date (.+?) in .+$/, 'Frost is possible until $1');

  /** The nearest day, later before earlier, that the plan would take and on which `good` holds of the planting worked out again. */
  function dayNear(x, within, good) {
    if (K.closed(x.p, x.r).plant) return null;
    for (let n = 1; n < within; n++) {
      for (const by of [n, -n]) {
        const change = { date: E.d2s(E.addDays(E.s2d(x.p.date), by)) }, y = K.read(K.after(x.p, change));
        if (y && good(y) && !K.refused(x.p, y.p)) return { change, by };
      }
    }
    return null;
  }

  function clashSays(x) {
    const hit = K.clashes(x.p, x.r);
    if (!hit.length) return null;
    const e = K.eng(), text = `In the way of the ${K.joined(e.calc(hit[0].p))}`;
    const found = dayNear(x, 90, y => !K.clashes(y.p, y.r).length && !root.LRFSuccession.seasonTrouble(e, y.p, y.r));
    if (!found) return { bad: true, text };
    return { bad: true, text, act: `${K.plural(Math.abs(found.by), 'day')} ${found.by > 0 ? 'later' : 'earlier'}`, change: found.change, label: 'Change date' };
  }
  function dateSays(x) {
    const e = K.eng(), warn = e.dateWarnings(x.p, x.r)[0];
    if (!warn) return null;
    const found = dayNear(x, 45, y => !e.dateWarnings(y.p, y.r).length && !K.clashes(y.p, y.r).length && y.r.harvestDays >= x.r.harvestDays * 0.8);
    if (!found) return { bad: true, date: true, text: UI.plainDays(warn.t) };
    return { bad: true, date: true, text: rule(warn.t), act: `Move to ${day(E.s2d(found.change.date))}`, change: found.change, label: 'Change date' };
  }
  function rowsSay(x) {
    const e = K.eng();
    if (!e.isSoilBed(x.r.b)) return null;
    const R = BL.rowsAcross(e, x.r.b, x.p, x.r);
    if (R.fits) return null;
    return { bad: true, text: `${num(R.n)} rows need ${K.inch(R.need)}, the bed top is ${K.inch(R.W)}`, act: 'Bed top', top: true };
  }
  /** Seed there is not enough of, for a sowing that is due (js/seedlib.js shortFor). */
  function seedSays(x) {
    const short = root.LRFSeedLib.shortFor(K.eng(), App.inventoryNow(), x.p, { today: App.today() });
    if (!short) return null;
    const amount = n => (short.stockUnit === 'g' ? `${num(n, 2)} g` : K.plural(n, short.unit === 'seeds' ? 'seed' : short.unit.replace(/s$/, '')));
    return { bad: true, text: `Short ${amount(short.short)} for this sowing`, under: short.onOrder ? `${amount(short.onOrder)} on order` : '', act: 'Seeds', seed: short };
  }
  function familySays(x) {
    const e = K.eng();
    if (!e.warnings(x.p, x.r).some(w => w.k === 'rotation')) return null;
    const before = mateBefore(x);
    return { text: `Same family as the ${before ? K.joined(before.r) : 'crop'} before it` };
  }
  /** Ground left open after it, and the first crop that fits there. */
  function gapSays(x, H) {
    const e = K.eng(), m = e.isSoilBed(x.r.b) && e.removalOf(x.p, x.r);
    if (!m || !m.freeFrom) return null;
    const next = H.openings(x.r.b).find(q => +q.opening.from >= +x.out && +q.opening.from <= +E.addDays(m.freeFrom, 2));
    if (!next || !next.fits.length) return null;
    return { text: `Then ${K.plural(next.opening.days, 'day')} open`, act: `${K.shortName(next.fits[0].crop)} fits`, next: { opening: next.opening, fit: next.fits[0] } };
  }
  const notice = (x, H) => clashSays(x) || dateSays(x) || rowsSay(x) || seedSays(x) || familySays(x) || gapSays(x, H);

  // ── a sentence, made into a change to this planting ──

  /** Why it is first picked when it is. */
  function why(x) {
    const r = x.r;
    if (!(r.harvestDays > 0)) return 'Nothing is picked from it.';
    const days = root.LRFPanels.daysSaid(K.eng(), x.p, r).split('. ')[0].replace(/\.$/, '');
    return `${day(x.from)} and ${K.plural(E.dayDiff(r.first, x.from), 'day')} is ${day(r.first)}. ${days}.`;
  }
  /** The planting's own drip lines, where it lies in a soil bed. */
  function linesOf(x) {
    const e = K.eng(), W = root.LRFWaterFeed;
    if (!W || !e.isSoilBed(x.r.b)) return null;
    return BL.tapeOf(e, x.p, { r: x.r, bed: x.r.b, linesInfo: W.linesOf(e, x.p, x.r.first || x.from) });
  }
  /** Every line so far from its own row, on the side it lies: null where one would leave the bed top or cross or touch the next. */
  function linesAt(T, inches) {
    const { R } = T, at = T.U.map(u => BL.tidy(R.at[u.row] + (Math.sign(u.off) || (R.at[u.row] < R.W / 2 ? 1 : -1)) * inches));
    const inside = at.every(v => v >= BL.EDGE_CLEAR && v <= R.W - BL.EDGE_CLEAR), apart = at.every((v, i) => !i || v - at[i - 1] >= BL.LINE_CLEAR);
    return inside && apart && BL.validPlaces(at.map(v => BL.tidy(v - R.W / 2)), T.n, R.W) ? at : null;
  }
  function everyLineAt(x, inches) {
    const T = linesOf(x);
    if (!T || !T.n) return null;
    const at = linesAt(T, inches);
    if (at && BL.same(at, T.at)) return { say: `Every line is ${K.inch(inches)} from its row already.` };
    if (at) return { T, at, change: {}, label: 'Move the drip lines', told: `Every line ${K.inch(inches)} from its row` };
    let most = Math.min(BL.MAX_TOP, Math.ceil(inches * 2) / 2 - 0.5);
    while (most > 0 && !linesAt(T, most)) most -= 0.5;
    return { say: `The ${K.plural(T.n, 'drip line')} cannot lie ${K.inch(inches)} from the rows here.${most > 0 ? ` ${K.inch(most)} is the most.` : ''}` };
  }
  function lineCount(x, count) {
    if (!K.eng().isSoilBed(x.r.b)) return null;
    const most = root.LRFWaterFeed.MOST_LINES;
    if (count > most) return { say: `${most} drip lines is the most a bed takes.` };
    if ((linesOf(x) || {}).n === count) return { say: `It has ${K.plural(count, 'drip line')} already.` };
    return { change: { tapeLines: count, tapeLinesAt: new Date().toISOString(), tapeAt: null }, lines: count, label: 'Change drip lines', told: K.plural(count, 'drip line') };
  }
  /** A move of the day it goes in; where that day is a record, why there is none. */
  function moveTo(x, date) {
    const why = K.closed(x.p, x.r).plant;
    return why ? { say: `${why}.` } : { change: { date: E.d2s(date) }, label: 'Change date' };
  }
  const NEW_YEAR = 60;   // a day this near the planting's own, across New Year, is the one meant
  /**
   * The day named, in the planting's own year: for garlic planted in October, the year before its plan's. The year before or after
   * is meant only where it puts the day close by across New Year.
   */
  function dayNamed(x, q) {
    const own = E.s2d(x.p.date), year = own.getFullYear(), on = y => new Date(y, q.month, q.day);
    const away = y => Math.abs(E.dayDiff(on(y), own)), near = [year - 1, year + 1].find(y => away(y) <= NEW_YEAR && away(y) < away(year)) || year;
    if (on(near).getMonth() !== q.month) return { say: `There is no ${UI.MONTHS[q.month]} ${q.day} in ${near}.` };
    return moveTo(x, on(near));
  }
  /** "2 rows" is what 2 typed in the Rows figure is: the bed's rows, or on a bed shared by rows how many of them it takes. */
  function rowsAsked(x, rows) {
    const e = K.eng(), f = e.isSoilBed(x.r.b) && e.footprint(x.p, x.r);
    if (!f) return null;
    if (!f.rows) return { change: { rowsPerBed: rows, ...usualLines(x) }, label: 'Change rows' };
    const { total, start } = f.rows;
    if (rows > total) return { say: `The bed has ${K.plural(total, 'row')}.` };
    const change = root.LRFRails.rowsChange(e, x.p, Math.min(start, total - rows), rows, total);
    return change ? { change, label: 'Change rows' } : null;
  }
  /** The drip lines go back beside the rows when the rows move. */
  const usualLines = x => (x.p.tapeAt ? { tapeAt: null } : {});
  const inSoil = (x, n, change, label) => (n > 0 && K.eng().isSoilBed(x.r.b) ? { change, label } : null);
  const WAYS = {
    shift: (x, q) => moveTo(x, E.addDays(E.s2d(x.p.date), q.days)),
    date: dayNamed,
    harvestDays: (x, q) => {
      const why = K.closed(x.p, x.r).out;
      if (why) return { say: `${why}.` };
      return q.days > 0 ? { change: root.LRFPanels.edit.picked(K.eng(), x.p, q.days)[0], label: 'Change harvest days' } : null;
    },
    dripOff: (x, q) => everyLineAt(x, q.inches),
    dripCount: (x, q) => lineCount(x, q.count),
    rowSpacing: (x, q) => inSoil(x, q.inches, { rowSp: q.inches, ...usualLines(x) }, 'Change row spacing'),
    inRow: (x, q) => inSoil(x, q.inches, { inRow: q.inches }, 'Change spacing in the row'),
    length: (x, q) => {
      const feet = q.half ? x.r.cap / 2 : q.whole ? x.r.cap : q.feet, edit = root.LRFPanels.edit.length(K.eng(), x.p, feet);
      return inSoil(x, feet, edit[0], 'Change length');
    },
    rows: (x, q) => rowsAsked(x, q.rows),
    variety: (x, q) => ({ change: { varietyId: q.id, variety: null }, label: 'Change variety' }),
    why: x => ({ say: why(x) }),
  };
  /** What the sentence asks of this planting: { change, label, told? } or { say }, or null where it is not one that is read. */
  function understand(text, x) {
    const q = root.LRFCardSay.read(text, { varieties: K.eng().varietiesOf(x.p.cropId) });
    return q ? WAYS[q.type](x, q) : null;
  }

  /** What the harvest gains or loses, in the thing it is sold as; the new amount where that is several things, or another. */
  function harvestMoved(a, b) {
    if (!a || !b || a.amount === b.amount) return null;
    if (a.units == null || b.units == null || a.unit !== b.unit || a.thing !== b.thing) return b.amount;
    const by = b.units - a.units;
    return `${by > 0 ? '+' : '−'}${root.LRFForecast.amount(Math.abs(by), b.unit, 'produce')}`;
  }
  /** How it lies in its bed, where a change moves that and no day or amount. */
  function lies(a, b) {
    return [[b.rowSp !== a.rowSp, `Rows ${K.inch(b.rowSp)} apart`], [b.inRow !== a.inRow, `${K.inch(b.inRow)} in the row`], [b.rows !== a.rows, K.plural(b.rows, 'row')],
      [b.physicalLength !== a.physicalLength, `${num(b.physicalLength, 1)} ft`]].filter(([moved]) => moved).map(([, text]) => text);
  }
  /** What a tried change comes to, against the plan: only what moves. `idle`: nothing does, so there is nothing to keep. */
  function told(was, x, said) {
    const no = K.stops(was.p, x.p);
    if (no) return { text: no, bad: true, idle: false };
    const out = [], year = x.from.getFullYear(), harvest = harvestMoved(K.worth(was.p, was.r), K.worth(x.p, x.r));
    if (+x.from !== +was.from && year !== App.planYear()) out.push(`Goes in ${day(x.from)}, ${year}`);
    if (x.p.varietyId !== was.p.varietyId) out.push(K.niceName(x.r));
    if (+x.r.first !== +was.r.first || +x.out !== +was.out) out.push(`Pick ${span(x.r.first, x.r.last)}`);
    if (harvest) out.push(harvest);
    const text = out.join(', ') || said || lies(was.r, x.r).join(', ');
    return { text: text || 'Nothing changes', bad: false, idle: !text };
  }

  /** A sentence this does not read goes to Scout's bar, as typed, and is not sent by itself. */
  function handOn(text) {
    const mark = document.getElementById('pmark'), box = document.getElementById('pinput');
    if (mark) mark.click();
    if (!box) return;
    box.value = text;
    box.dispatchEvent(new Event('input', { bubbles: true }));
  }

  // ── the foot ──

  const act = (label, run, extra) => h('button.gc-act', { type: 'button', dataset: { hook: 'gc-act' }, onclick: run, ...extra }, label);
  const closer = (label, run) => h('button.gc-back', { type: 'button', 'aria-label': label, title: label, onclick: run }, '×');

  // outside a Loose ends walk, the pick whose mends were opened in place; another pick shuts them
  let opened = null;
  const picked = () => (App.state.sel ? `${App.state.sel.type}:${App.state.sel.id}` : '');
  App.on('sel', () => {
    if (opened !== picked()) opened = null;
  });

  /** What the bed has to settle: during a Loose ends walk its sentence and mends stand open; else one line that opens them. */
  function settle(H, bed) {
    const list = H.settleFor(bed.id);
    if (!list) return null;
    if (H.walking() || opened === picked()) return mends(H, list);
    const here = list.items.filter(i => i.beds.includes(bed.id)).length, says = list.items[list.at].says;
    const line = h('section.gc-settle.shut', { dataset: { hook: 'card-settle' } },
      h('p', { title: says, dataset: { hook: 'card-settle-says' } }, here > 1 ? [h('b', `${num(here)} to settle`), ' · '] : null, says),
      act('Settle', () => {
        opened = picked();
        const full = mends(H, list), foot = line.closest('.gc-scout');
        line.replaceWith(full);
        if (foot) foot.dataset.state = 'settle';
        const first = full.querySelector('button:not([hidden]):not(:disabled)');
        if (first) first.focus();
      }, { 'aria-expanded': 'false', dataset: { hook: 'card-settle-open' } }));
    return line;
  }
  /** "To settle 2 of 5", its sentence and its mends one under the other. */
  function mends(H, list) {
    const { items, at } = list, x = items[at];
    return h('section.gc-settle', { dataset: { hook: 'card-settle' } },
      h('div.gc-settle-head', h('b', { dataset: { hook: 'card-settle-count' } }, `To settle ${num(at + 1)} of ${num(items.length)}`),
        h('button.icon-btn', { type: 'button', 'aria-label': 'The one before', title: 'The one before', disabled: at === 0, dataset: { hook: 'card-settle-prev' }, onclick: () => H.walk(at - 1) }, '‹'),
        h('button.icon-btn', { type: 'button', 'aria-label': 'The next', title: 'The next', disabled: at >= items.length - 1, dataset: { hook: 'card-settle-next' }, onclick: () => H.walk(at + 1) }, '›')),
      h('p', { dataset: { hook: 'card-settle-says' } }, x.says),
      h('div.gc-mends', x.mends.map(m => h('button.gc-mend', { type: 'button', hidden: K.readOnly(), dataset: { hook: 'card-settle-mend' }, onclick: () => H.mend(at, m) }, h('b', m.label), m.detail ? h('small', m.detail) : null))));
  }

  /**
   * The foot of one planting's card. env: { C, H, live(y, places), keep(p, change, label), keepPlaces(T, at, label), plain }. plain: a line of
   * the card that is there only while there is something in it; the sentence is asked for from the card's menu (C.tell).
   */
  function make(env, x) {
    const { C, H } = env, box = h('div.gc-scout', { dataset: { hook: 'gc-scout' } });
    const face = h('button.gc-crest', { type: 'button', 'aria-label': 'Tell Scout what to change', title: 'Tell Scout what to change', disabled: K.readOnly() });
    face.innerHTML = K.CREST;
    const say = (...kids) => {
      clear(box);
      box.hidden = false;
      UI.add(box, [env.plain ? null : face, ...kids]);
    };
    const state = name => {
      if (name) box.dataset.state = name;
      else delete box.dataset.state;
    };
    const shut = () => {
      C.ask = false;
      rest();
    };
    const putBack = () => {
      env.live(x);
      rest();
    };

    function keepOffer(offer) {
      C.ask = false;
      if (offer.lines) {
        if (!App.setLines(x.p.id, offer.lines)) H.draw();
      } else if (offer.at) env.keepPlaces(offer.T, offer.at, offer.label);
      else env.keep(x.p, offer.change, offer.label);
    }
    /** A change that runs into another crop is not kept: the nearest day that fits, or what follows moved on. */
    function refusal(offer) {
      const nearer = K.nearest(x.p, offer.change);
      if (nearer) return act(`${day(E.s2d(nearer.date))} fits`, () => tryOn({ ...offer, change: nearer }));
      const more = K.pushed(x.p, offer.change);
      if (!more) return null;
      return act(more.who.length > 1 ? 'Move the rest too' : `Move the ${more.who[0]} too`, () => {
        C.ask = false;
        if (!App.commit(`Move ${K.joined(x.r)} and what follows`, more.ops)) H.draw();
      });
    }
    const answer = text => {
      state('say');
      return say(h('p', text), closer('Close', shut));
    };
    function tryOn(offer) {
      const y = K.read(K.after(x.p, offer.change));
      if (!y) return answer('That cannot be worked out here.');
      const s = told(x, y, offer.told);
      if (s.idle) return answer(`${s.text}.`);
      env.live(y, offer.at);
      state(s.bad ? 'bad' : 'try');
      const keep = s.bad ? refusal(offer) : h('button.gc-keep', { type: 'button', dataset: { hook: 'gc-keep' }, onclick: () => keepOffer(offer) }, 'Keep');
      return say(h('p', h('b', s.text)), keep, closer('Put it back', putBack));
    }
    function read(text) {
      const offer = understand(text, x);
      if (!offer) {
        shut();
        handOn(text);
      } else if (offer.say) answer(offer.say);
      else tryOn(offer);
    }
    function ask() {
      C.ask = true;
      state('ask');
      const input = h('input', { type: 'text', maxLength: 160, 'aria-label': 'Tell Scout what to change', placeholder: 'A week later, drip 3 in from the rows…', dataset: { hook: 'gc-ask' } });
      input.onkeydown = ev => {
        ev.stopPropagation();
        if (ev.key === 'Enter' && input.value.trim()) read(input.value);
        if (ev.key === 'Escape') shut();
      };
      const mic = K.art(K.MIC);
      const speak = h('button.gc-back', { type: 'button', 'aria-label': 'Speak to Scout', title: 'Speak', onclick: () => {
        const voice = document.getElementById('pvoice');
        if (voice) voice.click();
      } }, mic);
      say(input, speak);
      input.focus({ preventScroll: true });
    }
    /** The press on a notice's button. */
    function take(n) {
      if (n.top) root.LRFMapEdit.open({ bedId: x.r.b.id, returnToBed: true, returnToPlanting: x.p.id, field: 'leTop' });
      else if (n.seed) H.toSeeds(n.seed.variety);
      else if (n.ops) {
        if (!App.commit(n.label, n.ops)) H.draw();
      } else if (n.change) env.keep(x.p, n.change, n.label);
      else {
        root.LRFAhead.pickIn(n.next.opening.id, { cropId: n.next.fit.crop.id });
        App.select({ type: 'opening', id: n.next.opening.id, bedId: x.r.b.id });
      }
    }
    /** What a notice says, with its one button. Pointed at, the change it offers is tried on the pictures. */
    function noticeParts(n) {
      const peek = y => (n.change && !K.readOnly() ? () => env.live(y()) : null);
      const button = n.act && (!K.readOnly() || n.seed || n.next) ? act(n.act, () => take(n), { onpointerenter: peek(() => K.read(K.after(x.p, n.change))), onpointerleave: peek(() => x) }) : null;
      return [h('p', h('b', n.text), n.under ? h('small', n.under) : null), button];
    }
    function rest() {
      const held = C.over && C.over.id === x.p.id ? C.over : null, waiting = !held && settle(H, x.r.b);
      face.onclick = ask;
      state(waiting ? (waiting.classList.contains('shut') ? 'waiting' : 'settle') : null);
      const n = waiting ? null : held || notice(x, H);
      C.warned = !!(n && n.date);   // a date warning said here is not said again under every figure and step
      if (waiting) return say(waiting);
      if (!n && env.plain) {
        clear(box);
        box.hidden = true;
        return null;
      }
      if (!n) return say(K.readOnly() ? null : h('button.gc-tell', { type: 'button', dataset: { hook: 'gc-tell' }, onclick: ask }, 'Tell Scout what to change'));
      state(n.bad ? 'bad' : 'has');
      return say(...noticeParts(n));
    }
    rest();
    C.tell = ask;
    return box;
  }

  root.LRFCardScout = { make, settle, understand, told, notice };
})(window);
