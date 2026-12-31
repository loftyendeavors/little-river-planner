/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Outdoors (#1759, DESIGN.md "Outdoors"): one job at a time over the whole phone, to be read in bright sun and pressed with a wet or gloved hand.
 * What to pick is the harvest sheet's (js/harvestpage.js, toPick), and the jobs are Today's that one press finishes (js/sowview.js, desk.on, and
 * js/pestspage.js). Both are recorded and taken back by the functions those pages use, so this file only shows them and says what became of a press.
 *
 *   LRFOutdoors.wayIn(view)   the key that opens it, on Today ('sow') and Harvest ('pick'); null where it has nothing to show
 *   LRFOutdoors.open(tab), close(), on()
 *
 * It lies over the page without being a window: changes from other devices are taken in only while no window is open (js/appsave.js, idle), and this
 * can stay open all morning. js/back.js closes it for the browser's Back.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, E = root.LRFEngine, F = root.LRFForecast, P = root.LRFParts, H = root.LRFHarvestDay, Sheet = root.LRFHarvestPage;
  const { h, add, num, toast, answerHere, own, named, units } = root.LRFUI, Desk = () => root.LRFSowView.desk;
  const SAYS = 900;     // milliseconds the pressed key says that it is saved, in which no press counts: a wet glove presses twice
  const DEAF = 500;     // milliseconds in which a page that has just come up doesn't hear a press: it may be the second of one meant for the page before
  const LIT = 120000;   // how long the screen is kept on after the last press, in milliseconds
  const KEY = 'lrf-next:outdoors';
  const ui = { on: false, tab: 'pick', at: '', page: 'one', typed: '', why: '', last: null, still: false, later: [] };   // at: the key of the job in hand. last: what the last press recorded, { tab, key, name, stands(), back() }. later: keys put last for this visit
  let layer = null, calm = 0, sets = null, day = '', said = null, shut = [], drawnAs = '';

  // ── what this phone keeps of it: open or not, and when each press was made, so that a page the phone has dropped comes back as it was ──
  function note(change) {
    let got = null;
    try {
      got = JSON.parse(root.localStorage.getItem(KEY));
      if (change) root.localStorage.setItem(KEY, JSON.stringify(got = { presses: [], ...(got && got.day === App.today() ? got : { day: App.today() }), ...change }));
    } catch (_) { /* a browser that keeps nothing: it ends with the page */ }
    return got && got.day === App.today() ? got : { on: false, presses: [] };
  }
  /** How many of today's presses the cloud doesn't have yet. */
  function kept() {
    const at = App.sync?.()?.info?.().savedAt || '';
    return note().presses.filter(x => x > at).length;
  }

  // ── what there is to do ──
  const upper = words => words && words[0].toUpperCase() + words.slice(1);
  const lower = words => words && words[0].toLowerCase() + words.slice(1);
  const isOpen = t => t.state === 'open' || t.state === 'part';
  const inBeds = (kind, numbers) => (kind && numbers ? `${kind.toLowerCase()}${/\D/.test(numbers) && / /.test(numbers) ? 's' : ''} ${numbers}` : numbers);
  const unitOf = (x, n) => F.unitWord(n, x.unit, x.group) || 'each';
  function pickOf(x) {
    const beds = inBeds(x.kind, H.numbers(x.plantings.map(p => p.bed))), n = x.done ? x.have : x.need;
    return { key: x.key, x, name: x.name, garden: x.stop.name || 'In no garden', beds, n, unit: unitOf(x, n), sure: !!x.ask, done: x.done, held: x.held, brief: x.waits && x.waits.all ? x.waits.brief : x.held ? 'Can’t be picked yet' : '',
      hot: x.held || (x.waits ? `Sprayed. ${x.waits.words}.` : ''), note: !x.done && x.have > 0 ? `${num(x.have, 3)} of ${num(x.total, 3)} ${unitOf(x, x.total)} picked` : '' };
  }
  /** A job of a planting, one that a press on its line on Today records without a question. A late one is asked its day there, seed that is short its amount, and a sowing in trays its packet. */
  const isPlain = (t, stock) => {
    const direct = t.id === 'direct', seed = direct ? Desk().seed(t, stock) : null;
    return (!t.sow || (direct && !!t.line.variety && !(seed && seed.have + 1e-9 < seed.need))) && !Desk().waits(t) && !Desk().says(t).flag;
  };
  function jobOf(t) {
    const L = root.LRFToday, eng = App.state.engine, beds = [...new Map(Desk().members(t).map(m => [m.r.b.id, m.r.b])).values()], gardens = new Set(beds.map(b => b.gardenId)), garden = t.half === 'nursery' ? null : eng.gardenOf(beds[0]);
    const one = garden && gardens.size === 1, kind = eng.isTower(beds[0]) ? 'Tower' : eng.isSoilBed(beds[0]) ? 'Bed' : '', [n, unit] = L.amountOf(t), out = root.LRFPestSay.keepOut(beds, App.today());
    const how = Desk().handling(t).filter(Boolean).join(', ').replace(/(\d)–(\d)/g, '$1 to $2').replace(/ · /g, ', '), crop = t.line.variety && t.id !== 'out' ? root.LRFTrays.short(t.line.crop.name) : '';
    return { key: `task:${t.key}`, name: L.nameOf(t), variety: t.line.variety ? t.line.name : '', garden: t.half === 'nursery' ? 'Nursery' : one ? garden.name : 'Several gardens', id: one ? garden.id : '', beds: one ? inBeds(kind, H.numbers(beds)) : L.placeOf(t), n, unit, done: !isOpen(t), hot: out && `${upper(out)}.`, note: [crop, ...how.split(', ')].filter(x => x && x !== `${n} ${unit}`).join(', '),
      run: () => Desk().record([t.key], { date: App.today() }), back: () => Desk().takeBack([t.key]) };
  }
  const farmJob = t => ({ key: `farm:${t.id}`, name: t.text, garden: t.place || 'The farm', id: t.gardenId || '', beds: '', n: '', unit: '', done: !!t.done, hot: keepOutOf(t.gardenId), note: t.late ? `${num(t.late)} ${t.late === 1 ? 'day' : 'days'} late` : '', run: () => Desk().tickFarm(t), back: () => Desk().tickFarm(t) });
  const keepOutOf = garden => {
    const out = garden && root.LRFPestSay.keepOut(App.state.engine.plan.beds.filter(b => b.gardenId === garden), App.today());
    return out ? `${upper(out)}.` : '';
  };
  /** Only what is hung is recorded by one press: looking again asks what was found, and an order is written indoors. */
  const pestJob = x => ({ key: x.id, name: x.name, garden: x.place, id: x.gardens[0] || '', beds: '', n: x.amount[0] ? num(x.amount[0]) : '', unit: x.amount[1] || '', done: false, hot: '', note: x.warn || '', run: x.done });
  const hung = new Map();   // hung on this visit: they are no longer on Today's list, and count here as done
  function jobs() {
    const now = App.today(), { late, own, done, house } = Desk().on(now), stock = App.stockNow(), walk = root.LRFPlanShape.harvestOrder(App.state.plan), at = j => (walk.includes(j.id) ? walk.indexOf(j.id) : walk.length + (j.id ? 0 : 1));
    const plain = own.filter(t => isPlain(t, stock)), did = done.filter(t => t.state !== 'skipped' && (!t.sow || t.id === 'direct')), farm = house.filter(t => !t.opens), pests = root.LRFPestSay.due().filter(x => /^pest:(?!look:|order:)/.test(x.id));
    const all = [...plain, ...did].map(jobOf).concat(farm.map(farmJob), pests.map(pestJob), [...hung.values()].filter(j => !pests.some(x => x.id === j.key)));
    return { list: all.sort((p, q) => at(p) - at(q) || p.garden.localeCompare(q.garden)), more: late.length + own.length - plain.length + house.filter(t => t.opens && !t.done).length };
  }
  function read() {
    const got = Sheet.toPick(), work = jobs();
    day = App.today();
    sets = { pick: got ? got.lines.map(pickOf) : [], job: work.list, more: work.more, unread: !!got && got.unread };
    return sets;
  }
  const canDo = j => !j.done && !j.held, set = () => sets[ui.tab], now = () => set().find(j => j.key === ui.at);
  const open = tab => sets[tab].filter(canDo), counted = () => set().filter(j => j.done || canDo(j));
  /** The jobs in the order they come: as the gardens are walked, and after them what was put last. */
  const inTurn = () => set().slice().sort((a, b) => ui.later.indexOf(a.key) - ui.later.indexOf(b.key));
  /** The one after a job, or '' where nothing is left. */
  function after(key) {
    const all = inTurn(), i = all.findIndex(j => j.key === key), next = [...all.slice(i + 1), ...all.slice(0, Math.max(0, i))].find(canDo);
    return next ? next.key : '';
  }

  // ── what a press does ──
  /** Run what records, and hold on to what it says of itself: here the key says it was saved, and the page why it was not. */
  function run(what) {
    said = [];
    try {
      return { done: what(), words: said.join(' ') };
    } finally {
      said = null;
    }
  }
  /** The day is over: nothing more is recorded on it, and the page it was opened from says what the new one holds. */
  function overnight() {
    if (App.today() === day) return false;
    close();
    toast(`It is ${E.s2d(App.today()).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })} now. Nothing was recorded by that press.`);
    return true;
  }
  function refused(why) {
    ui.why = why || 'It could not be saved.';
    ui.page = 'one';
    draw(true);
  }
  /** The key says it in its place, and then `then` shows what comes next. */
  function says(key, words, then) {
    ui.still = true;
    ui.why = '';
    key.className = 'np-out-slab np-out-said';
    key.replaceChildren(P.icon('tick'), words);
    read();
    layer.querySelector('.np-out-gone i').style.width = gone();
    const tally = layer.querySelector('.np-out-tally');
    if (tally) tally.textContent = told();
    setTimeout(() => {
      ui.still = false;
      if (!ui.on) return;
      read();
      then();
      draw(true);
    }, SAYS);
  }
  const press = () => note({ presses: [...note().presses, new Date().toISOString()] }), unpress = () => note({ presses: note().presses.slice(0, -1) });
  function goOn(key) {
    ui.at = after(key);
    ui.page = ui.at ? 'one' : 'end';
    ui.typed = '';
  }
  function save(n, key) {
    if (ui.still || overnight()) return;
    read();
    const j = now();
    if (!canDo(j || { done: true })) return refused(j && j.held ? j.held : 'It is picked already.');
    const { done, words } = run(() => Sheet.write(j.x, n));
    if (!done) return refused(words);
    press();
    ui.last = { tab: 'pick', key: j.key, name: j.name, stands: () => Sheet.stands(done.ids), back: () => Sheet.unwrite(done.ids) };
    says(key, 'Saved', () => {
      const left = now();
      if (left && j.sure && canDo(left)) ui.page = 'short';   // the typed amount is kept, for the way back to it
      else goOn(j.key);
    });
  }
  /** Leave a crop at what was picked. undone: what Undo takes back, where that is not the picking itself. */
  function leave(key, undone) {
    if (ui.still || overnight()) return;
    const { x, name } = now(), { id } = x.latest, { done, words } = run(() => App.leaveHarvest(id, true));
    if (!done) return refused(words);
    if (undone) {
      press();
      ui.last = { tab: 'pick', key: x.key, name, stands: () => App.harvestEntries().some(e => e.id === id && e.left), back: () => App.leaveHarvest(id, false) };
    }
    says(key, 'Saved', () => goOn(x.key));
  }
  function finish(key) {
    if (ui.still || overnight()) return;
    read();
    const j = now();
    if (!j || j.done) return refused('It is done already.');
    const { words } = run(j.run), step = App.state.undo.at(-1), is = () => jobs().list.find(x => x.key === j.key), left = is();
    if (left && !left.done) return refused(words);
    if (!j.back) hung.set(j.key, { ...j, done: true });
    press();
    ui.last = { tab: 'job', key: j.key, name: '', stands: () => (j.back ? !!is()?.done : App.state.undo.at(-1) === step), back: () => {
      if (j.back) {
        is().back();
        return !is()?.done;
      }
      hung.delete(j.key);
      return App.undo({ forStep: step, quiet: true });
    } };
    says(key, 'Done', () => goOn(j.key));
  }
  function undo() {
    const { last } = ui;
    if (!last || ui.still || overnight()) return;
    ui.last = null;
    const { done, words } = run(last.back);
    if (done) unpress();
    else ui.why = words || 'It could not be taken back.';
    Object.assign(ui, { tab: last.tab, at: last.key, page: 'one', typed: '' });
    read();
    draw(true);
  }
  function later() {
    if (ui.still) return;
    const { at } = ui, next = after(at);
    ui.later = [...ui.later.filter(k => k !== at), at];
    Object.assign(ui, { at: next || at, why: '' });
    draw(true);
  }
  function show(page, more) {
    if (ui.still) return;
    Object.assign(ui, { page, why: '' }, more);
    draw(true);
  }

  // ── the pages ──
  const gone = () => `${100 * counted().filter(j => j.done).length / Math.max(1, counted().length)}%`;
  const told = () => `${ui.tab === 'pick' ? 'Picked' : 'Done'} ${counted().filter(j => j.done).length} of ${counted().length}`;
  const plain = (words, press, dataset) => h('button', { type: 'button', onclick: press, dataset }, words);
  const slab = (words, press, more) => h('button.np-out-slab', { type: 'button', onclick: e => press(e.currentTarget), dataset: { hook: 'out-go' }, ...more }, words);
  const closeKey = () => plain('Close', close, { hook: 'out-close' });
  const listKey = () => h('button', { type: 'button', dataset: { hook: 'out-list' }, onclick: () => show('list') }, P.icon('list'), h('span.np-out-tally', { dataset: { own: 'true' } }, told()));
  const backKey = (words, back) => h('button', { type: 'button', 'aria-label': `Back to ${words}`, dataset: { hook: 'out-back' }, onclick: back }, P.icon('left'), words);
  function band(first) {
    const off = root.navigator.onLine === false;
    return h('header.np-out-band', h('div', first, closeKey()), h('div.np-out-gone', { 'aria-hidden': 'true' }, h('i', { style: { width: gone() } })), off ? h('p', { role: 'status', dataset: { hook: 'out-signal' } }, `No signal. ${num(kept())} kept on this phone.`) : null);
  }
  const why = j => j.held || ui.why || j.hot, head = j => [h('h1', named(j.name, [j.variety])), h('h2', own(j.garden, '', j.beds && `, ${j.beds}`)), why(j) ? h('p', { role: 'status', dataset: { hot: '', hook: 'out-why' } }, why(j)) : null];
  const second = (...keys) => h('div.np-out-second', keys);
  const undoKey = () => {
    const { last } = ui;
    return last && last.stands() ? plain(last.name ? `Undo ${lower(last.name)}` : 'Undo last', undo, { hook: 'out-undo' }) : null;
  };
  const laterKey = () => (open(ui.tab).filter(j => j.key !== ui.at).length ? plain('Not now', later, { hook: 'out-later' }) : null);
  const figure = (n, unit) => [h('b.np-out-figure', n), h('span', unit)];
  const pages = {
    one() {
      const j = now(), pick = ui.tab === 'pick', pad = () => show('pad', { typed: '' }), next = after(j.key);
      if (j.done || j.held) return [band(listKey()), h('div.np-out-job', head(j), h('div.np-out-plain', h('p', j.done ? (pick ? `${num(j.n, 3)} ${j.unit} picked` : 'Done') : ''))), second(j.done && ui.last?.key === j.key ? undoKey() : null),
        slab('Next', () => show(next ? 'one' : 'end', { at: next }))];
      if (!pick) return [band(listKey()), h('div.np-out-job', head(j), h('div.np-out-plain', j.n ? h('div', figure(j.n, j.unit)) : null, j.note ? h('p', j.note) : null)), second(laterKey(), undoKey()), slab('Mark done', finish)];
      const begun = j.x.have > 0 && j.x.latest, n = num(j.n, 3);
      return [band(listKey()), h('div.np-out-job', head(j), j.note ? h('p', j.note) : null,
        h('button.np-out-amount', { type: 'button', 'aria-label': `${n} ${j.unit}, change the amount`, dataset: { guess: String(!j.sure), hook: 'out-amount' }, onclick: pad }, j.sure ? figure(n, j.unit) : h('span', `About ${n} ${j.unit}`), h('em', P.icon('pen')))),
        second(laterKey(), begun ? h('button', { type: 'button', dataset: { hook: 'out-leave' }, onclick: () => leave(layer.querySelector('.np-out-slab'), true) }, `Leave at ${num(j.x.have, 3)}`) : undoKey()), j.sure ? slab(`Save ${n}`, key => save(j.n, key)) : slab('Type amount', pad)];
    },
    pad() {
      const j = now(), whole = F.counted(j.x.unit), shown = h('b', { role: 'status', dataset: { hook: 'out-typed' } }), unit = h('span'), go = slab('', key => save(Number(ui.typed), key));
      const say = () => {
        const n = Number(ui.typed);
        shown.textContent = ui.typed;
        unit.textContent = unitOf(j.x, n || 2);
        go.disabled = !(n > 0);
        go.textContent = n > 0 ? `Save ${num(n, 3)}` : 'Type what you picked';
      };
      const type = c => () => {
        if (ui.still) return;
        if (c === 'rub') ui.typed = ui.typed.slice(0, -1);
        else if (c === '.' ? !ui.typed.includes('.') : ui.typed.replace('.', '').length < 5) ui.typed = (ui.typed === '0' && c !== '.' ? '' : ui.typed) + c;
        say();
      };
      const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', whole ? '' : '.', '0', 'rub'].map(c => (c ? h('button', { type: 'button', 'aria-label': c === 'rub' ? 'Rub out' : c === '.' ? 'Point' : null, dataset: { digit: c }, onclick: type(c) }, c === 'rub' ? P.icon('rub') : c) : h('i')));
      say();
      return [band(backKey(j.name, () => show('one'))), h('div.np-out-typed', h('p', j.sure ? `${num(j.n, 3)} ${j.unit} asked for` : `About ${num(j.n, 3)} ${j.unit} expected`), h('div', shown, unit)), h('div.np-out-pad', keys), go];
    },
    short() {
      const { x, name } = now(), miss = num(x.need, 3), had = num(x.have, 3);
      // back is to the amount, to type it right: what the press wrote goes with it
      const again = () => {
        const { typed, last } = ui;
        if (ui.still) return;
        undo();
        if (last && !ui.last && !ui.why) show('pad', { typed });
      };
      return [band(ui.last && ui.last.stands() ? backKey(name, again) : listKey()), h('div.np-out-job.np-out-ask', h('h1', units(`${miss} ${unitOf(x, x.need)} short`)), h('p', `You picked ${had} of ${num(x.total, 3)}.`)), second(plain(`Pick ${miss} more`, () => show('one', { typed: '' }), { hook: 'out-more' })), slab(`Leave at ${had}`, key => leave(key))];
    },
    list() {
      const tab = (id, words) => h('button', { type: 'button', 'aria-pressed': String(ui.tab === id), dataset: { tab: id }, onclick: () => show('list', { tab: id, at: '', last: null }) }, `${words} ${num(open(id).length)}`), rows = [];
      let garden = null;
      for (const j of set()) {
        if (j.garden !== garden) rows.push(h('h3', { dataset: { own: 'true' } }, garden = j.garden));
        rows.push(h('button', { type: 'button', dataset: { line: j.key, done: String(j.done) }, onclick: () => show('one', { at: j.key }) }, h('span', h('b', j.name), h('small', upper(j.beds) || (ui.tab === 'job' ? j.note : ''))),
          j.done ? P.icon('tick') : j.held ? h('small.np-out-n', { dataset: { hot: '' } }, j.brief) : j.n ? h('span.np-out-n', h('b', `${ui.tab === 'pick' && !j.sure ? 'About ' : ''}${typeof j.n === 'number' ? num(j.n, 3) : j.n}`), h('small', j.unit)) : null));
      }
      return [h('header.np-out-band.np-out-top', h('div', h('div.np-out-tabs', sets.pick.length ? tab('pick', 'Pick') : null, sets.job.length ? tab('job', 'Jobs') : null), closeKey())), h('div.np-out-list', rows)];
    },
    end() {
      const pick = ui.tab === 'pick', other = pick ? 'job' : 'pick', n = open(other).length, held = pick ? sets.pick.filter(j => j.held && !j.done).length : 0;
      return [band(listKey()), h('div.np-out-job', h('h1', pick ? (held ? 'Picked what can be' : 'All picked') : 'These jobs are done'), h('h2', n ? `${num(n)} ${pick ? (n === 1 ? 'job' : 'jobs') : n === 1 ? 'crop to pick' : 'crops to pick'} still to do.` : sets.more ? `${num(sets.more)} more on Today.` : held ? '' : 'Nothing left for today.'),
        held ? h('p', { dataset: { hot: '' } }, `${num(held)} ${held === 1 ? 'crop has' : 'crops have'} to wait. The list says why.`) : null), second(undoKey()), n ? slab(pick ? 'Start jobs' : 'Start picking', () => start(other)) : slab('Close', close)];
    },
  };
  /** Begin with the first thing to do of one kind, or of the other where that has none. */
  function start(tab) {
    if (ui.still) return;
    const to = open(tab).length ? tab : tab === 'pick' ? 'job' : 'pick';
    ui.tab = to;
    const first = inTurn().find(canDo);
    show(first ? 'one' : 'end', { at: first ? first.key : '', typed: '', last: null });
  }
  /** fresh: the page has changed under the finger, and for a moment hears nothing. */
  function draw(fresh) {
    if (!ui.on || ui.still) return;
    if (['one', 'pad', 'short'].includes(ui.page)) {
      const j = now();
      // the job in hand went from the list, or another device finished it, while it was looked at
      if (!j || (ui.page !== 'one' && !canDo(j))) Object.assign(ui, j ? { page: 'one' } : { page: 'one', at: after(''), typed: '' });
      if (!now()) ui.page = 'end';
    }
    if (fresh) calm = performance.now() + DEAF;
    const list = layer.querySelector('.np-out-list'), top = list && ui.page === 'list' && !fresh ? list.scrollTop : 0;
    layer.dataset.page = ui.page;
    layer.replaceChildren();
    add(layer, pages[ui.page]());
    const job = layer.querySelector('.np-out-job');
    if (job && job.scrollHeight > job.clientHeight) job.dataset.tight = '';   // a long name, or a reason under it, on a low phone
    if (top) layer.querySelector('.np-out-list').scrollTop = top;
    if (fresh) layer.querySelector('.np-out-slab, .np-out-list button')?.focus({ preventScroll: true, focusVisible: false });
    drawnAs = heldNow();
  }
  const heldNow = () => sets.pick.map(j => j.hot).join('|');
  function again() {
    if (!ui.on || ui.still || said) return;
    read();
    draw();
  }

  // ── the screen stays on while it is worked with ──
  let lock = null, asked = false, dark = 0;
  async function stayLit() {
    clearTimeout(dark);
    dark = setTimeout(letDark, LIT);
    if (lock || asked || !root.navigator.wakeLock || document.hidden) return;
    asked = true;
    try {
      const got = await root.navigator.wakeLock.request('screen');
      got.addEventListener('release', () => {
        if (lock === got) lock = null;
      });
      if (ui.on) lock = got;
      else got.release().catch(() => {});
    } catch (_) { /* the phone saves its battery, or can't: its screen goes dark as on any page */ }
    asked = false;
  }
  function letDark() {
    clearTimeout(dark);
    if (lock) lock.release().catch(() => {});
    lock = null;
  }

  // ── in and out ──
  function make() {
    layer = h('section.np.np-out', { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Outdoors', dataset: { hook: 'outdoors' }, onkeydown: e => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      close();
    } });
    layer.addEventListener('pointerdown', stayLit);
    layer.addEventListener('click', e => {
      if (performance.now() >= calm || !e.target.closest('button')) return;
      e.stopPropagation();
      e.preventDefault();
    }, true);
  }
  function openIt(tab = 'pick') {
    if (ui.on || App.crew || !App.state.ready || !P.onPhone()) return;
    if (!layer) make();
    Object.assign(ui, { on: true, still: false, later: [], last: null, why: '' });
    hung.clear();
    read();
    document.body.append(layer);
    // the page under it is out of reach, for a finger and for a reader of the screen
    shut = [...document.body.children].filter(el => el !== layer && el.id !== 'toast' && !el.matches('dialog, script') && !el.inert);
    for (const el of shut) el.inert = true;
    note({ on: true });
    start(tab);
    stayLit();
    if (sets.unread) Sheet.freshOrders().then(again);   // Harvest reads the orders when it is opened, and Today doesn't
  }
  /** It leaves the screen. for good: the grower closed it, or the day did; a phone laid on its side only puts it away. */
  function leaveIt(forGood) {
    if (!ui.on) return;
    ui.on = false;
    for (const el of shut) el.inert = false;
    layer.remove();
    letDark();
    if (forGood) note({ on: false });
    Sheet.draw();
    if (App.state.view === 'sow') root.LRFSowView.render();
    [...document.querySelectorAll('.np-out-way')].find(el => el.offsetParent)?.focus({ preventScroll: true, focusVisible: false });
  }
  function close() {
    if (!ui.still) leaveIt(true);
  }
  /** Where it was open before the phone dropped the page, or was turned, it is open again. */
  const comeBack = () => {
    if (App.state.ready && note().on) openIt();
  };

  function wayIn(view) {
    if (App.crew || !P.onPhone()) return null;
    const { pick, job, unread } = read(), n = pick.filter(canDo).length, k = job.filter(canDo).length;
    if (!(view === 'pick' ? n : n + k)) return null;
    return h('button.np-out-way', { type: 'button', dataset: { hook: 'outdoors-open' }, onclick: () => openIt('pick') }, P.icon('sun'), 'Outdoors', h('span', [n && !unread ? `${num(n)} to pick` : '', k ? `${num(k)} ${k === 1 ? 'job' : 'jobs'}` : ''].filter(Boolean).join(', ')));
  }

  function init() {
    answerHere(message => {
      if (said) said.push(message);
      return !!said;
    });
    for (const what of ['plan', 'sync']) App.on(what, again);
    for (const name of ['online', 'offline']) root.addEventListener(name, again);
    App.on('phone', () => (P.onPhone() ? comeBack() : leaveIt(false)));
    let begun = false;
    App.on('view', () => {
      if (begun || !App.state.ready) return;
      begun = true;
      setTimeout(comeBack);   // once js/back.js has written down the page under it, so that Back leads there
    });
    document.addEventListener('visibilitychange', () => {
      if (!ui.on || document.hidden) return;
      if (App.today() !== day) close();
      else stayLit();
    });
    // the hours of a spray run out, and the day does, while it is open
    root.setInterval(() => {
      if (!ui.on || ui.still || document.hidden) return;
      if (App.today() !== day) return close();
      read();
      if (heldNow() !== drawnAs) draw();
    }, 60000);
  }
  root.LRFOutdoors = { init, wayIn, open: openIt, close, on: () => ui.on };
})(window);
