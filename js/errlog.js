/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Little River Farm Planner — tells the farm's error service when the planner's own code fails (worker/lrf-errors.js).
 *
 * What is sent: the build, the page's name, the kind of fault, where in the code it happened, and the kind of browser. The fault's
 * own words are never sent, since they can hold a garden's or a variety's name; the place in the code says as much to whoever
 * mends it. Nothing is sent from a practice copy, a copy on a computer, or the checks: only from the planner's own addresses.
 * It stands second on the page, after js/putaway.js, which has to shut a practice copy before anything else runs.
 */
(function (root) {
  'use strict';
  const SERVICE = 'https://lrf-errors.thelittleriverfarmcapecod.workers.dev/';
  const HOMES = ['https://loftyendeavors.github.io/little-river-planner/', 'https://planner.farmerjosh.com/'];
  const HOME = HOMES.find(home => root.location && root.location.href.startsWith(home));
  const KINDS = ['AggregateError', 'DataError', 'EvalError', 'InvalidStateError', 'NotFoundError', 'QuotaExceededError', 'RangeError', 'ReferenceError', 'SecurityError', 'SyntaxError', 'TypeError', 'URIError'];
  const MOST = 10;    // different faults told of from one opening of the page
  const DEEP = 6;     // steps of the way to the fault

  /** The places in the planner's own files, nearest first: "js/map.js:120:14". A browser extension's or another site's are left out. */
  const places = (stack, home) => String(stack || '').split('\n').map(line => {
    const at = line.indexOf(home);
    if (at < 0) return null;
    const found = /^(js\/[a-z0-9_-]+\.js)(?:\?[^:\s]*)?:(\d{1,7}):(\d{1,8})/i.exec(line.slice(at + home.length));
    return found && `${found[1]}:${found[2]}:${found[3]}`;
  }).filter(Boolean).slice(0, DEEP);

  const kindOf = error => (error && KINDS.includes(error.name) ? error.name : 'Error');

  /** Which browser, as one short word and its main version: the least that tells a Safari fault from a Chrome one. */
  function browserOf(agent) {
    const [, name, version] = /(Edg|Firefox|FxiOS|CriOS)\/(\d+)/.exec(agent) || /(Chrome)\/(\d+)/.exec(agent) || /(Version)\/(\d+).*Safari/.exec(agent)
      || /(iPhone|iPad); CPU (?:iPhone )?OS (\d+)/.exec(agent) || [];   // opened from the home screen, Safari leaves its own name out
    const named = { Edg: 'edge', FxiOS: 'firefox-ios', CriOS: 'chrome-ios', Version: 'safari' };
    return name ? `${named[name] || name.toLowerCase()} ${version}` : 'other';
  }

  /** What is sent for an event, or null when the fault is not the planner's own. */
  function report(event, { home, build, page, agent }) {
    const base = { build: String(build || '?'), page: String(page || 'start'), browser: browserOf(String(agent || '')) };
    const script = event.type === 'error' && event.target && event.target.tagName === 'SCRIPT' ? String(event.target.getAttribute('src') || '') : '';
    if (script) return /^js\/[a-z0-9_-]+\.js$/i.test(script) ? { ...base, kind: 'NotLoaded', at: [`${script}:0:0`] } : null;
    const error = event.type === 'unhandledrejection' ? event.reason : event.error;
    // a file that can't be read as code, and a thrown word, have no way of their own: then the event says where
    const own = places(error && error.stack, home), at = own.length ? own : places(event.filename && `${event.filename}:${event.lineno}:${event.colno}`, home);
    return at.length ? { ...base, kind: kindOf(error), at } : null;
  }

  let hear = () => {};

  function watch() {
    const told = new Set(), unsent = [];
    // Plain text and no answer read: the browser asks no leave first, and a service that is down is never noticed. The planner's
    // own address, and no more of it, goes along: without it Safari and Firefox name no sender, and the service refuses them.
    // With no signal in the field, it waits until there is one.
    const send = found => fetch(SERVICE, { method: 'POST', mode: 'no-cors', keepalive: true, credentials: 'omit', referrerPolicy: 'strict-origin', body: JSON.stringify(found) }).catch(() => unsent.push(found));
    hear = event => {
      try {
        if (told.size >= MOST) return;
        const state = root.LRFApp && root.LRFApp.state;
        const found = report(event, { home: HOME, build: root.LRFBuilt && root.LRFBuilt.label, page: state && state.view, agent: navigator.userAgent });
        if (!found) return;
        const key = found.kind + found.at[0];
        if (told.has(key)) return;
        told.add(key);
        send(found);
      } catch { /* telling of a fault must never make another */ }
    };
    root.addEventListener('error', hear, true);
    root.addEventListener('unhandledrejection', hear);
    root.addEventListener('online', () => unsent.splice(0).forEach(send));
  }

  /** Tells of a fault that the page has caught, which no listener hears. */
  const tell = error => hear({ type: 'caught', error });

  root.LRFErrLog = Object.freeze({ report, places, browserOf, tell, KINDS });
  // told by the address, so that a practice copy that fails while it opens is as silent as one that is open
  const practice = root.location && new URLSearchParams(root.location.search).has('practice');
  if (HOME && !practice) watch();
})(window);
