/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* What a guest's own planner tells whoever asked them to try it (#1927): the setup step they are on and the minutes on it, the pages they open,
 * errors, and what they write under "Something's Confusing". Never anything of their plan. They are told so before they start.
 *
 * The sync service says whether the farm open here is a guest's, and whether this is the guest's own device (GET /guest). On any other farm
 * nothing is kept, nothing is sent and the strip isn't there. What can't be sent is dropped without a word: it never holds up the farm.
 *
 *   LRFGuestLog.nameOf(id)   a page or a setup step as the planner calls it
 */
(function (root) {
  'use strict';
  const App = root.LRFApp;
  const UI = root.LRFUI;
  const Parts = root.LRFParts;
  const In = root.LRFSignIn;
  const { h } = UI;
  const GUEST = 'lrf-next:guest';   // the farm this browser was told is a guest's, and who asked: so the strip is there with no signal
  const FARM = /\/f\/f-[a-z0-9]{12}$/;
  const STEPS = { farm: 'Farm', garden: 'Garden', crops: 'Crops', plan: 'First Plan', job: 'First Job' };
  const TICK = 5;   // seconds
  const IDLE = 120000;   // a page left open with nobody at it isn't time spent on it
  const SEND = 30000;
  const MOST = 60;   // what the service takes at once

  let guest = null;   // { url, by }
  let asked = '';   // the farm the service was asked about
  let events = [];   // { k, v, p, at }
  let secs = {};
  let sending = null;   // { batch, events }: sent again under the same name, so that it counts once
  let busy = false;
  let step = '';
  let day = '';   // the last day they were here, by their own clock
  let page = '';
  let touched = 0;
  let sentAt = 0;
  let strip = null;
  let typed = '';
  let words = null;   // { text, batch }: the same words sent again go under the same name, so that they arrive once
  let wrong = '';   // the last error, until they go on: one that comes over and over is told once
  let soon = false;   // an error waits to be sent

  const nameOf = id => {
    const tab = document.querySelector(`[data-view-btn="${id}"]`);
    return STEPS[id] || (tab ? tab.textContent.trim() : id === 'farm' ? 'Your Farm' : id);
  };
  const setup = () => root.LRFFarmSetup.step();
  const here = () => setup() || App.state.view;
  const add = (k, v, p = here()) => {
    events = [...events, { k, v, p, at: Date.now() }].slice(-MOST);
  };

  /** Where they are now: a step or a page they have come to, and the time on a step. */
  function look() {
    if (!guest || document.hidden) return;
    if (!day) add('open', /phone/i.test(In.device()) ? 'phone' : /iPad|tablet/i.test(In.device()) ? 'tablet' : 'computer', '');
    const today = root.LRFEngine.d2s(new Date());
    if (today !== day) add('day', day = today, '');
    const on = setup() || (!App.isSample() && App.state.plan.plantings.length ? 'done' : '');
    if (on && on !== step) {
      wrong = '';
      add('step', step = on, '');
    }
    if (setup()) page = '';
    else if (App.state.ready && App.state.view !== page) {
      wrong = '';
      add('page', page = App.state.view, '');
    }
  }
  function tick() {
    if (!guest || document.hidden) return;
    look();
    if (setup() && Date.now() - touched < IDLE) secs[setup()] = (secs[setup()] || 0) + TICK;
    if (soon || Date.now() - sentAt >= SEND) send();
  }
  async function send() {
    if (!guest || busy) return false;
    if (!sending) {
      const time = Object.entries(secs).map(([p, v]) => ({ k: 'time', v, p, at: Date.now() }));
      const all = [...time, ...events].slice(0, MOST);
      if (!all.length) return true;
      sending = { batch: App.uid(), events: all };
      events = events.slice(MOST - time.length);
      secs = {};
    }
    busy = true;
    soon = false;
    sentAt = Date.now();
    const now = Date.now();
    try {
      await App.sync().guest.send(sending.batch, sending.events.map(({ at, ...one }) => ({ ...one, ago: Math.round((now - at) / 1000) })));
      sending = null;
      return true;
    } catch (error) {
      // a paused farm takes it once it is opened again; anything else refused would be refused again
      if (error.kind !== 'offline' && error.kind !== 'paused' && !(error.detail && error.detail.status >= 500)) sending = null;
      return false;
    } finally {
      busy = false;
    }
  }

  // ── errors ──
  /** The words of an error without what it quotes, which may be the grower's own: a bed, a variety, an address. */
  const plain = text => String(text || '').split('\n')[0].replace(/https?:\S+/g, '…').replace(/“.*”|".*"|`.*`/g, '…').replace(/(^|\W)'.*'/g, '$1…').slice(0, 160);
  function broke(error) {
    const text = plain(error && error.message);
    if (!guest || !text || /^(ResizeObserver loop|Script error)/.test(text)) return;
    look();
    if (text === wrong) return;
    wrong = text;
    add('error', text);
    soon = true;
    if (Date.now() - sentAt >= TICK * 1000) send();
  }
  root.addEventListener('error', e => broke(e.error || e));
  root.addEventListener('unhandledrejection', e => broke(e.reason));
  App.on('setup-trouble', text => broke({ message: text }));

  // ── "Something's Confusing" ──
  function ask() {
    look();
    const from = here();
    const box = h('textarea', { 'aria-label': 'What’s confusing', maxLength: 2000, rows: 4, value: typed, dataset: { hook: 'guest-words' }, oninput: () => (typed = box.value) });
    const said = h('p', { role: 'status' }, `Goes to ${guest.by || 'whoever asked you'} with the page you’re on, ${nameOf(from)}.`);
    const go = h('button.np-key', { type: 'submit', 'data-look': 'go', dataset: { hook: 'guest-send' } }, 'Send');
    const close = () => {
      sheet.close();
      sheet.remove();
    };
    const sheet = Parts.sheet('What’s Confusing?', { hook: 'guest-sheet', close }, h('form.np-guest-ask', { onsubmit: async e => {
      e.preventDefault();
      const text = typed.trim();
      if (!text) {
        box.focus();
        return;
      }
      go.disabled = true;
      if (!words || words.text !== text) words = { text, batch: App.uid() };
      try {
        await App.sync().guest.send(words.batch, [{ k: 'ask', v: text, p: from, ago: 0 }]);
        typed = '';
        words = null;
        close();
        UI.toast(`Sent to ${guest.by || 'whoever asked you'}.`);
      } catch (error) {
        said.textContent = error.kind === 'offline' ? 'There is no connection right now. Your words stay here: send them when there is.' : 'That could not be sent. Your words stay here: try again in a moment.';
        go.disabled = false;
      }
    } }, box, said, go));
    sheet.classList.add('np-guest-sheet');
    document.body.append(sheet);
    sheet.showModal();
    box.focus();
  }

  // ── whose farm this is ──
  const read = () => {
    try {
      return JSON.parse(root.localStorage.getItem(GUEST));
    } catch (_) {
      return null;
    }
  };
  const keep = value => {
    try {
      if (value) root.localStorage.setItem(GUEST, JSON.stringify(value));
      else root.localStorage.removeItem(GUEST);
    } catch (_) { /* it is asked again the next time */ }
  };
  function be(now) {
    if (guest && (!now || now.url !== guest.url)) [events, secs, sending, step, page, day] = [[], {}, null, '', '', ''];   // what waits is of the farm that was left
    guest = now;
    document.body.classList.toggle('np-guested', !!now);
    if (!now && strip) {
      strip.remove();
      strip = null;
    }
    if (now && !strip) {
      strip = h('button.np-guest-strip', { type: 'button', dataset: { hook: 'guest-strip' }, onclick: ask }, 'Something’s Confusing');
      document.body.append(strip);
      touched = Date.now();
      look();
    }
  }
  async function whose() {
    const { url, status, out } = App.syncInfo();
    if (!FARM.test(url || '') || out) {
      if (guest) be(null);
      return;
    }
    const kept = read();
    if (kept && kept.url === url && !guest) be(kept);
    if (asked === url || status === 'checking' || status === 'signin') return;
    asked = url;
    try {
      const said = await App.sync().guest.look();
      if (App.syncInfo().url !== url) return;
      const now = said.guest === true ? { url, by: typeof said.by === 'string' ? said.by : '' } : null;
      keep(now);
      be(now);
    } catch (_) {
      asked = '';   // at the next word from the cloud
    }
  }

  if (!App.crew && !root.LRFPutAway.on) {
    for (const what of ['pointerdown', 'keydown']) root.addEventListener(what, () => (touched = Date.now()), { capture: true, passive: true });
    document.addEventListener('visibilitychange', () => document.hidden && send());
    root.setInterval(tick, TICK * 1000);
    App.on('view', look);
    App.on('sync', whose);
    whose();
  }
  root.LRFGuestLog = { nameOf };
})(window);
