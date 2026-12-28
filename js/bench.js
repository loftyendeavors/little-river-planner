/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Little River Farm Planner — the benches: the season on them (figures), the benches themselves, and what a season uses.
 *
 * Drawn in the Nursery view, each in its own place: setup() on Set-up, supplies() on Supplies. Benches itself is js/benchpage.js.
 * line() is the one line another view shows of it, with the way to the Nursery.
 *
 * Seedling trays, tower seedlings, potted seedlings and live trays stand under heat; from the day they start
 * hardening off, seedlings stand on the unheated benches and then outside, where there is a bench for them; and a crop
 * said to be grown on without heat stands on the unheated benches in its season.
 * The load is shown, never enforced: nothing here moves a planting.
 *
 * The benches are edited on the Set-up tab, always open, with the room they give in a line above them.
 * Every change is one step and can be undone.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, E = root.LRFEngine, T = root.LRFTrays, N = root.LRFNursery;
  const { h, num, day } = UI;
  const d = iso => E.s2d(iso);
  const KINDS = [['live', 'Live trays'], ['tray', 'Seedling trays'], ['rockwool', 'Tower seedlings'], ['pot', 'Potted seedlings'], ['crate', 'Sheltered crates']];
  const dayName = date => UI.dayLong(date).replace(/, \d{4}$/, '');
  const plural = (n, one, many) => `${num(n)} ${n === 1 ? one : many || one + 's'}`;
  /** The week a figure is for, in the words Tasks uses: "this week", "next week", "last week", else "week of May 4". `monday` is a Monday's text. */
  function weekName(monday) {
    const cur = T.monday(App.today()), plus = n => E.d2s(E.addDays(d(cur), n));
    return monday === cur ? 'this week' : monday === plus(7) ? 'next week' : monday === plus(-7) ? 'last week' : `week of ${day(d(monday))}`;
  }
  let refocus = null, newHouse = null, bagNotice = null;
  /** Words joined as a list: "a", "a and b", "a, b and c". */
  const and = list => { const w = list.filter(Boolean); return w.length > 1 ? `${w.slice(0, -1).join(', ')} and ${w[w.length - 1]}` : w[0] || ''; };

  const cache = new WeakMap();
  /** The season on the benches (LRFNursery.season), worked out once per plan state, with the kinds of thing that stand there. */
  // Read from the plan as drawn (App.seenEngine): with Towers or Crates and containers off (#355), their seedlings and crates are not counted here.
  function figures(eng = App.seenEngine()) {
    if (cache.has(eng)) return cache.get(eng);
    const fig = N.season(eng, App.planYear());
    fig.kinds = KINDS.filter(([k]) => fig.weeks.some(w => w.row && w.row[k] > 0));
    cache.set(eng, fig);
    return fig;
  }

  // ── what the season reads as, one line for each kind of bench ──
  function poolLine(fig, kind) {
    const pool = fig.pools[kind], t = pool.tightest, benches = pool.benches ? `${plural(pool.benches, 'bench', 'benches')} · ${num(pool.cap)} tray spaces` : 'no bench listed';
    const share = k => (t && t.used ? Math.round(t[k] / t.used * 100) : 0);
    let reading, state = '';
    if (!t || !(t.used > 1e-9)) reading = 'Nothing stands here this season.';
    else if (!pool.cap) reading = `No room to measure against. The most wanted on one day is ${num(t.used, 1)} tray spaces, on ${dayName(t.date)}.`;
    else if (pool.over.length) { state = 'over'; reading = `Over in ${plural(pool.over.length, 'week')}, worst on ${dayName(t.date)}: ${num(t.used, 1)} tray spaces wanted, ${num(t.cap)} there${kind === 'heated' && t.live ? `. Live trays are ${share('live')}% of that day’s load` : ''}.`; }
    else if (t.cap - t.used < 0.05) { state = 'full'; reading = `Full at its fullest, on ${dayName(t.date)}: ${num(t.used, 1)} of ${num(t.cap)} tray spaces${kind === 'outside' ? '. Trays hardening off stay under heat if there is no room' : kind === 'unheated' ? '. What hardens off and does not fit goes outside, or stays under heat' : ''}.`; }
    else { state = 'ok'; reading = `Room to spare all season. The fullest day is ${dayName(t.date)}: ${num(t.used, 1)} of ${num(t.cap)} tray spaces.`; }
    return h('li', { dataset: { pool: kind, state } }, h('b', N.kindName(kind)), h('span.bn-pool-room', benches), h('span.bn-pool-reading', reading));
  }
  /** Hardening off: how long, how much at the most, and where it stands. */
  function hardenLine(fig) {
    const hd = fig.hardening, days = fig.hardenDays;
    if (!days && !hd.most) return h('li', { dataset: { pool: 'harden' } }, h('b', 'Hardening off'), h('span.bn-pool-room', 'not planned'), h('span.bn-pool-reading', 'Set the farm default under Benches or choose days on Crops.'));
    if (!(hd.most > 1e-9)) return null;
    const out = fig.room.outside, cool = fig.room.unheated;
    const takers = cool && out ? 'The unheated benches, then those outside,' : cool ? 'The unheated benches' : 'The benches outside';
    const where = !out && !cool ? 'No bench is listed outside or without heat, so they are counted under heat until they are planted.'
      : hd.inside > 0.05 ? `${takers} take what they have room for; up to ${num(hd.inside, 1)} tray spaces stay under heat (${dayName(hd.insideOn)}).`
      : `${takers} take all of it.`;
    return h('li', { dataset: { pool: 'harden' } }, h('b', 'Hardening off'), h('span.bn-pool-room', days ? `Farm default · ${plural(days, 'day')} before planting out` : 'By crop'), h('span.bn-pool-reading', `Up to ${num(hd.most, 1)} tray spaces at once, on ${dayName(hd.on)}. ${where}`));
  }

  // ── the benches themselves, edited in place ──
  const roomText = r => N.KIND_IDS.filter(k => r.was[k] !== r.now[k]).map(k => `${N.kindName(k).toLowerCase()} ${num(r.was[k])} → ${num(r.now[k])} tray spaces`).join(' · ');
  /** Make one change, say what it did to the room, and come back to the field it was made in. */
  function change(label, edit, focus, say) {
    refocus = focus || null;
    const done = App.editNursery(label, edit);
    if (!done) { refocus = null; App.emit('nursery'); return null; }
    if (done.unchanged) { refocus = null; return done; }
    const room = [roomText(done), say ? say() : ''].filter(Boolean).join(' · ');
    UI.toast(room ? `${label} · ${room}` : label, { label: 'Undo', run: App.undo });
    return done;
  }
  /** One figure for the whole nursery: typed, committed on change, put back if it makes no sense. */
  function option(id, value, label, unit, f, what, lo, hi) {
    const input = h('input.tr-n', { id, type: 'number', min: lo, max: hi, step: 1, value, 'aria-label': label, inputMode: 'numeric' });
    input.addEventListener('focus', () => input.select());
    input.addEventListener('keydown', e => { if (e.key === 'Enter') input.blur(); else if (e.key === 'Escape') { input.value = value; input.blur(); } });
    input.addEventListener('change', () => { if (+input.value === value && input.value.trim() !== '') return; if (!change(what(input.value), n => N.setOptions(n, { [f]: input.value.trim() === '' ? NaN : +input.value }), ['', id])) input.value = value; });
    input.dataset.f = id;
    return h('label.bn-opt', h('span', label), input, h('small', unit));
  }
  /** The benches as a table: name, house, kind, size, what each holds, whether it is in use, its place in the list. */
  function benchesBox(fig) {
    const nursery = App.state.plan.nursery || {}, benches = fig.benches, shared = N.sharedNames(benches.filter(b => b.active)), areas = (nursery.benchAreas || []).filter(a => a && a.id);
    const packing = Math.round(+nursery.packing > 0 ? +nursery.packing : 85);
    const field = (b, f, input) => { input.dataset.f = f; return input; };
    const text = (b, i) => {
      const input = h('input.bn-name', { type: 'text', value: b.name, maxLength: 60, 'aria-label': `Bench ${i + 1}: name` });
      input.addEventListener('keydown', e => { if (e.key === 'Enter') input.blur(); else if (e.key === 'Escape') { input.value = b.name; input.blur(); } });
      input.addEventListener('change', () => { if (input.value.trim() === b.name) { input.value = b.name; return; } if (!change(`${b.name} renamed ${input.value.trim() || '…'}`, n => N.setBench(n, b.id, { name: input.value }), [b.id, 'name'])) input.value = b.name; });
      return field(b, 'name', input);
    };
    const number = (b, i, f, value, label, what, extra = {}) => {
      const input = h('input.tr-n', { type: 'number', min: extra.min == null ? 0.5 : extra.min, max: extra.max || 300, step: extra.step || 0.25, value: value == null ? '' : value, placeholder: extra.placeholder || '', 'aria-label': `Bench ${i + 1}: ${label}`, inputMode: 'decimal' });
      input.addEventListener('focus', () => input.select());
      input.addEventListener('keydown', e => { if (e.key === 'Enter') input.blur(); else if (e.key === 'Escape') { input.value = value == null ? '' : value; input.blur(); } });
      input.addEventListener('change', () => { const typed = input.value.trim(); if (typed === String(value == null ? '' : value)) return; if (!change(`${b.name}: ${what(typed)}`, n => N.setBench(n, b.id, { [f]: typed }), [b.id, f])) input.value = value == null ? '' : value; });
      return field(b, f, input);
    };
    const body = h('tbody');
    benches.forEach((b, i) => {
      const house = h('select.bn-house', { 'aria-label': `Bench ${i + 1}: house` }, h('option', { value: '' }, 'No house'), areas.map(a => h('option', { value: a.id, selected: a.id === b.areaId }, a.name || 'House')), h('option', { value: '+' }, 'New house…'));
      house.addEventListener('change', () => {
        if (house.value === '+') { newHouse = b.id; refocus = [b.id, 'house-name']; App.emit('nursery'); return; }
        const name = house.value ? (areas.find(a => a.id === house.value) || {}).name : '';
        change(`${b.name} ${name ? 'stands in ' + name : 'stands in no house'}`, n => N.setBench(n, b.id, { areaId: house.value }), [b.id, 'house']);
      });
      // a new house is named where the bench is, and Escape or × leaves the bench where it was
      const naming = newHouse === b.id ? (() => {
        const input = h('input.bn-name', { type: 'text', maxLength: 60, placeholder: 'Name of the house', 'aria-label': `Bench ${i + 1}: name of the new house`, dataset: { f: 'house-name' } });
        const leave = () => { newHouse = null; refocus = [b.id, 'house']; App.emit('nursery'); };
        const save = () => { const name = input.value.trim(); if (!name) { leave(); return; } newHouse = null; if (!change(`${b.name} stands in ${name}`, n => { const made = N.addArea(n, name, App.uid); return N.setBench(made.nursery, b.id, { areaId: made.id }); }, [b.id, 'house'])) App.emit('nursery'); };
        input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); save(); } else if (e.key === 'Escape') { e.stopPropagation(); leave(); } });
        return h('span.bn-newhouse', input, h('button.btn.small', { type: 'button', onclick: save }, 'Add'), h('button.icon-btn', { type: 'button', 'aria-label': 'Leave the house as it was', title: 'Leave the house as it was', onclick: leave }, '×'));
      })() : null;
      const kind = h('select.bn-kind', { 'aria-label': `Bench ${i + 1}: kind` }, N.KINDS.map(([k, label]) => h('option', { value: k, selected: k === b.kind }, label)));
      kind.addEventListener('change', () => change(`${b.name} is ${kind.value === 'outside' ? 'outside' : kind.value === 'unheated' ? 'under cover without heat' : 'under heat'}`, n => N.setBench(n, b.id, { kind: kind.value }), [b.id, 'kind']));
      const use = h('input', { type: 'checkbox', checked: b.active, 'aria-label': `Bench ${i + 1}: in use` });
      use.addEventListener('change', () => change(`${b.name} ${use.checked ? 'is in use' : 'is out of use'}`, n => N.setBench(n, b.id, { active: use.checked }), [b.id, 'active']));
      const move = (by, label, glyph) => h('button.icon-btn.bn-move', { type: 'button', disabled: by < 0 ? i === 0 : i === benches.length - 1, 'aria-label': `Move ${b.name} ${label}`, title: `Move ${label}`, dataset: { f: by < 0 ? 'up' : 'down' }, onclick: () => change(`${b.name} moved ${label}`, n => N.moveBench(n, b.id, by), [b.id, by < 0 ? 'up' : 'down']) }, glyph);
      body.append(h('tr' + (b.active ? '' : '.off'), { dataset: { bench: b.id, kind: b.kind } },
        h('td', text(b, i), b.active && shared.has(b.name.trim().toLowerCase()) ? h('small.bn-same', 'another bench has this name') : null),
        h('td', naming || field(b, 'house', house)),
        h('td', field(b, 'kind', kind)),
        h('td', number(b, i, 'w', b.w, 'width in feet', v => `${v} ft wide`)),
        h('td', number(b, i, 'l', b.l, 'length in feet', v => `${v} ft long`)),
        h('td.bn-holds', number(b, i, 'holds', b.holds, 'trays it holds', v => (v === '' ? `holds what its area gives, ${num(b.estimate)}` : `holds ${v} trays`), { min: 0, max: 5000, step: 1, placeholder: num(b.estimate) }),
          b.holds != null ? h('small', `area gives ${num(b.estimate)}`) : null),
        h('td.bn-use', field(b, 'active', use)),
        h('td.bn-tools', move(-1, 'up', '↑'), move(1, 'down', '↓'),
          h('button.tr-x', { type: 'button', 'aria-label': `Remove ${b.name}`, title: `Remove ${b.name}`, dataset: { f: 'remove' }, onclick: () => change(`${b.name} removed`, n => N.removeBench(n, b.id), null) }, '×'))));
    });
    return h('div.bn-edit', { id: 'bnEditor', role: 'group', 'aria-label': 'The benches' },
      h('div.bn-edit-head', h('h3', 'Benches'), h('p', `A bench holds its area × ${num(packing)}% ÷ one 10 × 20 tray, unless you say what it holds.`)),
      benches.length ? h('div.tr-scroll', h('table.as.bn-benches', h('thead', h('tr', h('th', 'Bench'), h('th', 'House'), h('th', 'Kind'), h('th', 'Wide, ft'), h('th', 'Long, ft'), h('th', { title: 'Trays the bench takes. Empty: what its area gives.' }, 'Holds'), h('th', { title: 'A bench out of use holds nothing' }, 'In use'), h('th', ''))), body))
        : h('p.bn-note', 'No benches yet. Add the first: its size can be changed afterwards.'),
      h('div.bn-edit-foot',
        h('button.btn', { type: 'button', id: 'bnAdd', onclick: () => { const done = change('Bench added', n => N.addBench(n, { uid: App.uid }), null); if (done && done.bench) { refocus = [done.bench.id, 'name']; App.emit('nursery'); } } }, '+ Add a bench'),
        option('bnPacking', packing, 'Share of a bench that takes trays', '%', 'packing', v => `${v}% of a bench takes trays`, 30, 100)));
  }
  /** How long seedlings harden off, and the crops on the unheated benches: a line a crop, with its season and the days it has under heat first. */
  function rulesBox(fig) {
    const eng = App.seenEngine(), year = App.planYear(), rules = eng.coolRules(), cropName = id => { const c = eng.crop(id); return c ? c.name : 'A crop no longer in the library'; };
    const said = () => { const c = figures().cool; return c.most > 0.05 ? `up to ${num(c.most, 1)} tray spaces on the unheated benches (${dayName(c.on)})` : 'nothing of it is in the nursery on those days'; };
    const raised = new Map();
    for (const it of eng.benchItems()) if (it.kind === 'prop' && !it.r.tw) raised.set(it.p.cropId, cropName(it.p.cropId));
    const free = [...raised].filter(([id]) => !rules.some(r => r.cropId === id)).sort((a, b) => a[1].localeCompare(b[1]));
    const coolBody = h('tbody');
    for (const rule of rules) {
      const name = cropName(rule.cropId), row = { id: 'cool:' + rule.cropId };
      const date = (f, value, label) => { const input = h('input.tr-date', { type: 'date', value: value ? `${year}-${value}` : '', min: `${year}-01-01`, max: `${year}-12-31`, 'aria-label': `${name}: ${label}`, dataset: { f } }); input.addEventListener('change', () => { if (!change(`${name} is on the unheated benches ${f === 'from' ? 'from' : 'through'} ${input.value ? day(d(input.value)) : 'no set day'}`, n => N.setCool(n, rule.cropId, { [f]: input.value }), [row.id, f], said)) input.value = value ? `${year}-${value}` : ''; }); return input; };
      const after = h('input.tr-n', { type: 'number', min: 0, max: 60, step: 1, value: rule.after == null ? 0 : rule.after, 'aria-label': `${name}: days under heat first`, inputMode: 'numeric', dataset: { f: 'after' } });
      after.addEventListener('focus', () => after.select());
      after.addEventListener('keydown', e => { if (e.key === 'Enter') after.blur(); else if (e.key === 'Escape') { after.value = rule.after; after.blur(); } });
      after.addEventListener('change', () => { if (!change(`${name} has ${after.value} days under heat first`, n => N.setCool(n, rule.cropId, { after: after.value }), [row.id, 'after'], said)) after.value = rule.after; });
      coolBody.append(h('tr', { dataset: { bench: row.id, cool: rule.cropId } }, h('td', h('b', name)), h('td', date('from', rule.from, 'on the unheated benches from')), h('td', date('to', rule.to, 'on the unheated benches through')), h('td', after),
        h('td.bn-tools', h('button.tr-x', { type: 'button', 'aria-label': `${name} is raised under heat again`, title: `Take ${name} off this list`, dataset: { f: 'remove' }, onclick: () => change(`${name} is raised under heat again`, n => N.removeCool(n, rule.cropId), ['', 'bnCoolCrop']) }, '×'))));
    }
    const pick = h('select.bn-house', { id: 'bnCoolCrop', 'aria-label': 'Crop to put on the unheated benches', dataset: { f: 'bnCoolCrop' } }, h('option', { value: '' }, 'Choose a crop…'), free.map(([id, name]) => h('option', { value: id }, name)));
    const addCool = () => { if (!pick.value) { pick.focus(); return; } const id = pick.value; change(`${cropName(id)} is on the unheated benches, all year until its days are set`, n => N.setCool(n, id, {}), ['cool:' + id, 'from'], said); };
    const coolHelp = `From its first day through its last, a crop’s plug trays and pots stand on the unheated benches once they have had their days under heat to come up.${App.shows().towers ? ' Tower seedlings stay under heat.' : ''}`;
    const coolBox = h('div.bn-cool', { id: 'bnCool' }, h('div.bn-edit-head', h('h4', 'On the unheated benches'), UI.help(null, null, [['On the unheated benches', coolHelp]], { label: 'What the unheated benches take', hook: 'bench-help', card: { hook: 'bench-help-card' } })),
      rules.length ? h('table.as.bn-benches.bn-cool-table', h('thead', h('tr', h('th', 'Crop'), h('th', 'From'), h('th', 'Through'), h('th', { title: 'Days from sowing that the trays stay under heat, to germinate' }, 'Days under heat first'), h('th', ''))), coolBody) : null,
      h('div.bn-edit-foot', pick, h('button.btn', { type: 'button', id: 'bnCoolAdd', onclick: addCool }, '+ Add a crop')));
    return h('div.bn-edit.bn-rules', { id: 'bnRules', role: 'group', 'aria-label': 'Hardening off and growing on' },
      h('div.bn-edit-head', h('h3', 'Hardening off and growing on'), UI.help(null, null, [['Hardening off and growing on', 'Neither moves a sowing, planting or harvest day. They say where trays stand, and when the task to harden off falls.']], { label: 'What these rules change', hook: 'bench-help', card: { hook: 'bench-help-card' } })),
      h('div.bn-edit-foot', option('bnHarden', fig.hardenDays, 'Hardening off', 'days before planting out by default', 'harden', v => `Farm default for hardening off · ${plural(+v, 'day')}`, 0, 21)),
      coolBox);
  }
  /** How trays and crates are counted: two choices that change what the room and the sowing lists add up to. Each is a square tick
   *  that says what it sets, with what that comes to under it (L3: a setting is never a sentence with a link). */
  function countBox(fig) {
    const eng = App.seenEngine(), apart = eng.shareTrays === false, SHEET = root.LRFSowing.ROCKWOOL_SHEET;
    const tick = (dataset, on, label, does, set) => h('label.bn-check', h('input', { type: 'checkbox', checked: on, dataset, onchange: e => { if (!set(e.target.checked)) e.target.checked = on; } }),
      h('span', h('b', label), h('small', does)));
    const shows = App.shows();   // Towers or Crates and containers off (#355): their words go with them
    const crates = shows.crates && (fig.onBenches || fig.floorMost) ? tick({ hook: 'bench-crates-floor' }, !fig.onBenches, 'Sheltered crates stand on the floor',
      fig.onBenches ? 'They are counted as standing on the benches.' : `Up to ${num(fig.floorMost)} are sheltered under heat${fig.floorUntil ? ` until ${day(fig.floorUntil)}` : ''}. They take no bench room.`,
      on => App.setOwn('crates', on ? null : 'bench', on ? 'Sheltered crates stand on the floor' : 'Count sheltered crates on the benches')) : null;
    const sharing = eng.sowingBatches().length ? tick({ hook: 'bench-share-trays' }, !apart, 'Varieties of one crop share trays',
      apart ? 'Every variety is counted in trays of its own.' : `Varieties of one crop sown the same day share trays in whole rows${shows.towers ? `; tower crops share rockwool sheets of ${SHEET.cells}, whatever the crop` : ''}.`,
      on => App.setOwn('trays', on ? null : 'variety', on ? 'Varieties of one crop share trays' : 'Every variety in trays of its own')) : null;
    if (!crates && !sharing) return null;
    const title = shows.crates ? 'How trays and crates are counted' : 'How trays are counted';
    return h('div.bn-edit.bn-counting', { id: 'bnCount', role: 'group', 'aria-label': title },
      h('div.bn-edit-head', h('h3', title)),
      h('dl.bn-facts',
        crates ? [h('dt', 'Sheltered crates'), h('dd.bn-crates', crates)] : null,
        sharing ? [h('dt', 'Shared trays'), h('dd.bn-share', sharing)] : null));
  }

  /** What each kind of bench reads as over the season, and hardening off: a line each. */
  function poolLines(fig) {
    const lines = fig.shown.map(k => poolLine(fig, k)), harden = fig.weeks.length ? hardenLine(fig) : null;
    return lines.length || harden ? h('ul.bn-pools', lines, harden) : h('p.bn-note', 'Nothing in this plan stands on a bench.');
  }
  /** Put the cursor back where a change was made, once the section has been drawn again. */
  function comeBack(node) {
    if (!refocus) return node;
    const [id, f] = refocus; refocus = null;
    requestAnimationFrame(() => { const el = id ? node.querySelector(`tr[data-bench="${id}"] [data-f="${f}"]`) : node.querySelector(`[data-f="${f}"]`); if (el && !el.disabled) el.focus({ preventScroll: !id }); });
    return node;
  }
  function dayWords(iso) {
    const pools = App.seenEngine().benchDay(d(iso), true).pools;
    return figures().shown.map(kind => `${N.kindName(kind)} ${num(pools[kind].used, 0)}${pools[kind].cap ? ` of ${num(pools[kind].cap)}` : ''}`).join(' · ');
  }
  /** Set-up: the room these benches give, then the benches, then the rules for what stands where, each always open. */
  function setup() {
    const fig = figures();
    return comeBack(h('section.bn.bn-setup', { id: 'bnSetup' },
      h('div.bn-head', h('h3', 'The room these give')),
      poolLines(fig), benchesBox(fig), rulesBox(fig), countBox(fig)));
  }
  /** One line for a view that is about something else: what stands on the benches in a week, and the way to the Nursery. */
  function line(week) {
    const fig = figures(), now = week || T.monday(E.d2s(App.state.date)), wk = fig.weeks.find(w => w.week === now);
    const parts = fig.shown.map(kind => { const p = wk && wk.pools ? wk.pools[kind] : null; return p && (p.used > 1e-9 || p.cap) ? { kind, used: p.used, cap: p.cap, over: p.cap > 0 && p.over > 0.05 } : null; }).filter(Boolean);
    return h('p.bn-line', { id: 'bnLine', dataset: { state: parts.some(x => x.over) ? 'over' : '' } }, h('b', `On the benches${now === T.monday(App.today()) ? ' ' : ', '}${weekName(now)}`),
      parts.length ? parts.map(x => h('span', { dataset: { pool: x.kind } }, `${N.kindName(x.kind)} ${x.cap ? `${num(x.used, 0)} of ${num(x.cap)}` : `${num(x.used, 0)} tray spaces`}${x.over ? ' ▲' : ''}`)) : h('span', 'nothing'),
      h('button.link', { type: 'button', id: 'bnLineGo', dataset: { hook: 'bench-line-go' }, onclick: () => { if (root.LRFTraysView) root.LRFTraysView.open('benches'); } }, 'Benches, in Nursery'));
  }

  // ── what the season uses, less what is on the shelf ──
  function supplies() {
    const wool = App.shows().towers, crate = App.shows().crates;   // #355: a part switched off is not named
    const eng = App.seenEngine(), fig = figures(), sup = N.supplies(eng, App.planYear(), (App.state.plan.lrfNext || {}).supplies || null, fig);
    if (!sup.any) return null;
    const cuft = n => num(n, n > 0 && n < 0.1 ? 3 : 2);
    const mixNeed = n => (n > 0 && n < 10 ? cuft(n) : num(n, 0));
    const mixCol = n => (n > 0 && n < 10 ? cuft(n) : num(n, 1));
    // one figure of the grower's: shown is what was typed ('' where the page shows the round figure or nothing), said is the toast for what is typed now
    const cell = (r, kind, shown, label, step, placeholder, said) => {
      const input = h('input.tr-n', { type: 'number', min: 0, max: 1000000, step, value: shown, placeholder, 'aria-label': `${r.name}: ${label}`, inputMode: step === 1 ? 'numeric' : 'decimal', dataset: { f: kind } });
      input.addEventListener('focus', () => input.select());
      input.addEventListener('keydown', e => { if (e.key === 'Enter') input.blur(); else if (e.key === 'Escape') { input.value = shown; input.blur(); } });
      input.addEventListener('change', () => {
        const text = input.value.trim();
        if (text === shown || (text !== '' && shown !== '' && +text === +shown)) return;
        refocus = null;
        const done = App.setSupply(kind, r.id, text);
        if (!done) { input.value = shown; return; }
        if (done.changed) UI.toast(`${r.name}: ${said(text)}`, { label: 'Undo', run: App.undo });
      });
      return input;
    };
    const onHand = (r, unit) => cell(r, 'have', r.have ? String(r.have) : '', unit ? `${unit} on hand` : 'on hand', unit ? 'any' : 1, '0', text => `${num(+text || 0, unit ? 2 : 0)}${unit ? ` ${+text === 1 ? unit.replace(/s$/, '') : unit}` : ''} on hand`);
    const mixEach = r => cell(r, 'mix', r.mixOwn ? String(r.mixEach) : '', 'cubic feet of mix one takes', 'any', r.mixDefault != null ? cuft(r.mixDefault) : 'cu ft',
      text => text === '' ? (r.mixDefault != null ? `back to ${cuft(r.mixDefault)} cu ft of mix each` : 'no figure for mix') : +text === 0 ? 'no mix counted' : `${cuft(+text)} cu ft of mix each`);
    const how = r => {
      const lines = r.how.map(x => h(x.aside ? 'small' : 'span', `${num(x.n)} ${x.text}${x.on ? ` (${day(x.on)})` : ''}`));
      if (r.pockets) {
        lines.push(h('small.bn-pick', `${r.pockets} pots per tray · `, h('button.link', { type: 'button', dataset: { hook: 'supply-carrier-setting' }, onclick: () => root.LRFCropView.open('farm', { focus: 'farm|carrier' }) }, 'Set carrier size…')));
      }
      return lines;
    };
    const body = h('tbody');
    for (const r of sup.rows) body.append(h('tr', { dataset: { supply: r.id } },
      h('td', h('b', r.name)), h('td.tr-fig', num(r.need)), h('td.bn-how', how(r)),
      h('td', onHand(r)), h('td.tr-fig.bn-buy', r.buy ? [num(r.buy), r.pack ? h('small.bn-pack', `${plural(r.pack.n, 'case')} of ${r.pack.size}`) : null] : h('span.tr-unset', '—')),
      h('td.bn-each', r.fills > 0 ? [mixEach(r), r.perBag ? h('small.bn-bag', { title: `One ${num(sup.mix.bag, 2)} cu ft bag fills about this many` }, `about ${num(r.perBag)} a bag`) : null] : null),
      h('td.tr-fig', r.fills > 0 ? (r.mixCuFt != null ? mixCol(r.mixCuFt) : h('span.tr-unset', '—')) : null)));
    const m = sup.mix;
    const bag = `${num(m.bag, 2)} cu ft`;
    if (bagNotice && bagNotice.plan && bagNotice.plan !== App.state.plan) {
      bagNotice = null;
    }
    if (bagNotice && !bagNotice.plan) {
      bagNotice.plan = App.state.plan;
    }
    const notice = bagNotice && Math.abs(m.bag - bagNotice.to) < 1e-9 ? bagNotice : null;
    const mixHow = !m.of ? [h('span', 'Nothing in this plan takes mix.')] : !m.counted ? [h('span', 'Say how much mix one of each takes, in the column to the right, and it is added up here.')] : [
      h('span', `${plural(m.bags, 'bag')} of ${bag} (${m.product}, loose fill)`),
      m.crates.n ? h('small', `Crates take ${mixNeed(m.crates.cuFt)} cu ft of it: ${plural(m.crates.n, 'crate')} counted, each filled fresh.`) : null,
      m.missing.length ? h('small', `Not counted, for want of a figure: ${m.missing.join(', ')}.`) : null];
    body.append(h('tr.bn-mix', { dataset: { supply: 'mix' } },
      h('td', h('b', 'Potting mix')), h('td.tr-fig', m.counted ? `${mixNeed(m.need)} cu ft` : h('span.tr-unset', '—')), h('td.bn-how', mixHow),
      h('td', onHand({ id: 'mix', name: 'Potting mix', have: m.have }, 'bags')), h('td.tr-fig.bn-buy', m.counted && m.buy > 0 ? plural(m.buy, 'bag') : h('span.tr-unset', '—')),
      h('td'), h('td.tr-fig', m.counted ? mixCol(m.need) : h('span.tr-unset', '—'))));
    const reuseBox = h('label.bn-sup-check',
      h('input', { type: 'checkbox', checked: !!sup.reuseTrays, onchange: e => {
        const done = App.setSupply('reuseTrays', null, e.target.checked);
        if (!done) { e.target.checked = !!sup.reuseTrays; return; }
        if (done.changed) UI.toast(e.target.checked ? 'Plug trays & pots counted at peak concurrent use (reused).' : 'Plug trays & pots counted once per fill.', { label: 'Undo', run: App.undo });
      } }),
      h('span', h('b', 'Reuse plug trays & pots'), ' (count peak concurrent use; mix still counts every fill)'));
    const bagSizeIn = h('input.tr-n', { type: 'number', min: 0.1, max: 100, step: 'any', value: m.bagOwn ? String(m.bag) : '', placeholder: String(N.BAG_CUFT), 'aria-label': 'Potting mix bag or bale size in cubic feet', title: 'Loose cubic feet per bag or compressed bale (e.g. 2.8, 3.8, or 6.5)', inputMode: 'decimal', dataset: { hook: 'supply-bag-size' } });
    bagSizeIn.addEventListener('focus', () => bagSizeIn.select());
    bagSizeIn.addEventListener('keydown', e => { if (e.key === 'Enter') bagSizeIn.blur(); else if (e.key === 'Escape') { bagSizeIn.value = m.bagOwn ? String(m.bag) : ''; bagSizeIn.blur(); } });
    bagSizeIn.addEventListener('change', () => {
      const text = bagSizeIn.value.trim();
      const cur = m.bagOwn ? String(m.bag) : '';
      if (text === cur || (text !== '' && cur !== '' && +text === +cur)) return;
      const prevNotice = bagNotice;
      const nextBag = text === '' ? N.BAG_CUFT : Math.round(+text * 100) / 100;
      const hasStock = m.haveCuFt > 0 && m.have > 0;
      const wantNotice = hasStock && Number.isFinite(nextBag) && nextBag >= 0.1 && nextBag <= 100 && Math.abs(nextBag - m.bag) > 1e-9;
      bagNotice = wantNotice ? { bags: m.have, cuFt: m.haveCuFt || 0, to: nextBag, plan: null } : null;
      const done = App.setSupply('bagCuFt', null, text);
      if (!done) {
        bagNotice = prevNotice;
        bagSizeIn.value = cur;
        return;
      }
      if (!done.changed) {
        bagNotice = prevNotice;
        return;
      }
      UI.toast(text ? `Potting mix bag size set to ${num(+text, 2)} cu ft.` : `Potting mix bag size back to ${N.BAG_CUFT} cu ft.`, { label: 'Undo', run: App.undo });
    });
    const bagNoticeEl = notice ? h('p.bn-bag-kept', { role: 'status', dataset: { hook: 'supply-bag-kept' }, style: { flexBasis: '100%', margin: 0, color: 'var(--muted)' } },
      `${num(notice.bags, 2)} ${notice.bags === 1 ? 'bag' : 'bags'} on hand kept as ${cuft(notice.cuFt)} cu ft · `,
      h('button.link', { type: 'button', dataset: { hook: 'supply-bag-reinterpret' }, onclick: () => {
        bagNotice = null;
        const done = App.setSupply('have', 'mix', String(notice.bags));
        if (done && done.changed) {
          const cuftNow = Math.round(notice.bags * notice.to * 100) / 100;
          UI.toast(`Potting mix: ${num(notice.bags, 2)} ${notice.bags === 1 ? 'bag' : 'bags'} on hand set to ${cuft(cuftNow)} cu ft (${num(notice.to, 2)} cu ft each).`, { label: 'Undo', run: App.undo });
        }
      } }, `They are ${num(notice.to, 2)} cu ft bags too`)) : null;
    const bagNameIn = h('input.bn-bag-name', { type: 'text', maxLength: 80, value: m.productOwn ? m.product : '', placeholder: N.BAG_NAME, 'aria-label': 'Potting mix name', title: 'Potting mix brand or blend (e.g. Pro-Mix BX, Vermont Compost)' });
    bagNameIn.addEventListener('keydown', e => { if (e.key === 'Enter') bagNameIn.blur(); else if (e.key === 'Escape') { bagNameIn.value = m.productOwn ? m.product : ''; bagNameIn.blur(); } });
    bagNameIn.addEventListener('change', () => {
      const text = bagNameIn.value.trim(), cur = m.productOwn ? m.product : '';
      if (text === cur) return;
      const done = App.setSupply('bagName', null, text);
      if (!done) { bagNameIn.value = cur; return; }
      if (done.changed) UI.toast(text ? `Potting mix set to ${text}.` : `Potting mix name back to ${N.BAG_NAME}.`, { label: 'Undo', run: App.undo });
    });
    return h('section.bn-sup', { id: 'bnSupplies' }, h('h3', 'Supplies for the season'),
      h('div.bn-sup-opts',
        reuseBox,
        h('label.bn-sup-field', h('span', 'Mix bag, cu ft'), bagSizeIn),
        h('label.bn-sup-field', h('span', 'Mix blend'), bagNameIn),
        bagNoticeEl),
      h('ul.bn-sup-notes',
        sup.reuseTrays
          ? h('li', h('b', 'Plug trays and pots'), ` are washed and reused, so they are counted at the most in use on one day. ${wool ? 'Live trays and rockwool are' : 'Live trays are'} still counted once.`)
          : h('li', h('b', and(['Plug trays', 'live trays', wool && 'rockwool', 'pots'])), ' are used once, so every one filled is one to buy.'),
        h('li', h('b', and(['Carrying trays', wool && 'the open trays under rockwool', crate && 'crates'])), ' come back, so they are counted at the most in use on one day.'),
        h('li', h('b', 'Mix'), ` is in cubic feet and bags of ${bag}. ${crate ? 'Each tray, pot and crate' : 'Each tray and pot'} starts from a round figure, in grey: type your own over it.`)),
      h('div.tr-scroll', h('table.as.bn-supplies', h('thead', h('tr', h('th', 'Supply'), h('th', 'Needed'), h('th', 'Counted as'), h('th', 'On hand'), h('th', 'To buy'), h('th', { title: `Cubic feet of potting mix one ${crate ? 'tray, pot or crate' : 'tray or pot'} takes` }, 'Mix each, cu ft'), h('th', 'Mix, cu ft'))), body)));
  }

  // openEditor is kept for what was written against the old toggle: the benches are changed on a page of their own now, opened from Benches, and shutting it goes back there.
  root.LRFBench = { figures, dayWords, setup, line, supplies, KINDS, weekName, openEditor(on = true) { if (root.LRFTraysView) root.LRFTraysView.open(on ? 'setup' : 'benches'); } };
})(window);
