/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* The way in (#1796): one page with large words over a farm that moves, whose two keys change in place (docs/design/sign-in/round-5).
 *
 * It stands before the planner in a browser that holds no farm, and over a farm that was signed out from another device. It shows only at the
 * planner's own address, and only while the service says that signing in is open (GET /code).
 *
 *   LRFSignIn.begin()       before the planner is used: null at once where no signing in is due, or, once somebody is in, what the new farm's
 *                           setup is to begin with: { look: an address } or { here: true }
 *   LRFSignIn.offered()     whether the service takes sign-ins of this kind
 *   LRFSignIn.stage(label)  the ground both this page and People and Devices stand on: { el, shut(fly) }
 *   LRFSignIn.wayName()     what this device calls knowing its owner: Face ID, Touch ID, Windows Hello
 *   LRFSignIn.makeWay()     this device is to know its owner from here on (a passkey)
 *   LRFSignIn.forgetWay()   and it no longer is
 *   LRFSignIn.signOut()     this device closes the farm, once that is said yes to. Whatever carries data-signout shows while it can
 *   LRFSignIn.link(at, invite), .growerLink(grower), .device()
 *
 * Four things arrive in the page's address, and leave it at once: #in=<ticket>.<code>, the key in a mailed code; #join=<farm or ->.<id>.<key>,
 * an invitation; #grow=<id>.<key>, a grower's own link to a farm of their own; and ?code=&state=, Google sending somebody back. What stands after # never reaches a server.
 * ?passphrase in the address opens the planner without this page, for a farm that is still opened by its passphrase. It opens nothing on a
 * device that was signed out.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp;
  const UI = root.LRFUI;
  const Parts = root.LRFParts;
  const { h, s } = UI;
  const HOME = 'https://planner.farmerjosh.com';
  const OLD = 'https://loftyendeavors.github.io';   // where the planner was before. What a browser keeps there can't be read at HOME, so a device signs in once more
  const SERVICE = 'https://lrf-plan-sync.thelittleriverfarmcapecod.workers.dev';
  const at = root.location.origin === HOME ? SERVICE : '';
  // What a grower who starts a farm agrees to: the version kept with their farm, and where it stands. No new farm is started while there is none.
  const TERMS = { version: '1', page: 'privacy.html#terms' };
  const KNOWN = 'lrf-next:way';   // this device's owner and farm, and whether the device knows them: what the greeting says
  const ASKED = 'lrf-next:way-asked';   // the offer to know its owner was answered here
  const MAILED = 'lrf-next:mailed';   // the last code asked for on this device, and for which address: the button in the mail names it
  const GIFT = 'lrf-next:gift';   // the grower's own link this browser was opened by, until an address has taken it up: { id, key, name, by }
  const GOOGLE = 'lrf-next:google';   // what goes with the answer Google sends back; only as long as the tab
  const CAME = 'lrf-next:came';   // what came in the address, kept over the one reload that hands the plan to this window; only as long as the tab
  const MOVED = 'lrf-next:moved';   // the day the way to the new address was put off
  const PLAN = 'Plan the beds, work the day, sell the harvest.';
  const calm = root.matchMedia('(prefers-reduced-motion: reduce)');

  const read = (where, key) => {
    try {
      return JSON.parse(root[where].getItem(key)) || null;
    } catch (_) {
      return null;
    }
  };
  const write = (where, key, value) => {
    try {
      if (value) root[where].setItem(key, JSON.stringify(value));
      else root[where].removeItem(key);
    } catch (_) { /* it is asked again the next time */ }
  };
  const b64 = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const bytes = text => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));

  // ── this device ──
  const agent = root.navigator.userAgent;
  // an iPad says it is a Mac, and is told apart by its screen, which is touched
  const KIND = /iPhone/.test(agent) ? 'iPhone' : /iPad/.test(agent) || (/Macintosh/.test(agent) && root.navigator.maxTouchPoints > 1) ? 'iPad' : /Android/.test(agent) ? 'Android phone' : /Windows/.test(agent) ? 'Windows computer'
    : /CrOS/.test(agent) ? 'Chromebook' : /Macintosh/.test(agent) ? 'Mac' : 'Computer';
  const device = () => KIND;
  const wayName = () => ({ iPhone: 'Face ID', iPad: 'Face ID', Mac: 'Touch ID', 'Windows computer': 'Windows Hello' })[KIND] || 'Your Fingerprint';
  /** Can this device know its owner by itself? */
  const knows = async () => {
    try {
      return !!at && await root.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
    } catch (_) {
      return false;
    }
  };

  // ── what came in the address ──
  function arrived() {
    if (!at) return null;
    const { hash, search, pathname } = root.location;
    const asked = new URLSearchParams(search);
    const mailed = /^#in=([\w-]{43})\.(\d{6})$/.exec(hash);
    const invited = /^#join=(-|[a-z0-9-]{1,60})\.([a-z0-9]{12})\.([\w-]{20,60})$/.exec(hash);
    const grower = /^#grow=([a-z0-9]{12})\.([\w-]{43})$/.exec(hash);
    const google = asked.has('state') && (asked.has('code') || asked.has('error'));
    if (!mailed && !invited && !grower && !google) return null;
    root.history.replaceState(null, '', pathname);
    if (mailed) return { mailed: { ticket: mailed[1], code: mailed[2] } };
    if (invited) return { invited: { farm: invited[1] === '-' ? '' : invited[1], id: invited[2], key: invited[3] } };
    if (grower) return { grower: { id: grower[1], key: grower[2] } };
    const kept = read('sessionStorage', GOOGLE);
    write('sessionStorage', GOOGLE, null);
    // an answer to somebody else's asking would sign this browser in to their farm
    return { google: kept && kept.state === asked.get('state') && asked.get('code') ? { ticket: kept.ticket, code: asked.get('code') } : { stopped: true } };
  }
  const link = (base, invite) => {
    const farm = /\/f\/([a-z0-9-]+)$/.exec(base);
    return `${HOME}/#join=${farm ? farm[1] : '-'}.${invite.id}.${invite.key}`;
  };
  const growerLink = grower => `${HOME}/#grow=${grower.id}.${grower.key}`;
  let arrival = arrived() || (at && read('sessionStorage', CAME));
  write('sessionStorage', CAME, null);
  const note = read('localStorage', 'lrf-next:sync') || {};
  // asked as the page loads, so that the answer is there by the time the planner is. No answer, as without a signal, is asked for again
  const NONE = { open: false, google: false, passkey: false };
  const look = () => fetch(`${SERVICE}/code`, { cache: 'no-store', signal: AbortSignal.timeout(8000) }).then(r => (r.ok ? r.json() : NONE)).then(said => ({ open: said.open === true, google: said.google === true, passkey: said.passkey === true }), () => {
    ways = null;
    return NONE;
  });
  let ways = at && (arrival || note.out || !note.token) && !read('localStorage', 'lrf-crew') ? look() : null;
  const asking = () => ways || (ways = look());
  const offered = async () => !!at && (await asking()).open;

  // ── the ground ──
  const TIMES = [[5, 'night'], [10, 'morning'], [17, 'midday'], [21, 'evening'], [24, 'night']];
  const FILES = { morning: 'dawn', midday: 'day', evening: 'dusk', night: 'night' };
  const time = () => TIMES.find(([end]) => new Date().getHours() < end)[1];
  const src = (shape, name) => `pictures/signin-${shape}-${name}.webp`;
  function stage(label) {
    const canvas = h('canvas.np-si-field', { role: 'img', 'aria-label': 'A farm on a small river: planted terraces, hoop houses, a boat, and the bay beyond' });
    // a dialog, so that the planner under it can't be reached, and a phone's Back is heard by it
    const el = h('dialog.np.np-si', { 'aria-label': label }, canvas);
    for (const open of document.querySelectorAll('dialog[open]')) open.close();   // a window of the planner's own would lie over it
    document.body.append(el);
    el.showModal();
    /** No graphics card, or no picture: one that stands still. */
    const flat = () => canvas.replaceWith(h('img.np-si-field', { src: src(root.innerWidth / root.innerHeight < 0.95 ? 'tall' : 'wide', FILES[time()]), alt: '', dataset: { on: '' } }));
    const film = root.LRFSignInFilm(canvas, { time: time(), still: calm.matches, src, ready: () => (canvas.dataset.on = ''), fail: flat });
    if (!film.ok) flat();
    let left = false;
    /** The planner's own keys (Ctrl+S saves the plan to a file, Ctrl+K finds in it) do nothing under this page. */
    const keys = e => {
      e.stopPropagation();
      if ((e.ctrlKey || e.metaKey) && /^[ks]$/i.test(e.key)) e.preventDefault();
    };
    root.addEventListener('keydown', keys, true);
    // a browser lets a second Escape through whatever the page answers
    el.addEventListener('close', () => {
      if (!left && el.isConnected) el.showModal();
    });
    /** fly: the farm comes nearer as it opens */
    function shut(fly) {
      left = true;
      root.removeEventListener('keydown', keys, true);
      const go = () => {
        el.close();
        el.remove();
        if (film.ok) film.stop();
      };
      if (!fly || calm.matches) {
        go();
        return;
      }
      if (film.ok) film.enter();
      el.dataset.leaving = '';
      root.setTimeout(() => {
        el.dataset.gone = '';
        root.setTimeout(go, 450);
      }, 950);
    }
    return { el, shut };
  }
  const svg = (d, look) => s('svg', { class: 'np-icon', viewBox: '0 0 24 24', 'aria-hidden': 'true', ...look }, s('path', { d }));
  const FACE = 'M3 8V5a2 2 0 0 1 2-2h3M16 3h3a2 2 0 0 1 2 2v3M21 16v3a2 2 0 0 1-2 2h-3M8 21H5a2 2 0 0 1-2-2v-3M9 9v1.5M15 9v1.5M12 9v4h-1M9 16c1.8 1.3 4.2 1.3 6 0';
  const face = () => svg(FACE);
  const google = () => s('svg', { class: 'np-icon', viewBox: '0 0 48 48', 'aria-hidden': 'true', 'data-google': '' },
    s('path', { fill: '#EA4335', d: 'M24 9.5c3.5 0 6.7 1.2 9.2 3.6l6.900-6.900C35.900 2.400 30.500 0 24 0 14.600 0 6.500 5.400 2.600 13.200l8 6.200C12.400 13.700 17.700 9.500 24 9.500z' }),
    s('path', { fill: '#4285F4', d: 'M47 24.600c0-1.600-.2-3.100-.4-4.600H24v9h12.900c-.6 3-2.200 5.500-4.800 7.200l7.700 6C44.400 38 47 32 47 24.600z' }),
    s('path', { fill: '#FBBC05', d: 'M10.500 28.600a14.500 14.500 0 0 1 0-9.200l-8-6.200a24 24 0 0 0 0 21.600z' }),
    s('path', { fill: '#34A853', d: 'M24 48c6.500 0 11.900-2.100 15.900-5.800l-7.700-6c-2.200 1.500-4.900 2.300-8.200 2.300-6.300 0-11.600-4.200-13.500-9.900l-8 6.200C6.500 42.600 14.600 48 24 48z' }));

  // ── the page ──
  let page = null;   // { el, shut, say, act, fine, done, back }
  // kept over a reload: a phone drops the page while the mail is read, and the button in the mail opens another window
  let gift = null;
  const hold = link => {
    gift = link;
    write('localStorage', GIFT, link);
  };
  let from = null;   // what a new farm's setup begins with
  const sync = () => App.sync();
  const key = (label, press, { look: is = 'side', icon, hook } = {}) => h('button.np-si-key', { type: 'button', dataset: { look: is, hook }, onclick: press }, icon, label);
  /** The words and the two rows of keys. Both rows are there in every state, so nothing under the thumb moves. */
  function show(title, line, rows, fine) {
    page.turn += 1;
    page.busy = false;
    page.say.replaceChildren(h('h1', title), h('p', { dataset: { hook: 'signin-line' } }, line));
    page.act.replaceChildren(...rows.filter(Boolean));
    page.fine.replaceChildren(fine || '');
    const box = page.act.querySelector('input');
    if (box) box.focus({ preventScroll: true });
  }
  function tell(text, bad = true) {
    const line = page.say.querySelector('p');
    line.textContent = text;
    line.toggleAttribute('data-bad', bad);
    line.setAttribute('role', bad ? 'alert' : 'status');
  }
  const why = error => (error && error.kind === 'offline' ? 'There is no connection right now. Try again when there is.' : (error && error.message) || 'That did not work. Try again.');
  /** One thing at a time: a second press while the first is under way does nothing, and an answer to a page that has gone is not heard. */
  async function run(work, failed) {
    if (!page || page.busy) return;
    const { turn } = page;
    page.busy = true;
    page.act.setAttribute('aria-busy', 'true');
    try {
      await work(() => !!page && page.turn === turn);
    } catch (error) {
      if (page && page.turn === turn && gift && error.kind === 'invite') ended(error);
      else if (page && page.turn === turn) (failed || (e => tell(why(e))))(error);
    } finally {
      if (page) {
        page.busy = false;
        page.act.removeAttribute('aria-busy');
      }
    }
  }
  const line = (input, label, press) => h('form.np-si-line', { novalidate: true, onsubmit: e => {
    e.preventDefault();
    press(input);
  } }, input, h('button', { type: 'submit', 'aria-label': label }, Parts.icon('to')));

  async function start() {
    const now = await asking();
    if (!page) return;
    if (gift) {
      gifted(now);
      return;
    }
    const rows = doors(now);
    if (page.back) rows.push(key('Back', leave));
    if (page.closed) {
      // a window that may not write can't keep a sign-in
      if (App.windowState()) rows.splice(0, rows.length, key('Sign In Here', () => App.useThisWindow(), { look: 'main', hook: 'signin-window' }));
      show('Signed Out', `This ${device()} was signed out of ${farmName()}. Sign in to open it again. What it had not sent yet is kept until then.`, rows);
    } else show('See the Season Coming', PLAN, rows);
  }
  function doors(now) {
    const mail = key('Use Email', address, { look: now.google ? 'side' : 'main', hook: 'signin-email' });
    return now.google ? [key('Continue with Google', toGoogle, { look: 'main', icon: google(), hook: 'signin-google' }), mail] : [mail];
  }
  const farmName = () => (read('localStorage', KNOWN) || {}).farm || (App.isSample() ? 'the farm' : (App.state.plan.settings || {}).farm) || 'the farm';

  function toGoogle() {
    run(async mine => {
      const { ticket, state, url } = await sync().byGoogle.ask(at);
      if (!mine() || !String(url).startsWith('https://accounts.google.com/')) return;
      write('sessionStorage', GOOGLE, { ticket, state });
      root.location.assign(url);
      await new Promise(() => {});   // the keys stay shut until the page has gone
    });
  }

  const taken = () => (gift ? { id: gift.id, key: gift.key } : undefined);
  let email = '';
  function address() {
    const box = h('input', { type: 'email', 'aria-label': 'Your email', autocomplete: 'username', autocapitalize: 'off', spellcheck: false, placeholder: 'you@yourfarm.com', value: email, maxLength: 200, dataset: { hook: 'signin-address' } });
    const send = () => {
      email = box.value.trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        tell('That isn’t a whole email address.');
        box.focus();
        return;
      }
      run(async mine => {
        const { ticket } = await sync().byCode.send(at, email, taken());
        write('localStorage', MAILED, { ticket, email });
        if (mine()) numbers(ticket);
      });
    };
    show('Your Email', 'No password. We send you a way in.', [line(box, 'Continue', send), key('Back', start)]);
  }
  /** On the Home Screen a link in the mail opens the browser instead, so there only the numbers are named. */
  const apart = () => root.matchMedia('(display-mode: standalone)').matches || root.navigator.standalone === true;
  function numbers(ticket) {
    const cells = Array.from({ length: 6 }, () => h('i'));
    const box = h('input', { type: 'text', inputMode: 'numeric', autocomplete: 'one-time-code', 'aria-label': 'The six numbers', dataset: { hook: 'signin-code' } });
    const fill = () => cells.forEach((cell, n) => {
      cell.textContent = box.value[n] || '';
      cell.toggleAttribute('data-on', n === Math.min(5, box.value.length));
    });
    box.addEventListener('input', () => {
      box.value = box.value.replace(/\D/g, '').slice(0, 6);
      fill();
      if (box.value.length === 6) {
        run(async mine => {
          const answer = await sync().byCode.check(at, ticket, box.value, device());
          if (mine()) await opened(answer);
        }, error => {
          box.value = '';
          fill();
          tell(why(error));
          box.focus({ preventScroll: true });
        });
      }
    });
    const again = () => run(async mine => {
      ({ ticket } = await sync().byCode.send(at, email, taken()));
      write('localStorage', MAILED, { ticket, email });
      if (!mine()) return;
      box.value = '';
      fill();
      tell('Sent again. Only the newest one works.', false);
      box.focus({ preventScroll: true });
    });
    show('Check Your Email', h('span', gift ? '' : 'If a farm knows ', h('b', email), gift ? ' has mail. Press the button in it, or type its numbers.' : apart() ? ', it has mail. Type the six numbers in it.' : ', it has mail. Press the button in it, or type its numbers.'),
      [h('label.np-si-code', cells, box), h('div.np-si-pair', key('Send Again', again, { hook: 'signin-again' }), key('Change Email', address))]);
    fill();
  }

  // ── somebody is who they say ──
  /** The answer to any way in: the farms it opens, and a pass for a grower who may start one. */
  async function opened({ farms, start: pass, paused }) {
    write('localStorage', MAILED, null);
    hold(null);
    if (paused !== undefined) {
      show('This Farm Is Paused', `${paused || 'Whoever asked you to try the planner'} has paused it. Its plan is kept. Write to ${paused || 'them'} to have it opened again.`, [key('Back', start)]);
      return;
    }
    if (farms.length > 1 || (farms.length && pass && TERMS.version)) await which(farms, pass);
    else if (farms.length) await into(farms[0]);
    else if (!TERMS.version) notYet();
    else where(pass);
  }
  /** Google said who it is, and no farm has named that address. */
  function nobody() {
    show('No Farm Yet', 'No farm knows that address. Try another one you use, or ask whoever runs the farm to invite you.', [key('Use Another Google Account', toGoogle, { look: 'main', icon: google(), hook: 'signin-google' }), key('Use Email', address, { hook: 'signin-email' })]);
  }
  async function into(farm) {
    let info;
    try {
      info = await sync().byCode.enter(at, farm, device());
    } catch (error) {
      if (error.kind !== 'other') throw error;
      another();
      return;
    }
    if (info.status === 'signin') {
      tell('That sign-in did not hold. Try again.');
      return;
    }
    leave(true);
    remember().then(offer);
  }
  /** What the greeting says the next time: told by the farm itself, after it has opened. */
  async function remember() {
    const me = await sync().me.look().catch(() => null);
    const known = read('localStorage', KNOWN) || {};
    if (me) write('localStorage', KNOWN, { ...known, name: me.name || '', farm: App.isSample() ? '' : (App.state.plan.settings || {}).farm || '' });
    return me;
  }
  /** `pass`: somebody on another's farm who was asked to start their own, and hasn't yet. */
  async function which(farms, pass) {
    const notes = await Promise.all(farms.map(farm => sync().byCode.about(at, farm)));
    const said = note => (note ? `${UI.num(note.plantings)} plantings, saved ${UI.day(new Date(note.savedAt))}` : 'Nothing planted yet');
    const rows = farms.map((farm, i) => key(said(notes[i]), () => run(() => into(farm)), { look: i ? 'side' : 'main', hook: 'signin-farm' }));
    if (pass && TERMS.version) rows.push(key('Start My Own', () => where(pass), { hook: 'signin-own' }));
    show('Which Farm?', rows.length > farms.length ? 'Open one you are on, or start your own.' : 'Your address opens more than one.', [h('div.np-si-farms', rows)]);
  }
  /** What a grower agrees to by going on, said wherever a farm can be started: one who was asked by address meets no link's page. */
  const seen = by => h('span', `${by} will see the pages you open, when and on what kind of device, where you stop, any errors and what you write to them. Your plan isn’t shown. Going on agrees to the `, h('a', { href: TERMS.page, target: '_blank', rel: 'noopener' }, 'test terms'), '.');
  /** Where it is, and the setup goes on from there. The farm is made with the yes to this page, once. */
  function where(pass) {
    let made = null;
    const box = h('input', { 'aria-label': 'Street, town and state', autocomplete: 'street-address', placeholder: 'Street, town and state', maxLength: 120, dataset: { hook: 'signin-where' } });
    const go = then => run(async () => {
      made = made || await sync().startFarm(at, pass, '', TERMS.version, device());
      from = then;
      await into(made[0]);
    });
    show('Where Is Your Farm?', 'Scout finds your frosts, then draws your first beds with you.',
      [line(box, 'Find it', () => (box.value.trim() ? go({ look: box.value.trim() }) : box.focus())), key('Use Where I Am', () => go({ here: true }))], seen('Whoever asked you to try the planner'));
  }
  /** This device was signed out of one farm and somebody signs in to another: the first is never mixed into the second. */
  function another() {
    show('Another Farm', `This ${device()} still holds ${farmName()}. Sign in to that farm, or clear it off this ${device()} first. What it had not sent yet would be lost.`,
      [key('Back', start, { look: 'main' }), key('Clear It Off', () => run(clear))]);
  }
  async function clear() {
    const all = await root.indexedDB.databases();
    await Promise.all(all.map(({ name }) => new Promise(done => {
      const ask = root.indexedDB.deleteDatabase(name);
      ask.onsuccess = done;
      ask.onerror = done;
      ask.onblocked = done;
    })));
    root.localStorage.clear();
    root.location.reload();
  }

  // ── the device knows its owner ──
  function hello() {
    const known = read('localStorage', KNOWN);
    const name = { morning: 'Good Morning', midday: 'Good Afternoon' }[time()] || 'Good Evening';
    show(name, `${known.farm || 'Your farm'} is ready${known.name ? `, ${known.name}` : ''}.`, [key('Open My Farm', byFace, { look: 'go', icon: face(), hook: 'signin-face' }), key('Someone Else', start)]);
  }
  function byFace() {
    run(async mine => {
      const { challenge, host } = await sync().byPasskey.ask(at);
      const got = await root.navigator.credentials.get({ publicKey: { challenge: bytes(challenge), rpId: host, userVerification: 'required', timeout: 60000 } });
      const { clientDataJSON, authenticatorData, signature } = got.response;
      const answer = await sync().byPasskey.check(at, { id: got.id, client: b64(clientDataJSON), auth: b64(authenticatorData), signature: b64(signature) }, device());
      if (mine()) await opened(answer);
    }, error => {
      if (error.kind === 'passkey') {   // it was taken off from another device
        write('localStorage', KNOWN, { ...read('localStorage', KNOWN), key: false });
        page.act.replaceChildren(key('Sign In Another Way', start, { look: 'main' }));
      }
      tell(error.name === 'NotAllowedError' ? `${wayName()} was stopped. Press again, or choose Someone Else.` : why(error));
    });
  }
  async function makeWay() {
    const { challenge, host, user } = await sync().passkeys.start();
    const made = await root.navigator.credentials.create({ publicKey: {
      challenge: bytes(challenge), rp: { id: host, name: 'Planner' }, user: { id: new TextEncoder().encode(user.id), name: user.name, displayName: user.name },
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
      authenticatorSelection: { authenticatorAttachment: 'platform', residentKey: 'required', userVerification: 'required' }, attestation: 'none', timeout: 60000
    } });
    const { response } = made;
    const list = await sync().passkeys.add({ id: made.id, client: b64(response.clientDataJSON), auth: b64(response.getAuthenticatorData()), key: b64(response.getPublicKey()), alg: response.getPublicKeyAlgorithm() });
    write('localStorage', KNOWN, { ...read('localStorage', KNOWN), key: true });
    return list;
  }
  /** This device no longer knows its owner, and is not asked again whether it may. */
  function forgetWay() {
    write('localStorage', KNOWN, { ...read('localStorage', KNOWN), key: false });
    write('localStorage', ASKED, true);
  }
  /** Once, after the first sign-in on a device: may it know its owner the next time? */
  async function offer(me) {
    const now = await asking();
    if (!me || !me.id || !now.passkey || (read('localStorage', KNOWN) || {}).key || read('localStorage', ASKED) || !(await knows())) return;
    const shut = () => {
      write('localStorage', ASKED, true);
      bar.remove();
    };
    const turn = h('button', { type: 'button', dataset: { hook: 'way-on' }, onclick: async () => {
      turn.disabled = true;
      try {
        await makeWay();
        shut();
      } catch (error) {
        turn.disabled = false;
        if (error.name !== 'NotAllowedError') words.textContent = why(error);
      }
    } }, 'Turn On');
    const words = h('span', `Open with ${wayName()} next time?`);
    const bar = h('div.np-si-next', { role: 'status', dataset: { hook: 'way-offer' } }, words, turn, h('button', { type: 'button', onclick: shut }, 'No'));
    document.body.append(bar);
  }

  // ── an invitation ──
  async function invited({ farm, id, key: secret }) {
    const base = farm ? `${at}/f/${farm}` : at;
    gift = null;   // another invitation than the grower's own link, which stays kept
    let who;
    try {
      who = await sync().joining.look(base, id, secret);
    } catch (error) {
      show(error.kind === 'offline' ? 'No Connection' : 'This Invitation Has Ended', why(error), [error.kind === 'offline' ? key('Try Again', () => invited({ farm, id, key: secret }), { look: 'main' }) : key('Sign In Instead', start, { look: 'main' })]);
      return;
    }
    if (!page) return;
    // said before the invitation is used, which it can be once: another farm's plan is not opened over the one held here, and a helper's page over none
    if (!App.isSample() && (who.kind !== 'farm' || (out() && App.syncInfo().url !== base))) {
      if (out()) another();
      else show('This Is Not the Phone', `A farm plan of your own is on this ${device()}. Open the invitation on the phone it is for.`, [key('Close', leave, { look: 'main' })]);
      return;
    }
    const place = who.farm || 'the farm';
    const join = () => run(async mine => {
      const got = await sync().joining.use(base, id, secret, device());
      if (got.crew) {
        root.location.hash = root.LRFCrewPhone.link('', { url: base, id: got.crew.id, key: got.crew.key, farm: who.farm }).slice(1);   // js/crewapp.js starts the page again as the helper's
        await new Promise(() => {});
      } else if (mine()) await opened(got);
    });
    show(who.by ? `${who.by} Invited You` : 'You Are Invited', who.kind === 'farm' ? `Open the whole plan of ${place}, and change it too.` : `See the day’s jobs at ${place}, tick them off, write down what you pick.`,
      [key(`Join as ${who.name}`, join, { look: 'go', hook: 'signin-join' }), key(`I’m Not ${who.name}`, () => tell(`Ask ${who.by || 'whoever sent this'} for an invitation in your name.`, false))], 'Nothing to sign up for.');
  }
  // ── a grower's own link ──
  async function grower(link) {
    // said before the link is used up: a new farm is not opened over a plan
    if (!App.isSample()) {
      if (out()) another();
      else show('A Plan Is Here Already', `This ${device()} holds a farm plan. Open the link in another browser, or on another device.`, [key('Close', leave, { look: 'main' })]);
      return;
    }
    if (!TERMS.version) {
      notYet();
      return;
    }
    try {
      hold({ ...link, ...await sync().growers.asked(at, link) });
    } catch (error) {
      if (error.kind === 'invite') ended(error);
      else show('No Connection', why(error), [key('Try Again', () => grower(link), { look: 'main' })]);
      return;
    }
    if (page) await start();
  }
  function ended(error) {
    hold(null);
    show('This Invitation Has Ended', `${why(error)} If it was you who used it, sign in.`, [key('Sign In Instead', start, { look: 'main' })]);
  }
  function gifted(now) {
    const by = gift.by || 'Whoever asked you';
    show('A Farm of Your Own to Try', `${gift.by || 'Somebody'} asked you to try the planner, ${gift.name}.`, [...doors(now), key(`I’m Not ${gift.name}`, () => {
      hold(null);   // or somebody else's ordinary sign-in on this browser would take the place
      start();
    }, { hook: 'signin-not' })],
      seen(by));
  }
  const notYet = () => show('Not Open Yet', 'The planner doesn’t take new farms yet. Whoever asked you to try it will say when.', [key('Back', start)]);
  /** The mail's own key. It waits for a press here, because a mail scanner opens every link it finds. */
  function mailed({ ticket, code }) {
    const last = read('localStorage', MAILED) || {};
    show('Your Farm Is Ready', last.ticket === ticket ? h('span', 'One press, and this device stays signed in as ', h('b', last.email), '.') : 'This was asked for on another device. If that was you, one press opens your farm here too.', [key('Open My Farm', () => run(async mine => {
      const answer = await sync().byCode.check(at, ticket, code, device());
      if (mine()) await opened(answer);
    }, error => {
      tell(why(error));
      page.act.replaceChildren(key('Send a New One', address, { look: 'main' }));
    }), { look: 'go', hook: 'signin-mailed' }), key('Someone Else', start)]);
  }
  async function backFromGoogle({ stopped, ticket, code }) {
    if (stopped) {
      await start();
      tell('Google did not sign you in. Try again, or use your email.');
      return;
    }
    show('One Moment', 'Google has answered. Your farm is opening.', []);
    await run(async mine => {
      const answer = await sync().byGoogle.check(at, ticket, code, device(), taken());
      if (mine()) await opened(answer);
    }, async error => {
      if (error.kind === 'nobody') {
        nobody();
        return;
      }
      if (error.kind === 'mail') address();
      else await start();
      tell(why(error));
    });
  }

  // ── it comes and goes ──
  function open({ closed = false, back = false } = {}) {
    if (page) return page.over;
    const { el, shut } = stage('Sign in');
    const say = h('div.np-si-say', { 'aria-live': 'polite' });
    const act = h('div.np-si-act');
    const fine = h('p.np-si-fine');
    el.dataset.hook = 'signin';
    el.addEventListener('cancel', e => {
      e.preventDefault();
      if (page && page.back) leave();
    });
    el.append(h('div.np-si-brand', h('img', { src: 'icons/icon-192.png', alt: '' }), 'Planner'), h('div.np-si-dock', say, act, fine));
    page = { el, shut, say, act, fine, closed, back, turn: 0, busy: false };
    page.over = new Promise(done => (page.done = done));
    from = null;
    gift = TERMS.version && App.isSample() ? read('localStorage', GIFT) : null;
    asking();
    if (closed) write('localStorage', KNOWN, { ...read('localStorage', KNOWN), key: false });   // its passkey went with it
    if (arrival) meet();
    else if (!closed && (read('localStorage', KNOWN) || {}).key) hello();
    else start();
    return page.over;
  }
  /** What came in the address, on the page that is open. */
  function meet() {
    const came = arrival;
    arrival = null;
    if (came.invited) {
      show('You Are Invited', 'One moment.', []);
      invited(came.invited);
    } else if (came.grower) {
      show('You Are Invited', 'One moment.', []);
      grower(came.grower);
    } else if (came.mailed) mailed(came.mailed);
    else backFromGoogle(came.google);
  }
  function leave(fly) {
    const { shut, done } = page;
    page = null;
    shut(fly === true);
    done(from);
  }
  // ── signing out ──
  const inside = () => !!at && !App.crew && !root.LRFPutAway.on && !App.windowState() && App.syncInfo().configured && App.syncInfo().status !== 'signin' && App.syncInfo().paused === null;   // a paused farm opens for nobody who signs in, so nobody is let out of it
  const drawOut = () => {
    for (const el of document.querySelectorAll('[data-signout]')) el.hidden = !inside();
  };
  async function signOut() {
    if (!await UI.confirm({ title: 'Sign Out?', body: `${(App.state.plan.settings || {}).farm || 'The farm'} closes on this ${device()}. Everything stays saved, and opens again when you sign in.`, confirmLabel: 'Sign Out' })) return;
    try {
      // a farm that knows no address opens by nobody's Google or email: whoever signed out of it would stand outside
      const safe = await named().catch(error => {
        if (error.kind === 'signin' && error.detail?.out) return true;
        throw error;
      });
      if (safe) await sync().signOut();
      else {
        UI.toast('Add your email first, or you could not sign in again.');
        root.LRFPeoplePage.open();
      }
    } catch (error) {
      UI.toast(why(error));
    }
  }
  /** Nobody is in here, or somebody was signed out from elsewhere. */
  const out = () => !!at && App.syncInfo().out;
  /** The sign-in this page once made has run out. The farm is still here and can be worked on, so it is asked once and a key goes back. */
  let asked = false;
  const ranOut = () => !!at && !asked && App.syncInfo().status === 'signin' && !!read('localStorage', KNOWN);
  // ── two windows, and the older address ──
  /** Of two windows the newest one signs in, as the button in the mail opens a new one. What came with it waits out the reload. */
  async function take() {
    write('sessionStorage', CAME, arrival);
    await App.useThisWindow();
    await new Promise(() => {});
  }
  /** Has the farm named an address, so that somebody could sign in to it at the new one? A device that came in by the passphrase has none of its own. */
  async function named() {
    const me = await sync().me.look();
    return !!me.email || (me.owner && (await sync().people.look()).people.some(p => p.email));
  }
  const bare = () => App.isSample() && !App.state.unreadable && !App.syncInfo().configured;
  /** At the older address: a browser that holds nothing goes straight to the new one, and one whose farm is safe in the cloud is shown the way, once somebody could sign in there. */
  async function moved() {
    const today = new Date().toDateString();
    const home = apart();
    if (root.location.origin !== OLD || App.windowState() || !(await asking()).open) return;
    if (bare()) {
      if (home || root.location.hash || root.location.search) return;   // an older invitation is opened where it was sent to
      root.location.replace(`${HOME}/`);
      await new Promise(() => {});
    }
    if (read('localStorage', MOVED) === today) return;
    let bar = null;
    let way = 'The planner has moved to planner.farmerjosh.com. Sign in there once; your farm is waiting.';
    if (home) way = 'The planner has moved. Open planner.farmerjosh.com in your browser and add that one to your Home Screen.';
    /** What was changed a moment ago goes to the cloud first, or the farm would open there without it. */
    async function leaveFor(words) {
      if (!sync().chefBase()) await sync().run('change');
      if (!sync().chefBase()) words.textContent = 'Your last change has not been sent yet. Try again in a moment.';
      else if (home) root.open(HOME, '_blank');
      else root.location.assign(HOME);
    }
    let known = null;
    const tellWay = async () => {
      const safe = App.syncInfo().status === 'in-step';
      if (bar) {
        bar.hidden = !safe && App.syncInfo().status !== 'sending';
        return;
      }
      if (!safe || known) return;
      known = named().catch(() => null);
      const yes = await known;
      if (!yes) {
        if (yes === null) known = null;   // no answer is asked for again
        return;
      }
      const words = h('span', way);
      const go = h('button', { type: 'button', dataset: { hook: 'moved-go' }, onclick: () => leaveFor(words) }, 'Open It');
      const no = h('button', { type: 'button', onclick: () => {
        write('localStorage', MOVED, today);
        bar.remove();
      } }, 'Not Today');
      bar = h('div.np-si-next', { role: 'status', dataset: { hook: 'moved' } }, words, go, no);
      document.body.append(bar);
    };
    tellWay();
    App.on('sync', tellWay);
  }
  async function begin() {
    if (App.crew || root.LRFPutAway.on) return null;
    if (!at) {
      await moved();
      return null;
    }
    const plain = new URLSearchParams(root.location.search).has('passphrase');
    // a window that may not write can't keep a sign-in, and would use up the code or the invitation it came with
    if (App.windowState() === 'window' && (out() ? arrival : !plain && (bare() || (arrival && !App.syncInfo().configured))) && (await asking()).open) await take();
    if (out()) return open({ closed: true });
    if (plain) return null;
    if (arrival && App.syncInfo().configured) {
      arrival = null;
      UI.toast('This browser has a farm open already, so the link was not used.');
      return null;
    }
    if (!arrival && !App.canStartPlan()) return null;
    return (await asking()).open ? open() : null;
  }
  if (at) {
    // a second window only shows the plan and asks the service nothing, and a practice copy likewise: each hears it from the window that was told
    root.addEventListener('storage', e => {
      if (e.key !== 'lrf-next:sync' || page) return;
      let told = null;
      try {
        told = JSON.parse(e.newValue);
      } catch (_) { /* no note that can be read says nothing */ }
      if (told && told.out) root.location.reload();
    });
    for (const what of ['sync', 'plan', 'window', 'phone']) App.on(what, drawOut);
    App.on('sync', () => {
      if (page || !App.state.ready) return;
      if (out()) open({ closed: true });
      else if (ranOut()) {
        asked = true;
        offered().then(yes => yes && !page && open({ back: true }));
      }
    });
    // a newer window took the sign-in over: this one could only open a farm it may not change
    App.on('window', () => {
      if (page && App.windowState()) show('Open in Another Window', 'You can close this one.', [key('Use This Window', () => App.useThisWindow(), { hook: 'signin-window' })]);
    });
    // a link pressed where the planner is open already changes only the end of the address
    root.addEventListener('hashchange', () => {
      const came = arrived();
      if (!came) return;
      arrival = came;
      if (page) meet();
      else begin().then(way => way && root.LRFFarmSetup.begin(way));
    });
  }

  root.LRFSignIn = { begin, offered, stage, svg, face, google, wayName, knows, makeWay, forgetWay, signOut, link, growerLink, device };
})(window);
