/* Grower-only control for a single private restaurant link. The selection
 * stays here until the grower explicitly publishes the sheet. */
(function (root) {
  'use strict';
  const App = root.LRFApp, Links = root.LRFChefLinks;
  const { h, s, add, clear } = root.LRFUI;
  const kinds = { veg: 'Crops', micro: 'Microgreens', flower: 'Flowers' };
  const icon = path => s('svg', { 'aria-hidden': 'true', viewBox: '0 0 24 24', width: 16, height: 16,
    fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round'
  }, s('path', { d: path }));
  // Match the viewer's shortcut.js. The name alone never grants access.
  function returnAddress(url, name) {
    const link = new URL(url);
    const words = name.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().match(/[a-z0-9]+/g) || [];
    const word = words.find(w => w.length >= 3 && !['the', 'sample', 'photos', 'api', 'originals'].includes(w));
    const path = link.pathname.replace(/\/r\/[^/]+\/?$/, '/' + (word || 'kitchen').slice(0, 40));
    return { url: link.origin + path, path };
  }
  const line = (...kids) => h('div.chef-line', kids);
  const hint = text => h('div.dlg-hint', text);
  const group = (...kids) => h('div.chef-section', kids);
  const btn = (label, click, main = false) => h(main ? 'button.btn.primary' : 'button.btn',
    { type: 'button', onclick: click }, label);
  const title = mode => mode === 'live' ? 'Live harvest' : 'Season planning';
  const mark = (text, active, click) => h('button', {
    type: 'button', 'aria-pressed': String(active), onclick: click
  }, text);
  const choice = (label, ...buttons) => h('div.chef-choice', h('b', label),
    h('div.seg', { role: 'group', 'aria-label': label }, buttons));

  // Keep the crop tick separate from the button that opens its varieties.
  function cropRow(c, hidden, toggle, summarize, expanded, match) {
    const box = h('input', { type: 'checkbox', checked: !hidden.has(c.id) });
    const label = (input, name) => h('label.chef-tick', input, h('span', name));
    const row = h('div.chef-crop', label(box, c.name));
    const inputs = [];
    const opened = match || expanded.has(c.id);
    const variants = h('div.chef-varieties', { hidden: !opened });
    const more = h('button.chef-more', {
      type: 'button', 'aria-expanded': String(opened),
      onclick: () => {
        variants.hidden = !variants.hidden;
        more.setAttribute('aria-expanded', String(!variants.hidden));
        if (variants.hidden) expanded.delete(c.id);
        else expanded.add(c.id);
      }
    });
    function reflect() {
      const total = inputs.length;
      if (!total) return;
      const n = inputs.filter(input => input.checked).length;
      box.indeterminate = n > 0 && n < total;
      box.checked = n > 0;
      more.textContent = n === total ? total + (total === 1 ? ' variety' : ' varieties') : n + ' of ' + total;
      more.setAttribute('aria-label', c.name + ' varieties, ' + n + ' of ' + total + ' selected');
    }
    for (const v of c.varieties) {
      const check = h('input', { type: 'checkbox', checked: box.checked && !hidden.has(v.id) });
      inputs.push(check);
      check.onchange = () => {
        toggle(v.id, check.checked);
        reflect();
        toggle(c.id, box.checked);
        summarize();
      };
      add(variants, label(check, v.name));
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
      add(row, more, variants);
    }
    return row;
  }
  function open(initial, writing = false) {
    const body = h('div.chef-stack');
    const status = h('div.chef-status', { role: 'status' });
    const header = h('div.chef-meta');
    const actions = h('div.chef-actions');
    const panel = h('dialog.dialog.wide.chef-setup', { 'aria-label': 'Chef links' },
      h('div.chef-head', h('h2', 'Chef links'), header, btn('Done', () => panel.close())), status, body);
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
    function create() {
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
        line(btn('Cancel', () => load(initial)), btn('Save kitchen', save, true)));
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
      const kitchen = h('div.chef-kitchen', buyers.length ? select : hint('No kitchens yet.'), btn('New kitchen', create));
      add(clear(body), h('div.chef-account', kitchen, actions), view);
      if (!buyer) {
        say(id ? 'This kitchen is no longer available. Reopen Chef links.' : 'Add a kitchen to start planning.');
        return;
      }
      say('Checking Cloud sync and the private link…');
      try {
        const link = await Links.manage(buyer);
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
        const run = async (button, task) => {
          if (button.disabled || current !== ticket) return;
          button.disabled = true;
          say('Saving…');
          try {
            await task();
          } catch (_) {
            if (current === ticket) say('Could not save. Refresh to check the latest sheet and notes before trying again.');
          } finally {
            button.disabled = false;
          }
        };
        let query = '';
        const expanded = new Set();
        const state = link.url ? (link.paused ? 'Paused' : title(setup.mode)) : 'New link';
        const refresh = btn(icon('M20 10a8 8 0 1 0-1 6 M20 4v6h-6'), () => load(buyer.id, notes));
        refresh.classList.add('quiet');
        refresh.setAttribute('aria-label', 'Refresh');
        refresh.title = 'Refresh';
        add(header, h('span', model.year + ' · ' + state), refresh);
        function conversation() {
          notes = true;
          clear(actions);
          const reply = h('textarea', { rows: 3, maxLength: 1200 });
          const send = btn('Send note', () => {
            if (!reply.value.trim()) return;
            run(send, async () => {
              await link.reply(reply.value.trim());
              await load(buyer.id, true);
            });
          }, true);
          add(clear(view), line(h('h3', 'Kitchen notes'), btn('Sheet settings', draw)),
            h('label.fld', 'Reply to ' + buyer.name, reply), send,
            thread ? [...thread.notes].reverse().map(n => group(h('b', (n.side === 'farm' ? 'You' : buyer.name) +
              (n.planning ? ' · Season planning' : '')), hint(new Date(n.at).toLocaleString()),
              h('div', { style: { whiteSpace: 'pre-wrap' } }, n.text))) : hint('No notes yet.'));
        }
        function allocation() {
          clear(actions);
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
          add(clear(view), group(h('h3', buyer.name),
            h('label.fld', 'Usual share (%)', input),
            hint('This changes the saved forecast for this kitchen. Crop exceptions stay in place. If shares exceed 100%, the farm divides the harvest proportionally.'),
            line(btn('Cancel', draw), save)));
          input.focus();
        }
        function draw() {
          notes = false;
          const live = draft.mode === 'live';
          const list = Links.catalog(plan, engine, model, draft.mode);
          const hidden = new Set(draft.hidden);
          const toggle = (id, show) => show ? hidden.delete(id) : hidden.add(id);
          const count = h('strong.chef-count', { role: 'status' });
          const publish = btn(link.url ? 'Update this link' : 'Create private link', () => run(publish, async () => {
            if (App.state.engine !== engine || !snapshot.valid()) throw new Error();
            await link.save(draft);
            await load(buyer.id);
            if (ticket === current + 1 && !status.textContent) say('Saved. Only share this link with ' + buyer.name + '.');
          }), true);
          const preview = h('div.dlg-hint');
          function summarize() {
            draft.hidden = [...hidden];
            let visible = Links.selected(list, draft);
            let note = 'Requests go to Chef inbox as notes. No harvest is reserved.';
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
            count.textContent = visible.length + (visible.length === 1 ? ' crop visible' : ' crops visible');
            preview.textContent = note;
            publish.disabled = !visible.length || !draft.kinds.length;
          }
          const results = h('div.chef-results', { role: 'group', 'aria-label': 'Crop selection' });
          const find = h('input', { type: 'search', value: query,
            placeholder: 'Find a crop or variety', 'aria-label': 'Find a crop or variety' });
          function filter() {
            const offset = results.scrollTop;
            clear(results);
            const term = query.trim().toLowerCase();
            const rows = [];
            for (const c of list) {
              if (!draft.kinds.includes(c.kind)) continue;
              const match = !!term && c.varieties.some(v => v.name.toLowerCase().includes(term));
              if (!c.name.toLowerCase().includes(term) && !match) continue;
              rows.push(cropRow(c, hidden, toggle, summarize, expanded, match));
            }
            // A long variety list only pushes down the crops in its own column.
            const size = Math.ceil(rows.length / 3);
            for (let i = 0; i < rows.length; i += size) {
              add(results, h('div.chef-column', rows.slice(i, i + size)));
            }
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
            const back = btn('Copy ' + shortcut.path, () => copyAddress(shortcut.url,
              'Return link copied. It works on a browser that has remembered this kitchen. Send the private invite to a new device.'));
            back.classList.add('chef-short');
            back.title = 'Copy ' + shortcut.url + ' for a returning chef';
            back.setAttribute('aria-label', 'Copy return link ' + shortcut.path);
            back.append(icon('M9 15l6-6m-5-3 2-2a6 6 0 0 1 8 8l-2 2m-4 4-2 2a6 6 0 0 1-8-8l2-2'));
            const withdraw = btn('Withdraw', () => {
              if (!root.confirm('Disable this link and remove its requests and notes for ' + buyer.name + '?')) return;
              run(withdraw, async () => {
                await link.withdraw();
                await load(buyer.id);
              });
            });
            withdraw.classList.add('quiet', 'chef-withdraw');
            const messages = btn('Notes' + (thread ? ' (' + thread.notes.length + ')' : ''), conversation);
            copy.prepend(icon('M10 8h9a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-9a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2ZM15 5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2'));
            add(clear(actions), copy, back, messages, withdraw);
            add(view, link.paused ? hint('Paused. Publish a sheet to resume this link.') :
              hint('After opening the invite, tap the kitchen name to save ' + shortcut.path + ' for 30 days.'));
          }
          const filters = h('div.chef-kinds', { role: 'group', 'aria-label': 'Categories shown to chef' });
          for (const [k, name] of Object.entries(kinds)) {
            const chip = mark(name, draft.kinds.includes(k), () => {
              const active = draft.kinds.includes(k);
              draft.kinds = active ? draft.kinds.filter(x => x !== k) : [...draft.kinds, k];
              chip.setAttribute('aria-pressed', String(!active));
              filter();
              summarize();
            });
            chip.className = 'chip';
            add(filters, chip);
          }
          const sheet = choice('Sheet shown to chef',
            mark('Season planning', !live, () => switchTo(scope(), 0)),
            mark('Live harvest', live, () => switchTo('live', 0)));
          const access = live ? null : choice('What can they request?',
            mark('Planned crops only', draft.mode === 'planned', () => switchTo('planned', 1)),
            mark('Full seed library', draft.mode === 'library', () => switchTo('library', 1)));
          const share = btn('Share ' + (Number(buyer.share) || 0) + '%', allocation);
          share.append(icon('M4 15 16 3l5 5L9 20l-6 1 1-6Zm9-9 5 5'));
          add(view, group(h('div.chef-options', sheet, access, share),
            hint(live ? 'The chef sees this kitchen’s share. Earlier planning requests stay in Notes.' :
              draft.mode === 'library' ? 'Includes unplanted crops and varieties.' :
              'Only crops and varieties on the commercial plan.')),
            group(h('div.chef-filters', line(h('h3', 'Crops & varieties'), count),
              h('div.chef-tools', filters, h('div.chef-search', find))), results),
            h('div.chef-foot', preview, publish));
          filter();
          summarize();
        }
        if (notes && link.url) conversation();
        else draw();
      } catch (_) {
        if (current !== ticket) return;
        say('Waiting for the chef service. Check Cloud sync and refresh.');
        add(view, btn('Refresh', () => load(buyer.id, notes)));
      }
    }
    panel.addEventListener('close', () => {
      ticket++;
      panel.remove();
    }, { once: true });
    document.body.append(panel);
    panel.showModal();
    load(initial, writing);
  }
  root.LRFChefSetup = { open };
})(window);
