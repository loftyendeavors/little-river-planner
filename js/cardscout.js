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

  /** The nearest day, later before earlier, on which `good` holds of the planting worked out again. */
  function dayNear(x, within, good) {
    for (let n = 1; n < within; n++) {
      for (const by of [n, -n]) {
        const change = { date: E.d2s(E.addDays(E.s2d(x.p.date), by)) }, y = K.read(K.after(x.p, change));
        if (y && good(y)) return { change, by };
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
    if (!found) return { bad: true, text: UI.plainDays(warn.t) };
    return { bad: true, text: rule(warn.t), act: `Move to ${day(E.s2d(found.change.date))}`, change: found.change, label: 'Change date' };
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
  function everyLineAt(x, inches) {
    const T = linesOf(x);
    if (!T || !T.n) return null;
    const R = BL.rowsAcross(K.eng(), x.r.b, x.p, x.r);
    const at = T.U.map(u => {
      const side = Math.sign(u.off) || (R.at[u.row] < R.W / 2 ? 1 : -1);
      return BL.tidy(K.clamp(R.at[u.row] + side * inches, BL.EDGE_CLEAR, R.W - BL.EDGE_CLEAR));
    });
    return { T, at, change: {}, label: 'Move the drip lines', told: `Every line ${K.inch(inches)} from its row` };
  }
  const WAYS = {
    shift: (x, q) => ({ change: { date: E.d2s(E.addDays(E.s2d(x.p.date), q.days)) }, label: 'Change date' }),
    date: (x, q) => ({ change: { date: E.d2s(new Date(App.planYear(), q.month, q.day)) }, label: 'Change date' }),
    harvestDays: (x, q) => ({ change: { hw: q.days, harvestMode: 'window' }, label: 'Change harvest days' }),
    dripOff: (x, q) => everyLineAt(x, q.inches),
    dripCount: (x, q) => (K.eng().isSoilBed(x.r.b) ? { change: { tapeLines: q.count, tapeLinesAt: new Date().toISOString(), tapeAt: null }, lines: q.count, label: 'Change drip lines', told: K.plural(q.count, 'drip line') } : null),
    rowSpacing: (x, q) => (K.eng().isSoilBed(x.r.b) ? { change: { rowSp: q.inches, ...(x.p.tapeAt ? { tapeAt: null } : {}) }, label: 'Change row spacing' } : null),
    inRow: (x, q) => (K.eng().isSoilBed(x.r.b) ? { change: { inRow: q.inches }, label: 'Change spacing in the row' } : null),
    length: (x, q) => {
      if (!K.eng().isSoilBed(x.r.b)) return null;
      const feet = q.half ? x.r.cap / 2 : q.whole ? '' : q.feet;
      const edit = root.LRFPanels.edit.length(K.eng(), x.p, feet);
      return edit ? { change: edit[0], label: 'Change length' } : null;
    },
    rows: (x, q) => {
      const e = K.eng(), f = e.isSoilBed(x.r.b) && e.footprint(x.p, x.r);
      if (!f) return null;
      const total = f.rows ? f.rows.total : x.r.rows, change = root.LRFRails.rowsChange(e, x.p, f.rows ? f.rows.start : 0, Math.min(total, q.rows), total);
      return change ? { change, label: 'Change rows' } : null;
    },
    variety: (x, q) => ({ change: { varietyId: q.id, variety: null }, label: 'Change variety' }),
    why: x => ({ say: why(x) }),
  };
  /** What the sentence asks of this planting: { change, label, told? } or { say }, or null where it is not one that is read. */
  function understand(text, x) {
    const q = root.LRFCardSay.read(text, { varieties: K.eng().varietiesOf(x.p.cropId) });
    return q ? WAYS[q.type](x, q) : null;
  }

  /** What a tried change comes to, against the plan: only what moves. */
  function told(was, x, said) {
    const hit = K.clashes(x.p, x.r);
    if (hit.length) return { text: `Runs into the ${K.joined(K.eng().calc(hit[0].p))}`, bad: true };
    const a = K.worth(was.p, was.r), b = K.worth(x.p, x.r), out = [];
    if (x.p.varietyId !== was.p.varietyId) out.push(K.niceName(x.r));
    if (+x.r.first !== +was.r.first || +x.out !== +was.out) out.push(`Pick ${span(x.r.first, x.r.last)}`);
    if (a && b && a.amount !== b.amount) {
      const by = b.units - a.units;
      out.push(`${by > 0 ? '+' : '−'}${root.LRFForecast.amount(Math.abs(by), b.unit, 'produce')}`);
    }
    const rows = x.r.rowSp !== was.r.rowSp ? `Rows ${K.inch(x.r.rowSp)} apart` : 'Nothing changes';
    return { text: out.join(', ') || said || rows, bad: false };
  }

  /** A sentence this does not read goes to Scout's bar, as typed, and is not sent for him. */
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

  /** The foot of one planting's card. env: { C, H, live(y), keep(p, change, label), keepPlaces(T, at, label) }. */
  function make(env, x) {
    const { C, H } = env, box = h('div.gc-scout', { dataset: { hook: 'gc-scout' } });
    const face = h('button.gc-crest', { type: 'button', 'aria-label': 'Tell Scout what to change', title: 'Tell Scout what to change', disabled: K.readOnly() });
    face.innerHTML = K.CREST;
    const say = (...kids) => {
      clear(box);
      UI.add(box, [face, ...kids]);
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
    function tryOn(offer) {
      const y = K.read(K.after(x.p, offer.change));
      if (!y) return say(h('p', 'That cannot be worked out here.'), closer('Close', shut));
      const s = told(x, y, offer.told);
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
      } else if (offer.say) {
        state('say');
        say(h('p', offer.say), closer('Close', shut));
      } else tryOn(offer);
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
        C.fit = { id: n.next.opening.id, cropId: n.next.fit.crop.id };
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
      if (waiting) return say(waiting);
      const n = held || notice(x, H);
      if (!n) return say(K.readOnly() ? null : h('button.gc-tell', { type: 'button', dataset: { hook: 'gc-tell' }, onclick: ask }, 'Tell Scout what to change'));
      state(n.bad ? 'bad' : 'has');
      return say(...noticeParts(n));
    }
    rest();
    return box;
  }

  root.LRFCardScout = { make, settle, understand };
})(window);
