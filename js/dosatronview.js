/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* The Dosatrons' set-up, and their rows on To do. A row for every tank to see to, with Empty and Refilled.
 * Set-up: the farm's own map, where pressing a garden puts it on the Dosatron picked, beside that Dosatron's card. The rules are
 * js/dosatrons.js; the Water page (js/waterview.js) and Tasks hold what is drawn here.
 *
 * A row counts days, from the grower's own marks: "Day 8 of about 10". It names no day a tank will run dry, because plugs and some
 * gardens are watered by hand and nothing counts that water.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, W = root.LRFWaterFeed, D = root.LRFDosatrons;
  const { h, s, num } = UI;
  const DAY = 86400000, RATIOS = [100, 150, 200, 300, 500], LEFT = [[0, 'None'], [0.25, '¼'], [0.5, '½'], [0.75, '¾']];
  const ui = { page: 'feed', at: '', garden: '', ask: null, last: null, order: null, said: null };
  const book = () => App.state.plan?.lrfNext?.waterFeed || {};
  const now = () => new Date().toISOString();
  const clock = at => new Date(at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  const list = L => (L.length < 2 ? L.join('') : L.slice(0, -1).join(', ') + ' and ' + L[L.length - 1]);
  const readOnly = () => !!App.windowState();

  /** Pounds as a scale reads them: pounds and ounces under twenty, whole pounds over. */
  function weight(lb) {
    if (lb >= 20) return `${num(Math.round(lb))} lb`;
    const oz = Math.round(lb * 16), whole = Math.floor(oz / 16), over = oz % 16;
    return [whole ? `${whole} lb` : '', over || !whole ? `${over} oz` : ''].filter(Boolean).join(' ');
  }
  const redraw = () => { root.LRFWaterView.render(); root.LRFSowView.render(); };
  /** Is the last change of the plan still the one this page made? Undo is offered only then, so it never takes back another. */
  const undoes = label => { const l = App.lastChange(); return !!l && l.kind === 'saved' && l.canUndo && l.label === label; };
  const onPhone = () => document.body.classList.contains('phone');
  /**
   * A box left by pressing a button saves after that press: drawn again in the middle of it, the button would be gone from under it.
   * A press is over at its click, not when the finger lifts: on a touch screen the box is left between the two.
   */
  const waiting = [];
  let pressing = null;
  const pressOver = () => { clearTimeout(pressing); pressing = null; waiting.splice(0).forEach(act => act()); };
  const pressLasts = ms => { clearTimeout(pressing); pressing = setTimeout(pressOver, ms); };
  document.addEventListener('pointerdown', () => pressLasts(5000), true);
  document.addEventListener('pointerup', () => pressLasts(400), true);   // a press let go where it began nothing has no click
  document.addEventListener('pointercancel', pressOver, true);
  document.addEventListener('click', () => { if (pressing) pressLasts(0); }, true);   // where a click is stopped on its way up
  root.addEventListener('click', pressOver);   // after what the button itself does
  const afterPress = act => (pressing ? waiting.push(act) : act());
  /** The control in hand, found again once the page is drawn afresh: what gives it back, or nothing to give. */
  function focused(host) {
    const el = document.activeElement, marks = x => JSON.stringify([{ ...x.dataset, on: '', open: '', unnamed: '' }, x.getAttribute('aria-label') || x.closest('label')?.firstChild?.textContent || x.textContent]);
    if (!el || !host.contains(el)) return () => {};
    const was = marks(el), group = el.closest('[role=group]')?.getAttribute('aria-label') || '', of = x => x.closest('[role=group]')?.getAttribute('aria-label') || '';
    const nth = [...host.querySelectorAll(el.tagName)].filter(x => marks(x) === was && of(x) === group).indexOf(el);
    return () => [...host.querySelectorAll(el.tagName)].filter(x => marks(x) === was && of(x) === group)[nth]?.focus({ preventScroll: true });
  }
  /** A change of the set-up, as one step. */
  function keep(next, label) {
    try { return App.saveWaterFeed(next(), label); } catch (error) { UI.toast(error.message); return false; }
  }

  // ── every tank ──
  /** The rows, one for a Dosatron's feed and one for its pH tank: which of its tanks are empty, how long since it was filled, how long a fill lasts.
   * A pair's two may be filled on different days and to different lines, so a row goes by the one that runs out first. */
  function rows() {
    const b = book(), out = [];
    for (const d of D.seen(b, App.state.plan, App.shows())) {
      const line = (slots, tanks, name) => {
        const levels = tanks.map(t => D.level(b, t)).map(l => ({ ...l, day: l.state === 'full' ? Math.max(0, Math.floor((Date.now() - Date.parse(l.at)) / DAY)) : null }));
        const empty = slots.filter((_, i) => levels[i].state === 'empty'), full = levels.filter(l => l.state === 'full').sort((x, y) => y.at.localeCompare(x.at));
        const first = full.filter(l => l.days !== null).sort((x, y) => (x.days - x.day) - (y.days - y.day))[0] || full[0];
        const filled = first?.at || null, day = first?.day ?? null, usual = first?.days ?? levels.find(l => l.days !== null)?.days ?? null;
        const ranDry = levels.filter(l => l.state === 'empty').map(l => l.at).sort().at(-1) || null;
        out.push({ key: `${d.id}|${slots.includes('ph') ? 'ph' : 'feed'}`, d, slots, tanks, name, levels, empty, filled, usual, day, ranDry,
          due: empty.length > 0 || (usual != null && day != null && day >= Math.max(1, usual - Math.max(1, Math.round(usual / 5)))) });
      };
      line(D.tanksOf(d).map(t => t.slot), D.tanksOf(d), d.name);
      if (d.ph) line(['ph'], [D.phTankOf(d)], `${d.name}, pH`);
    }
    return out;
  }
  const rank = r => (r.empty.length ? -1 : r.day == null || r.usual == null ? 1 : 1 - r.day / r.usual);
  /** In the order they stood when the page was opened, what is due first: a row does not move from under a thumb. */
  function inOrder(all) {
    const keys = all.map(r => r.key).sort().join();
    if (!ui.order || ui.order.keys !== keys) ui.order = { keys, at: all.slice().sort((x, y) => rank(x) - rank(y)).map(r => r.key) };
    return ui.order.at.map(key => all.find(r => r.key === key));
  }
  function says(r) {
    if (r.empty.length) return r.slots.length < 2 ? 'Empty' : r.empty.length === 2 ? 'Both empty' : r.empty[0] === 'a' ? 'Calcium is empty' : 'The rest is empty';
    if (r.day == null) return 'Not marked yet';
    if (r.day === 0) return `${r.levels.some(l => l.state === 'full' && l.share < 0.995) ? 'Filled' : 'Full'}, ${clock(r.filled)}`;
    return `Day ${r.day}${r.usual ? ` of about ${r.usual}` : ''}`;
  }
  /** What an empty tank costs the crop; '' for one that is not. */
  function missing(r) {
    if (!r.empty.length) return '';
    if (r.slots[0] === 'ph') return 'The feed still goes in. Only the pH is off until you refill.';
    if (r.slots.length < 2 || r.empty.length === 2) {
      const { ran, share, lasted } = r.levels.find(l => l.state === 'empty'), before = D.usualDays(lasted.slice(0, -1));
      if (before && lasted.at(-1) < before * 0.7) return `Ran out on day ${Math.round(ran)}. ${share < 1 ? 'A full one' : 'It'} usually lasts about ${before}. Check the scale, and look for a leak.`;
      return 'Plain water until you refill.';
    }
    if (r.empty[0] === 'b') return 'No potassium, phosphorus or magnesium until you refill both.';
    const n = D.nitrogenWithout(book(), r.d, 'a');
    return `No calcium${n == null ? '' : `, and only ${Math.round(n * 100)}% of the nitrogen,`} until you refill both.`;
  }
  /** The scale a row's stock was mixed for, where it is not the mix of the set-up now. */
  const oldOf = r => r.slots.map(slot => D.oldMix(book(), r.d, slot)).find(Boolean) || null;
  const USE_UP = 'Use it up or tip it out first.';
  /** What may be left in the tanks named at a refill: old stock may not, nor more than a new recipe can be made up over, or the new would be off. */
  const leftChoices = (r, slots = r.slots) => (oldOf(r) ? [[0, 'None']] : LEFT.filter(([v]) => r.tanks.every(t => !slots.includes(t.slot) || D.leastWater(book(), r.d, t.slot, v * t.gallons) !== null)));

  function mark(next, label, key) {
    const was = book();
    let after;
    try { after = next(was); } catch (error) { UI.toast(error.message); return false; }
    ui.ask = null;
    ui.last = { key, label };
    return App.saveWaterFeed(after, label, D.undoMarks(was, after));
  }
  const marks = () => { const at = now(); return { at, entered: at, plan: App.state.plan }; };
  function emptied(r, slots) {
    return mark(b => slots.filter(slot => !r.empty.includes(slot)).reduce((next, slot) => D.empty(next, r.d.id, slot, { ...marks(), id: App.uid() }), b), `Empty · ${r.name}`, r.key);
  }
  /** left: the share of a tank still in it, by slot. */
  function refilled(r, left = {}) {
    const gallons = Object.fromEntries(r.tanks.map(t => [t.slot, left[t.slot] == null ? null : left[t.slot] * t.gallons]));
    return mark(b => D.refill(b, r.d.id, { ...marks(), id: () => App.uid(), slots: r.slots, left: gallons }), `Refilled · ${r.name}`, r.key);
  }
  function ask(r, k) { ui.ask = { key: r.key, k }; ui.last = null; redraw(); }

  function tube(r, i) {
    const l = r.levels[i], known = l.state !== 'unknown', days = l.days ?? r.usual;
    const share = l.state === 'empty' || !known ? 0 : days ? Math.max(0.06, l.share * (1 - l.day / (days * 1.02))) : l.day ? 0.5 : l.share;
    return h('i.dv-tube', { dataset: { state: known && !days && l.day ? 'unsure' : l.state, slot: r.slots[i] } }, h('b', { style: { height: `${Math.round(share * 100)}%` } }));
  }
  const btn = (text, act, hook, more = {}) => h('button.btn' + (more.main ? '.primary' : ''), { type: 'button', onclick: act, disabled: readOnly(), 'aria-label': more.says || null, dataset: { hook } }, text);
  function tankRow(r) {
    const asking = ui.ask?.key === r.key ? ui.ask.k : '', pair = r.slots.length > 1, acted = ui.last?.key === r.key && undoes(ui.last.label), empty = r.empty.length > 0;
    const fill = () => {
      if ((!empty && r.day != null) || (r.empty.length < r.slots.length && oldOf(r))) return ask(r, 'left');
      return refilled(r, Object.fromEntries(r.empty.map(slot => [slot, 0])));
    };
    const keys = asking ? null : [
      empty || (acted && !empty) ? null : btn('Empty', () => (pair ? ask(r, 'which') : emptied(r, r.slots)), 'dv-empty', { says: `${r.name}, empty` }),
      acted && !empty ? null : btn(empty && pair && !acted ? 'Refilled both' : 'Refilled', fill, 'dv-refilled', { says: `${r.name}, refilled`, main: r.due }),
      acted ? btn('Undo', () => { ui.last = null; App.undo(); }, 'dv-undo') : null
    ];
    const choices = asking === 'which' ? [['Calcium', ['a']], ['The rest', ['b']], ['Both', ['a', 'b']]].map(([text, slots]) => btn(text, () => emptied(r, slots), 'dv-which'))
      : asking === 'left' ? leftChoices(r).map(([v, text]) => btn(text, () => refilled(r, Object.fromEntries(r.slots.map(slot => [slot, v]))), 'dv-left', { says: v ? `${text} of a tank was left` : 'Nothing was left' })) : null;
    const note = missing(r);
    return h('li.dv-tank', { dataset: { hook: 'dv-tank', dosatron: r.key } },
      h('div.dv-tank-line',
        h('button.dv-tank-open', { type: 'button', onclick: () => weights(r), 'aria-label': `${r.name}. ${says(r)}. Open its weights`, dataset: { hook: 'dv-open' } },
          h('span.dv-tubes', { 'aria-hidden': 'true' }, r.tanks.map((_, i) => tube(r, i))),
          h('span', h('strong', r.name), h('small', { dataset: { state: empty ? 'empty' : r.due ? 'due' : '' } }, says(r)))),
        keys),
      note ? h('p.dv-note', note) : null,
      choices ? h('div.dv-ask', { role: 'group' }, h('p', asking === 'which' ? 'Which one is empty?' : oldOf(r) ? `It holds the old mix. ${USE_UP}` : 'How much was left?'), h('div', choices)) : null);
  }
  /** What to weigh in, for what is left in each tank; and the same Refilled. */
  function weights(r) {
    const left = Object.fromEntries(r.slots.map(slot => [slot, 0])), ph = r.slots[0] === 'ph', host = h('div');
    const box = h('dialog.dialog.dv-sheet', { 'aria-label': `${r.name}: what to weigh in`, onclose: () => box.remove(), onclick: e => { if (e.target === box) box.close(); } }, host);
    function dose(slot, t) {
      const b = book(), part = 1 - left[slot];
      if (ph) {
        const a = D.acid(b, r.d);
        return a.flOz == null ? h('p.dv-note', noDose(a, r.d)) : h('p.dv-dose', h('span', '35% sulfuric acid'), h('strong', `${num(Math.round(a.flOz * part))} fl oz`));
      }
      const items = D.weigh(b, r.d, slot, left[slot] * t.gallons);
      return items ? Object.values(items).filter(x => x.lb > 0).map(x => h('p.dv-dose', h('span', x.name), h('strong', weight(x.lb)))) : h('p.dv-note', 'Choose what goes in it on Set-up.');
    }
    function draw() {
      const days = r.levels.find(l => l.lasted.length)?.lasted.map(x => Math.round(x)), old = r.empty.length === r.slots.length ? null : oldOf(r), was = oldOf(r), ready = ph || r.slots.every(slot => D.mixOf(book(), r.d, slot));
      host.replaceChildren(...[
        h('header.dv-sheet-head', h('div', h('h2', { 'data-own': true }, r.name), h('small', `${r.slots.length > 1 ? 'Two in line. Both scales at' : ph ? 'On its own scale, at' : 'Scale at'} 1:${num(r.tanks[0].ratio)}`)),
          h('button.btn.quiet', { type: 'button', 'aria-label': 'Close', onclick: () => box.close() }, '×')),
        was && was !== r.tanks[0].ratio ? h('p.dv-note', `Turn ${r.slots.length > 1 ? 'both scales' : 'the scale'} to 1:${num(r.tanks[0].ratio)} as you refill.${old ? ` What is in there now was mixed for 1:${num(old)}. ${USE_UP}` : ''}`)
          : old ? h('p.dv-note', `What is in there now is the old mix. ${USE_UP}`) : null,
        ...r.tanks.map((t, i) => {
          const slot = r.slots[i];
          return h('section', h('div.dv-sheet-tank', h('strong', r.slots.length > 1 ? (slot === 'a' ? 'Calcium nitrate' : 'The rest') : 'Tank'), h('small', `Water to the ${num(t.gallons)} gallon line`)), dose(slot, t),
            h('p.dv-label', 'Left in the tank'), switchOf('Left in the tank', leftChoices(r, [slot]).map(([v, text]) => [text, left[slot] === v, () => { left[slot] = v; draw(); }, v ? `${text} of the tank` : 'Nothing left'])));
        }),
        h('p.dv-note', days?.length ? `A full tank lasted ${days.join(', ')} days.` : 'How long a tank lasts is known after its second fill.', ph && r.d.ph.way === 'down' ? ' Water in first, then the acid. Goggles and gloves.' : ''),
        h('button.btn.primary.dv-main', { type: 'button', disabled: readOnly() || !ready, dataset: { hook: 'dv-sheet-refilled' }, onclick: () => { if (refilled(r, left)) box.close(); } }, r.slots.length > 1 ? 'Refilled both' : 'Refilled')].filter(Boolean));
    }
    draw();
    document.body.append(box);
    box.showModal();
  }
  const noDose = (a, d) => ({ raise: 'No dose is worked out for raising pH: alkalinity alone does not give one. Ask the water lab.', water: 'Say on Set-up which water this Dosatron is on.',
    untested: `No dose until the ${d.water} water is tested for alkalinity.`, low: 'The water is low enough. No acid needed.' })[a.why];

  // ── set-up ──
  /** A row of choices, the chosen one raised: [text, chosen, act, said aloud]. */
  const switchOf = (label, options) => h('div.seg.dv-seg', { role: 'group', 'aria-label': label }, options.map(([text, on, act, aloud]) =>
    h('button', { type: 'button', 'aria-pressed': String(!!on), 'aria-label': aloud || null, disabled: readOnly(), onclick: act }, text)));
  /** The gardens a Dosatron can feed: shown ones with beds, pots or benches. Towers have tanks of their own. */
  function places() {
    const eng = App.state.engine, shows = App.shows();
    return (App.state.plan.gardens || []).filter(g => g && g.active !== false && shows.garden(g)).map(g => ({ g, beds: App.state.plan.beds.filter(b => b.gardenId === g.id && b.active !== false && !eng.isPool(b) && !eng.isTower(b) && shows.bed(b)) }))
      .filter(x => x.beds.length).map(x => {
        const shapes = x.beds.map(b => root.LRFMap.shapeOf(b.id)), placed = shapes.length > 0 && shapes.every(q => q && q.placed && Number.isFinite(q.x));
        return { ...x, id: x.g.id, name: x.g.name, shapes: placed ? shapes : null };
      });
  }
  const bedWord = (p, i) => String(p.beds[i].bed || i + 1);
  const bedsWord = (p, on) => { const names = p.beds.map((_, i) => i).filter(i => on(p.beds[i])).map(i => bedWord(p, i)); return `${names.length > 1 ? 'beds' : 'bed'} ${list(names)}`; };
  const sourceId = bed => { const x = D.sourceOf(book(), bed); return x ? x.dosatron?.id || '' : null; };
  const sourceName = id => (id == null ? 'not said' : id === '' ? 'plain water' : D.one(book(), id)?.name || 'not said');

  function add() {
    const b = book(), names = new Set(D.all(b).map(d => d.name.toLowerCase())), id = App.uid();
    let n = 1;
    while (names.has(n === 1 ? 'dosatron' : `dosatron ${n}`)) n++;
    const product = W.values(b.products).find(p => p.n > 0 && !D.PRODUCTS[p.id]);
    if (!keep(() => D.save(b, id, { name: n === 1 ? 'Dosatron' : `Dosatron ${n}`, tanks: { a: { gallons: 20 } }, productId: product?.id || '', ppm: product ? 100 : null }), 'Dosatron added')) return;
    ui.at = id;
    ui.garden = '';
    ui.said = { text: 'Added. Name it, then press what it feeds.', label: 'Dosatron added' };
    redraw();
  }
  /** Beds put on a Dosatron, with what to say and Undo. */
  function feed(place, bedIds, to, text) {
    const label = `Feed · ${place.name}`;
    ui.garden = place.id;
    ui.said = { text, label };
    keep(() => D.feedBeds(book(), App.state.plan, place.id, bedIds, to), label);
  }
  function press(place, d) {
    const ids = place.beds.map(b => b.id), on = [...new Set(place.beds.map(sourceId))];
    if (on.length === 1 && on[0] === d.id) return feed(place, ids, '', `${place.name} is on plain water now.`);
    if (on.every(x => !x || x === d.id)) return feed(place, ids, d.id, `${place.name} is fed by ${d.name}.`);
    ui.garden = place.id;   // another Dosatron feeds it: all of it, or only some beds?
    ui.said = null;
    redraw();
  }

  /** The farm's own map, as far as its fed gardens reach, with a button on each garden. */
  function farmMap(all, d) {
    const drawn = all.filter(p => p.shapes), plan = App.state.plan, url = App.state.mapImageUrl;
    if (!drawn.length) return null;
    const G = root.LRFMapGeo, boxOf = shapes => shapes.reduce((m, q) => { const b = G.corners(q); return { x0: Math.min(m.x0, ...b.map(p => p[0])), y0: Math.min(m.y0, ...b.map(p => p[1])), x1: Math.max(m.x1, ...b.map(p => p[0])), y1: Math.max(m.y1, ...b.map(p => p[1])) }; },
      { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity });
    const whole = boxOf(drawn.flatMap(p => p.shapes)), pad = Math.max(whole.x1 - whole.x0, whole.y1 - whole.y0) * 0.05;
    // no further than the photo, which would leave a bare strip; with no photo there is nothing to run out of
    const imgW = plan.map?.imgW || 2000, imgH = plan.map?.imgH || 1200, edge = (v, least, most) => (url ? Math.min(Math.max(v, least), most) : v);
    const X = edge(whole.x0 - pad, Math.min(0, whole.x0), whole.x0), Y = edge(whole.y0 - pad, Math.min(0, whole.y0), whole.y0);
    const WW = edge(whole.x1 + pad, whole.x1, Math.max(imgW, whole.x1)) - X, HH = edge(whole.y1 + pad, whole.y1, Math.max(imgH, whole.y1)) - Y, pc = (v, of) => `${(v / of * 100).toFixed(3)}%`;
    const host = h('div.dv-map', { style: { aspectRatio: `${WW.toFixed(1)} / ${HH.toFixed(1)}` }, dataset: { hook: 'dv-map' } });
    if (url) host.append(h('img', { src: url, alt: '', style: { left: pc(-X, WW), top: pc(-Y, HH), width: pc(imgW, WW), height: pc(imgH, HH) } }));
    for (const p of drawn) {
      const box = boxOf(p.shapes), m = Math.min(WW, HH) * 0.008, x = box.x0 - m, y = box.y0 - m, w = box.x1 - box.x0 + 2 * m, l = box.y1 - box.y0 + 2 * m;
      const on = p.beds.map(sourceId), mine = on.filter(id => id === d.id).length;
      host.append(h('button.dv-garden', { type: 'button', 'aria-pressed': String(mine === p.beds.length ? true : mine ? 'mixed' : false), disabled: readOnly(), onclick: () => press(p, d),
        'aria-label': `${p.name}, ${list([...new Set(on)].map(id => (id ? `fed by ${sourceName(id)}` : sourceName(id))))}`, style: { left: pc(x - X, WW), top: pc(y - Y, HH), width: pc(w, WW), height: pc(l, HH) },
        dataset: { hook: 'dv-garden', garden: p.id, on: mine === p.beds.length ? 'all' : mine ? 'some' : '', open: ui.garden === p.id ? '1' : '' } },
        s('svg', { viewBox: `${x} ${y} ${w} ${l}`, preserveAspectRatio: 'none', 'aria-hidden': 'true' }, p.shapes.map((q, i) =>
          s('polygon', { points: G.corners(q).map(c => c.map(v => v.toFixed(1)).join(',')).join(' '), 'data-fed': on[i] === d.id ? 'here' : on[i] ? 'other' : 'none' }))),
        h('span', p.name)));
    }
    requestAnimationFrame(() => label(host));
    return host;
  }
  /** Names kept off one another: in the middle of the garden, else over it, under it or beside it, the first that is free. */
  function label(host) {
    const frame = host.getBoundingClientRect(), taken = [];
    if (!frame.width) return;
    const items = [...host.querySelectorAll('.dv-garden')].map(el => ({ el, box: el.getBoundingClientRect(), tag: el.lastElementChild })).sort((a, b) => b.box.width * b.box.height - a.box.width * a.box.height);
    for (const { el, box, tag } of items) {
      const w = tag.offsetWidth, t = tag.offsetHeight, cx = box.left + box.width / 2, cy = box.top + box.height / 2;
      const spots = [[cx, cy], [cx, box.top - t / 2 - 2], [cx, box.bottom + t / 2 + 2], [box.right + w / 2 + 2, cy], [box.left - w / 2 - 2, cy], [cx, box.top - t * 1.6], [cx, box.bottom + t * 1.6], [box.right + w / 2 + 2, box.bottom], [box.left - w / 2 - 2, box.bottom]];
      const free = ([x, y]) => x - w / 2 >= frame.left && x + w / 2 <= frame.right && y - t / 2 >= frame.top && y + t / 2 <= frame.bottom && !taken.some(q => Math.abs(q.x - x) < (q.w + w) / 2 + 2 && Math.abs(q.y - y) < (q.t + t) / 2 + 1);
      const spot = spots.find(free);
      el.dataset.unnamed = spot ? '' : '1';   // no room for its name: it is still pressed, and its name is said under the map and on hover
      el.title = spot ? '' : tag.textContent;
      if (!spot) continue;
      taken.push({ x: spot[0], y: spot[1], w, t });
      tag.style.left = `${spot[0] - box.left}px`;
      tag.style.top = `${spot[1] - box.top}px`;
    }
  }
  /** Under the map: what was just done with its Undo, or what to press; then the beds of the garden in hand. */
  function underMap(all, d) {
    const place = all.find(p => p.id === ui.garden), on = place ? place.beds.map(sourceId) : [], said = ui.said && undoes(ui.said.label) ? ui.said : null;
    const others = [...new Set(on.filter(id => id && id !== d.id))], mine = on.includes(d.id), split = place && others.length > 0, plain = all.filter(p => p.beds.every(b => sourceId(b) === '')).map(p => p.name), unsaid = all.filter(p => p.beds.some(b => sourceId(b) === null)).map(p => p.name);
    const text = said ? said.text : split ? `${place.name} is on ${mine ? 'two Dosatrons' : list(others.map(sourceName))}.` : `Press a garden${App.shows().greenhouses ? ' or a house' : ''} to put it on ${d.name}. Press as many as share it.`;
    return [h('div.dv-said', h('span', { 'aria-live': 'polite' }, text),
        split && !said ? h('button.btn.primary', { type: 'button', disabled: readOnly(), dataset: { hook: 'dv-all' }, onclick: () => feed(place, place.beds.map(b => b.id), d.id, `${place.name} is fed by ${d.name}.`) }, `Put all of it on ${d.name}`) : null,
        said ? h('button.btn', { type: 'button', dataset: { hook: 'dv-place-undo' }, onclick: () => { ui.said = null; App.undo(); } }, 'Undo') : null),
      place && place.beds.length > 1 ? h('div.dv-beds', { role: 'group', 'aria-label': `Beds of ${place.name}` }, h('strong', split && !mine ? 'Or only these beds' : `${place.name}, by bed`), place.beds.map((bed, i) => {
        const here = on[i] === d.id;
        return h('button.dv-bed', { type: 'button', 'aria-pressed': String(here), disabled: readOnly(), 'aria-label': `${place.name} bed ${bedWord(place, i)}, ${sourceName(on[i])}`, dataset: { hook: 'dv-bed', bed: bed.id },
          onclick: () => feed(place, [bed.id], here ? (others.length === 1 ? others[0] : '') : d.id, here ? `Bed ${bedWord(place, i)} is ${others.length === 1 ? `back on ${sourceName(others[0])}` : 'on plain water now'}.` : `Bed ${bedWord(place, i)} is fed by ${d.name}.`) }, bedWord(place, i));
      })) : null,
      plain.length || unsaid.length ? h('p.dv-foot', [plain.length ? `Plain water: ${list(plain)}.` : '', unsaid.length ? `Nobody has said what feeds ${list(unsaid)}.` : ''].filter(Boolean).join(' ')) : null];
  }
  /** Gardens the map has no place for, as buttons of their own. */
  function offMap(all, d) {
    const L = all.filter(p => !p.shapes);
    return L.length ? h('div.dv-beds', { role: 'group', 'aria-label': 'Not on the map' }, h('strong', 'Not on the map'), L.map(p => h('button.dv-bed', { type: 'button', disabled: readOnly(), onclick: () => press(p, d), 'aria-pressed': String(p.beds.every(b => sourceId(b) === d.id)),
      dataset: { hook: 'dv-garden', garden: p.id } }, p.name))) : null;
  }

  const OWN = 'own';   // in the list of formulas: a recipe that came in with a fill and is no formula's
  function card(all, d) {
    const b = book(), pair = D.isPair(d), put = (x, label = 'Dosatron set-up') => keep(() => D.save(book(), d.id, { ...D.one(book(), d.id), ...x }), label), products = W.values(b.products).filter(p => p.n > 0 && !D.PRODUCTS[p.id]);
    const box = (label, value, type, act, { hook, empty }) => h('label.dv-field', h('span', UI.units(label)), h('input.field', { type, value: value ?? '', min: type === 'number' ? 0 : null, step: type === 'number' ? 'any' : null, placeholder: empty || null, disabled: readOnly(),
      dataset: { hook }, onchange: e => { const typed = e.target.value; afterPress(() => { if (D.one(book(), d.id) && !act(typed)) redraw(); }); } }));
    const pick = (label, value, options, act, { hook }) => { const el = h('select.field', { 'aria-label': label, disabled: readOnly(), dataset: { hook }, onchange: e => act(e.target.value) }, options.map(([v, text]) => h('option', { value: v }, text))); el.value = value; return el; };
    const sizes = (gallons, act) => switchOf('Tank size in gallons', [...new Set([...D.TANK_SIZES, gallons])].sort((x, y) => x - y).map(g => [num(g), gallons === g, () => act(g), `${num(g)} gallons`]));
    const scale = (ratio, act) => switchOf('Scale', [...new Set([...RATIOS, ratio])].sort((x, y) => x - y).map(r => [`1:${num(r)}`, ratio === r, () => act(r)]));
    const feeds = [...all.filter(p => p.beds.some(x => sourceId(x) === d.id)).map(p => (p.beds.every(x => sourceId(x) === d.id) ? p.name : `${p.name}, ${bedsWord(p, x => sourceId(x) === d.id)}`)), ...(d.also ? [`${d.also}, by hand`] : [])];
    const was = D.tanksOf(d).map(t => D.oldMix(b, d, t.slot)).find(Boolean), n = D.strength(b, d).n;
    const tank = slot => {
      const items = D.weigh(b, d, slot);
      return h('section.dv-part', h('div.dv-part-head', h('strong', !pair ? 'Tank' : slot === 'a' ? 'Calcium nitrate' : 'The rest'), sizes(d.tanks[slot].gallons, g => put({ tanks: { ...d.tanks, [slot]: { gallons: g } } }))),
        pair && slot === 'b' ? pick('What goes in the second tank', d.recipe ? OWN : d.formula, [...(d.recipe ? [[OWN, 'Its own recipe']] : []), ['', 'Choose a formula'], ...Object.entries(D.FORMULAS).map(([key, f]) => [key, f.says])], v => v !== OWN && put({ formula: v, recipe: null, formulaAt: now() }), { hook: 'dv-formula' }) : null,
        !pair ? [pick('What goes in the tank', d.productId, [['', products.length ? 'Choose a fertilizer' : 'No fertilizer saved yet'], ...products.map(p => [p.id, p.name])], v => put({ productId: v }), { hook: 'dv-product' }),
          products.length ? null : h('button.btn', { type: 'button', onclick: () => root.LRFWaterView.openShelf({ face: 'product' }) }, 'Add a fertilizer…'),
          box('Nitrogen, ppm', d.ppm, 'number', v => put({ ppm: v }), { hook: 'dv-ppm' })] : null,
        items ? Object.values(items).map(x => h('p.dv-dose.small', h('span', pair && slot === 'a' && !d.recipe ? 'Full tank' : x.name), h('strong', weight(x.lb)))) : null,
        slot === 'b' && D.tooThick(b, d) ? h('p.dv-warn', 'More than will dissolve. Use a stronger setting, like 1:200.') : null);
    };
    return h('section.dv-card.dv-setup', { dataset: { hook: 'dv-card' } },
      box('Name', d.name, 'text', v => put({ name: v }), { hook: 'dv-name' }),
      h('h4', 'Feeds'), feeds.length ? feeds.map(text => h('p', text)) : h('p', 'Nothing yet. Press a garden on the map.'),
      box('Also fed by hand', d.also, 'text', v => put({ also: v }), { hook: 'dv-also', empty: 'Plugs, nursery plants' }),
      h('h4', pair ? 'Both scales' : 'Scale'), scale(d.ratio, r => put({ ratio: r })),
      was ? h('p.dv-note', was === d.ratio ? 'What is in there now is still the old mix.' : `Turn ${pair ? 'both scales' : 'the scale'} at the next refill, not before. What is in there now was mixed for 1:${num(was)}.`) : null,
      h('h4', 'Tanks'), switchOf('How many tanks', [['One', !pair, () => pair && put({ tanks: { a: d.tanks.a }, recipe: null, formulaAt: now() })], ['Two in line', pair, () => !pair && put({ tanks: { a: d.tanks.a, b: { ...d.tanks.a } } })]]),
      tank('a'), pair ? tank('b') : null,
      h('p.dv-note', `Pounds are for a full tank.${pair && n != null ? ` Together about ${num(Math.round(n))} ppm nitrogen, at published rates.` : ''}${pair && d.tanks.a.gallons !== d.tanks.b.gallons ? ' Different sizes run out on different days.' : ''}`),
      box('Feed on the meter, mS/cm', d.ec, 'number', v => put({ ec: v }), { hook: 'dv-ec', empty: 'Not measured' }),
      phPart(d, b, put, box, sizes, scale),
      h('button.btn.quiet.dv-remove', { type: 'button', disabled: readOnly(), dataset: { hook: 'dv-remove' }, onclick: () => {
        const label = `Remove ${d.name}`;
        ui.said = { text: `${d.name} is removed. What it fed is back to not said.`, label };
        ui.at = '';
        keep(() => D.remove(book(), d.id), label);
      } }, 'Remove this Dosatron'));
  }
  function phPart(d, b, put, box, sizes, scale) {
    const ph = d.ph, a = ph ? D.acid(b, d) : null, way = w => () => put({ ph: w ? { ratio: 500, gallons: 5, ...ph, way: w } : null }), tested = b.waters?.[d.water]?.alkalinity;
    return h('section.dv-part', { dataset: { hook: 'dv-ph' } }, h('div.dv-part-head', h('strong', 'pH Dosatron'), switchOf('pH Dosatron', [['None', !ph, way('')], ['Lower', ph?.way === 'down', way('down'), 'Lowers the pH, with acid'], ['Raise', ph?.way === 'up', way('up'), 'Raises the pH']])),
      !ph ? null : [h('h4', 'Its own scale'), scale(ph.ratio, r => put({ ph: { ...ph, ratio: r } })),
        h('div.dv-part-head', h('span', 'Tank'), sizes(ph.gallons, g => put({ ph: { ...ph, gallons: g } }))),
        h('div.dv-part-head', h('span', 'On now'), switchOf('Which water it is on now', Object.entries(D.WATERS).map(([key, name]) => [name, d.water === key, () => put({ water: key })]))),
        d.water ? box(`${D.WATERS[d.water]} alkalinity, ppm`, tested, 'number', v => keep(() => D.saveWater(book(), d.water, v), `${D.WATERS[d.water]} test`), { hook: 'dv-alkalinity', empty: 'Not tested' }) : null,
        a.flOz != null ? h('p.dv-dose.small', h('span', '35% sulfuric acid'), h('strong', `${num(Math.round(a.flOz))} fl oz`)) : null,
        a.strong ? h('p.dv-warn', 'Too strong for a standard Dosatron: over 5% acid in the tank. Use a stronger setting, like 1:200.')
          : h('p.dv-note', a.flOz != null ? `For a full tank, down to 100 ppm. Check the pH at the last dripper, and again when the water changes.` : a.why === 'water' ? 'No dose until you say which water it is on.' : noDose(a, d))]);
  }
  function setupPage() {
    const L = D.seen(book(), App.state.plan, App.shows()), d = L.find(x => x.id === ui.at) || L[0], pills = h('div.dv-pills', { role: 'group', 'aria-label': 'Dosatrons' }, L.map(x => h('button.chip', { type: 'button', 'aria-pressed': String(x === d), dataset: { hook: 'dv-pick', dosatron: x.id },
      onclick: () => { ui.at = x.id; ui.garden = ''; ui.said = null; redraw(); } }, x.name)), h('button.btn.quiet', { type: 'button', onclick: add, disabled: readOnly(), dataset: { hook: 'dv-add' } }, 'Add a Dosatron'));
    if (!d) return [pills, ui.said && undoes(ui.said.label) ? h('div.dv-said', h('span', ui.said.text), h('button.btn', { type: 'button', onclick: () => { ui.said = null; App.undo(); } }, 'Undo')) : null];
    ui.at = d.id;
    const all = places();
    return [pills, h('div.dv-two', h('div.dv-farm', farmMap(all, d), underMap(all, d), offMap(all, d)), card(all, d))];
  }

  // ── what the other pages ask for ──
  /** The way back to the tanks, and the switch between the recipes and the set-up. A phone has no set-up: that stays on a computer. */
  const pages = () => h('div.dv-pages', h('button.btn', { type: 'button', dataset: { hook: 'dv-page-feed' }, onclick: () => { open('feed'); redraw(); } }, 'Back to the tanks'),
    onPhone() ? null : h('div.seg', { role: 'group', 'aria-label': 'Recipes and set-up' }, [['recipes', 'Recipes'], ['setup', 'Set-up']].map(([key, text]) =>
      h('button', { type: 'button', 'aria-pressed': String(ui.page === key), dataset: { hook: `dv-page-${key}` }, onclick: () => { open(key); ui.ask = null; redraw(); } }, text))));
  const page = () => h('div.dv', { dataset: { hook: 'dv' } }, ui.page === 'setup' ? setupPage() : root.LRFFeedView.recipes());
  /** Which of Feed's pages is on screen: 'feed' (the tanks), 'recipes' or 'setup'. */
  const showing = () => (ui.page === 'setup' && onPhone() ? 'feed' : ui.page);
  /** On Tasks: the tanks that are empty or near the end of a usual fill, and the way to them all on a phone. */
  function tasks() {
    const due = inOrder(rows()).filter(r => r.due || (ui.last?.key === r.key && undoes(ui.last.label)) || ui.ask?.key === r.key);
    return due.length ? h('ul.dv-tanks', { 'aria-label': 'Tanks to see to' }, due.map(tankRow)) : null;
  }
  const dueCount = () => rows().filter(r => r.due).length;
  /** Chooses which of Feed's pages is shown, and the Dosatron it shows. */
  function open(which, id) {
    ui.page = ['recipes', 'setup'].includes(which) ? which : 'feed';
    if (id && ui.page === 'setup') ui.at = id;
    else if (id) (ui.page === 'feed' ? root.LRFTanksView : root.LRFFeedView).select(id);
    ui.order = null;
  }
  function startFirst() {
    ui.page = 'setup';
    add();
  }
  App.on('view', () => { ui.order = null; ui.ask = null; ui.last = null; ui.said = null; });
  root.LRFDosatronView = { pages, page, showing, focused, tasks, dueCount, open, startFirst };
})(window);
