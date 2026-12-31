/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* What was sprayed, released and found, said on the pages where the day's work is done (#1551): Today keeps people out and has what is to be hung,
 * ordered, covered or looked at again among its jobs; the harvest sheet and a bed's card say from which day a sprayed bed is picked. Every hour and day is js/pestlog.js's,
 * read once by js/pestspage.js. It reminds and stops nothing: the grower decides.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, P = root.LRFParts, Log = root.LRFPestLog, Page = root.LRFPestsPage;
  const { h, num } = root.LRFUI;
  const book = () => App.state.plan?.lrfNext?.waterFeed || {};
  /** A keep out or a wait to pick is said until it ends, also where Pests and diseases is left out: a switch makes no bed safe. The jobs go with the switch. */
  const kept = () => App.state.ready && !!book().pests, on = () => App.state.ready && Page.shown();

  // ── Today ──
  const outCards = () => h('div.np-pest-in', { dataset: { hook: 'pest-in' } }, kept() ? Page.keepOut() : []);
  /** A second press at once, as of a double tap, lands on the line that has moved up under the finger: it does nothing. Counted from the end of the first, since a slow phone hands over the second only once the list is drawn again. */
  let pressed = 0;
  const once = run => () => {
    if (Date.now() - pressed < 600) return;
    pressed = Date.now();
    run();
    pressed = Date.now();
  };
  function job({ id, name, pic, words, amount: [n, unit], done, open }) {
    return h('div.np-do', { dataset: { line: id, kind: 'pest', state: 'open', due: App.today(), hook: 'tasks-pest' } },
      h('button.np-ring', { type: 'button', role: 'checkbox', 'aria-checked': 'false', 'aria-label': name, dataset: { hook: 'tasks-pest-tick' }, onclick: once(done) }, h('i', P.icon('tick'))),
      h('button.np-do-open', { type: 'button', dataset: { hook: 'tasks-pest-open' }, onclick: open }, pic, h('span.np-do-name', h('b', name), h('small', words)), h('span.np-do-n', n ? h('b', num(n)) : null, n && unit ? ` ${unit}` : ''), P.onPhone() ? null : h('span.np-do-how')));
  }
  /** What is to be covered, hung, ordered and looked at again today. `place`: where, with the hours to keep out of it; `since`: the day it was due, where that has gone by; `gardens`: the ids of those it is done in;
   *  `warn`: what has to be known before it is done; `until`: the last day it can wait for, where that is not today. */
  function due() {
    if (!on()) return [];
    root.LRFPestLookView.askHeat();
    const m = Page.read(), now = Page.dueNow(m), page = () => root.LRFSowView.openPage('pests');
    const at = (words, day, places) => {
      const held = Page.heldWords(m, places), since = day < App.today() ? day : '';
      return { words: `${words}${since ? `, due ${Page.dayWord(day)}` : ''}${held}`, place: words + held, since, gardens: places.map(p => p.gardenId) };
    };
    return [
      root.LRFPestLookView.covers(m).map(x => ({ id: `pest:cover:${x.id}`, name: x.name, pic: x.pic, words: [x.where, x.skip].filter(Boolean).join('. '), place: x.where, warn: x.skip, until: x.until, since: '', gardens: x.places.map(p => p.gardenId), amount: [], done: x.done, open: page })),
      now.hang.map(x => ({ id: `pest:${x.id}:${x.gardenId}`, name: `${x.form === 'sachets' ? 'Hang' : 'Release'} ${Page.beneficial(x)}`, pic: Page.pic('release'), ...at(Page.placeWords(x), x.due, [x]), amount: [x.count, x.form], done: () => Page.hung(x), open: page })),
      now.order.map(rows => {
        const names = [...new Set(rows.map(Page.beneficial))], alike = rows.every(x => x.form === rows[0].form) && rows.every(x => x.count), words = `For ${Page.shortDay(rows[0].due)}, ${Page.list([...new Set(rows.map(x => Page.placeWords(x)))])}`;
        return { id: `pest:order:${rows[0].due}`, name: names.length > 1 ? 'Order beneficials' : `Order ${names[0]}`, pic: Page.pic('release'), words, place: words, since: '', amount: alike ? [rows.reduce((sum, x) => sum + x.count, 0), rows[0].form] : [], done: () => Page.orderedAll(rows), open: page };
      }),
      now.look.map(row => ({ id: `pest:look:${row.id}`, name: `Look again: ${Page.low(Page.problemName(row.code))}`, pic: Page.picFor(row), ...at(Page.whereWords(row), row.again, row.places), amount: [], done: () => root.LRFPestForm.look(row), open: () => root.LRFPestForm.look(row) }))
    ].flat();
  }
  const jobs = () => due().map(job);

  // ── picking ──
  const isoOf = ms => root.LRFEngine.d2s(new Date(ms)), cap = words => words[0].toUpperCase() + words.slice(1);
  /** What holds one bed now: null, or { from: the first day it can be picked ('' where a label was never entered), until: the end of the hours to stay out or 0 }. */
  function holdOf(bed, now, b = book()) {
    const got = Log.picking(b, bed.gardenId, bed.id, now);
    if (!got) return null;
    const until = got.until > now ? got.until : 0, day = until ? isoOf(until) : App.today();
    return { from: got.unknown ? '' : got.from > day ? got.from : day, until, waits: !!got.from || got.unknown };
  }
  /** A hold in words, both of its parts. For paper, and for a card read days later, each day stands with its date. */
  function wordsOf(x, day, hour) {
    return [x.until && `keep out until ${hour(x.until)}`, x.waits && (x.from ? `pick from ${day(x.from)}` : 'don’t pick before its label is entered')].filter(Boolean).join(', ');
  }
  const onPaper = x => [x.until && `keep out until ${Page.hour(x.until)} on ${Page.shortDay(isoOf(x.until))}`, x.waits && (x.from ? `don’t pick before ${Page.shortDay(x.from)}` : 'don’t pick: a spray’s label was not entered')].filter(Boolean).join(', ');

  // ── the harvest sheet ──
  /**
   * What sprays say of a crop on the sheet of a day: null, or { all, brief, words, paper, shut }. A sheet for a later delivery may be picked today, so
   * whatever holds now is said on it. Every bed the sheet names is told, also one with nothing left of its forecast: more may have ripened there since.
   *   all      none of the beds with something left (`giving`) can be picked by the sheet's day
   *   brief    a few words for its row: 'Pick from tomorrow' in place of the amount, else what stands under the amount
   *   words    every bed that waits, and why; paper: the same with dates, since a sheet is read on another day than it was printed
   *   shut     the ids of the beds that wait, which are walked and filled last
   */
  function picking(places, iso, giving = places) {
    if (!kept()) return null;
    const beds = [...new Set(places.filter(Boolean))], now = Date.now(), last = iso > App.today() ? iso : App.today();
    const held = beds.map(bed => ({ bed, ...holdOf(bed, now) })).filter(x => 'from' in x);
    if (!held.length) return null;
    const every = held.length === beds.length, theirs = held.filter(x => giving.includes(x.bed)), all = theirs.length === new Set(giving.filter(Boolean)).size && theirs.every(x => !x.from || x.from > last);
    const days = theirs.map(x => x.from).sort(), latest = days[0] && days.at(-1);
    const names = list => `${list.length > 1 ? 'Beds' : 'Bed'} ${root.LRFHarvestDay.numbers(list.map(x => x.bed))}`;
    const say = of => {
      const groups = new Map();
      for (const x of held) groups.set(of(x), [...(groups.get(of(x)) || []), x]);
      return every && groups.size === 1 ? cap(of(held[0])) : [...groups].map(([words, list]) => `${names(list)}: ${words}`).join('. ');
    };
    const open = held.filter(x => x.from).sort((x, y) => (x.from === y.from ? x.until - y.until : x.from < y.from ? -1 : 1))[0];   // the bed that can be picked first
    const brief = all ? (latest ? `Pick from ${Page.dayWord(latest)}` : 'Don’t pick yet') : !every ? `${names(held)} ${held.length > 1 ? 'wait' : 'waits'}` : open.from > App.today() ? `From ${Page.dayWord(open.from)}` : `After ${Page.until(open.until)}`;
    return { all, brief, words: say(x => wordsOf(x, Page.dayWord, Page.until)), paper: say(onPaper), shut: new Set(held.map(x => x.bed.id)) };
  }

  /** Until when to keep out of any of those beds, dated, for work that is read away from this page: '' where none is shut on that day. */
  function keepOut(beds, iso) {
    if (!kept()) return '';
    const shut = Log.keepOut(book(), Date.now()).filter(o => o.row.places.some(p => beds.some(b => b && b.gardenId === p.gardenId && (!p.bedIds.length || p.bedIds.includes(b.id)))));
    if (shut.some(o => o.until === null)) return 'keep out until its spray’s label is read';
    const until = Math.max(0, ...shut.map(o => o.until));
    return until && isoOf(until) >= iso ? `keep out until ${Page.hour(until)} on ${Page.shortDay(isoOf(until))}` : '';
  }

  // ── a bed's card ──
  const dated = iso => (Page.dayWord(iso) === Page.shortDay(iso) ? Page.shortDay(iso) : `${Page.dayWord(iso)}, ${Page.shortDay(iso)}`);
  /** A strip for each spray that still holds the bed: what and when, what for, and until when to keep out or not to pick. */
  function onBed(bed) {
    if (!kept() || !bed) return null;
    const now = Date.now(), got = Log.picking(book(), bed.gardenId, bed.id, now);
    return !got ? null : got.rows.map(row => {
      const its = holdOf(bed, now, { pests: { log: { [row.id]: row } } }), day = Page.dayWord(row.day);
      return h('div.np-pest-say', { dataset: { hook: 'pest-say', id: row.id } }, Page.pic('spray'), h('p', h('b', `Sprayed ${/^[a-z]/.test(day) ? cap(day) : day}, ${row.name}`), `${row.why ? `For ${Page.low(Page.problemName(row.why))}. ` : ''}${cap(wordsOf(its, dated, Page.until))}`));
    });
  }

  // an hour to stay out runs down while Today is open
  root.setInterval(() => {
    const el = !document.hidden && document.querySelector('.np-pest-in');
    if (el) el.replaceWith(outCards());
  }, 60000);
  root.LRFPestSay = { outCards, due, jobs, keepOut, picking, onBed };
})(window);
