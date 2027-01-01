/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Little River Farm Planner — small DOM and formatting helpers shared by the views. */
(function (root) {
  'use strict';
  const E = root.LRFEngine;
  const SVG_NS = 'http://www.w3.org/2000/svg';

  const BAD_PROP = new Set(['innerhtml', 'outerhtml', 'srcdoc', 'insertadjacenthtml']);
  const URL_ATTR = new Set(['href', 'src', 'xlink:href', 'formaction', 'action']);
  /** Allow relative URLs, http(s), blob downloads/photos, and raster data URIs; block javascript:, data:text/html, data:image/svg+xml, etc. */
  function safeUrl(value) {
    const text = String(value).replace(/\p{Cc}+/gu, '').trim();   // a photo is some 15,000 characters: never letter by letter
    if (!text) return true;
    if (/^data:/i.test(text)) return /^data:image\/(jpeg|png|webp|gif|avif);base64,[A-Za-z0-9+/=\s]+$/i.test(text);
    if (/^(https?|blob):/i.test(text)) return true;
    const colon = text.indexOf(':');
    if (colon < 0) return true;
    const cut = text.search(/[/?#]/);
    return cut >= 0 && cut < colon;
  }

  /** h('div.card', {onclick}, child, ...) — a tiny element builder. Text is always set as text. */
  function build(ns, spec, attrs, children) {
    const [tag, ...classes] = spec.split('.');
    const el = ns ? document.createElementNS(ns, tag || 'g') : document.createElement(tag || 'div');
    if (classes.length) el.setAttribute('class', classes.join(' '));
    for (const [key, value] of Object.entries(attrs || {})) {
      if (value == null || value === false) continue;
      const low = key.toLowerCase();
      if (BAD_PROP.has(low)) continue;
      if (low.startsWith('on')) {
        if (typeof value === 'function') el.addEventListener(low.slice(2), value);
        continue;
      }
      if (URL_ATTR.has(low) && !safeUrl(value)) continue;
      if (key === 'style' && typeof value === 'object') { for (const [prop, v] of Object.entries(value)) { if (prop.startsWith('--')) el.style.setProperty(prop, v); else el.style[prop] = v; } }
      else if (key === 'dataset' && typeof value === 'object') Object.assign(el.dataset, value);
      else if (key in el && !ns && key !== 'list' && key !== 'form') { try { el[key] = value; } catch (_) { el.setAttribute(key, value); } }
      else el.setAttribute(key, value === true ? '' : value);
    }
    for (const child of children.flat(Infinity)) {
      if (child == null || child === false) continue;
      el.append(child.nodeType ? child : document.createTextNode(String(child)));
    }
    return el;
  }
  const isAttrs = x => x && typeof x === 'object' && !x.nodeType && !Array.isArray(x);
  const h = (spec, a, ...c) => isAttrs(a) ? build(null, spec, a, c) : build(null, spec, null, [a, ...c]);
  const s = (spec, a, ...c) => isAttrs(a) ? build(SVG_NS, spec, a, c) : build(SVG_NS, spec, null, [a, ...c]);
  const clear = el => { el.replaceChildren(); return el; };
  /** Append, skipping the nulls that conditional sections leave behind. */
  const add = (host, ...nodes) => { host.append(...nodes.flat(Infinity).filter(n => n != null && n !== false)); return host; };
  const $ = id => document.getElementById(id);

  // ── dates and numbers as a grower reads them ──
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const day = d => E.validDate(d) ? `${MONTHS[d.getMonth()]} ${d.getDate()}` : '—';
  /** The engine's words with their days as a grower reads them: 2027-10-18 is Oct 18. */
  const plainDays = text => String(text || '').replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, (all, y, m, d) => `${MONTHS[+m - 1]} ${+d}`);
  /** A bed by its garden and its own name in one line of words, from the planner's label for it ("Front Field · 10"): Front Field 10. A garden whose name ends in a figure would run into the bed's: Field 1, bed 2. */
  const bedSaid = label => String(label || '').replace(/(\d) · (?=\d)/, '$1, bed ').replace(' · ', ' ');
  const dayLong = d => E.validDate(d) ? `${DAYS[d.getDay()]} ${MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}` : '—';
  const span = (a, b) => `${day(a)} – ${day(b)}`;
  // One formatter for each number of decimals, made once: toLocaleString makes a new one at every call, and a screen calls num
  // some thousands of times. What it writes is the same, character for character.
  const numFormats = new Map();
  const numFormat = digits => { let f = numFormats.get(digits); if (!f) { f = new Intl.NumberFormat('en-US', { maximumFractionDigits: digits }); numFormats.set(digits, f); } return f; };
  const num = (n, digits = 0) => n == null || Number.isNaN(+n) ? '—' : numFormat(digits).format(Number(n));
  const feet = n => `${num(n, 1)} ft`;
  /**
   * The words of a heading, a key or a field's name, where the style sheet puts a capital on every word (css/app.css): a unit after a figure or at the
   * end keeps its own letters, "Water 12 min", "Length (ft)", and so does pH. Words that hold no unit come back as they are. The parts are bdi, the
   * element for a name inside other words, so that no style meant for a card's or a key's own spans reaches them.
   */
  const UNIT = /(\d )((?:sq |cu )?ft|lb|oz|kg|g|mg|in\.|in(?=…|$)|min|gal|ppm|psi|mm|cm|am|pm|mS\/cm|mL)(?!\w)|(, |\()((?:sq |cu )?ft|lb|oz|in|gal|ppm|psi|mS\/cm|mL|g)(?=\)?$)|( )(lb\/acre|lb|ft)$|^()(lb|oz)(?= a week)|(^|[\s(])(pH)(?!\w)/;
  function units(words) {
    const parts = typeof words === 'string' ? words.split(UNIT) : [];   // the words, then what stands before a unit and the unit, five ways to find one
    return parts.length > 1 ? h('bdi', parts.map((x, i) => (x && i % 11 && i % 11 % 2 === 0 ? h('bdi', { 'data-own': true }, x) : x))) : words;
  }
  /** A name the grower typed, in a heading or a key that has a capital on every word: it keeps its own letters. before, after: the words round it. */
  const own = (name, before, after) => {
    const el = h('bdi', { 'data-own': true }, name);
    return before || after ? h('bdi', before, el, after) : el;
  };
  /** Words that may hold one of these names, wherever it stands in them. */
  function named(words, names) {
    const name = names.find(n => n && words.includes(n)), at = name ? words.indexOf(name) : -1;
    return name ? own(name, words.slice(0, at), words.slice(at + name.length)) : words;
  }
  const dollars = n => '$' + Math.round(n).toLocaleString('en-US');
  /**
   * A date field whose date is taken when the grower has finished with it. A browser says `change` after every key that leaves
   * a whole date in the field, so a view that draws itself again on `change` took the field away in the middle of a date being
   * typed, and the keys after the first went nowhere. Picked from the calendar: taken at once, as before. Typed (or stepped with
   * the arrow keys): taken when the eighth digit is in (a whole date typed through), on Enter, on leaving the field, or when the
   * pointer moves off the field, which is before any press on a button that the redrawing would have swallowed.
   * `take(value)` is called with the field's value as text. Where taking it draws the view again and the field is replaced by
   * one of the same id, the focus goes to that one (or, on leaving for another field that was replaced, to that field's).
   */
  let dateWaiting = null;   // the one field with a typed date not yet taken: { input, done }
  function dateTyped(input, take) {
    let typing = false, waiting = false, digits = 0;
    const twin = el => (el && el.id && !document.contains(el) ? document.getElementById(el.id) : null);
    const done = to => {
      typing = false; digits = 0;
      if (dateWaiting && dateWaiting.input === input) dateWaiting = null;
      if (!waiting) return;
      waiting = false;
      if (!input.isConnected) return;
      const here = document.activeElement === input;
      take(input.value);
      const next = twin(to) || (here ? twin(input) : null);
      if (next) next.focus();
    };
    input.addEventListener('keydown', e => {
      if (e.key === 'Enter') { done(); return; }
      if (/^\d$/.test(e.key)) digits++;
      if (e.key.length === 1 || e.key.startsWith('Arrow') || e.key === 'Backspace' || e.key === 'Delete') typing = true;
    });
    input.addEventListener('pointerdown', () => { typing = false; digits = 0; });   // a press on the field or its calendar: what follows is a pick, until a key says otherwise
    input.addEventListener('change', () => {
      if (!typing) { waiting = false; take(input.value); return; }
      waiting = true; dateWaiting = { input, done };
      if (digits >= 8) done();
    });
    input.addEventListener('blur', e => done(e.relatedTarget));
    return input;
  }
  if (typeof document !== 'undefined') document.addEventListener('pointermove', e => { if (dateWaiting && e.target !== dateWaiting.input) dateWaiting.done(); }, true);
  /** ISO week number, the planning unit growers schedule by. */
  function isoWeek(d) {
    const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())), dow = t.getUTCDay() || 7;
    t.setUTCDate(t.getUTCDate() + 4 - dow);
    return Math.ceil(((t - Date.UTC(t.getUTCFullYear(), 0, 1)) / 86400000 + 1) / 7);
  }
  /** Readable ink for text on a crop colour (WCAG 2.1 crossover between #14231c and #ffffff is L ≈ 0.21). */
  function inkOn(hex) {
    const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex || '');
    if (!m) return '#14231c';
    const [r, g, b] = [1, 2, 3].map(i => parseInt(m[i], 16) / 255).map(v => v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.21 ? '#14231c' : '#ffffff';
  }

  // ── toast with an optional action (Undo) ──
  let toastTimer = null;
  let toastStep = undefined;
  let toastSeq = 0;
  // While the card is open (card.js, behind its tick) the answer to an action is said on the card: the one answer (DESIGN.md, rule 3)
  const answerers = [];
  function topStep() {
    const app = root.LRFApp;
    const list = app && app.state && app.state.undo;
    return list && list.length ? list[list.length - 1] : null;
  }
  function isUndoAction(a) {
    const app = root.LRFApp;
    return !!a && !!app && a.run === app.undo;
  }
  function hideToast(drop) {
    clearTimeout(toastTimer);
    toastTimer = null;
    toastStep = undefined;
    const host = document.getElementById('toast');
    if (!host) return;
    host.classList.remove('show');
    try { if ('hidePopover' in host && host.matches(':popover-open')) host.hidePopover(); } catch (_) {}
    if (drop) clear(host);
  }
  /** Drop any step-bound toast once its step is no longer the last undoable change (#483). */
  function syncToast() {
    if (toastStep !== undefined && topStep() !== toastStep) {
      hideToast(true);
    }
  }
  /** `action` is one { label, run } or a list of them: Undo first, then what the answer offers to do next (L3: the grower's own days typed
   *  for a crop offer its varieties and its plantings; a later step that closes a sowing offers to take its seed off stock). The card
   *  takes the whole answer, every button with it. */
  // A message showing when a window opens stays above it: a modal window enters the top layer after the message, so the message is
  // put back on top (DESIGN.md, rule 3: one answer, not hidden under a window).
  if (root.HTMLDialogElement && !root.HTMLDialogElement.prototype.showModal.__lrfToast) {
    const open = root.HTMLDialogElement.prototype.showModal;
    const modalStack = [];
    const topModal = () => {
      while (modalStack.length && (!modalStack[modalStack.length - 1].isConnected || !modalStack[modalStack.length - 1].open)) modalStack.pop();
      return modalStack[modalStack.length - 1] || null;
    };
    const restack = function () {
      const opener = document.activeElement;
      const prior = modalStack.indexOf(this);
      if (prior >= 0) modalStack.splice(prior, 1);
      modalStack.push(this);
      const restore = () => {
        const pos = modalStack.indexOf(this);
        if (pos >= 0) modalStack.splice(pos, 1);
        if (this.classList.contains('find')) return;
        const top = topModal() || document.querySelector('dialog[open]');
        const active = document.activeElement;
        if (active && active !== document.body && active !== document.documentElement && !this.contains(active)) return;
        // the page under the window may have been drawn again meanwhile: the same key then stands there anew
        const from = opener && opener.id && !opener.isConnected ? document.getElementById(opener.id) : opener;
        let target = from && from.isConnected && !from.closest('[hidden]') && from.checkVisibility() ? from : null;
        if (top && (!target || !top.contains(target))) return;
        if (target && typeof target.focus === 'function') target.focus();
      };
      this.addEventListener('close', restore, { once: true });
      open.call(this);
      const t = document.getElementById('toast');
      try { if (t && t.classList.contains('show') && t.matches(':popover-open')) { t.hidePopover(); t.showPopover(); } } catch (_) { /* no popover: the message keeps its z-index */ }
    };
    restack.__lrfToast = true;
    root.HTMLDialogElement.prototype.showModal = restack;
    root.__lrfTopModal = topModal;
  }
  function toast(message, action) {
    const actions = [].concat(action || []).filter(Boolean);
    if (answerers.some(answer => answer(message, actions))) return;
    const host = document.getElementById('toast');
    if (!host) return;
    if ('showPopover' in host && !host.hasAttribute('popover')) host.setAttribute('popover', 'manual');
    const boundStep = actions.some(isUndoAction) ? topStep() : undefined;
    const seq = ++toastSeq;
    toastStep = boundStep;
    clear(host).append(h('span', message));
    const actionButton = a => {
      const undoHere = isUndoAction(a);
      return h('button.toast-action', {
        type: 'button',
        dataset: { hook: 'toast-action' },
        onclick: () => {
          if (toastSeq === seq) hideToast(true);
          if (undoHere) {
            if (root.LRFApp) root.LRFApp.undo({ forStep: boundStep });
          } else {
            a.run();
          }
        }
      }, a.label);
    };
    for (const a of actions) host.append(actionButton(a));
    try { if ('showPopover' in host && !host.matches(':popover-open')) host.showPopover(); } catch (_) {}
    host.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => hideToast(boundStep !== undefined), toastFor(actions.length));
  }
  /** How long an answer stands, by how many buttons it carries: the toast's, and the card's for one with more than one button. */
  const toastFor = n => (n > 1 ? 14000 : n ? 9000 : 4200);

  /** In-page confirmation (the page's frame has no window.confirm). */
  function confirm({ title, body, confirmLabel = 'Confirm', danger = false, detail = null }) {
    return new Promise(resolve => {
      const done = value => { dialog.close(); dialog.remove(); resolve(value); };
      const dialog = h('dialog.dialog', { oncancel: e => { e.preventDefault(); done(false); } },
        h('h2', title), h('p', body), detail,
        h('div.dialog-actions',
          h('button.btn', { type: 'button', onclick: () => done(false) }, 'Cancel'),
          h('button.btn' + (danger ? '.danger' : '.primary'), { type: 'button', onclick: () => done(true) }, confirmLabel)));
      document.body.append(dialog);
      dialog.showModal();
    });
  }

  /** "?": the round button that opens a hint under it (DESIGN.md, the frame). What a page used to say in a standing paragraph is said
   *  here, with what else the caller hands over (a page's figures in full), and what each of the page's own controls does: the
   *  words a control otherwise shows only to a pointer held over it. `lead` and `more` may be functions, read when it opens;
   *  `lead` may give an element in place of a sentence, where what it says has parts (the Forecast page's);
   *  `from` is the element whose controls are listed, or a function that gives it. One hint is open at a time.
   *  `opts`: `id` for the button (its card is that id with "Card"), `label` for what it is called, `cols` for a card in two
   *  columns (a name, and what it does), where the rows are the whole of it, `hook` for the checks (on the button), `card` the card's own
   *  (`{ hook: '…' }`). A row's second part may hold a button: pressing one closes the card, since what it opens takes its place. */
  let hintOpen = null;
  function help(lead, from, more, opts = {}) {
    const btn = h('button.help-btn', { type: 'button', id: opts.id || null, 'aria-label': opts.label || 'What this page is for', 'aria-expanded': 'false', dataset: opts.hook ? { hook: opts.hook } : {} }, '?');
    let box = null;
    let mountDlg = null;
    const away = e => {
      if (!box) return;
      if (!btn.isConnected || !box.isConnected || (!box.contains(e.target) && !btn.contains(e.target))) close();
    };
    const key = e => {
      if (!box) return;
      if (!btn.isConnected || !box.isConnected) {
        close();
        return;
      }
      if (e.key === 'Escape') {
        const topDlg = (root.__lrfTopModal && root.__lrfTopModal()) || document.querySelector('dialog[open]');
        if (topDlg && topDlg !== mountDlg) return;
        e.preventDefault();
        e.stopPropagation();
        close();
        btn.focus();
      }
    };
    function close() {
      if (!box) return;
      box.remove();
      box = null;
      hintOpen = null;
      btn.setAttribute('aria-expanded', 'false');
      document.removeEventListener('pointerdown', away, true);
      document.removeEventListener('keydown', key, true);
      if (mountDlg) {
        mountDlg.removeEventListener('close', close);
        mountDlg = null;
      }
    }
    btn.addEventListener('click', () => {
      if (box) { close(); return; }
      if (hintOpen) hintOpen();
      const text = typeof lead === 'function' ? lead() : lead, host = typeof from === 'function' ? from() : from, extra = (typeof more === 'function' ? more() : more) || [];
      const shown = el => !!(el.offsetWidth || el.offsetHeight) && !el.closest('table, [hidden]');
      // a set of like controls (a garden each, a bed each) is said once, by the name and words its group gives (data-help-group, data-help-text)
      const groups = host ? [...host.querySelectorAll('[data-help-group]')].filter(el => el.dataset.helpGroup && shown(el)).map(el => [el.dataset.helpGroup, el.dataset.helpText || '']) : [];
      const said = host ? [...host.querySelectorAll('button[title], select[title], input[title], summary[title], a[title]')].filter(el => el !== btn && el.title && shown(el) && !el.closest('[data-help-group]'))
        .map(el => [(el.getAttribute('aria-label') || el.textContent || el.placeholder || '').trim().replace(/\s+/g, ' ').slice(0, 48), el.title]) : [];
      const rows = [...extra, ...groups, ...said].filter(([name], i, all) => name && all.findIndex(x => x[0] === name) === i).slice(0, 14);
      box = h('div.hint' + (opts.cols ? '.cols' : ''), { role: 'note', id: opts.id ? opts.id + 'Card' : null, dataset: opts.card || {} }, text ? (text.nodeType ? text : h('p', text)) : null, rows.length ? h('dl', rows.map(([name, what]) => [h('dt', name), h('dd', what)])) : null);
      box.addEventListener('click', e => { if (e.target.closest('button')) close(); });
      const mount = btn.closest('dialog[open]') || document.body;
      mount.append(box);
      const r = btn.getBoundingClientRect();
      const w = box.offsetWidth;
      const bh = box.offsetHeight;
      const below = high() - r.bottom - 18;
      const above = r.top - 18;
      box.style.left = Math.round(Math.max(12, Math.min(r.left, root.innerWidth - w - 12))) + 'px';
      if (below < Math.min(bh, 180) && above > below) {
        const maxH = Math.max(120, above - 6);
        box.style.maxHeight = Math.round(maxH) + 'px';
        box.style.top = Math.round(Math.max(12, r.top - Math.min(bh, maxH) - 6)) + 'px';
      } else {
        box.style.top = Math.round(r.bottom + 6) + 'px';
        box.style.maxHeight = Math.round(Math.max(120, high() - r.bottom - 24)) + 'px';
      }
      btn.setAttribute('aria-expanded', 'true');
      hintOpen = close;
      if (mount !== document.body) {
        mountDlg = mount;
        mountDlg.addEventListener('close', close);
      }
      document.addEventListener('pointerdown', away, true);
      document.addEventListener('keydown', key, true);
    });
    return btn;
  }

  /* A control's title, said by the planner's own hint (the card of "?", smaller) in place of the browser's slow box: a quarter second
   * after the pointer comes to rest on it, and at once when the keyboard brings it focus. The title is taken off while the hint
   * stands, so the browser's own never shows, and put back after, so that "?" can still list what each control does. On the Map, the ground of
   * Edit layout, the Timeline, the Forecast and Crop data; a bar of the Timeline has a hint of its own (js/card.js). */
  const TIP_IN = '#mapPage, #mapView, #timelineView, #harvestView, #assumeView', TIP_NOT = '.np-tl-bar, .hint';
  let tip = null, tipFor = null, tipTimer = 0;
  function tipOff() {
    clearTimeout(tipTimer);
    if (tip) { tip.remove(); tip = null; }
    if (tipFor) { if (tipFor.lrfTip && !tipFor.hasAttribute('title')) tipFor.setAttribute('title', tipFor.lrfTip); tipFor.lrfTip = null; tipFor = null; }
  }
  function tipOn(el, soon) {
    if (el === tipFor) return;
    tipOff();
    const text = el.getAttribute('title');
    if (!text) return;
    tipFor = el; el.lrfTip = text; el.removeAttribute('title');
    tipTimer = setTimeout(() => {
      if (tipFor !== el || !el.isConnected) return;
      const tag = el.hasAttribute('data-tag') && /^(.*): (.*)$/.exec(text);   // "Tomatoes, week of Sep 13: 42 lb" with the figure first and large, over the week it is of
      tip = tag ? h('div.hint.tip.np-tag', { role: 'tooltip', 'aria-label': text, dataset: { hook: 'tip' } }, h('b', tag[2]), h('small', tag[1])) : h('div.hint.tip', { role: 'tooltip', dataset: { hook: 'tip' } }, text);
      document.body.append(tip);
      const r = el.getBoundingClientRect(), w = tip.offsetWidth, ht = tip.offsetHeight;
      if (tag) { tip.style.left = Math.round(Math.max(12, Math.min((r.left + r.right - w) / 2, root.innerWidth - w - 12))) + 'px'; tip.style.top = Math.round(r.top - ht - 6) + 'px'; return; }
      tip.style.left = Math.round(Math.max(12, Math.min(r.left, root.innerWidth - w - 12))) + 'px';
      tip.style.top = Math.round(r.bottom + 6 + ht > high() - 12 ? Math.max(12, r.top - ht - 6) : r.bottom + 6) + 'px';
    }, soon || el.hasAttribute('data-tag') ? 0 : 250);
  }
  const tipTarget = t => { const el = t && t.closest ? t.closest('[title]') : null; return el && el.closest(TIP_IN) && !el.closest(TIP_NOT) ? el : null; };
  document.addEventListener('pointerover', e => { if (e.pointerType === 'touch') return; const el = tipTarget(e.target); if (el) tipOn(el); else if (tipFor && !tipFor.contains(e.target)) tipOff(); }, true);
  document.addEventListener('pointerout', e => { if (tipFor && !(e.relatedTarget && tipFor.contains(e.relatedTarget))) tipOff(); }, true);
  // on focus only when the keyboard brought it (a press into a box is focus-visible too, and the hint stood over the rows below while
  // typing); and gone at the first key
  let byKeys = false;
  document.addEventListener('pointerdown', () => { byKeys = false; tipOff(); }, true);
  document.addEventListener('focusin', e => { const el = tipTarget(e.target); if (el && byKeys) tipOn(el, true); }, true);
  document.addEventListener('focusout', tipOff, true);
  document.addEventListener('keydown', e => {
    // a focus the keyboard moves (Tab, an arrow between controls) brings the hint; any other key (Enter, a figure typed) means the next
    // focus is the planner's own, given back after it draws the page again, and brings none
    if (e.key === 'Tab' || (e.key.startsWith('Arrow') && !e.target.matches('input, textarea, select'))) byKeys = true;
    // an arrow in a box or a drop-down changes its value, and the page drawn again gives the focus back: that brings none either
    else if (e.key !== 'Shift' && (!e.key.startsWith('Arrow') || e.target.matches('input, textarea, select'))) byKeys = false;
    // any other key takes it away: one typed into a box, Escape, or a key that opens something over it (Find's Ctrl+K and "/")
    if (tip && e.key !== 'Tab' && e.key !== 'Shift') tipOff();
  }, true);

  /**
   * A crop's name as a grower says it in a list of crops: many of them, and the kind before the word ("Tomatoes, grape" is Grape tomatoes,
   * "Cucumber (Snack)" Snack cucumbers). For a list only: the plan keeps the name it was given. Only a word known here is made many; any
   * other name stands as it is, so an unusual one is never spelled wrong. `Crop · Thing` keeps its thing. How a crop stands is no part of
   * its name: "Sunflower, single" is every sunflower grown for cutting, and "Raspberry (perennial stand)" is Raspberries.
   */
  const MANY = { tomato: 'tomatoes', potato: 'potatoes', radish: 'radishes', squash: 'squash', onion: 'onions', shallot: 'shallots', pepper: 'peppers', cucumber: 'cucumbers', eggplant: 'eggplants', carrot: 'carrots',
    beet: 'beets', turnip: 'turnips', leek: 'leeks', scallion: 'scallions', bean: 'beans', pea: 'peas', melon: 'melons', pumpkin: 'pumpkins', strawberry: 'strawberries', raspberry: 'raspberries',
    blackberry: 'blackberries', blueberry: 'blueberries', sunflower: 'sunflowers', zinnia: 'zinnias', dahlia: 'dahlias', snapdragon: 'snapdragons', tulip: 'tulips', peony: 'peonies', anemone: 'anemones', chard: 'chard' };
  function cropName(name) {
    const [crop, ...thing] = String(name || '').trim().split(' · '), said = /^([^,(]+?)\s*(?:,\s*([^,()]+)|\(([^,()]+)\))$/.exec(crop), kind = said && (said[2] || said[3]).trim(), base = said ? said[1] : crop;
    const words = base.split(/\s+/), last = words[words.length - 1].toLowerCase(), known = MANY[last] || (Object.values(MANY).includes(last) ? last : '');
    if (!known || /^micro\b/i.test(crop)) return String(name || '').trim();   // a tray crop is one thing: Micro - Pea
    const all = [kind && !/^(single|perennial stand)$/i.test(kind) ? kind : '', ...words.slice(0, -1), known].filter(Boolean).join(' ').toLowerCase();
    return [all.charAt(0).toUpperCase() + all.slice(1), ...thing].join(' · ');
  }
  /** One of them, for a word before "beds": "Tomatoes" and "Tomato (trellised)" are tomato, "Tomato, cherry" cherry tomato. */
  function cropOne(name) {
    const words = cropName(String(name || '').replace(/\s*\(trellised\)/i, '')).split(' · ')[0].split(' '), last = words.pop(), one = Object.keys(MANY).find(w => MANY[w] === last.toLowerCase());
    return [...words, one || last].join(' ');
  }

  /** How far down the window the planner reaches. A guest's ends where the strip under it begins (js/guestlog.js), and what is placed by the window is kept above it. */
  function high() {
    const strip = document.querySelector('.np-guest-strip');
    return root.innerHeight - (strip ? strip.offsetHeight : 0);
  }
  root.LRFUI = { $, high, h, s, clear, add, day, dayLong, plainDays, bedSaid, span, num, feet, units, own, named, dollars, cropName, cropOne, dateTyped, isoWeek, inkOn, toast, hideToast, toastFor, syncToast, answerHere: fn => { answerers.push(fn); }, confirm, help, MONTHS, DAYS };
})(window);
