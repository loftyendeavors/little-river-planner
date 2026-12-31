/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* A kitchen's own page (#1308, docs/design/kitchens/round-7), behind its name on Kitchens: what it sees, its share, its link and its notes.
 *
 * js/kitchenspage.js reads the links, keeps the keyboard's place and draws this in place of its board while a kitchen is open.
 * What the grower sees here is what the kitchen would see: every amount, price and month is the planner's own sheet for the choices on
 * screen (js/cheflinks.js, buildSheet). Nothing changes for the kitchen before Save. A share is kept in the plan and the choices with the
 * kitchen's page, so one key does two writes, and it says so when only the first went through.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, P = root.LRFParts, K = root.LRFKitchenAsks, Links = root.LRFChefLinks, Promised = root.LRFPromise;
  const { h, num, toast } = root.LRFUI;
  const LONGEST = 1200;   // letters in a note
  const KINDS = [['veg', 'Vegetables'], ['micro', 'Microgreens'], ['flower', 'Flowers']];
  const MODE = { live: 'Live harvest', planned: 'Season planning', library: 'Season planning, all seed' };
  const WHY = { price: 'No price yet', unit: 'Its unit can’t be ordered' };
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const PER = { lb: 'a lb', bunch: 'a bunch', head: 'a head', stem: 'a stem', tray: 'a tray', pint: 'a pint' };
  // pop: the window over the page, 'told', 'share' or 'off'. crop: the crop whose varieties are open. link: the private address, read when it is asked for.
  const st = { id: '', crop: '', pop: '', find: '', tab: 'sees', busy: '', trouble: '', link: '' };
  // By kitchen: a note not sent, and what the grower turned but has not saved, { share, mode, kinds: { id: shown }, hidden: { id: hidden } }.
  // Only that is held, never the whole page, so that what another device saves meanwhile shows here and is not written back to what it was.
  const drafts = new Map(), notes = new Map();
  let host = null, kept = null;
  const plural = (n, one, many = `${one}s`) => `${num(n)} ${n === 1 ? one : many}`;
  const plain = name => name.replace(/^micro\s*[-·–]\s*/i, '').replace(/ \((perennial stand|trellised|single-stem)\)/, '');
  const price = n => `$${Number.isInteger(n) ? num(n) : n.toFixed(2)}`;
  const sorted = list => [...new Set(list)].sort();
  const sameSetup = (a, b) => a.mode === b.mode && String(sorted(a.kinds)) === String(sorted(b.kinds)) && String(sorted(a.hidden)) === String(sorted(b.hidden));

  // ── what is kept, and what is chosen on screen ──
  const buyer = (id = st.id) => host.buyerOf(id);
  const shareOf = c => Math.max(0, Number(c.share) || 0);
  function base(id = st.id) {
    const c = buyer(id), page = host.pageOf(id), set = page?.setup;
    return { mode: set?.mode || (page || shareOf(c) ? 'live' : 'planned'), kinds: [...(set?.kinds || c.chef?.kinds || ['veg', 'micro'])], hidden: [...(set?.hidden || [])], share: shareOf(c) };
  }
  const turned = (was, is) => Object.fromEntries([...new Set([...was, ...is])].filter(x => was.includes(x) !== is.includes(x)).map(x => [x, is.includes(x)]));
  const laid = (was, by) => [...was.filter(x => by[x] !== false), ...Object.keys(by).filter(x => by[x] && !was.includes(x))];
  function now(id = st.id) {
    const was = base(id), own = drafts.get(id);
    return own ? { mode: own.mode ?? was.mode, share: own.share ?? was.share, kinds: laid(was.kinds, own.kinds), hidden: laid(was.hidden, own.hidden) } : was;
  }
  /** Keeps what differs from the page as it is saved. A mode once chosen stays chosen: with no page yet, the saved one follows the share. */
  function hold(id, d) {
    const was = base(id), own = { kinds: turned(was.kinds, d.kinds), hidden: turned(was.hidden, d.hidden) };
    if (d.share !== was.share) own.share = d.share;
    if (d.mode !== was.mode || drafts.get(id)?.mode) own.mode = d.mode;
    drafts.set(id, own);
  }
  function edit(change) {
    const d = structuredClone(now());
    change(d);
    hold(st.id, d);
    st.trouble = '';
    host.draw();
  }
  const choose = part => edit(d => Object.assign(d, part));
  const catalog = d => {
    const { plan, engine } = App.state;
    return Links.catalog(plan, engine, host.model(), d.mode === 'library' ? 'library' : 'planned');
  };

  /**
   * The sheet for these choices, by crop: { lines: what the kitchen could order of it, why: what keeps it off }. Every kind is worked out, so
   * that a kind turned on is known already.
   */
  function sheet(d) {
    const { plan, engine } = App.state;
    if (d.mode !== 'live') return { crops: new Map(), trouble: '' };
    const key = JSON.stringify([st.id, d.share, sorted(d.hidden)]);
    if (kept && kept.id === st.id && kept.engine === engine && kept.key === key) return kept;
    const crops = new Map(), told = [], promises = Promised.list(plan, engine);
    let trouble = '';
    try {
      const customers = plan.customers.map(c => (c.id === st.id ? { ...c, share: d.share } : c));
      const out = Links.buildSheet({ ...plan, customers }, engine, st.id, host.model(), { mode: 'live', hidden: d.hidden, kinds: KINDS.map(([id]) => id) }, told);
      const lines = new Map([...out.crops, ...(out.trays?.mixes || []).map(m => ({ ...m, unit: 'tray', kind: 'micro' }))].map(c => [c.id, { ...c, mondays: out.mondays, ahead: Promised.ofLine(promises, c.id) }]));
      for (const { cropId, id, why } of told) {
        const got = crops.get(cropId) || { lines: [], why: '' };
        if (id) got.lines.push(lines.get(id));
        else got.why = why;
        crops.set(cropId, got);
      }
      for (const got of crops.values()) got.lines.sort((a, b) => worth(b) - worth(a));
    } catch (_) {
      trouble = 'Their amounts could not be worked out. Check the harvest units and prices in Crops.';
    }
    kept = { id: st.id, engine, key, crops, trouble };
    return kept;
  }
  const worth = line => line.price * line.weekly.reduce((a, b) => a + b, 0);
  /** The weeks the kitchen gets no amount for yet, because the crop is promised only so far ahead: their indexes. */
  const likely = line => line.weekly.flatMap((n, i) => (n && Promised.likely(line.ahead, line.mondays[i], App.today()) ? [i] : []));
  /** What the kitchen is told of a week at most, '' where no week has its amount yet. */
  function amount(line) {
    const later = new Set(likely(line));
    return K.amountWords([Math.max(0, ...line.weekly.filter((_, i) => !later.has(i)))], line.unit, line.kind);
  }
  function sees(line) {
    const most = amount(line), [from] = likely(line);
    if (!most) return `They see “Likely” and no amount yet, ${season(line)}, at ${price(line.price)} ${PER[line.unit] || 'each'}.`;
    return `They see up to ${most}, ${season(line)}, at ${price(line.price)} ${PER[line.unit] || 'each'}.${from == null ? '' : ` From the week of ${MON[+line.mondays[from].slice(5, 7) - 1]} ${+line.mondays[from].slice(8)} it says “Likely”, with no amount.`}`;
  }
  function season(line) {
    const on = line.weekly.map((n, i) => (n ? line.mondays[i] : '')).filter(Boolean).map(key => MON[+key.slice(5, 7) - 1]), a = on[0], b = on[on.length - 1];
    return a === b ? a : `${a} to ${b}`;
  }
  /** What the kitchen would find on its page. */
  const seen = (c, d, held) => !d.hidden.includes(c.id) && (d.mode === 'live' ? !!held.crops.get(c.id)?.lines.length : !c.varieties.length || c.varieties.some(v => !d.hidden.includes(v.id)));
  const varietiesOn = (c, d) => (d.hidden.includes(c.id) ? 0 : c.varieties.filter(v => !d.hidden.includes(v.id)).length);
  const cropOn = (c, d) => !d.hidden.includes(c.id) && (!c.varieties.length || varietiesOn(c, d) > 0);

  function showCrop(c) {
    edit(d => {
      const all = [c.id, ...c.varieties.map(v => v.id)], on = cropOn(c, d);
      d.hidden = on ? [...d.hidden, c.id] : d.hidden.filter(id => !all.includes(id));
    });
  }
  function showVariety(c, id) {
    edit(d => {
      const on = new Set(d.hidden.includes(c.id) ? [] : c.varieties.map(v => v.id).filter(v => !d.hidden.includes(v))), own = c.varieties.map(v => v.id);
      if (!on.delete(id)) on.add(id);
      d.hidden = [...d.hidden.filter(x => x !== c.id && !own.includes(x)), ...(on.size ? own.filter(v => !on.has(v)) : [c.id])];
    });
  }
  /** Each change a kitchen would notice, as [what, was, is]. */
  function changes(d, was = base()) {
    const list = catalog(d), out = [];
    if (d.mode !== was.mode) out.push(['Their page', MODE[was.mode], MODE[d.mode]]);
    if (d.share !== was.share) out.push(['Share', `${num(was.share)}%`, `${num(d.share)}%`]);
    for (const [id, name] of KINDS) {
      const a = was.kinds.includes(id), b = d.kinds.includes(id);
      if (a !== b) out.push([name, a ? 'Shown' : 'Hidden', b ? 'Shown' : 'Hidden']);
    }
    for (const c of list) {
      const a = cropOn(c, was), b = cropOn(c, d), n = varietiesOn(c, was), m = varietiesOn(c, d), same = c.varieties.every(v => was.hidden.includes(v.id) === d.hidden.includes(v.id));
      if (a !== b) out.push([plain(c.name), a ? 'Shown' : 'Hidden', b ? 'Shown' : 'Hidden']);
      else if (a && !same) out.push([plain(c.name), plural(n, 'variety', 'varieties'), n === m ? `${num(m)} others` : num(m)]);
    }
    return out;
  }

  // ── saving, the link and the notes ──
  const wrong = (message, more) => Object.assign(new Error(message), { code: 'setup' }, more);
  const cause = (err, words) => (err?.code === 'setup' ? err.message : words);
  async function doing(what, act, fail) {
    const id = st.id, { name } = buyer();
    if (st.busy) return;
    st.busy = what;
    st.trouble = '';
    host.draw();
    try {
      await act();
    } catch (err) {
      const why = fail(err);
      if (st.id === id) st.trouble = why;
      else toast(`${name}: ${why || 'the note could not be sent.'}`);   // its page was left meanwhile
    }
    st.busy = '';
    host.draw();
  }
  function keepShare(share) {
    const before = buyer();
    if (!App.commit(`Set the share of ${before.name}`, [{ kind: 'customer', before, after: { ...before, share } }], { page: true })) throw wrong('The share could not be saved. Check the open plan.');
  }
  /** The share divides the harvest whatever a page shows, so it is saved on its own where there is no page to send, or nothing for one to show. */
  function saveShare() {
    const { share, mode } = now(), own = drafts.get(st.id);
    if (st.busy) return;
    try {
      keepShare(share);
      delete own.share;
      if (base().mode !== mode) drafts.set(st.id, { ...own, mode });   // with no page the saved mode follows the share: what is on screen stays
      Object.assign(st, { pop: '', trouble: '' });
      toast(`${buyer().name} has ${num(share)}% of the harvest`);
    } catch (err) {
      st.trouble = cause(err, 'The share could not be saved. Try again in a moment.');
    }
    host.draw();
    host.at('main')?.focus({ preventScroll: true });
  }
  function save() {
    const id = st.id, d = structuredClone(now()), sent = drafts.get(id), was = base(), page = host.pageOf(id), { share, ...setup } = d;
    let shared = false;
    return doing('save', async () => {
      if (share !== was.share) {
        keepShare(share);
        delete sent.share;   // the plan has it now: held on, it would be written over a newer one if the page's own save fails
        shared = true;
      }
      const link = await Links.manage(buyer(id)), there = link.setup;
      // another window or device may have changed the page since it was read here
      if (page ? !link.url || (there && !sameSetup(there, was) && !sameSetup(there, setup)) : !!link.url) {
        await host.load(true);
        throw wrong(`Their page was changed somewhere else meanwhile.${shared ? ' The share is saved.' : ''} Look at what changes, then save again.`, { whole: true });
      }
      await link.save(setup);
      const later = drafts.get(id) !== sent && now(id);   // turned while this was on its way: still to save
      host.setPage(id, setup);
      drafts.delete(id);
      if (later) hold(id, later);
      if (st.id === id) st.pop = '';
      if (!page && st.id === id) openLink();
      else toast(later ? 'Their page is updated, without your later changes' : 'Their page is up to date');
      host.load(true);
    }, err => {
      if (!shared || err?.whole) return cause(err, 'Their page could not be updated. Try again in a moment.');
      // a page that is on is sent again by itself when the plan next reaches the cloud, with the share it then has
      if (page && !page.paused && sameSetup(setup, was)) return 'The share is saved. Their page follows once the farm’s cloud connection is back.';
      return `The share is saved, but ${!page ? 'they have no page yet' : page.paused ? 'their page is still paused' : 'their page still shows the choices it had'}. ${cause(err, 'Try again in a moment.')}`;
    });
  }
  /** The private address is read before a key needs it: a browser copies only in the moment of the press. */
  async function openLink() {
    const id = st.id;
    Object.assign(st, { pop: 'share', crop: '', link: '', trouble: '' });
    host.draw();
    host.focus();
    try {
      const link = await Links.manage(buyer());
      if (!link.url) throw wrong('Their page is not on any more.');
      if (st.id === id) st.link = link.url;
    } catch (err) {
      if (st.id === id) st.trouble = err?.code === 'setup' ? err.message : 'Their link could not be read. Close this and try again.';
    }
    host.draw();
  }
  const letter = () => `Hi! Here is your page from ${String(App.state.plan.settings?.farm || '').trim() || 'the farm'}. Pick what you would use and send it to me.`;
  async function copy(text, said) {
    try {
      await root.navigator.clipboard.writeText(text);
      toast(said);
    } catch (_) {
      st.trouble = 'This browser would not copy it. Select it here:';
      host.draw();
      const box = h('textarea', { rows: 3, readOnly: true, 'aria-label': 'Their link' }, text);
      host.box()?.querySelector('[role="alert"]')?.after(box);
      box.select();
    }
  }
  /** The chef's page answers to a short address too, on a phone where the kitchen chose to be remembered (chef/src/shortcut.js there). */
  function shortLink() {
    const url = new URL(st.link), words = buyer().name.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().match(/[a-z0-9]+/g) || [];
    const word = words.find(w => w.length >= 3 && !['the', 'sample', 'photos', 'api', 'originals'].includes(w)) || 'kitchen';
    return url.origin + url.pathname.replace(/\/r\/[^/]+\/?$/, `/${word.slice(0, 40)}`);
  }
  function turnOff() {
    const id = st.id;
    return doing('off', async () => {
      const link = await Links.manage(buyer());
      if (link.withdraw) await link.withdraw();
      host.setPage(id, null);
      drafts.delete(id);
      st.pop = '';
      toast('Their page is off');
      host.load(true);
    }, err => cause(err, 'It could not be turned off. Try again in a moment.'));
  }
  /** A note keeps its name until it is known to be there, so that one whose answer was lost is not sent twice. */
  function sendNote() {
    const id = st.id, note = notes.get(id);
    if (st.busy || !note?.text.trim()) return;
    note.id ||= root.crypto.randomUUID();
    note.trouble = '';
    doing('note', async () => {
      let failed = null;
      try {
        const link = await Links.manage(buyer());
        if (!link.reply || link.paused) throw new Error();
        await link.reply(note.text.trim(), note.id);
      } catch (err) {
        failed = err;
      }
      await host.load(true);
      if (failed && !host.notesOf(id).some(n => n.id === note.id)) throw failed;   // it may have arrived though its answer was lost
      notes.delete(id);
    }, err => {
      note.trouble = cause(err, 'It could not be sent. Try again in a moment.');   // said beside the note, which on a phone has a tab of its own
      return '';
    });
  }

  // ── the crops, a small card each ──
  function photo(c, size, varietyId) {
    const eng = App.state.engine;
    return h('span.np-kt-photo', root.LRFThumbs.el({ varietyId: varietyId || c.varieties[0]?.id || eng.varietiesOf(c.id)[0]?.id, cropId: c.id, color: eng.cropColor(eng.crop(c.id)), label: c.name, size }));
  }
  function crop(c, d, held) {
    const live = d.mode === 'live', got = held.crops.get(c.id), line = got?.lines[0], shown = cropOn(c, d), n = varietiesOn(c, d), on = st.crop === c.id, name = plain(c.name);
    const words = !shown ? 'Hidden from them' : live ? (line ? (amount(line) ? `Up to ${amount(line)}` : 'Likely, no amount yet') : WHY[got?.why] || 'Too little to share') : !c.varieties.length ? (c.kind === 'micro' ? 'Microgreen' : 'One kind') : n === c.varieties.length ? plural(n, 'variety', 'varieties') : `${num(n)} of ${num(c.varieties.length)} varieties`;
    return h('article.np-kt-crop', { 'data-off': !seen(c, d, held), 'data-on': on, dataset: { hook: 'kt-crop', crop: c.id } },
      h('button', { type: 'button', 'aria-expanded': String(on), 'aria-haspopup': 'dialog', dataset: { at: `crop/${c.id}`, hook: 'kt-crop-open' }, onclick: () => {
        if (on) {
          back();
          return;
        }
        Object.assign(st, { crop: c.id, pop: '' });
        host.draw();
        host.focus();
      } }, photo(c, 72), h('span', h('b', name), h('small', words), shown && line ? h('small', `${price(line.price)}, ${season(line)}`) : null)),
      turn(`Show ${name}`, () => showCrop(c), shown, `show/${c.id}`), on ? varieties(c, d, got) : null);
  }
  function turn(name, press, on, at) {
    const key = P.toggle(name, press, on);
    Object.assign(key.dataset, { at, hook: 'kt-show' });
    return key;
  }
  const over = (title, { hook }, ...body) => h('div.np-kt-open.np-kt-pop', { role: 'dialog', 'aria-label': title, tabIndex: -1, dataset: { hook } },
    h('header', h('h3', title), P.key('', back, { icon: 'close', label: 'Close', look: 'quiet' })), body, st.trouble ? h('p.np-kt-say', { role: 'alert' }, st.trouble) : null);
  /** A crop pressed: its varieties, each shown or not, and everything the kitchen sees of it. */
  function varieties(c, d, got) {
    const own = (Object.keys(buyer().shares || {}).includes(c.id) && Number(buyer().shares[c.id]) > 0) ? Number(buyer().shares[c.id]) : 0;
    return over(plain(c.name), { hook: 'kt-varieties' },
      c.varieties.length ? h('ul', c.varieties.map(v => h('li', photo(c, 40, v.id), h('b', v.name), turn(`Show ${v.name}`, () => showVariety(c, v.id), cropOn(c, d) && !d.hidden.includes(v.id), `variety/${v.id}`)))) : h('p.np-kt-say', 'One kind, with no varieties to choose from.'),
      cropOn(c, d) ? (got?.lines || []).map(line => h('p.np-kt-say', sees(line))) : null,
      d.mode === 'live' && own ? h('p.np-kt-say', `This crop has a share of its own, ${num(own)}%.`) : null);
  }

  // ── the left column ──
  function which(d) {
    const live = d.mode === 'live';
    const side = (on, name, words, to) => h('button.np-kt-way', { type: 'button', 'aria-pressed': String(on), dataset: { at: `mode/${to}` }, onclick: () => on || choose({ mode: to }) }, h('b', name), h('small', words));
    return h('section.np-kt-side', h('h3', 'Their page'), h('div.np-kt-ways', side(live, 'Live harvest', 'Their share each week, priced', 'live'), side(!live, 'Season planning', 'Pictures to pick from, no prices', 'planned')),
      live ? null : P.segment('Crops to pick from', [['planned', 'Planned crops'], ['library', 'All seed']], d.mode, to => choose({ mode: to })));
  }
  function part(d, held, list) {
    // every buyer's share counts where the harvest is divided (js/forecast.js), whatever its page shows
    const others = App.state.plan.customers.filter(c => c.id !== st.id && c.name).reduce((n, c) => n + shareOf(c), 0), left = Math.round((100 - others - d.share) * 100) / 100;
    const total = list.filter(c => d.kinds.includes(c.kind)).flatMap(c => held.crops.get(c.id)?.lines || []).reduce((n, line) => n + worth(line), 0);
    const to = n => choose({ share: Math.max(0, Math.min(100, n)) });
    const step = P.stepper('Share', d.share, '%', by => to(d.share + by * 5), { least: 0, most: 100, typed: { id: 'ktShare', set: n => to(n ?? d.share) } });
    for (const [i, el] of step.querySelectorAll('button, input').entries()) el.dataset.at = `share/${i}`;
    return h('section.np-kt-side', { dataset: { hook: 'kt-share' } }, h('h3', 'Share of the harvest'), step,
      h('div.np-kt-bar', { role: 'img', 'aria-label': `${num(d.share)}% theirs, ${num(others)}% other buyers, ${num(Math.max(0, left))}% free` }, h('i', { style: { flexGrow: d.share } }), h('i', { style: { flexGrow: others } }), left > 0 ? h('i', { style: { flexGrow: left } }) : null),
      h('p.np-kt-say', left < 0 ? 'More than 100% is promised, so every kitchen gets a little less.' : `Others have ${num(others)}%, and ${num(left)}% is free.`),
      total ? h('p.np-kt-worth', { title: 'Each week’s amount times its price. It is the most they could buy, not what the farm will earn.' }, h('b', `$${num(Math.round(total / 100) * 100)}`), ' if they take it all') : null);
  }
  /** A planning list comes as a note: its crops stand on the board, and here behind one line. */
  function said(n) {
    const day = new Date(n.at), at = h('small', `${MON[day.getMonth()]} ${day.getDate()}`);
    if (!n.planning || !/^Season planning · /.test(n.text)) return h('p', { 'data-you': n.side === 'farm' }, n.text, ' ', at);
    const [first, ...rest] = n.text.split('\n');
    return h('details', h('summary', `${first.replace('Season planning · ', 'Asked for ')} `, at), h('p', rest.join('\n')));
  }
  function talk() {
    const page = host.pageOf(st.id), note = notes.get(st.id) || { text: '' }, list = host.notesOf(st.id), busy = st.busy === 'note', shut = !page || page.paused;
    const send = P.key(busy ? 'Sending…' : 'Send', sendNote, { shut: busy || shut || !note.text.trim(), hook: 'kt-note-send' });
    const box = h('textarea', { rows: 2, maxLength: LONGEST, readOnly: busy || shut, placeholder: 'Write a note', 'aria-label': `Note to ${buyer().name}`, dataset: { at: 'note', hook: 'kt-note' }, oninput: e => {
      notes.set(st.id, { text: e.target.value });   // other words are another note, with a name of its own
      send.disabled = !e.target.value.trim();
    } }, note.text);
    return h('section.np-kt-side.np-kt-talk', h('h3', 'Notes'), h('div', { role: 'log', 'aria-label': `Notes with ${buyer().name}`, tabIndex: 0 }, list.length ? list.map(said) : h('p.np-kt-say', !page ? 'Notes start once they have a page.' : 'No notes yet.')),
      note.trouble ? h('p.np-kt-say', { role: 'alert' }, note.trouble) : null, shut ? null : h('div.np-kt-write', box, send));
  }

  // ── the windows over the page ──
  function told(list, none) {
    const share = list.some(([name]) => name === 'Share'), alone = none && share;
    return over('What changes', { hook: 'kt-changes' }, h('ul', list.map(([name, was, is]) => h('li', h('b', name), h('s', was), P.icon('right'), h('strong', is)))),
      share ? h('p.np-kt-say', 'The other kitchens’ pages follow the new share.') : null, none ? h('p.np-kt-say', none) : null,
      h('footer', alone ? P.key('Save only the share', saveShare, { look: 'go', shut: !!st.busy, hook: 'kt-share-only' }) : P.key(st.busy === 'save' ? 'Updating…' : 'Update their page', save, { look: 'go', shut: !!st.busy || !!none, hook: 'kt-update' }), P.key('Leave it as it was', () => {
        drafts.delete(st.id);
        shut();
      }, { shut: !!st.busy, hook: 'kt-leave' })));
  }
  function linkBox() {
    const wait = !st.link, name = buyer().name, whole = `${letter()} ${st.link}`;
    const row = (title, words, icon, press, { hook }, off) => h('button.np-kt-row', { type: 'button', disabled: off, dataset: { hook }, onclick: press }, h('span', h('b', title), h('small', words)), P.icon(icon));
    return over('Share their link', { hook: 'kt-link' }, h('p.np-kt-bubble', letter(), h('em', wait && !st.trouble ? 'Reading their link…' : `${name}’s private link`)),
      h('footer', P.key('Text it', () => {
        root.location.href = `sms:?&body=${encodeURIComponent(whole)}`;
      }, { look: 'go', shut: wait }), P.key('Copy', () => copy(whole, `Copied. Send it only to ${name}`), { icon: 'copy', shut: wait, hook: 'kt-copy' })),
      row('Copy the short link', 'For a phone that has opened it before', 'copy', () => copy(shortLink(), 'Short link copied'), { hook: 'kt-short' }, wait),
      row('Turn off their page', 'Their requests and notes go with it. It asks first', 'right', () => pop('off'), { hook: 'kt-off' }, false));
  }
  const off = () => over(`Turn off ${buyer().name}’s page?`, { hook: 'kt-turn-off' }, h('p', 'Their link stops working, and their requests and notes are removed. This can’t be undone.'),
    h('footer', P.key(st.busy === 'off' ? 'Turning it off…' : 'Turn off their page', turnOff, { look: 'go', shut: !!st.busy, hook: 'kt-off-yes' }), P.key('Keep it on', shut, { shut: !!st.busy })));

  // ── the page ──
  function pop(name) {
    Object.assign(st, { pop: name, crop: '', trouble: '' });
    host.draw();
    host.focus();
  }
  function body() {
    const d = now(), page = host.pageOf(st.id), live = d.mode === 'live', held = sheet(d), list = catalog(d), small = P.onPhone(), name = buyer().name;
    const diff = changes(d), total = list.filter(c => d.kinds.includes(c.kind) && seen(c, d, held)).length, term = st.find.trim().toLowerCase();
    if (!diff.length && !st.busy) {   // turned back to what it was
      drafts.delete(st.id);
      if (st.pop === 'told') st.pop = '';
    }
    const none = held.trouble || (total ? '' : live ? 'They would see nothing. Give them a share, or turn on a crop with a price.' : 'They would see nothing. Turn on a crop.');
    const busy = st.busy === 'save';
    const resting = !page || page.paused, share = resting && d.share !== base().share;
    const only = share && !none ? P.key('Save only the share', saveShare, { look: 'white', shut: !!st.busy, hook: 'kt-share-only' }) : null;
    const main = share && none ? P.key('Save their share', saveShare, { look: 'go', shut: !!st.busy, hook: 'kt-main' }) : resting ? P.key(busy ? 'One moment…' : page ? 'Turn their page back on' : 'Make their page', save, { look: 'go', shut: !!st.busy || !!none, hook: 'kt-main' })
      : diff.length ? P.key(`Save ${plural(diff.length, 'change')}`, () => (st.pop === 'told' ? back() : pop('told')), { look: 'go', hook: 'kt-main' }) : P.key('Share their link', () => (st.pop === 'share' ? back() : openLink()), { look: 'white', hook: 'kt-main' });
    main.dataset.at = 'main';
    const box = st.pop === 'told' && diff.length ? told(diff, none) : st.pop === 'share' && page ? linkBox() : st.pop === 'off' && page ? off() : null;
    // what keeps the page from being made, or went wrong with no window open to say it
    const says = !box && !st.crop && (st.trouble || (resting || diff.length ? none : '')) ? h('div.np-kt-status', h('p', { role: 'status', dataset: { hook: 'kt-says' } }, st.trouble || none)) : null;
    const shown = list.filter(c => d.kinds.includes(c.kind) && (!term || [c.name, ...c.varieties.map(v => v.name)].some(x => x.toLowerCase().includes(term))));
    shown.sort((a, b) => !seen(a, d, held) - !seen(b, d, held));
    const tools = h('div.np-kt-tools', h('h3', `They see ${plural(total, 'crop')}`), h('div', { role: 'group', 'aria-label': 'Kinds they see' }, KINDS.map(([id, words]) => h('button.np-kt-kind', { type: 'button', 'aria-pressed': String(d.kinds.includes(id)), dataset: { at: `kind/${id}`, hook: 'kt-kind', kind: id },
      onclick: () => choose({ kinds: d.kinds.includes(id) ? d.kinds.filter(k => k !== id) : [...d.kinds, id] }) }, words, h('small', num(list.filter(c => c.kind === id && (!live || held.crops.get(c.id)?.lines.length)).length))))),
      h('label.np-kt-find', P.icon('find'), h('input', { type: 'search', placeholder: 'Find a crop', value: st.find, 'aria-label': 'Find a crop or variety', dataset: { at: 'find', hook: 'kt-find' }, oninput: e => {
        st.find = e.target.value;
        host.draw();
      } })));
    const crops = h('section', tools, h('div.np-kt-crops', shown.map(c => crop(c, d, held))), shown.length ? null : h('p.np-kt-say', term ? 'No crop by that name.' : 'No crop of these kinds.'));
    if (!small) {
      return [h('header.np-head', P.key('', close, { icon: 'left', look: 'white', label: 'Back to Kitchens' }), h('h1', { 'data-own': true }, name), h('span.np-kt-is', page ? page.paused ? 'Their page is paused' : 'Their page is on' : 'No page yet'), h('div.np-keys', only, main, box)), says,
        h('div.np-kt-in', h('aside', which(d), live ? part(d, held, list) : null, talk()), crops)];
    }
    return [P.phoneHead(root.LRFUI.own(name), { back: close }), P.phoneTabs(name, [['sees', 'What they see'], ['notes', 'Notes']], st.tab, tab => {
      Object.assign(st, { tab, crop: '', pop: '' });
      host.draw();
    }), h('div.np-kt-in', st.tab === 'notes' ? talk() : [h('div.np-kt-main', main, only), says, which(d), live ? part(d, held, list) : null, crops]), box];
  }

  // ── open and shut ──
  function open(id, writing) {
    Object.assign(st, { id, crop: '', pop: '', find: '', trouble: '', link: '', tab: writing ? 'notes' : 'sees' });
    host.draw(true);
    if (writing) host.at('note')?.focus();
  }
  function close() {
    Object.assign(st, { id: '', crop: '', pop: '', trouble: '', link: '' });
    host.draw(true);
  }
  function shut() {
    Object.assign(st, { crop: '', pop: '', trouble: '', link: '' });
    host.draw();
  }
  /** Closed by hand: the keyboard goes back to what opened it. */
  function back() {
    if (st.busy) return;
    const at = st.crop ? `crop/${st.crop}` : 'main';
    shut();
    host.at(at)?.focus({ preventScroll: true });
  }
  const join = ways => {
    host = ways;
  };
  root.LRFKitchenPage = { join, id: () => st.id, open, close, shut, back, body, popped: () => !!(st.crop || st.pop), busy: () => !!st.busy };
})(window);
