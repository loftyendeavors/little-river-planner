/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* A job put off from its card on Today (#1304): the room its bed has, three days to press, a calendar, and, where the day changes more than the
 * job's own dates, what it changes and one key that does it. Each day is asked of the save before it is offered (LRFSowView.desk offCheck).
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, E = root.LRFEngine, P = root.LRFParts, T = root.LRFTrays;
  const { h, num, day } = UI;
  const Desk = () => root.LRFSowView.desk, d = iso => E.s2d(iso), plus = (iso, n) => E.d2s(E.addDays(d(iso), n)), diff = (a, b) => E.dayDiff(d(a), d(b));
  const phone = () => document.body.classList.contains('phone');
  const WEEKDAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const dated = iso => `${UI.DAYS[d(iso).getDay()]} ${d(iso).getDate()}`;
  const toDay = (iso, now) => (iso === plus(now, 1) ? 'tomorrow' : iso === now ? 'today' : Math.abs(diff(iso, now)) <= 7 ? WEEKDAY[d(iso).getDay()] : day(d(iso)));
  const cap = x => x.charAt(0).toUpperCase() + x.slice(1);
  let view = null;   // what is open: { keys, mode: 'days' | 'ask', date, week }
  let refused = null;   // the last day that could not be: { key, text, keys, fit, past }
  /** Drawn again, with the keyboard kept where it was: on the same key, else on the card's first one, else on the list. */
  function redraw() {
    const el = document.activeElement, mine = !!el && !!el.closest('.np-off, .np-work > footer'), name = b => [b.dataset.hook, b.dataset.day, b.getAttribute('aria-label') || b.textContent].join('|'), was = mine ? name(el) : '';
    if (root.LRFTodayMissed.on()) return root.LRFTodayMissed.refresh();
    root.LRFSowView.render();
    if (!mine) return;
    const keys = [...document.querySelectorAll('.np-off button, .np-work > footer button')].filter(b => !b.disabled);
    (keys.find(b => name(b) === was) || keys.find(b => b.dataset.first) || keys.find(b => b.closest('.np-off')) || document.querySelector('#tkRows button'))?.focus({ preventScroll: true });
  }
  function set(next) {
    view = next;
    refused = null;
    redraw();
  }
  const cropOf = id => {
    const eng = App.state.engine, p = eng.planting(id), c = eng.crop(p.cropId);
    return { p, name: UI.cropName(c.name), tile: { varietyId: p.varietyId, cropId: p.cropId, color: eng.cropColor(c), label: c.name } };
  };
  const goes = name => (/[^s]s$/i.test(name) ? 'go' : 'goes');

  /** Press a day: done at once where only the job's own days change, else what it changes is shown first. whole: asked for every late job, which shuts a job's own card. */
  function press(keys, date, whole) {
    if (whole) Desk().shutJob();
    const f = Desk().offCheck(keys, date);
    if (!f.ok) {
      refused = { keys, whole: !!whole, text: `${cap(toDay(date, App.today()))}: ${f.why}`, ...Desk().offInstead(keys, date) };
      redraw();
    } else if (f.quiet) {
      view = null;
      Desk().offSave(keys, date);
    } else set({ keys, whole: !!whole, mode: 'ask', date });
  }
  /** Why the day pressed cannot be, with the nearest day that can and the way to the job in the way. */
  function noEl(asked) {
    if (!refused || refused.keys.join() !== asked.join()) return null;
    const { keys, whole, text, fit, past } = refused, key = (words, hook, run) => {
      const el = P.key(words, run);
      el.dataset.hook = hook;
      return el;
    };
    const both = [fit ? key(`${cap(toDay(fit, App.today()))} fits`, 'tasks-fit', () => press(keys, fit, whole)) : null,
      past ? key(`Review ${past.kind === 'harden' ? 'hardening' : 'planting out'}`, 'tasks-review', () => Desk().review(past)) : null].filter(Boolean);
    return h('div.np-off', { dataset: { hook: 'put-off-no' } }, h('p.np-hot', { role: 'status' }, text), both.length ? h('div.np-two', both) : null);
  }
  /** What a day gives, in three words: when the crop is first picked, or what else it moves. */
  function gives(f) {
    if (!f.ok) return [f.room ? 'no room' : 'not possible', 'hot'];
    if (f.after.length) return [`moves ${num(f.after.length)} crop${f.after.length === 1 ? '' : 's'}`, 'amb'];
    if (f.own.some(x => x.none)) return ['nothing to pick', 'hot'];
    const first = f.own.filter(x => x.first.now && x.first.now !== x.first.was).map(x => x.first.now).sort()[0];
    return [first ? `ready ${day(d(first))}` : 'nothing else moves', 'go'];
  }
  /** The three keys under a job: the day after, the Monday after that, and any day. waits: how long the job can still wait is said here, where its card has no row of figures. */
  function keysEl(t, m, waits) {
    const fact = waits ? waitFact(t, m.now) : null, says = !fact ? null : h('span', { 'data-look': fact.look }, fact.look === 'go' ? `${fact.name} ${fact.value}` : 'Can’t wait any longer');
    const keys = [t.key], from = t.due > m.now ? t.due : m.now, next = plus(from, 1), wait = Desk().offWait(keys), last = wait && plus(t.due, wait.days);
    const one = date => {
      const f = Desk().offCheck(keys, date), [words, look] = gives(f), name = cap(toDay(date, m.now));
      return h('button.np-off-key', { type: 'button', 'data-shut': !f.ok, onclick: () => press(keys, date), dataset: { hook: 'put-off-day', day: date } }, h('b', name), name === day(d(date)) ? null : h('span', dated(date)), h('small', { 'data-look': look }, words));
    };
    return h('div.np-off', h('p.np-mut', t.id === 'out' ? 'Keep picking to' : 'Put off to', says), h('div.np-off-keys', one(next), one(plus(T.monday(next), 7)),
      h('button.np-off-key', { type: 'button', onclick: () => set({ keys, mode: 'days', week: T.monday(from) }), dataset: { hook: 'put-off-pick' } }, h('b', 'Pick a day'), wait && last > m.now && wait.stop.kind !== 'order' ? h('span', `to ${day(d(last))}`) : null)),
      noEl(keys));
  }

  // ── the bed ──
  /** A strip of time: its months over it, and its bars ({ from, to, look, el }) by their days. */
  function strip(from, to, rows) {
    const all = diff(to, from) + 1, at = iso => `${(100 * Math.max(0, Math.min(all, diff(iso, from)))) / all}%`, months = [];
    for (let x = `${from.slice(0, 7)}-01`; x <= to; x = E.d2s(new Date(d(x).getFullYear(), d(x).getMonth() + 1, 1))) if (x >= from || months.length === 0) months.push(x < from ? from : x);
    const shown = [];   // a month whose name would run into the one after it, or off the end, is left out
    for (const x of months.reverse()) if (diff(to, x) > all / 12 && (!shown.length || diff(shown.at(-1), x) > all / 7)) shown.push(x);
    return h('div.np-off-strip', h('div', { 'aria-hidden': 'true' }, shown.map(x => h('small', { style: { left: at(x) } }, UI.MONTHS[d(x).getMonth()]))),
      rows.map(({ name, bars }) => h('div', { 'data-name': name || null }, name ? h('span', name) : null, h('div', bars.map(b => h('i', { 'data-look': b.look, style: { left: at(b.from), width: `calc(${at(plus(b.to, 1))} - ${at(b.from)})` } }, b.el || null))))));
  }
  const spanOf = (eng, id) => {
    const p = eng.planting(id), r = eng.calc(p), end = eng.occupancyThrough(p, r);
    return { from: E.d2s(eng.occupancyFrom(p, r)), first: r.harvestDays > 0 ? E.d2s(r.first) : null, to: end === Infinity ? null : E.d2s(end) };
  };
  /** The bed between this crop and the next, with the days that are free: null where there is no next crop or it stands in several beds. */
  function bedEl(t) {
    const items = t.items(), wait = items.length === 1 && t.id !== 'out' && Desk().offWait([t.key]);
    if (!wait || wait.stop.kind !== 'crop') return null;
    const mine = spanOf(App.state.engine, items[0].id), next = spanOf(App.state.engine, wait.stop.id), a = cropOf(items[0].id), b = cropOf(wait.stop.id), free = Math.max(0, diff(next.from, mine.to) - 1);
    const end = next.to && diff(next.to, next.from) < 60 ? next.to : plus(next.from, 60), face = (x, words) => h('span', P.tile(x.tile), h('b', x.name), words ? h('small', words) : null);
    return h('div.np-off-bed', { role: 'img', 'aria-label': `${a.name} until ${day(d(mine.to))}, then ${num(free)} days free, then ${b.name} from ${day(d(next.from))}` }, strip(plus(mine.from, -6), end, [{ bars: [
      { from: mine.from, to: mine.first ? plus(mine.first, -1) : mine.to, look: 'grow', el: face(a, mine.first ? `pick ${day(d(mine.first))}` : '') }, mine.first ? { from: mine.first, to: mine.to, look: 'pick' } : null,
      free > 0 ? { from: plus(mine.to, 1), to: plus(next.from, -1), look: 'free', el: h('span', h('b', num(free)), h('small', free === 1 ? 'day' : 'days')) } : null,
      { from: next.from, to: end, look: 'grow', el: face(b, `${goes(b.name)} in ${day(d(next.from))}`) }].filter(Boolean) }]));
  }
  /** How many days the job can still wait, as a figure of its card; null where nothing is near enough to matter. */
  function waitFact(t, now) {
    const wait = Desk().offWait([t.key]), left = wait && wait.stop.kind !== 'order' ? diff(plus(t.due, wait.days), now > t.due ? now : t.due) : null;
    return left === null || left > 60 ? null : { name: 'Can wait', value: left > 0 ? `${num(left)} day${left === 1 ? '' : 's'}` : 'no longer', look: left > 0 ? 'go' : 'hot' };
  }

  // ── the cards ──
  function headEl(t, title, small) {
    return h('header', P.tile(cropOf(t.items()[0].id).tile, true), h('p', h('b', title), small ? h('small', small) : null), P.key('', () => set(null), { icon: 'close', label: 'Back to the job' }));
  }
  const shell = (label, ...inside) => h('section.np-card.np-job-card.np-off', { role: phone() ? 'dialog' : null, 'aria-modal': phone() ? 'true' : null, 'aria-label': label, dataset: { card: '1', hook: 'put-off-card' } }, inside);
  /** Every day it could go to, five weeks at a time: green where nothing else moves. */
  function daysEl(t, m) {
    const wait = Desk().offWait(view.keys), last = wait ? plus(t.due, wait.days) : t.due, from = view.week, year = App.planYear(), all = Array.from({ length: 35 }, (_, i) => plus(from, i)), turn = n => set({ ...view, week: plus(from, 7 * n) });
    const stop = wait && wait.stop.kind === 'crop' ? cropOf(wait.stop.id) : null, fits = last > t.due && last >= m.now, none = !!wait && wait.stop.kind === 'harvest';
    const cell = (k, i) => h('button', { type: 'button', disabled: k < m.now || k === t.due || k.slice(0, 4) > String(year), onclick: () => press(view.keys, k), 'aria-current': k === m.now ? 'date' : null, 'aria-label': `${WEEKDAY[d(k).getDay()]}, ${day(d(k))}`,
      'data-fit': k > t.due && k >= m.now && k <= last, dataset: { hook: 'put-off-day', day: k } }, i === 0 || d(k).getDate() === 1 ? h('small', UI.MONTHS[d(k).getMonth()]) : null, String(d(k).getDate()));
    return shell(`${t.title}: pick a day`, headEl(t, t.title, 'Press the day'), h('div.np-off-days', ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(x => h('span', { 'aria-hidden': 'true' }, x)), all.map(cell)),
      noEl(view.keys),
      h('footer', h('p', h('b', fits ? `Fits up to ${dated(last)}${last.slice(0, 7) === m.now.slice(0, 7) ? '' : `, ${day(d(last))}`}` : stop ? 'Every later day moves another crop' : none ? 'Any later, nothing is left to pick' : wait && wait.stop.kind === 'rest' ? 'The bed rests after that' : 'No later day fits'),
        stop ? h('small', `${stop.name} ${goes(stop.name)} in ${day(d(wait.stop.from))}`) : fits && none ? h('small', 'After it, nothing would be left to pick') : null),
      h('div.np-two', P.key('', () => turn(-5), { icon: 'left', label: 'Earlier days', shut: from <= T.monday(m.now) }), P.key('', () => turn(5), { icon: 'right', label: 'Later days', shut: plus(from, 35).slice(0, 4) > String(year) }))));
  }
  /** What one crop does, in two lines: [what will be, what it was, a warning]. */
  function changeOf(x, own) {
    const { name } = cropOf(x.id), warn = x.none ? (x.none === 'frost' ? 'The frost comes before the first picking' : 'Nothing would be left to pick') : x.frost ? `First picked ${day(d(x.first.now))}, after the first frost, ${day(d(x.frost))}` : null;
    if (own && x.first.now) return [`${name} picked from ${day(d(x.first.now))}`, x.first.was && x.first.was !== x.first.now ? `not ${day(d(x.first.was))}` : null, warn];
    return [`${name} ${goes(name)} in ${day(d(x.into.now))}`, x.into.was === x.into.now ? null : `not ${day(d(x.into.was))}`, warn];
  }
  const fact = (name, value) => h('div', h('small', name), h('b', value));
  const LINES = 4;   // the most crops said one by one; more stand as a row of small cards
  function askEl(t, m) {
    const f = Desk().offCheck(view.keys, view.date), rows = [...f.own.filter(x => !f.failed.some(z => z.id === x.id)).map(x => ({ x, own: true })), ...f.after.map(x => ({ x, own: false }))], n = rows.length, move = rows.filter(r => r.x.into.now !== r.x.into.was), warned = rows.filter(r => changeOf(r.x, r.own)[2]);
    const shown = n <= LINES ? rows : warned.slice(0, LINES);
    const list = shown.map(({ x, own }) => {
      const [now, was, warn] = changeOf(x, own);
      return h('div', h('i', String(rows.findIndex(r => r.x === x) + 1)), P.tile(cropOf(x.id).tile), h('p', h('b', now), was ? h('small', was) : null, warn ? h('small', { 'data-look': 'hot' }, warn) : null));
    });
    const small = n <= LINES ? null : h('div.np-off-row', rows.slice(0, 12).map(({ x }, i) => h('div', P.tile(cropOf(x.id).tile), h('b', String(i + 1)), h('small', x.first.now ? 'pick' : 'in'), h('b', day(d(x.first.now || x.into.now))))));
    const by = [...new Set(move.map(r => diff(r.x.into.now, r.x.into.was)))], ends = rows.map(r => r.x.first).filter(x => x.now).sort((a, b) => a.now.localeCompare(b.now)).pop();
    const facts = n <= LINES ? null : h('div.np-facts', fact('Crops that move', num(move.length)), by.length === 1 ? fact('Each by', `${num(by[0])} day${by[0] === 1 ? '' : 's'}`) : null, ends && ends.was ? fact(ends.was === ends.now ? 'Last one picked' : `Last one, not ${day(d(ends.was))}`, day(d(ends.now))) : null);
    const go = P.key(f.after.length && move.length > 1 ? (move.length === 2 ? 'Move both' : `Move all ${num(move.length)}`) : 'Put it off', () => {
      const { keys, date } = view;
      view = null;
      Desk().offSave(keys, date);
    }, { look: 'go', big: true });
    go.dataset.hook = 'put-off-go';
    go.dataset.first = '1';
    return shell(`${t.title}, to ${toDay(view.date, m.now)}`, headEl(t, `${t.title}, to ${toDay(view.date, m.now)}`, view.keys.length > 1 ? dated(view.date) : [Desk().place(t), day(d(view.date))].filter(Boolean).join(', ')),
      facts, list.length ? h('div.np-off-list', list) : null, small, n > 12 ? h('p.np-mut', `and ${num(n - 12)} more`) : null, wasNow(rows, f),
      f.amounts ? h('p', { 'data-look': 'amb' }, `${f.amounts}.`) : null, f.twice ? h('p', { 'data-look': 'hot' }, f.twice) : null, f.failed.length ? h('p', { 'data-look': 'hot' }, `${f.failed[0].label} stays where it is: ${f.failed[0].why}${f.failed.length > 1 ? ` ${num(f.failed.length - 1)} more stay${f.failed.length === 2 ? 's' : ''} too.` : ''}`) : null,
      h('div.np-two', P.key(t.due < m.now ? 'Leave it' : t.due === m.now ? 'Keep today' : `Keep ${day(d(t.due))}`, () => set(null), { big: true }), go));
  }
  /** The bed as it was over the bed as it will be, where up to four crops of one bed move. */
  function wasNow(rows, f) {
    const eng = App.state.engine, beds = new Set(rows.map(r => eng.planting(r.x.id).bedId));
    if (rows.length > LINES || rows.length < 2 || beds.size !== 1) return null;
    const was = rows.map(r => ({ id: r.x.id, ...spanOf(eng, r.x.id) })), now = rows.map(r => ({ id: r.x.id, ...spanOf(f.engine, r.x.id) })), all = [...was, ...now], from = all.map(x => x.from).sort()[0], to = all.map(x => x.to || plus(x.from, 60)).sort().pop();
    const bars = (list, look) => list.flatMap((x, i) => [{ from: x.from, to: x.first ? plus(x.first, -1) : x.to || to, look: look || 'grow', el: look ? null : h('i', String(i + 1)) }, x.first ? { from: x.first, to: x.to || to, look: look ? 'was-pick' : 'pick' } : null].filter(Boolean));
    return strip(from, to, [{ name: 'Was', bars: bars(was, 'was') }, { name: 'Now', bars: bars(now) }]);
  }
  /** Under a sowing in the window of those never done: the three keys, or the day being picked or asked about in their place. */
  function inWindow(t, m) {
    const mine = view && view.keys[0] === t.key;
    if (mine && view.mode === 'ask' && !Desk().offCheck(view.keys, view.date).ok) view = null;
    const job = { ...t, title: t.line.name };
    return !mine || !view ? keysEl(t, m) : view.mode === 'days' ? daysEl(job, m) : askEl(job, m);
  }
  /** The card that stands in place of a job's own, or null: a day being picked, or a change being asked. */
  function card(m, nameOf) {
    if (root.LRFTodayMissed.on()) return null;   // the window over the page draws it (inWindow)
    if (refused && (refused.whole ? !!m.open || m.day !== m.now : refused.keys[0] !== m.open)) refused = null;
    if (!view) return null;
    const jobs = view.keys.map(k => m.jobs.find(t => t.key === k)), { whole } = view, open = jobs.every(t => t && (t.state === 'open' || t.state === 'part'));
    if (!open || (whole ? !!m.open || m.day !== m.now : m.open !== view.keys[0]) || (view.mode === 'ask' && !Desk().offCheck(view.keys, view.date).ok)) {
      view = null;
      return null;
    }
    const t = jobs.length > 1 ? { key: jobs[0].key, title: `${num(jobs.length)} jobs`, due: jobs.map(x => x.due).sort()[0], items: () => jobs.flatMap(x => x.items()) } : { ...jobs[0], title: nameOf(jobs[0]) };
    return view.mode === 'days' ? daysEl(t, m) : askEl(t, m);
  }
  /** Let go of what is open here: the page has gone elsewhere, or the card was closed from outside it. */
  function drop() {
    view = null;
    refused = null;
  }
  root.LRFTodayPutOff = { drop, no: noEl, keys: keysEl, bed: bedEl, wait: waitFact, card, inWindow, press, on: () => !!view };
})(window);
