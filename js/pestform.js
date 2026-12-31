/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Writing down a look, a spray or a release, and putting right a cover (#1551, docs/design/pests-and-diseases/record-1): what was done, where, with what, and one form that says
 * at its foot what follows from it. On a phone it is a page of its own at each step, on a computer one window. js/pestlog.js keeps what is saved and
 * works out the hours and days the foot says, so the form can't promise what the page won't.
 *
 *   LRFPestForm.open()        asks what was done
 *   LRFPestForm.look(row)     looks again where a find was
 *   LRFPestForm.find(sign, places)   a sign of js/pestlooks.js was found in one of these places: asks which, then its beds
 *   LRFPestForm.edit(id)      an entry as it was saved, to put right or take out
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, E = root.LRFEngine, P = root.LRFParts, F = root.LRFCore, Log = root.LRFPestLog, Page = root.LRFPestsPage, Products = root.LRFPestProducts, Finds = root.LRFWalkFinds, Looks = root.LRFPestLooks, Thumbs = root.LRFThumbs;
  const { h, num, toast } = root.LRFUI;
  const AGAIN = 7;        // days until a find is looked at again: a round of thrips or aphids in a warm house
  const TILES = 5;        // problems that have a picture to press at once; the rest are under Something Else
  const FIRST = ['thrips', 'leafMold', 'aphids', 'powderyMildew', 'mites', 'broadMites', 'bactSpot', 'bacterial', 'whitefly', 'grayMold'];   // what is met most often, first
  const UNITS = ['oz', 'fl oz', 'lb', 'g', 'ml', 'tsp', 'tbsp'];
  const ASKS = { find: 'Where Did You See It?', look: 'Where Did You Look?', spray: 'Where Did You Spray?', release: 'Where Did You Release?' };
  const phone = () => P.onPhone(), book = () => App.state.plan?.lrfNext?.waterFeed || {}, stamp = () => new Date().toISOString();
  const { low, shortDay, weekDay } = Page;
  let box = null, now = null, trail = [];

  // ── the window ──
  function shut() {
    if (box) box.close();
  }
  /** The day the form stands on: today's, also where the window was left open over midnight, until the grower chooses another. */
  const today = () => {
    if (!now.chosen) now.day = App.today();
  };
  function go(step) {
    if (now.step) trail.push(now.step);
    today();
    now.step = step;
    show();
  }
  function back() {
    now.step = trail.pop();
    show();
  }
  /** One step on screen: its title over a gray line, what it holds, and its foot. */
  function stage(title, note, body, foot, { up } = {}) {
    const cross = P.key('', shut, { icon: 'close', look: 'white', label: 'Close', hook: 'pest-close' }), before = trail.length ? back : null;
    const small = up && phone(), same = box.dataset.step === now.step, top = same ? box.scrollTop : 0, keys = () => [...box.querySelectorAll('button, input, select')], at = same ? keys().indexOf(document.activeElement) : -1;
    box.dataset.step = now.step;
    box.toggleAttribute('data-up', !!small);
    box.setAttribute('aria-label', title);
    const head = phone() && !small ? P.phoneHead(root.LRFUI.own(title), { note, back: before, scout: cross })
      : h('header', before ? P.key('', before, { icon: 'left', look: 'white', label: 'Back' }) : null, h('div', h('h2', { 'data-own': true }, title), note ? h('small', note) : null), cross);
    box.replaceChildren(head, ...[body].flat(2).filter(Boolean), ...(foot ? [h('div.np-pest-foot', foot)] : []));
    box.scrollTop = top;
    if (at >= 0) keys()[at]?.focus({ preventScroll: true });
  }
  function start(first) {
    if (box) box.remove();
    trail = [];
    now = { id: App.uid(), day: App.today(), photos: [], ...first };
    box = h('dialog.np.np-dialog.np-pest-win', { dataset: { hook: 'pest-form' } });
    box.toggleAttribute('data-phone', phone());
    box.addEventListener('cancel', e => {
      e.preventDefault();
      if (trail.length) back();
      else shut();
    });
    const mine = box;
    box.addEventListener('close', () => {
      mine.remove();
      if (box === mine) box = null;
    }, { once: true });
    document.body.append(box);
    show();
    box.showModal();
  }
  const STEPS = { what, where, product, spray: sprayForm, release: releaseForm, look: lookPage, others, found, clean, cover };
  const show = () => STEPS[now.step]();

  // ── what, and where ──
  function what() {
    const one = (kind, picture, name, note) => h('button', { type: 'button', dataset: { hook: 'pest-kind', kind }, onclick: () => {
      now.kind = kind;
      go('where');
    } }, picture, h('p', h('b', name), h('small', note)), P.icon('right'));
    stage('What Did You Do?', '', h('div.np-pest-did', one('look', Page.pic('look', Finds.findPic('p-thrips')), 'Looked', 'Found something, or nothing'),
      one('spray', Page.pic('spray'), 'Sprayed', 'Keep out, and when to pick'), one('release', Page.pic('release'), 'Released', 'Sachets or loose, and the next')), null, { up: true });
  }
  function where() {
    const eng = App.state.engine, houses = F.houseIds(eng), today = App.today();
    const all = eng.plan.gardens.filter(g => (!now.among || now.among.includes(g.id)) && g.active !== false && Page.named(g.id) && Page.bedsOf(g.id).length && !Page.bedsOf(g.id).every(id => eng.isRack(eng.bedOf(id))));
    const group = (words, list) => (list.length ? [h('h3', words), list.map(g => h('button', { type: 'button', dataset: { hook: 'pest-where', garden: g.id }, onclick: () => {
      if (now.among) {
        now.gardenId = g.id;
        return choose(now.code);
      }
      Object.assign(now, { gardenId: g.id, beds: null, code: '', why: undefined, product: null });
      go(now.kind === 'look' ? 'look' : 'product');
    } }, h('b', g.name), h('small', Page.cropWords(Page.bedsOf(g.id), today, 2) || 'Nothing stands here now')))] : null);
    stage(ASKS[now.among ? 'find' : now.kind], weekLong(now.day), h('div.np-pest-farm', group('Houses', all.filter(g => houses.includes(g.id))), group('Field', all.filter(g => !houses.includes(g.id)))));
  }
  const weekLong = iso => E.s2d(iso).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
  const gardenName = () => Page.placeWords({ gardenId: now.gardenId, bedIds: [] });
  const placeNote = () => {
    const crops = low(Page.cropWords(Page.bedsOf(now.gardenId), now.day, 2));
    return [gardenName(), crops].filter(Boolean).join(', ');
  };

  // ── with what ──
  function product() {
    const place = Page.kindOf(now.gardenId, now.day), { offered, left } = Products.offer(now.kind, Log.products(book()), place), spray = now.kind === 'spray';
    const row = x => h('button.np-pest-prod', { type: 'button', dataset: { hook: 'pest-product', product: x.id }, onclick: () => take(x) }, h('p', h('b', x.name), x.use ? h('small', x.use) : null),
      !spray ? P.icon('right') : x.rei === null || (x.phi === null && !x.byCrop) ? h('span', { dataset: { no: '' } }, 'Label not entered')
        : [h('span', { 'data-long': x.rei > 4, 'data-seen': !x.seen.rei }, `${num(x.rei)} h`), h('span', { 'data-seen': !x.seen.phi }, x.byCrop ? 'By crop' : `${num(x.phi)} ${x.phi === 1 ? 'day' : 'days'}`)]);
    const names = left.map((x, i) => (i && !spray ? Page.low(x.name) : x.name)), why = spray ? (place.covered ? 'their labels rule out food crops in a greenhouse' : 'their labels are for flowers') : 'they don’t suit tomatoes';
    stage(spray ? 'What Did You Spray?' : 'What Did You Release?', placeNote(), h('section.np-card', { 'data-spray': spray },
      h('div.np-pest-cols', h('span', 'What you use'), spray ? [h('span', 'Keep out'), h('span', 'To picking')] : null), offered.map(row),
      h('button.np-pest-prod', { type: 'button', dataset: { hook: 'pest-product', product: '' }, onclick: () => take({ id: '', name: '', rei: null, phi: null, form: 'sachets', treats: [] }) }, h('p', h('b', 'Something else'), h('small', 'Type its name')), P.icon('plus')),
      spray && offered.some(x => !x.own && x.rei !== null) ? h('p.np-pest-not', 'Gray figures are published ones. You check them against your own label the first time.') : null,
      names.length ? h('p.np-pest-not', { dataset: { hook: 'pest-left' } }, `${Page.list(names)} ${names.length > 1 ? 'aren’t' : 'isn’t'} here: ${names.length > 1 ? why : why.replace('their labels rule', 'its label rules').replace('their labels are', 'its label is').replace('they don’t suit', 'it doesn’t suit')}.`) : null));
  }
  const five = ms => {
    const d = new Date(ms - ms % 300000);
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  };
  /** A product is chosen: the form opens on what is known of it, and on the last find here that it answers. Its day and both its times are of one moment. */
  function take(x) {
    today();
    const ended = Date.now(), began = Math.max(ended - 1800000, new Date(ended).setHours(0, 0, 0, 0));
    const last = Log.entries(book()).find(row => row.kind === now.kind && row.product === x.id), mine = Log.entries(book()).find(row => row.by);
    const find = findsHere().find(f => (x.treats || []).includes(f.code));
    Object.assign(now, { product: x, name: x.name, by: mine?.by || '', how: last?.how || '', why: now.why || find?.code || '', beds: now.beds || Page.bedsOf(now.gardenId).filter(standsIn), note: '' });
    if (!now.beds.length) now.beds = Page.bedsOf(now.gardenId);
    if (now.kind === 'spray') Object.assign(now, { start: five(began), end: five(ended), rei: x.rei, phi: x.phi, mixed: null, used: null, unit: last?.used?.unit || 'oz', read: [], same: false });
    else {
      const form = last?.form || x.form || 'sachets';
      Object.assign(now, { form, count: last?.count ?? null, came: 'alive', weeks: last ? last.weeks : x.weeks ?? null, lead: last?.lead ?? Products.LEAD });
    }
    go(now.kind);
  }
  const standsIn = id => App.state.engine.cropsAt(id, E.s2d(now.day)).length > 0;
  /** The finds of this garden in the last month, the newest first, one a problem. */
  function findsHere() {
    const from = Log.plus(now.day, -30), seen = new Set();
    return Page.record().filter(row => row.kind === 'look' && !row.none && row.code && row.day >= from && row.day <= now.day && row.places.some(p => p.gardenId === now.gardenId))
      .filter(row => !seen.has(row.code) && seen.add(row.code));
  }

  // ── the parts of a form ──
  const ask = (name, ...x) => h('div.np-pest-ask', h('span', name), h('div', x));
  const asked = (name, ...x) => h('div.np-pest-ask', { 'data-tall': true }, h('span', name), h('div', x));
  function foot() {
    const el = box.querySelector('.np-pest-foot');
    if (!el) return;
    const [says, row] = (now.kind === 'spray' ? sprayFoot : now.kind === 'release' ? releaseFoot : now.kind === 'cover' ? coverFoot : now.none ? cleanFoot : foundFoot)();
    el.firstElementChild.replaceWith(says);
    // the key stays the same one while a field is left for it, or its press would be lost
    const was = [...el.querySelectorAll('.np-key')], next = [...row.querySelectorAll('.np-key')];
    if (was.length !== next.length || was.some((key, i) => key.textContent !== next[i].textContent)) el.lastElementChild.replaceWith(row);
    else was.forEach((key, i) => (key.disabled = next[i].disabled));
  }
  const set = (key, value) => {
    now[key] = value;
    foot();
  };
  /** The beds of the garden, each to press on or off. All on is the whole garden. */
  function beds() {
    const all = Page.bedsOf(now.gardenId), eng = App.state.engine;
    if (all.length < 2) return null;
    const keys = all.map(id => {
      const key = h('button', { type: 'button', 'aria-pressed': String(now.beds.includes(id)), dataset: { hook: 'pest-bed', bed: id }, onclick: () => {
        now.beds = now.beds.includes(id) ? now.beds.filter(x => x !== id) : [...now.beds, id];
        key.setAttribute('aria-pressed', String(now.beds.includes(id)));
        foot();
      } }, h('b', eng.bedOf(id).bed), h('small', Page.cropWords([id], now.day, 1)), P.icon('tick'));
      return key;
    });
    return asked('Where', h('div.np-pest-beds', { 'data-many': all.length > 6 }, keys));
  }
  const places = () => {
    const all = Page.bedsOf(now.gardenId), whole = all.length === now.beds.length && all.every(id => now.beds.includes(id));   // a bed since closed stays named
    return [{ gardenId: now.gardenId, bedIds: whole ? [] : now.beds }];
  };
  const field = (key, attrs, unit) => h('label.np-pest-val', h('input', { value: now[key] ?? '', ...attrs, oninput: e => set(key, e.target.value) }), unit ? h('small', unit) : null);
  const amount = (key, label, unit, attrs) => h('label.np-pest-val', h('input', { type: 'number', min: 0, step: 'any', inputmode: 'decimal', value: now[key] ?? '', placeholder: '–', 'aria-label': label, ...attrs, oninput: e => {
    if ((key === 'rei' || key === 'phi') && !now.read.includes(key)) now.read.push(key);   // a figure typed is one the grower has read
    set(key, e.target.value === '' ? null : e.target.valueAsNumber);
  } }), unit);
  const dayField = () => ask('Day', h('label.np-pest-val', h('input', { type: 'date', value: now.day, max: App.today(), 'aria-label': 'Day', dataset: { hook: 'pest-day' }, onchange: e => {
    if (!e.target.value) return;
    now.chosen = true;
    set('day', e.target.value);
  } })));
  const nameField = () => (now.product.id && !now.editing ? null : ask('Name', field('name', { type: 'text', 'aria-label': 'Name', placeholder: 'As its label says', dataset: { hook: 'pest-name' } })));
  /** What it was for: the finds of this garden first, then what its crops can have. */
  function why() {
    const finds = findsHere(), codes = new Set(finds.map(x => x.code)), all = Page.problemsAt(now.gardenId, now.day), rest = all.filter(x => !codes.has(x.code)), pic = () => (x => (x ? x.pic : Page.picOf(now.why)))(all.find(x => x.code === now.why));
    const face = h('span.np-pest-face'), draw = () => face.replaceChildren(...(pic() ? [h('img', { src: pic(), alt: '' })] : []));
    const pick = h('select', { 'aria-label': 'What for', dataset: { hook: 'pest-why' }, onchange: () => {
      set('why', pick.value);
      draw();
    } }, h('option', { value: '' }, 'Nothing in particular'), finds.map(x => h('option', { value: x.code }, `${Page.problemName(x.code)}, ${shortDay(x.day)}`)), rest.map(x => h('option', { value: x.code }, x.name)),
    now.why && !codes.has(now.why) && !rest.some(x => x.code === now.why) ? h('option', { value: now.why }, Page.problemName(now.why)) : null);
    pick.value = now.why || '';
    draw();
    return ask('For', h('label.np-pest-val', face, pick));
  }
  const noteField = () => ask('Note', field('note', { type: 'text', 'aria-label': 'Note', placeholder: 'Anything else', dataset: { hook: 'pest-note' } }));
  const then = pairs => h('div.np-pest-then', pairs.map(([small, b]) => h('p', h('small', small), h('b', b))));
  const said = words => h('p.np-pest-why', { role: 'status' }, words);
  /** The keys at the foot. An entry already saved can be taken out as well. */
  const keys = (words, ready) => h('div', now.editing ? P.key('Take Out', takeOut, { big: true, look: 'white', hook: 'pest-out-key' }) : null, P.key(words, save, { look: 'go', big: true, shut: !ready, hook: 'pest-save' }));

  // ── a spray ──
  function fieldsOf() {
    const same = now.editing ? { find: now.editing.find, epa: now.editing.epa } : { epa: now.product?.epa };
    const base = { ...same, id: now.id, kind: now.kind, day: now.day, places: places(), by: now.by, note: now.note, at: stamp() };
    if (now.kind === 'look') return { ...base, by: undefined, ...(now.none ? { none: true, code: now.code } : { code: now.code, level: now.level, end: now.end, photos: now.photos.map(x => x.id), again: Log.plus(now.day, AGAIN) }) };
    if (now.kind === 'cover') return { ...base, why: now.why };
    const what_ = { product: now.product.id || now.id, name: now.name.trim(), why: now.why };
    const find = findsHere().find(x => x.code === now.why && !x.walk);
    if (find) what_.find = find.id;
    if (now.kind === 'spray') return { ...base, ...what_, start: now.start, end: now.end, how: now.how, rei: now.rei, phi: now.phi, mixed: { n: now.mixed, unit: 'gal' }, used: { n: now.used, unit: now.unit } };
    return { ...base, ...what_, form: now.form, count: now.count, came: now.came, weeks: now.weeks, lead: now.lead, ordered: now.editing?.ordered };
  }
  /** The book with the form as it stands written into it, or the reason it can't be. */
  function tried() {
    try {
      if (!now.beds.length) return { why: 'Press the beds.' };
      if (now.day > App.today()) return { why: 'Choose today or a day before it.' };
      return { book: Log.save(book(), fieldsOf()) };
    } catch (error) {
      return { why: error.message };
    }
  }
  function sprayForm() {
    const x = now.product;
    const hint = now.editing ? '' : x.byCrop ? 'Days to picking differ from crop to crop: read them off your label.' : x.own ? 'From your label, as you entered it. Days to picking can differ from crop to crop.' : x.rei === null && x.phi === null ? 'Read both off your label. Until you do, the page says to keep out.' : 'Published figures. Check them against your own label.';
    const same = x.own || now.editing || (x.rei === null && x.phi === null) ? null : h('button.np-pest-read', { type: 'button', 'aria-pressed': String(now.same), dataset: { hook: 'pest-read' }, onclick: () => {
      now.same = !now.same;
      same.setAttribute('aria-pressed', String(now.same));
    } }, h('i', P.icon('tick')), 'My label says this');
    stage(now.name || 'A Spray', placeNote(), h('section.np-card', nameField(), beds(), dayField(),
      ask('When', field('start', { type: 'time', 'aria-label': 'Began', dataset: { hook: 'pest-start' } }), h('i', 'to'), field('end', { type: 'time', 'aria-label': 'Ended', dataset: { hook: 'pest-end' } })),
      asked('Label', h('div.np-pest-label', h('div', amount('rei', 'Hours to keep out', h('small', 'hours to keep out'), { dataset: { hook: 'pest-rei' } }), amount('phi', 'Days to picking', h('small', 'days to picking'), { step: 1, dataset: { hook: 'pest-phi' } })), hint ? h('small', hint) : null, same)),
      why(), ask('Used', amount('mixed', 'Gallons mixed', h('small', 'gal mixed')), amount('used', 'Product used', h('select', { 'aria-label': 'Unit', onchange: e => set('unit', e.target.value) }, UNITS.map(u => h('option', { selected: u === now.unit }, u))))),
      ask('By', field('by', { type: 'text', 'aria-label': 'Who sprayed', placeholder: 'Who' }), field('how', { type: 'text', 'aria-label': 'With what', placeholder: 'With what' })), noteField()), sprayFoot());
  }
  function sprayFoot() {
    const got = tried();
    if (!got.book) return [said(got.why), keys('Save Spray', false)];
    const row = Log.entries(got.book).find(x => x.id === now.id), { until, last } = Log.hours(row), from = row.phi === null ? '' : row.phi ? Log.plus(last, row.phi + 1) : null;
    return [then([['Keep out until', until === null ? 'Its label is read' : Page.until(until)], ['Picking', from === null ? 'No wait' : from ? `From ${weekDay(from)}` : 'Its label is read']]), keys('Save Spray', true)];
  }

  // ── a release ──
  function releaseForm() {
    const redraw = (key, value) => {
      now[key] = value;
      show();
    };
    const step = (key, name, unit, by, least, first) => P.stepper(name, now[key] ?? 0, unit, way => redraw(key, Math.max(least, (now[key] ?? (way > 0 ? first - by : 0)) + way * by) || null), { least, most: key === 'weeks' ? 26 : key === 'lead' ? 90 : undefined, typed: key === 'count' ? { id: 'pestCount', set: n => set(key, n) } : undefined });
    stage(now.name || 'A Release', placeNote(), h('section.np-card', nameField(), beds(), dayField(),
      ask('How', P.segment('How', [['sachets', 'Sachets'], ['loose', 'Loose']], now.form, v => redraw('form', v))), ask('How many', step('count', now.form === 'sachets' ? 'Sachets' : 'How many', '', now.form === 'sachets' ? 10 : 100, 0, now.form === 'sachets' ? 10 : 100)),
      ask('They came', P.segment('They came', [['alive', 'Alive'], ['weak', 'Weak']], now.came, v => redraw('came', v))), why(),
      ask('Again in', step('weeks', 'Weeks', now.weeks === 1 ? 'week' : 'weeks', 1, 0, 1)), now.weeks ? ask('Order ahead', step('lead', 'Days to order ahead', now.lead === 1 ? 'day' : 'days', 1, 0, 1)) : null, noteField()), releaseFoot());
  }
  function releaseFoot() {
    const got = tried();
    if (!got.book) return [said(got.why), keys('Save Release', false)];
    const due = now.weeks ? Log.plus(now.day, now.weeks * 7) : '';
    return [due ? then([[now.form === 'sachets' ? 'Hang the next' : 'Release the next', weekDay(due)], ['Order it by', weekDay(Log.plus(due, -(now.lead || 0)))]]) : said('No next one is asked for.'), keys('Save Release', true)];
  }

  // ── a look ──
  const photoKey = again => {
    const file = h('input', { type: 'file', accept: 'image/*', capture: 'environment', hidden: true, dataset: { hook: 'pest-photo' }, onchange: async () => {
      const picked = file.files[0];
      file.value = '';
      if (!picked) return;
      const mine = now;
      try {
        const uri = await Thumbs.make(picked, Finds.SHOT_PX);
        if (now !== mine || !box) return;
        now.photos.push({ id: App.uid(), uri });
        again();
      } catch {
        toast('That picture could not be read. Take another photo.');
      }
    } });
    const n = now.photos.length;
    return [P.key(n ? `Photo, ${num(n)} taken` : 'Photo', () => file.click(), { big: true, shut: n >= Log.MAX_PHOTOS }), file];
  };
  function lookPage() {
    now.beds = now.from || Page.bedsOf(now.gardenId);
    const all = Page.problemsAt(now.gardenId, now.day), rank = x => (FIRST.includes(x.code) ? FIRST.indexOf(x.code) : FIRST.length), tiles = all.filter(x => x.pic).sort((a, b) => rank(a) - rank(b)).slice(0, TILES);
    const nothing = () => {
      today();
      Object.assign(now, { none: true, code: '', photos: [] });
      save();
    };
    stage(Page.placeWords(places()[0]), Page.cropWords(now.beds, now.day), [h('div.np-pest-tiles', tiles.map(x => tile(x)), h('button.np-pest-else', { type: 'button', dataset: { hook: 'pest-else' }, onclick: () => go('others') }, 'Something Else')),
      h('div.np-pest-title', h('small', tiles.length ? 'Illustrations. Press what you see' : 'Press what you see'), h('h2', 'Anything Here?'))], h('div', photoKey(show), P.key('Nothing There', nothing, { look: 'go', big: true, hook: 'pest-nothing' })));
  }
  const choose = code => {
    Object.assign(now, { code, none: false, level: now.level || 'few', beds: now.from || (Page.bedsOf(now.gardenId).length > 1 ? [] : Page.bedsOf(now.gardenId)) });
    go('found');
  };
  const tile = x => {
    const el = P.photo(x.words, x.pic, () => choose(x.code));
    el.dataset.hook = 'pest-tile';
    el.dataset.code = x.code;
    return el;
  };
  function others() {
    const all = Page.problemsAt(now.gardenId, now.day), typed = h('input', { type: 'text', 'aria-label': 'What you saw', placeholder: 'Or type what you saw', dataset: { hook: 'pest-typed' } });
    const add = () => typed.value.trim() && choose(typed.value.trim());
    typed.onkeydown = e => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      add();
    };
    stage('What Did You See?', placeNote(), [h('p.np-pest-tell', 'The pictures are illustrations.'), h('section.np-card', all.map(x => h('button.np-pest-prod.np-pest-seen', { type: 'button', dataset: { hook: 'pest-other', code: x.code }, onclick: () => choose(x.code) }, Page.pic('look', x.pic), h('p', h('b', x.name), x.say ? h('small', x.say) : null), P.icon('right'))))],
      h('div', h('label.np-pest-val', typed), P.key('Next', add, { look: 'go', big: true })));
  }
  function found() {
    const known = Page.problemsAt(now.gardenId, now.day).find(x => x.code === now.code), name = Page.problemName(now.code), own = now.photos.at(-1)?.uri, src = own || (now.sign ? now.sign.pic && Page.picOf(now.code, now.sign.pic) : known ? known.pic : Page.picOf(now.code)) || '';   // a sign with no true picture has words, not another crop's picture
    const pick = key => value => {
      now[key] = value;
      show();
    };
    stage(gardenName(), Page.cropWords(Page.bedsOf(now.gardenId), now.day), [h('figure.np-pest-big', { 'data-none': !src }, src ? h('img', { src, alt: own ? 'Your photo' : '' }) : null, h('figcaption', name, src && !own ? h('small', 'Illustration') : null)), (say => (say ? h('p.np-pest-tell', say) : null))(now.sign?.say || known?.say || Looks.LOOKS.find(x => x.code === now.code)?.say),
      h('section.np-card', beds(), dayField(), ask('How many', P.segment('How many', [['few', 'A few'], ['many', 'Many'], ['all', 'All over']], now.level, pick('level'))), ask('Which end', P.segment('Which end', [['north', 'North'], ['middle', 'Middle'], ['south', 'South']], now.end, pick('end'))), noteField())], foundFoot());
  }
  /** An entry of nothing there, opened again: where, when and a note are all it holds. */
  function clean() {
    stage(now.code ? `No ${low(Page.problemName(now.code))}` : 'Nothing There', placeNote(), h('section.np-card', beds(), dayField(), noteField()), cleanFoot());
  }
  function cleanFoot() {
    const got = tried();
    return [said(got.book ? 'You looked, and found nothing.' : got.why), keys('Save', !!got.book)];
  }
  /** The beds a cover was laid over, opened again: some may have been left bare. */
  function cover() {
    stage('Covered', placeNote(), h('section.np-card', beds(), dayField(), noteField()), coverFoot());
  }
  function coverFoot() {
    const got = tried();
    return [got.book ? then([['Keeps out', now.why ? Page.problemName(now.why) : 'Insects']]) : said(got.why), keys('Save', !!got.book)];
  }
  function foundFoot() {
    const got = tried(), words = `Save ${Page.problemName(now.code)}`, row = keys(words.length > 22 ? 'Save' : words, !!got.book);
    row.prepend(...photoKey(show));
    return [got.book ? then([['Asked again', weekDay(Log.plus(now.day, AGAIN))], ['Photos', now.photos.length ? num(now.photos.length) : 'None']]) : said(got.why), row];
  }

  // ── saving ──
  async function save() {
    const got = tried(), was = now;
    if (!got.book) return toast(got.why);
    let next = got.book, words = 'Written down: nothing there';
    if (now.kind === 'look' && !now.none) words = `Written down: ${low(Page.problemName(now.code))}`;
    if (now.kind === 'cover') words = 'Written down: covered';
    else if (now.kind !== 'look') {
      const row = next.pests.log[now.id];
      words = `${row.name}: ${now.kind} written down`;
      // A label the grower has read is the farm's own from now on, and stands in gray no more. An older entry put right changes nothing for the next
      const had = Log.products(next).find(x => x.id === row.product), known = [...Products.SPRAYS, ...Products.RELEASES].find(x => x.id === row.product);
      const newest = !Log.entries(next).some(x => x.product === row.product && x.id !== row.id && x.day > row.day), read = key => now.kind === 'spray' && (now.same || now.read.includes(key)) && (newest || !had), figure = key => (read(key) ? row[key] : null) ?? had?.[key];
      if (read('rei') || read('phi') || (!had && !known)) next = Log.product(next, { ...had, id: row.product, kind: now.kind, name: had?.name || row.name, rei: figure('rei'), phi: known?.byCrop ? undefined : figure('phi'), at: stamp() });
    }
    for (const x of now.photos) if (x.uri && !x.kept) {
      x.kept = await App.keepThumb(x.id, x.uri);
      if (now !== was || !box) return;
      if (!x.kept) {
        now.photos = now.photos.filter(y => y !== x);
        show();
        return toast('The photo could not be kept in this browser. Take it again, or save without it.');
      }
    }
    if (now !== was || !box) return;
    if (!App.saveWaterFeed(next, words)) return;
    shut();
    toast(words, { label: 'Undo', run: App.undo });
  }
  function takeOut() {
    const words = `${now.kind === 'look' ? 'Look' : now.kind === 'cover' ? 'Entry' : now.name} taken out`;
    if (!App.saveWaterFeed(Log.remove(book(), now.id, App.today(), stamp()), words)) return;
    shut();
    toast(words, { label: 'Undo', run: App.undo });
  }

  // ── ways in ──
  const open = () => start({ step: 'what' });
  /** A look at a find again is a look at its own beds: nothing there says nothing of the others. */
  const look = row => start({ step: 'look', kind: 'look', gardenId: row.places[0].gardenId, from: row.places[0].bedIds.length ? row.places[0].bedIds : null });
  /** A sign found on the day's walk. Among several places the grower says which, and the others are still to be answered. */
  function find(sign, places) {
    const code = sign.code, one = places.length === 1, gardenId = places[0].gardenId, all = Page.bedsOf(gardenId);
    start(one ? { step: 'found', kind: 'look', code, sign, level: 'few', gardenId, beds: all.length > 1 ? [] : all } : { step: 'where', kind: 'look', code, sign, among: places.map(p => p.gardenId) });
  }
  function edit(id) {
    const row = Log.entries(book()).find(x => x.id === id), place = row?.places[0];
    if (!row) return;
    if (!place || row.places.length > 1 || !Page.bedsOf(place.gardenId).length) return toast('This entry names places that are no longer on the plan.', { label: 'Take Out', run: () => {
      if (App.saveWaterFeed(Log.remove(book(), id, App.today(), stamp()), 'Entry taken out')) toast('Entry taken out', { label: 'Undo', run: App.undo });
    } });
    start({ ...row, read: [], step: row.none ? 'clean' : row.kind === 'look' ? 'found' : row.kind, chosen: true, editing: row, gardenId: place.gardenId, beds: place.bedIds.length ? place.bedIds : Page.bedsOf(place.gardenId), product: { id: row.product, treats: [] },
      mixed: row.mixed?.n ?? null, used: row.used?.n ?? null, unit: row.used?.unit || 'oz', photos: (row.photos || []).map(x => ({ id: x, uri: Thumbs.get(x), kept: true })) });
  }
  root.LRFPestForm = { open, look, find, edit };
})(window);
