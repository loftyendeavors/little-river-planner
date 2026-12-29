/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Kitchens (#1308, docs/design/kitchens/round-6): what every kitchen asks for this season, a kitchen a row and an ask a card, and the answers.
 *
 * js/kitchenasks.js reads the asks and says what an answer is; this file draws them. An answer is saved in the plan as it is pressed.
 * The kitchen is told only by Send: one note on its own link, read and changed first.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, E = root.LRFEngine, F = root.LRFForecast, P = root.LRFParts, K = root.LRFKitchenAsks, Links = root.LRFChefLinks;
  const { $, h, add, clear, num, toast } = root.LRFUI;
  const { SHORT } = root.LRFAsked;
  const OPEN = 30000, AWAY = 300000;   // milliseconds between two readings of the links: with the page on screen, and behind another
  const LONGEST = 1500;   // letters in one note, as the chef service takes it
  const DONE = { yes: 'Approved', hold: 'On hold', no: 'Declined' };
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const book = { inbox: null, pages: [], signature: '', at: 0, tried: 0, busy: false, trouble: '' };
  // card: the ask that is open, with the amount and the weeks chosen in it so far. tell: the kitchen whose answers are read before they go.
  const ui = { card: null, tell: null, use: '', sending: '' };
  const phone = () => P.onPhone(), here = () => App.state.view === 'kitchens' && App.state.ready;
  const shown = () => root.LRFHarvestView.chefShown();
  const plural = (n, one, many = `${one}s`) => `${num(n)} ${n === 1 ? one : many}`;
  const lower = s => s.charAt(0).toLowerCase() + s.slice(1);
  const monthOf = key => +key.slice(5, 7) - 1;
  const shortDay = key => `${MONTHS[monthOf(key)].slice(0, 3)} ${+key.slice(8)}`;

  // ── what is asked ──
  const modelNow = () => F.kept(App.state.engine, { use: 'commercial' });
  let kept = null;
  /** Every kitchen with its asks, what the farm can fill first. [] until the links have been read once. */
  function kitchens() {
    const { plan, engine: eng } = App.state, today = App.today();
    if (!book.inbox || !shown()) return [];
    if (kept && kept.eng === eng && kept.inbox === book.inbox && kept.today === today) return kept.list;
    const model = modelNow(), list = K.read({ inbox: book.inbox, crops: Links.catalog(plan, eng, model, 'library'), plan, eng, model, today });
    const part = a => (a.weeks.length ? K.canOf(a).length / a.weeks.length : a.row ? 0 : -1);
    for (const k of list) k.asks.sort((a, b) => part(b) - part(a));
    list.sort((a, b) => !a.asks.length - !b.asks.length);   // those that ask for something, in the plan's own order
    kept = { eng, inbox: book.inbox, today, list };
    return list;
  }
  const waiting = k => k.asks.filter(a => !a.answer);
  const find = key => kitchens().flatMap(k => k.asks).find(a => a.key === key);
  const buyerOf = id => (App.state.plan.customers || []).find(c => c.id === id);
  const pageOf = id => book.pages.find(x => x.account === id && x.year === String(modelNow().year));
  /** An ask with one amount every week in place of what was asked: the same weeks, short where the farm has too little for that. */
  const weeksOf = (a, amount) => (amount ? a.weeks.map(w => ({ ...w, short: a.apart ? !(w.have > 0) : w.have < amount * SHORT })) : a.weeks);

  // ── answering ──
  function save(label, change) {
    const before = K.answersOf(App.state.plan), after = change(before);
    return App.commit(label, [{ kind: 'own', key: 'kitchenAnswers', before, after }], { page: true });
  }
  function answer(a, say, more = {}) {
    const words = { yes: 'Approve', hold: 'Hold', no: 'Decline' }[say], k = kitchens().find(x => x.id === a.kitchen);
    if (save(`${words} ${lower(a.name)} for ${k.name}`, was => K.give(was, a, say, { ...more, today: App.today() }))) shut();
  }
  function approveAll(k) {
    const can = waiting(k).filter(a => a.row && K.canOf(a).length);
    if (save(`Approve what you have for ${k.name}`, was => can.reduce((all, a) => K.give(all, a, 'yes', { today: App.today() }), was))) shut();
  }
  function undo(k) {
    if (save(`Take back the answers to ${k.name}`, was => K.takeBack(was, k.asks))) shut();
  }

  // ── telling the kitchen ──
  /**
   * The name a note goes under: the same for the same answers after the same last note. A note sent twice, because its answer was lost on
   * the way, is then one note at the service, and one that arrived is known by it when the links are read again.
   */
  async function noteName(asks, last) {
    const text = JSON.stringify([last, asks.map(a => [a.key, a.answer]).sort((a, b) => a[0].localeCompare(b[0]))]);
    const hex = [...new Uint8Array(await root.crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))].map(n => n.toString(16).padStart(2, '0')).join('');
    return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20, 32)].join('-');
  }
  const farmNotes = id => ((book.inbox?.conversations || []).find(c => c.restaurant.id === id && String(c.year) === String(modelNow().year))?.notes || []).filter(n => n.side === 'farm');
  /** Marked as told, those of these answers that still stand as they were sent. */
  function markSent(k, asks) {
    const now = K.answersOf(App.state.plan), same = asks.filter(a => JSON.stringify(now[a.key]) === JSON.stringify(a.answer));
    return !same.length || save(`Answers sent to ${k.name}`, was => K.sent(was, same, App.today()));
  }
  /** Answers whose note did arrive, though the planner was closed or lost the connection before it knew. */
  async function settleSent() {
    for (const k of kitchens()) {
      const asks = K.untold(k.asks), notes = farmNotes(k.id);
      if (!asks.length || !notes.length || ui.sending) continue;
      if (await noteName(asks, notes.length > 1 ? notes[notes.length - 2].id : '') === notes[notes.length - 1].id) markSent(k, asks);
    }
  }
  async function send(k) {
    const asks = K.untold(k.asks), text = (ui.tell.text ?? K.letter(k.asks)).trim();
    if (ui.sending || !asks.length || !text || text.length > LONGEST) return;
    ui.sending = k.id;
    ui.tell.trouble = '';
    draw();
    try {
      const link = await Links.manage(buyerOf(k.id));
      if (!link.reply || link.paused) throw Object.assign(new Error('Their page is paused or gone. Open it from the kitchen’s name.'), { code: 'setup' });
      const got = await link.reply(text, await noteName(asks, farmNotes(k.id).at(-1)?.id || ''));
      if (!Array.isArray(got?.notes)) throw new Error();
      ui.sending = '';
      markSent(k, asks);
      ui.tell = null;
      toast(`Sent to ${k.name}`);
      load(true);
    } catch (err) {
      ui.sending = '';
      const why = err?.code === 'setup' ? err.message : 'It could not be sent. Your answers are saved: try again in a moment.';
      if (ui.tell?.id === k.id) ui.tell.trouble = why;
      else toast(`Not sent to ${k.name}. ${why}`);   // its window was left meanwhile
    }
    draw();
  }

  // ── reading the links ──
  async function load(now) {
    if (book.busy || !shown() || !App.state.ready) return;
    const stops = Links.waiting();
    if (stops) {
      book.trouble = stops;
      draw();
      return;
    }
    // Behind another page nothing is pushed up for this: it waits until the plan is in the cloud anyway.
    if (!here() && !App.sync()?.chefBase?.()) return;
    if (!now && Date.now() - book.tried < (here() ? OPEN : AWAY) - 1000) return;
    book.busy = true;
    book.tried = Date.now();
    const { signature, trouble } = book;
    try {
      const inbox = await Links.inbox(), pages = await Links.pages(), mark = inbox.signature + JSON.stringify(pages);
      if (mark !== signature) Object.assign(book, { inbox, pages, signature: mark });
      Object.assign(book, { at: Date.now(), trouble: '' });
    } catch (err) {
      book.trouble = err?.code === 'setup' ? err.message : 'What kitchens ask for could not be read.';
    }
    book.busy = false;
    if (book.signature !== signature) {
      root.LRFPanels.drawLoose();
      root.LRFHarvestView.render();
      await settleSent();
    }
    if (book.signature !== signature || book.trouble !== trouble || !signature) draw();
  }

  // ── the ways to today's Chef links ──
  function setup(...args) {
    shut();
    root.LRFChefSetup.open(...args);
    document.querySelector('dialog.chef-setup')?.addEventListener('close', () => load(true), { once: true });
  }

  // ── a card ──
  const amountOf = a => (a.weeks.length || a.amount ? K.amountWords(a.weeks.length ? a.weeks.map(w => w.asked) : [a.amount], a.unit, a.group) : '') || 'Any amount';
  const saysOf = a => (!a.row ? (a.crop ? 'Not in your plan' : 'You don’t grow it') : a.more ? (a.amount ? `${amountOf(a)}, or more` : 'More, no amount given') : !a.weeks.length ? 'None left to give' : amountOf(a));
  function photo(a, size) {
    const c = a.crop && App.state.engine.crop(a.crop), v = c && App.state.engine.varietiesOf(a.crop)[0];
    return h('span.np-kt-photo', c ? root.LRFThumbs.el({ varietyId: v && v.id, cropId: a.crop, color: App.state.engine.cropColor(c), label: c.name, size }) : P.icon('field'));
  }
  /** The months any kitchen asks for, each with its weeks, so that a week stands in the same place on every card. */
  function monthsOf(list) {
    const model = modelNow(), asked = new Set(list.flatMap(k => k.asks).flatMap(a => a.weeks.map(w => w.key.slice(0, 7))));
    const months = [...asked].sort().map(key => ({ key, weeks: [] }));
    for (const w of F.periods(model, 'week')) months.find(m => m.key === w.key.slice(0, 7))?.weeks.push(w.key);
    return months;
  }
  function squares(a, months) {
    const by = new Map(a.weeks.map(w => [w.key, w])), short = months.length > 8;
    return h('span.np-kt-weeks', { role: 'img', 'aria-label': `You have ${K.canOf(a).length} of ${plural(a.weeks.length, 'week')}` }, months.map(m =>
      h('span', { 'data-off': !m.weeks.some(w => by.has(w)), style: { flexGrow: m.weeks.length } }, h('small', MONTHS[monthOf(m.key)].slice(0, short ? 1 : 3)),
        h('i', m.weeks.map(w => h('u', { dataset: { is: !by.has(w) ? 'off' : by.get(w).short ? 'short' : 'have' } }))))));
  }
  function card(a, k, months) {
    const can = K.canOf(a), on = ui.card?.key === a.key, told = a.answer, act = (say, words, small) =>
      h('button.np-kt-yes', { type: 'button', dataset: { at: `${say}/${a.key}`, hook: 'kt-answer' }, 'aria-label': `${words} ${lower(a.name)}${small ? `, ${small}` : ''}`, onclick: () => answer(a, say) }, h('b', words), small ? h('small', small) : null);
    return h('article.np-kt-ask', { 'data-on': on, 'data-done': told ? told.answer : null, dataset: { hook: 'kt-ask', crop: a.crop, ask: a.key } },
      h('button.np-kt-face', { type: 'button', 'aria-expanded': String(on), 'aria-haspopup': 'dialog', 'aria-label': `${a.name}, ${saysOf(a)}`, dataset: { at: `face/${a.key}`, hook: 'kt-face' }, onclick: () => (on ? back() : openCard(a)) },
        photo(a, 96), h('span.np-kt-what', h('b', a.name), h('small', { title: saysOf(a) }, saysOf(a))), a.weeks.length ? squares(a, months) : null),
      told ? h('span.np-kt-done', { dataset: { is: told.answer, hook: 'kt-done' } }, h('b', DONE[told.answer]), told.answer === 'yes' ? h('small', plural(Object.keys(told.weeks || {}).length, 'week')) : null)
        : a.row && can.length ? act('yes', 'Approve', plural(can.length, 'week')) : act('no', 'Decline'),
      on ? openedCard(a) : null);
  }

  // ── a card pressed: its amount to change, its weeks to take in or out, and the other two answers ──
  function openCard(a) {
    const was = a.answer?.answer === 'yes' ? a.answer.weeks : null, amounts = was ? [...new Set(Object.values(was))] : [];
    // an answer given is opened as it stands
    const amount = amounts.length === 1 && a.weeks.some(w => was[w.key] != null && w.asked !== amounts[0]) ? amounts[0] : 0;
    Object.assign(ui, { tell: null, use: '', card: { key: a.key, amount, weeks: was ? new Set(Object.keys(was)) : null, typed: null } });
    draw();
    $('ktWrap').querySelector('.np-kt-open')?.focus({ preventScroll: true });
  }
  const picksOf = (a, c) => a.weeks.filter((w, i) => (c.weeks ? c.weeks.has(w.key) : !weeksOf(a, c.amount)[i].short)).map(w => w.key);
  /** What Successions opens on: the first weeks the farm is short, with what is missing in the worst of them. Null where it can't plan the crop in this unit. */
  function moreOf(a, weeks) {
    const run = [], missing = w => (ui.card.amount || w.asked) - w.have;
    if (!a.row || a.apart) return null;
    for (let i = weeks.findIndex(w => w.short); i >= 0 && i < weeks.length && weeks[i].short; i++) run.push(weeks[i]);
    if (!run.length) return null;
    const week = { key: run[0].key, end: E.addDays(E.s2d(run[run.length - 1].key), 6) }, gap = Number(Math.max(...run.map(missing)).toFixed(2));
    return gap > 0 ? root.LRFChefInbox.succession({ row: a.row, week, gap }, App.state.engine, root.LRFHarvestView.plannable) : null;
  }
  function openedCard(a) {
    const c = ui.card, weeks = weeksOf(a, c.amount), picks = picksOf(a, c), unit = F.unitWord(2, a.unit, a.group) || '';
    const asked = c.amount || a.amount, plan = moreOf(a, weeks);
    const turn = key => {
      const next = new Set(picks);
      if (!next.delete(key)) next.add(key);
      c.weeks = next;
      draw();
    };
    const have = w => (w.have < 10 ? num(w.have, 1) : num(w.have, 0));
    const notes = [a.more ? 'They want more and gave no amount. Ask them how much.' : '', a.words ? `They asked for ${a.words}.` : '', a.apart ? `You count it in ${F.unitWord(2, a.row.unit, a.row.group) || 'pieces'}, so the amounts can’t be compared.` : '',
      a.was ? `You answered “${DONE[a.was.answer]}” before they changed what they ask for.` : '', a.answer?.told ? `They were told on ${shortDay(a.answer.told)}.` : ''].filter(Boolean);
    return h('div.np-kt-open', { role: 'dialog', 'aria-label': a.name, tabIndex: -1, dataset: { hook: 'kt-open' } },
      h('header', h('h3', a.name), asked ? h('label.np-kt-amount', h('input', { type: 'number', min: 0, step: 'any', inputMode: 'decimal', value: c.typed ?? String(asked), 'aria-label': `Amount a week${unit ? `, ${unit}` : ''}`, dataset: { at: 'amount' },
        onfocus: e => e.target.select(), oninput: e => { c.typed = e.target.value; }, onchange: e => {
          const n = +e.target.value;
          Object.assign(c, { amount: n > 0 && !(n === a.amount && !a.varies) ? n : 0, weeks: null, typed: null });
          draw();
        } }), h('small', unit ? `${unit} a week` : 'a week')) : null, P.key('', back, { icon: 'close', label: 'Close', look: 'quiet' })),
      notes.map(x => h('p.np-kt-say', x)),
      a.weeks.length ? h('div.np-kt-days', weeks.map(w => h('button', { type: 'button', 'aria-pressed': String(picks.includes(w.key)), 'data-short': w.short, 'aria-label': `Week of ${shortDay(w.key)}, you have ${have(w)}${w.short ? ', short' : ''}`, dataset: { at: `week/${w.key}`, hook: 'kt-week' }, onclick: () => turn(w.key) },
        h('small', shortDay(w.key)), h('b', have(w))))) : null,
      a.weeks.length ? h('div.np-kt-under', h('p', 'What you have each week. Press a week to leave it out.'), plan ? P.key('Plan more', () => {
        shut();
        App.openAhead(plan);
      }, { look: 'quiet', hook: 'kt-plan' }) : null) : null,
      h('footer', a.weeks.length ? P.key(`Approve ${plural(picks.length, 'week')}`, () => answer(a, 'yes', { weeks: picks, amount: c.amount }), { look: 'go', shut: !picks.length, hook: 'kt-approve' }) : null,
        P.key('Hold', () => answer(a, 'hold'), { hook: 'kt-hold' }), P.key('Decline', () => answer(a, 'no'), { hook: 'kt-decline' })));
  }

  // ── the words that go ──
  function openTell(k) {
    Object.assign(ui, { card: null, use: '', tell: { id: k.id, text: null, trouble: '' } });
    draw();
    $('ktWrap').querySelector('.np-kt-open')?.focus({ preventScroll: true });
  }
  function openedTell(k) {
    const t = ui.tell, busy = !!ui.sending, words = t.text ?? K.letter(k.asks), long = words.length > LONGEST, write = t.text != null || long;
    const go = P.key(busy ? 'Sending…' : 'Send', () => send(k), { look: 'go', shut: busy || long || !words.trim(), hook: 'kt-send' });
    const count = h('p.np-kt-say', { role: 'status' });
    const measure = n => {
      count.textContent = n > LONGEST ? `${num(n - LONGEST)} letters too long for one note.` : '';
      go.disabled = busy || n > LONGEST || !n;
    };
    measure(words.trim().length);
    return h('div.np-kt-open.np-kt-tell', { role: 'dialog', 'aria-label': `Tell ${k.name}`, tabIndex: -1, dataset: { hook: 'kt-tell' } },
      h('header', h('h3', `Tell ${k.name}`), P.key('', back, { icon: 'close', label: 'Close', look: 'quiet' })),
      write ? h('textarea', { rows: 8, readOnly: busy, 'aria-label': `What ${k.name} is told`, dataset: { at: 'words' }, oninput: e => {
        t.text = e.target.value;
        measure(t.text.trim().length);
      } }, words) : h('p', words), count, t.trouble ? h('p.np-kt-say', { role: 'alert' }, t.trouble) : null,
      h('footer', go, write ? null : P.key('Change the words', () => {
        t.text = words;
        draw();
        $('ktWrap').querySelector('textarea').focus();
      }, { shut: busy }), P.key('Undo', () => undo(k), { shut: busy, hook: 'kt-undo' })));
  }

  // ── what a kitchen said it would use: a preference from its page, never an amount ──
  const usesOf = k => root.LRFChefInbox.preferences((book.inbox.choices || []).filter(c => c.restaurant.id === k.id), modelNow().year)[0];
  function openedUse(k) {
    return h('div.np-kt-open', { role: 'dialog', 'aria-label': `What ${k.name} would use`, tabIndex: -1, dataset: { hook: 'kt-uses' } },
      h('header', h('h3', `What ${k.name} would use`), P.key('', back, { icon: 'close', label: 'Close', look: 'quiet' })),
      usesOf(k).groups.map(g => h('p', h('b', `${g.label}: `), g.crops.join(', '))));
  }

  // ── a kitchen ──
  function kitchen(k, months) {
    const left = waiting(k), ready = K.untold(k.asks).length, can = left.some(a => a.row && K.canOf(a).length), page = pageOf(k.id);
    const state = k.stale ? h('small', 'Their page is being brought up to date') : left.length ? h('em', `${num(left.length)} to answer`) : h('small', !page ? 'No page yet' : page.paused ? 'Their page is paused' : k.asks.length ? 'All answered' : 'Nothing asked for yet');
    return h('section.np-kt-kitchen', { dataset: { hook: 'kt-kitchen', kitchen: k.id } },
      h('header', h('button.np-kt-name', { type: 'button', dataset: { at: `name/${k.id}` }, title: 'Their page, its link and your notes', onclick: () => setup(k.id) }, h('h2', k.name), P.icon('right')), state,
        k.note ? h('button.np-kt-note', { type: 'button', dataset: { at: `note/${k.id}` }, title: 'Open your notes with them', onclick: () => setup(k.id, true) }, `“${k.note}”`) : null,
        usesOf(k) ? h('button.np-kt-use', { type: 'button', dataset: { at: `use/${k.id}`, hook: 'kt-use' }, 'aria-expanded': String(ui.use === k.id), onclick: () => {
          Object.assign(ui, { card: null, tell: null, use: ui.use === k.id ? '' : k.id });
          draw();
        } }, 'What they would use') : null,
        ready ? P.key(`Send ${plural(ready, 'answer')}`, () => openTell(k), { look: 'go', hook: 'kt-ready' }) : can ? P.key('Approve what you have', () => approveAll(k), { look: 'white', hook: 'kt-all' }) : null,
        ui.tell?.id === k.id && ready ? openedTell(k) : ui.use === k.id ? openedUse(k) : null),
      h('div.np-kt-asks', k.asks.length ? k.asks.map(a => card(a, k, months)) : !page && !k.stale ? P.key('Make their page', () => setup(k.id), { hook: 'kt-make' }) : null));
  }

  // ── the page ──
  const TABS = view => {
    const all = P.pagesOf('kitchens').filter(([id]) => id !== view), at = all.findIndex(([id]) => id === 'orders');
    if (at >= 0) all.splice(at + 1, 0, ['stock', 'Inventory'], ['bills', 'Invoices']);
    return all;
  };
  const go = view => (['stock', 'bills'].includes(view) ? root.LRFOrders.open(App, view) : root.LRFSowView.openPage(view));
  /** What is still being read, or why it could not be; with asks on the page from an earlier reading, when that was. */
  function status() {
    if (!book.trouble && book.inbox) return null;
    const words = !book.trouble ? 'Reading what kitchens ask for…' : book.inbox ? `${book.trouble} This is from ${new Date(book.at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}.` : book.trouble;
    return h('div.np-kt-status', { role: 'status', dataset: { hook: 'kt-status' } }, h('p', words), book.trouble && !App.windowState() ? P.key('Try again', () => load(true), { look: 'white' }) : null);
  }
  function draw() {
    if (!here()) return;
    const host = $('ktWrap'), view = host.parentElement, top = view.scrollTop, held = host.contains(document.activeElement) ? document.activeElement : null, at = held?.dataset.at, small = phone();
    const caret = held?.tagName === 'TEXTAREA' ? [held.selectionStart, held.selectionEnd] : null, inside = held?.closest('.np-kt-open'), list = kitchens(), months = monthsOf(list);
    if (ui.card && !find(ui.card.key)) ui.card = null;
    if (ui.tell && !list.some(k => k.id === ui.tell.id && K.untold(k.asks).length)) ui.tell = null;
    const plus = P.key(small ? '' : 'New kitchen', () => setup('', false, true), { icon: 'plus', look: 'white', label: small ? 'New kitchen' : null, hook: 'kt-new' });
    const legend = list.some(k => k.asks.some(a => a.weeks.length)) ? h('p.np-kt-key', h('u', { dataset: { is: 'have' } }), 'You have it', h('u', { dataset: { is: 'short' } }), 'Short') : null;
    // wide enough for its squares, and for its name beside its key
    host.style.setProperty('--np-kt-wide', `${Math.max(264, 76 + months.reduce((n, m) => n + m.weeks.length * 11 + 2, 0))}px`);
    add(clear(host), small ? [P.phoneHead('Kitchens', { back: () => root.LRFSowView.openPage(P.pagesOf('kitchens').some(([id]) => id === 'orders') ? 'orders' : 'harvest'), keys: plus }), legend]
      : P.head('Kitchens', { tabs: TABS('kitchens'), view: '', open: go, name: 'Harvest', keys: [legend, plus] }), status(),
    book.inbox && !list.length ? h('div.np-kt-status', h('p', 'No kitchens yet. Add one to make its page.')) : null, h('div.np-kt-board', list.map(k => kitchen(k, months))));
    if (small && host.querySelector('.np-kt-open')) host.append(h('div.np-kt-shade', { onclick: back }));
    view.scrollTop = top;
    place();
    const to = at ? host.querySelector(`[data-at="${root.CSS.escape(at)}"]`) : inside ? host.querySelector('.np-kt-open') : null;
    if (!to) return;
    to.focus({ preventScroll: true });
    if (caret) to.setSelectionRange(...caret);
  }
  /** The open window stays on the page: to the left where its card stands at the right, and over the card where there is no room under it. */
  function place() {
    const box = $('ktWrap').querySelector('.np-kt-open');
    if (!box || phone()) return;
    const edge = $('ktWrap').parentElement.getBoundingClientRect(), r = box.getBoundingClientRect(), by = box.parentElement.getBoundingClientRect();
    box.toggleAttribute('data-left', r.right > edge.right - 12);
    box.toggleAttribute('data-up', r.bottom > edge.bottom - 12 && by.top - edge.top > r.height + 12);
  }
  function shut() {
    Object.assign(ui, { card: null, tell: null, use: '' });
    draw();
  }
  /** Closed by hand: the keyboard goes back to what opened it. */
  function back() {
    if (ui.sending) return;
    const at = ui.card ? `face/${ui.card.key}` : ui.tell ? `name/${ui.tell.id}` : `use/${ui.use}`;
    shut();
    $('ktWrap').querySelector(`[data-at="${root.CSS.escape(at)}"]`)?.focus({ preventScroll: true });
  }

  // ── where else an ask shows ──
  /** The kitchen whose ask for a row of the forecast is not answered yet, or null. */
  function askedFor(key) {
    return kitchens().find(k => k.asks.some(a => !a.answer && a.row?.key === key)) || null;
  }
  /** The kitchens with something to answer or to send, for Loose ends. */
  function needsYou() {
    return kitchens().flatMap(k => {
      const left = waiting(k), ready = K.untold(k.asks).length, first = left.find(a => a.crop) || k.asks.find(a => a.crop);
      if (!left.length && !ready) return [];
      return [{ name: k.name, detail: left.length === 1 ? `Asks for ${lower(left[0].name)}` : left.length ? `Asks for ${num(left.length)} crops` : `${plural(ready, 'answer')} to send`, ...(first ? { crop: first.crop } : {}), open: () => open(k.id) }];
    });
  }
  function open(id) {
    root.LRFSowView.openPage('kitchens');
    if (id) $('ktWrap').querySelector(`[data-kitchen="${root.CSS.escape(id)}"]`)?.scrollIntoView({ block: 'nearest' });
  }

  function init() {
    const tab = document.querySelector('[data-view-btn="kitchens"]');
    const allow = () => {
      tab.hidden = !shown();
      if (!tab.hidden) return;
      Object.assign(book, { inbox: null, pages: [], signature: '', at: 0, tried: 0, trouble: '' });
      if (App.state.view === 'kitchens') App.setView('sow');
    };
    for (const what of ['sync', 'window', 'plan']) App.on(what, allow);
    App.on('view', () => {
      Object.assign(ui, { card: null, tell: null, use: '' });
      draw();
      if (here()) load();
    });
    for (const what of ['plan', 'phone']) App.on(what, draw);
    for (const what of ['sync', 'window']) App.on(what, () => load());
    const tick = () => document.hidden || load();
    root.addEventListener('focus', tick);
    root.setInterval(tick, OPEN);
    root.addEventListener('resize', () => here() && place());
    document.addEventListener('pointerdown', e => {
      if (!here() || ui.sending || !(ui.card || ui.tell || ui.use) || !$('ktWrap').contains(e.target) || e.target.closest('.np-kt-open, .np-kt-shade, .np-kt-face, [data-at]')) return;
      shut();
    });
    $('ktWrap').addEventListener('keydown', e => {
      if (e.key !== 'Escape' || !(ui.card || ui.tell || ui.use)) return;
      e.preventDefault();
      e.stopPropagation();
      back();
    });
    allow();
  }
  root.LRFKitchensPage = { init, draw, open, load, needsYou, askedFor };
})(window);
