/* Three directions for Kitchens, one screen each (KIT.way: one, week, cards), laid over the running planner on the made-up farm. It works, so it can be pressed; it is not the code to build.
   Kitchens, what they ask and their notes are made up here. What the farm has is the made-up farm's own forecast. */
(() => {
  const App = LRFApp, P = LRFParts, F = LRFForecast, { h, clear } = LRFUI, eng = App.state.engine;
  const model = F.kept(eng, { use: 'commercial' }), weeks = F.periods(model, 'week');
  const day = k => new Date(k + 'T12:00:00'), plus = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  const said = d => d.toLocaleDateString('en-US', { month: 'long', day: 'numeric' }).replace(' ', '\u00a0');
  const MONTHS = 'January February March April May June July August September October November December'.split(' ');
  const num = n => String(Math.round(n * 10) / 10);
  const SHORT = 0.8;   // js/asked.js: nearer than this is within what a forecast can tell

  // ── made up: the kitchens ──
  const PROMISED = { tomato_cherry: 8 };   // what other kitchens were already told yes to, a week
  const kitchens = [
    { id: 'marsh', name: 'Marsh Table', share: 0, mode: 'library', since: 'January 8', page: true,
      asks: [
        { crop: 'carrot', name: 'Carrots', n: 20, one: 'bunch', unit: 'bunches', from: 6, to: 7 },
        { crop: 'tomato_cherry', name: 'Cherry tomatoes', n: 10, one: 'lb', unit: 'lb', from: 6, to: 8 },
        { crop: 'basil', name: 'Basil', n: 10, one: 'lb', unit: 'lb', from: 5, to: 7 },
        { crop: 'fennel', name: 'Fennel', n: 0, one: 'head', unit: 'heads' },
        { crop: '', name: 'Husk cherries', n: 0, why: 'You don’t grow it' }],
      notes: [{ side: 'chef', at: 'Yesterday', text: 'We open May 20. Carrots with their tops on, please.' }] },
    { id: 'guest', name: 'Guest Kitchen', share: 40, mode: 'live', since: 'December 21', page: true,
      asks: [{ crop: 'lettuce_head', name: 'Lettuce', n: 120, one: 'head', unit: 'heads', from: 5, to: 6, more: '30 more than their share' }],
      would: ['tomato_cherry', 'basil', 'cucumber', 'radish', 'fennel'], notes: [{ side: 'chef', at: 'January 9', text: 'Could we have more lettuce in June and July?' }] },
    { id: 'harbor', name: 'Harbor Café', share: 20, mode: 'live', since: 'December 21', page: true, asks: [], would: ['cucumber', 'lettuce_head', 'parsley'], notes: [] },
    { id: 'dune', name: 'Dune House', share: 10, mode: 'planned', since: 'December 28', page: true, asks: [{ crop: 'beet', name: 'Beets', n: 15, one: 'bunch', unit: 'bunches', from: 7, to: 8, answer: 'hold', sent: true }], notes: [{ side: 'farm', at: 'January 4', text: 'I’ll let you know about beets.' }] },
    { id: 'ferry', name: 'Ferry Landing', share: 0, mode: 'planned', page: false, asks: [], notes: [] }];
  const st = window.KIT = { at: 'marsh', way: 'cards', open: 0, week: 0, kitchens };
  const now = () => kitchens.find(k => k.id === st.at);
  const phone = () => document.body.classList.contains('phone');

  // ── what the farm has for an ask ──
  const rowOf = id => model.rows.find(r => r.cropId === id);
  const monthOf = w => day(w.key).getMonth();
  function read(a) {
    const row = a.crop && rowOf(a.crop);
    if (!row) return { none: true, kind: 'none' };
    const have = weeks.map(w => Math.max(0, F.sum(row.days, w.i0, w.i1) - (PROMISED[a.crop] || 0)));
    const asked = weeks.map((w, i) => i).filter(i => a.from != null ? monthOf(weeks[i]) >= a.from && monthOf(weeks[i]) <= a.to && weeks[i].key.startsWith('2027') : have[i] > 0.5);
    const short = asked.filter(i => a.n && have[i] < (a.set || a.n) * SHORT), can = asked.filter(i => !short.includes(i));
    const d = i => said(day(weeks[i].key)), end = i => said(plus(day(weeks[i].key), 6));
    const kind = short.length ? can.length ? 'part' : 'no' : 'yes', all = asked.length;
    const word = !a.n ? `${all} weeks` : kind === 'part' ? `${can.length} of ${all} weeks` : kind === 'no' ? `None of ${all} weeks` : `All ${all} weeks`;
    const head = !a.n ? `${num(Math.round(asked.reduce((n, i) => n + have[i], 0)))} ${a.unit} in ${all} weeks` : kind === 'part' ? short[0] > can[0] ? `Short from ${d(short[0])}` : `Short until ${end(short.at(-1))}` : kind === 'no' ? 'Short every week' : 'You have it every week';
    const picked = asked.filter(i => (a.turned || new Set()).has(i) !== can.includes(i));   // a pressed week goes in or out of the answer
    return { have, asked, short, can, picked, kind, word, head, d, end, row };
  }
  const span = a => a.from == null ? 'any week' : a.from === a.to ? MONTHS[a.from] : `${MONTHS[a.from]} to ${MONTHS[a.to]}`;
  const askWords = a => a.why && !a.crop ? 'A suggestion' : a.n ? `${a.n} ${a.unit} a week, ${span(a)}` : `Any amount, ${span(a)}`;
  const thumb = (id, size) => {
    const c = eng.crop(id), v = c && eng.varietiesOf(id)[0];
    return h('span.np-tile.kit-pic', { style: { '--pic': size + 'px' } }, c ? LRFThumbs.el({ varietyId: v && v.id, cropId: id, color: eng.cropColor(c), label: c.name, size }) : h('span.kit-new', P.icon('field')));
  };
  /** Weeks as they are said: "until August 1" where the first ones are in, "July 5 to July 18 and August 2 to August 8" where they are broken. */
  function spans(r) {
    const runs = [];
    for (const i of r.picked) runs.length && runs.at(-1)[1] === i - 1 ? runs.at(-1)[1] = i : runs.push([i, i]);
    if (runs.length === 1 && r.picked.length < r.asked.length) return runs[0][0] === r.asked[0] ? `until ${r.end(runs[0][1])}` : runs[0][1] === r.asked.at(-1) ? `from ${r.d(runs[0][0])}` : `${r.d(runs[0][0])} to ${r.end(runs[0][1])}`;
    return runs.map(([x, y]) => `${r.d(x)} to ${r.end(y)}`).join(' and ');
  }
  /** The words to the chef, from the answers given and not sent yet. */
  function letter(k) {
    const low = s => s.toLowerCase(), list = k.asks.filter(a => a.answer && !a.sent), out = [];
    for (const a of list.filter(a => a.answer === 'yes')) {
      const r = read(a), whole = r.picked.length === r.asked.length && a.from != null;
      out.push(`${a.name}: yes, ${a.n ? `${a.set || a.n} ${a.unit} a week` : 'as many as you like'}, ${whole ? span(a) : spans(r)}.`);
    }
    const and = names => names.length < 2 ? names[0] : names.slice(0, -1).join(', ') + ' and ' + names.at(-1);
    const hold = list.filter(a => a.answer === 'hold').map(a => low(a.name)), no = list.filter(a => a.answer === 'no').map(a => low(a.name));
    if (hold.length) out.push(`I’ll let you know about ${and(hold)}.`);
    if (no.length) out.push(`No ${and(no)} this year.`);
    return out.join('\n');
  }
  const left = k => k.asks.filter(a => !a.answer).length;

  /** The kitchen's season: the weeks anything is asked for, by whole months, so that every row stands under the same ones. */
  function season(k) {
    const at = k.asks.flatMap(a => read(a).asked || []); if (!at.length) return null;
    const m0 = monthOf(weeks[Math.min(...at)]), m1 = monthOf(weeks[Math.max(...at)]), list = weeks.map((w, i) => i).filter(i => weeks[i].key.startsWith('2027') && monthOf(weeks[i]) >= m0 && monthOf(weeks[i]) <= m1);
    const months = []; for (const i of list) { const m = monthOf(weeks[i]); months.at(-1)?.m === m ? months.at(-1).n++ : months.push({ m, n: 1 }); }
    return { list, months };
  }

  // ── what the three share: the kitchens in one row, and who is asking ──
  const host = document.getElementById('hvWrap').parentElement, page = h('div.np-kit');
  host.append(page); host.classList.add('kit-host');
  const give = (a, answer) => { a.answer = answer; const k = now(); st.open = Math.max(0, k.asks.findIndex(x => !x.answer)); draw(); };
  const row = () => h('nav.kit-row', { 'aria-label': 'Kitchens' }, kitchens.map(k => h('button', { type: 'button', 'aria-pressed': String(k.id === st.at), onclick: () => { st.at = k.id; st.open = 0; st.week = 0; draw(); } }, h('b', k.name), left(k) ? h('em', String(left(k))) : null)));
  const quote = k => { const n = k.notes.filter(n => n.side === 'chef').at(-1); return h('p.kit-quote', n ? `“${n.text}”` : ''); };
  const until = r => r.kind === 'yes' ? '' : ' ' + spans(r);
  const says = (a, r) => r.none ? 'You don’t grow it.' : !a.n ? `You have it ${r.d(r.asked[0])} to ${r.end(r.asked.at(-1))}.` : r.kind === 'yes' ? 'You have it every week.' : r.kind === 'no' ? 'You are short every week.' : `You have it ${spans(r)}.`;
  const amount = a => a.n ? `${a.n} ${a.unit} a week` : a.crop ? 'Any amount' : 'A suggestion';
  const photo = (a, size) => { const c = a.crop && eng.crop(a.crop), v = c && eng.varietiesOf(a.crop)[0]; return h('span.kit-photo', c ? LRFThumbs.el({ varietyId: v && v.id, cropId: a.crop, color: eng.cropColor(c), label: c.name, size }) : P.icon('field')); };
  const done = a => ({ yes: 'Approved', hold: 'On hold', no: 'Declined' })[a.answer];
  const keys = (a, r) => [r.none ? null : P.key(`Approve${until(r)}`, () => give(a, 'yes'), { look: 'go', big: true, hook: 'yes' }), h('div.kit-two', P.key('Hold', () => give(a, 'hold')), P.key('Decline', () => give(a, 'no')))];
  const tellBar = k => { const n = k.asks.filter(a => a.answer && !a.sent).length; return n ? h('footer.kit-tell', h('p', letter(k).replace(/\n/g, ' ')), P.key(`Send to ${k.name}`, () => { for (const a of k.asks) if (a.answer) a.sent = true; draw(); }, { look: 'go', hook: 'send' })) : null; };

  // ── 1. One at a time: the chef's own card, turned round ──
  function one(k) {
    const a = k.asks[st.open]; if (!a) return none(k);
    const r = read(a);
    return h('section.kit-one', photo(a, 640), h('div', h('small', `${k.name} would like`), h('h2', a.name), h('p.kit-amt', amount(a) + (a.from != null ? `, ${span(a)}` : '')),
      r.none ? null : h('ol.kit-days', r.asked.map(i => { const d = day(weeks[i].key); return h('li', { 'data-short': r.short.includes(i) ? '' : null }, h('small', MONTHS[d.getMonth()].slice(0, 3)), h('b', String(d.getDate()))); })),
      h('p.kit-says', says(a, r)), h('div.kit-acts', a.answer ? h('strong', P.icon('tick'), done(a)) : keys(a, r)),
      h('nav.kit-film', { 'aria-label': 'What they ask for' }, k.asks.map((x, i) => h('button', { type: 'button', 'aria-label': x.name, 'aria-pressed': String(i === st.open), 'data-done': x.answer ? '' : null, onclick: () => { st.open = i; draw(); } }, photo(x, 72), x.answer ? h('i', P.icon('tick')) : null)))));
  }
  // ── 2. Week by week: pick a week, see their box ──
  function week(k) {
    const s = season(k); if (!s) return none(k);
    const reads = k.asks.map(a => [a, read(a)]).filter(([, r]) => !r.none), at = i => reads.filter(([, r]) => r.asked.includes(i)), ok = i => at(i).filter(([, r]) => !r.short.includes(i)).length;
    const list = s.list.filter(i => at(i).length); if (!list.includes(st.week)) st.week = list[0];
    const w = st.week, box = at(w), full = ok(w) === box.length;
    return [h('nav.kit-dates', { 'aria-label': 'Weeks' }, list.map((i, n) => { const d = day(weeks[i].key), first = !n || d.getMonth() !== day(weeks[list[n - 1]].key).getMonth(); return h('button', { type: 'button', 'aria-pressed': String(i === w), 'data-short': ok(i) < at(i).length ? '' : null, 'aria-label': `Week of ${said(d)}, ${ok(i)} of ${at(i).length} crops`, onclick: () => { st.week = i; draw(); } }, h('small', first ? MONTHS[d.getMonth()] : ''), h('b', String(d.getDate())), h('i')); })),
      h('section.kit-box', h('header', h('h2', `Week of ${said(day(weeks[w].key))}`), h('p', full ? 'You have everything they ask for' : `You have ${ok(w)} of ${box.length}`), P.key('Approve every full week', () => { for (const [a, r] of reads) if (r.can.length) a.answer = 'yes'; draw(); }, { look: 'go', big: true, hook: 'yes' })),
        h('div', box.map(([a, r]) => h('figure', { 'data-short': r.short.includes(w) ? '' : null }, photo(a, 420), h('figcaption', h('b', a.name), h('span', a.n ? `${a.n} ${a.unit}` : 'Any amount'), h('em', r.short.includes(w) ? r.have[w] < 0.5 ? 'You have none' : `You have ${Math.round(r.have[w])}` : `You have ${LRFUI.num(Math.round(r.have[w]))}`))))))];
  }
  // ── 3. Cards: every ask at once, a photo and its months ──
  function cards(k) {
    const s = season(k); if (!k.asks.length) return none(k);
    return h('section.kit-cards', k.asks.map(a => {
      const r = read(a);
      return h('article', { 'data-done': a.answer || null }, photo(a, 420), h('div', h('h3', a.name), h('p', amount(a)),
        r.none ? h('p.kit-says.kit-gone', says(a, r)) : h('ol.kit-mon', s.months.map(({ m }) => { const all = r.asked.filter(i => monthOf(weeks[i]) === m), can = all.filter(i => !r.short.includes(i)); return h('li', { dataset: { is: !all.length ? 'off' : can.length === all.length ? 'have' : can.length ? 'part' : 'short' }, 'aria-label': `${MONTHS[m]}, ${can.length} of ${all.length} weeks` }, MONTHS[m].slice(0, 3)); })),
        r.none ? null : h('p.kit-says', says(a, r)), h('div.kit-acts', a.answer ? h('strong', { dataset: { is: a.answer } }, a.answer === 'yes' ? P.icon('tick') : null, done(a)) : keys(a, r))));
    }));
  }
  const none = k => h('section.kit-none', h('h2', k.page ? 'Nothing asked for yet' : 'No page yet'));
  function draw() {
    const k = now(); clear(page); page.dataset.way = st.way;
    page.append(P.head('Kitchens', { tabs: [['harvest', 'Forecast'], ['pick', 'Harvest sheet'], ['orders', 'Orders'], ['stock', 'Inventory'], ['invoices', 'Invoices']], view: '', open: () => {}, name: 'Harvest', keys: P.key('New kitchen', () => {}, { icon: 'plus', look: 'white' }) }),
      h('div.kit-page', row(), h('header.kit-who', quote(k), P.key('Write a note', () => {}, { look: 'white' }), P.key('What they see', () => {}, { look: 'white' })), { one, week, cards }[st.way](k), tellBar(k)));
  }
  window.kitDraw = draw; App.on('phone', draw); draw();
})();
