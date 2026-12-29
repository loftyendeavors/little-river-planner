/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* The beds a crop is picked in (#1379), each lying from left to right with its plants where they stand: what to pick is in color from the bed's start,
 * the rest is pale, and where the crop is gone already the ground is bare. A bed that is opened shows its rows larger, and the grower marks which are
 * picked and how far.
 *
 *   LRFHarvestBed.list(o)       the beds under each other, by their numbers; towers, crates and pots, which have no rows, are one line for those that say the same
 *      o: { line, date, amount(n): in words, part, press(planting), moved() }
 *   LRFHarvestBed.part(x, stands, share)   the rows of a planting as the grower has them in hand: { x, rows, feet, done: [feet a row], to: [feet a row, 0
 *                               where it is not picked now] }. stands: LRFHarvestDay.ground's. share: how much of what is left there to begin with
 *   LRFHarvestBed.told(part)    { list: the rows as a harvest keeps them, share: of what was left, words: "3 rows to 8 ft" }
 *
 * Rows that end together have one white handle, which moves them together; a row pulled by itself has its own.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, P = root.LRFParts, H = root.LRFHarvestDay, Plants = root.LRFBedPlants, { h, num, day: said } = root.LRFUI;
  const HALF = 33;   // half the handle along its row (--np-half in css/page-harvest.css): it never hangs over an end
  const PALE = 0.24;   // a plant that is not picked now
  const untilOf = x => (x.last ? 'Last day' : `Until ${said(x.until).replace(' ', '\u00a0')}`);
  const varietyOf = x => App.state.engine.variety(x.p.varietyId), nameOf = x => varietyOf(x)?.name || '';
  const numberOf = bed => String(bed.bed || '').replace(/\s*\(\d{4}\)$/, '');

  // ── a bed's rows in hand ──
  const stepOf = feet => (feet >= 10 ? 1 : 0.5);
  function part(x, stands, share = 1) {
    const { rows, feet, done } = stands, step = stepOf(feet), left = done.reduce((n, d) => n + feet - d, 0);
    let ends = feet;
    // as far along every row as gives what is wanted: rows already picked further stay as they are
    if (share < 1) for (ends = step; ends < feet && done.reduce((n, d) => n + Math.max(0, ends - d), 0) < left * share - 1e-6;) ends += step;
    ends = Math.min(feet, ends);
    return { x, rows, feet, step, done, ends, to: done.map(d => (ends > d ? ends : 0)) };
  }
  function told(p) {
    const list = p.to.flatMap((to, i) => (to > p.done[i] ? [{ row: i + 1, from: p.done[i], to }] : [])), left = p.done.reduce((n, d) => n + p.feet - d, 0), feet = list.reduce((n, r) => n + r.to - r.from, 0);
    const n = `${list.length} ${list.length === 1 ? 'row' : 'rows'}`, ends = new Set(list.map(r => r.to));
    return { list, share: left > 0 ? feet / left : 0, words: !list.length ? 'No row chosen' : ends.size > 1 ? `${n}, ${num(feet, 1)} ft` : list[0].to >= p.feet ? `${n}, all ${num(p.feet, 1)} ft` : `${n} to ${num(list[0].to, 1)} ft` };
  }
  /** Neighboring rows that end together, by their places: one handle each. */
  function runs(p) {
    const out = [];
    p.to.forEach((to, i) => {
      if (!(to > p.done[i])) return;
      const last = out[out.length - 1];
      if (last && last.z === i - 1 && last.to === to) last.z = i;
      else out.push({ a: i, z: i, to });
    });
    return out;
  }
  /** The rows as keys over the bed's plants. A press picks a row or leaves it; a pull along it, or on the handle, says how far. paint: draws the plants again. */
  function rows(p, paint, moved) {
    const el = h('div.np-hv-rows'), pills = p.done.map((_, i) => h('button.np-hv-row', { type: 'button', role: 'checkbox', dataset: { row: String(i + 1) }, disabled: p.done[i] >= p.feet }, h('b', P.icon('check'))));
    let grips = [];
    const at = (e, box) => (e.clientX - box.left - HALF) / (box.width - 2 * HALF) * p.feet;
    const near = (feet, least) => Math.max(least, Math.min(p.feet, feet >= p.feet - p.step / 2 ? p.feet : Math.round(feet / p.step) * p.step));
    function put(list, feet) {
      const most = Math.max(...list.map(i => p.done[i])), to = near(feet, Math.min(p.feet, Math.floor(most / p.step + 1) * p.step));
      p.ends = to;
      for (const i of list) p.to[i] = to;
      draw();
      moved();
    }
    /** A pull that began on the handle moves by as much as the finger does; one that began on a row takes it to the finger. */
    function pull(e, list, from, tap) {
      if (e.button) return;
      const box = pills[list[0]].getBoundingClientRect(), start = at(e, box), away = from == null ? 0 : from - start;
      let far = false;
      const move = m => {
        if (m.pointerId !== e.pointerId) return;
        if (!far && Math.hypot(m.clientX - e.clientX, m.clientY - e.clientY) < 6) return;
        far = true;
        put(list, at(m, box) + away);
      }, end = m => {
        if (m.pointerId !== e.pointerId) return;
        for (const [name, act] of [['pointermove', move], ['pointerup', end], ['pointercancel', end]]) root.removeEventListener(name, act);
        if (!far && tap && m.type === 'pointerup') tap();
      };
      for (const [name, act] of [['pointermove', move], ['pointerup', end], ['pointercancel', end]]) root.addEventListener(name, act);
    }
    function turn(i) {
      p.to[i] = p.to[i] > p.done[i] ? 0 : p.ends > p.done[i] ? p.ends : p.feet;
      draw();
      moved();
    }
    function grip({ a, z, to }) {
      const list = Array.from({ length: z - a + 1 }, (_, i) => a + i), many = z - a + 1, whole = to >= p.feet;
      const g = h('div.np-hv-grip', { role: 'slider', tabindex: '0', 'aria-label': many > 1 ? `Rows ${a + 1} to ${z + 1}, picked how far` : `Row ${a + 1}, picked how far`, 'aria-valuemin': '0', 'aria-valuemax': String(p.feet), 'aria-valuenow': String(to), 'aria-valuetext': `${num(to, 1)} of ${num(p.feet, 1)} feet`,
        dataset: { hook: 'pick-grip', rows: `${a}-${z}` }, style: { gridRow: `${a + 1} / ${z + 2}`, '--np-at': to / p.feet } },
      h('span', h('b', num(to, 1)), h('small', whole ? 'ft, all' : `of ${num(p.feet, 1)} ft`)), many > 1 ? h('u', { 'aria-hidden': 'true' }) : null);
      g.addEventListener('pointerdown', e => {
        e.preventDefault();
        g.focus({ preventScroll: true });
        pull(e, list, p.to[a]);
      });
      g.addEventListener('keydown', e => {
        const by = { ArrowRight: 1, ArrowDown: -1, ArrowUp: 1, ArrowLeft: -1 }[e.key];
        if (!by && e.key !== 'Home' && e.key !== 'End') return;
        e.preventDefault();
        put(list, by ? p.to[a] + by * p.step : e.key === 'End' ? p.feet : 0);
      });
      return g;
    }
    function draw() {
      pills.forEach((pill, i) => {
        const on = p.to[i] > p.done[i], far = Math.max(p.done[i], p.to[i]);
        pill.toggleAttribute('data-on', on);
        pill.setAttribute('aria-checked', String(on || p.done[i] >= p.feet));
        pill.setAttribute('aria-label', `Row ${i + 1}${far > 0 ? `, picked to ${num(far, 1)} ft` : ''}`);
      });
      paint();
      const held = grips.find(g => g === document.activeElement), a = held && held.dataset.rows.split('-')[0];
      for (const g of grips) g.remove();
      grips = runs(p).map(grip);
      el.append(...grips);
      if (held) (grips.find(g => g.dataset.rows.split('-')[0] === a) || grips[0] || pills[0]).focus({ preventScroll: true });
    }
    el.append(...pills);
    pills.forEach((pill, i) => {
      pill.addEventListener('pointerdown', e => pull(e, [i], null, () => turn(i)));
      pill.addEventListener('keydown', e => {
        if (e.key !== ' ' && e.key !== 'Enter') return;
        e.preventDefault();
        turn(i);
      });
    });
    draw();
    return el;
  }

  // ── a bed's ground and its plants ──
  const beds = new root.ResizeObserver(all => all.forEach(({ target }) => target.paint?.()));
  /**
   * A bed from its start at the left. stands: { rows, feet, done }; to: how far each row is picked now, read again at every painting; exact: the color ends
   * where the handle stands, and not between two plants. A plant stands for as many feet of its row as give it room, so a row sown thick is one of plants
   * that touch.
   */
  function soil(x, stands, to, exact, over) {
    const kind = Plants.kindOf(App.state.engine.crop(x.p.cropId), varietyOf(x)), canvas = h('canvas', { 'aria-hidden': 'true' }), el = h('div.np-hv-soil', { style: { '--np-rows': stands.rows } }, canvas, over);
    const seed = [...x.p.id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 997, 7);
    canvas.paint = () => {
      const W = canvas.clientWidth, high = canvas.clientHeight, dpr = Math.min(3, root.devicePixelRatio || 1), css = root.getComputedStyle(el), g = canvas.getContext('2d');
      if (!W || !high) return;
      const grown = Plants.plant(kind, canvas.paint);
      Object.assign(canvas, { width: Math.round(W * dpr), height: Math.round(high * dpr) });
      g.scale(dpr, dpr);
      const row = high / stands.rows, foot = W / stands.feet, apart = Math.max(1, x.r.inRow || 12) / 12 * foot, n = Math.max(1, Math.round(W / (Math.max(1, Math.ceil(row * 0.75 / apart)) * apart))), pitch = W / n, size = Math.min(row * 1.02, pitch * 1.12);
      const ends = feet => (feet <= 0 ? 0 : exact || feet >= stands.feet ? feet * foot : Math.max(1, Math.round(feet * foot / pitch)) * pitch);
      g.fillStyle = css.getPropertyValue('--np-field');
      g.fillRect(0, 0, W, high);
      stands.done.forEach((done, i) => {
        const from = ends(done), end = Math.max(from, ends(to[i])), y = i * row;
        if (end > from) {
          g.fillStyle = css.getPropertyValue('--np-hv-pick');
          g.fillRect(from, y, end - from, row + 0.5);
          if (end < W) g.clearRect(end - 1.5, y, 3, row + 0.5);
        }
        for (let k = 0; k < n; k++) {
          const at = (k + 0.5) * pitch, look = k * 7 + i * 3 + seed;
          if (at < from && x.cut) continue;   // cut, so nothing stands there; a crop picked again and again stays
          g.save();
          g.globalAlpha = at > from && at < end ? 1 : PALE;
          g.translate(at, y + row / 2);
          if (at > from && at < end) Object.assign(g, { shadowColor: 'rgba(8, 40, 24, 0.42)', shadowBlur: size * 0.09 * dpr, shadowOffsetX: size * 0.035 * dpr, shadowOffsetY: size * 0.055 * dpr });
          grown?.(g, look, size);
          g.restore();
        }
      });
    };
    beds.observe(canvas);
    return { el, paint: canvas.paint };
  }

  // ── the beds under each other ──
  const photo = x => h('span.np-hv-pic', root.LRFThumbs.el({ cropId: x.p.cropId, varietyId: x.p.varietyId || undefined, label: nameOf(x) || '?', size: 40 }));
  const until = x => h('small.np-hv-until', x.last ? { dataset: { hot: '' } } : null, untilOf(x));
  /** Those without rows that say the same are one line: "Towers 1 to 4". */
  function gathered(line) {
    const number = new Intl.Collator('en', { numeric: true }).compare, out = [];
    for (const x of line.plantings.slice().sort((a, b) => number(numberOf(a.bed), numberOf(b.bed)) || a.until - b.until)) {
      const soil = App.state.engine.isSoilBed(x.bed), same = !soil && out.find(g => !g.soil && g.says === nameOf(x) + untilOf(x));
      if (same) same.list.push(x);
      else out.push({ soil, says: nameOf(x) + untilOf(x), list: [x] });
    }
    return out;
  }
  /** What to do in the beds, said over them. */
  function title(line, all) {
    const now = all.filter(b => b.p), whole = now.every(b => told(b.p).share > 0.999);
    if (line.done) return line.now.length ? 'Picked today' : 'Picked this week';
    if (!now.length) return all.some(b => b.n > 0) ? 'Pick from these' : 'Nothing to pick here now';   // towers, crates and pots have no rows to color
    const cut = line.plantings.every(x => x.cut), heads = line.unit === 'head';
    if (whole) return `${!cut ? 'Pick over' : heads ? 'Cut' : 'Pick'} ${now.length > 1 ? 'every bed' : 'the whole bed'}`;
    return heads && cut ? 'Cut the heads in color' : 'Pick the part in color';
  }
  function list(o) {
    const cuts = H.cuts(o.line), all = gathered(o.line).map(({ list }) => {
      const [x] = list, stands = H.ground(App.harvestRows(x.p.id), x, o.date), open = o.part && o.part.x === x, n = list.reduce((n, x) => n + (cuts.get(x.p.id) || 0), 0);
      return { x, list, stands, open, n, p: open ? o.part : stands && n > 0 ? part(x, stands, H.partOf(x, n)) : null };
    });
    return h('div.np-hv-fields', all.length < 3 ? { dataset: { few: '' } } : null, h('h4', title(o.line, all)), all.map(b => (b.stands ? field(o, b) : plain(o, b))));
  }
  function plain(o, { x, list, n }) {
    return h('button.np-hv-strip', { type: 'button', dataset: { bed: x.bed.id }, onclick: () => o.press(x) }, h('i', H.numbers(list.map(x => x.bed))), photo(x), h('b', nameOf(x) || o.line.name), h('span', n > 0 ? h('strong', o.amount(n)) : null, until(x)));
  }
  function field(o, { x, stands, open, n, p }) {
    const far = p ? p.ends : 0, how = !p ? '' : far >= stands.feet ? `All ${num(stands.feet, 1)} ft` : `${stands.done.some(Boolean) ? 'Up to' : 'First'} ${num(far, 1)} ft`, much = n > 0 ? `${how}, ${o.amount(n)}` : o.line.done ? '' : 'None from here now';
    const head = [h('b', `Bed ${numberOf(x.bed)}`, h('small', nameOf(x))), until(x), open ? null : h('em', much), open || !(n > 0) || (!x.cut && far >= stands.feet) ? null : h('strong', `${Math.max(1, Math.round(100 * H.partOf(x, n, x.whole)))}%`)];
    if (!open) return h('button.np-hv-field', { type: 'button', dataset: { bed: x.bed.id }, 'aria-label': [`Bed ${numberOf(x.bed)}`, nameOf(x), much, untilOf(x)].filter(Boolean).join(', '), onclick: () => o.press(x) }, head, soil(x, stands, p ? p.to : stands.done, false).el);
    const over = h('div'), ground = soil(x, stands, p.to, true, over), keys = rows(p, () => ground.paint(), o.moved);
    over.replaceWith(keys);
    return h('div.np-hv-field', { dataset: { bed: x.bed.id, open: '' } }, head, ground.el);
  }

  root.LRFHarvestBed = { list, part, told, numberOf, untilOf };
})(window);
