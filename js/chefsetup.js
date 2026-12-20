/* Grower-only control for a single private restaurant link. The selection
 * stays here until the grower explicitly publishes the sheet. */
(function (root) {
  'use strict';
  const App = root.LRFApp, Links = root.LRFChefLinks;
  const { h, add, clear, help } = root.LRFUI;
  const kinds = root.LRFForecast.GROUPS.map(([group, name]) => [group === 'produce' ? 'veg' : group, name]);
  // Match the viewer's shortcut.js. The name alone never grants access.
  function returnAddress(url, name) {
    const link = new URL(url);
    const words = name.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().match(/[a-z0-9]+/g) || [];
    const word = words.find(w => w.length >= 3 && !['the', 'sample', 'photos', 'api', 'originals'].includes(w));
    const path = link.pathname.replace(/\/r\/[^/]+\/?$/, '/' + (word || 'kitchen').slice(0, 40));
    return { url: link.origin + path, path };
  }
  const hint = text => h('div.dlg-hint', text);
  const group = (...kids) => h('div.chef-section', kids);
  const btn = (label, click, main = false) => h(main ? 'button.btn.primary' : 'button.btn',
    { type: 'button', onclick: click }, label);
  const foot = (...kids) => h('div.sheet-foot', kids);
  const title = mode => mode === 'live' ? 'Live harvest' : 'Season planning';
  const mark = (text, active, click) => h('button', {
    type: 'button', 'aria-pressed': String(active), onclick: click
  }, text);
  const choice = (label, ...buttons) => h('div.field', h('span', label),
    h('div.seg', { role: 'group', 'aria-label': label }, buttons));

  // Match Forecast's crop swatch and disclosure. Only the tick changes the selection.
  function cropRow(c, hidden, toggle, summarize, expanded, match) {
    const engine = App.state.engine;
    const color = engine.cropColor(engine.crop(c.id));
    const box = h('input', { type: 'checkbox', 'aria-label': c.name, checked: !hidden.has(c.id) });
    const tick = h('label.chef-tick', box);
    const row = h('div.chef-crop');
    const inputs = [];
    const opened = match || expanded.has(c.id);
    const variants = h('div.chef-varieties', { hidden: !opened });
    const count = h('small');
    const caret = h('span.caret', { 'aria-hidden': 'true' }, opened ? '▾' : '▸');
    const more = h('button.hv-crop.chef-more', {
      type: 'button', 'aria-expanded': String(opened), style: { '--crop': color },
      onclick: () => {
        variants.hidden = !variants.hidden;
        more.setAttribute('aria-expanded', String(!variants.hidden));
        caret.textContent = variants.hidden ? '▸' : '▾';
        if (variants.hidden) expanded.delete(c.id);
        else expanded.add(c.id);
      }
    }, caret, h('i'), h('span', c.name), count);
    function reflect() {
      const total = inputs.length;
      if (!total) return;
      const n = inputs.filter(input => input.checked).length;
      box.indeterminate = n > 0 && n < total;
      box.checked = n > 0;
      count.textContent = n === total ? total + (total === 1 ? ' variety' : ' varieties') : n + ' of ' + total;
      more.setAttribute('aria-label', c.name + ' varieties, ' + n + ' of ' + total + ' selected');
    }
    for (const v of c.varieties) {
      const check = h('input', { type: 'checkbox', 'aria-label': v.name, checked: box.checked && !hidden.has(v.id) });
      inputs.push(check);
      check.onchange = () => {
        toggle(v.id, check.checked);
        reflect();
        toggle(c.id, box.checked);
        summarize();
      };
      add(variants, h('label.row',
        root.LRFThumbs.el({ varietyId: v.id, color, label: v.name, size: 40 }),
        h('span.row-name', v.name), check));
    }
    box.onchange = () => {
      toggle(c.id, box.checked);
      inputs.forEach((input, i) => {
        input.checked = box.checked;
        toggle(c.varieties[i].id, box.checked);
      });
      reflect();
      summarize();
    };
    if (inputs.length) {
      reflect();
      add(row, more, tick, variants);
    } else {
      // A crop without varieties has no disclosure. The whole row selects it.
      tick.classList.add('hv-crop');
      tick.style.setProperty('--crop', color);
      tick.prepend(h('span.caret'), h('i'), h('span', c.name));
      add(row, tick);
    }
    return row;
  }
  function open(initial, writing = false) {
    const body = h('div.chef-stack');
    const status = h('div.chef-status', { role: 'status' });
    const header = h('div.chef-meta');
    const actions = h('div.chef-actions');
    const options = h('div.menu-pop', { hidden: true });
    const more = h('button.btn.quiet', {
      type: 'button', 'aria-label': 'More kitchen actions', 'aria-expanded': 'false',
      onclick: () => showMenu(options.hidden)
    }, '⋯');
    const menu = h('div.chef-menu', more, options);
    function showMenu(open) {
      options.hidden = !open;
      more.setAttribute('aria-expanded', String(open));
    }
    const close = () => panel.close();
    const cancel = () => btn('Cancel', close);
    const guide = help('Create or update the link to publish your crop choices.', null, [
      ['Copy invite', 'Send this private link for a first visit or a new browser.'],
      ['Copy shortcut', 'For return visits on the same browser. Open the invite, tap the kitchen name and choose “Remember on this browser” for 30 days.'],
      ['Edit share', 'Set this kitchen’s usual share of the harvest. Crop exceptions stay in place.'],
      ['Season planning', 'Offer planned crops or the full seed library. Requests reserve no harvest.'],
      ['Live harvest', 'Show priced quantities for the kitchen’s share each week.'],
      ['Crops & varieties', 'Turn off a category to hide it. Open a crop to choose varieties. A dash means some are selected. Search leaves your choices intact.'],
      ['Notes', 'Read or send a note. Back returns to your crop choices.']
    ], { label: 'How chef links work', cols: true });
    const panel = h('dialog.dialog.wide.chef-setup', { 'aria-label': 'Chef links' },
      h('div.chef-head', h('h2', { tabIndex: -1, autofocus: true }, 'Chef links'), guide, header), status, body);
    options.addEventListener('click', () => showMenu(false));
    const dismiss = e => { if (!options.hidden && !menu.contains(e.target)) showMenu(false); };
    panel.addEventListener('pointerdown', dismiss);
    panel.addEventListener('focusin', dismiss);
    panel.addEventListener('keydown', e => {
      if (e.key === 'Escape' && !options.hidden) {
        e.preventDefault();
        showMenu(false);
        more.focus();
      }
    });
    const narrow = root.matchMedia('(max-width: 880px)');
    let ticket = 0;
    const accounts = () => (App.state.plan.customers || []).filter(c => Links.eligible(c));
    const say = message => { status.textContent = message; };
    async function copyAddress(url, message) {
      const current = ticket;
      try {
        await navigator.clipboard.writeText(url);
        if (current === ticket) say(message);
      } catch (_) {
        if (current !== ticket) return;
        const manual = h('input', { type: 'text', readOnly: true, value: url, 'aria-label': 'Link to copy' });
        manual.onclick = () => manual.select();
        say('Copy the selected address.');
        add(status, manual);
        manual.focus();
        manual.select();
      }
    }
    function create(previous) {
      ticket++;
      clear(header);
      clear(actions);
      say('');
      const name = h('input', { type: 'text', maxLength: 60 });
      const save = () => {
        const label = name.value.trim();
        if (!label || /^(retail|farm stand|farmstand)\b/i.test(label) ||
            (App.state.plan.customers || []).some(c => c.name?.trim().toLowerCase() === label.toLowerCase())) {
          say('Use a unique chef or restaurant name.');
          return;
        }
        const buyer = { id: App.uid(), name: label, kind: 'wholesale', share: 0, prices: {} };
        if (App.commit('Add kitchen for season planning', [{ kind: 'customer', before: null, after: buyer }])) load(buyer.id);
        else say('The account could not be saved. Check the open plan.');
      };
      add(clear(body), h('h3', 'New kitchen'), h('label.fld', 'Restaurant or chef name', name),
        hint('This adds a buyer with a 0% share. Choose their planning sheet before creating a link.'),
        foot(btn('Cancel', () => load(previous)), btn('Save kitchen', save, true)));
      name.focus();
    }
    async function load(id, notes = false) {
      const current = ++ticket;
      const buyers = accounts();
      const buyer = buyers.find(b => b.id === id) || (!id && buyers[0]);
      const select = h('select', { 'aria-label': 'Restaurant or chef',
        onchange: e => load(e.target.value) }, buyers.map(b => h('option', { value: b.id, selected: b === buyer }, b.name)));
      const view = h('div.chef-stack');
      clear(header);
      clear(actions);
      showMenu(false);
      const newKitchen = btn('New kitchen…', () => create(buyer?.id));
      const kitchen = h('div.chef-kitchen', buyers.length ? h('label.field', select) : hint('No kitchens yet.'),
        buyer ? null : newKitchen);
      add(clear(body), h('div.chef-account', kitchen, actions), view);
      if (!buyer) {
        add(view, foot(btn('Done', close)));
        say(id ? 'This kitchen is no longer available. Reopen Chef links.' : 'Add a kitchen to start planning.');
        return;
      }
      add(view, foot(cancel()));
      say('Checking Cloud sync and the private link…');
      try {
        const link = await Links.manage(buyer);
        if (!panel.open || current !== ticket) return;
        const snapshot = await Links.inbox();
        if (!panel.open || current !== ticket) return;
        if (!snapshot.supportsSetup) throw new Error();
        say('');
        const { engine, plan } = App.state;
        const model = root.LRFForecast.kept(engine, { use: 'commercial' });
        const thread = snapshot.conversations.find(c => c.restaurant.id === buyer.id && String(c.year) === String(model.year));
        const setup = link.setup || { mode: link.url ? 'live' : 'planned', hidden: [], kinds: buyer.chef?.kinds || ['veg','micro'] };
        const draft = { ...setup };
        const scope = () => draft.mode === 'library' ? 'library' : 'planned';
        const run = async (button, task, feedback) => {
          function report(message) {
            if (feedback?.isConnected) {
              say('');
              feedback.textContent = message;
            } else {
              say(message);
              status.scrollIntoView({ block: 'nearest' });
            }
          }
          if (button.disabled || current !== ticket) return;
          button.disabled = true;
          report('Saving…');
          try {
            await task();
          } catch (_) {
            if (current === ticket) report('Could not save. Refresh to check the latest sheet and notes before trying again.');
          } finally {
            button.disabled = false;
          }
        };
        let query = '';
        const expanded = new Set();
        const state = link.url ? (link.paused ? 'Paused' : title(setup.mode)) : 'New link';
        const refresh = btn('Refresh', () => load(buyer.id, notes));
        const withdraw = btn('Withdraw…', () => {
          if (!root.confirm('Disable this link and remove its requests and notes for ' + buyer.name + '?')) return;
          run(withdraw, async () => {
            await link.withdraw();
            await load(buyer.id);
          });
        });
        add(clear(options), refresh, newKitchen, link.url ? withdraw : null);
        add(header, h('p.frame-figs', h('span', model.year + ' · ',
          link.url && !link.paused ? 'Published ' : '', h('b', state))), menu);
        const shareButton = btn('Edit share · ' + (Number(buyer.share) || 0) + '%', allocation);
        const reply = h('textarea', { rows: 3, maxLength: 1200 });
        function conversation() {
          notes = true;
          clear(actions);
          shareButton.remove();
          const send = btn('Send note', async () => {
            if (!reply.value.trim() || reply.readOnly) return;
            reply.readOnly = true;
            await run(send, async () => {
              await link.reply(reply.value.trim());
              await load(buyer.id, true);
            });
            reply.readOnly = false;
          }, true);
          send.disabled = !reply.value.trim();
          reply.oninput = () => { send.disabled = !reply.value.trim(); };
          const back = btn('Back', draw);
          back.classList.add('back', 'quiet');
          add(clear(view), group(h('h3', 'Kitchen notes'),
            thread?.notes.length ? [...thread.notes].reverse().map(n => group(h('b', (n.side === 'farm' ? 'You' : buyer.name) +
              (n.planning ? ' · Season planning' : '')), hint(new Date(n.at).toLocaleString()),
              h('div', { style: { whiteSpace: 'pre-wrap' } }, n.text))) : hint('No notes yet.'),
            h('label.fld', (thread?.notes.length ? 'Reply to ' : 'Note to ') + buyer.name, reply)), foot(back, send));
        }
        function allocation() {
          clear(actions);
          shareButton.remove();
          const input = h('input', { type: 'number', min: 0, max: 100, step: 'any',
            value: String(Number(buyer.share) || 0), inputMode: 'decimal' });
          const save = btn('Save share', async () => {
            const share = input.valueAsNumber;
            if (!Number.isFinite(share) || share < 0 || share > 100) {
              say('Enter a share from 0 to 100.');
              return;
            }
            if (App.state.engine !== engine || !snapshot.valid()) {
              say('The plan changed. Refresh before editing the share.');
              return;
            }
            if (!root.confirm('Save a ' + share + '% share for ' + buyer.name + '? All linked calendars will refresh after sync.')) return;
            if (!App.commit('Set the kitchen’s forecast share', [{ kind: 'customer', before: buyer, after: { ...buyer, share } }])) {
              say('The share could not be saved. Check the open plan.');
              return;
            }
            await load(buyer.id);
          }, true);
          add(clear(view), group(h('h3', 'Harvest share'),
            h('label.fld', 'Usual share (%)', input),
            hint('Saving updates this kitchen’s forecast and keeps crop exceptions. If shares total more than 100%, the harvest is divided proportionally.'),
            foot(btn('Cancel', draw), save)));
          input.focus();
        }
        function draw() {
          notes = false;
          const live = draft.mode === 'live';
          const list = Links.catalog(plan, engine, model, draft.mode);
          const hidden = new Set(draft.hidden);
          const toggle = (id, show) => show ? hidden.delete(id) : hidden.add(id);
          const count = h('span.chef-count', { role: 'status' });
          const preview = h('div.dlg-hint.back', { role: 'status' });
          const publish = btn(link.url ? 'Update this link' : 'Create private link', () => run(publish, async () => {
            if (App.state.engine !== engine || !snapshot.valid()) throw new Error();
            await link.save(draft);
            await load(buyer.id);
            if (ticket === current + 1 && !status.textContent) say('Saved. Only share this link with ' + buyer.name + '.');
          }, preview), true);
          function summarize() {
            draft.hidden = [...hidden];
            let visible = Links.selected(list, draft);
            let note = 'Planning requests reserve no harvest.';
            if (live) {
              try {
                const sheet = Links.buildSheet(plan, engine, buyer.id, model, draft);
                visible = [...sheet.crops, ...(sheet.trays?.mixes || [])];
                note = visible.length ? 'Only scheduled weeks with a share and a price are included.' :
                  'No live amounts. Check this kitchen’s share, crop prices and filters.';
              } catch (_) {
                visible = [];
                note = 'Check this kitchen’s harvest units and prices before sharing.';
              }
            }
            add(clear(count), h('b', String(visible.length)), visible.length === 1 ? ' crop visible' : ' crops visible');
            preview.textContent = note;
            publish.disabled = !visible.length || !draft.kinds.length;
          }
          const results = h('div.chef-results', { role: 'group', 'aria-label': 'Crop selection' });
          const find = h('input', { type: 'search', value: query,
            autocomplete: 'off', placeholder: 'Find a crop', 'aria-label': 'Find a crop or variety' });
          function filter() {
            const offset = results.scrollTop;
            const term = query.trim().toLowerCase();
            const rows = [];
            for (const c of list) {
              if (!draft.kinds.includes(c.kind)) continue;
              const match = !!term && c.varieties.some(v => v.name.toLowerCase().includes(term));
              if (!c.name.toLowerCase().includes(term) && !match) continue;
              rows.push(cropRow(c, hidden, toggle, summarize, expanded, match));
            }
            columns(results, rows);
            if (!rows.length) add(results, hint(draft.kinds.length ?
              'No matches in the selected categories.' : 'Choose a category to see its crops.'));
            results.scrollTop = offset;
          }
          find.oninput = () => {
            query = find.value;
            filter();
            results.scrollTop = 0;
          };
          const switchTo = (mode, tab) => {
            if (draft.mode === mode) return;
            draft.mode = mode;
            draw();
            view.querySelectorAll('.seg')[tab].querySelector('[aria-pressed="true"]').focus({ preventScroll: true });
          };
          clear(view);
          if (link.url) {
            const shortcut = returnAddress(link.url, buyer.name);
            const copy = btn('Copy invite', () => copyAddress(link.url,
              'Private invitation copied. Send it to ' + buyer.name + ' for their first visit.'));
            copy.title = 'Send this private invitation for a first visit or a new browser';
            const copyShortcut = btn('Copy shortcut ' + shortcut.path, () => copyAddress(shortcut.url,
              'Shortcut copied. It works only in a browser that remembers this kitchen. For a new browser, use Copy invite.'));
            copyShortcut.classList.add('chef-short');
            copyShortcut.title = 'For a browser that already remembers this kitchen';
            const messages = btn('Notes' + (thread?.notes.length ? ' (' + thread.notes.length + ')' : '') + '…', conversation);
            add(clear(actions), copy, copyShortcut, messages);
            if (link.paused) add(view, hint('Paused. Publish a sheet to resume this link.'));
          }
          const filters = h('div.sd-filters', { role: 'group', 'aria-label': 'Categories shown to chef' });
          for (const [k, name] of kinds) {
            const chip = mark(name, draft.kinds.includes(k), () => {
              const active = draft.kinds.includes(k);
              draft.kinds = active ? draft.kinds.filter(x => x !== k) : [...draft.kinds, k];
              chip.setAttribute('aria-pressed', String(!active));
              filter();
              summarize();
            });
            chip.className = 'chip';
            chip.setAttribute('aria-label', name);
            add(chip, h('small', String(list.filter(c => c.kind === k).length)));
            add(filters, chip);
          }
          const sheet = choice('Chef’s sheet',
            mark('Season planning', !live, () => switchTo(scope(), 0)),
            mark('Live harvest', live, () => switchTo('live', 0)));
          const access = live ? null : choice('Planning access',
            mark('Planned crops only', draft.mode === 'planned', () => switchTo('planned', 1)),
            mark('Full seed library', draft.mode === 'library', () => switchTo('library', 1)));
          add(kitchen, shareButton);
          const heading = h('div.chef-tools', h('h3', 'Crops & varieties'), h('div.frame-figs', count));
          add(view, h('div.chef-options', sheet, access),
            group(h('div.chef-filters', heading, h('div.hv-bar', filters, h('span.grow'), find)), results),
            foot(preview, cancel(), publish));
          filter();
          summarize();
        }
        if (notes && link.url) conversation();
        else draw();
      } catch (_) {
        if (current !== ticket) return;
        say('Waiting for the chef service. Check Cloud sync and refresh.');
        add(clear(view), foot(btn('Done', close), btn('Refresh', () => load(buyer.id, notes), true)));
      }
    }
    panel.addEventListener('close', () => {
      ticket++;
      narrow.removeEventListener('change', reflow);
      panel.remove();
    }, { once: true });
    function columns(results, rows) {
      clear(results);
      // A long variety list only pushes down the crops in its own column.
      const size = Math.ceil(rows.length / (narrow.matches ? 2 : 3));
      for (let i = 0; i < rows.length; i += size) {
        add(results, h('div.chef-column', rows.slice(i, i + size)));
      }
    }
    function reflow() {
      const results = panel.querySelector('.chef-results');
      if (!results) return;
      const rows = [...results.querySelectorAll('.chef-crop')];
      if (!rows.length) return;
      const focus = results.contains(document.activeElement) && document.activeElement;
      columns(results, rows);
      if (focus) focus.focus({ preventScroll: true });
    }
    narrow.addEventListener('change', reflow);
    document.body.append(panel);
    panel.showModal();
    load(initial, writing);
  }
  root.LRFChefSetup = { open };
})(window);
