/* Little River Farm Planner — the benches: their room week by week, the benches themselves, and what a season uses.
 *
 * Drawn in the Nursery view, each in its own place: floor() and room() on Bench room, setup() on Set-up, supplies() on Supplies.
 * line() is the one line another view shows of it, with the way to the Nursery.
 *
 * Seedling trays, tower seedlings, potted seedlings and live trays stand under heat; from the day they start
 * hardening off, seedlings stand on the unheated benches and then outside, where there is a bench for them; and a crop
 * said to be grown on without heat stands on the unheated benches in its season. Each kind of bench with room or with
 * anything on it gets a chart: one column a week, stacked by what stands there, at that kind's fullest day.
 * The load is shown, never enforced: nothing here moves a planting.
 *
 * The benches are edited on the Set-up tab, always open, with the room they give in a line above them.
 * Every change is one step and can be undone.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, E = root.LRFEngine, T = root.LRFTrays, N = root.LRFNursery;
  const { h, s, clear, num, day } = UI;
  const d = iso => E.s2d(iso);
  // In the order they are stacked. The colours are the chart palette's, validated as neighbours in this order.
  const KINDS = [['live', 'Live trays'], ['tray', 'Seedling trays'], ['rockwool', 'Tower seedlings'], ['pot', 'Potted seedlings'], ['crate', 'Sheltered crates']];
  const POOL_WORD = { heated: 'under heat', unheated: 'on unheated benches', outside: 'outside' };
  const dayName = date => UI.dayLong(date).replace(/, \d{4}$/, '');
  const plural = (n, one, many) => `${num(n)} ${n === 1 ? one : many || one + 's'}`;
  /** The week a figure is for, in the words Tasks uses: "this week", "next week", "last week", else "week of May 4". `monday` is a Monday's text. */
  function weekName(monday) {
    const cur = T.monday(App.today()), plus = n => E.d2s(E.addDays(d(cur), n));
    return monday === cur ? 'this week' : monday === plus(7) ? 'next week' : monday === plus(-7) ? 'last week' : `week of ${day(d(monday))}`;
  }
  let tipTimer = null, refocus = null, newHouse = null;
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

  /** One kind of bench through the season. */
  /** Show the sowings behind the selected pool's peak day. Shared trays are counted once per batch. */
  function weekDetail(week, kind) {
    const eng = App.seenEngine(), peak = week.pools?.[kind], date = peak?.date || d(week.week);
    const row = eng.benchDay(date, true), pool = row.pools[kind], batches = new Map();
    for (const item of row.items) {
      const sowing = item.r.sowing, group = (item.kind === 'tray' || item.kind === 'rockwool') && sowing?.trayGroup;
      const id = JSON.stringify([item.kind, group?.id || sowing?.batchId || item.p.id]);
      let batch = batches.get(id);
      if (!batch) {
        batch = {kind:item.kind, n:0, here:0, members:[]};
        batches.set(id,batch);
      }
      batch.n += item.n;
      const spaces = item.space[kind];
      if (spaces <= 0.000001) continue;
      batch.here += spaces;
      const variety = eng.variety(item.p.varietyId), crop = eng.crop(item.p.cropId);
      batch.members.push({name:[crop?.name, variety?.name].filter(Boolean).join(' · '), from:item.r.sow || item.r.field, to:item.release,
        bed:App.bedLabel(item.r.b), spaces});
    }
    const list = [...batches.values()].filter(b => b.here > 0).sort((a,b)=>b.here-a.here);
    const units = {pot:['pot carrier','pot carriers'], rockwool:['rockwool tray','rockwool trays'], live:['live tray','live trays'], crate:['crate','crates'], tray:['plug tray','plug trays']};
    const dialog = h('dialog.dialog.wide', {'aria-label':'Bench occupancy', dataset:{hook:'bench-week-details'}}, h('h2', N.kindName(kind) + ' · week of ' + day(d(week.week))),
      h('p', dayName(date) + ' · ' + num(pool.used,1) + ' of ' + num(pool.cap,1) + ' tray spaces'),
      list.length ? list.map(b => {
        const whole = Math.ceil(b.n - 1e-9), names = [...new Set(b.members.map(x=>x.name))].join(', ');
        return h('details', h('summary', names + ' · ' + num(b.here,1) + ' spaces here · ' + plural(whole,...units[b.kind]) + ' in batch'),
          h('ul',b.members.map(m=>h('li',m.name + ' · ' + m.bed + ' · nursery start ' + day(m.from) + ' · leaves nursery ' + day(m.to) + ' · ' + num(m.spaces,1) + ' spaces here'))));
      }) : h('p','No sowings occupy these benches this week.'),
      h('div.dialog-actions',h('button.btn.primary',{type:'button',onclick:()=>dialog.close()},'Done')));
    dialog.addEventListener('close',()=>dialog.remove(),{once:true});
    document.body.append(dialog); dialog.showModal();
  }
  /** The top of a kind's scale: the most it is asked for or holds, up to a round figure; and the round figure it is ruled by. */
  function scaleOf(fig, kind) {
    const top = Math.max(fig.pools[kind].cap, ...fig.weeks.map(w => (w.pools && w.pools[kind] ? Math.max(w.pools[kind].used, w.pools[kind].cap) : 0)));
    const unit = top > 400 ? 200 : top > 160 ? 100 : top > 60 ? 50 : top > 20 ? 10 : 5;
    return { unit, yMax: Math.max(unit, Math.ceil(top * 1.06 / unit) * unit) };
  }
  const PLOT = { glance: 144, strip: 80, least: 48 };
  /**
   * A chart in its wrap, drawn at the width it is given on the page and drawn again when that changes. It is never stretched to
   * fit, so its type is the page's own sizes, and the charts of one page share their margins: a week stands in one place down them.
   */
  function fitted(fig, kind, low) {
    const tip = h('div.bn-tip', { hidden: true, role: 'status' }), wrap = h('div.bn-chart-wrap', chart(fig, kind, tip, low, 980), tip);
    let width = 980;
    if (typeof root.ResizeObserver === 'function') new root.ResizeObserver(() => {
      const w = Math.floor(wrap.clientWidth);
      if (!w || w === width) return;
      width = w;
      const old = wrap.querySelector('.bn-chart'), held = old.contains(document.activeElement) ? document.activeElement.dataset.week : null;
      const next = chart(fig, kind, tip, low, w);
      tip.hidden = true; old.replaceWith(next);
      if (held) { const col = next.querySelector(`[data-week="${held}"]`); if (col) col.focus({ preventScroll: true }); }
    }).observe(wrap);
    return wrap;
  }
  /** low: 'glance' on Bench room, where every kind is drawn to the heated benches' scale (a tray space is as tall on each); 'strip' on Live trays, with only the baseline and the top ruled. */
  function chart(fig, kind, tip, low, W) {
    const pool = fig.pools[kind], main = kind === 'heated', weeks = fig.weeks, { unit, yMax } = scaleOf(fig, kind);
    const M = { l: 36, r: 88, t: 12, b: 22 }, plotW = W - M.l - M.r;
    const plotH = low === 'strip' ? PLOT.strip : main || !fig.shown.includes('heated') ? PLOT.glance : Math.max(PLOT.least, Math.round(PLOT.glance * yMax / scaleOf(fig, 'heated').yMax)), H = plotH + M.t + M.b;
    const at = w => (w.pools ? w.pools[kind] : null), filled = p => !!p && p.used > 1e-9;
    const step = low === 'strip' ? yMax : Math.max(unit, Math.ceil(yMax / (plotH < 80 ? 2 : 3) / unit) * unit);
    const band = plotW / weeks.length, barW = Math.max(3, Math.min(24, band - 3)), y = v => M.t + plotH - v / yMax * plotH, x = i => M.l + i * band + (band - barW) / 2;
    const isOver = p => p.cap > 0 && p.over > 0.05;
    const svg = s('svg.bn-chart', { viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: 'group', 'data-pool': kind, 'aria-label': `Tray spaces wanted ${POOL_WORD[kind]} each week${pool.cap ? `, against the ${num(pool.cap)} those benches hold` : ''}. Arrow keys move between weeks.` });
    for (let v = 0; v <= yMax; v += step) svg.append(s('line.bn-grid', { x1: M.l, x2: W - M.r, y1: y(v), y2: y(v) }), s('text.bn-tick', { x: M.l - 7, y: y(v) + 3.5, 'text-anchor': 'end' }, num(v)));
    const here = weeks.findIndex(w => w.week === T.monday(E.d2s(App.state.date)));
    if (here >= 0) svg.append(s('rect.bn-now', { x: M.l + here * band, y: M.t, width: band, height: plotH }));   // behind the columns, so their colours stay the key's
    let month = -1;
    weeks.forEach((w, i) => { const m = d(w.week).getMonth(); if (m !== month && (i === 0 || d(w.week).getDate() <= 7)) { month = m; svg.append(s('text.bn-tick', { x: M.l + i * band, y: H - 8 }, UI.MONTHS[m])); } });
    const now = T.monday(E.d2s(App.state.date)), cols = [], start = Math.max(0, weeks.findIndex(w => w.week === now));
    weeks.forEach((w, i) => {
      const p = at(w), on = filled(p), ofCap = on && p.cap ? ` of ${num(p.cap)}` : '';
      // One stop for the keyboard: the planning week's column takes focus and the arrow keys walk the rest.
      const g = s('g.bn-col' + (w.week === now ? '.now' : ''), { tabindex: i === start ? 0 : -1, role: 'button', 'aria-haspopup':'dialog', dataset:{hook:'bench-week'}, 'data-week':w.week, 'aria-label': on ? `Week of ${day(d(w.week))}: ${num(p.used, 1)}${ofCap} tray spaces in use${isOver(p) ? `, ${num(p.over, 1)} more than the benches hold` : ''}` : `Week of ${day(d(w.week))}: benches empty` });
      let base = 0;
      const parts = on ? KINDS.filter(([k]) => p[k] > 1e-9) : [];
      parts.forEach(([k], n) => {
        const y1 = y(base + p[k]), y0 = y(base), last = n === parts.length - 1, ht = Math.max(1, y0 - y1 - (n ? 2 : 0)), r = last ? Math.min(4, barW / 2, ht) : 0, left = x(i), bottom = y1 + ht;
        // a 2px gap of surface between segments; only the top of the column is rounded
        g.append(s('path.bn-seg', { 'data-kind': k, d: `M${left},${bottom}V${y1 + r}Q${left},${y1} ${left + r},${y1}H${left + barW - r}Q${left + barW},${y1} ${left + barW},${y1 + r}V${bottom}Z` }));
        base += p[k];
      });
      if (on && isOver(p)) g.append(s('text.bn-over', { x: x(i) + barW / 2, y: y(p.used) - 5, 'text-anchor': 'middle' }, '▲'));
      g.append(s('rect.bn-hit', { x: M.l + i * band, y: M.t, width: band, height: plotH }));
      const show = () => {
        clearTimeout(tipTimer);
        clear(tip).append(h('b', `Week of ${day(d(w.week))}`), h('small', on ? `fullest on ${dayName(p.date)}` : 'benches empty'));
        if (on) {
          for (const [k, label] of KINDS) if (p[k] > 1e-9) tip.append(h('span.bn-tip-row', h('i', { 'data-kind': k }), h('strong', num(p[k], 1)), label));
          tip.append(h('span.bn-tip-row.total', h('i'), h('strong', num(p.used, 1)), p.cap ? `of ${num(p.cap)} tray spaces` : 'tray spaces'),
            !p.cap ? null : isOver(p) ? h('span.bn-tip-over', `▲ ${num(p.over, 1)} more than the benches hold`) : h('span.bn-tip-room', `${num(p.cap - p.used, 1)} free`));
        }
        if (main && w.row && w.row.floorCrates) tip.append(h('span.bn-tip-room', `${num(w.row.floorCrates)} sheltered crates on the floor`));
        const box = svg.getBoundingClientRect(), host = svg.parentElement.getBoundingClientRect(), cx = box.left - host.left + (M.l + (i + 0.5) * band) / W * box.width;
        tip.hidden = false;
        tip.style.left = Math.max(4, Math.min(host.width - tip.offsetWidth - 4, cx + 14 + tip.offsetWidth > host.width ? cx - tip.offsetWidth - 14 : cx + 14)) + 'px';
        tip.style.top = '8px';
      };
      const hide = () => { tipTimer = setTimeout(() => { tip.hidden = true; }, 80); };
      g.addEventListener('pointerenter', show); g.addEventListener('pointerleave', hide); g.addEventListener('focus', show); g.addEventListener('blur', hide);
      const openWeek = () => { App.setDate(d(w.week)); weekDetail(w, kind); };
      g.addEventListener('click', openWeek);
      g.addEventListener('keydown', e => {
        const to = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? weeks.length - 1 : -1;
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openWeek(); return; }
        if (to < 0 || to >= weeks.length) return;
        e.preventDefault(); g.setAttribute('tabindex', -1); cols[to].setAttribute('tabindex', 0); cols[to].focus();
      });
      cols.push(g); svg.append(g);
    });
    // what the benches hold: a line across, named at its end
    if (pool.cap) svg.append(s('line.bn-cap', { x1: M.l, x2: W - M.r + 4, y1: y(pool.cap), y2: y(pool.cap) }), s('text.bn-cap-label', { x: W - M.r + 8, y: y(pool.cap) - 3 }, `${num(pool.cap)} spaces`), s('text.bn-tick', { x: W - M.r + 8, y: y(pool.cap) + 10 }, 'benches hold'));
    return svg;
  }

  // ── what the season reads as, one line for each kind of bench ──
  function poolLine(fig, kind) {
    const pool = fig.pools[kind], t = pool.tightest, benches = pool.benches ? `${plural(pool.benches, 'bench', 'benches')} · ${num(pool.cap)} tray spaces` : 'no bench listed';
    const share = k => (t && t.used ? Math.round(t[k] / t.used * 100) : 0);
    let reading, state = '';
    if (!t || !(t.used > 1e-9)) reading = 'Nothing stands here this season.';
    else if (!pool.cap) reading = `No room to measure against. The most wanted on one day is ${num(t.used, 1)} tray spaces, on ${dayName(t.date)}.`;
    else if (pool.over.length) { state = 'over'; reading = `Over in ${plural(pool.over.length, 'week')}, worst on ${dayName(t.date)}: ${num(t.used, 1)} tray spaces wanted, ${num(t.cap)} there${kind === 'heated' && t.live ? `. Live trays are ${share('live')}% of that day’s load` : ''}.`; }
    else if (t.cap - t.used < 0.05) { state = 'full'; reading = `Full at its fullest, on ${dayName(t.date)}: ${num(t.used, 1)} of ${num(t.cap)} tray spaces${kind === 'outside' ? '. What does not fit stays under heat' : kind === 'unheated' ? '. What hardens off and does not fit goes outside, or stays under heat' : ''}.`; }
    else { state = 'ok'; reading = `Room to spare all season. The fullest day is ${dayName(t.date)}: ${num(t.used, 1)} of ${num(t.cap)} tray spaces.`; }
    return h('li', { dataset: { pool: kind, state } }, h('b', N.kindName(kind)), h('span.bn-pool-room', benches), h('span.bn-pool-reading', reading));
  }
  /** Hardening off: how long, how much at the most, and where it stands. */
  function hardenLine(fig) {
    const hd = fig.hardening, days = fig.hardenDays;
    if (!days) return h('li', { dataset: { pool: 'harden' } }, h('b', 'Hardening off'), h('span.bn-pool-room', 'not planned'), h('span.bn-pool-reading', 'Seedlings stay under cover until they are planted. Set the days under Benches.'));
    if (!(hd.most > 1e-9)) return null;
    const out = fig.room.outside, cool = fig.room.unheated;
    const takers = cool && out ? 'The unheated benches, then those outside,' : cool ? 'The unheated benches' : 'The benches outside';
    const where = !out && !cool ? 'No bench is listed outside or without heat, so they are counted under heat until they are planted.'
      : hd.inside > 0.05 ? `${takers} take what they have room for; up to ${num(hd.inside, 1)} tray spaces stay under heat (${dayName(hd.insideOn)}).`
      : `${takers} take all of it.`;
    return h('li', { dataset: { pool: 'harden' } }, h('b', 'Hardening off'), h('span.bn-pool-room', `${plural(days, 'day')} before planting out`), h('span.bn-pool-reading', `Up to ${num(hd.most, 1)} tray spaces at once, on ${dayName(hd.on)}. ${where}`));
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
      h('div.bn-edit-foot', option('bnHarden', fig.hardenDays, 'Hardening off', 'days before planting out', 'harden', v => `Hardening off starts ${v} days before planting out`, 0, 21)),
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
  const toSetup = () => { if (root.LRFTraysView) root.LRFTraysView.open('setup'); };
  /** Bench room: a line for each kind of bench, a low chart for each (an at-a-glance strip; the benches drawn below carry the detail), and where the room is. The benches are changed on Set-up. */
  function room() {
    const fig = figures(), used = fig.benches.filter(b => b.active);
    const charts = fig.weeks.length ? fig.shown.map(kind => h('div.bn-pool', { dataset: { pool: kind } }, fig.shown.length > 1 ? h('h4', N.kindName(kind)) : null, fitted(fig, kind, 'glance'))) : [];
    const areas = new Map();
    for (const b of used) { const key = b.area || 'In no house', row = areas.get(key) || { benches: 0, cap: 0 }; row.benches++; row.cap += b.cap; areas.set(key, row); }
    return h('section.bn', { id: 'bnRoom' },
      h('div.bn-head', h('h3', 'Through the season'),
        h('span.bn-count', used.length ? `${plural(used.length, 'bench', 'benches')} · ${num(used.reduce((n, b) => n + b.cap, 0))} tray spaces` : 'no bench listed'),
        h('button.btn.small', { type: 'button', id: 'bnEdit', title: 'The benches, hardening off and what stands on the unheated benches are on the Set-up tab', onclick: toSetup }, fig.benches.length ? 'Edit benches and rules' : 'Add benches')),
      poolLines(fig),
      fig.weeks.length ? h('div.bn-legend', fig.kinds.map(([k, label]) => h('span', h('i', { 'data-kind': k }), label))) : null,
      charts.length ? h('div.bn-glance', charts) : null,
      areas.size ? h('dl.bn-facts', h('dt', 'Where the room is'), h('dd.bn-where', [...areas].map(([name, a]) => h('span', h('b', name), ` ${plural(a.benches, 'bench', 'benches')}, ${num(a.cap)} tray spaces`)))) : null);
  }
  // ── the benches on the day in hand: each house a floor seen from above, each bench to scale, with the trays the day's count puts on it ──
  const STAND_ONE = { live: 'live tray', tray: 'seedling tray', rockwool: 'rockwool tray', pot: 'pot carrier', crate: 'crate' };
  const STAND_TAG = { rockwool: ' · tower', pot: ' · potted' };
  // What lies over a tray's colour, as cells across and down a tray that stands upright: the plastic between a plug tray's cells,
  // a rockwool sheet round its seedlings, a carrier round its pots. A live tray is its colour alone.
  const MARKS = { tray: [3, 6, 0.1], rockwool: [3, 6, 0.27], pot: [2, 4, 0.4] };
  const FLOOR_HELP = 'Each bench is drawn to scale, with a place for every tray it holds and a tray on each place taken, coloured by its kind as on the chart above. '
    + 'Point at a crop, or press it, to see its trays. The day’s count fills the benches of each kind in the order of the list on Set-up, live trays first. '
    + 'The planner counts room by kind of bench: it does not record which tray stands on which bench.';
  let floorPick = null;   // the crop whose trays are kept lit, while the page is open
  /** One mark: a cell of `w` by `hgt`, with the plastic round a plug cell or round a seedling or pot cut out of it. */
  function markPath(kind, w, hgt, part) {
    const cell = `M0 0H${w}V${hgt}H0Z`;
    if (kind === 'tray') return `${cell}M${w * part} ${hgt * part}H${w * (1 - part)}V${hgt * (1 - part)}H${w * part}Z`;
    const rx = w * part;
    const ry = hgt * part;
    return `${cell}M${w / 2 - rx} ${hgt / 2}a${rx} ${ry} 0 1 0 ${rx * 2} 0a${rx} ${ry} 0 1 0 ${-rx * 2} 0Z`;
  }
  /** The marks, made once for the section: each in two turns, for a tray that lies along the bench and one that lies across it. */
  function floorMarks() {
    const defs = s('defs');
    for (const [kind, [nx, ny, part]] of Object.entries(MARKS)) {
      for (const turned of [false, true]) {
        const w = 1 / (turned ? ny : nx);
        const hgt = 1 / (turned ? nx : ny);
        const mark = s('path', { 'fill-rule': 'evenodd', d: markPath(kind, w, hgt, part) });
        const units = { patternUnits: 'objectBoundingBox', patternContentUnits: 'objectBoundingBox' };
        defs.append(s('pattern.bnf-mark', { id: `bnf-${kind}-${turned ? 'w' : 't'}`, 'data-kind': kind, width: w, height: hgt, ...units }, mark));
      }
    }
    return s('svg.bnf-defs', { width: 0, height: 0, 'aria-hidden': 'true' }, defs);
  }
  /** One tray from above: its plastic, what grows in it, and the mark of its kind. Its colour is its kind's, as on the chart above. */
  function trayDrawing(box, stand, key, turned) {
    const rim = Math.min(box.width, box.height) * 0.1;
    const inner = { x: box.x + rim, y: box.y + rim, width: box.width - rim * 2, height: box.height - rim * 2, rx: rim * 0.5 };
    const tray = s('g.bnf-tray', { 'data-kind': stand, 'data-key': key }, s('rect.bnf-body', { ...box, rx: rim * 1.6 }), s('rect.bnf-in', inner));
    if (MARKS[stand]) tray.append(s('rect', { ...inner, fill: `url(#bnf-${stand}-${turned ? 'w' : 't'})` }));
    return tray;
  }
  /**
   * What is drawn of a bench: the trays it holds, laid as LRFNursery.benchGrid says, `long` by `wide` feet from the first tray's
   * edge to the last's. A bench out of use, or one that holds nothing, is drawn at its own size.
   */
  function benchSize(b) {
    const grid = N.benchGrid(b.w, b.l, b.cap);
    if (!b.active || !grid.across) return { grid: null, gap: 0, long: b.l, wide: b.w };
    const gap = Math.min(grid.sw, grid.sl) * 0.08;
    return { grid, gap, long: grid.along * grid.sl - gap * 2, wide: grid.across * grid.sw - gap * 2 };
  }
  /**
   * One bench from above, its length across the page: a white top with the same margin all round its trays, and inside it, to
   * scale, a place for every tray the bench holds with a tray on each place taken, from the left.
   */
  function benchDrawing(b) {
    const { grid, gap, long, wide } = benchSize(b);
    const svg = s('svg.bnf-top', { viewBox: `0 0 ${long} ${wide}`, style: { width: `calc(${long} * var(--bnf-ft))` }, 'aria-hidden': 'true' });
    const board = h('div.bnf-board', svg);
    if (!grid) return board;
    const lots = [];
    for (const [stand, n, key] of b.parts) {
      for (let i = 0; i < n; i++) lots.push([stand, key]);
    }
    for (let i = 0; i < b.cap; i++) {
      const col = Math.floor(i / grid.across);
      const line = i % grid.across;
      const lot = lots[i];
      const box = { x: col * grid.sl, y: line * grid.sw, width: grid.sl - gap * 2, height: grid.sw - gap * 2 };
      svg.append(lot ? trayDrawing(box, lot[0], lot[1], grid.sl > grid.sw) : s('rect.bnf-place', { ...box, rx: gap * 1.6 }));
    }
    return board;
  }
  const FLOOR_PAD = 48;   // a floor's padding, both sides: twice .bnf-house's padding in css/app.css
  const BENCH_GAP = 24;   // the gap between benches: .bnf-benches' gap in css/app.css
  const BENCH_PAD = 24;   // a bench top's margin, both sides: twice .bnf-board's padding in css/app.css
  /**
   * One scale for every bench, in pixels a foot (LRFNursery.benchScale): a floor's benches in one row where that leaves them
   * large enough to read, else in two or three. The rows are the page's own wrapping. A bench is never narrower than the name
   * over it, so that is measured. Set once the section is on the page and again when its size changes; the section's width does
   * not follow the scale, and nothing is written when the scale is already right, so the observer settles.
   */
  let floorObs = null;
  function fitFloors(section) {
    if (floorObs) {
      floorObs.disconnect();
      floorObs = null;
    }
    const captionMin = cap => {
      if (!cap) return 0;
      const kids = [...cap.children];
      if (!kids.length) return cap.scrollWidth;
      return Math.ceil(kids.reduce((sum, el) => sum + el.getBoundingClientRect().width, 0)) + 16;
    };
    const fit = () => {
      if (!section.isConnected) {
        if (floorObs) {
          floorObs.disconnect();
          floorObs = null;
        }
        return;
      }
      const width = section.clientWidth - FLOOR_PAD;
      if (width <= 0) return;
      const floors = [];
      for (const floorEl of section.querySelectorAll('.bnf-house')) {
        const feet = floorEl.dataset.feet ? floorEl.dataset.feet.split(' ').map(Number) : [];
        const captions = [...floorEl.querySelectorAll('.bnf-bench figcaption')];
        floors.push(feet.map((x, i) => ({ feet: x, min: captionMin(captions[i]) })));
      }
      const foot = `${N.benchScale(floors, width - 1, BENCH_PAD, BENCH_GAP)}px`;
      if (section.style.getPropertyValue('--bnf-ft') !== foot) section.style.setProperty('--bnf-ft', foot);
    };
    section.style.setProperty('--bnf-ft', '20px');
    queueMicrotask(fit);
    if (typeof ResizeObserver === 'function') {
      floorObs = new ResizeObserver(fit);
      floorObs.observe(section);
    }
  }
  /** What the day's count is made of, by kind of bench and by crop and stand: { heated: [{ stand, key, n }] … }, with the crops' names by key. */
  function floorLoads(eng, row) {
    const loads = { heated: new Map(), unheated: new Map(), outside: new Map() };
    const crops = new Map();
    for (const item of row.items) {
      const crop = eng.crop(item.p.cropId);
      const key = `${item.kind}|${item.p.cropId}`;
      crops.set(key, crop ? crop.name : 'A crop no longer in the library');
      for (const kind of N.KIND_IDS) {
        const n = item.space[kind];
        if (!(n > 1e-9)) continue;
        const lot = loads[kind].get(key) || { stand: item.kind, key, n: 0 };
        lot.n += n;
        loads[kind].set(key, lot);
      }
    }
    const out = {};
    for (const kind of N.KIND_IDS) out[kind] = [...loads[kind].values()];
    return { loads: out, crops };
  }
  /** One kind of bench on the line of figures: a dot for how it stands, what it holds, and the room left or the room short. */
  function floorFigure(kind, k) {
    const state = k.over > 0 ? 'over' : k.cap && k.used >= k.cap ? 'full' : k.cap ? 'ok' : '';
    let word = k.cap ? `${num(k.free)} free` : '';
    if (state === 'full') word = 'full';
    if (state === 'over') word = k.cap ? `over by ${num(k.over)}` : 'no bench listed';
    const held = k.cap ? `${num(k.used)} of ${num(k.cap)}` : num(k.used);
    return h('span', { dataset: { state } }, h('i', { 'aria-hidden': 'true' }), `${N.kindName(kind)} `, h('b', held), word ? ` · ${word}` : '');
  }
  /** One bench: its name and what it holds over its drawing. Its name for a screen reader says what its hover text says. */
  function benchFigure(b, nameOf) {
    const what = b.parts.map(([stand, n, key]) => `${nameOf(key) ? nameOf(key) + ', ' : ''}${plural(n, STAND_ONE[stand])}`).join(' · ');
    const holds = b.active ? `holds ${num(b.cap)}` : b.closed ? 'closed on this day' : 'out of use';
    const say = `${b.name} · ${b.w} × ${b.l} ft · ${holds}`;
    const attrs = { title: what ? `${say}\n${what}` : say, 'aria-label': what ? `${say}: ${what}` : say, dataset: b.active ? { bench: b.id } : { bench: b.id, state: 'off' } };
    const caption = h('figcaption', h('b', b.name), h('span', b.active ? `${num(b.used)} / ${num(b.cap)}` : b.closed ? 'closed' : 'out of use'));
    return h('figure.bnf-bench', attrs, caption, benchDrawing(b));
  }
  /** One house's floor for one kind of bench: its name, what it holds of its room, and its benches. */
  function houseFloor(kind, name, list, many, nameOf) {
    const used = list.reduce((n, b) => n + b.used, 0);
    const cap = list.reduce((n, b) => n + (b.active ? b.cap : 0), 0);
    // benches in no house are headed by their kind
    const title = name || N.kindName(kind);
    const kindWord = name && many ? h('span.bnf-kind', N.kindName(kind)) : null;
    const meter = () => h('span.bnf-meter', { 'aria-hidden': 'true' }, h('i', { style: { width: `${Math.min(100, used / cap * 100)}%` } }));
    const room = cap ? h('span.bnf-room', h('b', num(used)), ` of ${num(cap)}`, meter()) : null;
    const benches = list.length ? h('div.bnf-benches', list.map(b => benchFigure(b, nameOf))) : null;
    return h('div.bnf-house', { dataset: { pool: kind, feet: list.map(b => benchSize(b).long).join(' ') } }, h('div.bnf-house-head', h('h4', title), kindWord, room), benches);
  }
  /** Whether an outside bench with seasonal from/to dates is open on `date` (matches engine benchOpen). */
  function isBenchOpenOn(sp, date) {
    if (!sp || sp.active === false) return false;
    const part = v => (/^\d{2}-\d{2}$/.test(String(v || '')) ? String(v) : v && E.validDate(E.s2d(v)) ? String(v).slice(5) : '');
    const md = E.d2s(date).slice(5), from = part(sp.from), to = part(sp.to);
    return from && to && from > to ? (md >= from || md <= to) : (!from || md >= from) && (!to || md <= to);
  }
  /**
   * On the benches: the day in hand, bench by bench. The count is the engine's, by kind of bench and by crop; which bench a tray stands
   * on is not recorded, so the benches of a kind are filled in the order of the list (LRFNursery.floor) and the "?" says so.
   * With no bench listed there is nothing to draw: Bench room above says to add them.
   */
  function floor() {
    const eng = App.seenEngine();   // the plan as drawn: with Towers or Crates and containers off (#355), their trays and crates are not on a bench
    const date = App.state.date;
    const row = eng.benchDay(date, true);
    const { loads, crops } = floorLoads(eng, row);
    const rawSpaces = new Map((((App.state.plan.nursery && App.state.plan.nursery.spaces) || [])).filter(Boolean).map(sp => [sp.id, sp]));
    const datedList = eng.benchList().map(b => {
      if (!b.active || b.kind !== 'outside') return b;
      const sp = rawSpaces.get(b.id);
      return sp && !isBenchOpenOn(sp, date) ? { ...b, active: false, closed: true } : b;
    });
    const set = N.floor(datedList, row.pools, loads);
    if (!set.benches.length) return null;
    const shown = N.KIND_IDS.filter(k => set.benches.some(b => b.kind === k) || set.kinds[k].used > 0);
    const nameOf = key => crops.get(key) || '';
    const label = lot => (nameOf(lot.key) ? nameOf(lot.key) + (STAND_TAG[lot.stand] || '') : KINDS.find(x => x[0] === lot.stand)[1]);
    const section = h('section.bnf', { id: 'bnFloor' });
    /** Point at a crop and its trays stand out on every bench. */
    const light = key => {
      section.classList.toggle('lit', !!key);
      for (const el of section.querySelectorAll('.bnf-top .bnf-tray')) el.classList.toggle('hot', !!key && el.dataset.key === key);
    };
    // one line of figures: each kind of bench, how it stands and what it holds
    const figures = h('p.frame-figs.bnf-figs', shown.map(kind => floorFigure(kind, set.kinds[kind])));
    // what stands there, the largest lots first
    const lots = new Map();
    for (const b of set.benches) {
      for (const [stand, n, key] of b.parts) lots.set(key, { stand, key, n: ((lots.get(key) || {}).n || 0) + n });
    }
    const all = [...lots.values()].sort((x, y) => y.n - x.n);
    const rest = all.slice(10);
    if (floorPick && !lots.has(floorPick)) floorPick = null;
    // a crop is a filter pill: pointed at, its trays stand out; pressed, they stay so until it is pressed again
    const press = key => {
      floorPick = floorPick === key ? null : key;
      for (const el of section.querySelectorAll('.bnf-lot')) el.setAttribute('aria-pressed', String(el.dataset.key === floorPick));
      light(floorPick);
    };
    const pill = lot => h('button.chip.bnf-lot', {
      type: 'button', 'aria-pressed': String(floorPick === lot.key), dataset: { key: lot.key, hook: 'bench-floor-crop' }, title: plural(lot.n, STAND_ONE[lot.stand]),
      onpointerenter: () => light(lot.key), onpointerleave: () => light(floorPick), onfocus: () => light(lot.key), onblur: () => light(floorPick), onclick: () => press(lot.key),
    }, label(lot), h('small', num(lot.n)));
    const more = rest.length ? h('span.bnf-more', { title: rest.map(lot => `${label(lot)} ${num(lot.n)}`).join(' · ') }, `+ ${plural(rest.length, 'more crop')}`) : null;
    const lotLine = all.length ? h('div.bnf-lots', { role: 'group', 'aria-label': 'Show one crop’s trays' }, all.slice(0, 10).map(pill), more) : '';
    // a floor for each house, by kind of bench
    const floors = [];
    for (const kind of shown) {
      const houses = new Map();
      for (const b of set.benches.filter(x => x.kind === kind)) houses.set(b.area || '', [...(houses.get(b.area || '') || []), b]);
      for (const [name, list] of houses) floors.push(houseFloor(kind, name, list, shown.length > 1, nameOf));
    }
    // what the picture cannot show: a count with no bench, and what hardens off but stays in
    const notes = [];
    for (const kind of shown.filter(k => set.kinds[k].over > 0)) {
      const over = set.kinds[kind].over;
      notes.push(h('p.bnf-over', h('i', { 'aria-hidden': 'true' }), `${N.kindName(kind)}: ${plural(over, 'tray space')} ${over === 1 ? 'has' : 'have'} no bench.`));
    }
    if (row.hardenIn > 0.05) notes.push(h('p.bnf-note', `${num(row.hardenIn, 1)} tray ${row.hardenIn === 1 ? 'space' : 'spaces'} under heat are hardening off, and stay in for want of room outside.`));
    // a key of the tray kinds drawn
    const forms = KINDS.filter(([stand]) => set.benches.some(b => b.parts.some(x => x[0] === stand)));
    const sample = stand => s('svg.bnf-sample', { viewBox: '0 0 1 2', 'aria-hidden': 'true' }, trayDrawing({ x: 0, y: 0, width: 1, height: 2 }, stand, '', false));
    const legend = forms.length ? h('div.bnf-legend', { role: 'group', 'aria-label': 'What each kind of tray looks like' }, forms.map(([stand, name]) => h('span', sample(stand), name))) : null;
    // a tray pointed at lights every tray of its crop
    const trayAt = e => e.target.closest && e.target.closest('.bnf-top .bnf-tray');
    section.addEventListener('pointerover', e => {
      const tray = trayAt(e);
      if (tray) light(tray.dataset.key);
    });
    section.addEventListener('pointerout', e => {
      if (trayAt(e)) light(floorPick);
    });
    const step = n => () => App.setDate(E.addDays(date, n));
    const stepper = h('span.tr-stepper', { role: 'group', 'aria-label': 'The day shown', dataset: { hook: 'bench-floor-day' } },
      h('button.icon-btn', { type: 'button', 'aria-label': 'Back one day', onclick: step(-1) }, '‹'),
      h('b', dayName(date)),
      h('button.icon-btn', { type: 'button', 'aria-label': 'Forward one day', onclick: step(1) }, '›'));
    const help = UI.help(null, null, [['On the benches', FLOOR_HELP]], { label: 'How the benches are filled', hook: 'bench-floor-help', card: { hook: 'bench-floor-help-card' } });
    section.append(h('div.bnf-head', h('h3', 'On the benches'), stepper, figures, help), floorMarks(), lotLine, h('div.bnf-floors', floors), h('div.bnf-foot', h('div.bnf-notes', notes), legend));
    light(floorPick);
    fitFloors(section);
    return section;
  }
  /** Set-up: the room these benches give, then the benches, then the rules for what stands where, each always open. */
  function setup() {
    const fig = figures();
    return comeBack(h('section.bn.bn-setup', { id: 'bnSetup' },
      h('div.bn-head', h('h3', 'The room these give')),
      poolLines(fig), benchesBox(fig), rulesBox(fig), countBox(fig)));
  }
  /** One line for a view that is about something else: what stands on the benches in the planning week, and the way to the Nursery. */
  function line() {
    const fig = figures(), now = T.monday(E.d2s(App.state.date)), wk = fig.weeks.find(w => w.week === now);
    const parts = fig.shown.map(kind => { const p = wk && wk.pools ? wk.pools[kind] : null; return p && (p.used > 1e-9 || p.cap) ? { kind, used: p.used, cap: p.cap, over: p.cap > 0 && p.over > 0.05 } : null; }).filter(Boolean);
    return h('p.bn-line', { id: 'bnLine', dataset: { state: parts.some(x => x.over) ? 'over' : '' } }, h('b', `On the benches${now === T.monday(App.today()) ? ' ' : ', '}${weekName(now)}`),
      parts.length ? parts.map(x => h('span', { dataset: { pool: x.kind } }, `${N.kindName(x.kind)} ${x.cap ? `${num(x.used, 0)} of ${num(x.cap)}` : `${num(x.used, 0)} tray spaces`}${x.over ? ' ▲' : ''}`)) : h('span', 'nothing'),
      h('button.link', { type: 'button', id: 'bnLineGo', dataset: { hook: 'bench-line-go' }, onclick: () => { if (root.LRFTraysView) root.LRFTraysView.open('room'); } }, 'Bench room, in Nursery'));
  }

  /**
   * The heated benches through the season as one low strip, for Live trays: weekly demand is typed there and the room it takes is
   * under heat, so the strip is drawn where the figure is typed. One line says how the benches stand (a dot and a word), then the
   * same chart as Bench room, lower. Nothing where nothing stands under cover.
   */
  function strip() {
    const fig = figures(), kind = 'heated', pool = fig.pools[kind], t = pool.tightest;
    if (!fig.weeks.length || !t || !(t.used > 1e-9)) return null;
    const live = t.used ? Math.round(t.live / t.used * 100) : 0, share = t.live > 1e-9 ? ` · live trays ${live}% of it` : '';
    let state = '', word, reading;
    if (!pool.cap) { word = 'No bench listed'; reading = `the most wanted is ${num(t.used, 0)} tray spaces, on ${dayName(t.date)}${share}`; }
    else if (pool.over.length) { state = 'over'; word = `Over in ${plural(pool.over.length, 'week')}`; reading = `worst on ${dayName(t.date)}: ${num(t.used, 0)} wanted, ${num(t.cap)} there${share}`; }
    else if (t.cap - t.used < 0.05) { state = 'full'; word = 'Full'; reading = `on ${dayName(t.date)}: ${num(t.used, 0)} of ${num(t.cap)}${share}`; }
    else { state = 'ok'; word = 'Room to spare'; reading = `fullest on ${dayName(t.date)}: ${num(t.used, 0)} of ${num(t.cap)} · ${num(t.cap - t.used, 0)} free${share}`; }
    return h('section.bn-strip', { id: 'bnStrip', dataset: { state, hook: 'bench-strip' } },
      h('div.bn-strip-head', h('h3', 'Heated benches'), h('span.bn-strip-state', h('i', { 'aria-hidden': 'true' }), h('b', word)), h('span.bn-strip-reading', reading), h('span.grow'),
        h('button.link', { type: 'button', id: 'bnStripGo', dataset: { hook: 'bench-strip-go' }, title: 'Every kind of bench, week by week', onclick: () => { if (root.LRFTraysView) root.LRFTraysView.open('room'); } }, 'Bench room')),
      fitted(fig, kind, 'strip'));
  }

  // ── what the season uses, less what is on the shelf ──
  function supplies() {
    const wool = App.shows().towers, crate = App.shows().crates;   // #355: a part switched off is not named
    const eng = App.seenEngine(), fig = figures(), sup = N.supplies(eng, App.planYear(), (App.state.plan.lrfNext || {}).supplies || null, fig);
    if (!sup.any) return null;
    const cuft = n => num(n, n > 0 && n < 0.1 ? 3 : 2);
    // one figure of his: shown is what he typed ('' where the page shows the round figure or nothing), said is the toast for what he types now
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
    const onHand = (r, unit) => cell(r, 'have', r.have ? String(r.have) : '', unit ? `${unit} on hand` : 'on hand', 1, '0', text => `${num(+text || 0, unit ? 2 : 0)}${unit ? ` ${+text === 1 ? unit.replace(/s$/, '') : unit}` : ''} on hand`);
    const mixEach = r => cell(r, 'mix', r.mixOwn ? String(r.mixEach) : '', 'cubic feet of mix one takes', 'any', r.mixDefault != null ? cuft(r.mixDefault) : 'cu ft',
      text => text === '' ? (r.mixDefault != null ? `back to ${cuft(r.mixDefault)} cu ft of mix each` : 'no figure for mix') : +text === 0 ? 'no mix counted' : `${cuft(+text)} cu ft of mix each`);
    const how = r => {
      const lines = r.how.map(x => h(x.aside ? 'small' : 'span', `${num(x.n)} ${x.text}${x.on ? ` (${day(x.on)})` : ''}`));
      if (r.pockets) {
        lines.push(h('small.bn-pick', `${r.pockets} pots per tray · `, h('button.link', { type: 'button', dataset: { hook: 'supply-carrier-setting' }, onclick: () => { App.setView('assume'); root.LRFAssume.setMode('start', null, '(farm)'); } }, 'Set carrier size…')));
      }
      return lines;
    };
    const body = h('tbody');
    for (const r of sup.rows) body.append(h('tr', { dataset: { supply: r.id } },
      h('td', h('b', r.name)), h('td.tr-fig', num(r.need)), h('td.bn-how', how(r)),
      h('td', onHand(r)), h('td.tr-fig.bn-buy', r.buy ? [num(r.buy), r.pack ? h('small.bn-pack', `${plural(r.pack.n, 'case')} of ${r.pack.size}`) : null] : h('span.tr-unset', '—')),
      h('td.bn-each', r.fills > 0 ? [mixEach(r), r.perBag ? h('small.bn-bag', { title: `One ${num(sup.mix.bag, 1)} cu ft bag fills about this many` }, `about ${num(r.perBag)} a bag`) : null] : null),
      h('td.tr-fig', r.fills > 0 ? (r.mixCuFt != null ? num(r.mixCuFt, 1) : h('span.tr-unset', '—')) : null)));
    const m = sup.mix, bag = `${num(m.bag, 1)} cu ft`;
    const mixHow = !m.of ? [h('span', 'Nothing in this plan takes mix.')] : !m.counted ? [h('span', 'Say how much mix one of each takes, in the column to the right, and it is added up here.')] : [
      h('span', `${plural(m.bags, 'bag')} of ${bag} (${m.product}, loose fill)`),
      m.crates.n ? h('small', `Crates take ${num(m.crates.cuFt, 0)} cu ft of it: ${plural(m.crates.n, 'crate')} counted, each filled fresh.`) : null,
      m.missing.length ? h('small', `Not counted, for want of a figure: ${m.missing.join(', ')}.`) : null];
    body.append(h('tr.bn-mix', { dataset: { supply: 'mix' } },
      h('td', h('b', 'Potting mix')), h('td.tr-fig', m.counted ? `${num(m.need, 0)} cu ft` : h('span.tr-unset', '—')), h('td.bn-how', mixHow),
      h('td', onHand({ id: 'mix', name: 'Potting mix', have: m.have }, 'bags')), h('td.tr-fig.bn-buy', m.counted && m.buy > 0 ? plural(m.buy, 'bag') : h('span.tr-unset', '—')),
      h('td'), h('td.tr-fig', m.counted ? num(m.need, 1) : h('span.tr-unset', '—'))));
    const reuseBox = h('label.bn-sup-check',
      h('input', { type: 'checkbox', checked: !!sup.reuseTrays, onchange: e => {
        const done = App.setSupply('reuseTrays', null, e.target.checked);
        if (!done) { e.target.checked = !!sup.reuseTrays; return; }
        if (done.changed) UI.toast(e.target.checked ? 'Plug trays & pots counted at peak concurrent use (reused).' : 'Plug trays & pots counted once per fill.', { label: 'Undo', run: App.undo });
      } }),
      h('span', h('b', 'Reuse plug trays & pots'), ' (count peak concurrent use; mix still counts every fill)'));
    const bagSizeIn = h('input.tr-n', { type: 'number', min: 0.1, max: 100, step: 0.1, value: m.bagOwn ? String(m.bag) : '', placeholder: String(N.BAG_CUFT), 'aria-label': 'Potting mix bag or bale size in cubic feet', title: 'Loose cubic feet per bag or compressed bale (e.g. 2.8, 3.8, or 6.5)', inputMode: 'decimal' });
    bagSizeIn.addEventListener('focus', () => bagSizeIn.select());
    bagSizeIn.addEventListener('keydown', e => { if (e.key === 'Enter') bagSizeIn.blur(); else if (e.key === 'Escape') { bagSizeIn.value = m.bagOwn ? String(m.bag) : ''; bagSizeIn.blur(); } });
    bagSizeIn.addEventListener('change', () => {
      const text = bagSizeIn.value.trim(), cur = m.bagOwn ? String(m.bag) : '';
      if (text === cur || (text !== '' && cur !== '' && +text === +cur)) return;
      const done = App.setSupply('bagCuFt', null, text);
      if (!done) { bagSizeIn.value = cur; return; }
      if (done.changed) UI.toast(text ? `Potting mix bag size set to ${num(+text, 2)} cu ft.` : `Potting mix bag size back to ${N.BAG_CUFT} cu ft.`, { label: 'Undo', run: App.undo });
    });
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
        h('label.bn-sup-field', h('span', 'Mix blend'), bagNameIn)),
      h('ul.bn-sup-notes',
        sup.reuseTrays
          ? h('li', h('b', 'Plug trays and pots'), ` are washed and reused, so they are counted at the most in use on one day. ${wool ? 'Live trays and rockwool are' : 'Live trays are'} still counted once.`)
          : h('li', h('b', and(['Plug trays', 'live trays', wool && 'rockwool', 'pots'])), ' are used once, so every one filled is one to buy.'),
        h('li', h('b', and(['Carrying trays', wool && 'the open trays under rockwool', crate && 'crates'])), ' come back, so they are counted at the most in use on one day.'),
        h('li', h('b', 'Mix'), ` is in cubic feet and bags of ${bag}. ${crate ? 'Each tray, pot and crate' : 'Each tray and pot'} starts from a round figure, in grey: type your own over it.`)),
      h('div.tr-scroll', h('table.as.bn-supplies', h('thead', h('tr', h('th', 'Supply'), h('th', 'Needed'), h('th', 'Counted as'), h('th', 'On hand'), h('th', 'To buy'), h('th', { title: `Cubic feet of potting mix one ${crate ? 'tray, pot or crate' : 'tray or pot'} takes` }, 'Mix each, cu ft'), h('th', 'Mix, cu ft'))), body)));
  }

  // openEditor is kept for what was written against the old toggle: the benches are the Set-up tab now, and shutting them is going back to Bench room.
  root.LRFBench = { figures, room, floor, setup, line, strip, supplies, KINDS, weekName, openEditor(on = true) { if (root.LRFTraysView) root.LRFTraysView.open(on ? 'setup' : 'room'); } };
})(window);
