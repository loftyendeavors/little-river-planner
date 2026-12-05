/* Inactive controller link. The service URL and read key stay in this browser, never in the plan. */
(function (root) {
  'use strict';
  const URL_KEY = 'lrf.controller.url', SECRET_KEY = 'lrf.controller.key', TRY_KEY = 'lrf.controller.try';
  const LAST_KEY = 'lrf.controller.lastRead';
  let last = null;
  const store = () => root.localStorage;
  function lastRead() {
    try { return last || store().getItem(LAST_KEY); } catch (_) { return last; }
  }
  function recordRead(stamp) {
    if (!stamp || Date.parse(lastRead()) >= Date.parse(stamp)) return;
    last = stamp;
    try { store().setItem(LAST_KEY, stamp); } catch (_) { /* this session still knows the read time */ }
    root.LRFApp.emit('controller-read');
  }
  function safeUrl(raw) {
    let url;
    try { url = new URL(String(raw || '').trim()); } catch (_) { throw Error('Enter the controller reader address.'); }
    if (url.protocol !== 'https:' && !(url.protocol === 'http:' && /^(localhost|127\.0\.0\.1)$/.test(url.hostname))) throw Error('The controller reader needs an HTTPS address.');
    url.pathname = url.pathname.replace(/\/$/, '') + '/v1/read'; url.search = ''; url.hash = '';
    return url.toString();
  }
  function configured() {
    try { return !!(store().getItem(URL_KEY) && store().getItem(SECRET_KEY)); } catch (_) { return false; }
  }
  function configure(url, key) {
    const address = safeUrl(url), secret = String(key || '').trim();
    if (secret.length < 24) throw Error('The controller read key is incomplete.');
    clear();
    store().setItem(URL_KEY, address); store().setItem(SECRET_KEY, secret); store().removeItem(TRY_KEY);
    return true;
  }
  function clear() {
    last = null;
    for (const key of [URL_KEY, SECRET_KEY, TRY_KEY, LAST_KEY]) { try { store().removeItem(key); } catch (_) { /* nothing was kept */ } }
  }
  async function read() {
    if (!configured()) return null;
    const url = new URL(store().getItem(URL_KEY));
    const reports = root.LRFApp.state.plan?.lrfNext?.waterFeed?.reports || {};
    // A restored plan or a failed save must be able to catch up from the runs it actually has.
    let since = '';
    for (const r of Object.values(reports)) if (r.providerId && r.at > since) since = r.at;
    if (since) url.searchParams.set('since', since);
    const response = await fetch(url, { method: 'GET', headers: { 'x-lrf-key': store().getItem(SECRET_KEY) }, cache: 'no-store', signal: AbortSignal.timeout(16000) });
    let body = null;
    try { body = await response.json(); } catch (_) { /* said below */ }
    if (!response.ok) throw Error(body?.error || 'The controller reader did not answer.');
    return body;
  }
  async function pull() {
    const payload = await read();
    return payload ? root.LRFApp.importControllerRead(payload) : { ok: false, inactive: true };
  }
  async function daily() {
    if (!configured()) return { ok: false, inactive: true };
    const day = new Date().toISOString().slice(0, 10);
    try { if (store().getItem(TRY_KEY) === day) return { ok: true, already: true }; }
    catch (_) { /* a private browser may try again */ }
    try {
      const result = await pull();
      if (result?.ok) try { store().setItem(TRY_KEY, day); } catch (_) { /* a private browser may read again */ }
      return result;
    } catch (error) { return { ok: false, why: error.message }; }
  }
  root.LRFController = { configure, clear, configured, read, pull, daily, lastRead, recordRead };
})(window);
