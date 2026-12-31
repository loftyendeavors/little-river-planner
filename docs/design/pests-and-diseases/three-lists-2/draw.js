/* A drawing for issue #1307, not part of the planner. shots.cjs lays it over the running planner. Nothing here is saved.
 * The page is the planner's own Pests page, drawn by js/pestspage.js; this file puts in what is new: the photos to look for, the pests to leave
 * alone, and the cover among today's jobs. */
(function (root) {
  'use strict';
  const P = root.LRFParts, E = root.LRFEngine, H = root.LRFInsectHeat, App = root.LRFApp, Log = root.LRFPestLog, Page = root.LRFPestsPage, { h, toast } = root.LRFUI;
  const AHEAD = 7, phone = () => P.onPhone(), today = () => App.today();
  const day = iso => E.s2d(iso).toLocaleDateString('en-US', { month: 'long', day: 'numeric' }).replace(' ', '\u00a0'), plus = (iso, n) => E.d2s(E.addDays(E.s2d(iso), n));
  // the spring of 2026 stands in for 2027: its days are read up to today, and its next seven are the forecast
  const past = H.seasonsNear({ lat: 41.63, lon: -70.39 }), spring = past.find(x => x.year === 2026), others = past.filter(x => x.year !== 2026);
  const lines = () => H.due({ today: today(), days: [...spring.days].map(([d, v]) => ({ date: `2027-${d}`, hiF: v, loF: v })).filter(d => d.date < plus(today(), AHEAD)), past: others });
  const due = (insect, event) => lines().find(x => x.insect.id === insect && x.event.id === event);
  /** The photo of what stands in a bed in the season, by crop: the farm's own. */
  const cropPic = name => {
    const eng = App.state.engine;
    for (const iso of [today(), '2027-05-03', '2027-07-05']) for (const b of eng.plan.beds) for (const r of eng.cropsAt(b.id, E.s2d(iso))) if (eng.crop(r.planting.cropId)?.name === name && root.LRFThumbs.get(r.planting.varietyId)) return root.LRFThumbs.get(r.planting.varietyId);
    return '';
  };
  const done = new Map(), find = n => `pictures/find-${n}.webp`;   // done: what was pressed on this day, by the id of a photo or a job
  const spots = () => [
    { id: 'thrips', name: 'Tap the flowers', pest: 'Thrips', where: 'Houses A and B', src: find('p-thrips'), say: 'Tap a flower over white paper. Thrips are thin, and yellow or brown.' },
    { id: 'mold', name: 'Lowest leaves', pest: 'Leaf mold', where: 'House A', src: find('t-mold'), say: 'Turn a low leaf over. Yellow on top, olive velvet underneath.' },
    { id: 'aphids', name: 'Under new leaves', pest: 'Aphids', where: 'Tower Rows 1 and 2', src: find('p-aphids'), say: 'Soft clusters, with white cast skins.' },
    { id: 'miner', name: 'Onion leaf tips', pest: 'Leafminer', where: 'Front Field North', src: root.THREE_PIC, at: '100% 0', say: `Rows of white dots near the tips of the tallest leaves. The flies were due ${day(due('allium-leafminer', 'flight-1').likely)}. They are not known to be on Cape Cod yet.` }
  ];
  const card = (title, body, hook) => h('section.np-card', { 'aria-label': title, dataset: { hook } }, h('header', h('h3', title)), body);
  const small = (src, name, note, right) => h('div.np-pest-row', h('span.np-pest-pic', h('img', { src, alt: '' })), h('p', h('b', name), h('small', note)), right);
  const press = (id, words, how) => {
    done.set(id, how);
    draw();
    toast(words, { label: 'Undo', run: () => { done.delete(id); draw(); } });
  };

  /** A photo opened: the sign large, how to look for it, and what was seen in one press. */
  function open(x) {
    const box = h('dialog.np.np-dialog.np-pest-win', { 'aria-label': x.name });
    box.toggleAttribute('data-phone', phone());
    const shut = () => { box.close(); box.remove(); }, cross = P.key('', shut, { icon: 'close', look: 'white', label: 'Close' });
    const none = P.key('Nothing There', () => { shut(); press(x.id, 'Written down: nothing there', 'none'); }, { look: 'go', big: true });
    const seen = P.key('Found It', () => { shut(); press(x.id, `Written down: ${x.pest.toLowerCase()}`, 'found'); }, { big: true });
    box.append(phone() ? P.phoneHead(root.LRFUI.own(x.name), { note: x.where, back: shut, scout: cross }) : h('header', h('div', h('h2', x.name), h('small', x.where)), cross),
      h('figure.np-pest-big', h('img', { src: x.src, alt: '', style: { objectPosition: x.at || null } }), h('figcaption', x.pest)), h('p.np-pest-tell', x.say), h('div.np-pest-foot', h('div.d4-two', seen, none)));
    box.addEventListener('cancel', e => { e.preventDefault(); shut(); });
    document.body.append(box);
    box.showModal();
  }
  const tile = x => {
    const how = done.get(x.id);
    return h('button.d4-tile', { type: 'button', dataset: { how: how || '' }, onclick: () => open(x) }, h('span', h('img', { src: x.src, alt: '', style: { objectPosition: x.at || null } }), how ? h('i', P.icon('tick')) : null),
      h('b', x.name), h('small', how === 'none' ? 'Nothing there today' : how === 'found' ? `${x.pest} found today` : x.pest), h('small', x.where));
  };
  const looks = quiet => card('Look On Your Walk', quiet ? h('p.d4-quiet', h('b', 'Nothing to look for today.'), h('small', `The next look is at the onion leaf tips, about ${day(due('allium-leafminer', 'flight-1').likely)}.`)) : h('div.d4-tiles', spots().map(tile)), 'looks');
  const alone = quiet => {
    const [corn, onion, borer] = [due('seedcorn-maggot', 'peak-1'), due('onion-maggot', 'peak-1'), due('corn-borer', 'flight-2')], peak = x => `Flies peak about ${day(x.likely)}`;
    return card('Leave Alone', [quiet ? small(cropPic('Snap pea'), 'Seedcorn maggot in peas', peak(corn)) : null, small(cropPic('Onion (bulb)'), 'Onion maggot', peak(onion)), quiet ? null : small(cropPic('Pepper'), 'Corn borer in peppers', `Moths from about ${day(borer.likely)}`),
      small(cropPic('Cucumber (Vining)'), 'Cucumber beetle', 'Usually from late May')], 'alone');
  };
  function cover() {
    if (done.has('cover')) return null;
    const row = small(cropPic('Radish'), 'Cover radishes and kale', `Cabbage maggot flies peak about ${day(due('cabbage-maggot', 'peak-1').likely)}`, P.key('Covered', () => press('cover', 'Radishes and kale covered', 'done')));
    row.querySelector('p').append(h('small', 'Front Field North 7, Extension 1 to 3, Berry Patch 2'));
    return row;
  }
  let quiet = false;
  const held = Page.draw;
  function draw() {
    held();
    const host = document.getElementById('pestsWrap'), at = name => host.querySelector(`.np-card[aria-label="${name}"]`), job = quiet ? null : cover();
    let jobs = at('Do Today');
    const [left, right] = host.querySelectorAll('.np-pest-side'), side = phone() ? null : right || h('div.np-pest-side');
    if (side && !right) { host.querySelector('.np-pest-cols12').removeAttribute('data-one'); left.after(side); }
    if (job && jobs) jobs.querySelector('header').after(job);
    else if (job) jobs = card('Do Today', job, 'jobs');
    if (phone()) {
      const record = at('What Was Done') || host.querySelector('.np-pest-empty');
      if (jobs) record.before(jobs);
      record.before(looks(quiet), alone(quiet));
    } else {
      left.prepend(looks(quiet));
      if (jobs) side.prepend(jobs);
      side.append(alone(quiet));
    }
  }
  /** An example record: House A's sachets, and two walks. It is held in this window and never saved. */
  function example() {
    const next = App.state.plan.lrfNext ??= {}, id = name => App.state.engine.plan.gardens.find(g => g.name === name).id, a = id('Production House A'), b = id('Production House B'), at = '2027-04-26T12:00:00Z';
    let book = next.waterFeed || {};
    const put = x => { book = Log.save(book, { at, note: '', by: '', ...x }); }, all = g => [{ gardenId: g, bedIds: [] }];
    for (const [n, iso] of [['r1', '2027-03-29'], ['r2', '2027-04-26']]) put({ id: n, kind: 'release', day: iso, places: all(a), product: 'cucumeris', name: 'Cucumeris', form: 'sachets', count: 100, came: 'alive', weeks: 4, lead: 21 });
    put({ id: 'l1', kind: 'look', day: '2027-04-19', places: all(b), none: true });
    put({ id: 'l2', kind: 'look', day: '2027-04-26', places: all(a), none: true });
    put({ id: 'l3', kind: 'look', day: '2027-04-26', places: all(b), none: true });
    next.waterFeed = book;
  }
  root.THREE = { example, quiet: on => { quiet = on; }, draw, open: id => open(spots().find(x => x.id === id)), names: () => App.state.engine.plan.gardens.map(g => g.name), press: (id, how) => { done.set(id, how); draw(); } };
})(window);
