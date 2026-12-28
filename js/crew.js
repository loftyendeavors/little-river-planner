/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* The grower's side of the crew's phones (#482): what each phone is sent. js/crewcopy.js says what of the plan may go, js/sync.js sends it.
 *
 * What is to be picked comes from the restaurants' orders, which are in the order book and not in the plan. The book is read again once
 * the plan in the cloud is another, as the harvest page does, and never while js/sync.js is at work: it asks the cloud how the plan stands.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, F = root.LRFForecast, Week = root.LRFWeek, Copy = root.LRFCrewCopy;
  const read = { on: false, tried: '' };   // tried: the plan's stamp in the cloud the book was last asked for with
  const orders = () => (root.LRFOrders && root.LRFOrders.enabled(App) ? root.LRFOrders : null);

  function readBook() {
    const Orders = orders();
    if (!Orders || read.on || !Orders.bookIsOld(App)) return;
    const stamp = App.sync().chefBase();
    if (read.tried === stamp) return;   // refused for this very plan: asked again with the next
    read.on = true;
    read.tried = stamp;
    const over = () => {
      read.on = false;
    };
    Orders.readBook(App, F).then(over, over);
  }

  const hashed = text => {
    let x = 2166136261;
    for (let i = 0; i < text.length; i += 1) x = Math.imul(x ^ text.charCodeAt(i), 16777619);
    return (x >>> 0).toString(36);
  };
  let last = null;   // worked again only when the book, the plan or the day is another: it is asked for at every look at the cloud
  /** How much of each crop goes out on a day, from this week on and of an earlier day that has not left the farm: never for whom. */
  function picks(Orders) {
    const view = Orders.lastBook(App), plan = App.state.plan, today = App.today();
    if (last && last.view === view && last.plan === plan && last.today === today) return last.picks;
    const from = Week.monday(today);
    const days = Orders.deliveryDays(view).filter(d => d.day >= from || d.sent !== d.orders.length);
    const list = days.map(d => ({ day: d.day, crops: [...Orders.wanted(view, d.day, { app: App, F })].map(([key, x]) => ({ key, name: x.name, unit: x.unit, total: x.total, need: x.need })) }));
    last = { view, plan, today, picks: list.filter(d => d.crops.length) };
    return last.picks;
  }
  /** What js/sync.js sends the crew, or null while the order book has not been asked for once: sent without it, a sheet would show nothing ordered. */
  function copies() {
    const Orders = orders(), book = Orders && Orders.lastBook(App);
    if (Orders && !book && (read.on || !read.tried)) return null;
    const list = book ? picks(Orders) : null, plan = App.state.plan;
    return {
      m: Copy.VERSION,
      key: hashed(JSON.stringify(list)),
      texts: () => Object.fromEntries(Copy.KINDS.map(kind => [kind, JSON.stringify(Copy.make(plan, kind, list))]))
    };
  }

  App.on('sync', () => {
    const now = App.syncInfo();
    if (now.crew && now.status === 'in-step' && !now.busy) readBook();
  });

  root.LRFCrew = { copies };
})(self);
