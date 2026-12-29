/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* The grower's side of the crew's phones (#482): what each phone is sent. js/crewcopy.js says what of the plan may go, js/sync.js sends it.
 *
 * What is to be picked comes from the restaurants' orders, which are in the order book and not in the plan. The book is read again whenever a
 * copy is to go, and while it can't be read none goes: the phones keep the amounts they have, and are not told that nothing was ordered.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, F = root.LRFForecast, Week = root.LRFWeek, Copy = root.LRFCrewCopy;
  const orders = () => (root.LRFOrders && root.LRFOrders.enabled(App) ? root.LRFOrders : null);

  async function ready() {
    const Orders = orders();
    if (!Orders) return;
    try {
      await Orders.readBook(App, F);
    } catch (_) {
      throw Error('The restaurants’ orders could not be read, so the crew’s phones still show the plan as it was.');
    }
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
  let read = null;
  /** What the walk asks in each house today, or null where the farm has no walk. Worked again when the plan or the hour is another: the meters it goes by are read all day. */
  function asks() {
    if (!App.feature('water')) return null;
    const plan = App.state.plan, day = App.today(), hour = Math.floor(Date.now() / 3600000);
    if (!read || read.plan !== plan || read.day !== day || read.hour !== hour) read = { plan, day, hour, asks: { day, stops: root.LRFWalkView.asks(day) } };
    return read.asks;
  }
  /** What js/sync.js sends the crew, with the order book as it was last read. */
  function copies() {
    const Orders = orders(), book = Orders && Orders.lastBook(App);
    const list = book ? picks(Orders) : null, plan = App.state.plan, asked = asks();
    return {
      m: Copy.VERSION,
      key: hashed(JSON.stringify([list, asked])),
      texts: () => Object.fromEntries(Copy.KINDS.map(kind => [kind, JSON.stringify(Copy.make(plan, kind, list, asked))]))
    };
  }

  root.LRFCrew = { copies, ready };
})(self);
