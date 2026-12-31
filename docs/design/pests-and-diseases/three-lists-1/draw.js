/* A drawing for issue #1307, not part of the planner. shots.cjs lays it over the running planner. Nothing here is saved. */
(function (root) {
  'use strict';
  const P = root.LRFParts, E = root.LRFEngine, H = root.LRFInsectHeat, App = root.LRFApp, { h, s } = root.LRFUI, Page = root.LRFPestsPage;
  const TODAY = '2027-05-03', AHEAD = 7, phone = () => P.onPhone();
  const day = iso => E.s2d(iso).toLocaleDateString('en-US', { month: 'long', day: 'numeric' }).replace(' ', '\u00a0'), plus = (iso, n) => E.d2s(E.addDays(E.s2d(iso), n));
  const find = n => `pictures/find-${n}.webp`;
  // the spring of 2026 stands in for 2027: its days are read up to today, and its next seven are the forecast
  const past = H.seasonsNear({ lat: 41.63, lon: -70.39 }), spring = past.find(x => x.year === 2026), others = past.filter(x => x.year !== 2026);
  const days = [...spring.days].map(([d, v]) => ({ date: `2027-${d}`, hiF: v, loF: v })).filter(d => d.date < plus(TODAY, AHEAD));
  const lines = H.due({ today: TODAY, days, past: others }), due = (insect, event) => lines.find(x => x.insect.id === insect && x.event.id === event);
  const maggot = due('cabbage-maggot', 'peak-1'), seedcorn = due('seedcorn-maggot', 'peak-1'), onion = due('onion-maggot', 'peak-1'), miner = due('allium-leafminer', 'flight-1'), borer = due('corn-borer', 'flight-2');
  /** The photo of what stands in a bed on the day: his own, by crop and garden. */
  const cropPic = name => {
    const eng = App.state.engine;
    for (const b of eng.plan.beds) for (const r of eng.cropsAt(b.id, E.s2d(TODAY))) if (eng.crop(r.planting.cropId)?.name === name && root.LRFThumbs.get(r.planting.varietyId)) return root.LRFThumbs.get(r.planting.varietyId);
    return '';
  };
  const range = x => `${day(x.from)} to\u00a0${+x.to.slice(8)}`;
  const DO = () => [
    { id: 'cover', name: 'Cover the radishes and kale', where: 'Front Fields and Berry Patch, 5\u00a0beds', why: `Cabbage maggot, ${range(maggot)}`, src: cropPic('Radish'), key: 'Covered' },
    { id: 'order', name: 'Order cucumeris sachets', where: 'House A, to hang May\u00a024', why: 'The last ones end then', sign: 'release', key: 'Ordered' },
  ];
  const LOOK = () => [
    { name: 'Tap the flowers', where: 'Houses A and B', why: 'Thrips, over white paper', src: find('p-thrips') },
    { name: 'Turn the lowest leaves', where: 'House A', why: 'Leaf mold', src: find('t-mold') },
    { name: 'Under the newest leaves', where: 'Tower Rows 1 and 2', why: 'Aphids', src: find('p-aphids') },
    { name: 'White dots on onion leaves', where: 'Front Field North', why: `Leafminer, since ${day(miner.likely)}`, src: cropPic('Onion (bulb)') },
  ];
  const LEAVE = () => [
    { name: 'Seedcorn maggot in peas', why: `Not before ${day(seedcorn.from)}`, src: cropPic('Snap pea') },
    { name: 'Corn borer in peppers', why: `Not before ${day(borer.from)}`, src: cropPic('Pepper') },
    { name: 'Cucumber beetle', why: 'Not before late May', src: cropPic('Cucumber (Vining)') },
  ];
  const done = new Set();
  const key = x => {
    const el = P.key(x.key, () => { done.has(x.id) ? done.delete(x.id) : done.add(x.id); draw(form); }, { look: done.has(x.id) ? 'go' : undefined, icon: done.has(x.id) ? 'tick' : undefined });
    el.setAttribute('aria-pressed', String(done.has(x.id)));
    return el;
  };
  const pic = x => (x.src ? h('span.d3-pic', h('img', { src: x.src, alt: '' })) : Page.pic(x.sign));
  const look = () => root.LRFPestForm.open();
  const words = x => h('p', h('b', x.name), h('small', x.where || x.why), x.where ? h('small', x.why) : null);
  const card = (title, body, cls = '') => h(`section.np-card${cls}`, { 'aria-label': title }, h('header', h('h3', title)), body);
  const row = (x, right) => h('div.d3-row', pic(x), words(x), right || null);
  const lookRow = x => h('button.d3-row', { type: 'button', onclick: look }, pic(x), words(x), P.icon('right'));

  // ── 1: three lists ──
  const list = () => [h('div.d3-three', card('Do Today', DO().map(x => row(x, key(x)))), card('Look On Your Walk', LOOK().map(lookRow)), card('Leave Alone', LEAVE().map(x => row(x))))];

  // ── 2: the spring's heat, climbing to each insect ──
  function hill() {
    const from = '2027-04-01', to = '2027-06-08', x = iso => E.dayDiff(E.s2d(iso), E.s2d(from)), base = 40;
    const middle = d => days.find(q => q.date === d)?.hiF, usual = d => { const all = others.map(o => o.days.get(d.slice(5))).filter(Number.isFinite).sort((a, b) => a - b); return all[(all.length - 1) >> 1]; };
    const sum = []; let total = 0;
    for (let d = '2027-01-01'; d <= to; d = plus(d, 1)) { total += Math.max(0, (middle(d) ?? usual(d)) - base); if (d >= from) sum.push([x(d), total]); }
    const at = d => sum[x(d)][1], now = x(TODAY), small = phone(), high = 960;
    const three = [[seedcorn, 'Seedcorn maggot'], [maggot, 'Cabbage maggot'], [onion, 'Onion maggot']];
    // each insect's own day on the hill, in the order they come
    return h('section.np-card.d3-hill', { 'aria-label': 'Heat since January 1' }, h('header', h('h3', `${phone() ? 'Cabbage Maggot,' : 'Cabbage Maggot Is Due'} About ${day(maggot.likely)}`), small ? null : h('span', 'Heat since January 1, in degree days over 40°')),
      P.land({ label: 'Heat since January 1', from: 0, to: x(to), tall: small ? 220 : 248, high, sheets: [{ points: sum }, { points: sum.filter(p => p[0] <= now) }], scale: small ? [] : [[0, '0'], [300, '300'], [600, '600']],
        pins: [{ x: now, sheet: 1, name: 'Today', figure: String(Math.round(at(TODAY))) }, ...three.map(([l, name]) => ({ x: x(l.likely), sheet: 0, name: small ? name.split(' ')[0] : name, figure: day(l.likely), look: l === maggot ? 'strong' : undefined }))],
        places: [['2027-04-15', 'April'], ['2027-05-15', 'May'], ...(small ? [] : [['2027-06-04', 'June']])].map(([d, w]) => [x(d), w]), shade: [[x('2027-05-01'), x('2027-06-01')]] }));
  }
  const picture = () => [hill(), ...list()];

  // ── 3: photos ──
  function photos() {
    const big = x => h('div.d3-do', { dataset: { done: String(done.has(x.id)) } }, pic(x), words(x), key(x));
    const tile = x => h('button.d3-tile', { type: 'button', onclick: look }, h('span', h('img', { src: x.src, alt: '' })), h('small', x.where), h('b', x.name), h('small', x.why));
    return [h('div.d3-photos', card('Do Today', DO().map(big), '.d3-first'), card('Look On Your Walk', h('div.d3-tiles', LOOK().map(tile))), card('Leave Alone', h('div.d3-quiet', LEAVE().map(x => row(x))), '.d3-last'))];
  }
  let form = 1;
  function draw(n) {
    form = n;
    const host = document.getElementById('pestsWrap'), keys = P.key('Write Down', look, { icon: 'plus', look: 'go' });
    host.dataset.form = n;
    host.replaceChildren(...[phone() ? P.phoneHead('Pests', { keys }) : P.head('Pests', { keys: [keys] }), ...[list, picture, photos][n - 1]()]);
  }
  root.THREE = { draw, said: () => lines.slice(0, 6).map(x => [x.insect.id, x.event.id, x.from, x.likely, x.to, x.by].join(' ')) };
})(window);
