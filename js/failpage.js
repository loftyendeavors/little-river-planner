/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* A planting was marked failed: what goes in its bed now, and who needs to know. One question at a time, over whatever page it was marked on.
 * js/bedchoices.js works out the choices and js/tellkitchens.js the kitchens; App.finishFailed saves both with the failure, as one step.
 * The failure itself is in the plan before this opens, so leaving halfway keeps it and changes nothing else.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, P = root.LRFParts, E = root.LRFEngine, F = root.LRFForecast, W = root.LRFWeek, Tell = root.LRFTellKitchens, Asks = root.LRFKitchenAsks;
  const { h, s, num } = UI;
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const COUNT = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'];
  const FIRST = 4;   // the choices in sight before the rest are asked for
  const dayWords = d => `${MONTHS[d.getMonth()]} ${d.getDate()}`, plural = (n, one) => `${num(n)} ${one}${n === 1 ? '' : 's'}`;
  const title = text => text.replace(/(^|[\s-])[a-z]/g, c => c.toUpperCase());
  const cropWords = crop => UI.cropName(crop.name).split(' · ')[0], inWords = crop => W.nameInSentence(crop.name).split(' · ')[0];
  const dayName = d => (E.d2s(d) <= App.today() ? 'Today' : dayWords(d));
  const starts = x => x.sow || x.field;
  let box = null, st = null;
  const weeksOf = n => plural(n, 'week');

  /**
   * After a planting was marked failed. done: what App.markFailed gave. leave: what is said when the grower goes without finishing.
   * False where there is nothing to ask: a bed this does not serve, or nothing that can still finish there and nobody to tell.
   */
  function open(id, done, leave) {
    const eng = App.state.engine, p = eng.planting(id), today = App.today(), out = root.LRFBedChoices.choices(eng, id, { today });
    if (out.why) return false;
    // as the screens add up: a part of the farm that is left out sells nothing
    const now = App.seenEngine(), without = { ...now.plan, plantings: now.plan.plantings.map(q => (q.id === id ? W.fail(q, null) : q)) }, was = E.create(without, root.LRFLibrary);
    const sells = App.feature('restaurants'), lost = sells ? Tell.counting(was, now, id, { today }) : { who: [] };
    if (!out.list.length && !lost.who.length) return false;
    const r = was.calc(was.planting(id));
    show({ id, p, crop: eng.crop(p.cropId), done, leave, out, lost, was: { first: r.first, last: r.last, weeks: Math.max(1, Math.round((E.dayDiff(r.last, new Date(Math.max(r.first, E.s2d(p.failed.on)))) + 1) / 7)), total: root.LRFBedChoices.seasonTotal(was, was.planting(id), r) }, pick: out.list.length ? 0 : -1, all: out.list.length <= FIRST, typed: new Map(), heard: new Map(),
      count: sells ? x => Tell.counting(was, E.create({ ...now.plan, plantings: [...now.plan.plantings, x.p] }, root.LRFLibrary), id, { today, sure: x.total ? now : null }) : null, counted: new Map([[null, lost]]), who: lost.who.map(k => ({ ...k })), steps: [...(out.list.length ? ['bed'] : []), ...(lost.who.length ? ['kitchens'] : [])], at: 0 });
    return true;
  }
  /** The kitchens still to be told of a failure, with the words as they were left. */
  function tell(id) {
    const eng = App.state.engine, p = eng.planting(id);
    if (!p) return;
    show({ id, p, crop: eng.crop(p.cropId), out: { bed: eng.bedOf(p.bedId) }, later: true, pick: -1, words: p.failed.words || '', typed: new Map(), who: Tell.waiting({ plantings: [p] }).map(k => ({ id: k.id, name: k.name, told: k.told, lines: [] })), steps: ['kitchens'], at: 0 });
  }

  const choice = () => st.out.list && st.out.list[st.pick] || null;
  /** Under a roof the other beds of a crop often go on being picked: then the kitchens hear only the weeks they come up short. */
  const onlyLess = () => (st.out.house ? st.lost.short : null);
  /** The same crop in the bed again gives some of what was promised, so who comes up short, and when, is counted with it in the plan. One told already
   *  stays on the list, and has to hear again where the words are no longer the ones it was told. */
  function recount() {
    const x = choice(), same = x && st.count && x.crop.id === st.crop.id ? x : null, heard = [...st.heard.values()];
    if (!st.counted.has(same)) st.counted.set(same, st.count(same));
    st.lost = st.counted.get(same);
    const own = ownWords(), short = new Set(st.lost.who.map(k => k.id));
    st.who = [...st.lost.who.map(k => ({ ...k, ...(st.heard.has(k.id) && st.heard.get(k.id).own === own ? { told: st.heard.get(k.id).told } : {}) })), ...heard.filter(k => !short.has(k.id))];
    st.steps = ['bed', ...(st.who.length ? ['kitchens'] : [])];
  }
  /** What was typed is kept by the words it was typed over: another choice that says something else has words of its own, and the first has the grower's back. */
  function wordsNow() {
    const own = ownWords();
    return st.typed.has(own) ? st.typed.get(own) : own;
  }
  function ownWords() {
    if (st.later) return st.words;
    const short = onlyLess();
    if (short) return Tell.lessLetter({ crop: inWords(st.crop), on: st.p.failed.on, today: App.today(), short });
    const x = choice();
    return Tell.letter({ crop: inWords(st.crop), on: st.p.failed.on, today: App.today(), from: st.lost.from, none: st.lost.none, to: st.lost.to, after: st.lost.after,
      next: x && { again: x.again, crop: inWords(x.crop), on: E.d2s(starts(x)), ready: E.d2s(x.first), sown: ['trays', 'bed'].includes(x.start) } });
  }

  // ── its window ──
  function show(state) {
    st = state;
    box = h('dialog.np.np-fp', { dataset: { hook: 'fail-page' }, oncancel: e => {
      e.preventDefault();
      back();
    } });
    box.addEventListener('close', () => {
      box.remove();
      box = null;
      st = null;
    }, { once: true });
    document.body.append(box);
    draw();
    box.showModal();
    box.querySelector('h2').focus();
  }
  /** One question back; from the first, out of it, with what is already saved said where it was marked. */
  function back() {
    if (st.over || st.at === 0) return leave();
    st.at--;
    return turn();
  }
  function leave() {
    const say = !st.over && st.leave;
    box.close();
    if (say) say();
  }
  function next() {
    if (st.later) return box.close();
    if (st.steps[st.at] === 'bed') recount();
    if (st.at < st.steps.length - 1) {
      st.at++;
      return turn();
    }
    const x = choice();
    if (!App.finishFailed(st.id, { plant: x ? x.p : null, who: st.who, words: st.who.length ? wordsNow() : '' })) return box.close();   // why it was turned down is said on the card under this page
    st.over = App.state.undo[App.state.undo.length - 1];
    return turn();
  }
  function turn() {
    draw();
    box.scrollTop = 0;
    box.querySelector('h2').focus();
  }
  function draw() {
    const page = st.over ? 'done' : st.steps[st.at];
    box.dataset.page = page;
    box.setAttribute('aria-label', `${nameOf()} failed`);
    box.replaceChildren(...(page === 'done' ? donePage() : [head(), h('div.np-fp-body', page === 'bed' ? bedPage() : kitchensPage()), h('footer', page === 'bed' ? mainKey() : [st.at > 0 && !P.onPhone() ? P.key('Back', back, { look: 'white', big: true }) : null, finishKey()])]));
  }
  const nameOf = () => {
    const v = App.state.engine.variety(st.p.varietyId);
    return v && v.name || title(cropWords(st.crop));
  };
  const placeOf = () => [App.bedLabel(st.out.bed).replace(' · ', ' '), st.out.ft ? `${num(st.out.ft)} ft` : ''].filter(Boolean).join(', ');
  function head() {
    const phone = P.onPhone(), n = st.steps.length;
    return h('header', phone || st.at > 0 ? P.key('', back, { icon: 'left', look: 'white', label: 'Back' }) : null, h('h1', UI.own(nameOf(), '', ' Failed'), h('small', placeOf())),
      n > 1 ? h('span.np-fp-dots', { role: 'img', 'aria-label': `Question ${st.at + 1} of ${n}` }, st.steps.map((_, i) => h('i', { 'data-on': i <= st.at }))) : null,
      phone ? null : P.key('', leave, { icon: 'close', look: 'white', label: 'Close' }));
  }
  const question = (text, under) => [h('h2', { tabindex: '-1' }, text), under ? h('p.np-fp-say', under) : null];

  // ── what goes in the bed ──
  /** The days across the bars: from the month the first of the choices goes in the ground, or the lost crop's first pick, to the end of the month of the last pick. */
  function span() {
    const firsts = [st.was.first, ...st.out.list.map(x => x.field)], lasts = [st.was.last, ...st.out.list.map(x => x.last)];
    const a = new Date(Math.min(...firsts)), z = new Date(Math.max(...lasts)), from = new Date(a.getFullYear(), a.getMonth(), 1), to = new Date(z.getFullYear(), z.getMonth() + 1, 1), months = [];
    for (let d = from; d < to; d = new Date(d.getFullYear(), d.getMonth() + 1, 1)) months.push(d);
    return { from, days: E.dayDiff(to, from), months };
  }
  /** One planting on the months, as the Timeline draws it: its photo at the head, pale while it grows and deeper while it is picked. The lost crop has a name on its bar in place of a card. */
  function strip(on, crop, varietyId, field, first, last, name) {
    const color = App.state.engine.cropColor(crop), at = d => Math.max(0, E.dayDiff(d, on.from) / on.days * 100), pc = n => `${n.toFixed(2)}%`;
    const a = at(field), b = at(first), z = at(E.addDays(last, 1));
    const bar = h('span.np-fp-bar', root.LRFThumbs.el({ varietyId: varietyId || '', cropId: crop.id, color, label: '', size: 24 }), name ? h('b', name) : null);
    if (a > 80) bar.dataset.late = '';   // its name stands before it, where the year has no room after
    bar.style.cssText = `left:min(${pc(a)}, 100% - 28px);width:${pc(z - a)};--grown:${pc((b - a) / (z - a) * 100)}`;
    const el = h('span.np-fp-strip', { 'aria-hidden': 'true' }, monthsOf(on, () => h('i')), bar);
    el.style.cssText = root.LRFTimeline.hueOf(color);
    return el;
  }
  /** The months across, each as wide as its days. */
  const monthsOf = (on, make) => on.months.map(d => {
    const el = make(d);
    el.style.flexGrow = String(E.dayDiff(new Date(d.getFullYear(), d.getMonth() + 1, 1), d));
    return el;
  });
  /** What stands in a choice's way that the grower can still put right: seed the stock hasn't got. */
  function seedWords(x) {
    if (!['trays', 'bed'].includes(x.start)) return '';
    const S = root.LRFSuccession, seed = S.seedStockFor(App.state.engine, x.p, x.r, App.stockNow(), x.r.field.getFullYear()).state;
    return seed === 'short' ? 'Not enough seed in stock' : seed === 'ordered' ? 'Seed is on order' : '';
  }
  /** The days of a choice: when it is sown or planted, and when it is picked. A house's stand on two lines, for its trays take a month or more. */
  function daysOf(x) {
    const picks = `${dayWords(x.first)} to ${dayWords(x.last)}`, begin = E.d2s(starts(x)) <= App.today() ? '' : `${x.sow || x.start === 'bed' ? 'Sow' : 'Plant'} ${dayWords(starts(x))}, picks`;
    if (!st.out.house) return [h('small', `${begin || 'Picks'} ${picks}`)];
    const on = d => (E.d2s(d) <= App.today() ? 'today' : dayWords(d));
    return [h('small', x.bought ? `In the bed ${on(x.field)}` : x.sow ? `Sow ${on(x.sow)}, plant ${dayWords(x.field)}` : `${x.start === 'bed' ? 'Sow' : 'Plant'} ${on(x.field)}`), h('small', `Picks ${picks}`)];
  }
  /** Whether a choice is measured in weeks of picking: where one crop's pounds are a season's total, pounds would show no loss. */
  const inWeeks = () => st.out.house && (st.was.total || st.out.list.some(x => x.total));
  /** Which disease or pest took the crop is not asked, so the only choice of another family is pointed at, and no more. */
  const onlyOther = x => x.other && st.out.list.filter(y => y.other).length === 1 && st.out.list.some(y => !y.other && !y.again);
  /** The one day nobody can look up: when bought-in plants are here. */
  function arrival(x) {
    const step = (iso, icon, label, by) => P.key('', () => arrive(iso, icon), { icon, label, shut: !iso, ...by });
    return h('div.np-fp-by', { role: 'group', 'aria-label': 'Plants here by' }, h('span', 'Plants here by'), step(x.sooner, 'minus', 'A week sooner', { hook: 'fail-minus' }), h('output', dayWords(x.field)), step(x.later, 'plus', 'A week later', { hook: 'fail-plus' }));
  }
  function arrive(here, icon) {
    const x = root.LRFBedChoices.choices(App.state.engine, st.id, { today: App.today(), here }).list.find(y => y.bought), body = box.scrollTop;
    if (!x) return;
    st.out.list[st.pick] = x;
    draw();
    box.scrollTop = body;
    const [sooner, after] = box.querySelectorAll('.np-fp-by button'), [same, back] = icon === 'minus' ? [sooner, after] : [after, sooner];
    ([same, back].find(k => k && !k.disabled) || box.querySelector('.np-fp-opt input:checked')).focus({ preventScroll: true });
  }
  function option(i, on) {
    const x = st.out.list[i], open = i < 0, seed = open ? '' : seedWords(x);
    return h('label.np-fp-opt', { dataset: { hook: 'fail-choice', crop: open ? '' : x.crop.id, bought: x && x.bought ? '1' : null } }, h('input', { type: 'radio', name: 'npFpPick', value: String(i), checked: st.pick === i, onchange: () => choose(i) }),
      h('b', open ? 'Leave It Open' : title(cropWords(x.crop)) + (x.bought ? ', Plants Bought In' : x.again ? ' Again' : '')), open ? null : h('span.np-fp-n', inWeeks() ? weeksOf(x.weeks) : F.amount(x.units, x.unit, F.groupOf(x.crop, x.unit, null))),
      open ? h('small', 'Decide later') : daysOf(x), !open && onlyOther(x) ? h('small.np-fp-kin', 'The only one here from another family') : null, !open && x.dark ? h('small.np-fp-seed', 'Fall light may make it later') : null, seed ? h('small.np-fp-seed', seed) : null,
      !open && x.bought && st.pick === i ? arrival(x) : null, open ? null : strip(on, x.crop, x.p.varietyId, x.field, x.first, x.last));
  }
  function choose(i) {
    st.pick = i;
    if (!st.out.list.some(x => x.bought)) return box.querySelector('footer').replaceChildren(mainKey());
    const at = box.scrollTop;   // the day bought-in plants arrive is asked only where they are the choice
    draw();
    box.scrollTop = at;
    return box.querySelector('.np-fp-opt input:checked').focus({ preventScroll: true });
  }
  function bedPage() {
    const { list } = st.out, on = span(), shown = st.all ? list.length : FIRST, now = list.slice(0, shown).every(x => E.d2s(starts(x)) <= App.today()), sown = list.slice(0, shown).every(x => ['trays', 'bed'].includes(x.start)), units = st.done && st.done.units;
    const lost = units > 0 ? `${F.amount(units, st.done.unit, 'produce')} of ${inWords(st.crop)} is lost${st.out.house ? `, picked over ${weeksOf(st.was.weeks)}` : ''}. ` : '';
    return [question('What goes in the bed?', `${lost}${now && !st.out.house ? `${sown ? 'Sow' : 'Start'} one of these today and it still has time.` : 'These still have time.'}`),
      h('div.np-fp-months', { 'aria-hidden': 'true' }, monthsOf(on, d => h('span', MONTHS[d.getMonth()].slice(0, 3)))),
      h('div.np-fp-lost', strip(on, st.crop, (App.state.engine.planting(st.id) || {}).varietyId, st.was.first, st.was.first, st.was.last, 'Lost')),
      h('div.np-fp-opts', { role: 'radiogroup', 'aria-label': 'What goes in the bed' }, list.slice(0, shown).map((x, i) => option(i, on)), st.all ? option(-1) : null),
      st.all ? null : P.key(`${num(list.length - FIRST)} More, or Leave It Open`, () => {
        st.all = true;
        draw();
        box.querySelectorAll('.np-fp-opt input')[FIRST].focus();
      }, { look: 'quiet', hook: 'fail-more' }),
      inWeeks() && st.was.total ? h('p.np-fp-why', `Shown in weeks, because Crops has no ${st.done && st.done.unit === 'lb' ? 'pounds' : 'amount'} a week for ${inWords(st.crop)}.`) : null];
  }
  function mainKey() {
    const x = choice();
    return P.key(x ? (x.bought ? `Buy ${title(UI.cropOne(x.crop.name).split(' · ')[0].toLowerCase())} Plants` : `Plant ${title(cropWords(x.crop))}`) : 'Leave It Open', next, { look: 'go', big: true, hook: 'fail-plant' });
  }

  // ── who needs to know ──
  function kitchensPage() {
    const n = st.who.length, crop = inWords(st.crop), own = ownWords(), words = h('textarea', { rows: 5, 'aria-label': 'Words to the kitchens', dataset: { hook: 'fail-words' }, oninput: () => {
      st.typed.set(own, words.value);
    } });
    words.value = wordsNow();
    const less = !st.later && onlyLess(), pounds = n => F.amount(n, less.unit, less.group);
    const under = less ? `${Tell.spanWords(less.spans, App.today())} ${choice() && choice().crop.id === st.crop.id ? 'the farm has' : 'the other beds give'} ${less.varies.left ? 'as little as ' : ''}${pounds(less.left)} a week, and ${less.varies.want ? 'up to ' : ''}${pounds(less.want)} is promised.${less.more ? ' After that there is enough.' : ''}`
      : st.later ? `The ${crop} they were counting on failed.` : `${COUNT[n] || num(n)} ${n === 1 ? 'kitchen was' : 'kitchens were'} counting on the ${crop}.${st.steps.length === 1 ? ' Nothing has time to finish in its bed, so that stays open.' : ''}`;
    return [question('Who needs to know?', `${under} Change the words if you like.`), h('div.np-fp-words', words), h('ul.np-fp-who', st.who.map(kitchen))];
  }
  function kitchen(k) {
    const phone = P.onPhone(), face = k.told ? (phone ? 'Opened' : 'Copied') : phone ? 'Text' : 'Copy', amount = k.lines.map(x => Asks.amountWords(x.amounts, x.row.unit, x.row.group) || 'Any amount').join(' and ');
    const look = { 'data-look': k.told ? 'quiet' : null, 'aria-label': `${face}: ${k.name}`, dataset: { hook: 'fail-tell' } }, sign = k.told ? P.icon('tick') : null;
    // a phone's messages open with the words in place, and the grower picks who they go to: the plan holds no kitchen's number. A computer copies them.
    const key = phone ? h('a.np-key', { ...look, href: 'sms:', onclick: e => {
      e.currentTarget.href = `sms:?&body=${encodeURIComponent(wordsNow())}`;
      setTimeout(() => told(k));   // the link is followed first
    } }, sign, face) : h('button.np-key', { ...look, type: 'button', onclick: () => copy(k) }, sign, face);
    return h('li', { dataset: { kitchen: k.id } }, h('p', h('b', k.name), amount ? h('small', amount) : null), key);
  }
  async function copy(k) {
    const here = st;
    try {
      await root.navigator.clipboard.writeText(wordsNow());
    } catch (_) {
      UI.toast('This computer did not let the words be copied. Select them and copy them by hand.');
      return;
    }
    UI.toast(`Copied, for ${k.name}.`);
    if (st === here) told(k);
  }
  function told(k) {
    if (!st) return;
    if (st.later && !k.told) App.toldKitchen(st.id, k.id, App.today(), wordsNow());
    k.told = App.today();
    if (!st.later) st.heard.set(k.id, { ...k, own: ownWords() });
    [...box.querySelectorAll('[data-kitchen]')].find(li => li.dataset.kitchen === k.id).replaceWith(kitchen(k));
    box.querySelector(`[data-kitchen="${CSS.escape(k.id)}"] .np-key`).focus();
    box.querySelector('footer > :last-child').replaceWith(finishKey());
  }
  const finishKey = () => P.key(st.later ? 'Done' : st.who.every(k => k.told) ? 'Finish' : 'Finish, Tell Later', next, { look: 'go', big: true, hook: 'fail-finish' });

  // ── what changed ──
  /** The lie of the land behind the last page's title, from the sky down to the page's own ground. */
  const HILLS = ['M0 190C70 160 130 165 195 188S320 206 390 170V300H0Z', 'M0 222C70 196 130 198 195 220S320 236 390 206V300H0Z', 'M0 252C70 230 130 232 195 252S320 266 390 240V300H0Z', 'M0 280C70 262 130 262 195 280S320 292 390 270V300H0Z'];
  function donePage() {
    const x = choice(), left = st.who.filter(k => !k.told), crop = x && inWords(x.crop), rows = [];
    if (!x) rows.push(['Now', 'The bed is open']);
    else if (x.bought) rows.push(['Today', 'Order the plants'], [dayName(x.field), `Plant in ${st.out.garden.name}`]);
    else if (x.start === 'trays') rows.push([dayName(x.sow), 'Sow in trays'], [dayName(x.field), st.out.house ? `Plant in ${st.out.garden.name}` : 'Plant out']);
    else rows.push([dayName(x.field), `${x.start === 'bed' ? 'Sow' : 'Plant'} ${crop}`]);
    if (x) rows.push([dayWords(x.first), 'First pick']);
    if (st.done.tasks && !st.out.house) rows.push(['Removed', `${plural(st.done.tasks, 'job')} for the lost crop`]);
    const tell = left.length ? [['Today', `Tell ${left.length === 1 ? left[0].name : plural(left.length, 'kitchen')}`]] : [];
    if (st.out.house) rows.splice(x ? 1 : 0, 0, ...tell);   // with today's other job, before the weeks in trays
    else rows.push(...tell);
    return [h('div.np-fp-hero', s('svg', { viewBox: '0 0 390 300', preserveAspectRatio: 'none', 'aria-hidden': 'true' }, HILLS.map(d => s('path', { d }))),
      h('h2', { tabindex: '-1' }, x ? `${title(cropWords(x.crop))} ${/s$/i.test(cropWords(x.crop)) && !/ss$/i.test(cropWords(x.crop)) ? 'Are' : 'Is'} Next` : 'The Bed Is Open'), h('p', placeOf())),
      h('ul.np-fp-steps', { dataset: { hook: 'fail-steps' } }, rows.map(([when, what]) => h('li', h('time', when), h('b', what)))),
      h('footer', P.key('Undo', undo, { look: 'white', big: true, hook: 'fail-undo' }), P.key('Done', leave, { look: 'go', big: true, hook: 'fail-done' }))];
  }
  function undo() {
    const step = st.over;
    box.close();
    App.undo({ forStep: step });
  }

  root.LRFFailPage = { open, tell };
})(window);
