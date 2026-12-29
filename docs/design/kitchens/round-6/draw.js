/* Kitchens as cards, each ask with a square for every week: what the farm has reads without opening a card. Laid over the running planner on the made-up farm. It works, so it can be pressed; it is not the code to build.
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
  const ask = (crop, name, n, unit, from, to, one) => ({ crop, name, n, unit, from, to, one });
  const kitchens = [
    { id: 'marsh', name: 'Marsh Table', page: true, note: 'We open May 20. Carrots with their tops on, please.', asks: [
      ask('carrot', 'Carrots', 20, 'bunches', 6, 7), ask('tomato_cherry', 'Cherry tomatoes', 10, 'lb', 6, 8), ask('basil', 'Basil', 10, 'lb', 5, 7), { crop: 'fennel', name: 'Fennel', n: 0, unit: 'heads' },
      ask('cilantro', 'Cilantro', 20, 'bunches', 5, 7), ask('beet', 'Beets', 15, 'bunches', 6, 7), ask('eggplant_asian', 'Eggplant', 15, 'lb', 7, 8), { crop: '', name: 'Husk cherries', n: 0 }] },
    { id: 'guest', name: 'Guest Kitchen', page: true, note: 'Could we have more lettuce in June and July?', asks: [
      ask('lettuce_head', 'Lettuce', 120, 'heads', 5, 6), ask('cucumber', 'Cucumbers', 40, 'lb', 5, 8), ask('tomato', 'Tomatoes', 40, 'lb', 6, 8), ask('parsley', 'Parsley', 20, 'bunches', 6, 8), ask('radish', 'Radishes', 20, 'bunches', 5, 6)] },
    { id: 'harbor', name: 'Harbor Café', page: true, asks: [
      ask('summer_squash', 'Summer squash', 40, 'lb', 6, 7), ask('pepper', 'Peppers', 20, 'lb', 6, 8), ask('potato', 'Potatoes', 30, 'lb', 6, 7), ask('zinnia', 'Zinnias', 100, 'stems', 6, 8)] },
    { id: 'dune', name: 'Dune House', page: true, asks: [ask('cabbage', 'Cabbage', 20, 'heads', 5, 6), ask('blackberry', 'Blackberries', 8, 'lb', 7, 8), ask('raspberry', 'Raspberries', 8, 'lb', 7, 8)] },
    { id: 'ferry', name: 'Ferry Landing', page: false, asks: [] }];
  const st = window.KIT = { at: '', open: -1, telling: '', kitchens };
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
    if (runs.length > 2) { const out = r.asked.filter(i => !r.picked.includes(i)).map(r.d); return `all but the ${out.length === 1 ? 'week' : 'weeks'} of ${out.length === 1 ? out[0] : out.slice(0, -1).join(', ') + ' and ' + out.at(-1)}`; }
    return runs.map(([x, y]) => `${r.d(x)} to ${r.end(y)}`).join(' and ');
  }
  /** The words to the chef, from the answers given and not sent yet. */
  function letter(k) {
    const low = s => s.toLowerCase(), list = k.asks.filter(a => a.answer && !a.sent), out = [];
    for (const a of list.filter(a => a.answer === 'yes')) {
      const r = read(a), whole = r.picked.length === r.asked.length && a.from != null;
      out.push(`${a.name}: yes, ${a.n ? `${a.set || a.n} ${a.unit} a week` : 'as many as you like'}, ${whole ? span(a) : spans(r).startsWith('all but') ? `${span(a)}, ${spans(r)}` : spans(r)}.`);
    }
    const and = names => names.length < 2 ? names[0] : names.slice(0, -1).join(', ') + ' and ' + names.at(-1);
    const hold = list.filter(a => a.answer === 'hold').map(a => low(a.name)), no = list.filter(a => a.answer === 'no').map(a => low(a.name));
    if (hold.length) out.push(`I’ll let you know about ${and(hold)}.`);
    if (no.length) out.push(`No ${and(no)} this year.`);
    return out.join('\n');
  }
  const left = k => k.asks.filter(a => !a.answer).length;


  // ── the board: a kitchen a row, an ask a small card, its months always in the same four places ──
  const host = document.getElementById('hvWrap').parentElement, page = h('div.np-kit');
  host.append(page); host.classList.add('kit-host');
  const MON = [5, 6, 7, 8];
  const give = (a, answer) => { a.answer = answer; st.open = -1; draw(); };
  const amount = a => a.n ? `${a.set || a.n} ${a.unit === 'each' ? '' : a.unit + ' '}a week` : a.crop ? 'Any amount' : 'You don’t grow it';
  const photo = (a, size) => { const c = a.crop && eng.crop(a.crop), v = c && eng.varietiesOf(a.crop)[0]; return h('span.kit-photo', c ? LRFThumbs.el({ varietyId: v && v.id, cropId: a.crop, color: eng.cropColor(c), label: c.name, size }) : P.icon('field')); };
  const DONE = { yes: 'Approved', hold: 'On hold', no: 'Declined' };
  const weeksSaid = n => `${n} ${n === 1 ? 'week' : 'weeks'}`;
  /** A square a week, June to September on every card, so the same week stands in the same place. Filled: the farm has it. Ringed: short. Pale: not asked for. */
  const squares = r => h('span.kit-weeks', { role: 'img', 'aria-label': `${r.asked.length - r.short.length} of ${r.asked.length} weeks` }, MON.map(m => {
    const all = weeks.map((w, i) => i).filter(i => monthOf(weeks[i]) === m && weeks[i].key.startsWith('2027'));
    return h('span', { 'data-off': all.some(i => r.asked.includes(i)) ? null : '' }, h('small', MONTHS[m].slice(0, 3)), h('i', all.map(i => h('u', { dataset: { is: !r.asked.includes(i) ? 'off' : r.short.includes(i) ? 'short' : 'have' } }))));
  }));
  /** The asks the farm can fill whole come first, then by how much of each it has. */
  const share = a => { const r = read(a); return r.none ? -1 : (r.asked.length - r.short.length) / r.asked.length; };
  for (const k of kitchens) k.asks.sort((a, b) => share(b) - share(a));
  function card(a, k, i) {
    const r = read(a), id = `${k.id}-${i}`, on = st.at === k.id && st.open === i;
    return h('article.kit-ask', { 'data-on': on ? '' : null, 'data-done': a.answer || null },
      h('button.kit-face', { type: 'button', 'aria-expanded': String(on), 'aria-label': `${a.name}, ${amount(a)}`, dataset: { hook: id }, onclick: () => { st.telling = ''; st.at = k.id; st.open = on ? -1 : i; draw(); } }, photo(a, 96), h('span.kit-what', h('b', a.name), h('small', amount(a))), r.none ? null : squares(r)),
      a.answer ? h('span.kit-done', { dataset: { is: a.answer } }, h('b', DONE[a.answer]), a.answer === 'yes' ? h('small', weeksSaid(r.picked.length)) : null)
        : r.none || !r.picked.length ? h('button.kit-yes', { type: 'button', onclick: () => give(a, 'no') }, h('b', 'Decline'))
        : h('button.kit-yes', { type: 'button', onclick: () => give(a, 'yes') }, h('b', 'Approve'), h('small', weeksSaid(r.picked.length))),
      on ? open(a, r, k) : null);
  }
  /** A card pressed: its amount to change, its weeks to take in or out, and the other two answers. */
  function open(a, r, k) {
    const n = r.picked?.length;
    return h('div.kit-open', { role: 'dialog', 'aria-label': a.name }, h('header', h('h3', a.name), a.n ? h('label.kit-amount', h('input', { type: 'number', value: a.set || a.n, 'aria-label': 'Amount a week', onchange: e => { a.set = +e.target.value || a.n; a.turned = null; draw(); } }), h('small', a.unit === 'each' ? 'a week' : `${a.unit} a week`)) : null, P.key('', () => { st.open = -1; draw(); }, { icon: 'close', label: 'Close', look: 'quiet' })),
      r.none ? null : h('div.kit-days', r.asked.map(i => { const d = day(weeks[i].key), yes = r.picked.includes(i); return h('button', { type: 'button', 'aria-pressed': String(yes), 'data-short': r.short.includes(i) ? '' : null, onclick: () => { a.turned = new Set(a.turned || []); a.turned.has(i) ? a.turned.delete(i) : a.turned.add(i); draw(); } }, h('small', `${MONTHS[d.getMonth()].slice(0, 3)} ${d.getDate()}`), h('b', r.have[i] < 10 ? num(r.have[i]) : LRFUI.num(Math.round(r.have[i])))); })),
      r.none ? null : h('p.kit-mut', 'What you have each week. Press a week to leave it out.'),
      h('footer', r.none ? null : P.key(`Approve ${weeksSaid(n)}`, () => give(a, 'yes'), { look: 'go' }), P.key('Hold', () => give(a, 'hold')), P.key('Decline', () => give(a, 'no'))));
  }
  function tell(k) {
    return h('div.kit-open.kit-tell', { role: 'dialog', 'aria-label': `Tell ${k.name}` }, h('header', h('h3', `Tell ${k.name}`), P.key('', () => { st.telling = ''; draw(); }, { icon: 'close', label: 'Close', look: 'quiet' })), h('p', letter(k)),
      h('footer', P.key('Send', () => { for (const a of k.asks) if (a.answer) a.sent = true; st.telling = ''; draw(); }, { look: 'go' }), P.key('Change the words', () => {}), P.key('Undo', () => { for (const a of k.asks) if (!a.sent) a.answer = undefined; st.telling = ''; draw(); })));
  }
  function kitchen(k) {
    const can = k.asks.filter(a => !a.answer && !read(a).none && read(a).picked.length), n = left(k), ready = k.asks.filter(a => a.answer && !a.sent).length;
    return h('section.kit-kitchen', h('header', h('button.kit-name', { type: 'button' }, h('h2', k.name), P.icon('right')), !k.page ? h('small', 'No page yet') : n ? h('em', `${n} to answer`) : h('small', 'All answered'), k.note ? h('p', `“${k.note}”`) : null,
      ready ? P.key(`Send ${ready} ${ready === 1 ? 'answer' : 'answers'}`, () => { st.open = -1; st.telling = k.id; draw(); }, { look: 'go', hook: `send-${k.id}` }) : can.length ? P.key('Approve what you have', () => { for (const a of can) a.answer = 'yes'; st.open = -1; draw(); }, { look: 'white' }) : null, st.telling === k.id ? tell(k) : null),
      h('div', k.asks.length ? k.asks.map((a, i) => card(a, k, i)) : P.key('Make their page', () => {})));
  }
  function draw() {
    const tall = host.scrollTop, small = document.body.classList.contains('phone'), key = small ? P.key('', () => {}, { icon: 'plus', look: 'white', label: 'New kitchen' }) : P.key('New kitchen', () => {}, { icon: 'plus', look: 'white' });
    clear(page);
    page.append(small ? P.phoneHead('Kitchens', { back: () => {}, keys: key }) : P.head('Kitchens', { tabs: [['harvest', 'Forecast'], ['pick', 'Harvest sheet'], ['orders', 'Orders'], ['stock', 'Inventory'], ['invoices', 'Invoices']], view: '', open: () => {}, name: 'Harvest', keys: key }), h('div.kit-board', kitchens.map(kitchen)));
    const told = h('p.kit-key', h('u', { dataset: { is: 'have' } }), 'You have it', h('u', { dataset: { is: 'short' } }), 'Short'), end = page.querySelector('.np-head > :last-child');
    small ? page.querySelector('.kit-board').before(told) : end.before(told);
    host.scrollTop = tall;
    const box = page.querySelector('.kit-open'); if (box && !small && box.getBoundingClientRect().bottom > innerHeight - 12) box.dataset.up = '';
  }
  window.kitDraw = draw; App.on('phone', draw); draw();
})();
