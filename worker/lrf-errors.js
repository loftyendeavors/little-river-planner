/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
// The planner's faults, told by the page itself (js/errlog.js) and kept one row a fault a build in the D1 database FAULTS.
// Only the few short fields below are taken, each held to its own form, so nothing of a plan and no free text can be kept.
// The caller's address is never read or stored. There is no way to read the faults from here: the evening walk reads the
// database through the farm's Cloudflare account (worker/README.md).
const PLANNERS = ['https://loftyendeavors.github.io', 'https://planner.farmerjosh.com'];
const LONGEST = 2000;       // bytes of one report
const MOST_ROWS = 5000;     // rows left by the daily clearing; past it those not seen for the longest go
const KEEP_DAYS = 90;

// Anyone can call this address, so each field is a number or one of a few known words: a stranger can count here, and not write.
const FORM = {
  build: /^(\?|\d{1,4}(\.\d{1,5}){1,2})$/,
  browser: /^(other|(chrome|chrome-ios|edge|firefox|firefox-ios|safari|iphone|ipad) \d{1,4})$/,
  kind: /^(Error|NotLoaded|AggregateError|DataError|EvalError|InvalidStateError|NotFoundError|QuotaExceededError|RangeError|ReferenceError|SecurityError|SyntaxError|TypeError|URIError)$/,
};
const PAGES = new Set('start map timeline succession sowings sow pick orders seeds trays crops assume fields harvest kitchens water equipment climate pests plan farm towers crates short autopilot'.split(' '));
const PLACE = /^js\/pack-[0-9a-f]{6}\.js:\d{1,7}:\d{1,8}$/;   // the site is put up packed (tools/pack.cjs)

/** The report as it is kept, or null when any part of it is not of its form. */
export function read(text) {
  let said;
  try {
    said = JSON.parse(text);
  } catch {
    return null;
  }
  if (!said || typeof said !== 'object' || !Array.isArray(said.at) || !said.at.length || said.at.length > 6) return null;
  if (!said.at.every(place => typeof place === 'string' && PLACE.test(place))) return null;
  for (const [name, form] of Object.entries(FORM)) if (typeof said[name] !== 'string' || !form.test(said[name])) return null;
  return { build: said.build, page: PAGES.has(said.page) ? said.page : 'other', browser: said.browser, kind: said.kind, at: said.at.join(' ') };
}

const old = () => new Date(Date.now() - KEEP_DAYS * 864e5).toISOString();
const nothing = status => new Response(null, { status, headers: { 'cache-control': 'no-store' } });

export default {
  async fetch(request, env) {
    if (request.method !== 'POST') return nothing(405);
    if (!PLANNERS.includes(request.headers.get('origin'))) return nothing(403);
    if (Number(request.headers.get('content-length')) > LONGEST) return nothing(413);
    if (env.PACE && !(await env.PACE.limit({ key: 'all' })).success) return nothing(429);
    const text = await request.text();
    if (text.length > LONGEST) return nothing(413);
    const fault = read(text);
    if (!fault) return nothing(400);
    const now = new Date().toISOString();
    const known = await env.FAULTS.prepare('UPDATE faults SET times = times + 1, last = ?1, page = ?2, browser = ?3 WHERE build = ?4 AND kind = ?5 AND at = ?6')
      .bind(now, fault.page, fault.browser, fault.build, fault.kind, fault.at).run();
    if (known.meta.changes) return nothing(204);
    await env.FAULTS.prepare(`INSERT INTO faults (build, kind, at, page, browser, first, last, times) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?6, 1)
      ON CONFLICT (build, kind, at) DO UPDATE SET times = times + 1, last = excluded.last`)
      .bind(fault.build, fault.kind, fault.at, fault.page, fault.browser, now).run();
    return nothing(204);
  },
  /** Once a day, after the evening walk has read them: what has not been seen for 90 days goes, as privacy.html says, and what is past
   *  the most that is kept. Not at each report: that would read the whole table each time, and let a flood push the day's faults out. */
  async scheduled(event, env) {
    await env.FAULTS.prepare('DELETE FROM faults WHERE last < ?1').bind(old()).run();
    await env.FAULTS.prepare('DELETE FROM faults WHERE rowid IN (SELECT rowid FROM faults ORDER BY last DESC LIMIT -1 OFFSET ?1)').bind(MOST_ROWS).run();
  },
};
