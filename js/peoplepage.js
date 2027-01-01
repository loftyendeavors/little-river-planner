/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* People and Devices (#1796, docs/design/sign-in/people-1): who is on the farm, where they are signed in, and how the grower signs in. It stands on
 * the ground of the sign-in page (js/signin.js). The sync service holds all of it (worker/lrf-plan-sync.js); nothing here is part of the plan.
 *
 *   LRFPeoplePage.open()
 *   LRFPeoplePage.offered() -> whether there is anything to open: the farm is in the cloud, and its service takes sign-ins
 *
 * Only the farm's owner sees who is on it and invites. A key of an invitation is told once, as it is made, and is kept nowhere here.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp;
  const UI = root.LRFUI;
  const Parts = root.LRFParts;
  const In = root.LRFSignIn;
  const { h, s } = UI;
  const DAY = 86400000;
  const MAIL = 'M5 5h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM3.5 7.5L12 13l8.5-5.5';
  const MAY = { farm: 'Whole farm', jobs: 'Day’s jobs', walk: 'Day’s jobs and the walk' };

  let page = null;   // { el, shut, body }
  let got = null;   // what the service told: { me, people, helpers, invites, devices, ways, keys, knows }
  let asking = '';   // the row that asks before it does something
  let edit = null;   // the row that is typed in: { row, ticket, email }
  let guest = null;   // the invitation being made: { name, kind, link }
  let typed = '';
  const sync = () => App.sync();
  const why = error => (error && error.kind === 'offline' ? 'There is no connection right now. Try again when there is.' : (error && error.message) || 'That did not work. Try again.');
  const farmName = () => (App.state.plan.settings || {}).farm || 'The Farm';
  const crewName = () => ((App.state.plan.lrfNext || {}).crew || {}).owner || '';

  /** When somebody was last here: the service tells seconds, or a moment in words of its own for a helper. */
  function when(at) {
    if (!at) return '';
    const date = new Date(typeof at === 'number' ? at * 1000 : at);
    const midnight = new Date();
    midnight.setHours(0, 0, 0, 0);
    if (date < midnight - DAY) return UI.day(date);
    return `${date < midnight ? 'yesterday' : 'today'}, ${date.toLocaleTimeString('en-US', { hour: 'numeric' }).toLowerCase()}`;
  }
  const first = text => text.charAt(0).toUpperCase() + text.slice(1);

  // ── what the service holds ──
  async function look() {
    const at = sync();
    const [me, devices, ways, knows] = await Promise.all([at.me.look(), at.devices.look(), at.byCode.ways(App.syncInfo().url), In.knows()]);
    const [list, crew, keys] = await Promise.all([me.owner ? at.people.look() : null, me.owner ? at.crew.list() : null, me.id && ways.passkey ? at.passkeys.look() : null]);
    got = { me, ways, knows, devices: devices.devices, people: list ? list.people : null, invites: list ? list.invites : [], helpers: crew ? crew.people.filter(p => !p.off) : [], keys: keys ? keys.passkeys : [] };
  }

  // ── its rows ──
  const key = (label, press, { go = false, hook, named } = {}) => h('button.np-pp-key', { type: 'button', dataset: { look: go ? 'go' : null, hook }, 'aria-label': named, onclick: press }, label);
  const row = (mark, name, under, ends) => h('div.np-pp-row', mark, h('span', h('b', name), h('small', under)), ends);
  /** The same row, asking first. */
  const sure = (title, under, word, act) => h('div.np-pp-row', { dataset: { ask: '' } }, h('span', h('b', title), h('small', { role: 'status' }, under)), key('Keep', () => ask('')), key(word, e => waits(e, act), { go: true, hook: 'people-yes' }));
  const ask = id => {
    asking = id;
    edit = null;
    draw();
  };
  /** A press that waits for the service: its key rests meanwhile, and what went wrong is said. */
  async function waits(e, act) {
    const pressed = e && e.currentTarget && e.currentTarget.tagName === 'BUTTON' ? e.currentTarget : null;
    if (pressed) pressed.disabled = true;
    try {
      await act();
    } catch (error) {
      if (error.name !== 'NotAllowedError') UI.toast(why(error));   // that one is the person's own No to their device
    }
    if (pressed) pressed.disabled = false;
  }

  function personRow(p) {
    const id = 'p' + p.id;
    if (asking === id) {
      return sure(`Take ${p.name || p.email} off the farm?`, 'Their devices close the farm as soon as they have signal. What they wrote down stays.', 'Take Off', async () => {
        const list = await sync().people.remove(p.id);
        got.people = list.people;
        ask('');
        UI.toast(`${p.name || p.email} is off the farm.`);
      });
    }
    const mine = p.id === got.me.id;
    return row(null, p.name || (mine ? 'You' : p.email), p.owner ? 'Owner' : `${MAY.farm}, ${p.seen ? 'here ' + when(p.seen) : 'not here yet'}`,
      mine || p.owner ? null : key('Take Off', () => ask(id), { named: `Take off ${p.name || p.email}` }));
  }
  function helperRow(p) {
    const id = 'h' + p.id;
    if (asking === id) {
      return sure(`Take ${p.name} off the farm?`, 'Their phone closes the farm as soon as it has signal. What they wrote down stays.', 'Take Off', async () => {
        await sync().crew.takeOff(p.id);
        got.helpers = got.helpers.filter(x => x !== p);
        ask('');
        UI.toast(`${p.name} is off the farm.`);
      });
    }
    return row(null, p.name, `${MAY[p.kind] || MAY.jobs}, ${p.seen ? 'here ' + when(p.seen) : 'not here yet'}`, key('Take Off', () => ask(id), { named: `Take off ${p.name}` }));
  }
  const inviteRow = i => row(null, i.name, `Invited, until ${UI.day(new Date(i.until))}`, key('Cancel', e => waits(e, async () => {
    got.invites = (await sync().people.cancel(i.id)).invites;
    draw();
  }), { named: `Cancel the invitation for ${i.name}` }));

  const kindOf = name => (/iphone|phone|android/i.test(name) ? 'phone' : /ipad|tablet/i.test(name) ? 'tablet' : 'laptop');
  function screen(name) {
    const kind = kindOf(name);
    return h('span.np-pp-screen', { 'aria-hidden': 'true', dataset: { kind } }, h('img', { alt: '', src: `pictures/signin-on-${kind}.webp` }));
  }
  function deviceRow(d) {
    const id = 'd' + d.id;
    const name = d.name || 'A Device';
    if (asking === id) {
      return sure(`Sign out ${name}?`, 'It closes the farm there as soon as it has signal. Nothing in the plan is lost.', 'Sign Out', async () => {
        await sync().devices.out(d.id);
        await look();   // the passkey it came in by went with it
        ask('');
        UI.toast(`${name} is signed out.`);
      });
    }
    return row(screen(name), name, d.here ? 'In use now' : first(when(d.seen)), d.here ? key('Sign Out', In.signOut, { hook: 'people-out-here' }) : key('Sign Out', () => ask(id), { named: `Sign out ${name}` }));
  }

  /** The address, and the six numbers that prove a new one before the old one goes. */
  function addressRow() {
    const { me } = got;
    if (!edit) return row(In.svg(MAIL), 'Email', me.email || 'None yet', key(me.email ? 'Change' : 'Add', () => type({}), { named: me.email ? 'Change your email' : 'Add your email', hook: 'people-email' }));
    const code = !!edit.ticket;
    const box = h('input', code ? { type: 'text', inputMode: 'numeric', autocomplete: 'one-time-code', maxLength: 7, 'aria-label': 'The six numbers', dataset: { hook: 'people-code' } }
      : { type: 'email', autocomplete: 'email', autocapitalize: 'off', spellcheck: false, maxLength: 200, placeholder: 'you@yourfarm.com', 'aria-label': 'Your new email', dataset: { hook: 'people-address' } });
    const send = e => {
      e.preventDefault();
      waits(null, async () => {
        const text = box.value.trim();
        if (!code) {
          const { ticket } = await sync().me.address(text);
          type({ ticket, email: text });
          return;
        }
        got.me = await sync().me.confirm(edit.email, edit.ticket, text.replace(/\D/g, ''), got.me.name || crewName());
        await look();
        edit = null;
        draw();
        UI.toast(`${got.me.email} opens your farm now.`);
      });
    };
    return h('div.np-pp-row', { dataset: { ask: '' } }, h('span', h('b', code ? 'Check Your Email' : 'Your Email'), h('small', code ? `Sent to ${edit.email}. Type the six numbers in it.` : 'We send it six numbers, to be sure it is yours.')),
      h('form.np-si-line', { novalidate: true, onsubmit: send }, box, h('button', { type: 'submit', 'aria-label': 'Continue' }, Parts.icon('to'))), key('Cancel', () => ask('')));
  }
  function type(next) {
    asking = '';
    edit = next;
    draw();
    page.body.querySelector('.np-si-line input').focus();
  }
  function wayRows() {
    const { me, ways, keys, knows } = got;
    const here = keys.some(k => k.here);
    const others = keys.length - (here ? 1 : 0);
    const more = others ? `${here ? ' and ' : 'On '}${others} other ${others === 1 ? 'device' : 'devices'}` : '';
    const turn = here ? key('Turn Off', e => waits(e, async () => {
      got.keys = (await sync().passkeys.remove(keys.find(k => k.here).id)).passkeys;
      In.forgetWay();
      draw();
    }), { named: `Turn off ${In.wayName()} here` }) : key('Turn On', e => waits(e, async () => {
      got.keys = (await In.makeWay()).passkeys;
      draw();
    }), { named: `Turn on ${In.wayName()} here`, hook: 'people-way' });
    return [me.id && ways.passkey && (knows || keys.length) ? row(In.face(), knows ? In.wayName() : 'Passkey', here ? `On this ${In.device()}${more}` : more || `Not on this ${In.device()} yet`, knows ? turn : null) : null,
      me.email && ways.google ? row(In.google(), 'Google', me.email) : null, addressRow()];
  }

  // ── an invitation ──
  function invite() {
    if (guest.link) {
      const cells = root.LRFQR.make(guest.link);
      const wide = cells.length + 2;   // with the white of the card, the edge a camera needs
      const square = s('svg', { viewBox: `-1 -1 ${wide} ${wide}`, role: 'img', 'aria-label': 'A code to scan' }, s('path', { d: cells.flatMap((line, y) => line.map((dark, x) => (dark ? `M${x} ${y}h1v1h-1z` : ''))).join('') }));
      const phone = kindOf(In.device()) !== 'laptop' && !!root.navigator.share;
      const words = `${guest.name}, this opens ${farmName()} on your phone.`;
      const send = async () => {
        if (phone) {
          await root.navigator.share({ text: words, url: guest.link }).catch(error => {
            if (error.name !== 'AbortError') throw error;
          });
        } else {
          await root.navigator.clipboard.writeText(`${words} ${guest.link}`);
          UI.toast('Copied. Paste it into an email or a message.');
        }
      };
      return h('div.np-pp-new', { dataset: { hook: 'people-card' } }, h('div.np-pp-card', h('img', { alt: '', src: 'pictures/signin-card.webp' }), h('small', farmName()), h('strong', guest.name), h('div.np-pp-code', square)),
        h('p', 'Beside you? Point their camera at the square. It works once, within a week.'), key(phone ? 'Text It Instead' : 'Copy It to Send', e => waits(e, send), { go: true, hook: 'people-send' }));
    }
    const name = h('input.np-pp-name', { 'aria-label': 'Their name', autocomplete: 'off', placeholder: 'Their Name', maxLength: 40, value: guest.name, dataset: { hook: 'people-name' }, oninput: () => (guest.name = name.value) });
    const by = got.me.name || crewName();
    const own = by ? null : h('input.np-pp-name', { 'aria-label': 'Your name, as they know you', autocomplete: 'given-name', placeholder: 'Your Name', maxLength: 40, value: typed, dataset: { small: '', hook: 'people-own-name' }, oninput: () => (typed = own.value) });
    const pick = (kind, title, under, picture) => h('button.np-pp-pick', { type: 'button', 'aria-pressed': String(guest.kind === kind), dataset: { kind }, onclick: () => {
      guest.kind = kind;
      for (const el of page.body.querySelectorAll('.np-pp-pick')) el.setAttribute('aria-pressed', String(el.dataset.kind === kind));
    } }, h('img', { alt: '', src: picture }), h('i', Parts.icon('tick')), h('b', title), h('span', under));
    const make = e => {
      e.preventDefault();
      const missing = [name, own].find(box => box && !box.value.trim());
      if (missing) {
        missing.focus();
        return;
      }
      waits({ currentTarget: go }, async () => {
        if (own) {
          App.setCrewOwner(typed.trim());
          if (got.me.id) got.me = await sync().me.name(typed.trim());
        }
        const list = await sync().people.invite(guest.name.trim(), guest.kind, farmName(), by || typed.trim());
        got.people = list.people;
        got.invites = list.invites;
        guest = { ...guest, name: guest.name.trim(), link: In.link(App.syncInfo().url, list.invite) };
        draw();
      });
    };
    const go = h('button.np-pp-key', { type: 'submit', dataset: { look: 'go', hook: 'people-make' } }, 'Make the Invitation');
    return h('form.np-pp-new', { novalidate: true, onsubmit: make }, name,
      h('div.np-pp-two', pick('jobs', 'Day’s Jobs', 'Tick them off, write down what you pick', 'pictures/signin-jobs.webp'), pick('farm', 'Whole Farm', 'Change the plan too', 'pictures/signin-whole.webp')), own, go);
  }
  function startInvite() {
    if (!got.me.id) {   // the first person on the list is the owner, and that has to be whoever invites
      type({});
      UI.toast('Add your email first, so the farm knows you as its owner.');
      return;
    }
    asking = '';
    edit = null;
    guest = { name: '', kind: 'jobs', link: '' };
    draw();
    page.body.querySelector('.np-pp-name').focus({ preventScroll: true });
  }
  function endInvite() {
    guest = null;
    draw();
  }

  // ── the page ──
  const part = (name, hook, end, rows) => h('section', { class: 'np-pp-' + hook, dataset: { hook: 'people-' + hook } }, h('div.np-pp-top', h('h2', name), end), rows);
  function draw() {
    if (!page) return;
    const { people, helpers, invites, devices } = got;
    const doing = guest ? key(guest.link ? 'Done' : 'Cancel', endInvite, { hook: 'people-shut' }) : key('Invite', startInvite, { go: true, hook: 'people-invite' });
    page.body.replaceChildren(...[
      people ? part('People', 'folk', doing, guest ? invite() : people.length ? [people.map(personRow), helpers.map(helperRow), invites.map(inviteRow)] : [row(null, crewName() || 'You', 'Owner'), helpers.map(helperRow), invites.map(inviteRow)]) : null,
      part('Your Devices', 'devices', null, [...devices].sort((a, b) => b.here - a.here).map(deviceRow)), part('How You Sign In', 'ways', null, wayRows())].filter(Boolean));
  }
  function close() {
    const { shut } = page;
    page = null;
    got = guest = edit = null;
    asking = '';
    shut(true);
  }
  async function open() {
    if (page) return;
    const { el, shut } = In.stage('People and Devices');
    const body = h('div.np-pp-tell', h('p', { role: 'status' }, 'One moment.'));
    el.dataset.people = '';
    el.dataset.hook = 'people-page';
    el.addEventListener('cancel', e => {
      e.preventDefault();
      if (!page) return;
      if (guest) endInvite();
      else if (asking || edit) ask('');
      else close();
    });
    el.append(h('div.np-pp', h('header', h('button.np-pp-back', { type: 'button', onclick: close, dataset: { hook: 'people-back' } }, Parts.icon('left'), 'Farm'), h('h1', 'People and Devices')), body));
    page = { el, shut, body };
    const mine = page;
    try {
      await look();
      if (page === mine) draw();
    } catch (error) {
      if (page === mine) body.replaceChildren(h('p.np-pp-bad', { role: 'alert' }, why(error)));
    }
  }
  const offered = async () => {
    const info = App.syncInfo();
    return info.configured && info.status !== 'signin' && await In.offered();
  };
  // signed out from elsewhere while it stands open: the sign-in page takes its place
  App.on('sync', () => {
    if (page && App.syncInfo().out) close();
  });

  root.LRFPeoplePage = { open, offered };
})(window);
