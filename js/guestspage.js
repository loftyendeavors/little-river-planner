/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Guests (#1927, docs/design/guests/round-4): who was asked to try the planner on a farm of their own, and how each gets on, whoever is stuck first.
 * It stands on the ground of the sign-in page, as People and Devices does. The sync service holds all of it; nothing here is part of the plan.
 *
 *   LRFGuestsPage.open()
 *   LRFGuestsPage.offered() -> whether this is the farm that asks growers to try the planner, and its owner's own device
 *   LRFGuestsPage.stand(row, now) -> { rank, stuck, line }: how one of them gets on. rank: 0 stuck, 1 setting up, 2 using it, 3 not there yet, 4 paused
 *
 * What a guest writes and an error of theirs are free text from somebody else's device: they are only ever put in as text.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp;
  const UI = root.LRFUI;
  const Parts = root.LRFParts;
  const In = root.LRFSignIn;
  const { h, s } = UI;
  const DAY = 86400;
  const PLACES = 40;
  const STUCK = 2 * DAY;   // a setup left alone this long is not a break for lunch
  const FRESH = 7 * DAY;   // a question older than this was answered, or no longer matters
  const STEPS = ['farm', 'garden', 'crops', 'plan', 'job'];
  const said = { farm: 'Farm', garden: 'Garden', crops: 'Crops', plan: 'First Plan', job: 'First Job' };

  let page = null;   // { el, shut, body, title, under, go }
  let rows = null;
  let opened = '';   // the row that is open
  let fresh = '';   // the row that was opened just now, which comes in as it opens
  let sure = '';   // the link that is asked about before it is shut off
  let making = null;   // the invitation being made: { name, row }
  let asks = { url: '', yes: false };   // whether the farm open here asks growers, as last heard

  const list = () => App.sync().growers;
  const nowS = () => Math.floor(Date.now() / 1000);
  const why = error => (error && error.kind === 'offline' ? 'There is no connection right now. Try again when there is.' : (error && error.message) || 'That did not work. Try again.');
  const nameOf = id => root.LRFGuestLog.nameOf(id);
  const many = (n, one, more) => `${n} ${n === 1 ? one : more}`;
  const called = row => row.name || row.email;

  // ── how each gets on ──
  const midnight = at => new Date(at * 1000).setHours(0, 0, 0, 0);
  function ago(at, now) {
    const mins = Math.max(0, Math.round((now - at) / 60)), days = Math.round((midnight(now) - midnight(at)) / 86400000);
    if (days > 6) return UI.day(new Date(at * 1000));
    if (days > 1) return `${days} days ago`;
    if (days === 1) return 'yesterday';
    return mins < 2 ? 'just now' : mins < 60 ? `${mins} minutes ago` : many(Math.round(mins / 60), 'hour ago', 'hours ago');
  }
  const lately = (log, now) => (log.days || []).filter(d => (midnight(now) - new Date(`${d}T00:00`).getTime()) / 86400000 < 6.5).length;
  function stand(row, now) {
    const { log } = row;
    if (!row.email) {
      const left = Math.ceil((Date.parse(row.until) / 1000 - now) / DAY);
      if (!row.key || left < 1) return { rank: 3, line: 'The link ran out' };
      return { rank: 3, line: `Link ${row.opened ? 'opened, not joined yet' : 'not opened'}, ${many(left, 'day', 'days')} left` };
    }
    if (!row.started) return { rank: 3, line: 'Signed in, no farm yet' };
    if (row.paused) return { rank: 4, line: `Paused ${UI.day(new Date(row.paused))}` };
    if (!log) return { rank: 1, line: 'Started a farm, nothing heard yet' };
    const wrong = log.errors[log.errors.length - 1];
    if (log.stopped && wrong) return { rank: 0, stuck: true, line: `${wrong.text}, ${ago(wrong.at, now)}` };
    if (log.step === 'done') {
      const days = lately(log, now);
      return { rank: 2, line: days ? `Using it, ${days} of the last 7 days` : `Not opened since ${UI.day(new Date(log.last * 1000))}` };
    }
    const stuck = now - Math.max(log.stepAt, log.first) > STUCK;
    return { rank: stuck ? 0 : 1, stuck, line: `${log.step ? `At ${said[log.step]}` : 'Just started'}, ${ago(stuck ? log.stepAt : log.last, now)}` };
  }
  const question = (row, now) => {
    const last = row.log && row.log.asks[row.log.asks.length - 1];
    return last && now - last.at < FRESH ? last : null;
  };

  // ── the head ──
  function head(all) {
    const stuck = all.filter(x => x.stuck).map(x => called(x.row)), n = rank => all.filter(x => x.rank === rank && !x.stuck).length;
    if (!all.length) return ['Invite Your First Guest', 'They get a farm of their own. You see where they get stuck.'];
    const title = !stuck.length ? 'Nobody Is Stuck' : stuck.length < 3 ? `${stuck.join(' and ')} ${stuck.length > 1 ? 'Are' : 'Is'} Stuck` : `${stuck.length} Guests Are Stuck`;
    const parts = [n(2) && many(n(2), 'is using it', 'are using it'), n(1) && many(n(1), 'is setting up', 'are setting up'), n(3) && many(n(3), 'hasn’t started', 'haven’t started'), n(4) && many(n(4), 'is paused', 'are paused')].filter(Boolean);
    return [title, parts.length ? `${parts.join(', ')}.` : ''];
  }

  // ── its rows ──
  const key = (label, press, { go = false, hook, named, mark } = {}) => h('button.np-pp-key', { type: 'button', 'data-mark': mark, dataset: { look: go ? 'go' : null, hook }, 'aria-label': named, onclick: press }, label);
  async function waits(e, act) {
    const pressed = e.currentTarget;
    pressed.disabled = true;
    try {
      await act();
    } catch (error) {
      UI.toast(why(error));
    }
    pressed.disabled = false;
  }
  const send = address => (root.location.href = address);   // opens the grower's own messages or mail, with the words in it
  function write(row) {
    const q = question(row, nowS());
    const body = q ? `You asked: “${q.text}”\n\n` : '';
    send(`mailto:${encodeURIComponent(row.email)}?subject=${encodeURIComponent('Your farm in the planner')}${body ? `&body=${encodeURIComponent(body)}` : ''}`);
  }

  /** The card a camera is pointed at, and the ways to send its link. */
  function card(row) {
    const phone = /phone/i.test(In.device());   // one way leads: a text from a phone, a letter from a computer
    const link = In.growerLink(row), cells = root.LRFQR.make(link), wide = cells.length + 2;   // with the white of the card, the edge a camera needs
    const square = s('svg', { viewBox: `-1 -1 ${wide} ${wide}`, role: 'img', 'aria-label': 'A code to scan' }, s('path', { d: cells.flatMap((line, y) => line.map((dark, x) => (dark ? `M${x} ${y}h1v1h-1z` : ''))).join('') }));
    const words = `${row.name}, this opens a farm of your own in the planner, to try it.`, text = encodeURIComponent(`${words} ${link}`);
    return [h('div.np-pp-card', { 'data-long': row.name.split(/\s+/).some(part => part.length > 6) ? '' : null, dataset: { hook: 'guests-card' } }, h('img', { alt: '', src: 'pictures/signin-card.webp' }), h('small', 'A farm of your own to try'), h('strong', row.name), h('div.np-pp-code', square)),
      h('div.np-gs-three', key('Text', () => send(`sms:?&body=${text}`), { go: phone, hook: 'guests-text' }), key('Email', () => send(`mailto:?subject=${encodeURIComponent('A farm of your own to try')}&body=${text}`), { go: !phone, hook: 'guests-email' }),
        key('Copy', e => waits(e, async () => {
          await root.navigator.clipboard.writeText(link);
          UI.toast('Link copied.');
        }), { hook: 'guests-copy' }))];
  }
  function waiting(row) {
    // one who signed in and got no further has no link left to shut off: they are taken off the list
    const word = row.email ? 'Take Them Off' : 'Shut the Link Off', over = row.email ? 'They are off the list.' : 'The link no longer works.';
    const off = sure === row.id ? key(`Yes, ${word}`, e => waits(e, async () => {
      take(await list().cancel(row.id));
      sure = opened = '';
      draw();
      UI.toast(over);
    }), { go: true, hook: 'guests-off', mark: 'off' }) : key(word, () => {
      sure = row.id;
      draw('[data-mark="off"]');
    }, { hook: 'guests-ask' });
    return h('div.np-gs-more', row.key ? card(row) : row.email ? null : key('Make a New Link', e => waits(e, async () => {
      opened = newest(await list().invite(row.name)).id;
      draw();
    }), { go: true, hook: 'guests-again' }), off);
  }
  const fact = (big, small) => h('li', h('b', big), small ? h('span', small) : null);
  /** The step a guest has come to, on a setup of five; a finished one is past them all. */
  const stepOf = log => (log.step === 'done' ? STEPS.length : Math.max(0, STEPS.indexOf(log.step)));
  const way = x => {
    const { log } = x.row, at = stepOf(log);
    return h('ol.np-gs-way', { 'aria-label': `Setup, at ${said[STEPS[at]]}` }, STEPS.map((id, i) => h('li', { dataset: { at: i < at ? 'did' : i === at ? (x.stuck ? 'stuck' : 'now') : 'ahead' } }, said[id])));
  };
  /** Each of the last seven days, and whether they came. */
  function week(log) {
    const now = nowS();
    const days = Array.from({ length: 7 }, (_, i) => new Date(midnight(now - (6 - i) * DAY)));
    const came = new Set(log.days || []);
    return h('ol.np-gs-week', { 'aria-label': `Came on ${lately(log, now)} of the last 7 days` }, days.map(d => h('li', { dataset: { came: came.has(root.LRFEngine.d2s(d)) ? 'yes' : 'no' } }, d.toLocaleDateString('en-US', { weekday: 'short' }))));
  }
  function opens(log) {
    const on = ['phone', 'tablet', 'computer'].filter(x => (log.opens || {})[x]), n = on.reduce((sum, x) => sum + log.opens[x], 0);
    return n ? fact(n === 1 ? 'Opened once' : n === 2 ? 'Opened twice' : `Opened ${n} times`, `On a ${on.join(' and a ')}`) : null;
  }
  const errorsOf = log => {
    const last = log.errors[log.errors.length - 1];
    return last ? fact(many(log.wrong, 'error', 'errors'), `The last: ${last.text}`) : fact('No errors');
  };
  function more(x) {
    const { row } = x, { log } = row;
    if (!row.started) return waiting(row);
    if (!log) return h('div.np-gs-more', h('small', row.email));
    if (log.step === 'done') {
      const pages = Object.entries(log.pages).sort((a, b) => b[1].n - a[1].n).map(([id]) => nameOf(id));
      const never = [...document.querySelectorAll('[data-view-btn]')].map(b => b.dataset.viewBtn).filter((id, i, all) => all.indexOf(id) === i && !log.pages[id]).map(nameOf).filter(Boolean);
      return h('div.np-gs-more', week(log), h('ul.np-gs-facts', pages.length ? fact(`Mostly ${pages[0]}`, pages[1] ? `Then ${pages[1]}` : '') : null, never.length ? fact('Not opened yet', never.slice(0, 3).join(', ')) : null, opens(log), errorsOf(log)), h('small', row.email));
    }
    const at = STEPS[stepOf(log)];
    return h('div.np-gs-more', h('div.np-gs-at', h('figure', h('span.np-pp-screen', { 'data-kind': 'phone' }, h('img', { alt: `The page at ${said[at]}`, src: `pictures/guest-at-${at}.webp` })), h('figcaption', 'A sample page')),
      h('ul.np-gs-facts', fact(`${Math.max(1, Math.round((log.secs[at] || 0) / 60))} min`, `At ${said[at]}`), errorsOf(log), opens(log))), h('small', row.email));
  }
  function rowOf(x) {
    const { row } = x, q = question(row, nowS()), on = opened === row.id, setting = row.started && row.log && row.log.step !== 'done' && !row.paused;
    return h('section.np-gs-row', { 'data-needs': x.writes ? '' : null, dataset: { hook: 'guests-row' } }, h('button.np-gs-who', { type: 'button', 'aria-expanded': String(on), dataset: { who: row.id }, onclick: () => {
      opened = on ? '' : row.id;
      fresh = opened;
      sure = '';
      draw(`[data-who="${row.id}"]`);
    } }, h('span', h('b', called(row)), h('small', { 'data-stuck': x.stuck ? '' : null }, x.line)), Parts.icon('down')),
    setting && (x.stuck || on) ? way(x) : null, q ? h('q', q.text) : null, on ? more(x) : null,
    x.writes || (on && row.started) ? key(`Write to ${called(row)}`, () => write(row), { go: x.writes, hook: 'guests-write' }) : null);
  }

  // ── an invitation ──
  function invite() {
    const top = (title, word) => h('div.np-pp-top', h('h2', title), key(word, endInvite, { hook: 'guests-shut', mark: 'shut' }));
    if (making.row) return [top('The Invitation', 'Done'), h('div.np-pp-new', card(making.row), h('p', `Works once, until ${UI.day(new Date(making.row.until))}. Whoever signs in with it first takes the place.`))];
    const box = h('input.np-pp-name', { 'aria-label': 'Their name', autocomplete: 'off', placeholder: 'Their Name', maxLength: 40, value: making.name, dataset: { hook: 'guests-name' }, oninput: () => (making.name = box.value) });
    const go = h('button.np-pp-key', { type: 'submit', dataset: { look: 'go', hook: 'guests-make' } }, 'Make the Link');
    return [top('Their Name', 'Cancel'), h('form.np-pp-new', { novalidate: true, onsubmit: e => {
      e.preventDefault();
      const name = box.value.trim();
      if (!name) {
        box.focus();
        return;
      }
      waits({ currentTarget: go }, async () => {
        const row = newest(await list().invite(name));
        if (!making) return;
        making = { name, row };
        draw('[data-mark="shut"]');
      });
    } }, box, h('p', 'They get a farm of their own, never yours.'), go)];
  }
  function startInvite() {
    making = { name: '', row: null };
    draw('.np-pp-name');
  }
  function endInvite() {
    making = null;
    draw('[data-mark="invite"]');
  }
  const first = () => [h('div.np-pp-top', h('h2', 'How It Goes')), h('ol.np-gs-how', [['Write their name', 'Then text or email the link.'], ['They sign in with Google or email', 'No password to make up or remember.'],
    ['You see who needs you', 'The step they stopped at, any error and what they ask.']].map(([b, small]) => h('li', b, h('small', small))))];

  // ── the page ──
  const take = answer => (rows = answer.growers);
  const newest = answer => take(answer)[rows.length - 1];   // the service puts a new invitation last
  function draw(focus) {
    if (!page || !rows) return;
    const now = nowS();
    const all = rows.map(row => ({ row, ...stand(row, now) })).map(x => ({ ...x, writes: !!x.row.email && (x.stuck || !!question(x.row, now)) }))
      .sort((a, b) => a.rank - b.rank || b.writes - a.writes || (b.row.log || { last: 0 }).last - (a.row.log || { last: 0 }).last);
    const [title, under] = making ? [making.row ? `Send It to ${making.row.name}` : 'Invite a Guest', ''] : head(all);
    page.title.textContent = title;
    page.under.textContent = under;
    page.go.hidden = !!making;
    page.go.disabled = rows.filter(r => r.email || r.key).length >= PLACES;
    const at = page.body.scrollTop;
    page.body.replaceChildren(...[making ? invite() : !all.length ? first() : [h('div.np-pp-top', h('h2', 'Guests'), h('span.np-gs-count', `${rows.filter(r => r.email || r.key).length} of ${PLACES}`)), h('div', all.map(rowOf))]].flat());
    page.body.scrollTop = at;
    const came = fresh && page.body.querySelector(`[data-who="${fresh}"]`);
    if (came) came.parentElement.querySelector('.np-gs-more')?.setAttribute('data-in', '');
    fresh = '';
    const on = focus && page.el.querySelector(focus);
    if (on) on.focus({ preventScroll: !making });
  }
  function close() {
    const { shut } = page;
    page = rows = making = null;
    opened = sure = '';
    shut(true);
  }
  async function open() {
    if (page) return;
    const { el, shut } = In.stage('Guests');
    const body = h('div.np-pp-tell.np-gs', h('p', { role: 'status' }, 'One moment.')), title = h('h1', 'Guests'), under = h('p'), go = h('button.np-pp-key', { type: 'button', 'data-mark': 'invite', hidden: true, dataset: { look: 'go', hook: 'guests-invite' }, onclick: startInvite }, 'Invite a Guest');
    el.dataset.people = el.dataset.guests = '';
    el.dataset.hook = 'guests-page';
    el.addEventListener('cancel', e => {
      e.preventDefault();
      if (!page) return;
      if (making) endInvite();
      else if (sure) {
        sure = '';
        draw();
      } else close();
    });
    el.append(h('div.np-pp', h('header', h('button.np-pp-back', { type: 'button', onclick: close, dataset: { hook: 'guests-back' } }, Parts.icon('left'), 'Farm'), h('div.np-gs-say', title, under, go)), body));
    page = { el, shut, body, title, under, go };
    const mine = page;
    try {
      const answer = await list().look();
      if (page !== mine) return;
      take(answer);
      draw();
    } catch (error) {
      if (page === mine) body.replaceChildren(h('p.np-pp-bad', { role: 'alert' }, why(error)));
    }
  }
  /** Only the owner of the farm that asks growers is answered with the list; asked once for a farm, since the answer is the same all day. */
  async function offered() {
    const { url } = App.syncInfo();
    if (!(await root.LRFPeoplePage.offered()) || /\/f\//.test(url)) return false;
    if (asks.url !== url) {
      const yes = await list().look().then(() => true, error => (error.kind === 'offline' ? null : false));
      if (yes === null) return false;
      asks = { url, yes };
    }
    return asks.yes;
  }
  App.on('sync', () => {
    if (page && App.syncInfo().out) close();
  });

  root.LRFGuestsPage = { open, offered, stand };
})(window);
