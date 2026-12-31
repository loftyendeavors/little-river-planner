/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* The seed wall: every crop's seed as a bin on a wall, and a bin counted by eye. The sealed packets of a bin are kept at what their
 * labels hold on one yes: known by the codes on them (js/packetread.js), and where a label has none, marked by the grower. Then its opened
 * and old lots come one at a time: a lot is tipped out, the photo of it is counted (js/seedshots.js), and a yes or a better number brings
 * up the next.
 *
 * What is counted is the count in hand (js/seedcount.js, countList in js/seedlib.js): the wall is another way through it, and saves nothing
 * of its own but the photos, on this device. A number read from a photo is saved as an estimate.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, SL = root.LRFSeedLib, T = root.LRFThumbs, Parts = root.LRFParts, Shots = root.LRFSeedShots, Talk = root.LRFSeedTalk, Count = root.LRFSeedCount, Packet = root.LRFPacketRead;
  const { own, $, h, s, clear, num } = UI;
  const wide = root.matchMedia('(min-width: 1000px)');
  const pictureOf = name => root.LRF_BUNDLED?.pictures?.[`pictures/${name}.webp`] || `pictures/${name}.webp`;
  /** More than this in a packet is not tipped out to be counted: it is judged by how full the packet is, or weighed. */
  const TIPPED = 600;
  /** The longest side a photo is read for labels at: a code on a packet is a few hundredths of a table wide. */
  const CODES = 4096;
  const EYES = 'lrf-next:seed-eyes';
  const page = () => $('wallPage');
  const isOpen = () => !page().hidden;
  const fresh = () => ({ page: 'wall', bin: '', lot: '', sealed: null, queue: [], shot: null, typing: false, steps: [], left: new Map(), pick: false, own: new Set(), aside: new Map(), heard: null, sheets: [], sheet: 0, fix: '', more: new Set(), flip: new Set(), sizes: new Map() });
  let ears = 'no';   // whether Scout's microphone can be used
  let ui = fresh(), list = null, bins = [], back = null, eye = null, asked = 0, busy = false;

  // ── what is on the wall ──
  const counted = r => !!r.mark;
  const amount = (q, unit) => (unit === 'g' ? `${num(q, q > 0 && q < 10 ? 1 : 0)} g` : num(q));
  const about = (r, q = r.lot.quantity) => `${r.lot.about ? 'About ' : ''}${amount(q, r.unit)}`;
  function read() {
    list = SL.countList(App.state.engine, App.inventoryNow(), { today: App.today(), year: App.planYear() });
    const by = new Map(), short = new Set(SL.countShort(list).now.map(r => r.key));
    for (const r of list.rows) {
      const id = r.crop ? r.crop.id : '';
      if (!by.has(id)) by.set(id, { id, name: r.crop ? r.crop.name : 'No crop', lots: [], short: [] });
      const bin = by.get(id);
      if (r.lot) bin.lots.push(r);
      if (short.has(r.key)) bin.short.push(r);
    }
    bins = [...by.values()];
  }
  const binOf = id => bins.find(b => b.id === id) || null;
  const lotOf = key => list.rows.find(r => r.key === key) || null;
  /** The lots a bin is known to hold: an empty one stays on the list and out of the bin. */
  const held = bin => bin.lots.filter(r => !counted(r) || r.lot.quantity > 0);
  const toDo = bin => bin.lots.filter(r => !counted(r));
  const done = bin => bin.lots.length > 0 && !toDo(bin).length;
  const asks = bin => ui.left.has(bin.id) && toDo(bin).length > 0;
  /** Lots of a bin that is finished with and that were not seen: each is asked about once. */
  const unseen = bin => toDo(bin).filter(r => !(ui.left.get(bin.id) || new Set()).has(r.key));
  const lacks = r => Math.max(0, r.toSow - r.have - r.onOrder);
  const full = r => (r.packet.size > 0 ? SL.packetsHold(r.packet, r.packet.packs) : 0);
  const byEye = r => r.unit === 'seeds' && !(r.packet.size > TIPPED);
  const photo = r => {
    const id = r.variety ? r.variety.id : '';
    return T.get(id) || T.remoteOf(id);
  };
  const lotWords = r => [r.lot.lotNumber ? `Lot ${r.lot.lotNumber}` : '', r.lot.year ? String(r.lot.year) : '', full(r) ? `packet of ${amount(full(r), r.unit)}` : ''].filter(Boolean).slice(0, 2).join(', ') || r.supplier || 'No lot number';

  // ── a bin, drawn ──
  /** The light and the plastic, once for the page: every bin is painted from these. */
  function paints() {
    const run = (id, stops, to = { x2: 0, y2: 1 }) => s('linearGradient', { id, x1: 0, y1: 0, ...to }, stops.map(([offset, tone, o = 1]) => s('stop', { offset, 'stop-opacity': o, class: tone })));
    return s('svg', { width: 0, height: 0, 'aria-hidden': 'true', class: 'np-sw-paints' }, s('defs',
      run('swBack', [[0, 'b0'], [1, 'b1']]), run('swLeft', [[0, 'b2'], [1, 'b1']], { x2: 1, y2: 0 }), run('swRight', [[0, 'b1'], [1, 'b3']], { x2: 1, y2: 0 }), run('swFront', [[0, 'f0'], [0.55, 'f1'], [1, 'f2']]),
      run('swOffBack', [[0, 'e0'], [1, 'e1']]), run('swOffFront', [[0, 'e2'], [1, 'e3']]),
      run('swPaper', [[0, 'p1'], [0.4, 'p0'], [1, 'p2']], { x2: 1, y2: 0.25 }), run('swKraft', [[0, 'k1'], [0.45, 'k0'], [1, 'k2']], { x2: 1, y2: 0.25 }), run('swShade', [[0, 'dark', 0.5], [1, 'dark', 0]]), run('swFoot', [[0, 'dark', 0], [1, 'dark', 0.42]]),
      run('swSheen', [[0, 'lite', 0.34], [0.32, 'lite', 0], [0.75, 'dark', 0], [1, 'dark', 0.2]], { x2: 1, y2: 0.18 })));
  }
  /** One packet standing in a bin. Its front is the variety's own photo, so a bin is known before its label is read. nth: two of one variety show two parts of its photo. */
  function slip({ img, kind, nth }, x, y, lean, k) {
    const jar = kind === 'jar', kraft = kind === 'kraft', w = jar ? 27 : 36, top = jar ? 9 : 0, round = jar ? 4 : 1.4;
    const part = [{ x: -2, y: 0, width: w + 4, height: 40 }, { x: -20, y: -8, width: w + 24, height: 58 }, { x: -4, y: -14, width: w + 22, height: 56 }][nth % 3];
    return s('g', { transform: `translate(${x} ${y}) rotate(${lean} ${w / 2} 60)` }, s('g', { class: 'slip', style: { '--k': k } },
      s('rect', { x: 1.6, y: top + 1.4, width: w, height: 90, rx: 1.6, class: 'cast' }),
      jar ? s('rect', { x: 3, y: 0, width: w - 6, height: 11, rx: 2.4, fill: 'url(#swPaper)' }) : null,
      s('rect', { x: 0, y: top, width: w, height: 90, rx: round, fill: kraft ? 'url(#swKraft)' : 'url(#swPaper)' }),
      jar ? s('path', { d: 'M3 10.6h21', class: 'fold' }) : null,
      kraft ? [s('path', { d: 'M0 .8 5 11h26L36 .8', class: 'fold' }), s('rect', { x: 6, y: 17, width: 24, height: 15, rx: 1, class: 'note' }), s('rect', { x: 9, y: 21, width: 16, height: 2, rx: 1, class: 'word' }), s('rect', { x: 9, y: 26, width: 10, height: 1.6, rx: 0.8, class: 'word soft' })] : null,
      img ? s('svg', { x: 0, y: jar ? 17 : 8, width: w, height: 40, viewBox: `0 0 ${w} 40` }, s('image', { href: img, ...part, preserveAspectRatio: 'xMidYMid slice' })) : null,
      jar || kraft ? null : [s('path', { d: 'M0 1.4A1.4 1.4 0 0 1 1.4 0h33.2A1.4 1.4 0 0 1 36 1.4v1.4H0Z', class: 'top' }), s('rect', { x: 3, y: 4.4, width: 15, height: 1.8, rx: 0.9, class: 'word' })],
      s('rect', { x: 0, y: top, width: w, height: 90, rx: round, fill: 'url(#swSheen)' })));
  }
  /** Up to five of a bin's packets, the variety with most still to sow in front. Seed with no photo stands in a paper envelope, pelleted seed in a bottle. */
  function fronts(bin) {
    const seen = new Map();
    return held(bin).sort((a, b) => b.toSow - a.toSow).slice(0, 5).map(r => {
      const img = photo(r), nth = seen.get(r.stockKey) || 0;
      seen.set(r.stockKey, nth + 1);
      return { img, nth, kind: !img ? 'kraft' : /pellet/i.test(`${r.name} ${r.lot.packLabel || ''} ${r.lot.note || ''}`) ? 'jar' : '' };
    });
  }
  /** A bin as it hangs on the wall: a dark mouth, its packets fanned in it, a lip in front with a paper label. */
  function face(bin, i, deep = 0) {
    const packets = fronts(bin), m = packets.length, on = m > 0, step = m > 1 ? Math.min(23, 50 / (m - 1)) : 0, lip = 55 + deep;
    const places = Array.from({ length: m }, (_, k) => ({ k, d: k - (m - 1) / 2 })).sort((a, b) => Math.abs(b.d) - Math.abs(a.d) || a.k - b.k);   // from the sides to the middle, which stands in front
    const slips = places.map(({ k, d }, at) => {
      const p = packets[m - 1 - at], jar = p.kind === 'jar', lean = m === 1 ? (i % 2 ? 3 : -3) : jar ? 0 : d * 4.5 + ((k * 5 + i) % 3 - 1);
      return slip(p, 60 - (jar ? 13.5 : 18) + d * step, 9 + deep * 0.45 + Math.abs(d) * 1.8 + (k * 7 + i * 3) % 4, lean, at);
    });
    return s('svg', { viewBox: `0 0 120 ${112 + deep}`, 'aria-hidden': 'true' },
      s('path', { d: `M5 0h110l5 ${lip}-9 40H9L0 ${lip}Z`, fill: on ? 'url(#swFront)' : 'url(#swOffFront)' }),
      s('path', { d: `M14 4h92v${lip + 1}H14Z`, fill: on ? 'url(#swBack)' : 'url(#swOffBack)' }),
      on ? [s('path', { d: `M8 2 18 7v${lip}H2V${lip}Z`, fill: 'url(#swLeft)' }), s('path', { d: `M112 2l-10 5v${lip}h16V${lip}Z`, fill: 'url(#swRight)' })] : null,
      s('svg', { x: 8, y: 0, width: 104, height: lip + 3, viewBox: `8 0 104 ${lip + 3}` }, slips),
      s('path', { d: 'M8 0h104v16H8Z', fill: 'url(#swShade)', class: 'over' }),
      on ? s('path', { d: `M4 ${lip - 7}h112v8H4Z`, fill: 'url(#swFoot)' }) : null,
      s('path', { d: `M1 ${lip}h118l-8.6 52.6a3.6 3.6 0 0 1-3.6 3.4H13.2a3.6 3.6 0 0 1-3.6-3.4Z`, fill: on ? 'url(#swFront)' : 'url(#swOffFront)' }),
      s('path', { d: `M1 ${lip + 0.6}h118`, class: 'rim' }), s('path', { d: `M5.6 1 1 ${lip}M114.4 1l4.6 ${lip - 1}`, class: 'rim thin' }));
  }
  const tick = () => s('svg', { viewBox: '0 0 16 16', 'aria-hidden': 'true' }, s('path', { d: 'm3.5 8.4 3 3 6-6.6' }));
  /** What a bin says: one mark and no more. A question comes before what is short, and a tick before both have to be read. */
  function says(bin) {
    if (asks(bin)) return { mark: h('i', '?'), words: 'asks something' };
    if (bin.short.length && held(bin).length) {   // an empty bin is short of all it needs, which its place on the wall says already
      const units = new Set(bin.short.map(r => r.unit)), n = bin.short.reduce((sum, r) => sum + lacks(r), 0), said = units.size === 1 ? `${bin.short[0].unit === 'seeds' && n >= 1000 ? `${num(n / 1000, 1)}k` : amount(n, bin.short[0].unit)} short` : 'Short';
      return { mark: h('em', said), words: said };
    }
    return done(bin) ? { mark: h('u', tick()), words: 'counted' } : { mark: null, words: '' };
  }
  function binKey(bin, i) {
    const n = held(bin).length, said = says(bin);
    return h('button.np-sw-bin', { type: 'button', style: { '--bin': i }, dataset: { bin: bin.id, full: n ? '1' : '' }, 'aria-label': [bin.name, `${n} packet${n === 1 ? '' : 's'}`, said.words].filter(Boolean).join(', '), 'aria-pressed': wide.matches ? String(ui.bin === bin.id) : null, onclick: () => openBin(bin.id) },
      face(bin, i, wide.matches ? 28 : 0), h('b', h('span', bin.name)), said.mark);
  }
  /** A phone has no room for the whole wall: what asks comes first, and empty bins are one line. When a bin is to be pressed for new packets they all stand there, since the first packets of a crop go into an empty one. */
  function wall() {
    const some = bins.filter(b => held(b).length).sort((a, b) => asks(b) - asks(a)), rest = bins.filter(b => !held(b).length), none = ui.pick ? 0 : rest.length;
    if (wide.matches) return h('div.np-sw-wall', { role: 'group', 'aria-label': 'The seed wall' }, paints(), bins.map(binKey));
    return [paints(), h('div.np-sw-wall', { role: 'group', 'aria-label': 'The seed wall' }, (ui.pick ? [...some, ...rest] : some).map(binKey)), none ? h('p.np-sw-rest', `${none} ${none === 1 ? 'bin is' : 'bins are'} empty.`) : null];
  }

  // ── saving: each yes is one step, and one Undo ──
  const top = () => App.state.undo[App.state.undo.length - 1];
  const canUndo = () => ui.steps.length > 0 && ui.steps[ui.steps.length - 1].step === top();
  /** A change made here tells the page of itself at once, before the page knows where it goes on. It is drawn after, by whoever made it. */
  function quietly(change) {
    busy = true;
    try {
      return change();
    } finally {
      busy = false;
    }
  }
  function save(words, rows, said, name) {
    const ok = quietly(() => App.editStock(words, (lib, ctx) => rows.reduce((now, r) => SL.countLot(now, r.lot.id, said(r), ctx), lib), name));
    if (ok) ui.steps.push({ step: top(), bin: ui.bin, lot: rows.length === 1 ? rows[0].key : '' });
    read();
    return ok;
  }
  function undo() {
    if (!canUndo() || !quietly(() => App.undo({ forStep: top() }))) return;
    const was = ui.steps.pop();
    read();
    ui.bin = was.bin;
    if (ui.left.has(was.bin)) ui.left.delete(was.bin);
    if (was.lot) showLot(was.lot);
    else sort();
  }
  const undoKey = (words, look = 'white') => Parts.key(words ? 'Undo' : '', undo, { icon: words ? null : 'undo', look, label: words ? null : 'Undo', shut: !canUndo(), big: !!words && !wide.matches });

  // ── the way through a bin ──
  function openBin(id) {
    const bin = binOf(id);
    ui.bin = id;
    ui.aside.clear();
    ui.lot = '';
    ui.shot = null;
    ui.typing = false;
    ui.pick = false;
    putBack();
    ui.fix = '';
    ui.flip.clear();
    ui.more.clear();
    ui.sizes.clear();
    if (wide.matches && !ui.queue.length) {
      ui.page = 'wall';
      const first = toDo(bin)[0] || bin.lots[0];
      if (first) showLot(first.key);
      else draw();
      return;
    }
    if (asks(bin)) ui.page = 'gone';
    else if (done(bin) && !ui.queue.length) ui.page = 'done';
    else {
      unpack();
      return;
    }
    draw();
  }
  /** The first look at a bin on the table: which of its packets are still sealed. One the list has as full is taken for sealed until the grower says it isn't. */
  function sort(labeled) {
    const open = toDo(binOf(ui.bin)).filter(r => full(r) > 0), sealed = open.filter(r => r.lot.quantity >= full(r));
    ui.shot = null;
    // after their labels, only a packet the list has as full and no label was read for is still to be asked about
    if (wide.matches || (labeled ? !sealed.length : !open.length || binOf(ui.bin).lots.some(counted))) {
      next();
      return;
    }
    ui.sealed = new Set(sealed.map(r => r.key));
    ui.page = 'sort';
    draw();
  }
  function keepSealed() {
    const rows = toDo(binOf(ui.bin)).filter(r => ui.sealed.has(r.key));
    if (!rows.length || save(`${rows.length} sealed packet${rows.length === 1 ? '' : 's'} counted`, rows, r => ({ quantity: full(r) }), binOf(ui.bin).name)) next();
  }
  /** Photos no lot of the bin is left for are let go, and said, so that they can be added again. */
  function dropRest() {
    if (ui.queue.length) UI.toast(`${ui.queue.length} photo${ui.queue.length === 1 ? '' : 's'} left over, not counted.`);
    ui.queue = [];
  }
  /** The next lot of the bin, without a press. While photos wait, a lot that can be counted from one comes first. */
  function next() {
    const bin = binOf(ui.bin), from = bin.lots.findIndex(r => r.key === ui.lot), rest = [...bin.lots.slice(from + 1), ...bin.lots.slice(0, from + 1)].filter(r => !counted(r) && !(ui.left.get(bin.id) || new Set()).has(r.key)), after = (ui.queue.length && rest.find(byEye)) || rest[0];
    if (after) showLot(after.key, true);
    else {
      dropRest();
      ui.lot = '';
      ui.shot = null;
      ui.page = wide.matches ? 'wall' : 'done';
      draw();
    }
  }
  /** A lot's turn: a photo that waits is counted, the camera looks for it, or it is judged by how full its packet is. onward: the lot before it may still lie on the table. */
  function showLot(key, onward) {
    const r = lotOf(key), seen = byEye(r) || (ui.queue.length > 0 && r.unit !== 'g');
    ui.lot = key;
    ui.typing = false;
    ui.heard = null;
    ui.shot = ui.aside.has(key) ? { ...ui.aside.get(key), known: true } : null;
    ui.aside.delete(key);
    ui.pick = false;
    ui.page = wide.matches ? 'wall' : seen ? 'lot' : 'level';
    asked++;
    if (eye && !onward) eye.again();
    // a photo already taken for it waits for its yes
    if (!ui.shot && counted(r)) showKept(r);
    else if (!ui.shot && seen && ui.queue.length) fromQueue();
    draw();
  }
  /** What was found once the grower has begun to type waits: a page drawn again would put another number in the box. */
  const landed = () => {
    if (!ui.typing && !(document.activeElement && document.activeElement.matches('.np-sw-type input'))) draw();
  };
  let keptUrl = '';
  function dropKept() {
    if (keptUrl) URL.revokeObjectURL(keptUrl);
    keptUrl = '';
  }
  function showKept(r) {
    const turn = asked;
    Shots.kept(r.lot.id).then(found => {
      if (!found || turn !== asked || !isOpen() || ui.lot !== r.key || ui.shot) return;
      dropKept();
      keptUrl = URL.createObjectURL(found.photo);
      ui.shot = { url: keptUrl, width: found.width, height: found.height, marks: found.marks, count: found.count, why: '', kept: true };
      landed();
    });
  }
  function fromQueue() {
    const file = ui.queue.shift(), turn = asked, ours = ui.own.has(file), named = ui.lot;
    ui.shot = { busy: true, known: ours };
    readFile(file).then(({ canvas, codes, spots }) => {
      if (turn !== asked || !isOpen()) return;
      const own = !ours && !ui.typing && ui.lot === named && codes.length === 1 && lotByCode(codes[0]);   // seed tipped out beside its own packet
      if (own) ui.lot = own.key;
      take(canvas, { known: ours || !!own, spots });
    }, () => {
      if (turn !== asked || !isOpen()) return;
      ui.shot = null;
      UI.toast(`${file.name || 'That file'} could not be read as a photo.`);
      landed();
    });
  }
  /** Count what is in a photo. live: a look through the camera, which is no answer when it shows no seed: she goes on looking. known: which lot the photo is of is settled. spots: where codes stand in the photo, where it was read for them. */
  async function take(canvas, { live, known, spots } = {}) {
    const turn = ++asked;
    ui.shot = { canvas, url: '', width: canvas.width, height: canvas.height, marks: [], busy: true, live, known };
    if (!live) landed();
    const found = await Shots.count(canvas, spots || (await Packet.codes(canvas) || { spots: [] }).spots);
    if (turn !== asked || !isOpen()) return;
    if (live && found.why) {
      ui.shot = { why: found.why, live };
      landed();
      return;
    }
    ui.shot = { ...ui.shot, busy: false, marks: found.marks, count: found.count, why: found.why, arrive: !ui.typing };
    landed();
    ui.shot.arrive = false;
  }
  /** Yes to the number that stands there. */
  function yes() {
    const r = lotOf(ui.lot), shot = ui.shot, n = shot.said ?? shot.count;
    if (!save(`${r.name}: about ${num(n)} seeds counted`, [r], () => ({ quantity: n, about: true }), r.name)) return;
    if (shot.canvas) Shots.keep(r.lot.id, shot.canvas, { marks: shot.marks, count: n }).catch(() => {});
    if (eye) eye.taken();
    next();
  }
  /** A number said for what is left is shown, and said back, before it is saved: nineteen and ninety sound alike. */
  function hearLevel(n) {
    ui.heard = n;
    draw();
  }
  function pressLevel(quantity) {
    const r = lotOf(ui.lot);
    if (save(`${r.name}: ${amount(quantity, r.unit)}${r.unit === 'g' ? '' : ' seeds'} counted`, [r], () => ({ quantity }), r.name)) next();
  }
  function finish() {
    const bin = binOf(ui.bin);
    if (!ui.left.has(bin.id)) ui.left.set(bin.id, new Set());
    dropRest();
    ui.lot = '';
    ui.shot = null;
    ui.page = unseen(bin).length ? 'gone' : 'done';
    draw();
  }
  function notSeen(r, none) {
    if (none) {
      if (!save(`${r.name}: none left`, [r], () => ({ quantity: 0 }), r.name)) return;
    } else ui.left.get(ui.bin).add(r.key);
    ui.page = unseen(binOf(ui.bin)).length ? 'gone' : 'done';
    draw();
  }

  // ── new packets, by their labels ──
  const camera = () => !wide.matches && eyes() === 'phone' && !ui.blind && Shots.canSee();
  /** What the codes seen on the table mean for the stock as it is now. */
  const packets = () => Packet.match(Packet.gather(ui.sheets.map(s => s.codes)), { rows: list.rows, inventory: App.inventoryNow(), varieties: App.state.plan.varieties.filter(v => v.active !== false), sizes: ui.sizes, more: ui.more, flip: ui.flip });
  /** Whether a kind of packet is to be taken in: all of them but one the list has as started, until the grower presses it. */
  const chosen = p => p.takes > 0 && p.open === ui.flip.has(p.id);
  /** A photo with the codes in it that are a packet's. The codes are read from it as it was taken; it is shown and counted smaller. */
  async function readFile(file) {
    if (!Packet.can()) return { canvas: await Shots.fromFile(file), codes: [], spots: [] };
    const all = await Shots.fromFile(file, CODES), seen = await Packet.codes(all) || { codes: [], spots: [] };
    return { canvas: Shots.less(all), ...seen };
  }
  function lotByCode({ text }) {
    const p = Packet.read(text), fits = code => !code || code === p.code || code === p.base;   // one lot is sold in packets of several sizes, and another size is another packet
    const same = toDo(binOf(ui.bin)).filter(r => byEye(r) && p.lot && String(r.lot.lotNumber || '').trim().toUpperCase() === p.lot && fits(String(r.lot.productCode || '').trim().toUpperCase()));
    return same.length === 1 ? same[0] : null;
  }
  /**
   * Whether a photo with one label in it is of an old lot's seed, tipped out beside its own packet. The list says so first: it has that very
   * lot, with seed gone from it. The seed counter alone can't tell, since it takes a packet's print for seed; any other photo with a label is
   * shown as a new packet, and the grower says whether it is one.
   */
  async function ofOldLot({ canvas, codes, spots }) {
    const own = codes.length === 1 && lotByCode(codes[0]);
    if (!own || !(own.lot.quantity < full(own))) return false;
    const { count, why } = await Shots.count(canvas, spots);
    return count > 0 && count <= full(own) && why !== 'mixed';
  }
  /** A bin begins with its new packets: the camera looks for labels, or the first photos of the pile are of them. */
  function unpack() {
    if (!Packet.can() || !(ui.queue.length || camera())) {
      sort();
      return;
    }
    ui.page = 'new';
    if (ui.queue.length) readPile();
    else draw();
  }
  async function readPile() {
    const turn = ++asked;
    ui.shot = { busy: true };
    draw();
    while (ui.queue.length) {
      const got = await readFile(ui.queue[0]).catch(() => null);
      if (turn !== asked || !isOpen()) return;
      const packed = got && got.codes.length > 0 && !await ofOldLot(got);
      if (turn !== asked || !isOpen()) return;
      if (!packed) break;
      see({ ...got, file: ui.queue.shift() });
    }
    ui.shot = null;
    if (ui.sheets.length) draw();
    else sort();
  }
  const pictured = () => ui.sheets.filter(s => s.canvas);
  const see = sheet => {
    // of the camera's looks, one that shows nothing the next doesn't is not kept to be looked through; what it read still counts
    const now = new Map(Packet.gather([sheet.codes]).map(p => [p.id, p.n]));
    if (sheet.live) for (const old of ui.sheets) if (Packet.gather([old.codes]).every(p => p.n <= (now.get(p.id) || 0))) old.canvas = null;
    ui.sheets.push(sheet);
    ui.sheet = pictured().length - 1;
  };
  /** The camera's still picture. A phone held closer to one end of the table and then the other sees them all. */
  async function lookLabels(canvas) {
    const turn = ++asked, { codes } = await Packet.codes(canvas) || { codes: [] };
    if (turn !== asked || !isOpen() || ui.page !== 'new') return;
    if (codes.length) see({ canvas, codes, live: true });
    ui.shot = codes.length ? null : { why: ui.shot && ui.shot.live ? 'labels' : '', live: true };   // the first look is often at an empty table
    landed();
  }
  const photoOfNew = () => askPhotos(async files => {
    const turn = ++asked;
    let read = false;
    ui.shot = { busy: true };
    draw();
    for (const file of files) {
      const got = await readFile(file).catch(() => null);
      if (turn !== asked || !isOpen() || ui.page !== 'new') return;
      if (got && got.codes.length) {
        see(got);
        read = true;
      }
    }
    ui.shot = read ? null : { why: 'labels' };
    draw();
  }, !wide.matches);
  function lookAgain() {
    ui.sheets = [];
    ui.shot = null;
    ui.fix = '';
    ui.flip.clear();
    ui.more.clear();
    ui.sizes.clear();
    asked++;
    if (eye) eye.again();
    draw();
  }
  /** A press on a packet opens what was read from its label, to put right or leave out. One taken for counted already is another one after all. */
  function turnPacket(p) {
    if (p.why === 'out') ui.sizes.delete(p.code);
    else if (p.why === 'counted') {
      ui.more.add(p.id);
      takeIn(p.id, true);
    } else ui.fix = p.id;
    draw();
  }
  function takeIn(id, on) {
    const p = packets().find(x => x.id === id);
    if (p && p.takes && chosen(p) !== on && !ui.flip.delete(id)) ui.flip.add(id);
  }
  function leaveOut(p) {
    ui.fix = '';
    if (p.ask) ui.sizes.set(p.code, 0);
    else if (ui.more.delete(p.id)) ui.flip.delete(p.id);
    else takeIn(p.id, false);
    draw();
  }
  function sayPacks(p, n) {
    if (!Number.isInteger(n) || n < 1) {
      UI.toast('Type the number of seeds on the label, such as 50.');
      return;
    }
    ui.fix = '';
    ui.sizes.set(p.code, n);
    if (!p.ask) takeIn(p.id, true);
    draw();
  }
  function keepNew() {
    const some = packets().filter(chosen), n = some.reduce((sum, p) => sum + p.takes, 0), bin = binOf(ui.bin);
    if (n && !quietly(() => App.editStock(`${n} new packet${n === 1 ? '' : 's'} added`, (lib, ctx) => Packet.take(lib, some, ctx), bin.name))) return;
    if (n) ui.steps.push({ step: top(), bin: ui.bin, lot: '' });
    // one label alone that was not taken in may lie beside an old lot's seed: that photo is still to be counted
    const took = new Set(some.map(p => p.id));
    ui.sheets = ui.sheets.filter(({ codes: [one, ...others] }) => !others.length && !took.has(Packet.idOf(one.text)));
    read();
    leaveNew();
  }
  /** On to the old lots. Photos in which nothing was new go back to the pile: they may be of old lots beside their packets. */
  function leaveNew() {
    putBack();
    sort(true);
  }
  function putBack() {
    ui.fix = '';
    ui.queue.unshift(...ui.sheets.map(s => s.file).filter(Boolean));
    ui.sheets = [];
  }

  // ── photos and the camera ──
  const eyes = () => {
    try {
      return root.localStorage.getItem(EYES) || (Shots.canSee() ? 'phone' : 'photos');
    } catch (_) {
      return 'phone';
    }
  };
  function chooseEyes(id) {
    try {
      root.localStorage.setItem(EYES, id);
    } catch (_) { /* asked again next time */ }
    draw();
  }
  /** Ask for photos. then: what is done with them; one: straight from the phone's camera. */
  function askPhotos(then, one) {
    const input = h('input', { type: 'file', accept: 'image/*', multiple: !one, capture: one ? 'environment' : null });
    input.addEventListener('change', () => {
      const files = [...input.files].sort((a, b) => a.lastModified - b.lastModified);   // in the order they were taken
      if (files.length) then(files);
    });
    input.click();
  }
  const addPhotos = () => askPhotos(files => {
    asked++;   // an older pile still being read is let go
    ui.sheets = [];
    ui.queue = files;
    ui.pick = true;
    ui.page = 'wall';
    ui.lot = '';
    ui.shot = null;
    draw();
  });
  /** Photos taken for the lot she named; a pile that waits goes on waiting behind them. */
  const photoOfLot = one => askPhotos(files => {
    ui.queue.unshift(...files);
    for (const file of files) ui.own.add(file);
    fromQueue();
    draw();
  }, one);
  /** A photo in hand, counted or still being counted. The camera's own look is none: she looks again. */
  const inHand = () => !!(ui.shot && !ui.shot.live && !ui.shot.kept && (ui.shot.busy || ui.shot.canvas));
  /** One from a pile of them: which lot it shows is the grower's to say. */
  const loose = () => inHand() && !ui.shot.known;
  const stray = () => loose() && !ui.shot.busy;
  function nextPhoto() {
    ui.shot = null;
    ui.typing = false;
    ui.page = wide.matches ? 'wall' : 'lot';
    asked++;
    if (ui.queue.length) fromQueue();
    draw();
  }
  const shutEye = () => {
    if (eye) eye.stop();
    eye = null;
  };
  function openEye(video) {
    const mine = {};
    eye = {   // until the camera is on
      stop: () => {
        mine.over = true;
      },
      again: () => {},
      taken: () => {}
    };
    Shots.look(video, {
      ready: canvas => {
        if (ui.page === 'new') lookLabels(canvas);
        else if (ui.page === 'lot' && ui.lot && !(ui.shot && (ui.shot.busy || ui.shot.count)) && !ui.typing) take(canvas, { live: true });
      },
      lost: () => {
        eye = null;
        ui.blind = true;
        draw();
      }
    }).then(got => {
      if (mine.over) got.stop();
      else eye = got;
    }, () => {
      if (mine.over) return;
      eye = null;
      ui.blind = true;
      draw();
    });
  }
  const live = () => {
    if (!camera() || ui.queue.length) return false;
    if (ui.page === 'new') return !(ui.shot && ui.shot.busy) && ui.sheets.every(s => s.live);
    return ui.page === 'lot' && !(ui.shot && ui.shot.canvas && !ui.shot.live);
  };

  // ── the pages ──
  const crest = () => document.querySelector('#pmark svg').cloneNode(true);
  const foot = (...keys) => h('div.np-sw-foot', keys);
  const key = (words, press, look = 'go', more = {}) => Parts.key(words, press, { look, big: !wide.matches, ...more });
  const thumb = (r, size) => T.el({ varietyId: r.variety ? r.variety.id : '', cropId: r.crop ? r.crop.id : '', color: r.crop && App.state.engine.cropColor(r.crop), label: r.name, size });
  const WHY = { none: ['No seed in sight', 'Spread it on a plain sheet'], small: ['Too far away', 'Bring the camera closer'], crowded: ['Too close together', 'Spread it out a little more'], mixed: ['More than seed in sight', 'Only seed on the sheet, please'] };

  /** The photo or the camera's picture, and one mark on each seed counted in it. */
  function view() {
    const shot = ui.shot, seen = shot && (shot.canvas || shot.url), box = h('div.np-sw-view', { dataset: { hook: 'wall-view', arrive: shot && shot.arrive ? '1' : '' } });
    if (seen) {
      const { width: w, height: t } = shot, pic = shot.canvas || h('img', { src: shot.url, alt: '' });
      pic.classList.add('np-sw-pic');
      box.append(h('div.np-sw-stage', { style: { '--wide': w / t } }, pic, s('svg', { viewBox: `0 0 ${w} ${t}`, class: 'np-sw-dots', 'aria-hidden': 'true' }, shot.marks.map(([x, y, r], i) => s('circle', { cx: x * w, cy: y * t, r: Math.max(r * w * 1.35, w / 90), style: { '--i': Math.min(i, 120) } })))));
    } else if (!live()) box.append(h('div.np-sw-blank', key(wide.matches ? 'Add its photo' : 'Take its photo', () => photoOfLot(!wide.matches), 'white', { shut: !!(shot && shot.busy) })));
    return box;
  }
  const LEFT = { product: 'Not listed', grams: 'Kept in grams', part: 'Not all here', unlike: 'Not as listed', counted: 'Counted', out: 'Left out' };
  /** The new packets as they lie in the photo, each code marked and under it what it is taken for: a press leaves one out, or takes it in. */
  function labels() {
    const sheet = pictured()[ui.sheet], box = h('div.np-sw-view', { dataset: { hook: 'wall-labels' } });
    if (!sheet) {
      if (!live()) box.append(h('div.np-sw-blank', key('Take a photo', photoOfNew, 'white', { shut: !!(ui.shot && ui.shot.busy) })));
      return box;
    }
    const { canvas, codes } = sheet, w = canvas.width, t = canvas.height, all = new Map(packets().map(p => [p.id, p]));
    canvas.classList.add('np-sw-pic');
    const seen = codes.map(c => {
      const p = all.get(Packet.idOf(c.text)), mid = [0, 1].map(i => c.at.reduce((sum, q) => sum + q[i], 0) / 4);
      return { p, mid, low: Math.max(...c.at.map(q => q[1])), ring: c.at.map(q => [0, 1].map(i => (mid[i] + (q[i] - mid[i]) * 1.3) * (i ? t : w)).join(' ')).join(' ') };
    });
    box.append(h('div.np-sw-stage', { style: { '--wide': w / t } }, canvas, s('svg', { viewBox: `0 0 ${w} ${t}`, class: 'np-sw-codes', 'aria-hidden': 'true' }, seen.map(({ p, ring }) => s('polygon', { points: ring, class: chosen(p) ? 'on' : '' }))),
      seen.map(({ p, mid, low }) => {
        const place = { style: { left: `${mid[0] * 100}%`, top: `${Math.min(0.94, low + 0.02) * 100}%` } }, size = p.size;
        if (!p.takes && !p.ask && !['counted', 'out'].includes(p.why) && !(p.why === 'unlike' && ui.sizes.has(p.code))) return h('span.np-sw-tag', place, h('b', LEFT[p.why]));
        return h('button.np-sw-tag', { type: 'button', ...place, 'aria-pressed': String(chosen(p)), 'aria-label': `${p.variety.name}${size ? `, ${num(size)} seeds` : ''}`, dataset: { code: p.id }, onclick: () => turnPacket(p) }, h('b', chosen(p) ? tick() : null, LEFT[p.why] || (size ? num(size) : p.variety.name)));
      })));
    return box;
  }
  /** The packets about to be taken in, as their labels were understood: "2 Mocha of 50, 1 Marmango of 15". A wrong one is seen before the yes, and so is one that goes to another bin than the one on the table: a packet is kept under its own crop. */
  function namesOf(some) {
    const by = new Map();
    for (const p of some) {
      const home = p.variety.cropId === ui.bin ? null : App.state.engine.crop(p.variety.cropId), of = `${p.variety.name} of ${num(p.size)}${home ? ` for the ${home.name} bin` : ''}`;
      by.set(of, (by.get(of) || 0) + p.takes);
    }
    return [...by].map(([of, n]) => `${n} ${of}`).join(', ');
  }
  /** What Scout asks about the new packets, in words and in keys: { ask, note, keys, size }. */
  function newAsks() {
    const all = packets(), some = all.filter(chosen), n = some.reduce((sum, p) => sum + p.takes, 0), size = all.find(p => p.id === ui.fix) || all.find(p => p.ask) || null, count = f => all.filter(f).reduce((sum, p) => sum + p.n, 0);
    if (ui.shot && ui.shot.busy) return { ask: 'Reading the labels', note: '', keys: [] };
    if (size) return { ask: size.ask ? `How many seeds does the ${size.variety.name} packet say?` : `Is this ${size.variety.name}, ${num(size.size)} seeds?`, note: [size.code, size.lot && `lot ${size.lot}`, size.open && 'may be started'].filter(Boolean).join(', '), keys: [], size };
    const none = key(ui.sheets.length ? 'Go on' : 'None are new', leaveNew, 'white'), again = key('Look again', live() || !ui.sheets.length ? lookAgain : photoOfNew, 'white');
    if (!ui.sheets.length) return ui.shot && ui.shot.why ? { ask: 'No label read', note: 'Bring the camera closer, or take a photo', keys: [none, key('Take a photo', photoOfNew, 'white')] } : { ask: 'Lay out the new packets', note: 'Labels up, then hands away', keys: [none, key('Take a photo', photoOfNew, 'white')] };
    const off = count(p => p.why === 'product'), open = count(p => p.open && !chosen(p) && p.takes), had = count(p => p.why === 'counted'), rest = count(p => ['grams', 'part', 'unlike'].includes(p.why));
    const note = [namesOf(some), off ? `${off} not on your list` : '', open ? `${open} may be started` : '', had ? `${had} counted already` : '', rest ? `${rest} left for you to check` : ''].filter(Boolean).join(', ');
    return n ? { ask: `${n} new packet${n === 1 ? '' : 's'}. Add ${n === 1 ? 'it' : 'them'}?`, note, n, keys: [again, key(`Add ${n}`, keepNew)] } : { ask: 'No new packet here', note, keys: [again, none] };
  }
  /** The seeds in a packet: the one thing a code doesn't say, and what is put right where it was said wrong. The sizes its seller has are offered; any other can be typed. */
  function sizeCard(p) {
    const sizes = [...new Set(App.packsFor(p.variety).list.map(x => x.seeds).filter(x => Number.isInteger(x) && x > 0))].sort((a, b) => a - b).slice(0, 6);
    const typed = h('input.np-cell', { type: 'text', inputmode: 'numeric', placeholder: 'Seeds', 'aria-label': `Seeds in the ${p.variety.name} packet`, autocomplete: 'off', value: p.size ? String(p.size) : '', dataset: { hook: 'wall-size' } }), save = () => sayPacks(p, Number(typed.value.replace(/[,\s]/g, '') || NaN));
    typed.addEventListener('keydown', e => {
      if (e.key === 'Enter') save();
    });
    return [sizes.length ? h('div.np-sw-sizes', sizes.map(n => key(num(n), () => sayPacks(p, n), 'white', { big: false }))) : null, h('div.np-sw-type', typed, key('That many', save, null, { big: false }), key('Leave out', () => leaveOut(p), 'white', { big: false }))];
  }
  function newCard() {
    const { ask, note, keys, size } = newAsks(), card = scout({ ask, note }, ...keys);
    if (size) card.append(...sizeCard(size).filter(Boolean));
    return card;
  }
  /** Scout's card. A count stands in it as large as the page allows, over the question it belongs to, so both are read in one look from standing. */
  function scout({ ask, count = null, note = '' }, ...keys) {
    const bin = binOf(ui.bin), all = bin ? bin.lots.length : 0, share = all ? (all - toDo(bin).length) / all : 0, r = 33, long = 2 * Math.PI * r;
    say = [count == null ? '' : ui.typing ? '' : `${count.textContent.replace('seeds', ' seeds')}.`, ask, note].filter(Boolean).join(' ');
    const ring = h(Talk.isOn() ? 'button.np-sw-ring' : 'span.np-sw-ring', Talk.isOn() ? { type: 'button', 'aria-label': 'Answer out loud', onclick: Talk.press } : {}, s('svg', { viewBox: '0 0 72 72', class: 'ring', 'aria-hidden': 'true' }, s('circle', { cx: 36, cy: 36, r }), share ? s('circle', { cx: 36, cy: 36, r, class: 'on', 'stroke-dasharray': `${long * share} ${long}` }) : null), crest());
    return h('section.np-sw-scout', { 'aria-label': 'Scout', dataset: { count: count == null ? '' : '1' } }, h('div.np-sw-ask', ring, count == null ? h('div', h('h2', { 'data-own': true }, ask), note || Talk.isOn() ? h('p', note) : null) : h('div', count, h('p', ask)),
      h('button.np-sw-hush', { type: 'button', 'aria-label': 'Pause', onclick: toWall }, s('svg', { viewBox: '0 0 16 16' }, s('path', { d: 'M4.5 3h2.4v10H4.5ZM9.1 3h2.4v10H9.1Z' })))), keys.length ? foot(...keys) : null);
  }
  /** The number itself: a press on it takes another. */
  function many(n) {
    if (!ui.typing) return h('button.np-sw-many', { type: 'button', 'aria-label': `${num(n)} seeds. Type another number`, dataset: { hook: 'wall-count' }, onclick: () => typeIt(true) }, num(n), h('small', 'seeds'));
    const box = h('input.np-sw-many', { type: 'text', inputmode: 'numeric', value: n == null ? '' : String(n), 'aria-label': 'How many seeds', autocomplete: 'off', dataset: { hook: 'wall-type' } });
    box.addEventListener('keydown', e => {
      if (e.key === 'Enter') said(box);
      if (e.key === 'Escape') {
        e.stopPropagation();
        typeIt(false);
      }
    });
    return box;
  }
  function typeIt(on) {
    ui.typing = on;
    draw();
    const box = on && page().querySelector('input.np-sw-many');
    if (box) {
      box.focus();
      box.select();
    }
  }
  function said(box = page().querySelector('input.np-sw-many')) {
    const n = Number(box.value.replace(/[,\s]/g, ''));
    if (!box.value.trim() || !Number.isInteger(n) || n < 0) {
      UI.toast('Type a whole number of seeds, such as 90.');
      return;
    }
    another(n);
  }
  /** Another number than the one counted. It is shown, and said back, before it is saved. */
  function another(n) {
    asked++;   // a count still under way gives way to the number that was typed
    ui.shot = { marks: [], why: '', ...ui.shot, busy: false, kept: false, was: ui.shot && !ui.shot.why && ui.shot.count != null && ui.shot.count !== n ? ui.shot.count : null, said: n };
    ui.typing = false;
    draw();
  }
  const answered = () => ui.shot && !ui.shot.busy && !ui.shot.kept && (ui.shot.said != null || (ui.shot.count > 0 && !ui.shot.why));
  /** Her question about the lot in hand, with the keys that answer it. */
  function lotCard(r) {
    const shot = ui.shot, n = answered() ? shot.said ?? shot.count : null, looked = !!(shot && shot.live);
    if (ui.typing) return scout({ count: many(n), ask: 'How many seeds?' }, key('Back', () => typeIt(false), 'white'), key('That many', () => said()));
    if (shot && shot.said != null) return scout({ count: many(n), ask: shot.was ? `Changed from ${num(shot.was)}` : 'Is that right?' }, key(shot.was ? 'Undo' : 'Back', () => {
      ui.shot = shot.was ? { ...shot, said: undefined } : null;
      draw();
    }, 'white'), key('Next lot', yes));
    if (n != null) return scout({ count: many(n), ask: 'Does that look right?' }, stray() ? key('Another lot', pickLot, 'white') : key('Count again', recount, 'white'), key('Yes', yes));
    if (shot && shot.busy) return scout({ ask: 'Counting', note: r.name }, key('Another lot', pickLot, 'white'), key('Type it', () => typeIt(true), 'white'));
    const why = shot && shot.why && WHY[shot.why], quiet = looked && shot.why === 'none';   // an empty sheet between two lots is no mistake
    return scout({ ask: why && !quiet ? why[0] : `Tip out ${r.name}`, note: why && !quiet ? why[1] : live() ? 'Then hands away' : lotWords(r) }, stray() && ui.queue.length ? key('Next photo', nextPhoto, 'white') : key('Another lot', pickLot, 'white'), key('Type it', () => typeIt(true), 'white'));
  }
  function recount() {
    ui.shot = null;
    asked++;
    if (eye) eye.again();
    draw();
  }
  function pickLot() {
    ui.page = 'pick';
    draw();
  }
  const HEAD = () => ({ back: toWall, scout: null });
  /** Scout on a page with no card of hers: that she listens is seen there too, and a press asks her to again. */
  const earKey = () => (Talk.isOn() ? h('button.np-sw-ring.np-sw-ear', { type: 'button', 'aria-label': 'Answer out loud', onclick: Talk.press }, crest()) : null);
  const line = (r, right, press, more = {}) => h(press ? 'button.np-sw-line' : 'div.np-sw-line', { ...(press ? { type: 'button', onclick: press } : {}), ...more }, thumb(r, 48), h('span', h('b', r.name), h('small', right.under || lotWords(r))), right.el || null);
  const box = on => h('span.np-sw-box', { dataset: { on: on ? '1' : '' } }, tick());
  /** The five pictures of a packet and a number: for seed too fine, or too much, to be tipped out. */
  function levelCard(r) {
    const known = r.packet.size > 0, typed = h('input.np-cell', { type: 'text', placeholder: r.unit === 'g' ? 'Grams' : 'Seeds', 'aria-label': `What is left of ${r.name}`, autocomplete: 'off', dataset: { hook: 'wall-left' } });
    const save = () => {
      try {
        if (typed.value.trim()) pressLevel(SL.readLeft(typed.value.trim(), r.packet).quantity);
      } catch (error) {
        UI.toast(error.message);
      }
    };
    typed.addEventListener('keydown', e => {
      if (e.key === 'Enter') save();
    });
    return h('section.np-sw-card', { dataset: { hook: 'wall-level' } }, line(r, {}), known ? Count.choices('What is left', SL.COUNT_LEVELS.map(f => [f, [Count.packet(f, 48), h('span', f ? amount(SL.packetsHold(r.packet, f * r.packet.packs), r.unit) : 'None')], f ? `${amount(SL.packetsHold(r.packet, f * r.packet.packs), r.unit)} left` : 'None left']), null, f => pressLevel(SL.packetsHold(r.packet, f * r.packet.packs)), { pics: true }) : null,
      h('div.np-sw-type', typed, key('Keep it', save, null, { big: false })));
  }
  function shortList(bin) {
    const by = new Map();
    for (const r of bin.lots) if (!by.has(r.stockKey)) by.set(r.stockKey, r);
    return h('section.np-sw-card.np-sw-short', [...by.values()].map(r => {
      const some = bin.lots.some(x => x.stockKey === r.stockKey && x.lot.about && x.lot.quantity > 0), lack = r.need && r.need.unit === r.unit ? lacks(r) : 0;
      return line(r, { under: `${some ? 'About ' : ''}${amount(r.have, r.unit)}${r.toSow ? `, ${amount(r.toSow, r.need.unit)} to sow` : ''}`, el: lack ? h('strong', { dataset: { kind: 'short' } }, `${amount(lack, r.unit)} short`) : h('strong.ok', { 'aria-label': 'Enough' }, tick()) });
    }));
  }
  const EYE = { phone: ['Phone on a stand', 'Counts as you work'], photos: ['Meta glasses', 'Counts your photos'] };
  const eyeKeys = () => h('div.np-sw-eyes', { role: 'group', 'aria-label': 'How Scout sees the table' }, Object.entries(EYE).map(([id, [name, say]]) => h('button', { type: 'button', 'aria-pressed': String(eyes() === id), onclick: () => chooseEyes(id) },
    h('span.pic', h('img', { src: pictureOf(id === 'phone' ? 'seed-eye-phone' : 'seed-eye-glasses'), alt: '' }), h('u', tick())), h('b', name), h('small', say))));
  const start = () => {
    const b = key('Count with Scout', () => {
      ui.page = 'start';
      ui.bin = '';
      ui.lot = '';
      Talk.hearing().then(got => {
        ears = got;
        if (isOpen() && ui.page === 'start') draw();
      });
      draw();
    });
    b.classList.add('np-sw-start');
    b.prepend(h('span.np-sw-crest', crest()));
    return b;
  };
  /** On a phone she speaks and listens all the way through; on a computer the keys do it. */
  const begin = () => {
    if (wide.matches) {
      addPhotos();
      return;
    }
    Talk.start(show);
    if (ears === 'ask') {
      ui.page = 'ears';
      draw();
    } else goOn();
  };
  const goOn = () => {
    if (eyes() === 'photos') {
      addPhotos();
      return;
    }
    ui.blind = false;
    ui.pick = true;
    ui.page = 'wall';
    draw();
  };
  const HOW = [['1', 'Take a bin off the wall and press it here.'], ['2', 'Lay out its new packets, labels up, and say yes.'], ['3', 'Tip out an old lot on a plain sheet, then hands away.'], ['4', 'Say yes to the number, and the next lot comes up.']];
  const WORDS = [['Yes', 'keeps the count'], ['Make it 90', 'puts it right'], ['Count again', 'looks once more'], ['Undo', 'takes it back'], ['Bin is done', 'reads you the bin']];
  /** On a phone that can hear: that glasses and headphones do for talking, which a page can't see for itself, and the answers she knows. */
  const words = () => [h('div.np-sw-hear', s('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' }, s('path', { d: 'M4 14v-2a8 8 0 0 1 16 0v2M4 14.5A1.5 1.5 0 0 1 5.5 13H7v6H5.5A1.5 1.5 0 0 1 4 17.5ZM20 14.5a1.5 1.5 0 0 0-1.5-1.5H17v6h1.5a1.5 1.5 0 0 0 1.5-1.5Z' })), h('div', h('b', 'You talk with Scout'), h('small', 'Through glasses or headphones too'))),
    h('section.np-sw-words', h('h3', 'What you can say'), h('dl', WORDS.map(([a, b]) => h('div', h('dt', { 'data-own': true }, a), h('dd', b)))))];
  const how = () => h('section.np-sw-how', h('ol', HOW.map(([, words]) => h('li', words))));
  const progress = () => {
    const some = bins.filter(b => b.lots.length);
    return [some.filter(done).length, some.length];
  };
  /** Several photos of labels are gone through one by one. */
  function turnSheet() {
    const many = pictured().length;
    return many > 1 ? key(`Photo ${ui.sheet + 1} of ${many}`, () => {
      ui.sheet = (ui.sheet + 1) % many;
      draw();
    }, 'white', { big: false }) : null;
  }
  const pages = {
    wall() {
      const [n, of] = progress(), photos = ui.queue.length;
      if (ui.pick) return [Parts.phoneHead('Which bin?', { ...HEAD(), note: photos ? `${photos} photo${photos === 1 ? '' : 's'} to count` : 'Press the one on your table', keys: earKey() }), h('div.np-sw-body', wall())];
      return [Parts.phoneHead('Seed wall', { note: `${n} of ${of} bins counted`, back: close, keys: Parts.key('List', toList, { look: 'white' }), scout: null }), h('div.np-sw-body', bins.length ? wall() : h('p.np-sw-rest', 'No seed is entered yet.')), foot(key('Add photos', addPhotos, 'white'), start())];
    },
    start: () => [Parts.phoneHead('Count with Scout', HEAD()), h('div.np-sw-body', eyeKeys(), ears === 'no' ? how() : words()), foot(key(eyes() === 'photos' ? 'Choose photos' : 'Start', begin))],
    ears: () => [Parts.phoneHead('Count with Scout', HEAD()), h('div.np-sw-body', eyeKeys()), scout({ ask: 'Answer out loud?', note: 'What you say goes to your farm’s own cloud to be written down. It isn’t kept.' }, key('No', goOn, 'white'), key('Use the microphone', () => {
      Talk.agree();
      goOn();
    }))],
    new() {
      return [Parts.phoneHead(binOf(ui.bin).name, { ...HEAD(), note: 'New packets', keys: turnSheet() }), labels(), newCard()];
    },
    sort() {
      const bin = binOf(ui.bin), n = ui.sealed.size;
      return [Parts.phoneHead(own(bin.name), { ...HEAD(), note: `${bin.lots.length} lot${bin.lots.length === 1 ? '' : 's'} on the list` }),
        h('div.np-sw-body', h('section.np-sw-card', toDo(bin).filter(r => full(r) > 0).map(r => line(r, { el: h('span.np-sw-sealed', h('b', amount(full(r), r.unit)), box(ui.sealed.has(r.key))) }, () => {
          if (!ui.sealed.delete(r.key)) ui.sealed.add(r.key);
          draw();
        }, { 'aria-pressed': String(ui.sealed.has(r.key)), dataset: { lot: r.key } })))),
        scout({ ask: 'Which are still sealed?', note: 'Their labels are taken at their word' }, key(n ? `Keep ${n} as full` : 'None are sealed', keepSealed))];
    },
    lot() {
      const r = lotOf(ui.lot), bin = binOf(ui.bin), at = bin.lots.length - toDo(bin).length + 1;
      return [Parts.phoneHead(own(r.name), { ...HEAD(), note: `${lotWords(r)}, ${at} of ${bin.lots.length}`, keys: undoKey() }), view(), lotCard(r)];
    },
    level() {
      const r = lotOf(ui.lot), bin = binOf(ui.bin), at = bin.lots.length - toDo(bin).length + 1;
      return [Parts.phoneHead(own(r.name), { ...HEAD(), note: `${at} of ${bin.lots.length}`, keys: undoKey() }), h('div.np-sw-body', levelCard(r)), ui.heard != null ? scout({ ask: `${amount(ui.heard, r.unit)}${r.unit === 'g' ? '' : ' seeds'} left?`, note: r.name }, key('Back', () => hearLevel(null), 'white'), key('Yes', () => pressLevel(ui.heard))) : scout({ ask: `How full is ${r.name}?`, note: r.unit === 'g' ? 'Too fine to count by eye' : 'Too many to count by eye' }, key('Another lot', pickLot, 'white'), byEye(r) ? null : key('Tip it out', () => {
        ui.page = 'lot';
        ui.shot = null;
        draw();
      }, 'white', { shut: r.unit === 'g' }))];
    },
    pick() {
      const bin = binOf(ui.bin);
      return [Parts.phoneHead(own('Which lot is this?'), { back: () => inHand() ? switchTo(lotOf(ui.lot)) : showLot(ui.lot), note: bin.name, scout: null, keys: [undoKey(), earKey()] }),
        h('div.np-sw-body', h('section.np-sw-card', bin.lots.map(r => line(r, { el: counted(r) ? h('strong', about(r)) : null }, () => switchTo(r), { dataset: { lot: r.key } })))), foot(loose() ? key('Not one of these', nextPhoto, 'white') : key('Bin is done', finish, 'white'))];
    },
    gone() {
      const bin = binOf(ui.bin), r = unseen(bin)[0] || toDo(bin)[0];
      return [Parts.phoneHead(own(bin.name), { ...HEAD(), note: 'Not seen on the table', keys: [undoKey(), earKey()] }), h('div.np-sw-body', h('div.np-sw-big', paints(), h('div.np-sw-bin', { dataset: { full: '1' } }, face(bin, bins.indexOf(bin)), h('b', h('span', bin.name)))), h('div.np-sw-line.missing', thumb(r, 48), h('span', h('h2', { 'data-own': true }, `No ${r.name} here?`), h('small', `${about(r)}${r.unit === 'g' ? '' : ' seeds'} on your list, ${lotWords(r)}`)))),
        foot(key('None left', () => notSeen(r, true), 'white'), key('I still have it', () => notSeen(r, false), 'white'))];
    },
    done() {
      const bin = binOf(ui.bin), i = bins.indexOf(bin), bare = !bin.lots.length, full3 = bins.filter(b => held(b).length || b === bin), at = full3.indexOf(bin), three = [full3[at - 1] || full3[full3.length - 1], bin, full3[at + 1] || full3[0]];
      const more = [...bins.slice(i + 1), ...bins.slice(0, i)].some(b => b.lots.length && !done(b));
      return [Parts.phoneHead(own(bin.name), { ...HEAD(), note: bare ? 'No seed entered' : `${bin.lots.length - toDo(bin).length} of ${bin.lots.length} lots counted`, keys: undoKey(true) }),
        h('div.np-sw-body', paints(), h('div.np-sw-back', { 'aria-hidden': 'true' }, three.map(b => h('div.np-sw-bin', { dataset: { full: held(b).length ? '1' : '' } }, face(b, bins.indexOf(b)), h('b', h('span', b.name)), b === bin && !bare ? h('u', tick()) : null))), bare ? null : shortList(bin)),
        more ? scout({ ask: 'Which bin is next?' }, key('Stop here', toWall, 'white'), key('Next bin', () => {
          ui.page = 'wall';
          ui.pick = true;
          draw();
        })) : scout({ ask: bare ? 'This bin is empty' : 'Every bin is counted' }, key('See the wall', toWall))];
    }
  };
  /** The lot under the camera, or in the photo, is another than the one she named: what was counted goes with it. */
  function switchTo(r) {
    // on a computer the lots stand beside the photo and are pressed to be looked at: a photo taken for one of them waits there for its yes
    const own = wide.matches && !loose();
    if (own && r.key !== ui.lot && ui.shot && ui.shot.canvas && !ui.shot.busy) ui.aside.set(ui.lot, ui.shot);
    if (own || !(answered() || inHand())) {
      if (!own || r.key !== ui.lot) showLot(r.key);
      return;
    }
    if (r.unit === 'g') {
      if (loose()) UI.toast(`${r.name} is kept in grams, so it takes no count of seeds.`);
      else showLot(r.key);
      return;
    }
    ui.lot = r.key;
    ui.page = wide.matches ? 'wall' : 'lot';
    draw();
  }

  // ── a computer keeps the wall in sight; the bin that is open stands beside it ──
  const row = r => h('button.np-sw-row', { type: 'button', 'aria-pressed': String(r.key === ui.lot), dataset: { lot: r.key }, onclick: () => switchTo(r) }, thumb(r, 40), h('span', h('b', r.name), h('small', lotWords(r))), h('strong', { dataset: { done: counted(r) ? '1' : '' } }, about(r)));
  function shelfShot(r) {
    const shot = ui.shot, n = answered() ? shot.said ?? shot.count : null, says = (lead, note, ...keys) => (say = `${lead.textContent || ''} ${note}`.trim()) && h('div.np-sw-said', h('div', lead, h('small', note)), keys);
    if (ui.typing) return says(many(n), 'How many seeds?', key('Back', () => typeIt(false), 'white'), key('That many', () => said()));
    if (n != null) return says(h('b', `${num(n)} seeds`), shot.was ? `Changed from ${num(shot.was)}` : 'Does that look right?', key('Change', () => typeIt(true), 'white'), key('Yes', yes));
    if (shot && shot.busy) return says(h('b', 'Counting'), r.name);
    if (shot && shot.why) return says(h('b', WHY[shot.why][0]), WHY[shot.why][1], stray() && ui.queue.length ? key('Next photo', nextPhoto, 'white') : key('Another photo', () => photoOfLot(), 'white'), key('Type it', () => typeIt(true), 'white'));
    const sealed = !counted(r) && full(r) > 0;
    return says(h('b', about(r)), shot && shot.kept ? `${num(shot.count)} counted from this photo` : counted(r) ? 'Counted' : 'On your list', sealed ? key('Still sealed', () => pressLevel(full(r)), 'white') : null, key(counted(r) ? 'Change' : 'Type it', () => typeIt(true), 'white'));
  }
  function shelf() {
    const bin = binOf(ui.bin), r = lotOf(ui.lot);
    if (bin && ui.page === 'new') return h('section.np-sw-open.new', { 'aria-label': bin.name }, pictured().length > 1 ? h('header', turnSheet()) : null, labels(), newCard());
    if (!bin) return h('section.np-sw-open.empty', h('p', ui.pick ? 'Press the bin these photos are of.' : 'Press a bin to open it.'));
    const old = bin.lots.filter(x => !(counted(x) && !x.lot.about && x.lot.quantity >= full(x) && full(x) > 0)), sealed = bin.lots.filter(x => !old.includes(x));
    return h('section.np-sw-open', { 'aria-label': bin.name }, h('div.np-sw-shot', r ? [byEye(r) || (ui.shot && ui.shot.kept) ? [view(), shelfShot(r)] : [levelCard(r)]] : shortList(bin)),
      h('div.np-sw-about', h('header', h('h2', { 'data-own': true }, bin.name), h('small', bin.lots.length ? `${bin.lots.length - toDo(bin).length} of ${bin.lots.length} lots counted` : 'No seed entered')), old.length ? h('div', h('h4', 'Old lots'), old.map(row)) : null, sealed.length ? h('div', h('h4', 'Sealed packets'), sealed.map(row)) : null));
  }
  const setUp = () => h('section.np-sw-open.start', h('div.np-sw-go', h('h2', 'Count with Scout'), eyeKeys()), h('div.np-sw-more', h('section.np-sw-phone', h('b', eyes() === 'photos' ? 'Photos from your glasses' : 'Open it on your phone'), h('p', eyes() === 'photos' ? 'One photo of each lot, tipped out beside its packet. Choose the photos of one bin at a time.' : 'On your phone open Seed, then Count seed and By photo. The wall here fills in as you count.'), eyes() === 'photos' ? key('Choose photos', addPhotos) : null), how()));
  function desk() {
    const [n, of] = progress(), short = bins.reduce((sum, b) => sum + b.short.length, 0);
    return [h('header.np-sw-head', h('h1', 'Seed wall'), h('p.np-sw-sums', ui.pick && ui.queue.length ? [h('b', num(ui.queue.length)), ' photos to count. Which bin are they of?'] : [h('b', num(n)), ` of ${of} bins counted, `, h('b', num(short)), ` ${short === 1 ? 'variety' : 'varieties'} short`]),
      canUndo() ? undoKey(true) : null, key('List', toList, 'white'), key('Add photos', addPhotos, 'white'), start(), Parts.key('', close, { icon: 'close', look: 'white', label: 'Close' })), h('div.np-sw-desk', wall(), ui.page === 'start' ? setUp() : shelf())];
  }

  // ── out loud ──
  function show(mode, text = '') {
    const line = page().querySelector('.np-sw-ask p') || page().querySelector('.np-top small');
    page().dataset.ear = mode;
    if (!line) return;
    if (line.dataset.asks == null) line.dataset.asks = line.textContent;
    line.textContent = text || line.dataset.asks;   // what was heard stands there only until she speaks again
  }
  const lotAloud = r => (r.lot.lotNumber && binOf(ui.bin).lots.some(x => x !== r && x.name === r.name) ? `, lot ${r.lot.lotNumber.split('').join(' ')}` : '');
  /** A finished bin read out: each variety and what is left of it, where there are few enough to be listened to. */
  function binAloud(bin) {
    if (!bin.lots.length) return `${bin.name} is empty.`;
    const by = new Map();
    for (const r of bin.lots) if (!by.has(r.stockKey)) by.set(r.stockKey, r);
    return `${bin.name} is done.${by.size > 6 ? '' : [...by.values()].map(r => ` ${r.name}, ${r.have > 0 ? `${bin.lots.some(x => x.stockKey === r.stockKey && x.lot.about && x.lot.quantity > 0) ? 'about ' : ''}${r.unit === 'g' ? `${amount(r.have, 'g')}rams` : num(r.have)}` : 'none'}.`).join('')}`;
  }
  /** What a bin's lots may be called out loud: { what is said: the lots it fits }. Two of one variety are told apart by lot number or year. */
  function calls(bin) {
    const by = new Map(), call = (words, r) => by.set(words, [...(by.get(words) || []), r]);
    for (const r of bin.lots) {
      call(r.name, r);
      for (const own of [r.lot.lotNumber ? `lot ${r.lot.lotNumber}` : '', r.lot.lotNumber || '', r.lot.year ? String(r.lot.year) : ''].filter(Boolean)) {
        call(own, r);
        call(`${r.name} ${own}`, r);
      }
    }
    return by;
  }
  /** What Scout says where the page stands now, and what each answer does: always what one of the keys in sight does. */
  function turnNow() {
    const bin = binOf(ui.bin), r = ui.lot ? lotOf(ui.lot) : null, shot = ui.shot, id = [ui.page, ui.bin, ui.lot, ui.steps.length].join('|');
    const common = { undo: () => canUndo() && undo(), stop: toWall }, use = (more, took) => said => {
      if (said.number != null || said.name) return took ? took(said) : false;
      const act = { ...common, ...more }[said.word];
      return act ? act() : false;
    };
    const names = list => [...new Set(list)].filter(n => list.filter(x => x === n).length === 1), waiting = bins.filter(b => b.lots.length && !done(b)), byName = from => said => {
      const next = from.find(b => b.name === said.name);
      return next ? openBin(next.id) : false;
    };
    if (ui.typing) return null;
    if (ui.page === 'wall' && ui.pick) return { id: `pick|${ui.steps.length}`, say: 'Which bin is on your table?', names: names(bins.map(b => b.name)), hear: use({}, byName(bins)) };
    if (ui.page === 'done') return waiting.length ? { id, say: `${binAloud(bin)} Which bin is next?`, again: 'Which bin is next?', names: names(waiting.map(b => b.name)), hear: use({ done: toWall }, byName(waiting)) } : { id, say: bin.lots.length ? `${binAloud(bin)} That was the last one. Every bin is counted.` : binAloud(bin), pressed: true, again: `${bin.lots.length ? 'Every bin is counted' : binAloud(bin).slice(0, -1)}. Say undo, or stop.`, hear: use({ done: toWall, yes: toWall }) };
    if (ui.page === 'new') {
      const { ask, n, size } = newAsks(), leave = { none: leaveNew, done: leaveNew, skip: leaveNew, again: live() || !ui.sheets.length ? lookAgain : () => 'Press Look again to add a photo.' }, told = n ? `${namesOf(packets().filter(chosen))}. ` : '';
      if (ui.shot && ui.shot.busy) return { id: `${id}|busy` };
      if (size && !size.ask) return { id: `${id}|${size.id}|${size.size}`, say: ask, again: 'Say yes, no to leave it out, or the number of seeds.', hear: use({ yes: () => sayPacks(size, size.size), no: () => leaveOut(size), none: () => leaveOut(size) }, said => (said.number > 0 ? sayPacks(size, said.number) : false)) };
      if (size) return { id: `${id}|${size.id}`, say: ask, again: 'Say the number of seeds on the label, or say none.', hear: use(leave, said => (said.number > 0 ? sayPacks(size, said.number) : false)) };
      if (!ui.sheets.length) return { id: `${id}|out`, say: 'Lay out the new packets, labels up. Or say none.', hear: use({ ...leave, no: leaveNew }) };
      return n ? { id: `${id}|${n}|${told}`, say: `${told}${ask}`, again: 'Say yes, look again, or none.', hear: use({ ...leave, yes: keepNew, no: () => 'Press the one that is wrong, and put it right. Or say none.' }) } : { id: `${id}|0`, say: 'I see no new packet here. Shall we go on?', hear: use({ ...leave, yes: leaveNew, no: leave.again }) };
    }
    if (ui.page === 'sort') {
      const n = ui.sealed.size;
      return { id, say: n ? `${bin.name}. ${n === 1 ? 'One packet is' : `${n} packets are`} down as still sealed. Is that right?` : `${bin.name}. Are any of these packets still sealed?`, again: 'Press the ones that are sealed, or say none.', hear: use({
        yes: () => (ui.sealed.size ? keepSealed() : 'Press the ones that are sealed, then say yes.'),
        no: () => (n ? 'Press the ones that are sealed, then say yes. Or say none.' : keepSealed()),
        none: () => {
          ui.sealed.clear();
          keepSealed();
        }
      }) };
    }
    if (ui.page === 'gone') {
      const gone = unseen(bin)[0] || toDo(bin)[0];
      return { id: `${id}|${gone.key}`, say: `I didn’t see ${gone.name}${lotAloud(gone)}. Is there none left, or do you still have it?`, hear: use({ none: () => notSeen(gone, true), have: () => notSeen(gone, false) }) };
    }
    if (ui.page === 'pick') return { id, say: 'Which lot is this?', again: 'Say its name, or its lot number, or press it.', names: [...calls(bin).keys()], hear: use({ skip: stray() ? nextPhoto : null, done: stray() ? null : finish }, said => {
      const some = calls(bin).get(said.name) || [], one = some.length === 1 ? some[0] : null;
      if (some.length > 1) return `There are ${some.length} lots of ${some[0].name}. ${some.every(x => x.lot.lotNumber) ? 'Say its lot number, or press it.' : some.every(x => x.lot.year) ? 'Say its year, or press it.' : 'Press the one it is.'}`;
      if (one && one.unit === 'g' && loose()) return `${one.name} is kept in grams, so it takes no count of seeds. Which lot is this?`;
      return one ? switchTo(one) : false;
    }) };
    if (ui.page === 'level') {
      if (ui.heard != null) return { id: `${id}|${ui.heard}`, say: `${num(ui.heard)}${r.unit === 'g' ? ' grams' : ''}. Is that right?`, again: 'Say yes, or how much is left.', hear: use({ yes: () => pressLevel(ui.heard), no: () => hearLevel(null), again: () => hearLevel(null), none: () => pressLevel(0), other: pickLot, done: finish }, said => (said.number == null ? false : hearLevel(said.number))) };
      const holds = f => () => (r.packet.size > 0 ? pressLevel(SL.packetsHold(r.packet, f * r.packet.packs)) : false);
      return { id, say: `How full is ${r.name}${lotAloud(r)}?`, again: r.unit === 'g' ? 'Say full, half, a quarter, or how many grams.' : 'Say full, half, a quarter, or how many seeds.', hear: use({ full: holds(1), most: holds(0.75), half: holds(0.5), bit: holds(0.25), none: () => pressLevel(0), other: pickLot, done: finish }, said => (said.number == null ? false : hearLevel(said.number))) };
    }
    if (ui.page !== 'lot') return null;
    const number = said => (said.number == null ? false : another(said.number)), n = answered() ? shot.said ?? shot.count : null;
    if (n != null) return { id: `${id}|${asked}|${shot.said ?? ''}`, say: shot.said != null ? `${num(n)}. Is that right?` : stray() ? `${num(n)} for ${r.name}${lotAloud(r)}. Does that look right?` : `${num(n)}. Does that look right?`, again: 'Say yes, or how many.', hear: use({ yes, no: () => 'How many, then?', again: stray() ? null : recount, other: pickLot, skip: stray() ? nextPhoto : null, none: () => another(0) }, number) };
    const tip = { id: `${id}|tip`, say: `Tip out ${r.name}${lotAloud(r)}.`, pressed: true, again: 'Say none left, another lot, bin is done, or how many.', hear: use({ none: () => pressLevel(0), other: pickLot, done: finish }, number) };
    if (shot && shot.busy) return { id: `${id}|busy` };
    if (shot && shot.why && !(shot.live && shot.why === 'none')) return stray() ? { id: `${id}|${asked}`, say: `${WHY[shot.why][0]}. How many are there, or shall I skip it?`, hear: use({ skip: ui.queue.length ? nextPhoto : null, yes: ui.queue.length ? nextPhoto : null, other: pickLot }, number) } : { ...tip, id: `${id}|${shot.why}`, say: `${WHY[shot.why][0]}. ${WHY[shot.why][1]}.` };   // the same fault in the next look is not said again
    return tip;
  }

  // ── drawing ──
  /** The video keeps its place in the page while the words round it change: a video taken out and put back stops on a phone. */
  let eyeBox = null;
  /** What a screen reader is told, in a line that stays in the page: one put in with its words already in it is read by none. */
  const tell = h('p.np-sw-tell', { role: 'status' });
  let say = '';
  function put(el, ...nodes) {
    for (const child of [...el.children]) if (child !== tell) child.remove();
    el.prepend(...nodes);
    if (!tell.isConnected) el.append(tell);
  }
  function draw() {
    if (!isOpen()) return;
    const el = page(), at = document.activeElement, name = el.contains(at) ? at.textContent : '';
    el.dataset.wide = String(wide.matches);
    el.dataset.page = wide.matches ? 'desk' : ui.page;
    const scrolls = el.querySelector('.np-sw-wall, .np-sw-body'), down = scrolls ? scrolls.scrollTop : 0;
    say = '';
    if (!live()) {
      shutEye();
      eyeBox = null;
      put(el, ...(wide.matches ? desk() : pages[ui.page]()).filter(Boolean));
    } else {
      const [head, seen, card] = pages[ui.page]();
      if (!eyeBox || !el.contains(eyeBox)) {
        const video = h('video', { playsinline: true, muted: true, 'aria-label': 'What the camera sees' });
        eyeBox = h('div.np-sw-eye', video);
        put(el, head, eyeBox, card);
        openEye(video);
      } else {
        eyeBox.previousElementSibling.replaceWith(head);
        eyeBox.nextElementSibling.replaceWith(card);
      }
      const over = eyeBox.querySelector('.np-sw-view');
      if (over) over.remove();
      if (ui.page === 'new' ? ui.sheets.length : ui.shot && ui.shot.canvas) eyeBox.append(seen);
    }
    const heardAloud = Talk.isOn() ? '' : say;   // Scout says it herself
    if (tell.textContent !== heardAloud) tell.textContent = heardAloud;
    const now = el.querySelector('.np-sw-wall, .np-sw-body');
    if (now && scrolls && now.className === scrolls.className) now.scrollTop = down;
    if (!el.contains(document.activeElement)) {
      const again = name && [...el.querySelectorAll('button:not(:disabled)')].find(b => b.textContent === name);
      (again || el).focus({ preventScroll: true });
    }
    if (Talk.isOn()) Talk.at(turnNow());
  }
  function toWall() {
    Talk.stop();
    ui.page = 'wall';
    ui.lot = '';
    ui.bin = '';
    ui.shot = null;
    ui.pick = false;
    ui.queue = [];
    ui.sheets = [];
    ui.typing = false;
    ui.aside.clear();
    asked++;
    draw();
  }
  function toList() {
    close();
    Count.open();
  }
  function fit() {
    page().style.top = document.body.classList.contains('phone') ? '0' : `${Math.round(document.querySelector('header.np-bar').getBoundingClientRect().bottom)}px`;
  }
  function open() {
    ui = fresh();
    back = document.activeElement;
    page().hidden = false;
    for (const el of Count.behind()) el.inert = true;
    fit();
    read();
    const first = wide.matches && (bins.find(b => toDo(b).length) || bins.find(b => b.lots.length));
    if (first) openBin(first.id);
    else draw();
  }
  function close() {
    if (!isOpen()) return;
    asked++;
    Talk.stop();
    shutEye();
    eyeBox = null;
    dropKept();
    page().hidden = true;
    clear(page());
    for (const el of Count.behind()) el.inert = false;
    const to = back && (back.isConnected ? back : back.id && $(back.id));
    if (to) to.focus({ preventScroll: true });
  }
  function init() {
    App.on('plan', () => {
      if (!isOpen() || busy) return;
      read();
      if (ui.page === 'gone' && ui.bin && binOf(ui.bin) && !toDo(binOf(ui.bin)).length) ui.page = 'done';   // counted on another device meanwhile
      // another device may have taken the bin or the lot in hand away
      if ((ui.bin && !binOf(ui.bin)) || (ui.lot && !lotOf(ui.lot))) toWall();
      else landed();
    });
    App.on('view', close);
    root.LRFDrawer.onPress(close);
    wide.addEventListener('change', () => {
      if (isOpen()) {
        fit();
        toWall();
      }
    });
    root.addEventListener('resize', () => {
      if (isOpen()) fit();
    });
    page().addEventListener('keydown', e => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      e.preventDefault();
      if (ui.page === 'wall' && !ui.bin && !ui.pick) close();
      else toWall();
    });
  }
  root.LRFSeedWall = { init, open, close };
})(window);
