/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* The page of the next seven days' jobs, which the widget on the grower's own iPhone reads (docs/design/iphone-widget/round-2). js/sync.js sends it, where the grower has turned it on.
 *
 *   LRFFarmDay.make({ made, days }) -> { v, made, days: [{ day, out?, jobs: [{ name, n, unit, place, state, since?, due?, crop?, by?, inside? }] }] }
 *       made    when it was written, an ISO time
 *       days    today and the six days after it. n: the amount as Today says it. state: 'todo', 'late' (since: the day it was due) or 'done'.
 *               due: on a job to do that stays on the list until it is done, the last day before it is late, or '' where it is never late. A pick has none: it goes with its day
 *               crop: which it is of, where its name says a variety. by: the hour it has to be ready, 'HH:MM', where the planner knows one.
 *               inside: whether it is under a roof, where that is known
 *       out     the hour the first delivery still to go is due that day, 'HH:MM'. Never whose, or how many there are
 *   LRFFarmDay.read()     -> that page of the plan open here (in the planner only)
 *   LRFFarmDay.ready()    the kitchens' orders are read again, which are in the order book and not in the plan. Refused where they can't be: no page goes then
 *   LRFFarmDay.key()      what a page says that does not come from the plan, as a few letters: the orders as last read, the day and the hour
 *   LRFFarmDay.page()     read(), as the text that is sent
 *   LRFFarmDay.VERSION    one more whenever a page leaves out something the one before it held: the service keeps no older planner's over it
 *
 * What a page holds is named in make() and nowhere else, so whatever else a job carries stays on the farm. Never on it: a price, an order or whose it
 * is, a kitchen still to be told of a failed crop, a supplier, the seed on hand, a note, who did a job, a delivery but for the hour of the day's first, a lab result, and how a house or a clock is set.
 *
 * The jobs, their amounts and their places come from the functions Today and the harvest sheet draw them with, so the page can't say another thing. Only where a job at the
 * bench is differs: it is done in the nursery, and Today names the beds its plants go to.
 */
(function (root, factory) {
  const node = typeof module === 'object' && module.exports;
  const api = factory(node ? {} : root);
  if (node) module.exports = api;
  else root.LRFFarmDay = api;
})(typeof self !== 'undefined' ? self : this, function (root) {
  'use strict';
  const VERSION = 1, DAYS = 7, STATES = ['todo', 'late', 'done'];
  const MOST = { name: 120, n: 20, unit: 30, place: 400, crop: 60 };   // letters, as the service takes them (worker/lrf-plan-sync.js FARMDAY)
  const DAY = /^\d{4}-\d\d-\d\d$/, HOUR = /^([01]\d|2[0-3]):[0-5]\d$/;

  /** One line of plain words. What is longer than the page takes is cut, and shows that it is. */
  function words(value, most) {
    const text = String(value ?? '').replace(/[\p{C}\p{Z}]+/gu, ' ').trim();
    return text.length <= most ? text : `${text.slice(0, most - 1).replace(/[\uD800-\uDBFF]$/, '')}…`;
  }
  function make({ made, days }) {
    if (days.length !== DAYS || !days.every(d => DAY.test(d.day))) throw Error('A page of jobs is of seven days.');
    return { v: VERSION, made, days: days.map(d => ({ day: d.day, ...(HOUR.test(d.out) ? { out: d.out } : {}), jobs: d.jobs.map(job => {
      if (!STATES.includes(job.state) || (job.state === 'late' && !DAY.test(job.since))) throw Error('A job is to do, late since a day, or done.');
      return { name: words(job.name, MOST.name), n: words(job.n, MOST.n), unit: words(job.unit, MOST.unit), place: words(job.place, MOST.place), state: job.state, ...(job.state === 'late' ? { since: job.since } : {}), ...(job.state === 'todo' && (job.due === '' || DAY.test(job.due)) ? { due: job.due } : {}),
        ...(job.crop ? { crop: words(job.crop, MOST.crop) } : {}), ...(HOUR.test(job.by) ? { by: job.by } : {}), ...(typeof job.inside === 'boolean' ? { inside: job.inside } : {}) };
    }) })) };
  }

  // ── from the plan open here ──
  const cap = text => text.charAt(0).toUpperCase() + text.slice(1);
  /** Whether a job in these gardens is under a roof: false as soon as one of them is open ground, and nothing where it isn't known. */
  function roofed(ids) {
    const eng = root.LRFApp.state.engine, gardens = ids.map(id => eng.plan.gardens.find(g => g.id === id)).filter(Boolean), kind = g => (g.growingEnvironment?.v === 1 ? g.growingEnvironment.kind : g.type);
    return gardens.some(g => eng.openGround(g)) ? false : gardens.length && gardens.every(g => ['greenhouse', 'tunnel', 'heated', 'unheated'].includes(kind(g))) ? true : undefined;
  }
  /** A place with the hours to keep out of it. Where the two are longer than the page takes, it is the place that is cut, never the hours. */
  const kept = (place, out) => (out ? [words(place, Math.max(1, MOST.place - out.length - 2)), out].filter(Boolean).join(', ') : place);
  /**
   * A job of a planting, as its line on Today says it, with the hours to keep out of its beds, which Today says over its list. A job at the bench is at
   * the nursery: its line names the beds its plants go to weeks later. A live tray's names the kitchen it is grown for, which stays on the farm.
   */
  function planted(t, state, day) {
    const { LRFToday: Today, LRFSowView: Sow, LRFPestSay: Say } = root, [n, unit] = Today.amountOf(t), field = t.half === 'field', beds = field ? Sow.desk.members(t).map(m => m.r.b).filter(Boolean) : [];
    const out = state === 'done' || !field ? '' : Say.keepOut(beds, day);
    return { name: Today.nameOf(t), n, unit, place: t.id === 'live' ? 'Live trays' : field ? kept(Today.placeOf(t), out) : root.LRFApp.nurseryWord('Nursery'), state, since: t.due, due: t.due, crop: root.LRFTrays.short(t.line.crop.name), inside: field ? roofed(beds.map(b => b.gardenId)) : t.id !== 'harden' };
  }
  /**
   * What a job of a house or a field is called away from the farm: what Today calls it, a job somebody typed in their own words. Two kinds say how a house
   * or a clock is to be set, which stays on the farm: those of the greenhouse season, and of a walk whatever isn't work with the hands (its key says which).
   */
  const WORK = /^(work|move|sign|find|set|soil|roots|sample|name):/;
  const called = t => (t.kind === 'season' || (t.from && !WORK.test(t.from.key)) ? 'Greenhouse job' : t.text);
  /** Such a job, with the hours to keep out of its bed, or of any bed of its garden where it names none. */
  function housed(t, day) {
    const { plan, engine: eng } = root.LRFApp.state, bed = t.bedId && eng.bedOf(t.bedId), id = bed ? bed.gardenId : t.gardenId, beds = bed ? [bed] : id ? [{ gardenId: id }, ...plan.beds.filter(b => b.gardenId === id)] : [];
    if (t.house) return { name: t.act, place: kept(eng.plan.gardens.find(g => g.id === t.gardenId).name, root.LRFPestSay.keepOut(beds, day)), state: 'todo', due: t.due, inside: true };   // what to do goes on the page, and not how the house's air was
    return { name: called(t), place: kept(t.place, t.done ? '' : root.LRFPestSay.keepOut(beds, day)), state: t.done ? 'done' : t.late ? 'late' : 'todo', since: t.due, due: t.due || '', inside: t.kind === 'season' ? true : roofed(id ? [id] : []) };
  }
  /** The hour of the first delivery of a day that has not left the farm: what is picked for that day has to be ready by then. A request still to be answered is no delivery. */
  const first = of => (of ? of.orders.filter(o => ['reserved', 'final'].includes(o.state) && o.time && !o.dispatchedAt).map(o => o.time.from).sort()[0] : undefined);
  /** What the kitchens have asked for on a day, as the harvest sheet has it: how much, and where it stands. Never who asked. */
  function picks(day, told) {
    const { LRFHarvestPage: Sheet, LRFForecast: F, LRFUI: UI } = root, of = told.days.find(d => d.day === day);
    if (!of) return [];
    const gone = of.sent === of.orders.length, by = first(of), eng = root.LRFApp.state.engine;
    return Sheet.sheetOf(day, told).ordered.filter(x => x.done || !gone).map(x => {
      const n = x.done ? x.have : x.need, shut = x.waits && x.waits.all;
      return { name: `Pick ${x.name}`, ...(shut ? {} : { n: UI.num(n, 3), unit: F.unitWord(n, x.unit, x.group) || 'each' }), place: kept(x.garden === null ? '' : Sheet.where(x), x.waits ? x.waits.paper.replace(/^Keep/, 'keep') : ''), state: x.done ? 'done' : 'todo', waits: !!shut,
        crop: root.LRFTrays.short(eng.crop(x.cropId)?.name || ''), by: x.done ? '' : by, inside: x.garden === null ? undefined : roofed([x.garden]) };
    });
  }
  function read() {
    const { LRFApp: App, LRFEngine: E, LRFSowView: Sow, LRFHarvestPage: Sheet, LRFPestSay: Say, LRFOrders: Orders } = root;
    const today = App.today(), told = Orders && Orders.enabled(App) ? Sheet.deliveries() : { view: null, days: [] };
    const days = Array.from({ length: DAYS }, (_, i) => {
      const day = E.d2s(E.addDays(E.s2d(today), i)), at = Sow.desk.on(day), cut = picks(day, told);
      const house = at.house.filter(t => !t.tells).map(t => housed(t, day));   // whom to tell of a failed crop is a customer's name
      const pests = i ? [] : Say.due().map(x => ({ name: x.name, n: x.amount[0] ? root.LRFUI.num(x.amount[0]) : '', unit: x.amount[0] ? x.amount[1] : '', place: [x.place, x.warn].filter(Boolean).join('. '), state: x.since ? 'late' : 'todo', since: x.since, due: x.id.startsWith('pest:order:') ? '' : x.until || day, inside: roofed(x.gardens || []) }));
      // what can't be begun yet, for a spray, never stands first
      const all = [...at.late.map(t => planted(t, 'late', day)), ...cut.filter(x => !x.waits), ...pests, ...at.own.map(t => planted(t, 'todo', day)), ...house, ...cut.filter(x => x.waits), ...at.done.map(t => planted(t, 'done', day))];
      const order = ['late', 'todo', 'done'];
      return { day, out: first(told.days.find(d => d.day === day)), jobs: all.map(x => ({ ...x, name: cap(x.name) })).sort((a, b) => order.indexOf(a.state) - order.indexOf(b.state)) };
    });
    return make({ made: new Date().toISOString(), days });
  }

  // ── for js/sync.js ──
  const orders = () => (root.LRFOrders && root.LRFOrders.enabled(root.LRFApp) ? root.LRFOrders : null);
  async function ready() {
    if (!orders()) return;
    try {
      await orders().readBook(root.LRFApp, root.LRFForecast);
    } catch (_) {
      throw Error('The restaurants’ orders could not be read, so your iPhone still shows the jobs as they were.');
    }
  }
  let last = { view: null, said: '' };   // the book is a new object each time it is read, and is put into letters once
  /** With the hour in it a page goes again each hour the planner is open, so its time says how long ago somebody could have changed the plan. */
  function key() {
    const view = orders() ? orders().lastBook(root.LRFApp) : null;
    if (last.view !== view) {
      const text = JSON.stringify(view && [view.stock, view.orders.map(o => [o.day, o.state, o.time, o.dispatchedAt, o.lines])]);
      let x = 2166136261;
      for (let i = 0; i < text.length; i += 1) x = Math.imul(x ^ text.charCodeAt(i), 16777619);
      last = { view, said: (x >>> 0).toString(36) };
    }
    return [VERSION, root.LRFApp.today(), Math.floor(Date.now() / 3600000), last.said].join(' ');
  }
  const page = () => JSON.stringify(read());

  return { VERSION, DAYS, make, read, ready, key, page };
});
