/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Loose ends (#1381): the card its key in the bar opens, and on a phone its line under More. What stands on it is worked out by
 * LRFPanels.looseEnds(); this file draws it and opens what is pressed. What needs the grower stands first, each thing by name with one
 * key: the answer itself where the planner has one that is safe to give in one press, else the way to where it is mended. What was just
 * answered says so with its Undo. What can wait is asked one thing at a time, and long lists are one line with their count.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, P = root.LRFParts, { h, num } = root.LRFUI;
  const MOST = 3;   // more than this at once is a list to work through, and that is walked where it is mended
  let box = null, from = null, busy = false;
  let given = [];   // the answers given while the card is open: [{ r, x, step }], the last one shown
  const phone = () => document.body.classList.contains('phone');
  /** What these two ask is mended on Seed as a computer has it, so on a phone they say where that is and have no key. */
  const away = r => phone() && (r.key === 'lots' || r.key === 'starts');
  const AWAY = 'In Seeds, in the full planner';

  function go(open) {
    close();
    root.LRFPhoneBar.close();   // the Map may already be the page under More
    open();
  }
  /** The things to name: the first of every kind, then the second of each, so that a long kind never hides a short one. */
  function named(rows) {
    const lists = rows.map(r => ({ r, items: r.items ? r.items(MOST) : [r] })), out = [];
    // what is answered nowhere but here is always named, or its question could not be reached
    for (let i = 0; i < MOST; i++) for (const { r, items } of lists) if (items[i] && (out.length < MOST || (r.here && !i))) out.push({ r, x: items[i] });
    return out.sort((a, b) => rows.indexOf(a.r) - rows.indexOf(b.r));
  }
  const top = () => App.state.undo[App.state.undo.length - 1];
  /** The last answer given here, while its step is still the last one of the plan: only then can it be taken back by itself. */
  function lastGiven() {
    while (given.length && given[given.length - 1].step !== top()) given.pop();
    return given[given.length - 1] || null;
  }
  /** Give the answer. The plan may have moved since the card was drawn: then nothing is given, and the card is drawn as the plan is now. */
  async function give(r, x) {
    if (busy) return;
    busy = true;
    try {
      const was = top(), at = Date.now();
      if (await x.answer.run() && top() !== was) given.push({ r, x, step: top() });
      else {
        const last = App.lastChange();
        if (!last || last.kind !== 'refused' || last.at < at) root.LRFUI.toast('The plan has changed since. Nothing was changed.');   // a refusal has already said why
      }
      root.LRFPanels.drawLoose();
      await root.LRFPanels.settled();   // until the card is drawn again its keys still ask what was just answered
    } finally {
      busy = false;
    }
  }
  function takeBack(e, last) {
    if (busy || e.detail > 1) return;   // the second press of a double click on the answer, whose place this key has taken
    App.undo({ forStep: last.step, quiet: true });
  }
  /** What was answered, in the place of the question. */
  function givenEl(last) {
    const undo = P.key('Undo', e => takeBack(e, last), { look: 'white', label: `Undo: ${last.x.answer.done.name}` });
    undo.dataset.loose = last.r.key;
    const el = rowEl(last.r, { ...last.x, ...last.x.answer.done, answer: null }, undo);
    el.classList.add('np-end-given');
    el.dataset.hook = 'loose-given';
    return el;
  }
  function rowEl(r, x, keys) {
    const crop = x.crop && App.state.engine.crop(x.crop);
    const words = [h('b', x.name), h('small', keys ? x.detail : AWAY)];
    // where the key is the answer, the words open the place, for another answer than the one offered
    return h('div.np-end', h('span.np-end-pic', crop ? P.tile({ varietyId: x.variety, cropId: crop.id, color: App.state.engine.cropColor(crop), label: crop.name }) : h('span.np-tile.np-sign', P.icon(r.sign || 'ends'))),
      x.answer || x.answers ? h('button.np-end-words', { type: 'button', dataset: { show: r.key }, onclick: () => go(x.open) }, words) : h('span.np-end-words', words), keys);
  }
  function keyOf(words, r, press, main) {
    const el = P.key(words, press, { look: main ? 'go' : null });
    el.dataset.loose = r.key;
    return el;
  }
  /** The key that is the answer. The second press of a double click is not one: the next question may already stand in this one's place. */
  const giveKey = (r, x, main) => keyOf(phone() ? x.answer.phone : x.answer.words, r, e => e.detail > 1 || give(r, x), main);
  /** The two answers of a question only the grower can settle, side by side: neither is the one the planner would give. */
  const twoKeys = (r, x) => h('span.np-end-two', x.answers.map(answer => giveKey(r, { ...x, answer, answers: null }, false)));
  /** An answer that asks for its day in a window of its own, over the page the card was opened on. */
  function answerKey(words, ask, name) {
    const el = P.key(words, () => {
      close();
      ask();
    });
    Object.assign(el.dataset, name);
    return el;
  }
  const lineEl = r => (away(r)
    ? h('div.np-end-line', { dataset: { loose: r.key } }, h('span', h('b', r.name), h('small', AWAY)), h('span', num(r.n)))
    : h('button.np-end-line', { type: 'button', dataset: { loose: r.key }, onclick: () => go(r.open) }, h('b', r.name), h('span', num(r.n)), P.icon('right')));
  function body(rows) {
    const needs = rows.filter(r => r.kind === 'needs'), wait = rows.filter(r => r.kind === 'minute'), asks = wait.filter(r => r.ask), first = named(needs), out = [], last = lastGiven();
    const can = last && last.r.kind === 'minute';   // an answer stands where its question stood
    if (last && !can) out.push(givenEl(last));
    if (needs.length) {
      const main = first.find(({ r }) => !away(r));
      for (const f of first) out.push(rowEl(f.r, f.x, away(f.r) ? null : f.x.answers ? twoKeys(f.r, f.x) : f.x.answer ? giveKey(f.r, f.x, f === main) : keyOf(f.r.go, f.r, () => go(f.x.open), f === main)));
      const left = r => {
        const told = first.filter(f => f.r === r).length;
        return r.items ? r.n > told : !told;   // a kind with no things of its own is told by its one row
      };
      out.push(needs.filter(left).map(lineEl));
    } else out.push(h('div.np-end', h('span.np-end-pic', h('span.np-end-none', P.icon('tick'))), h('span.np-end-words', h('b', 'Nothing needs you'))));
    if (wait.length || can) out.push(h('h3', { dataset: { kind: 'minute' } }, 'When you have a minute'));
    if (asks.length) {
      const [r] = asks, more = asks.length - 1;
      const el = rowEl(r, { ...r, detail: more ? `${r.detail}, and ${num(more)} more to ask` : r.detail }, h('span.np-end-two', answerKey('Still picking', r.still, { hook: 'loose-still' }), answerKey('Already out', r.alreadyOut, { hook: 'loose-out' })));
      Object.assign(el.dataset, { hook: 'loose-pullout', loose: r.key });
      out.push(el);
    }
    if (can) out.push(givenEl(last));
    for (const r of wait.filter(x => x.question)) {
      const q = { open: r.open, ...r.question };
      out.push(q.answer ? rowEl(r, q, giveKey(r, q, false)) : rowEl(r, { ...q, answer: true }, answerKey(q.go, q.run, { loose: r.key })));
    }
    out.push(wait.filter(r => !r.ask && !r.question).map(lineEl));
    return out.flat();
  }
  const noteOf = rows => {
    const n = root.LRFPanels.needsYou(rows);
    return n ? `${num(n)} ${n === 1 ? 'needs' : 'need'} you` : '';
  };
  /** The card as the plan stands now, kept where it was scrolled to and on the key the keyboard was on. */
  function draw(rows) {
    if (!box) return;
    const held = box.contains(document.activeElement) ? document.activeElement.dataset : null, at = box.scrollTop, list = box.querySelector('.np-ends');
    list.replaceChildren(...body(rows));
    box.querySelector('header small').textContent = noteOf(rows);
    box.scrollTop = at;
    if (held && !box.contains(document.activeElement)) ((held.loose && box.querySelector(`[data-loose="${CSS.escape(held.loose)}"]:is(button)`)) || box.querySelector('header button')).focus({ preventScroll: true });
  }
  function leave() {
    box = null;
    given = [];
    if (from) from.setAttribute('aria-expanded', 'false');
    from = null;
  }
  const close = () => {
    if (box) root.LRFBarCard.shut();
  };
  function open(rows, by) {
    const card = P.sheet('Loose ends', { id: 'looseList', note: h('small'), close: root.LRFBarCard.back, hook: 'loose-list' }, h('div.np-ends'));
    root.LRFBarCard.open(card, { from: by, leave });
    box = card;
    from = by;
    draw(rows);
    by.setAttribute('aria-expanded', 'true');
  }
  root.LRFLooseEnds = { open, close, draw, isOpen: () => !!box, answered: () => !!box && !!lastGiven(), from: () => from };
})(window);
