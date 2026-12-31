/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Irrigation controllers (Hunter Hydrawise), as the plan sync service gives them (worker/lrf-plan-sync.js, /hw): which planner
 * zone a station is, what a station is doing, and a run the controller made written as a report of a watering. No screen.
 * A controller's run is evidence like any other: it joins a watering the grower already recorded for that zone at that time,
 * or stands as a watering of its own, and it draws no figure the grower did not record or the zone's own flow does not give. */
(function (root, factory) {
  const node = typeof module === 'object' && module.exports;
  const api = factory(node ? require('./waterfeed.js') : root.LRFWaterFeed, node ? require('./equipment.js') : root.LRFEquipment);
  if (node) module.exports = api; else root.LRFHydrawise = api;
})(typeof self !== 'undefined' ? self : this, function (W, E) {
  'use strict';
  const same = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();
  /** The planner zone a station is: the one that names this controller and this station number. */
  const zonesOf = (zones, controllerName, station) => zones.filter(z => z.controller && same(z.controller, controllerName) && z.station === station);
  /** The one zone a station is. Where two zones name it (two devices each linked it before they met) it is neither, until the grower chooses. */
  const zoneOf = (zones, controllerName, station) => { const all = zonesOf(zones, controllerName, station); return all.length === 1 ? all[0] : null; };
  const STALE_SECONDS = 600;   // a clock is heard every few minutes: ten with no word is offline
  /** A clock the service calls offline, one not heard from for ten minutes, or one that never answered. */
  const isOffline = (status, c) => Boolean(c.offline === true || c.online === false || c.offlineSince
    || (status.now && Number(c.at) > 0 && status.now - Number(c.at) > STALE_SECONDS) || (!Number(c.at) && !(c.zones || []).length));
  /** The changes a clock has not taken yet. */
  const waitingFor = (status, c) => (Array.isArray(c.waiting) ? c.waiting
    : (Array.isArray(status.waiting) ? status.waiting : []).filter(w => String(w.controller) === String(c.id) || same(w.controllerName, c.name)));
  /** The clocks that are offline: [{ name, since, waiting }], since in ms (null where it was never heard), waiting how many changes it has not taken. */
  const offline = status => ((status && status.controllers) || []).filter(c => isOffline(status, c))
    .map(c => ({ name: c.name, since: Number(c.offlineSince || c.at) * 1000 || null, waiting: waitingFor(status, c).length }));
  /** Is a station of a part of the farm that is left out: planner zones name it, and none of them shows? shown(zone): does it? */
  function leftOut(zones, controllerName, station, shown) {
    const named = zonesOf(zones, controllerName, station);
    return named.length > 0 && !named.some(shown);
  }
  /**
   * What the clocks' pages list of a status while a part of the farm is left out: each clock without that part's stations and the changes
   * waiting for them, and no clock that has nothing else. A station no zone names stays. leftOut: how many stations of the clock are not
   * listed; a command to the whole clock still reaches them. The status itself is what commands and settling go by.
   */
  function seen(status, zones, shown) {
    if (!status || !Array.isArray(status.controllers) || zones.every(shown)) return status;
    const controllers = status.controllers.flatMap(c => {
      const read = c.zones || [], out = relay => leftOut(zones, c.name, relay, shown), kept = read.filter(s => !out(s.relay)), named = zones.filter(z => same(z.controller, c.name));
      if (read.length ? !kept.length : named.length && !named.some(shown)) return [];
      const relayOf = w => read.find(s => String(s.id) === String(w.zone))?.relay ?? Number(w.relay);
      return [{ ...c, zones: kept, leftOut: read.length - kept.length, waiting: waitingFor(status, c).filter(w => !out(relayOf(w))) }];
    });
    return { ...status, controllers };
  }
  /** The runs that are not of a station left out. */
  const seenRuns = (runs, zones, shown) => (runs || []).filter(r => !r || !leftOut(zones, r.cn, r.relay, shown));
  /** What to say beside a key for the whole clock, which reaches the stations left out of its list too. '' where it lists them all. */
  const alsoReaches = n => (n > 0 ? `This clock also runs ${n} ${n === 1 ? 'zone' : 'zones'} of a part you left out. Stop, Suspend and Resume for the whole clock reach ${n === 1 ? 'it' : 'them'} too.` : '');
  /** Every station of every controller with the planner zone it is, if any: [{ controller, station, zone }]. */
  function stations(status, zones) {
    return ((status && status.controllers) || []).flatMap(c => (c.zones || []).map(s => ({ controller: c, station: s, zone: zoneOf(zones, c.name, s.relay), clash: (all => (all.length > 1 ? all : null))(zonesOf(zones, c.name, s.relay)) })));
  }
  /** The station a planner zone is, as last read: { controller, station } or null. zones: every zone, to tell a station two of them name. */
  function stationOf(status, zone, zones) {
    if (!zone || !zone.controller) return null;
    if (zones && zonesOf(zones, zone.controller, zone.station).length > 1) return null;   // a station two zones name works neither, until one is chosen
    for (const c of (status && status.controllers) || []) if (same(c.name, zone.controller)) { const s = (c.zones || []).find(x => x.relay === zone.station); if (s) return { controller: c, station: s }; }
    return null;
  }
  /** Minutes from seconds, to the tenth: what a run's length is recorded as. */
  const minutes = seconds => Math.round(seconds / 6) / 10;
  const WHO = { planner: 'started from the planner', schedule: 'scheduled run', controller: 'started at the controller' };
  /**
   * A controller's run as a report of a watering of its zone. Its id is the run's own with the id of the act that added it (addId), and its job is the run's zone
   * and start. So two devices that add the same run hold two reports of one watering, counted once; and a device that takes its
   * own back voids its own report alone, never the one another device added and kept. flow: the flow stored on it where its garden has a drip tape, and feed: what its
   * Dosatron gave it (js/gardenwater.js clockRun works out both, as for a run typed by hand).
   */
  function report(zone, run, flow, addId, feed = null) {
    const at = new Date(run.start).toISOString(), ended = new Date(Date.parse(at) + run.seconds * 1000).toISOString();
    const short = run.planned > 0 && run.seconds < run.planned - 30;
    const r = W.run(zone, { id: 'hw:' + run.id + ':' + addId, at, entered: ended, elapsed: minutes(run.seconds), planned: run.planned > 0 ? minutes(run.planned) : '', meter: '', status: short ? 'Interrupted' : 'Completed', source: 'Controller record' });
    Object.assign(r, E.station(zone.controller, zone.station));
    // its job is the run's zone and start marked as the controller's: the same on every device, and never the job of a watering
    // typed for that zone at that minute, so taking back a typed watering (cancelled[job]) never hides the controller's run
    r.job = JSON.stringify([zone.id, at, 'hw']);
    r.reference = 'Hydrawise · ' + (WHO[run.by] || WHO.controller);
    if (flow) r.flow = flow;
    if (feed) r.feed = feed;
    return r;   // its job is its zone and its start, the same on every device; the watering it joins is worked out when runs are grouped (W.groups)
  }
  /**
   * The controller's runs sorted by what can be done with them: ready (its station is a planner zone and the plan has no report
   * of it), unlinked (its station is no planner zone yet), unseen (started from the planner and never seen running: not offered
   * as water applied). A run already in the plan, taken back or not, is in none.
   */
  const has = (book, run) => Object.keys(book.reports || {}).some(id => id.startsWith('hw:' + run.id + ':'));
  function pending(book, zones, runs) {
    const out = { ready: [], unlinked: [], unseen: [] };
    for (const run of runs || []) {
      if (!run || !run.id || !(run.seconds > 0) || !Number.isFinite(Date.parse(run.start))) continue;
      if (has(book, run)) continue;
      const zone = zoneOf(zones, run.cn, run.relay);
      if (run.confirmed === false) out.unseen.push({ run, zone });
      else if (zone) out.ready.push({ run, zone });
      else out.unlinked.push({ run, zone: null });
    }
    for (const list of Object.values(out)) list.sort((a, b) => a.run.start.localeCompare(b.run.start));
    return out;
  }
  /** The book with the ready runs added, one report each; prep(zone, at) gives { zone, flow, feed }: the zone with its rated flow
   *  worked out, the flow to store on the run where its garden has a drip tape, and what the water carried (js/gardenwater.js clockRun).
   *  undo: the same book with those reports taken back and nothing else touched, so that Undo can never take a watering the
   *  grower typed, joined by a run or not. */
  function add(book, ready, prep, addId = Math.random().toString(36).slice(2, 10)) {
    let next = book;
    const added = [];
    for (const { run, zone } of ready) {
      const made = prep ? prep(zone, new Date(run.start).toISOString()) : { zone, flow: null };
      const r = report(made.zone, run, made.flow, addId, made.feed);
      next = W.put(next, 'reports', r); added.push(r);
    }
    return { book: next, added, undo: { ...next, voids: { ...next.voids, ...Object.fromEntries(added.map(r => [r.id, true])) } } };
  }
  /** What a station is doing, in a word and a detail: { word: 'Running' | 'Next' | 'Idle', seconds, at }. */
  function state(station) {
    if (station.running) return { word: 'Running', seconds: station.left || 0, at: null };
    if (station.next) return { word: 'Next', seconds: station.run || 0, at: new Date(station.next * 1000) };
    return { word: 'Idle', seconds: 0, at: null };
  }
  /** What a command asks of the service: checked here so that a sheet can say what is wrong before anything is sent. */
  function command(action, controller, station, amount, now = Date.now()) {
    const body = { action, controller: controller.id };
    if (station) body.zone = station.id;
    if (action === 'run') {
      const m = Number(amount);
      if (!Number.isFinite(m) || m < 1 || m > 240) throw Error('Enter the minutes to run, from 1 to 240.');
      body.seconds = Math.round(m * 60);
    }
    if (action === 'suspend' || action === 'suspendall') {
      const days = Number(amount);
      if (!Number.isInteger(days) || days < 1 || days > 365) throw Error('Enter the days to suspend, from 1 to 365.');
      body.until = Math.floor(now / 1000) + days * 86400;
    }
    return body;
  }
  return { isOffline, waitingFor, offline, zoneOf, zonesOf, leftOut, seen, seenRuns, alsoReaches, stations, stationOf, report, pending, add, state, command, minutes };
});
