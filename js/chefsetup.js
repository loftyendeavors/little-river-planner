/* Grower-only control for a single private restaurant link. The selection
 * stays here until the grower explicitly publishes the sheet. */
(function (root) {
  'use strict';
  const App = root.LRFApp, Links = root.LRFChefLinks;
  const { h, add, clear } = root.LRFUI;
  const kinds = { veg: 'Crops', micro: 'Microgreens', flower: 'Flowers' };
  const grid = { display: 'grid', gap: '12px', minWidth: '0' };
  const row = { display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' };
  const field = { width: '100%', minWidth: '0', minHeight: '44px', fontSize: '16px', padding: '8px' };
  const line = (...kids) => h('div', { style: { ...row, justifyContent: 'space-between' } }, kids);
  const hint = s => h('div.dlg-hint', { style: { fontSize: '14px', lineHeight: '1.4' } }, s);
  const group = (...kids) => h('div', { style: { ...grid, borderTop: '1px solid var(--line)', paddingTop: '16px' } }, kids);
  const btn = (label, click, main = false) => h(main ? 'button.btn.primary' : 'button.btn',
    { type: 'button', onclick: click, style: { minHeight: '44px', whiteSpace: 'normal' } }, label);
  const title = mode => mode === 'live' ? 'Live harvest' : 'Season planning';
  const mark = (text, active, click) => {
    const b = btn(text, click, active);
    b.setAttribute('aria-pressed', String(active));
    b.style.flex = '1 1 auto';
    return b;
  };
  function open(initial, writing = false) {
    const body = h('div', { style: grid });
    const status = h('div', { role: 'status', style: { overflowWrap: 'anywhere', lineHeight: '1.4' } });
    const panel = h('dialog.dialog.wide', { 'aria-label': 'Chef links', style: { overflowWrap: 'anywhere' } },
      line(h('h2', 'Chef links'), btn('Done', () => panel.close())), body, status);
    let ticket = 0;
    const accounts = () => (App.state.plan.customers || []).filter(c => Links.eligible(c));
    const say = message => { status.textContent = message; };
    function create() {
      ticket++;
      say('');
      const name = h('input', { type: 'text', style: field, maxLength: 60 });
      const type = h('select', { style: field }, h('option', 'Restaurant'), h('option', 'Chef'));
      const save = () => {
        const label = name.value.trim();
        if (!label || /^(retail|farm stand|farmstand)\b/i.test(label) ||
            (App.state.plan.customers || []).some(c => c.name?.trim().toLowerCase() === label.toLowerCase())) {
          say('Use a unique chef or restaurant name.');
          return;
        }
        const buyer = { id: App.uid(), name: label, kind: 'wholesale', share: 0, prices: {}, contactType: type.value };
        if (App.commit('Add kitchen for season planning', [{ kind: 'customer', before: null, after: buyer }])) load(buyer.id);
        else say('The account could not be saved. Check the open plan.');
      };
      add(clear(body), h('h3', 'New kitchen'), h('label.fld', 'Account type', type), h('label.fld', 'Name', name),
        hint('This adds a buyer with a 0% share. Choose their planning sheet before creating a link.'),
        line(btn('Cancel', () => load(initial)), btn('Save kitchen', save, true)));
      name.focus();
    }
    async function load(id, notes = false) {
      const current = ++ticket;
      const buyers = accounts();
      const buyer = buyers.find(b => b.id === id) || (!id && buyers[0]);
      const select = h('select', { 'aria-label': 'Restaurant or chef', style: { ...field, flex: '1 1 180px' },
        onchange: e => load(e.target.value) }, buyers.map(b => h('option', { value: b.id, selected: b === buyer }, b.name)));
      const view = h('div', { style: grid });
      add(clear(body), line(buyers.length ? select : hint('No kitchens yet.'), btn('New kitchen', create)), view);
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
        const navigation = () => line(h('b', model.year + ' · ' + (link.url ? title(setup.mode) : 'New link')),
          btn('Refresh', () => load(buyer.id, notes)));
        function conversation() {
          notes = true;
          const reply = h('textarea', { rows: 3, maxLength: 1200, style: field });
          const send = btn('Send note', () => {
            if (!reply.value.trim()) return;
            run(send, async () => {
              await link.reply(reply.value.trim());
              await load(buyer.id, true);
            });
          }, true);
          add(clear(view), navigation(), line(h('h3', 'Kitchen notes'), btn('Sheet settings', draw)),
            h('label.fld', 'Reply to ' + buyer.name, reply), send,
            thread ? [...thread.notes].reverse().map(n => group(h('b', (n.side === 'farm' ? 'You' : buyer.name) +
              (n.planning ? ' · Season planning' : '')), hint(new Date(n.at).toLocaleString()),
              h('div', { style: { whiteSpace: 'pre-wrap' } }, n.text))) : hint('No notes yet.'));
        }
        function allocation() {
          const input = h('input', { type: 'number', min: 0, max: 100, step: 'any', style: field,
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
          add(clear(view), navigation(), group(h('h3', buyer.name),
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
          const count = h('strong', { role: 'status' });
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
            let note = 'No harvest is reserved. Requests go to Chef inbox as notes.';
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
          const results = h('div', { style: { ...grid, gap: '4px', maxHeight: '34vh', overflowY: 'auto' } });
          const find = h('input', { type: 'search', style: field, placeholder: 'Find a crop or variety', 'aria-label': 'Find a crop or variety' });
          function filter() {
            clear(results);
            const term = find.value.trim().toLowerCase();
            for (const c of list) {
              if (!draft.kinds.includes(c.kind)) continue;
              const match = c.varieties.some(v => v.name.toLowerCase().includes(term));
              if (!c.name.toLowerCase().includes(term) && !match) continue;
              const box = h('input', { type: 'checkbox', checked: !hidden.has(c.id) });
              const label = (input, text) => h('label', { style: { ...row, flexWrap: 'nowrap', minHeight: '44px', cursor: 'pointer' } }, input, text);
              const inputs = [];
              const reflect = changed => {
                const n = inputs.filter(b => b.checked).length;
                if (inputs.length) {
                  box.indeterminate = n > 0 && n < inputs.length;
                  box.checked = n > 0;
                  if (changed) toggle(c.id, box.checked);
                }
              };
              const variants = c.varieties.map(v => {
                const check = h('input', { type: 'checkbox', checked: box.checked && !hidden.has(v.id) });
                inputs.push(check);
                check.onchange = () => {
                  toggle(v.id, check.checked);
                  reflect(true);
                  summarize();
                };
                return label(check, v.name);
              });
              box.onchange = () => {
                toggle(c.id, box.checked);
                inputs.forEach((b, i) => {
                  b.checked = box.checked;
                  toggle(c.varieties[i].id, box.checked);
                });
                summarize();
              };
              reflect();
              const detail = variants.length ? h('details', { open: !!term && match, style: { paddingLeft: '24px' } },
                h('summary', { style: { cursor: 'pointer', padding: '12px 0' } }, variants.length === 1 ? '1 variety' : variants.length + ' varieties'), variants) : null;
              add(results, h('div', { style: { borderBottom: '1px solid var(--line)' } }, label(box, c.name), detail));
            }
            if (!results.childElementCount) add(results, hint('No matches in the selected categories.'));
          }
          find.oninput = filter;
          const switchTo = mode => {
            draft.mode = mode;
            draw();
          };
          add(clear(view), navigation());
          if (link.url) {
            const addr = h('input', { readOnly: true, value: link.url, 'aria-label': 'Private chef link', style: field });
            addr.onclick = () => addr.select();
            const copy = btn('Copy link', async () => {
              try {
                await navigator.clipboard.writeText(link.url);
                say('Link copied.');
              } catch (_) {
                addr.focus();
                addr.select();
                say('Copy the selected link.');
              }
            });
            const withdraw = btn('Withdraw', () => {
              if (!root.confirm('Disable this link and remove its requests and notes for ' + buyer.name + '?')) return;
              run(withdraw, async () => {
                await link.withdraw();
                await load(buyer.id);
              });
            });
            add(view, addr, line(copy, btn('Notes' + (thread ? ' (' + thread.notes.length + ')' : ''), conversation), withdraw),
              hint(link.paused ? 'Paused. Publish a sheet to resume this link.' : 'The address stays the same when you switch sheets.'));
          }
          add(view, group(line(h('h3', 'Sheet shown to chef'), btn('Share ' + (Number(buyer.share) || 0) + '%', allocation)),
            line(mark('Season planning', !live, () => switchTo(scope())), mark('Live harvest', live, () => switchTo('live'))),
            live ? hint('Shows this kitchen’s share. Earlier planning requests stay in Notes.') :
              [h('b', 'What can they request?'), line(mark('Planned crops only', draft.mode === 'planned', () => switchTo('planned')),
                mark('Full seed library', draft.mode === 'library', () => switchTo('library'))),
              hint(draft.mode === 'library' ? 'Includes unplanted crops and varieties.' : 'Only crops and varieties on the commercial plan.')]),
            group(line(h('h3', 'What they see'), count),
              line(Object.entries(kinds).map(([k, name]) => mark(name, draft.kinds.includes(k), () => {
                draft.kinds = draft.kinds.includes(k) ? draft.kinds.filter(x => x !== k) : [...draft.kinds, k];
                draw();
              }))),
              h('details', h('summary', { style: { padding: '12px 0', cursor: 'pointer' } }, 'Crops & varieties'), find, results),
              preview, publish));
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
