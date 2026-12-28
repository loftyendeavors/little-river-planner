/* The drawing of "Use your own yields next year?", put over the planner's own Forecast by draw.cjs. Nothing here is part of the app. */
(() => {
  const App = LRFApp, E = LRFEngine, F = LRFForecast, UI = LRFUI, P = LRFParts, h = UI.h, eng = App.state.engine;
  const YEAR = 2027, OFF = 0.15, STEADY = 3, LEAST = 2, HEARD = 2 / 3;
  const WHERE = { field: 'In the field', heated: 'In the heated houses', tunnel: 'In the tunnels', tower: 'On the towers' };
  // The made-up season: what each yield really gave as a share of its figure, and how many of its weeks were written down.
  const GAVE = { 'Kale|field': [1.31, 1], 'Beets|field': [0.76, 1], 'Cherry tomato|heated': [1.24, 1], 'Spinach|field': [0.71, 1], 'Bush bean|field': [0.79, 1], 'Carrots|field': [1.2, 1], 'Swiss chard|field': [0.68, 0.45], 'Lettuce|field': [0.91, 1] };
  const model = F.build(eng, { year: YEAR, use: 'commercial' }), periods = F.periods(model, 'week'), today = E.s2d(App.today());
  // the made-up weeks scatter round the season's share, most of them near it
  const chance = n => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
  const wobble = (a, b) => 1 + 0.16 * (chance(a * 97 + b) + chance(a * 53 + b * 7 + 3) - 1);
  const cells = new Map();
  for (const row of model.rows) {
    if (row.group === 'micro' || row.thing) continue;
    for (const x of row.plantings) {
      const y = eng.yieldOf(x.p, x.r), env = eng.envOf(x.r.b);
      if (!y || y.by === 'own' || !env) continue;
      const key = row.name + '|' + env, cell = cells.get(key) || { key, row, env, per: y.per, basis: y.basis, price: x.price || 0, plantings: [] };
      cell.plantings.push(x);
      cells.set(key, cell);
    }
  }
  const all = [...cells.values()].map((cell, at) => {
    const [share, heard] = GAVE[cell.key] || [1 + 0.07 * Math.sin(at * 1.9), 1];
    // next year's same plan is worked out over the whole year, December too
    const due = periods.reduce((n, w) => n + cell.plantings.reduce((m, x) => m + F.share(x, w.i0, w.i1, true), 0), 0);
    const weeks = periods.filter(w => w.end < today).map((w, i) => ({ i, forecast: cell.plantings.reduce((n, x) => n + F.share(x, w.i0, w.i1, true), 0) })).filter(w => w.forecast >= LEAST);
    weeks.forEach((w, i) => { w.told = (i * heard) % 1 < heard - 1e-9 || heard === 1; w.picked = w.told ? w.forecast * share * wobble(at, i) : 0; });
    const told = weeks.filter(w => w.told), forecast = told.reduce((n, w) => n + w.forecast, 0), picked = told.reduce((n, w) => n + w.picked, 0);
    return { ...cell, weeks, told, due, off: forecast ? picked / forecast - 1 : 0, picked, forecast };
  }).filter(c => c.told.length >= STEADY);
  const asked = all.filter(c => Math.abs(c.off) >= OFF).map(c => ({ ...c, thin: c.told.length / c.weeks.length < HEARD, on: c.told.length / c.weeks.length >= HEARD }));
  asked.sort((a, b) => a.thin - b.thin || Math.abs(b.off * b.due * b.price) - Math.abs(a.off * a.due * a.price));
  const money = n => '$' + Math.round(Math.abs(n)).toLocaleString('en-US'), two = n => String(+n.toFixed(2));
  const unit = c => `${F.unitWord(2, c.row.unit, c.row.group)} a ${c.basis === 'ft' ? 'foot' : 'plant'}`;
  const phone = document.documentElement.classList.contains('phone') || innerWidth < 700;

  /** One dot a week, by how far it was from its forecast; the line in the middle is the forecast, the bar ends at the season's own yield. */
  function strip(c) {
    const W = phone ? 310 : Math.min(640, innerWidth - 1090), H = 40, x = v => W / 2 + Math.max(-0.5, Math.min(0.5, v)) * (W - 16), S = (t, a) => { const n = document.createElementNS('http://www.w3.org/2000/svg', t); for (const k in a) n.setAttribute(k, a[k]); return n; };
    const svg = S('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `${c.told.length} weeks, ${Math.round(c.off * 100)}% from the forecast` }), up = c.off > 0;
    svg.append(S('rect', { x: Math.min(x(0), x(c.off)), y: 14, width: Math.abs(x(c.off) - x(0)), height: 12, rx: 3, class: up ? 'oy-up' : 'oy-down', opacity: c.thin ? 0.45 : 1 }));
    svg.append(S('line', { x1: x(0), x2: x(0), y1: 2, y2: H - 2, class: 'oy-mid' }));
    for (const w of c.told) svg.append(S('circle', { cx: x(w.picked / w.forecast - 1), cy: 20, r: 3.5, class: 'oy-dot' }));
    return svg;
  }
  const page = h('section.oy', {});
  function draw() {
    const on = asked.filter(c => c.on), sum = on.reduce((n, c) => n + c.off * c.due * c.price, 0), base = model.rows.reduce((n, r) => n + r.worth, 0);
    const key = P.key(on.length ? `Use ${on.length === 1 ? 'this yield' : `these ${on.length}`} in ${YEAR + 1}` : 'Keep them all', () => {}, { look: 'go', big: phone });
    const later = P.key('Not this year', () => page.remove(), { look: 'quiet' });
    const rows = asked.map(c => {
      const toggle = P.toggle(`Use your own yield for ${UI.cropName(c.row.name)}`, () => { c.on = !c.on; draw(); }, c.on), d = c.off * c.due * c.price, amount = Math.abs(c.off * c.due);
      const what = h('div.oy-crop', P.tile({ cropId: c.row.cropId, color: c.row.color, label: c.row.name }, true), h('p', h('b', UI.cropName(c.row.name)), h('small', WHERE[c.env] || c.env)));
      const yields = h('p.oy-yield', h('s', two(c.per)), h('b', two(c.per * (1 + c.off))), h('small', unit(c)));
      const next = c.thin ? h('p.oy-next', { 'data-thin': true }, h('b', `Only ${c.told.length} of ${c.weeks.length} weeks written down`), h('small', 'Too few to go by, so it is left as it is')) : h('p.oy-next', h('b', `${d < 0 ? '−' : '+'}${F.amount(amount, c.row.unit, c.row.group)}`), h('small', `${d < 0 ? '−' : '+'}${money(d)}`));
      return h('div.oy-row', { 'data-on': c.on }, what, strip(c), yields, next, toggle);
    });
    page.replaceChildren(...[
      h('header', h('div', h('h2', `Use your own yields in ${YEAR + 1}?`), h('p', `${asked.length} yields were 15% or more off their figure this season. The other ${all.length - asked.length} were close, and stay.`)),
        phone ? null : h('div.oy-keys', later, key)),
      phone ? null : h('div.oy-row.oy-heads', h('span', ''), h('span.oy-scale', h('i', '50% under'), h('i', 'As forecast'), h('i', '50% over')), h('span', 'Yield now, and yours'), h('span', `The same plan in ${YEAR + 1}`), h('span', 'Use it')),
      ...rows,
      h('footer', h('p', h('b', `The same plan would bring ${money(base + sum)} in ${YEAR + 1}`), h('small', `${money(sum)} ${sum < 0 ? 'less' : 'more'} than by today’s figures. ${YEAR} stays as it was forecast.`)), h('p.oy-key', h('i'), 'A dot is one week you wrote down')),
      phone ? h('div.oy-keys', key, later) : null].filter(Boolean));
  }
  draw();
  document.head.append(h('style', `
  .oy-next b { white-space: nowrap; } .oy { padding: 20px 24px; color: var(--np-ink); font: 400 15px/20px var(--np-face); }
  .oy header, .oy footer { display: flex; align-items: center; gap: 24px; } .oy header > div:first-child, .oy footer > p:first-child { flex: 1; }
  .oy h2 { font: 600 28px/36px var(--np-face); letter-spacing: -0.02em; } .oy small, .oy header p, .oy-heads, .oy-key { color: var(--np-mut); font-size: 15px; } .oy :is(b, small) { display: block; } .oy b { font-weight: 600; }
  .oy-keys { display: flex; gap: 8px; } .oy header { margin-bottom: 8px; }
  .oy-row { display: grid; grid-template-columns: minmax(200px, 250px) minmax(420px, 1fr) 220px 270px 56px; align-items: center; gap: 32px; min-height: 70px; border-top: 1px solid var(--np-line, #e3e8e4); }
  .oy-heads { min-height: 36px; border: 0; } .oy-scale { width: min(640px, calc(100vw - 1090px)); display: flex; justify-content: space-between; } .oy-scale i { font-style: normal; }
  .oy-crop { display: flex; align-items: center; gap: 12px; } .oy-crop b { font-size: 17px; }
  .oy-yield { display: grid; grid-template-columns: auto auto 1fr; align-items: baseline; gap: 0 10px; } .oy-yield s { color: var(--np-mut); font-size: 17px; } .oy-yield b { font-size: 22px; } .oy-yield small { white-space: nowrap; }
  .oy-row[data-on=false] .oy-yield s { text-decoration: none; color: var(--np-ink); font-weight: 600; font-size: 22px; } .oy-row[data-on=false] .oy-yield b { color: var(--np-mut); font-weight: 400; font-size: 17px; }
  .oy-up { fill: #8cc49b; } .oy-down { fill: #f3b79f; } .oy-dot { fill: var(--np-ink); fill-opacity: .55; } .oy-mid { stroke: var(--np-ink); stroke-opacity: .5; }
  .oy footer { padding-top: 16px; border-top: 1px solid var(--np-line, #e3e8e4); } .oy footer b { font-size: 17px; } .oy-key { display: flex; align-items: center; gap: 8px; } .oy-key i { width: 7px; height: 7px; border-radius: 9px; background: var(--np-ink); opacity: .55; }
  @media (max-width: 700px) { .oy { padding: 16px; background: var(--np-sheet); border-radius: 18px; } .oy h2 { font-size: 24px; line-height: 30px; } .oy footer { flex-wrap: wrap; gap: 12px; }
    .oy-row { grid-template-columns: 1fr auto 48px; gap: 4px 8px; padding: 14px 0; } .oy-row > svg { grid-column: 1 / -1; grid-row: 2; } .oy-row > .oy-crop { grid-row: 1; grid-column: 1 / 3; } .oy-row > .np-toggle { grid-row: 1; grid-column: 3; } .oy-row > .oy-yield { grid-row: 3; grid-column: 1; } .oy-row > .oy-next { grid-row: 3; grid-column: 2 / 4; text-align: right; } .oy-row > .oy-next[data-thin] { grid-row: 4; grid-column: 1 / -1; text-align: left; }
    .oy-keys { flex-direction: column; margin-top: 16px; } .oy-keys .np-key { width: 100%; } }`));
  window.__oy = { page, asked: asked.map(c => [c.key, c.per, +(c.per * (1 + c.off)).toFixed(3), +c.off.toFixed(3), c.told.length, c.weeks.length, c.due]), of: all.length };
})();
