/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/**
 * Invite links (#278, a trial: the parts that make a link or start over show only with ?invites in the page's address, until
 * the owner has tried them on a second device). An invite is the planner's own address with
 *   #join=<the sync service's address, its passphrase and the farm's name, as base64url JSON>
 * The part after # never reaches a server. It is read once as the page opens and taken out of the address at once, so it is
 * not left in the address bar, a bookmark or a shared tab. The browser it opens in is asked before it connects; once
 * connected, where the cloud holds no plan yet, "Start a new plan…" opens. Nothing here keeps the passphrase: Cloud sync
 * keeps a sign-in token, as when the passphrase is typed (js/sync.js).
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI;
  const { h } = UI;
  const KEY = 'join';

  const trial = () => { try { return new URLSearchParams(root.location.search).has('invites'); } catch (_) { return false; } };
  const b64 = text => btoa(String.fromCharCode(...new TextEncoder().encode(text))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const unb64 = text => new TextDecoder().decode(Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)));

  function cleanName(value) {
    let out = '';
    for (const ch of String(value || '')) {
      const code = ch.charCodeAt(0);
      const bidi = (code >= 0x202a && code <= 0x202e) || (code >= 0x2066 && code <= 0x2069) || code === 0x200e || code === 0x200f;
      if (code > 31 && code !== 127 && !bidi) {
        out += ch;
      }
    }
    return out.trim().slice(0, 40);
  }
  const validAddress = url => (root.LRFSync && typeof root.LRFSync.address === 'function'
    ? root.LRFSync.address(url)
    : /^(https:\/\/[^\s#]+|http:\/\/(127\.0\.0\.1|localhost)(:\d+)?(\/[^\s#]*)?)$/i.test(String(url || '').trim()) ? String(url || '').trim().replace(/\/+$/, '') : '');

  /** The link for a farm's slot: the address of its sync service (with /f/<farm> for a friend's), its passphrase and a name to show. */
  function make(url, passphrase, name) {
    const at = validAddress(url), key = String(passphrase || '');
    if (!at) throw new Error('The service’s address begins https://');
    if (!key) throw new Error('Type the farm’s passphrase.');
    const body = b64(JSON.stringify({ v: 1, u: at, k: key, n: cleanName(name) }));
    return `${root.location.origin}${root.location.pathname}#${KEY}=${body}`;
  }
  /** The invite in the page's address, taken out of it at once; null where there is none or it cannot be read. */
  function take() {
    const hash = String(root.location.hash || '');
    if (!hash.startsWith(`#${KEY}=`)) return null;
    try { root.history.replaceState(null, '', root.location.pathname + root.location.search); } catch (_) { root.location.hash = ''; }
    try {
      const got = JSON.parse(unb64(hash.slice(KEY.length + 2)));
      if (!got || got.v !== 1 || typeof got.u !== 'string' || typeof got.k !== 'string' || !got.k) return null;
      const at = validAddress(got.u);
      if (!at) return null;
      return { url: at, key: got.k, name: typeof got.n === 'string' ? cleanName(got.n) : '' };
    } catch (_) { return null; }
  }

  let asking = false;
  /** Asked, then connected; on a computer where the cloud holds no plan yet and none is here, "Start a new plan…" opens. */
  async function use(invite) {
    if (asking) return false;
    const s = App.sync();
    if (!s) { UI.toast('This copy of the planner cannot use Cloud sync, so the invite was not used.'); return false; }
    if (App.syncInfo().configured) { UI.toast('This browser is already connected to Cloud sync. The invite was not used: disconnect under Backup first to use it.'); return false; }
    const at = validAddress(invite && invite.url);
    if (!at) { UI.toast('The invite could not be read. Ask for a new link.'); return false; }
    const name = cleanName(invite && invite.name);
    let host = '';
    try { host = new URL(at).host; } catch (_) { UI.toast('The invite could not be read. Ask for a new link.'); return false; }
    asking = true;
    try {
      const hasOwnPlan = !App.isSample() && !App.state.unreadable;
      const ok = await UI.confirm({
        title: name ? `Join ${name}?` : 'Join a farm’s plan?',
        body: `This browser connects to the plan kept at ${host}${name ? ` for ${name}` : ''}, so what you plan here is kept there too and reaches your other devices.${hasOwnPlan ? ' This browser already holds a plan of its own, so nothing here will be sent automatically.' : ''} Only join a farm whose link you were sent.`,
        confirmLabel: 'Join',
      });
      if (!ok) return false;
      const now = await s.connect(at, invite.key, '', { invite: true });
      const phone = document.body.classList.contains('phone');
      if (now && now.status === 'empty' && now.holdFirst) {
        UI.toast('Joined, and nothing was sent: the invited farm holds no plan yet, and this browser already holds a plan of its own.');
      } else if (now && now.status === 'empty' && phone) {
        UI.toast('Joined. The farm holds no plan yet. Start your plan at a computer; the phone follows it once it syncs.');
      } else if (now && now.status === 'empty' && App.canStartPlan() && root.LRFStart) {
        UI.toast('Joined. The farm holds no plan yet: start yours.');
        root.LRFStart.open(false, name);
      } else {
        UI.toast('Joined. This browser now keeps its plan in step with the farm’s.');
      }
      return true;
    } catch (error) {
      UI.toast(error && error.kind === 'offline' ? 'The farm’s service could not be reached. Check this device is online, then open the link again.' : `The invite did not work: ${(error && error.message) || 'the service refused it'}. Ask for a new link.`);
      return false;
    } finally {
      asking = false;
    }
  }

  /** "Invite someone…": the farm's address and passphrase typed, the link shown to copy. */
  function inviteDialog() {
    const c = App.syncInfo();
    const url = h('input', { type: 'url', value: c.url || '', 'aria-label': 'Address of the farm’s sync service', dataset: { hook: 'invite-url' } });
    const key = h('input', { type: 'password', autocomplete: 'off', 'aria-label': 'The farm’s passphrase', dataset: { hook: 'invite-key' } });
    const name = h('input', { type: 'text', maxLength: 40, 'aria-label': 'Name of the farm', dataset: { hook: 'invite-name' } });
    const out = h('textarea', { readOnly: true, rows: 3, 'aria-label': 'The invite link', dataset: { hook: 'invite-link' } }), say = h('p', { role: 'status' });
    const build = () => { try { out.value = make(url.value, key.value, name.value); say.textContent = 'Send this link to the grower only: it lets the browser it opens in into that farm’s plan.'; } catch (error) { out.value = ''; say.textContent = error.message; } };
    for (const el of [url, key, name]) el.addEventListener('input', build);
    const copy = h('button.btn.primary', { type: 'button', dataset: { hook: 'invite-copy' }, onclick: async () => { if (!out.value) return; try { await root.navigator.clipboard.writeText(out.value); say.textContent = 'Copied.'; } catch (_) { out.select(); say.textContent = 'Select the link and copy it.'; } } }, 'Copy the link');
    const dialog = h('dialog.dialog', { dataset: { hook: 'invite-dialog' } }, h('h2', 'Invite someone (trial)'),
      h('p', 'A link that connects another browser to a farm’s plan in your sync service with nothing to type. For a friend’s own farm, use its address ending /f/ and its name, and that farm’s passphrase.'),
      h('label.fld', 'Address of the sync service', url), h('label.fld', 'Passphrase', key), h('label.fld', 'Name of the farm (shown to them)', name), out, say,
      h('div.dialog-actions', h('button.btn', { type: 'button', onclick: () => dialog.close() }, 'Close'), copy));
    dialog.addEventListener('close', () => dialog.remove(), { once: true });
    document.body.append(dialog);
    dialog.showModal();
    url.focus();
  }

  function init() {
    // the link is taken out of the address as the page opens, whatever happens next; it is used once the plan is open
    const arrive = () => {
      const hadJoin = String(root.location.hash || '').startsWith(`#${KEY}=`);
      const invite = take();
      if (!invite) {
        if (hadJoin) UI.toast('The invite could not be read. Ask for a new link.');
        return;
      }
      const go = () => { if (!App.state.ready) return false; use(invite); return true; };
      if (!go()) {
        let tries = 0;
        const timer = setInterval(() => { if (go() || ++tries > 120) clearInterval(timer); }, 250);
      }
    };
    arrive();
    root.addEventListener('hashchange', arrive);   // a link opened in a tab that already shows the planner
    if (!trial()) return;
    const menu = document.getElementById('dataMenu'), after = document.getElementById('snapBtn');
    if (!menu || !after) return;
    const closeMenu = () => {
      menu.hidden = true;
      const btn = document.getElementById('dataBtn');
      if (btn) btn.setAttribute('aria-expanded', 'false');
    };
    const invite_ = h('button', {
      type: 'button',
      id: 'inviteBtn',
      dataset: { hook: 'invite-open' },
      onclick: () => {
        closeMenu();
        inviteDialog();
      }
    }, h('b', 'Invite someone…'), h('small', 'A link that connects another browser to a farm’s plan (trial)'));
    const over = h('button', {
      type: 'button',
      id: 'startOverBtn',
      dataset: { hook: 'start-over' },
      onclick: () => {
        closeMenu();
        if (root.LRFStart) root.LRFStart.open(true);
      }
    }, h('b', 'Start over…'), h('small', 'An empty plan in place of this one, the plan kept as a snapshot first (trial)'));
    after.after(invite_, over);
  }

  root.LRFInvite = { init, make, take, use };
})(window);
