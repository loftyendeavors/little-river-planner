/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Which varieties of a crop are grown (#1383; drawing: docs/design/round-4/crop-library, "Later"): the crops at the left, and beside them each
 * variety named, with its photo and the days to its first picking against the crop's. Names are typed or pasted, and nothing is in the plan until
 * Add, which is one step that Undo takes back. It lies over the Crops page, and Crops brings that back.
 *
 * js/whichkinds.js reads the names and makes the records.
 *
 *   LRFKindsPage.open(cropId), shut(), on()
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, P = root.LRFParts, K = root.LRFWhichKinds, T = root.LRFThumbs, { $, h, add, clear, num } = UI;
  const NAMED = 2, plural = (n, one, many) => `${num(n)} ${n === 1 ? one : many}`;

  // id: the crop in hand, '' while the page is shut. lists: the names put down for a crop and not added yet, kept while other crops are looked at
  const ui = { id: '', lists: new Map(), said: '', busy: false };
  const found = new Map();                                              // a name's own photo in the store, '' where it has none
  const on = () => !!ui.id, up = () => on() && App.state.view === 'assume' && App.state.ready;
  const crop = () => App.state.engine.crop(ui.id), list = () => ui.lists.get(ui.id) || [], kindsOf = id => App.state.engine.varietiesOf(id);
  const low = name => name.replace(/^\p{L}+/u, w => (w === w.toUpperCase() && w.length > 1 ? w : w.toLowerCase()));
  const nameOf = c => UI.cropName(c.name);
  const picture = (o, size) => h('span.np-ki-photo', T.el({ color: App.state.engine.cropColor(App.state.engine.crop(o.cropId)), size, ...o }));

  // ── the crops ──
  /** The crops of the farm that have varieties: a microgreen's are its trays (js/cropview.js). */
  const mine = () => root.LRFCropView.crops().list.filter(m => !m.hc.micro);
  function cropRow(m) {
    const names = kindsOf(m.id).map(v => v.name), more = names.length - NAMED;
    return h('button.np-ki-crop', { type: 'button', 'aria-current': m.id === ui.id ? 'true' : null, dataset: { crop: m.id }, onclick: () => choose(m.id) }, picture({ cropId: m.id, label: m.c.name }, 44),
      h('span', h('b', nameOf(m.c)), names.length ? h('small', names.slice(0, NAMED).join(', ') + (more > 0 ? ` and ${num(more)} more` : '')) : null));
  }

  // ── the varieties ──
  function facts() {
    const c = crop(), eng = App.state.engine, m = root.LRFCropView.crops().get(ui.id), K1 = K.bedDays(eng, c, m ? m.places : []), at = eng.timingFor(c.id, null, K1.env);
    return { c, ...K1, words: [at.nursery > 0 ? `started inside for ${plural(Math.round(at.nursery / 7 * 10) / 10, 'week', 'weeks')}` : '', +c.inRow > 0 ? `${num(+c.inRow, 1)} in apart` : '', K1.days ? `first picked ${plural(K1.days, 'day', 'days')} after ${K1.from}` : ''].filter(Boolean) };
  }
  function ownPhoto(x) {
    const key = `${ui.id}|${x.name}`;
    if (found.has(key)) return found.get(key);
    found.set(key, '');
    T.byName(x.name, crop()).then(uri => {
      if (!uri) return;
      found.set(key, uri);
      const img = [...$('kindsWrap').querySelectorAll('.np-ki-new')].find(el => el.dataset.name === x.name && el.dataset.crop === key.split('|')[0])?.querySelector('.np-ki-photo');
      if (img) img.replaceChildren(face(uri));
    }).catch(() => found.delete(key));                                  // the store was not reached: asked again at the next drawing
    return '';
  }
  const face = src => h('img', { src, alt: '', decoding: 'async', draggable: false });
  const against = (n, f) => (f.days && n !== f.days ? h('small', `not ${num(f.days)}`) : null);
  function leaveOut(x) {
    ui.lists.set(ui.id, list().filter(y => y !== x));
    ui.said = '';
    draw();
    $('kindsNames')?.focus();
  }
  function card(x, f) {
    const uri = ownPhoto(x), rest = h('span.np-ki-not', against(x.days || f.days, f));
    const set = n => {
      x.days = n == null ? null : K.whole(Math.round(n));
      clear(rest).append(...[against(x.days || f.days, f)].filter(Boolean));
      if (!x.days) draw();                                              // an emptied box goes back to the crop's days
    };
    return h('li.np-ki-one.np-ki-new', { dataset: { name: x.name, crop: ui.id } }, uri ? h('span.np-ki-photo', face(uri)) : picture({ cropId: ui.id, label: x.name }, 216),
      h('div', h('h3', x.name), h('p', 'First picked after'), h('div.np-ki-days', P.figure(`${x.name}, days to its first picking`, x.days || f.days, 'days', { set, hint: 'how many' }), rest)),
      P.key('', () => leaveOut(x), { icon: 'close', label: `Leave out ${x.name}`, hook: 'ki-out' }));
  }
  function kept(v, f) {
    const at = App.state.engine.timingFor(ui.id, v.id, f.env), own = at.source === 'variety' || at.source === 'supplier' || !!at.mine, days = own ? at.bed : f.days;
    return h('li.np-ki-one', { dataset: { variety: v.id } }, picture({ varietyId: v.id, cropId: ui.id, label: v.name }, 216),
      h('div', h('h3', v.name), days ? [h('p', 'First picked after'), h('p.np-ki-days', h('b', plural(days, 'day', 'days')), against(days, f))] : null));
  }
  /** Put names to the list of the crop in hand, and empty the box they were typed in. A name that came into the plan while it waited is dropped. */
  function take(text) {
    const got = K.gather([], [...list(), ...K.read(text)], kindsOf(ui.id)), same = [...got.here, ...got.twice], input = $('kindsNames');
    ui.lists.set(ui.id, got.list);
    ui.said = same.length ? `${same.join(', ')} ${same.length === 1 ? 'is' : 'are'} here already.` : '';
    if (input) input.value = '';
  }
  const typed = () => $('kindsNames')?.value.trim() || '';
  function names() {
    const go = text => {
      take(text);
      draw();
      $('kindsNames').focus();
    };
    const entered = e => {
      if (e.key !== 'Enter' || !input.value.trim()) return;
      e.preventDefault();
      go(input.value);
    };
    // a box of one line runs the lines of a pasted list together, so the list is read before it gets there
    const pasted = e => {
      const text = e.clipboardData?.getData('text/plain') || '';
      if (!/[\n\r\t]/.test(text.trim())) return;
      e.preventDefault();
      go(`${input.value}\n${text}`);
    };
    const input = h('input', { type: 'text', id: 'kindsNames', placeholder: 'Type or paste names', 'aria-label': `Names of ${low(crop().name)}, with commas between them`, autocomplete: 'off', spellcheck: false, enterKeyHint: 'done',
      onkeydown: entered, onpaste: pasted,
      oninput: () => { put.hidden = !input.value.trim(); } });
    const put = P.key('Put Down', () => go(input.value), { look: 'pale', hook: 'ki-put' });
    return h('div.np-ki-names', input, put);
  }
  async function save() {
    if (ui.busy) return;
    take(typed());
    const id = ui.id, c = crop(), steps = K.steps(App.state.engine, list(), c, facts(), () => 'v_named_' + App.uid()), made = steps.filter(op => op.kind === 'variety').map(op => op.after);
    if (!made.length) return draw();
    ui.busy = true;
    try {
      if (!await App.revise(made.length === 1 ? `${made[0].name} added to ${c.name}` : `${num(made.length)} varieties added to ${c.name}`, steps, { still: true })) return;
      ui.lists.delete(id);
      ui.said = '';
      App.rebuildThumbs(made.map(v => v.id));
    } finally {
      ui.busy = false;
      draw();
    }
  }

  // ── drawing ──
  function draw() {
    const host = $('kindsWrap');
    host.hidden = !on();
    $('cdWrap').hidden = on();
    if (!up()) return;
    if (!crop()) return shut();
    const small = P.onPhone(), f = facts(), m = root.LRFCropView.crops().get(ui.id), saved = kindsOf(ui.id), waits = list(), scrolled = host.querySelector('.np-ki-mine')?.scrollTop || 0, box = $('kindsNames'), text = box ? box.value : '', held = !!box && document.activeElement === box;
    const title = `Which ${low(nameOf(f.c))}${small ? '?' : ' do you grow?'}`, plan = f.words.length ? `${m && m.n ? 'In your plan' : 'Its own figures'}: ${f.words.join(', ')}` : '';
    const main = waits.length ? P.key(waits.length === 1 ? 'Add This One' : `Add These ${num(waits.length)}`, save, { look: 'go', big: true, hook: 'ki-add' }) : null;
    const top = h('div.np-ki-top', waits.length || saved.length ? h('h2', waits.length ? `${num(waits.length)} to add` : plural(saved.length, 'variety', 'varieties')) : null, names());
    const cards = [waits.length ? [h('ul', { role: 'list' }, waits.map(x => card(x, f)))] : null,
      !small && main ? h('div.np-ki-keys', main) : null,
      saved.length ? [waits.length ? h('h2', 'You grow already') : null, h('ul', { role: 'list' }, saved.map(v => kept(v, f)))] : null,
      !waits.length && !saved.length ? h('p.np-ki-none', 'None named yet. The crop is planned by its own figures until you name one.') : null];
    add(clear(host), small ? P.phoneHead(title, { back: shut, note: f.days ? `First picked after ${plural(f.days, 'day', 'days')}` : null })
      : h('header.np-head', P.key('Crops', shut, { icon: 'left', look: 'white', hook: 'ki-back' }), h('h1', title), plan ? h('p.np-ki-plan', plan) : null),
    h('div.np-ki-two', small ? null : h('nav.np-ki-mine', { 'aria-label': 'Crops' }, mine().map(cropRow)), h('section.np-ki-kinds', top, h('p.np-ki-said', { role: 'status' }, ui.said), cards)),
    small && main ? h('div.np-ki-foot', main) : null);
    const nav = host.querySelector('.np-ki-mine');
    if (nav) nav.scrollTop = scrolled;
    if (text) $('kindsNames').value = text;
    host.querySelector('[data-hook="ki-put"]').hidden = !text.trim();
    if (held) $('kindsNames').focus();
  }
  function choose(id) {
    if (!App.state.engine.crop(id)) return;
    const first = !on();
    if (typed()) take(typed());                                          // names typed and not put down stay with their own crop
    Object.assign(ui, { id, said: '' });
    draw();
    if (first) $('kindsWrap').querySelector('.np-ki-crop[aria-current]')?.scrollIntoView({ block: 'center' });
    if (!P.onPhone()) $('kindsNames')?.focus();
  }
  function open(cropId) {
    if (App.state.view !== 'assume') root.LRFSowView.openPage('assume');
    choose(cropId);
  }
  function shut() {
    if (!on()) return;
    if (typed() && crop()) take(typed());
    ui.id = '';
    draw();
  }
  function init() {
    const again = () => on() && draw();
    for (const what of ['plan', 'phone', 'photos']) App.on(what, again);
    App.on('view', () => App.state.view !== 'assume' && shut());
  }
  root.LRFKindsPage = { init, open, shut, on, crop: () => ui.id };
})(window);
