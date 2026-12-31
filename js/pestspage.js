/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Pests (#1551, docs/design/pests-and-diseases/record-1): what was looked at, sprayed, released and covered, what that asks of today, and the season place by
 * place. js/pestlog.js keeps the record and works out every hour and day; this file reads it and draws it, js/pestform.js writes it down, js/pestlookview.js
 * draws what to look for today, and js/pestsay.js says it on Today, the harvest sheet and a bed's card.
 *
 * Orange stands only for a rule that holds now: keep out, or do not pick yet.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, E = root.LRFEngine, P = root.LRFParts, F = root.LRFCore, FC = root.LRFForecast, Log = root.LRFPestLog, Walk = root.LRFWalkLog, Finds = root.LRFWalkFinds, Looks = root.LRFPestLooks;
  const { $, h, s, num, day: said, toast } = root.LRFUI;
  const BEHIND = 75, AHEAD = 53;   // days of the season's chart before and after today: two past rounds of sachets and the next one
  const SIGN = {
    spray: 'M9 11h9l1.5 3v14a2.5 2.5 0 0 1-2.5 2.5H9A2.5 2.5 0 0 1 6.5 28V14ZM10.5 11V6.5h9L23 9.500M17 6.500V11M25.500 5.500h.1M28 9h.1M25.500 12h.1M29 4.500h.1M29 13.500h.1',
    release: 'M16 3.500a2.500 2.500 0 0 1 2.500 2.500c0 2-2.500 2-2.500 4M8.500 10h15l1.500 17a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2ZM12.500 18h.1M17 21h.1M19.500 16.500h.1M14 24h.1M20 25h.1',
    look: 'M14 5a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM20.500 20.500 27.500 27.500',
    cover: 'M4 25a12 12 0 0 1 24 0M2.500 25h27M10.500 25c0-5 2-9.500 5.500-12M21.500 25c0-5-2-9.500-5.500-12'
  };
  const LEVEL = { few: 'a few', many: 'many', all: 'all over', patches: 'patches', widespread: 'most of them' };
  const ui = { kind: 'all' };
  const phone = () => P.onPhone(), here = () => App.state.view === 'pests' && App.state.ready;
  const book = () => App.state.plan?.lrfNext?.waterFeed || {};
  const plural = (n, one, many = `${one}s`) => `${num(n)} ${n === 1 ? one : many}`;
  const low = w => (/^[A-Z][a-z]/.test(w) ? w[0].toLowerCase() + w.slice(1) : w);
  const list = names => (names.length < 3 ? names.join(' and ') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);

  // ── days and hours, as they are said ──
  const whole = words => words.replace(/ /g, '\u00a0');   // a day or an hour is never broken over two lines
  const shortDay = iso => whole(said(E.s2d(iso))), weekDay = iso => E.s2d(iso).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
  function dayWord(iso) {
    const today = App.today();
    return iso === today ? 'today' : iso === Log.plus(today, 1) ? 'tomorrow' : iso === Log.plus(today, -1) ? 'yesterday' : shortDay(iso);
  }
  const hour = ms => whole(new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).toLowerCase());
  const isoOf = ms => E.d2s(new Date(ms));
  /** An hour, with its day where it is not today's. */
  const until = ms => (isoOf(ms) === App.today() ? hour(ms) : `${hour(ms)} ${isoOf(ms) === Log.plus(App.today(), 1) ? 'tomorrow' : `on ${shortDay(isoOf(ms))}`}`);
  function clock(time) {
    const [hh, mm] = String(time).split(':').map(Number);
    return Number.isFinite(hh + mm) ? { at: `${hh % 12 || 12}:${String(mm).padStart(2, '0')}`, half: hh < 12 ? 'am' : 'pm' } : { at: '?', half: '' };
  }
  function span(start, end) {
    const a = clock(start), b = clock(end);
    return `${a.at}${a.half === b.half ? '' : ` ${a.half}`} to ${whole(`${b.at} ${b.half}`)}`;
  }

  // ── places ──
  const gardenOf = id => App.state.engine.plan.gardens.find(g => g.id === id);
  const number = new Intl.Collator('en', { numeric: true }).compare;
  /** A garden's beds as they are numbered: the plan keeps them in the order they were drawn. */
  const bedsOf = id => App.state.engine.plan.beds.filter(b => b.gardenId === id && b.active !== false).sort((a, b) => number(a.bed, b.bed)).map(b => b.id);
  const bedName = id => App.state.engine.bedOf(id)?.bed || '';
  function placeWords(place, short) {
    const name = gardenOf(place.gardenId)?.name || 'A garden no longer on the plan', all = bedsOf(place.gardenId), beds = place.bedIds.filter(bedName), runs = [];
    if (!beds.length || (beds.length === all.length && all.every(id => beds.includes(id)))) return name;
    // beds side by side are said from the first to the last: beds 4 to 10 and 12
    for (const id of beds.sort((a, b) => all.indexOf(a) - all.indexOf(b))) {
      const run = runs.at(-1);
      if (run && all.includes(id) && all.indexOf(id) === all.indexOf(run.at(-1)) + 1) run.push(id);
      else runs.push([id]);
    }
    return `${name}${short ? '' : `, ${beds.length === 1 ? 'bed' : 'beds'}`} ${list(runs.flatMap(run => (run.length < 3 ? run.map(bedName) : `${bedName(run[0])} to ${bedName(run.at(-1))}`)))}`;
  }
  const whereWords = row => list(row.places.map(p => placeWords(p))) || 'A place that can’t be read';
  /** What stands in some beds on a day: the crops' names, the most ground first. */
  function standing(bedIds, iso) {
    const eng = App.state.engine, sum = new Map();
    for (const id of bedIds) for (const r of eng.cropsAt(id, E.s2d(iso))) sum.set(r.planting.cropId, (sum.get(r.planting.cropId) || 0) + (r.area || r.len || 1));
    return [...sum].sort((a, b) => b[1] - a[1]).map(([id]) => ({ id, name: eng.crop(id)?.name || '' })).filter(x => x.name);
  }
  /** The crops of some beds in a few words, each once and without how it is grown. */
  const cropWords = (bedIds, iso, most = 3) => [...new Set(standing(bedIds, iso).map(x => x.name.replace(/ \([^)]*\)/g, '')))].slice(0, most).map((x, i) => (i ? low(x) : x)).join(', ');
  /** A place as the lists of products and problems need it. */
  function kindOf(gardenId, iso) {
    const eng = App.state.engine, beds = bedsOf(gardenId), here = F.occupants(eng, beds, iso, {}), names = standing(beds, iso), keys = new Set(here.map(o => o.crop));
    const flower = id => FC.groupOf(eng.crop(id), '', (App.state.plan.lrfNext || {}).groups) === 'flower';
    return { covered: F.houseIds(eng).includes(gardenId), food: !names.length || !names.every(x => flower(x.id)), only: keys.size === 1 ? [...keys][0] : null, here };
  }
  /** What can be found in a garden, by what stands there: the farm walk's own problems, words and pictures. */
  function problemsAt(gardenId, iso) {
    const crops = new Map();
    for (const o of kindOf(gardenId, iso).here) {
      const key = o.crop || o.cropId, had = crops.get(key) || { key, tomato: o.crop === 'tomato', occupants: [] };
      had.occupants.push(o);
      crops.set(key, had);
    }
    const all = crops.size ? [...crops.values()] : [{ key: '', tomato: false, occupants: [{ weight: 1 }] }], got = Finds.catalogOf({ house: { crops: all } });
    const rows = ['pests', 'leaves', 'fruit', 'stems'].flatMap(id => [...got.groups[id].pics, ...got.groups[id].more]);
    const twice = x => x.kind !== got.kind && rows.some(y => y.code === x.code && y.kind === got.kind);   // one row a problem: the sign of the crop that holds the most ground
    return rows.filter(x => !twice(x)).map(x => ({ code: x.code, name: Finds.nameOf(x.code, got), words: x.words, pic: x.pic === null ? '' : picOf(x.code, x.pic), say: Finds.sayOf(x.code, got, x.kind) }));
  }
  const picOf = (code, pic) => (name => (name ? Finds.findPic(name) : ''))(pic || Finds.PICS[code] || Looks.PICS[code]);
  const problemName = code => (F.PROBLEMS[code] ? Finds.nameOf(code) : code);

  // ── the record ──
  /** Everything written down, the finds of the farm walk among them, the newest first. A walk's find is the walk's to change. */
  function everything() {
    const mine = Log.entries(book()), walked = [];
    for (const w of Walk.walks(book())) for (const [id, row] of Object.entries(w.problems || {})) {
      if (!row || !row.code || row.code === 'unknown') continue;
      const beds = [...new Set(Walk.placesOf(row).map(x => x.bedId))];
      walked.push({ id: `walk:${w.gardenId}:${w.date}:${id}`, kind: 'look', walk: true, day: w.date, at: row.at || '', code: row.code, level: row.severity, photos: row.photos || [], places: [{ gardenId: w.gardenId, bedIds: beds }] });
    }
    return [...mine, ...walked].sort((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : String(b.at).localeCompare(String(a.at))));
  }
  /** What the pages show of it. */
  const record = () => everything().filter(kept);
  /** A garden of a part of the farm that is left out is not named: what was written down there is kept, and comes back with it. */
  const named = id => !gardenOf(id) || App.shows().garden(gardenOf(id));
  const kept = row => !row.places.length || row.places.some(x => named(x.gardenId));
  const grows = (gardenId, bedIds, iso) => (bedIds.length ? bedIds : bedsOf(gardenId)).some(id => App.state.engine.cropsAt(id, E.s2d(iso)).length > 0);
  /** What stands now. A keep out or a wait to pick that still runs is told whatever part of the farm is left out: a switch makes no bed safe. { now, today, out, next, looks, sprays } from js/pestlog.js, and which spray holds which picking. */
  function read(now = Date.now()) {
    const today = App.today(), b = book(), sprays = Log.entries(b).filter(x => x.kind === 'spray');
    return { now, today, out: Log.keepOut(b, now), next: Log.nextReleases(b, grows, bedsOf).filter(x => named(x.gardenId)), looks: Log.looksAgain(b, bedsOf).filter(kept), waits: sprays.map(row => ({ row, ...waitOf(row, now) })).filter(x => x.holds) };
  }
  /** What one spray says of picking where it was: { from, unknown, holds }, read through the rules as for a bed. */
  function waitOf(row, now) {
    const alone = { pests: { log: { [row.id]: row } } }, at = row.places[0], got = at && Log.picking(alone, at.gardenId, at.bedIds[0], now);
    return { from: got?.from || null, unknown: !!got?.unknown, holds: !!got && (!!got.from || got.unknown) };
  }
  const unread = 'Its label was never entered';
  /** What an entry says at the right: { words, tone }. */
  function stateOf(row, m) {
    if (row.kind === 'spray') {
      const out = m.out.find(x => x.id === row.id), wait = m.waits.find(x => x.row.id === row.id);
      if (out && out.until !== null) return { words: `Keep out until ${until(out.until)}`, tone: 'hot' };
      if (out || wait?.unknown) return { words: 'Enter its label', tone: 'hot' };
      return wait ? { words: `Pick from ${dayWord(wait.from)}`, tone: 'hot' } : null;
    }
    if (row.kind === 'release') {
      const next = m.next.find(x => x.id === row.id);
      return next ? { words: `${next.due < m.today ? 'Ended' : 'Until'} ${dayWord(next.due)}`, tone: 'soft' } : null;
    }
    return m.looks.some(x => x.id === row.id) ? { words: `Look again ${dayWord(row.again)}`, tone: '' } : null;
  }
  const amount = x => (x ? `${num(x.n, 2)} ${x.unit}` : '');
  function linesOf(row) {
    if (row.kind === 'spray') return { name: row.name, note: [whereWords(row), row.why && `for ${low(problemName(row.why))}`].filter(Boolean).join(', '), more: [amount(row.mixed), row.start && span(row.start, row.end)].filter(Boolean).join(', ') };
    if (row.kind === 'release') return { name: row.name, note: [whereWords(row), row.count ? plural(row.count, row.form === 'sachets' ? 'sachet' : 'loose', row.form) : row.form].join(', '), more: row.came ? (row.came === 'alive' ? 'Alive when they came' : 'Weak when they came') : '' };
    if (row.kind === 'cover') return { name: 'Covered', note: [whereWords(row), row.why && `against ${low(problemName(row.why))}`].filter(Boolean).join(', '), more: '' };
    if (row.none) return { name: row.code ? `No ${low(problemName(row.code))}` : 'Nothing there', note: whereWords(row), more: '' };
    const n = (row.photos || []).length;
    return { name: [problemName(row.code), LEVEL[row.level]].filter(Boolean).join(', '), note: [whereWords(row), row.end && `${row.end === 'middle' ? 'in the middle' : `${row.end} end`}`].filter(Boolean).join(', '), more: [row.walk && 'On the farm walk', n && plural(n, 'photo')].filter(Boolean).join(', ') };
  }

  // ── the parts ──
  const draw_ = kind => s('svg', { viewBox: '0 0 32 32', 'aria-hidden': 'true', fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, s('path', { d: SIGN[kind] }));
  const pic = (kind, src) => h('span.np-pest-pic', { dataset: { kind } }, src ? h('img', { src, alt: '' }) : draw_(kind === 'none' ? 'look' : kind));
  function picFor(row) {
    if (row.kind !== 'look') return pic(row.kind);
    if (row.none) return pic('none');
    const own = (row.photos || []).map(id => root.LRFThumbs.get(id)).find(Boolean);
    return pic('look', own || picOf(row.code));
  }
  const line = (picture, name, note, right) => h('div.np-pest-row', picture, h('p', h('b', name), [note].flat().map(words => h('small', words))), right);
  const state = x => (x ? h('em', { dataset: { tone: x.tone } }, x.words) : null);
  const card = (title, body, right) => h('section.np-card', { 'aria-label': title }, h('header', h('h3', title), right || null), body);

  /** The one card in orange: who may not go in, and until when. keys: false leaves out Enter Its Label, where its window can't open. */
  function keepOut(m = read(), { keys = true } = {}) {
    return m.out.map(x => {
      const { ended } = Log.hours(x.row), when = x.row.day === m.today ? (ended > new Date(m.now).setHours(12, 0, 0, 0) ? 'sprayed this afternoon' : 'sprayed this morning') : `sprayed ${dayWord(x.row.day)}`;
      const done = x.until === null ? 0 : Math.max(0, Math.min(1, (m.now - ended) / (x.until - ended)));
      return h('section.np-pest-out', { dataset: { hook: 'pest-out', id: x.id } }, h('span', `${whereWords(x.row)}, ${when}`), h('b', x.until === null ? 'Keep Out Until Its Label Is Read' : `Keep Out Until ${until(x.until)}`),
        x.until === null ? (App.crew || !keys ? null : P.key('Enter Its Label', () => root.LRFPestForm.edit(x.id), { look: 'white', hook: 'pest-label' })) : h('i', { style: { '--at': `${Math.round(done * 100)}%` } }));
    });
  }
  const save = (next, label) => {
    if (App.saveWaterFeed(next, label)) toast(label, { label: 'Undo', run: App.undo });
  };
  const beneficial = x => (/^[A-Z]{2}/.test(x.name) ? x.name : low(x.name));
  /** The next one of a release is hung: written down as the last was, today. */
  function hung(x) {
    const was = Log.entries(book()).find(row => row.id === x.id);
    const { ordered: _, note: _n, came: _c, find: _f, by: _b, ...same } = was;
    save(Log.save(book(), { ...same, id: App.uid(), day: App.today(), places: [{ gardenId: x.gardenId, bedIds: x.bedIds }], at: new Date().toISOString() }), `${x.name} hung in ${placeWords(x)}`);
  }
  function orderedAll(rows) {
    let next = book();
    for (const x of new Map(rows.map(r => [r.id, r])).values()) next = Log.order(next, x.id, App.today(), new Date().toISOString());
    save(next, `Ordered for ${shortDay(rows[0].due)}`);
  }
  /** What today asks for: hang what is due, order what comes next, look again. { hang, order, look } */
  function dueNow(m = read()) {
    const order = new Map();
    for (const x of m.next) if (x.due > m.today && x.orderBy <= m.today && !x.ordered) order.set(x.due, [...(order.get(x.due) || []), x]);
    return { hang: m.next.filter(x => x.due <= m.today), order: [...order.values()], look: m.looks.filter(x => x.again <= m.today) };
  }
  const many = x => (x.count ? `, ${plural(x.count, x.form === 'sachets' ? 'sachet' : 'loose', x.form)}` : '');
  /** When a house or a field can be gone into for a job there: ". After 1:25 pm", or nothing where nobody is kept out. */
  function heldWords(m, places) {
    const outs = m.out.filter(o => places.some(p => o.row.places.some(q => q.gardenId === p.gardenId)));   // several sprays: the one that ends last, or never yet
    return !outs.length ? '' : outs.some(o => o.until === null) ? '. After its label is read' : `. After ${until(Math.max(...outs.map(o => o.until)))}`;
  }
  function dueLines(m) {
    const due = dueNow(m), held = places => heldWords(m, places), key = P.key('Set', () => root.LRFFarmPlace.open(key), { hook: 'pest-place' });
    return [
      root.LRFPestLookView.needsPlace() ? line(pic('none'), 'Say where the farm is', 'The dates of insects need it', key) : [],
      root.LRFPestLookView.covers(m).map(x => line(x.pic, x.name, [x.note, x.where, x.skip].filter(Boolean), P.key('Covered', x.done, { hook: 'pest-covered' }))),
      due.hang.map(x => line(pic('release'), `${x.form === 'sachets' ? 'Hang' : 'Release'} ${beneficial(x)}`, `${placeWords(x)}${many(x)}${x.due < m.today ? `. Due ${dayWord(x.due)}` : ''}${held([x])}`, P.key(x.form === 'sachets' ? 'Hung' : 'Released', () => hung(x), { hook: 'pest-hung' }))),
      due.order.map(rows => line(pic('release'), `Order for ${shortDay(rows[0].due)}`, list(rows.map((x, i) => `${i ? beneficial(x) : x.name} for ${placeWords(x)}`)), P.key('Ordered', () => orderedAll(rows), { hook: 'pest-ordered' }))),
      due.look.map(row => line(picFor(row), 'Look again', `${problemName(row.code)}, ${whereWords(row)}${held(row.places)}`, P.key('Look', () => root.LRFPestForm.look(row), { hook: 'pest-again' })))
    ].flat();
  }
  const writeKey = () => P.key('Write Down', () => root.LRFPestForm.open(), { icon: 'plus', look: 'go', hook: 'pest-write' });
  const open = row => (row.walk ? null : () => root.LRFPestForm.edit(row.id));
  const empty = () => h('div.np-pest-empty', { dataset: { hook: 'pest-empty' } }, h('p', 'Nothing is written down yet. Look at a bed, and write down what you saw, or that nothing was there.'), P.key('Write Down', () => root.LRFPestForm.open(), { icon: 'plus' }));
  /** Nothing written down yet: a photo to answer is the way to begin, and without one the page says how. */
  const begin = looks => (looks.querySelector('.np-pest-sign') ? null : empty());

  // ── a phone ──
  function phonePage(m, rows) {
    const looks = root.LRFPestLookView.looks(m), due = dueLines(m), days = new Map();
    for (const row of rows) days.set(row.day, [...(days.get(row.day) || []), row]);
    const name = iso => (iso === m.today ? 'Today' : iso === Log.plus(m.today, -1) ? 'Yesterday' : E.s2d(iso).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' }));
    return [P.phoneHead('Pests', { keys: writeKey() }), keepOut(m), due.length ? card('Do Today', due) : null, looks, root.LRFPestLookView.alone(),
      rows.length ? card('What Was Done', [...days].map(([iso, all]) => [h('h4.np-pest-day', name(iso)), all.map(row => {
        const said = linesOf(row), press = open(row), body = line(picFor(row), said.name, said.note, state(stateOf(row, m)));
        return press ? h('button.np-pest-press', { type: 'button', dataset: { hook: 'pest-entry', id: row.id }, onclick: press }, body) : body;
      })])) : begin(looks)];
  }

  // ── a computer ──
  function title(m) {
    const x = m.next[0];
    if (!x) return 'This Season';
    const whose = `${gardenOf(x.gardenId)?.name || 'The farm'}’s ${x.form === 'sachets' ? 'Sachets' : x.name}`;
    return x.due < m.today ? `${whose} Ended ${shortDay(x.due)}` : `${whose} End ${x.due === m.today ? 'Today' : x.due === Log.plus(m.today, 1) ? 'Tomorrow' : shortDay(x.due)}`;
  }
  /** The season, a lane a place: each round of sachets as long as it works, and what was sprayed or found on its day. */
  function season(m, rows) {
    const from = Log.plus(m.today, -BEHIND).slice(0, 8) + '01', to = Log.plus(m.today, AHEAD), days = E.dayDiff(E.s2d(to), E.s2d(from)), at = iso => E.dayDiff(E.s2d(iso), E.s2d(from)) / days * 100;
    const inside = iso => iso >= from && iso <= to, places = new Map();
    for (const row of rows) if (row.kind !== 'cover') for (const p of row.places) if (gardenOf(p.gardenId)) places.set(p.gardenId, [...(places.get(p.gardenId) || []), { row, p }]);
    const bar = (a, b, words, look) => {
      const l = Math.max(0, at(a)), r = Math.min(100, at(b));
      return r > l ? h('u', { style: { left: `${l + 0.2}%`, width: `${r - l - 0.4}%` }, dataset: { look }, title: words }, words) : null;
    };
    const lane = ([gardenId, all]) => {
      const rounds = all.filter(x => x.row.kind === 'release' && x.row.weeks).reverse(), first = new Set(), bars = [], beds = bedsOf(gardenId);
      for (const { row } of rounds) {
        const later = rounds.find(x => x.row.day > row.day && x.row.product === row.product && x.row.form === row.form), end = Log.plus(row.day, row.weeks * 7), stop = later && later.row.day < end ? later.row.day : end;
        bars.push(bar(row.day, stop, first.has(row.product) ? '' : row.name, later || stop < m.today ? '' : 'now'));
        first.add(row.product);
      }
      for (const x of m.next.filter(x => x.gardenId === gardenId)) bars.push(bar(x.due < m.today ? m.today : x.due, Log.plus(x.due, 28), x.due <= m.today ? 'Today' : shortDay(x.due), 'next'));
      const dots = all.filter(x => (x.row.kind !== 'release' || !x.row.weeks) && inside(x.row.day)).map(({ row }) => {
        const kind = row.none ? 'none' : row.kind, said = linesOf(row), src = kind === 'look' ? picOf(row.code) : '';
        return h('s', { dataset: { k: kind }, style: { left: `${at(row.day)}%` }, title: `${shortDay(row.day)}: ${said.name}, ${said.note}` }, kind === 'none' ? null : src ? h('img', { src, alt: '' }) : draw_(row.kind));
      });
      return [h('b', gardenOf(gardenId).name, h('small', cropWords(beds, m.today))), h('div.np-pest-lane', { dataset: { hook: 'pest-lane', garden: gardenId } }, h('div.np-pest-line', { style: { left: `${at(m.today)}%` } }), bars, dots)];
    };
    const months = [];
    for (let iso = from; iso <= to; iso = E.d2s(new Date(+iso.slice(0, 4), +iso.slice(5, 7), 1))) {
      const x = at(iso.slice(0, 8) + '15');
      if (x < 97 && Math.abs(x - at(m.today)) > 4) months.push(h('span', { style: { left: `${x}%` } }, E.s2d(iso).toLocaleDateString('en-US', { month: 'long' })));
    }
    const shown = [...places].filter(([, all]) => all.some(x => inside(x.row.day) || m.next.some(n => n.id === x.row.id))).sort(([a], [b]) => orderOf(a) - orderOf(b));
    if (!shown.length) return null;
    return card(title(m), h('div.np-pest-year', shown.map(lane), h('div.np-pest-months', months, h('b', { style: { left: `${at(m.today)}%` } }, 'Today'))),
      h('div.np-pest-key', h('span', h('u'), 'Sachets at work'), h('span', h('s', { dataset: { k: 'spray' } }), 'Sprayed'), h('span', h('img', { src: Finds.findPic('t-mold'), alt: '' }), 'Found'), h('span', h('s', { dataset: { k: 'none' } }), 'Nothing there')));
  }
  /** Houses first, then the fields, each as the farm has them. */
  function orderOf(id) {
    const all = App.state.engine.plan.gardens;
    return (F.houseIds(App.state.engine).includes(id) ? 0 : 1000) + all.findIndex(g => g.id === id);
  }
  function table(m, rows) {
    const shown = rows.filter(row => ui.kind === 'all' || row.kind === ui.kind), dayOf = iso => (iso === m.today ? 'Today' : shortDay(iso));
    return card('What Was Done', shown.length ? h('table.np-pest-table', h('tbody', shown.map((row, i) => {
      const said = linesOf(row), st = stateOf(row, m), press = open(row);
      return h(press ? 'tr.np-pest-open' : 'tr', { dataset: { id: row.id, hook: press ? 'pest-entry' : 'pest-walked' }, onclick: press }, h('td', i && shown[i - 1].day === row.day ? '' : dayOf(row.day)), h('td', picFor(row)), h('td', press ? h('button', { type: 'button' }, said.name) : h('b', said.name)), h('td', said.note), h('td', said.more), h('td', state(st)));
    }))) : h('p.np-pest-none', 'None written down.'), P.segment('What was done', [['all', 'All'], ['look', 'Looked'], ['spray', 'Sprayed'], ['release', 'Released']], ui.kind, kind => {
      ui.kind = kind;
      draw();
    }));
  }
  function waits(m) {
    const rows = m.waits.map(x => {
      const beds = x.row.places.flatMap(p => (p.bedIds.length ? p.bedIds : bedsOf(p.gardenId))), crops = cropWords(beds, m.today, 2), days = x.row.phi;
      return line(pic('spray'), [crops, whereWords(x.row)].filter(Boolean).join(', '), x.unknown && !x.from ? `${x.row.name}. ${unread}` : `${x.row.name}, ${plural(days, 'day')}`, h('em', { dataset: { tone: 'hot' } }, x.from ? `From ${dayWord(x.from)}` : 'Not yet'));
    });
    return rows.length ? card('Wait To Pick', rows) : null;
  }
  function widePage(m, rows) {
    const looks = root.LRFPestLookView.looks(m), due = dueLines(m), side = [keepOut(m), due.length ? card('Do Today', due) : null, waits(m), root.LRFPestLookView.alone()].flat().filter(Boolean);
    return [P.head('Pests', { keys: [everything().length ? P.key('Print The Record', () => print(), { look: 'white', icon: 'print', hook: 'pest-print' }) : null, writeKey()] }),
      h('div.np-pest-cols12', { 'data-one': !side.length }, h('div.np-pest-side', looks, rows.length ? [season(m, rows), table(m, rows)] : begin(looks)), side.length ? h('div.np-pest-side', side) : null)];
  }

  // ── on paper ──
  /** The record of the year, the oldest day first: for each spray what an inspector asks for, for the rest what was seen and let go. An inspector
   * asks for every spray, so what lies in a part that is left out is printed too. */
  function print() {
    const Paper = root.LRFPaper, year = App.today().slice(0, 4), all = everything().filter(row => row.day.slice(0, 4) === year).reverse();
    const label = row => (row.kind !== 'spray' ? '' : [row.epa && `EPA ${row.epa}`, row.used && `${amount(row.used)} used`, row.rei == null ? 'hours to keep out not entered' : `keep out ${plural(row.rei, 'hour')}`, row.phi == null ? 'days to picking not entered' : row.phi ? `${plural(row.phi, 'day')} to picking` : 'no wait to pick'].filter(Boolean).join(', '));
    const head = () => h('p.np-pr-pest.np-pr-cols', ['Day', 'What', 'Where, and what for', 'How much, and when', 'By'].map(w => h('span', w)));
    Paper.print(host => {
      const paper = new Paper.Paper(host, { hook: 'pest-sheet', form: 'record', name: 'Looked, sprayed and released', title: () => `Pests, ${year}` });
      paper.page(App.today());
      paper.body.append(head());
      paper.lines(all.map(row => {
        const said = linesOf(row);
        return h('p.np-pr-pest', h('span', shortDay(row.day)), h('span', h('b', said.name), label(row) ? h('small', label(row)) : null), h('span', said.note, row.note ? h('small', row.note) : null), h('span', said.more), h('span', [row.by, row.how].filter(Boolean).join(', ')));
      }), { under: () => [head()] });
      return paper.end();
    });
  }

  // ── the page ──
  function draw() {
    if (!here()) return;
    root.LRFPestLookView.askHeat();
    const host = $('pestsWrap'), keys = () => [...host.querySelectorAll('button')], at = keys().indexOf(document.activeElement), words = at < 0 ? '' : keys()[at].textContent;
    const top = host.scrollTop, m = read(), rows = record();
    host.replaceChildren(...(phone() ? phonePage(m, rows) : widePage(m, rows)).flat(3).filter(Boolean));
    host.scrollTop = top;
    if (at >= 0 && keys()[at]?.textContent === words) keys()[at].focus({ preventScroll: true });   // drawn again each minute, it keeps the key the grower is on
  }
  /** The page stands where the houses' or the water's does, and a farm can put it away (js/features.js). */
  const shown = () => (App.feature('climate') || App.feature('water')) && App.feature('pests');
  function init() {
    const tab = document.querySelector('[data-view-btn="pests"]');
    const allow = () => {
      const pages = document.querySelector(`.np-words [data-word="${root.LRFWaterView.wordsNow()[0]}"] .np-pages`);
      if (!pages.contains(tab)) pages.append(tab);   // under Houses, and under Field on a farm that has none or leaves them out
      tab.hidden = !shown();
      if (tab.hidden && App.state.view === 'pests') App.setView(phone() ? 'sow' : 'map');
    };
    for (const what of ['plan', 'sync', 'window']) App.on(what, allow);
    for (const what of ['view', 'plan', 'phone']) App.on(what, draw);
    root.setInterval(() => document.hidden || draw(), 60000);   // an hour to stay out runs down while the page is open
    document.addEventListener('visibilitychange', () => document.hidden || draw());
    allow();
  }
  root.LRFPestsPage = { init, draw, read, dueNow, heldWords, keepOut, pic, picOf, picFor, problemName, problemsAt, kindOf, placeWords, whereWords, beneficial, bedsOf, cropWords, standing, shortDay, weekDay, dayWord, until, hour, orderOf, list, low, hung, orderedAll, record, shown, named };
})(window);
