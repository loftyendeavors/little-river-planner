/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* The harvest sheet (DESIGN.md, "Harvest sheet"; #1379): what to pick on a day, in the order the gardens are walked, and beside it the garden with
 * the beds to pick from. One press records what was picked.
 *
 * js/harvestday.js says what there is to pick and which beds an amount comes from, js/harvestbed.js draws the beds, js/orders.js gives what the
 * restaurants have asked for. A picking is recorded for the day it is made; the sheet itself may be for a later day of deliveries.
 *
 * A crop with an order begins with what is still asked of it. One without has only the forecast to go by, which stands in the box in gray: what is
 * recorded is what the grower weighed or counted, never the forecast.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, E = root.LRFEngine, F = root.LRFForecast, P = root.LRFParts, H = root.LRFHarvestDay, Bed = root.LRFHarvestBed, Orders = root.LRFOrders;
  const { $, h, add, clear, num, day: said, toast } = root.LRFUI;
  const AGAIN = 700;   // milliseconds in which a second press of a key is taken for the first: by then another amount stands under the finger
  const SAYS = 1000;   // milliseconds the pressed key says what is recorded, on a phone, before the list comes back
  const LATE = 30000;   // how old the orders may be, in milliseconds, before coming to the page reads them again
  const ui = { day: '', mode: '', at: '', typed: '', part: null, screen: 'list', last: null, said: '' };   // at: the line in hand. typed: the amount as the grower wrote it. screen: what a phone shows, 'list', 'crop' or 'picked'. last: what the last press recorded, { key, ids, words, where }, which can be undone until the next one. said: what the key says while it is the answer
  const book = { reading: false, read: 0, error: '' };
  const phone = () => P.onPhone(), here = () => App.state.view === 'pick' && App.state.ready;
  const longDay = day => E.s2d(day).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
  const lower = s => s[0].toLowerCase() + s.slice(1);
  const plural = (n, one, many = `${one}s`) => `${num(n)} ${n === 1 ? one : many}`;
  const unitOf = (x, n) => F.unitWord(n, x.unit, x.group) || 'each', amount = (x, n) => `${num(n, 3)} ${unitOf(x, n)}`;
  const nameOfGarden = id => App.state.engine.plan.gardens.find(g => g.id === id)?.name || '';
  let m = null, pressed = 0;   // pressed: when a key last changed the harvest log

  /**
   * On a helper's own phone (js/crewapp.js) there are no orders to read, only how much of each crop goes out on a day: said as days of
   * deliveries are, with nobody's name in them. A day gone by is no longer one to pick for.
   */
  const crewDays = () => (App.crew.picks() || []).map(d => ({ day: d.day, sent: d.day < App.today() ? 1 : 0, orders: [{ state: 'final' }], pending: 0 }));
  const crewWants = day => new Map((App.crew.picks() || []).filter(d => d.day === day).flatMap(d => d.crops).map(x => [x.key, { ...x, kitchens: [] }]));

  // ── what there is to pick ──
  /** The orders as last read: { view, days }, the days of delivery. */
  function deliveries() {
    if (App.crew) return { view: null, days: crewDays() };
    const view = Orders.lastBook(App);
    return { view, days: view ? Orders.deliveryDays(view) : [] };
  }
  /** What sprays say of the beds of a line (js/pestsay.js). */
  const waitsOf = (x, day) => root.LRFPestSay.picking(x.plantings.map(p => p.bed), day, H.from(x).map(p => p.bed));
  /** What there is to pick for a day, ordered or not, with the day's orders. */
  function sheetOf(day, { view, days } = deliveries()) {
    const eng = App.seenEngine(), of = days.find(d => d.day === day), wants = d => (App.crew ? crewWants(d) : Orders.wanted(view, d, { app: App, F })), wanted = of ? wants(day) : null, asked = wanted && wanted.size ? wanted : null;
    const got = H.read({ eng, day, today: App.today(), entries: App.harvestEntries(), order: root.LRFPlanShape.harvestOrder(App.state.plan), shown: App.shows(eng).planting, asked, before: asked ? H.before(days, day, wants) : undefined });
    for (const x of got.lines) x.waits = x.done ? null : waitsOf(x, day);
    return { ...got, of, asked: !!asked };
  }
  const open = d => d.sent !== d.orders.length;
  /** The day the sheet is for: the one that was chosen, else the next deliveries, else today. */
  const dayOf = (days, turned = ui.day) => turned || (days.find(d => d.day >= App.today() && open(d) && d.orders.some(o => o.state === 'reserved' || o.state === 'final')) || { day: App.today() }).day;
  /** A day's sheet as it is listed, each line with its stop. can: a picking of today counts for it. */
  function listOf(day, told) {
    const got = sheetOf(day, told), mode = got.asked && ui.mode !== 'ready' ? 'ordered' : 'ready', lines = got[mode], stops = H.stops(lines, nameOfGarden);
    for (const s of stops) for (const x of s.lines) x.stop = s;
    return { ...got, mode, lines, stops, can: got.today >= got.week[0] && got.today <= got.week[1] };
  }
  function read() {
    const today = App.today(), told = deliveries(), { view, days } = told, got = listOf(dayOf(days), told), { day, lines } = got;
    m = { ...got, days, left: lines.filter(x => !x.done), picked: lines.filter(x => x.done),
      late: days.filter(d => d.day < today && d.day !== day && open(d)), waiting: days.filter(d => d.day >= today).reduce((n, d) => n + d.pending, 0), view };
    m.next = m.left.find(ready) || m.left[0];
    m.at = lines.find(x => x.key === ui.at) || m.next || lines[0] || null;
    if (!m.at || m.at.key !== ui.at) letGo();
    ui.at = m.at ? m.at.key : '';
    if (ui.part) {
      // the plan may have changed under a bed in hand: its rows are read again, and a bed that is no longer picked is put down
      const x = m.at.plantings.find(x => x.p.id === ui.part.x.p.id), stands = x && standsOf(x);
      if (!stands || stands.rows !== ui.part.rows || stands.feet !== ui.part.feet || stands.done.join() !== ui.part.done.join()) letGo();
      else ui.part.x = x;
    }
    return m;
  }
  function letGo() {
    ui.typed = '';
    ui.part = null;
  }
  /** Still to pick, and not every bed of it inside a spray's days. */
  const ready = x => !x.done && !(x.waits && x.waits.all);
  const standsOf = x => H.ground(App.harvestRows(x.p.id), x, m.today);
  /** Where the picking begins: in the bed that ends first. */
  const startOf = x => (x.plantings.length ? H.from(x)[0] : null);
  const where = x => (x.garden === null ? (x.own ? 'Only in beds for personal use' : 'In no bed on this day') : [x.stop.name, H.numbers(x.plantings.map(p => p.bed))].filter(Boolean).join(' '));
  /** The same on a row: where a long name has no room it is the garden's that is cut, never the beds. */
  const whereRow = x => (x.garden === null ? h('small', where(x)) : h('small.np-hv-where', h('span', x.stop.name), h('span', H.numbers(x.plantings.map(p => p.bed)))));
  const waitsEl = x => h('small.np-hv-waits', { dataset: { hot: '' } }, x.waits.brief);
  const kitchens = x => x.kitchens.map(k => `${k.name} ${num(k.amount, 3)}`).join(', ');
  /** What a line says of itself: to be asked, begun, short or done. */
  const shortOf = x => (x.short > 0 ? `${amount(x, x.short)} short` : '');

  // ── one crop at a time (js/outdoors.js) ──
  /** Why nothing of a line can be recorded now, in the sheet's own words, or ''. */
  const heldBy = x => (x.done ? '' : x.waits && x.waits.all ? `Sprayed. ${x.waits.words}.` : x.garden === null ? `${where(x)}.` : refusedIn(bedsFor(x, x.need || 1)));
  /**
   * The sheet as it stands, or today's where a picking of today doesn't count for that one. Null where Harvest is left out. Each line with `held`, and with `kind`, what its beds are called.
   * next: the sheet of the next deliveries, whatever day the page was turned to.
   */
  function toPick({ next } = {}) {
    if (!P.pagesOf('pick').some(([view]) => view === 'pick')) return null;
    const told = deliveries(), mine = listOf(next ? dayOf(told.days, '') : dayOf(told.days), told), got = mine.can ? mine : listOf(App.today(), told);
    for (const x of got.lines) Object.assign(x, { held: heldBy(x), kind: kindOf(x.plantings.map(p => p.bed)) });
    return { ...got, unread: Orders.enabled(App) && !told.view };
  }
  /** The page on one crop of a day's sheet. */
  function goTo(key, day) {
    root.LRFSowView.openPage('pick');
    if (!m || m.day !== day) ui.day = day;
    ui.mode = '';
    choose(key);
  }
  /** Take what one press wrote, and nothing else, out of the log. */
  function unwrite(ids) {
    if (!App.takeBackHarvest(...ids)) return false;
    if (ui.last && ui.last.ids.join() === ids.join()) ui.last = null;
    toCloud();
    return true;
  }
  /** Those harvests as one press wrote them: none of them was corrected since. */
  const stands = ids => {
    const mine = App.harvestEntries().filter(e => ids.includes(e.id));
    return mine.length > 0 && !mine.some(e => e.updatedAt);
  };

  // ── the orders ──
  async function readOrders() {
    if (App.crew || book.reading || !Orders.enabled(App)) return;
    book.reading = true;
    try {
      await Orders.readBook(App, F);
      book.error = '';
    } catch (e) {
      book.error = e.message;
    }
    book.reading = false;
    book.read = Date.now();
    if (here()) draw();
  }

  /** The orders read again where the ones here are not the last: the words of what went wrong, or ''. */
  async function freshOrders() {
    if (Orders.enabled(App) && (!Orders.lastBook(App) || Orders.bookIsOld(App) || Date.now() - book.read > LATE)) await readOrders();
    return book.error;
  }

  // ── what the grower does ──
  const twice = () => Date.now() - pressed < AGAIN;
  function choose(key, { stay } = {}) {
    pressed = 0;
    ui.said = '';
    if (ui.at !== key || ui.part) letGo();
    ui.at = key;
    if (phone() && !stay) ui.screen = 'crop';
    draw();
  }
  function step(by) {
    const i = m.stops.indexOf(m.at.stop) + by, to = m.stops[i];
    if (to) choose((to.lines.find(x => !x.done) || to.lines[0]).key, { stay: true });
  }
  /** A bed is pressed: it opens to its rows, marked as far as this crop is to be picked in it. Without rows there is only the amount to write. */
  function openBed(x) {
    const line = m.at, stands = standsOf(x);
    if (!m.can || line.done) return;
    if (!stands || stands.done.every(d => d >= stands.feet)) {
      focusAmount();
      return;
    }
    ui.typed = '';
    const n = H.cuts(line).get(x.p.id) || 0;
    ui.part = Bed.part(x, stands, x.ripe > 0 ? H.partOf(x, n || line.need) : 1);
    ui.part.n = n;   // the amount said on the bed, until a row or the handle is moved
    draw();
    $('pickWrap').querySelector('.np-hv-field[data-open]')?.scrollIntoView({ block: 'nearest' });
  }
  function focusAmount() {
    const box = $('pickAmount');
    if (!box) return;
    box.focus();
    box.select();
  }
  /** What the box holds before anything is written in it: { n, sure }. sure: it may be recorded as it stands. */
  function given(x) {
    if (!ui.part) return { n: x.done ? x.have : x.need, sure: !!x.ask && !x.done };
    const { ripe, all } = ui.part.x, n = ui.part.n || H.tidy(all * Bed.told(ui.part).share, x.unit);
    return { n: ripe > 0 && Bed.told(ui.part).list.length ? Math.max(n, F.counted(x.unit) ? 1 : 0.25) : 0, sure: !!x.ask && ripe > 0 };   // of a bed the forecast has nothing for, only what is written counts
  }
  /** The amount to record, or null while there is none that can be. */
  function chosen(x) {
    const said = ui.typed.trim(), n = said ? Number(said) : given(x).sure ? given(x).n : NaN;
    if (!Number.isFinite(n) || n <= 0 || (F.counted(x.unit) && !Number.isInteger(n)) || (ui.part && !Bed.told(ui.part).list.length)) return null;
    return n;
  }
  const refusedIn = plantings => plantings.map(p => App.pickRefusal(p.p.id, App.today())).find(Boolean) || '';
  const bedsFor = (x, n) => H.fill(x, n).map(e => x.plantings.find(p => p.p.id === e.plantingId));
  const refusal = x => refusedIn(ui.part ? [ui.part.x] : bedsFor(x, chosen(x) || x.need || 1));
  /** A sheet left open over midnight is read again: it shows the day before, and would record on it. */
  function dayTurned() {
    if (!here() || !m || App.today() === m.today) return false;
    draw();
    return true;
  }
  /** One press writes an amount of a line, from the beds it comes from: what it recorded, as ui.last holds it, or null where it was refused, with the reason told. */
  function write(x, n, each = H.fill(x, n), date = App.today()) {
    const ids = H.idsOf(App.uid(), each.length);
    if (!App.recordHarvests(each.map((e, i) => ({ id: ids[i], date, thing: x.thing, unit: x.unit, culls: 0, ...e })))) return null;
    const beds = each.map(e => x.plantings.find(p => p.p.id === e.plantingId).bed);
    pressed = Date.now();
    ui.last = { key: x.key, ids, words: `${amount(x, n)} of ${lower(x.name)}`, where: `${x.stop.name} ${H.numbers(beds)}` };
    return ui.last;
  }
  function record() {
    if (twice()) return;
    if (dayTurned()) {
      toast(`It is ${longDay(m.today)} now. Look over the sheet, then record.`);
      return;
    }
    const x = m.at, n = chosen(x);
    if (n === null) {
      focusAmount();
      toast(ui.part && !Bed.told(ui.part).list.length ? 'Mark a row first.' : ui.typed.trim() ? `Type a ${F.counted(x.unit) ? 'whole number' : 'number'} above 0.` : 'How much? Type what you picked.');
      return;
    }
    if (write(x, n, ui.part ? [{ plantingId: ui.part.x.p.id, marketable: n, part: Bed.told(ui.part).list }] : undefined)) after(x, amount(x, n));
  }
  /** What the last press recorded, while it still stands in the log as it was recorded: { key, ids, words, where }. Once corrected, its amount here would be the wrong one, and Undo here would take the whole harvest back. */
  const lastPick = () => (ui.last && stands(ui.last.ids) ? ui.last : null);
  function undoLast() {
    const last = lastPick();
    ui.last = null;
    if (!last || !App.takeBackHarvest(...last.ids)) return draw();
    pressed = Date.now();
    choose(last.key);
  }
  const undoKey = () => P.key('Undo', undoLast, { label: `Undo ${ui.last.words}`, look: 'pale', hook: 'pick-undo' });
  function leave() {
    const x = m.at;
    if (!x.latest || !App.leaveHarvest(x.latest.id, true)) return;
    pressed = Date.now();
    toast(`${x.name} left at ${amount(x, x.have)}`, { label: 'Undo', run: App.undo });
    after(x);
  }
  function takeBack() {
    const x = m.at, last = H.together(x);
    if (!last.length || !App.takeBackHarvest(...last.map(e => e.id))) return;
    pressed = Date.now();
    toast(`Taken back: ${amount(x, last.reduce((n, e) => n + e.marketable, 0))} of ${lower(x.name)}`, App.crew ? null : { label: 'Undo', run: App.undo });
  }
  /** Once a crop is done the next in the walk is in hand; on a phone the key that was pressed says so first (said), then the list comes back, which has it at its head. */
  function after(was, said) {
    letGo();
    read();
    const now = m.lines.find(x => x.key === was.key);
    if (!now || now.done) {
      const from = m.lines.indexOf(now), next = m.lines.slice(from + 1).find(ready) || m.next;
      if (phone() && said) {
        ui.said = said;
        setTimeout(() => {
          if (ui.said !== said) return;   // the grower went on by themselves
          ui.at = next ? next.key : ui.at;
          back('list');
        }, SAYS);
      } else {
        ui.at = next ? next.key : ui.at;
        if (phone()) ui.screen = 'list';
      }
    } else if (phone() && said) toast(`Harvest recorded: ${ui.last.words}, ${ui.last.where}`, { label: 'Undo', run: App.undo });   // the rest of the crop stays in hand, so the list's foot can't say it
    draw();
    toCloud();
  }
  /** The kitchens see what is in stock as soon as the plan is in the cloud. */
  const toCloud = () => App.sync?.()?.run?.('change');

  // ── the list ──
  const pin = (n, state) => h('i.np-hv-pin', { dataset: state ? { state } : {} }, String(n));
  const photoOf = (x, big) => P.tile({ cropId: x.cropId, label: x.name }, big);
  const stateOf = s => (s === (m.at && m.at.stop) ? 'at' : s.lines.every(x => x.done) ? 'done' : '');
  function line(x) {
    const begun = x.have > 0 && x.need > 0, mark = begun ? h('span.np-hv-bar', h('i', { dataset: { short: String(!!x.short) }, style: { '--np-share': `${x.have / x.total * 100}%` } }), h('small', x.short ? { dataset: { hot: '' } } : null, shortOf(x) || `${amount(x, x.need)} to go`)) : null;
    const last = lastPick()?.key === x.key;
    const el = h('button.np-hv-line', { type: 'button', 'aria-pressed': String(x === m.at), dataset: { line: x.key, done: String(x.done), hook: 'pick-line' }, onclick: () => choose(x.key) }, photoOf(x),
      h('span', h('b', x.name), whereRow(x)),
      x.waits && x.waits.all ? h('span.np-hv-much', waitsEl(x)) : h('span.np-hv-much', h('span', h('b', num(begun || x.done ? x.have : x.total, 3)), ` ${begun ? `of ${num(x.total, 3)} ` : ''}${unitOf(x, x.total)}`), x.waits ? waitsEl(x) : h('small', x.ask ? [x.whole ? `${num(x.whole, 3)} in all: ` : '', kitchens(x)] : m.asked ? (x.personal ? 'Personal use' : 'No order') : `Until ${said(new Date(Math.max(...x.plantings.map(p => +p.until))))}`)),
      last ? h('span') : mark || h('span'), h('i.np-hv-ring', x.done ? P.icon('check') : null, x.done ? h('span.np-hv-said', 'Picked') : null));
    return last ? h('div.np-hv-last', el, undoKey()) : el;
  }
  const stopsList = () => m.stops.map(s => h('div.np-hv-stop', { dataset: { state: stateOf(s) } }, pin(s.n, stateOf(s)), h('div', s.lines.map(line))));
  /** Under the list: what it leaves out, and the way to change the order it is in. */
  function notes() {
    const said = m.late.slice(-3).map(d => root.LRFUI.day(E.s2d(d.day))), more = m.late.length > 3 ? ` and ${m.late.length - 3} earlier` : '';
    return h('footer.np-hv-notes', m.waiting ? P.key(`${plural(m.waiting, 'order')} still to review`, toOrders, { look: 'quiet' }) : null,
      m.late.length ? h('p', `Not marked as sent: ${said.join(', ')}${more}`) : null, book.error ? h('p', { role: 'status', dataset: { hot: '' } }, `The orders could not be read. ${book.error}`) : null,
      m.stops.length > 1 && !phone() ? P.key('The order I walk', walk, { look: 'quiet' }) : null, phone() ? null : anotherKey());
  }
  /** The window for what the sheet leaves out: another day, culls, a crop it doesn't list. On a phone it is under More, where the sheet has one. */
  const anotherKey = () => P.key('Record another harvest', () => root.LRFHarvestForm.open(), { look: 'quiet', hook: 'pick-another' });
  const toOrders = () => root.LRFSowView.openPage('orders');

  // ── the crop in hand ──
  const kindOf = beds => (!beds.length ? '' : App.state.engine.isTower(beds[0]) ? 'Tower' : App.state.engine.isSoilBed(beds[0]) ? 'Bed' : '');
  function band() {
    const x = m.at, part = ui.part, told = part && Bed.told(part), { n, sure } = given(x), start = startOf(x), whole = !x.done && x.have > 0, now = chosen(x), rest = part && x.ask ? Math.max(0, Math.round((x.need - (now || 0)) * 1000) / 1000) : 0;
    const beds = [...new Set(x.plantings.map(p => p.bed))], many = beds.length > 1 && start, one = kindOf(beds), kind = one && many ? `${one}s` : one;
    const input = h('input', { id: 'pickAmount', type: 'text', inputmode: F.counted(x.unit) ? 'numeric' : 'decimal', autocomplete: 'off', placeholder: sure ? '' : num(n, 3).replace(/,/g, ''), value: ui.typed || (sure || x.done ? String(n) : ''), disabled: x.done || !m.can || x.garden === null,
      'aria-label': `${x.name} picked, ${unitOf(x, 2)}`, dataset: { hook: 'pick-amount' }, onfocus: () => {
        if (!drawing) input.select();
      }, oninput: () => {
        pressed = 0;
        ui.typed = input.value;
        fit(input);
        unit.textContent = unitNow();
        keysAgain();
      }, onkeydown: e => {
        if (e.key === 'Enter' && !e.repeat) record();
      } });
    const small = phone(), word = unitOf(x, x.need), long = small && word.length > 3;   // on a phone a long unit is said once, on the key
    const unitNow = () => (x.done ? unitOf(x, n) : part && x.ask ? `of ${num(x.need, 3)}${long ? '' : ` ${word}`}` : whole && x.ask ? `${long ? '' : `${word} `}to go` : ui.typed || x.ask || small ? unitOf(x, Number(ui.typed) || n) : `${unitOf(x, n)} forecast`), unit = h('small', unitNow());
    const box = h('label.np-hv-amount', { dataset: { shut: String(input.disabled) } }, input, unit);
    fit(input);
    const title = x.done ? (shortOf(x) ? `${x.name}, ${shortOf(x)}` : x.name) : part ? `${told.words}${rest ? `, ${amount(x, rest)} to go` : ''}` : x.name;
    const under = x.garden === null ? where(x) : part ? `${x.name}, ${lower(one || 'Bed')} ${Bed.numberOf(part.x.bed)}` : x.done ? (x.now.length ? 'Picked today' : 'Picked this week') : whole ? `${num(x.have, 3)} of ${amount(x, x.total)} picked`
      : [`${kind} ${H.numbers(beds)}`.trim(), many ? `start at ${Bed.numberOf(start.bed)}` : ''].filter(Boolean).join(', ');
    const why = m.can && !x.done && x.plantings.length ? refusal(x) : m.can ? '' : `A picking is recorded on the day it is made. This sheet is for ${root.LRFUI.day(E.s2d(m.day))}.`;
    return h('div.np-hv-band', h('span.np-hv-photo', root.LRFThumbs.el({ cropId: x.cropId, label: x.name, size: small ? 56 : 72 })), box,
      h('p', small && !x.ask && !x.done && !whole ? [h('b', part ? plural(told.list.length, 'row') : `${kind} ${H.numbers(beds)}`.trim()), h('small', `Forecast ${num(n, 3)}`)]
        : small && !part && !x.done && !whole ? [h('b', beds.length ? `${kind} ${H.numbers(beds)}`.trim() : 'In no bed'), h('small', many ? `Start at ${Bed.numberOf(start.bed)}` : start ? Bed.untilOf(start) : '')]
        : small && whole && !part ? [h('b', `${num(x.have, 3)}${long ? '' : ` ${word}`} picked`), h('small', `of ${amount(x, x.total)}`)] : small && part ? [h('b', rest ? `${num(rest, 3)}${long ? '' : ` ${word}`} to go` : 'All of it'), h('small', told.words)] : [h('b', title), h('small', under)]),
      x.waits ? h('p.np-hv-why', { dataset: { hot: '', hook: 'pick-waits' } }, `Sprayed. ${x.waits.words}.`) : null, why ? h('p.np-hv-why', { role: 'status' }, why) : null, small ? null : keys());
  }
  /** The box is as wide as what is in it; three figures or more are set smaller on a phone. */
  const fit = el => {
    const n = Math.max(1, (el.value || el.placeholder).length);
    el.style.setProperty('--np-chars', String(n));
    if (el.parentNode) el.parentNode.dataset.long = String(n > 2);
  };
  /** The keys change places as a crop is picked: the second half of a double press does nothing on the one that came. */
  const once = run => () => {
    if (!twice()) run();
  };
  const goOn = once(() => {
    if (!App.leaveHarvest(m.at.latest.id, false)) return;
    pressed = Date.now();
    draw();
  });
  /** The two keys of the crop in hand: one that records, and one other way to go on. */
  function keys() {
    const x = m.at, big = phone(), n = chosen(x), out = [];
    if (ui.said) return h('div.np-hv-keys', h('p.np-hv-saved', { role: 'status' }, P.icon('check'), `${ui.said} picked`));
    if (!m.can || x.garden === null) out.push(x.garden === null && m.can && !App.crew ? P.key('Record a harvest', () => root.LRFHarvestForm.open({ product: x, amount: x.need, week: m.week[0] }), { look: 'white', big, hook: 'pick-form' }) : null);
    else if (x.done) {
      if (x.left && !App.crew) out.push(P.key('Pick more', goOn, { look: 'white', big, hook: 'pick-more' }));
      if (x.now.length && (!App.crew || H.together(x).every(e => App.crew.mine(e.rec) && !e.updatedAt))) out.push(P.key('Take back', once(takeBack), { look: 'white', big, hook: 'pick-back' }));
    } else {
      out.push(ui.part ? P.key(x.plantings.length > 1 ? 'All beds' : 'The whole bed', once(() => {
        letGo();
        draw();
      }), { look: 'white', big, hook: 'pick-all' }) : x.have > 0 && x.latest && !App.crew ? P.key(`Leave at ${amount(x, x.have)}`, once(leave), { look: 'white', big, hook: 'pick-leave' })
        : P.key('Only part', once(() => openBed(startOf(x))), { look: 'white', big, hook: 'pick-part' }));
      out.push(P.key(n === null ? 'Picked' : `Picked ${amount(x, n)}`, record, { look: 'go', big, shut: !!refusal(x), hook: 'pick-save' }));
    }
    return h('div.np-hv-keys', out);
  }
  const keysAgain = () => $('pickWrap').querySelector('.np-hv-keys').replaceWith(keys());
  /** Rows were marked: the words and the amount follow them, and the garden stays as it is under the finger. */
  function moved() {
    ui.typed = '';
    ui.part.n = 0;
    $('pickWrap').querySelector('.np-hv-band').replaceWith(band());
    if (phone()) keysAgain();
  }

  // ── the garden ──
  function bedsOf(x) {
    if (!x.plantings.length) return h('p.np-hv-none', x.own ? 'An order is filled from what is grown for sale.' : 'The plan has no bed of it to pick on this day.');
    return Bed.list({ line: x, date: m.today, amount: n => amount(x, n), part: ui.part, press: openBed, moved });
  }
  const toMap = () => {
    const x = m.at.plantings[0];
    App.setDate(E.s2d(m.day));
    root.LRFSowView.openPage('map');
    App.select({ type: 'bed', id: x.bed.id });
  };
  function gardenCard() {
    const x = m.at, i = m.stops.indexOf(x.stop);
    return h('section.np-hv-garden', { 'aria-label': 'The garden to pick in' }, h('header', pin(x.stop.n, 'at'), h('h3', { 'data-own': !!x.stop.name }, x.stop.name || 'In no garden'), x.garden === null ? null : P.key('Map', toMap, { icon: 'map' }),
      P.key('', () => step(-1), { icon: 'left', label: 'The stop before', shut: i <= 0 }), P.key('', () => step(1), { icon: 'right', label: 'The next stop', shut: i >= m.stops.length - 1 })), band(), h('div.np-hv-beds', bedsOf(x)));
  }

  // ── the page ──
  /** The days the sheet can be for: today, the days of deliveries, and the one it is on. */
  const dayChoices = () => [...new Set([m.today, ...m.days.filter(d => d.day >= m.today || d.day === m.day || d.sent !== d.orders.length).map(d => d.day), m.day])].sort();
  const dayName = day => (day === m.today ? longDay(day) : `For ${longDay(day)}`);
  function setDay(day) {
    ui.day = day;
    ui.mode = '';
    ui.at = '';
    letGo();
    draw();
  }
  function dayTitle() {
    const all = dayChoices();
    return all.length < 2 ? dayName(m.day) : h('select.np-hv-day', { 'aria-label': 'The day to pick for', dataset: { hook: 'pick-day' }, onchange: e => setDay(e.target.value) }, all.map(day => h('option', { value: day, selected: day === m.day }, dayName(day))));
  }
  const setMode = mode => {
    ui.mode = mode;
    ui.at = '';
    letGo();
    draw();
  };
  const modes = () => (m.asked ? P.segment('What to list', [['ordered', `${m.ordered.length} ordered`], ['ready', `All ${m.ready.length} ready`]], m.mode, setMode) : null);
  /** Nothing to pick: when the first is, or the last was, and the way there. */
  function nothing() {
    if (book.reading && !m.view) return h('p.np-hv-none', { role: 'status' }, 'Reading the restaurants’ orders…');
    const model = F.kept(App.seenEngine(), { year: App.planYear() }), at = model.index(E.s2d(m.day)), days = model.rows.filter(r => r.group !== 'micro').flatMap(r => r.plantings.map(x => x.p0)).filter(d => d > at), first = days.length ? E.d2s(model.date(Math.min(...days))) : '';
    return h('div.np-hv-none', h('p', first ? `Nothing to pick on ${root.LRFUI.day(E.s2d(m.day))}. The first after it is on ${root.LRFUI.day(E.s2d(first))}.` : `Nothing to pick on ${root.LRFUI.day(E.s2d(m.day))}, or after it this year.`),
      first ? P.key(`See ${root.LRFUI.day(E.s2d(first))}`, () => setDay(first), { look: 'go' }) : P.key('Open the Map', () => root.LRFSowView.openPage('map'), { look: 'go' }), App.crew ? null : anotherKey());   // that window writes in the plan itself, which a helper's phone can't
  }
  const allPicked = () => m.asked && m.mode === 'ordered' && !m.left.length;
  function wide() {
    const head = P.head(dayTitle(), { keys: m.lines.length ? [h('span', h('b', `${m.picked.length} of ${m.lines.length}`), ' picked'), modes(), allPicked() ? P.key('Pack the orders', toOrders, { look: 'white' }) : null, P.key('Print', print, { look: 'white', hook: 'pick-print' })] : null });
    if (!m.lines.length) return [head, h('section.np-hv-empty', nothing())];
    return [head, h('div.np-hv-work', h('section.np-hv-list', { 'aria-label': 'What to pick, in the order it is walked' }, h('div.np-hv-scroll', h('div', stopsList(), notes()))), gardenCard())];
  }
  function small() {
    const x = m.at;
    root.LRFDrawer.draw();   // shut while a crop is picked
    if (ui.screen === 'crop' && x) return [P.phoneHead(x.stop.name ? root.LRFUI.own(x.stop.name) : 'In no garden', { note: `Stop ${x.stop.n}, ${lower(x.name)}`, back: () => back('list') }), band(), h('div.np-hv-beds', bedsOf(x)), keys()];
    if (ui.screen === 'picked' && m.picked.length) return [P.phoneHead('Picked', { note: longDay(m.day), back: () => back('list') }), h('div.np-hv-list', m.picked.map(row))];
    ui.screen = 'list';
    const short = m.picked.filter(x => x.short);
    // how many are left stands in the drawer, and beside the day where the word has this page alone and so no drawer
    root.LRFDrawer.count('pick', { pick: m.left.filter(ready).length, orders: m.of ? m.of.orders.length : 0 });
    return [P.phoneHead('Harvest', { note: [dayName(m.day), (App.crew || P.pagesUnder('harvest').length < 2) && m.left.some(ready) ? `${num(m.left.filter(ready).length)} to pick` : ''].filter(Boolean).join(', '), keys: App.crew ? (dayChoices().length > 1 ? dayTitle() : null) : m.lines.length || dayChoices().length > 1 ? P.key('', more, { icon: 'more', look: 'white', label: 'The day, the list and printing', hook: 'pick-more-menu' }) : null }), m.can ? root.LRFOutdoors.wayIn('pick') : null,
      !m.lines.length ? h('section.np-hv-empty', nothing()) : m.left.length ? h('div.np-hv-list', m.left.map(row), notes()) : h('section.np-hv-empty', h('div.np-hv-none', h('p', 'All of it is picked.'), m.asked && !App.crew ? P.key('Pack the orders', toOrders, { look: 'go' }) : null)),
      tally(short)];
  }
  /** At the foot of a phone's list: what the last press recorded, with its Undo, else how many crops are picked. Its words open those. */
  function tally(short) {
    const last = lastPick(), said = last ? [h('b', last.words), h('small', { role: 'status' }, waiting(last) ? 'On this phone, no signal yet' : last.where)]
      : [h('b', `${plural(m.picked.length, 'crop')} picked`), short.length ? h('small', { dataset: { hot: '' } }, short.map(x => `${x.name} ${shortOf(x)}`).join(', ')) : null];
    return last || m.picked.length ? h('div.np-hv-tally', h('button', { type: 'button', dataset: { hook: 'pick-tally' }, onclick: () => back('picked') }, h('i.np-hv-ring', P.icon('check')), h('span', said), last ? null : P.icon('right')), last ? undoKey() : null) : null;
  }
  /** Is a picking still only on this phone? */
  const waiting = last => (App.crew ? App.harvestEntries().some(e => last.ids.includes(e.id) && App.crew.waits(e.rec)) : root.navigator.onLine === false);
  const back = screen => {
    letGo();
    ui.said = '';
    ui.screen = screen;
    draw();
  };
  /** Who of the crew picked it, and when; '' for the grower's own. */
  function byWhom(x) {
    const { who, at, rec } = x.latest || {};
    if (!who) return '';
    const mine = !!App.crew && App.crew.mine(rec);
    return `${mine ? 'You' : who}${mine && App.crew.waits(rec) ? ', kept on this phone' : at ? `, ${root.LRFCrewToday.clock(at)}` : ''}`;
  }
  const row = x => h('button.np-hv-row1', { type: 'button', dataset: { line: x.key, hook: 'pick-line', at: String(x === m.next) }, onclick: () => choose(x.key) }, pin(x.stop.n, x === m.next ? 'at' : x.done ? 'done' : ''), photoOf(x, true), h('span', h('b', x.name), x.done && shortOf(x) ? h('small', { dataset: { hot: '' } }, shortOf(x)) : x.done && byWhom(x) ? h('small', byWhom(x)) : whereRow(x)),
    x.waits && x.waits.all ? h('span', waitsEl(x)) : h('span', h('b', num(x.done ? x.have : x.need, 3)), ' ', unitOf(x, x.done ? x.have : x.need), x.waits ? waitsEl(x) : null));

  /** On a phone the sheet's day, its list, printing and the other ways to record stand in one window. */
  function more() {
    const door = (icon, words, note, run, dataset) => h('button.np-door', { type: 'button', dataset, onclick: () => {
      shut();
      run();
    } }, P.icon(icon), h('span', h('b', words), note ? h('small', note) : null), P.icon('right')), shut = () => box.close();
    const box = P.sheet('Harvest sheet', { close: shut, hook: 'pick-menu' }, dayChoices().length > 1 ? h('div.np-hv-pickday', dayTitle()) : null,
      m.asked ? door('harvest', m.mode === 'ordered' ? `All ${m.ready.length} ready` : `${m.ordered.length} ordered`, m.mode === 'ordered' ? 'And what no one ordered' : 'What the kitchens want', () => setMode(m.mode === 'ordered' ? 'ready' : 'ordered'), { hook: 'pick-mode' }) : null,
      door('plus', 'Record another harvest', 'For another day, or with culls', () => root.LRFHarvestForm.open(), { hook: 'pick-form' }), m.stops.length > 1 ? door('field', 'The order I walk', 'Garden after garden', walk, { hook: 'pick-walk' }) : null, door('print', 'Print', 'The picking sheet', print, { hook: 'pick-print' }));
    box.querySelector('select')?.addEventListener('change', shut);
    showBox(box);
  }
  function showBox(box) {
    box.classList.add('np-hv-window');
    box.addEventListener('close', () => box.remove(), { once: true });
    document.body.append(box);
    box.showModal();
  }

  // ── the order the gardens are walked in ──
  /** The gardens as they are pressed get their number; those not pressed come after, as they stand now. */
  function walk() {
    const gardens = root.LRFPlanShape.harvestOrder(App.state.plan).map(id => App.state.engine.plan.gardens.find(g => g.id === id)).filter(g => g && g.active !== false && App.shows().garden(g));
    let mine = [];
    const shut = () => box.close(), list = h('div.np-hv-walk'), save = P.key('Save this order', () => {
      if (App.setHarvestOrder([...mine, ...gardens.map(g => g.id).filter(id => !mine.includes(id))])) toast('The order you walk is saved', { label: 'Undo', run: App.undo });
      shut();
      draw();
    }, { look: 'go', shut: true });
    const show = () => {
      list.replaceChildren(...gardens.map((g, i) => {
        const at = mine.indexOf(g.id);
        return h('button', { type: 'button', 'aria-pressed': String(at >= 0), onclick: () => {
          mine = at >= 0 ? mine.slice(0, at) : [...mine, g.id];
          show();
          list.children[i].focus();
        } }, pin(at >= 0 ? at + 1 : '', at >= 0 ? 'done' : ''), g.name);
      }));
      save.disabled = !mine.length;
    };
    const box = P.sheet('The order you walk', { note: h('small', 'Press the gardens in the order you pick them'), close: shut, hook: 'pick-walk-window' }, list, h('footer', save));
    show();
    showBox(box);
  }

  // ── on paper ──
  const print = () => root.LRFPrint.open('pick', { day: m.day, form: m.mode });

  // ── drawing ──
  let drawing = false;   // the box takes the focus back, and the grower did not press it
  function draw() {
    if (!here()) return;
    const host = $('pickWrap'), held = document.activeElement, hold = host.contains(held) ? held.id ? `#${held.id}` : held.dataset.line ? `[data-line="${root.CSS.escape(held.dataset.line)}"]` : held.dataset.bed ? `[data-bed="${root.CSS.escape(held.dataset.bed)}"]` : '' : '', scroll = host.querySelector('.np-hv-scroll, .np-hv-list'), top = scroll ? scroll.scrollTop : 0, was = host.dataset.screen;
    read();
    const els = phone() ? small() : wide();
    host.dataset.screen = phone() ? ui.screen : '';
    add(clear(host), els);
    const now = host.querySelector('.np-hv-scroll, .np-hv-list');
    if (now && was === host.dataset.screen) now.scrollTop = top;
    const to = hold && host.querySelector(hold);
    if (!to) return;
    drawing = !!ui.typed;   // an amount half written is gone on with, never marked to be written over
    to.focus({ preventScroll: true });
    drawing = false;
  }
  function init() {
    App.on('view', () => {
      if (!here()) return;
      ui.screen = 'list';
      draw();
      if (Date.now() - book.read > LATE || Orders.bookIsOld(App)) readOrders();
    });
    for (const what of ['plan', 'phone']) App.on(what, draw);
    for (const name of ['online', 'offline']) root.addEventListener(name, draw);
    App.on('sync', () => {
      if (!here()) return;
      if (Orders.bookIsOld(App)) readOrders();
      else if (m && !!Orders.lastBook(App) !== !!m.view) draw();
    });
    // the hours of a spray end while the sheet is open: its beds are open again from that minute
    root.setInterval(() => {
      if (here() && !document.hidden && m && m.left.some(x => x.waits && x.waits.words !== waitsOf(x, m.day)?.words)) draw();
    }, 60000);
    for (const [on, name] of [[document, 'visibilitychange'], [root, 'focus']]) on.addEventListener(name, dayTurned);
    let soon = 0;
    root.addEventListener('resize', () => {
      clearTimeout(soon);
      soon = setTimeout(draw, 120);
    });
  }
  /** Which of a word's pages it opens. Field: Water, since what the crops need this week comes before the look of the ground. Harvest: the sheet while something is left to pick, else Orders while a crate is to be packed or sent today and the sheet again where neither waits. */
  function opensOn(pages) {
    if (pages.includes('fields') && pages.includes('water')) return 'water';
    if (!pages.includes('pick') || !App.state.ready) return pages[0];
    return !App.crew && pages.includes('orders') && !read().left.length && Orders.today() ? 'orders' : 'pick';
  }
  root.LRFDrawer.during('pick', () => ui.screen === 'crop' && !!m?.at);
  root.LRFHarvestPage = { init, draw, opensOn, setDay, print, sheetOf, deliveries, where: x => (x.garden === null ? where(x) : `${nameOfGarden(x.garden)} ${H.numbers(x.plantings.map(p => p.bed))}`.trim()), freshOrders, line: () => (m ? m.at : null),
    toPick, goTo, write: (x, n, date) => {
      const got = write(x, n, undefined, date);
      if (got) toCloud();
      return got;
    }, unwrite, stands };
})(window);
