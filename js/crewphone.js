/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* A helper's own phone (#482): the link that lets it in, what it keeps, what it sends and what it fetches. No page attached.
 *
 *   LRFCrewPhone.link(page, { url, id, key, farm })   the address a helper opens: the planner's own, with their key after the #
 *   LRFCrewPhone.read(hash)          { url, id, key, farm } of such an address, or null
 *   LRFCrewPhone.create(host) -> phone
 *       host      { storage, kept, fetch, now(), today(), make(plan), say, changed(), told(what), forgotten() }
 *                 storage: the browser's own (localStorage); kept: a js/kept.js of this phone's; make and say: as js/crewtake.js takes them;
 *                 forgotten(): what this phone held of the farm has gone, and whatever the page keeps of it goes too
 *                 changed(): something on the page is another; told({ kind: 'held' | 'no', name, by, at }): a record that did not go in. held: somebody had done it, by: '' the grower
 *       phone.enter(link, sure)      'in', or 'waits' where another person's records are still to be sent from this phone (sure: let them go)
 *       phone.leave()                this is nobody's phone again: all it held goes, and what was not sent with it
 *       phone.open()                 what the phone kept is read; then phone.view() answers without a signal
 *       phone.look()                 one round with the service: the copy, what waits is sent, what the others recorded
 *       phone.view()                 { plan, picks, asks, at } as it stands with everyone's records on it, or null while no copy has come
 *       phone.record({ kind, day, job, of, data })   kept here at once and sent with the next look; its id
 *       phone.takeBack(id)           the same for one of the helper's own
 *       phone.picture(name)          { bytes, type } of the farm's 'map' photo or its crops' 'thumbs', or null where it can't be had now
 *       phone.photos()               { id: uri } of the finds in the records this phone holds
 *       phone.state()                { status, me, waiting, offline, said, stopped, left }
 *                 status: 'none' nobody's; 'in'; 'signin' the link has been replaced; 'off' taken off the crew
 *
 * This phone never holds the farm's plan or its passphrase. What it holds is the copy the grower's device made for it (js/crewcopy.js), the
 * records made since, and its own that are still to be sent. The records are worked on the copy by js/crewtake.js, as the grower's device
 * will work them on the plan, so the phone shows what the plan is about to say.
 *
 * A record is written to the phone's storage before anything is sent, and leaves it only once the service's own list has come back with it.
 */
(function (root, factory) {
  const node = typeof module === 'object' && module.exports;
  const api = factory(node ? require('./sync.js') : root.LRFSync, node ? require('./crewtake.js') : root.LRFCrewTake, node ? require('./week.js') : root.LRFWeek, node ? require('./forecast.js') : root.LRFForecast, node ? require('./crewwalk.js') : root.LRFCrewWalk);
  if (node) module.exports = api;
  else root.LRFCrewPhone = api;
})(typeof self !== 'undefined' ? self : this, function (Sync, Take, Week, Forecast, Walk) {
  'use strict';
  const HASH = '#crew=', ME = 'lrf-crew', OUT = 'lrf-crew-out';
  const BATCH = 60, MOST = 400 * 1024, WAIT = 30000;   // what the service takes at once, with room to spare; how long an answer is waited for
  const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
  const words = (v, most) => (typeof v === 'string' ? v.replace(/[\p{C}\p{Z}]+/gu, ' ').trim().slice(0, most) : '');

  // ── the link ──
  const b64 = text => btoa(String.fromCharCode(...new TextEncoder().encode(text))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const unb64 = text => new TextDecoder().decode(Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)));
  const link = (page, { url, id, key, farm }) => `${page}${HASH}${b64(JSON.stringify({ v: 1, u: url, i: id, k: key, n: words(farm, 40) }))}`;
  function read(hash) {
    if (!String(hash || '').startsWith(HASH)) return null;
    try {
      const got = JSON.parse(unb64(hash.slice(HASH.length)));
      const url = got.v === 1 ? Sync.address(got.u) : '';
      if (!url || !/^[a-z0-9]{8}$/.test(got.i) || !/^[A-Za-z0-9_-]{43}$/.test(got.k)) return null;
      return { url, id: got.i, key: got.k, farm: words(got.n, 40) };
    } catch (_) {
      return null;
    }
  }

  const problem = (kind, message) => Object.assign(new Error(message || kind), { kind });

  function create(host) {
    const { storage } = host;
    const stored = (key, none) => {
      try {
        return JSON.parse(storage.getItem(key)) || none;
      } catch (_) {
        return none;
      }
    };
    /** False where the browser would not write it: what is on the page then lasts only as long as the page. */
    const store = (key, value) => {
      try {
        if (value === null) storage.removeItem(key);
        else storage.setItem(key, JSON.stringify(value));
        return true;
      } catch (_) {
        return false;
      }
    };
    let me = stored(ME, null);     // { url, id, key, farm, name, kind, off, signin, left }
    let out = stored(OUT, []);     // the helper's own, in the order made: { id, kind, day, at, job, of, data, tried, seq }
    let copy = null;               // { etag, n, at, plan, picks, asks }
    let log = { seq: 0, records: [] };   // what the service's list held after the copy's own number, up to `seq`
    let offline = false;
    let said = '';
    let stopped = null;
    let busy = null;
    let again = false;
    let loose = false;   // the browser would not write the last of it down
    function keepOut() {
      loose = !store(OUT, out.length ? out : null);
      return !loose;
    }
    /** The list as it is stored: another tab of this browser may have added to it, or sent some. */
    function fresh() {
      if (!loose) out = stored(OUT, []);
    }
    /** What the farm has not had from this phone yet. A record it has answered is kept only until its own list says it too. */
    const unsent = () => out.filter(x => !x.seq);
    const changed = () => host.changed();

    // ── what the page shows ──
    const options = seq => ({ make: host.make, today: host.today(), year: +copy.plan.settings.year, stock: copy.plan.seedInventory, say: host.say, seq });
    let base = null;    // the copy with the service's records on it: { copy, plan }
    let front = null;   // and with the helper's own that are not in them yet: { on, ids, plan }
    let asked = null;   // what is still to be picked there: { plan, picks }
    function based() {
      if (!base || base.copy !== copy) base = { copy, plan: copy.plan };
      const got = Take.take(base.plan, log.records, options(log.seq));
      stopped = got.stopped;
      base.plan = got.plan;
      return base.plan;
    }
    function view() {
      if (!copy) return null;
      const plan = based();
      const from = Math.max(log.seq, Take.upTo(plan));
      const ids = out.map(x => x.id);
      // each press adds one to the end: only that one is worked, on the farm as those before it left it
      if (!front || front.on !== plan || front.ids.some((id, i) => id !== ids[i])) front = { on: plan, ids: [], plan };
      const more = out.map((x, i) => ({ ...x, seq: from + 1 + i, by: me.id, name: me.name })).slice(front.ids.length);
      if (more.length) front = { on: plan, ids, plan: Take.take(front.plan, more, options(from + ids.length)).plan };
      if (!asked || asked.plan !== front.plan) asked = { plan: front.plan, picks: stillAsked(front.plan) };
      return { plan: front.plan, picks: asked.picks, asks: copy.asks || null, at: copy.at };
    }
    /** What was picked of each crop in a week to be sold. What was picked for the farm's own table is not among it: a restaurant is still owed that. */
    function pickedIn(plan) {
      const useOf = Forecast.usesOf(plan);
      const sold = ((plan.lrfNext || {}).harvestEntries || []).filter(x => (x.use || useOf(x.plantingId)) === 'commercial');
      return (week, key) => sold.reduce((n, x) => (Week.monday(x.date) === week && [x.cropId, x.unit, ...(x.thing ? [x.thing] : [])].join('|') === key ? n + x.marketable : n), 0);
    }
    /** How much of each crop goes out on a day, less what has been picked of it in that week since the grower's device worked it out. */
    function stillAsked(plan) {
      if (!copy.picks) return copy.picks;
      const now = pickedIn(plan);
      const then = pickedIn(copy.plan);
      return copy.picks.map(d => {
        const week = Week.monday(d.day);
        const left = x => Math.round(Math.min(x.total, Math.max(0, x.need - now(week, x.key) + then(week, x.key))) * 1000) / 1000;
        return { ...d, crops: d.crops.map(x => ({ ...x, need: left(x) })) };
      });
    }

    // ── what is kept ──
    const keepCopy = () => host.kept.put({ etag: copy.etag, text: JSON.stringify({ of: me.id, n: copy.n, at: copy.at, copy: { plan: copy.plan, picks: copy.picks, asks: copy.asks }, log }) }).catch(() => {});
    async function open() {
      if (copy) return;
      if (!me || !me.key) {   // it was shut out, and may have been closed before all it held was gone
        host.forgotten();
        await host.kept.clear().catch(() => {});
        return;
      }
      const got = await host.kept.get().catch(() => null);
      if (!got || copy) return;
      try {
        const held = JSON.parse(got.text);
        if (held.of === me.id && held.log && held.copy) {
          log = held.log;
          copy = { etag: got.etag, n: held.n, at: held.at, ...held.copy };
          changed();
        }
      } catch (_) {
        copy = null;   // one that can't be read is fetched again
      }
    }
    /** What this phone holds of the farm goes: the copy, what the others recorded, and the key. */
    function forget() {
      copy = null;
      base = null;
      front = null;
      log = { seq: 0, records: [] };
      host.kept.clear().catch(() => {});
      host.forgotten();
    }
    function enter(got, sure) {
      const same = !!me && me.id === got.id && me.url === got.url;
      fresh();
      if (!same && unsent().length && !sure) return 'waits';
      if (!same) {
        forget();
        out = [];
        keepOut();
      }
      // an older message can still hold a link that has been replaced: the key in use is tried again should this one be refused
      me = { ...got, name: same ? me.name : '', kind: same ? me.kind : '', ...(same && me.key && me.key !== got.key ? { was: me.key } : {}) };
      said = '';
      store(ME, me);
      changed();
      return 'in';
    }

    function leave() {
      forget();
      out = [];
      keepOut();
      me = null;
      store(ME, me);
    }

    // ── the service ──
    async function call(method, path, body) {
      const { id, key } = me;
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), WAIT);
      let res;
      let answer;
      try {
        res = await host.fetch(me.url + path, { method, headers: { authorization: `Bearer c1.${id}.${key}` }, body: body && JSON.stringify(body), cache: 'no-store', signal: ctl.signal });
        answer = res.ok && /\/(copy|file\/[a-z]+)$/.test(path) ? { bytes: new Uint8Array(await res.arrayBuffer()), res } : res.ok ? await res.json() : await res.json().catch(() => null);
      } catch (_) {
        throw problem('offline');
      } finally {
        clearTimeout(timer);
      }
      // another link was opened while this was asked: what the service says to the one before it is not said to this one
      if (!me || me.id !== id || me.key !== key) throw problem('other');
      if (res.ok) return answer;
      const error = isObj(answer) ? answer.error : '';
      if (res.status === 401 && error === 'signin') throw problem('signin');
      if (res.status === 403 && error === 'off') throw problem('off');
      if (res.status === 404 && path.endsWith('/copy')) return null;
      throw problem('refused', typeof error === 'string' && error ? error : `The farm’s service answered with an error (${res.status}).`);
    }
    async function picture(name) {
      const got = me && me.key ? await call('GET', `/crew/my/file/${name}`).catch(() => null) : null;
      return got && { bytes: got.bytes, type: got.res.headers.get('x-lrf-type') || '' };
    }
    async function fetchCopy() {
      const got = await call('GET', '/crew/my/copy');
      if (!got) return false;
      const meta = JSON.parse(decodeURIComponent(got.res.headers.get('x-lrf-meta') || '%7B%7D'));
      const held = JSON.parse(await Sync.unpack(got.bytes, meta.enc));
      // what the copy holds already need not be kept beside it. One made from an earlier plan (the grower opened a backup) wants them again
      const n = meta.n || 0;
      log = copy && n >= copy.n ? { seq: Math.max(n, log.seq), records: log.records.filter(r => r.seq > n) } : { seq: n, records: [] };
      copy = { etag: got.res.headers.get('x-lrf-etag'), n, at: meta.savedAt, plan: held.plan, picks: held.picks, asks: held.asks };
      return true;
    }
    async function fetchLog() {
      const got = await call('GET', `/crew/my/log?since=${log.seq}`);
      const was = log.seq;
      const had = new Set(log.records.map(r => r.seq));
      log = { seq: got.seq, records: [...log.records, ...got.records.filter(r => !had.has(r.seq))] };
      const heard = out.filter(x => x.seq && x.seq <= log.seq);
      if (heard.length) {
        const first = heard.map(x => ({ x, by: isDone(x) && !heard.some(y => y.of === x.id) ? firstTo(x) : null })).filter(f => f.by);
        out = out.filter(x => !heard.includes(x));
        keepOut();
        for (const { x, by } of first) host.told({ kind: 'held', name: words(x.data.name, 120), ...by });
      }
      return got.seq !== was;
    }
    const isDone = x => x.kind === 'done' && isObj(x.data);
    /**
     * Who had done a job before the helper's own record of it came in: { by, at }, `by` empty for the grower; null where the record counts.
     * The service tells it of two records that both wait for the grower. One the plan has already is passed over in the plan (js/crewtake.js).
     */
    function firstTo({ id, data }) {
      const plan = based();
      if (data.task) {
        const { tick } = ((((plan.lrfNext || {}).waterFeed || {}).tasks || {})[data.task]) || {};
        return tick && tick.on && tick.rec !== id ? { by: tick.who || '', at: tick.at } : null;
      }
      const jobs = (data.items || []).map(i => ({ i, p: plan.plantings.find(p => p.id === i.id) })).filter(j => j.p);
      const mine = ({ p }) => (((p.workflow || {}).history) || []).some(x => x.rec === id);
      const had = jobs.map(({ i, p }) => Week.lastRecord(p, i.kind));
      return had.length && had.every(Boolean) && !jobs.some(mine) ? { by: had[0].who || '', at: had[0].at } : null;
    }
    /** As many as the service takes in one go, the earliest first: what is taken back must never come in before what it takes back. */
    function batch() {
      const list = [];
      let size = 0;
      for (const x of out) {
        if (x.seq) continue;
        const { tried, ...r } = x;
        size += JSON.stringify(r).length;
        if (list.length && (list.length === BATCH || size > MOST)) break;
        list.push(r);
      }
      return list;
    }
    async function send() {
      fresh();
      for (let list = batch(); list.length; list = batch()) {
        const ids = new Set(list.map(r => r.id));
        // from here on it may be on the service's list, whether or not an answer comes
        out = out.map(x => (ids.has(x.id) ? { ...x, tried: true } : x));
        keepOut();
        const { results } = await call('POST', '/crew/my/records', { records: list });
        const answers = new Map(results.map(r => [r.id, r]));
        const gone = [];
        fresh();
        out = out.map(x => (answers.has(x.id) && answers.get(x.id).seq ? { ...x, seq: answers.get(x.id).seq } : x)).filter(x => {
          const no = answers.has(x.id) && answers.get(x.id).no;
          if (no) gone.push({ x, no: answers.get(x.id) });
          return !no;
        });
        // taking back what was refused is nothing: the farm never had it, and the helper has been told why
        const refused = new Set(gone.map(g => g.x.id));
        out = out.filter(x => !refused.has(x.of));
        keepOut();
        for (const { x, no } of gone.filter(g => !refused.has(g.x.of))) {
          const name = isObj(x.data) ? x.data.name || x.data.text || '' : '';
          if (no.no === 'held') host.told({ kind: 'held', name, by: no.by, at: no.at });
          else host.told({ kind: 'no', name });
        }
        changed();
        if (list.some(r => !answers.has(r.id))) throw problem('refused', 'The farm’s service left something unanswered.');
      }
    }
    async function round() {
      const held = await call('GET', '/crew/my');
      if (held.me.name !== me.name || held.me.kind !== me.kind || me.was) {
        const { was, ...now } = me;
        me = { ...now, name: held.me.name, kind: held.me.kind };
        store(ME, me);
        changed();
      }
      if (held.seq < log.seq) {   // its list was begun again
        log = { seq: 0, records: [] };
        base = null;
      }
      let is = held.copy && (!copy || held.copy.etag !== copy.etag) ? await fetchCopy() : false;
      let refused = null;
      try {
        await send();
      } catch (error) {
        if (error.kind !== 'refused') throw error;
        refused = error;   // too much for one day, or no room there: what the others did still comes
      }
      if (held.seq !== log.seq || out.length) is = (await fetchLog()) || is;
      if (is && copy) keepCopy();
      if (refused) {
        if (is) changed();
        throw refused;
      }
      return is;
    }
    /** One round, never two at once: asked for while one is under way, another follows it. */
    function look() {
      if (!me || !me.key) return Promise.resolve();
      if (busy) {
        again = true;
        return busy;
      }
      busy = (async () => {
        const was = JSON.stringify([offline, said, me]);
        let is = false;
        try {
          do {
            again = false;
            is = (await round()) || is;
          } while (again && me.key);
          offline = false;
          said = '';
        } catch (error) {
          offline = error.kind === 'offline';
          said = error.kind === 'refused' ? error.message : '';
          if (error.kind === 'other') again = !!me && !!me.key;
          else if (error.kind === 'signin' && me.was) {
            const { was, ...now } = me;
            me = { ...now, key: was };
            store(ME, me);
            again = true;
          } else if (error.kind === 'signin' || error.kind === 'off') shut(error.kind);
          else if (!error.kind) said = 'What the farm sent could not be read.';
        } finally {
          busy = null;
        }
        if (is || was !== JSON.stringify([offline, said, me])) changed();
        if (again) await look();
      })();
      return busy;
    }
    /**
     * The key is no longer good. Replaced by a new link: what waits stays, for the same person's new link to send. Taken off the crew:
     * nothing recorded here can go in any more, so it is said once what did not, and all of it goes.
     */
    function shut(why) {
      forget();
      fresh();
      const { url, id, farm, name, kind } = me;
      me = { url, id, farm, name, kind, [why]: true };
      if (why === 'off') {
        const left = unsent().filter(x => x.kind !== 'undo').map(x => (isObj(x.data) ? x.data.name || x.data.text : '')).filter(Boolean);
        if (left.length) me.left = left;
        out = [];
        keepOut();
      }
      store(ME, me);
    }

    // ── what the helper records ──
    const letters = 'abcdefghijklmnopqrstuvwxyz0123456789';
    const newId = () => `${me.id}-${Array.from(crypto.getRandomValues(new Uint8Array(14)), b => letters[b % 36]).join('')}`;
    /** @returns the record's id */
    function record({ kind, day, job, of, data }) {
      const x = { id: newId(), kind, day, at: host.now().toISOString(), ...(job ? { job } : {}), ...(of ? { of } : {}), data: data || {} };
      fresh();
      out = [...out, x];
      if (!keepOut()) said = 'This phone can’t keep it until it is sent. Keep this page open.';
      changed();
      look();
      return x.id;
    }
    function takeBack(id) {
      fresh();
      const x = out.find(r => r.id === id);
      if (x && !x.tried) {   // nobody else has heard of it
        out = out.filter(r => r.id !== id);
        keepOut();
        changed();
        return;
      }
      record({ kind: 'undo', day: host.today(), of: id });
    }
    const photos = () => Object.fromEntries([...log.records, ...out].filter(r => r.kind === 'walk' && isObj(r.data) && r.data.photo).map(r => Walk.photo(r.data)).filter(Boolean).map(x => [x.id, x.uri]));
    const mine = rec => !!me && typeof rec === 'string' && rec.startsWith(`${me.id}-`);
    /** Is it still only on this phone? */
    const here = rec => out.some(x => x.id === rec && !x.seq);

    /** Another tab of this browser has recorded something, been let in or been shut out. */
    function heard(key) {
      if (key === OUT) fresh();
      else if (key === ME) {
        me = stored(ME, null);
        if (!me || !me.key) forget();
      } else return;
      changed();
    }
    function state() {
      const status = !me ? 'none' : me.off ? 'off' : me.signin ? 'signin' : 'in';
      return { status, me: me && { id: me.id, name: me.name, kind: me.kind, farm: me.farm }, waiting: unsent().length, offline, said, stopped, left: (me && me.left) || [] };
    }
    return { enter, leave, open, look, view, record, takeBack, picture, photos, state, mine, here, heard };
  }

  return { link, read, create };
});
