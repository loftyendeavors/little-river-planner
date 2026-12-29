/* The drawing of Kitchens, laid over the running planner on the made-up farm. It works, so it can be pressed; it is not the code to build.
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
  const st = window.KIT = { at: 'marsh', view: 'asked', open: 0, step: '', q: '', words: null, writing: false, making: false, draft: null, kitchens };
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

  // ── an ask by the week: one pillar a week, full where the farm has what is asked ──
  const level = (a, r, i) => a.n ? Math.min(1, r.have[i] / (a.set || a.n)) : 1;
  const tone = (r, i) => r.short.includes(i) ? 'short' : 'have';
  const pillar = (a, r, i) => h('i.kit-pillar', { dataset: { is: tone(r, i) }, style: { '--level': `${Math.round(level(a, r, i) * 100)}%` } });
  /** The kitchen's season: the weeks anything is asked for, by whole months, so that every row stands under the same ones. */
  function season(k) {
    const at = k.asks.flatMap(a => read(a).asked || []); if (!at.length) return null;
    const m0 = monthOf(weeks[Math.min(...at)]), m1 = monthOf(weeks[Math.max(...at)]), list = weeks.map((w, i) => i).filter(i => weeks[i].key.startsWith('2027') && monthOf(weeks[i]) >= m0 && monthOf(weeks[i]) <= m1);
    const months = []; for (const i of list) { const m = monthOf(weeks[i]); months.at(-1)?.m === m ? months.at(-1).n++ : months.push({ m, n: 1 }); }
    return { list, months };
  }
  const row = (a, r, list) => h('span.kit-weeks', { role: 'img', 'aria-label': r.word, style: { '--n': list.length } }, list.map(i => r.asked.includes(i) ? pillar(a, r, i) : h('i')));
  /** The pressed ask: its weeks stand up where they are, under the same months, with what the farm has in each. A press takes a week in or out of the answer. */
  const big = (a, r, list) => h('div.kit-weeks.kit-big', { style: { '--n': list.length } }, list.map((i, at) => {
    if (!r.asked.includes(i)) return h('i');
    const n = Math.round(r.have[i]), on = r.picked.includes(i), day0 = day(weeks[i].key), first = phone() && (!at || monthOf(weeks[i]) !== monthOf(weeks[list[at - 1]]));
    return h('button', { type: 'button', 'aria-pressed': String(on), 'aria-label': `Week of ${r.d(i)}: ${n} ${a.unit}`, onclick: () => { a.turned = new Set(a.turned || []); a.turned.has(i) ? a.turned.delete(i) : a.turned.add(i); draw(); } },
      h('span.kit-tube', { 'data-low': level(a, r, i) < 0.24 ? '' : null }, pillar(a, r, i), h('b', LRFUI.num(n))), h('small', phone() ? h('b', first ? MONTHS[monthOf(weeks[i])].slice(0, 3) : '') : null, String(day0.getDate())));
  }));
  function give(a, answer) {
    const k = now(); a.answer = answer; a.sent = false; st.words = null; st.writing = false;
    st.open = k.asks.findIndex(x => !x.answer); draw();
  }
  const stateOf = (a, r) => ({ yes: `${r.picked?.length} week${r.picked?.length === 1 ? '' : 's'}`, hold: 'On hold', no: 'Declined' })[a.answer];
  function askRow(a, i, k, s) {
    const r = read(a), on = st.open === i, state = stateOf(a, r), press = () => { st.open = on ? -1 : i; draw(); };
    const word = state ? h('span.kit-word', { dataset: { is: a.answer } }, a.answer === 'yes' ? P.icon('tick') : null, a.answer === 'yes' ? h('span.kit-aloud', 'Approved, ') : null, state) : h('span.kit-word', { dataset: { is: r.none ? 'none' : r.kind } }, a.why && !a.crop ? a.why : r.word);
    const strip = r.none || !s ? h('span.kit-weeks') : on ? null : row(a, r, phone() ? r.asked : s.list);
    const head = h('button.kit-ask', { type: 'button', 'aria-expanded': String(on), onclick: press }, thumb(a.crop, 48), h('span.kit-nm', h('b', a.name), h('small', a.n ? `${a.set || a.n} ${a.unit} a week` : a.crop ? 'Any amount' : 'A suggestion')), strip, word, phone() && !r.none && !on ? h('span.kit-ends', h('small', r.d(r.asked[0])), h('small', r.end(r.asked.at(-1)))) : null);
    return h('div.kit-row', { 'data-open': on, 'data-typed': on && !!a.n }, head, on && !r.none ? big(a, r, phone() ? r.asked : s.list) : null, on ? answer(a, r, k) : null);
  }
  /** The pressed ask in full, with its three answers. */
  function answer(a, r, k) {
    const typed = a.n ? h('label.kit-amount', h('input', { type: 'number', value: a.set || a.n, 'aria-label': `${a.name}, ${a.unit} a week`, onchange: e => { a.set = +e.target.value || a.n; a.turned = null; draw(); } }), h('small', phone() ? a.unit : `${a.unit} a week`)) : null;
    const n = r.picked?.length, yes = r.none ? null : P.key(n === r.asked.length ? 'Approve every week' : n ? `Approve ${n} week${n === 1 ? '' : 's'}` : 'Approve', () => give(a, 'yes'), { look: 'go', big: true, hook: 'yes' });
    return h('div.kit-answer', phone() ? null : typed, h('div.kit-keys', yes, P.key('Hold', () => give(a, 'hold'), { hook: 'hold' }), P.key('Decline', () => give(a, 'no'), { hook: 'no' }), phone() ? typed : null, r.short?.length ? h('button.kit-link', { type: 'button' }, `Plan more ${a.name.toLowerCase()}`) : null));
  }
  /** The kitchen at a glance: how much of everything it asks for can be filled, and one key that says yes to all of that. */
  function lead(k) {
    const left = k.asks.filter(a => !a.answer), rs = left.map(a => [a, read(a)]), can = rs.filter(([, r]) => !r.none && r.picked.length), n = can.reduce((t, [, r]) => t + r.picked.length, 0), all = rs.reduce((t, [, r]) => t + (r.asked?.length || 0), 0);
    const fresh = left.length === k.asks.length, sees = st.view === 'sees', d = sees ? seen(k) : null;
    const lacks = rs.filter(([, r]) => r.kind === 'part' || r.kind === 'no').map(([a, r]) => `${a.name.toLowerCase()} ${r.head.replace('Short ', '')}`), none = rs.filter(([, r]) => r.none).map(([a]) => a.name.toLowerCase());
    const says = [lacks.length ? `Short of ${lacks.join(', ')}.` : '', none.length ? `You don’t grow ${none.join(', ')}.` : ''].filter(Boolean).join(' ');
    const head = sees ? !k.page ? 'No page yet' : `${MODE[d.mode]}${d.share ? `, ${d.share}% share` : ''}` : !k.asks.length ? 'Nothing asked for' : !left.length ? 'Everything answered' : !all ? `${left.length} left to answer` : n === all ? `You can fill all ${all} weeks` : `You can fill ${n} of ${all} weeks`;
    const yes = () => { for (const [a] of can) { a.answer = 'yes'; a.sent = false; } st.words = null; st.writing = false; st.open = k.asks.findIndex(a => !a.answer); draw(); };
    const s = LRFUI.s;
    return h('section.kit-lead', s('svg', { viewBox: '0 0 800 160', preserveAspectRatio: 'none', 'aria-hidden': 'true' }, s('path', { d: 'M0 92C140 40 250 62 390 96S650 130 800 58V160H0Z', fill: '#fff', opacity: '.07' }), s('path', { d: 'M0 128C170 84 330 150 500 118S720 84 800 104V160H0Z', fill: '#06301c', opacity: '.28' })),
      phone() ? null : h('header', h('b', k.name), views(k)), h('div', h('div', h('h2', head), sees || !says ? null : h('p', says)), !sees && can.length > (fresh ? 1 : 0) ? P.key(`Approve ${n} weeks`, yes, { look: 'white', big: true, hook: 'all' }) : null));
  }
  function asked(k) {
    const s = season(k), rows = k.asks.map((a, i) => askRow(a, i, k, s));
    const when = id => { const rw = rowOf(id); if (!rw) return ''; const on = weeks.map((w, i) => i).filter(i => weeks[i].key.startsWith('2027') && F.sum(rw.days, weeks[i].i0, weeks[i].i1) > 0.5); return on.length ? `${MONTHS[monthOf(weeks[on[0]])].slice(0, 3)}\u00a0to\u00a0${MONTHS[monthOf(weeks[on.at(-1)])].slice(0, 3)}` : ''; };
    const would = (k.would || []).length ? h('div.kit-would', h('h3', 'They would use'), h('div', k.would.map(id => h('figure', thumb(id, 64), h('figcaption', LRFUI.cropName(eng.crop(id).name)), h('small', when(id)))))) : null;
    return h('div.kit-asked', s && !phone() ? h('div.kit-months', h('span.kit-weeks', { style: { '--n': s.list.length } }, s.months.map(m => h('b', { style: { gridColumn: `span ${m.n}` } }, MONTHS[m.m]))), h('span.kit-key', h('span', { 'data-is': 'have' }, h('i'), 'You have it'), h('span', { 'data-is': 'short' }, h('i'), 'Short'))) : null, rows.length ? rows : h('p.kit-none', k.page ? 'Nothing asked for yet.' : 'They have no page yet.'), would);
  }

  // ── what they see ──
  const KINDS = [['veg', 'Vegetables'], ['micro', 'Microgreens'], ['flower', 'Flowers']];
  const kindOf = c => { const g = F.groupOf(c, eng.unitOf(c), App.state.plan.lrfNext?.groups); return g === 'produce' ? 'veg' : g; };
  function seen(k) {
    if (!st.draft || st.draft.id !== k.id) st.draft = { id: k.id, mode: k.mode, share: k.share, kinds: new Set(k.kinds || ['veg', 'micro']), hidden: new Set(k.hidden || []), of: '' };
    return st.draft;
  }
  const catalog = mode => { const ids = new Set(model.rows.map(r => r.cropId)); return eng.crops().filter(c => !c.deleted && c.active !== false && !eng.isCoverCrop?.(c) && (mode === 'library' || ids.has(c.id))); };
  function shares(d) {
    const parts = kitchens.map(k => ({ k, n: k.id === d.id ? d.share : k.share })).filter(x => x.n > 0), sum = parts.reduce((n, x) => n + x.n, 0), rest = 100 - sum;
    return h('div.kit-shares', { role: 'img', 'aria-label': parts.map(x => `${x.k.name} ${x.n}%`).join(', ') + `, ${Math.max(0, rest)}% stays with the farm` },
      parts.map(x => h('span', { 'data-on': x.k.id === d.id, style: { flexGrow: x.n } }, h('i'), h('b', x.n + '%'), h('small', x.k.name))), rest > 0 ? h('span', { 'data-rest': '', style: { flexGrow: rest } }, h('i'), h('b', rest + '%'), h('small', 'The farm')) : null);
  }
  /** A crop's weeks from May to November, as one slim strip under its photo. */
  const YEAR = weeks.map((w, i) => i).filter(i => weeks[i].key.startsWith('2027') && monthOf(weeks[i]) >= 4 && monthOf(weeks[i]) <= 10);
  const strip = id => { const rw = rowOf(id); return h('span.kit-strip', { 'aria-hidden': 'true' }, YEAR.map(i => h('i', { 'data-on': !!rw && F.sum(rw.days, weeks[i].i0, weeks[i].i1) > 0.5 }))); };
  function sees(k) {
    const d = seen(k), live = d.mode === 'live', all = catalog(d.mode), turn = f => { f(); draw(); };
    const list = KINDS.filter(([id]) => d.kinds.has(id)).flatMap(([id]) => all.filter(c => kindOf(c) === id));
    const cropEl = c => {
      const vs = eng.varietiesOf(c.id), off = d.hidden.has(c.id), kept = vs.filter(v => !d.hidden.has(v.id)).length;
      return h('div.kit-crop', { 'data-off': off }, h('button', { type: 'button', 'aria-pressed': String(!off), 'aria-label': `${c.name}, ${off ? 'hidden' : 'shown'}`, onclick: () => turn(() => off ? d.hidden.delete(c.id) : d.hidden.add(c.id)) }, thumb(c.id, 104), h('b', LRFUI.cropName(c.name).replace(/ · .*/, ''))), strip(c.id),
        off ? h('small', 'Hidden') : vs.length > 1 ? h('button.kit-vars', { type: 'button', 'aria-expanded': String(d.of === c.id), onclick: () => turn(() => { d.of = d.of === c.id ? '' : c.id; }) }, `${kept < vs.length ? `${kept} of ` : ''}${vs.length} varieties`) : h('small', vs[0] ? LRFUI.cropName(vs[0].name) : ''));
    };
    const varsEl = c => h('div.kit-open', eng.varietiesOf(c.id).map(v => { const off = d.hidden.has(v.id); return h('button', { type: 'button', 'aria-pressed': String(!off), onclick: () => turn(() => off ? d.hidden.delete(v.id) : d.hidden.add(v.id)) }, h('span.np-tile', LRFThumbs.el({ varietyId: v.id, color: eng.cropColor(c), label: v.name, size: 40 })), h('span', v.name)); }));
    const per = phone() ? 3 : 5, grid = [], at = list.findIndex(c => c.id === d.of);
    list.forEach((c, i) => { grid.push(cropEl(c)); if (at >= 0 && (i === list.length - 1 || i % per === per - 1) && Math.floor(i / per) === Math.floor(at / per)) grid.push(varsEl(list[at])); });
    return h('div.kit-sees',
      h('section', h('h3', 'Their page'), h('div.kit-line', P.segment('Their page', [['plan', 'Season planning'], ['live', 'Live harvest']], live ? 'live' : 'plan', v => turn(() => { d.mode = v === 'live' ? 'live' : k.mode === 'live' ? 'planned' : k.mode; })),
        live ? h('small', 'Their share of each week, with prices') : P.segment('Crops to pick from', [['planned', 'Planned crops'], ['library', 'Full seed library']], d.mode, v => turn(() => { d.mode = v; })))),
      live || d.share ? h('section', h('h3', 'Share of the harvest'), h('div.kit-line.kit-share', P.stepper('Share', d.share, '%', by => turn(() => { d.share = Math.max(0, Math.min(100, d.share + by * 5)); }), { least: 0, most: 100, typed: { id: 'kitShare', set: n => turn(() => { d.share = Math.max(0, Math.min(100, n ?? d.share)); }) } }), shares(d))) : null,
      h('section', h('div.kit-line', h('h3', 'Crops'), h('span.kit-grow'), KINDS.map(([id, name]) => { const n = all.filter(c => kindOf(c) === id).length; return P.key([h('span', name), h('small', String(n))], () => turn(() => d.kinds.has(id) ? d.kinds.delete(id) : d.kinds.add(id)), { on: d.kinds.has(id) }); }), P.key('', () => {}, { icon: 'find', label: 'Find a crop' })),
        h('p.kit-stripkey', h('span', 'May'), h('span.kit-strip', YEAR.map(() => h('i', { 'data-on': true }))), h('span', 'November'), h('small', 'The weeks you have each crop')), h('div.kit-wall', grid)));
  }
  const MODE = { live: 'Live harvest', planned: 'Season planning', library: 'Season planning' };
  function changes(k) {
    const d = seen(k), out = [];
    if (d.mode !== k.mode) out.push(['Page', MODE[k.mode] + (k.mode === 'library' ? ', full library' : ''), MODE[d.mode] + (d.mode === 'library' ? ', full library' : '')]);
    if (d.share !== k.share) out.push(['Share', k.share + '%', d.share + '%']);
    const was = new Set(k.kinds || ['veg', 'micro']);
    for (const [id, name] of KINDS) if (was.has(id) !== d.kinds.has(id)) out.push([name, was.has(id) ? 'Shown' : 'Hidden', d.kinds.has(id) ? 'Shown' : 'Hidden']);
    const had = new Set(k.hidden || []);
    for (const c of eng.crops()) {
      if (had.has(c.id) !== d.hidden.has(c.id)) out.push([LRFUI.cropName(c.name), had.has(c.id) ? 'Hidden' : 'Shown', d.hidden.has(c.id) ? 'Hidden' : 'Shown', c.id]);
      const vs = eng.varietiesOf(c.id), n = s => vs.filter(v => !s.has(v.id)).length;
      if (n(had) !== n(d.hidden)) out.push([LRFUI.cropName(c.name), `${n(had)} varieties`, String(n(d.hidden)), c.id]);
    }
    return out;
  }

  // ── the card at the right: the words that go, or the page that opens ──
  function bubble(n, k) { return h('div.kit-said', { 'data-side': n.side }, h('small', n.side === 'farm' ? `You, ${n.at}` : n.at), h('p', n.text)); }
  function talk(k) {
    const words = st.words ?? letter(k), last = k.notes.slice(-2);
    const send = () => { k.notes.push({ side: 'farm', at: 'Just now', text: words }); for (const a of k.asks) if (a.answer) a.sent = true; st.words = null; st.writing = false; st.step = ''; draw(); };
    if (!k.page) return null;
    return h('aside.kit-side', { 'data-telling': !!words || st.writing }, h('h3', words ? `Tell ${k.name}` : 'Notes'), h('div.kit-talk', last.map(n => bubble(n, k)), !last.length && !words && !st.writing ? h('p.kit-mut', 'No notes yet.') : null,
      st.writing ? h('textarea', { rows: 4, 'aria-label': `Note to ${k.name}`, placeholder: 'Write a note', oninput: e => { st.words = e.target.value; } }, words) : words ? h('div.kit-said', { 'data-side': 'farm', 'data-new': '' }, h('p', words)) : null),
    words || st.writing ? [words && !st.writing ? h('button.kit-link', { type: 'button', onclick: () => { st.words = words; st.writing = true; draw(); } }, 'Change the words') : null, P.key('Save and send', send, { look: 'go', big: true, hook: 'send' }), letter(k) ? P.key('Save, I told them', send) : null,
      P.key('Leave it as it was', () => { for (const a of k.asks) if (!a.sent) a.answer = undefined; st.words = null; st.writing = false; st.step = ''; st.open = k.asks.findIndex(a => !a.answer); draw(); }, { look: 'quiet' })]
      : P.key('Write a note', () => { st.writing = true; st.words = ''; draw(); }));
  }
  function door(k) {
    const list = changes(k), d = seen(k);
    const link = !k.page ? null : [h('div.kit-inv', h('b', 'Invitation'), h('small', `Opens ${k.name}’s page`), h('div.kit-two', P.key('Text it', () => {}, { look: list.length ? null : 'go' }), P.key('Copy', () => {}, { icon: 'copy' }))), h('button.kit-line-key', { type: 'button' }, h('span', h('b', 'Short link'), h('small', 'For a browser that has opened it before')), P.icon('copy')), h('button.kit-line-key', { type: 'button', 'data-off': '' }, h('span', h('b', 'Withdraw'), h('small', 'Closes the page and drops their requests')), P.icon('right'))];
    const save = () => { Object.assign(k, { mode: d.mode, share: d.share, kinds: [...d.kinds], hidden: [...d.hidden], page: true, since: 'today' }); st.draft = null; draw(); };
    return h('aside.kit-side', h('h3', k.page ? list.length ? 'What changes' : 'Their link' : 'Make their page'),
      k.page ? list.length ? h('div.kit-chg', list.map(([name, a, b, id]) => h('p', id ? thumb(id, 40) : null, h('b', name), h('span', h('s', a), P.icon('to'), h('b', b))))) : null : h('p.kit-mut', 'Pick what they see. The page opens with its own link, only for them.'),
      !k.page || list.length ? h('div.kit-save', P.key(k.page ? 'Update their page' : 'Make their page', save, { look: 'go', big: true, hook: 'save' }), k.page ? P.key('Leave it as it was', () => { st.draft = null; draw(); }, { look: 'quiet' }) : null) : link);
  }

  // ── the list, and the page ──
  function line(k) {
    const n = left(k), pics = k.asks.filter(a => !a.answer && a.crop).slice(0, 6);
    return h('button.kit-kitchen', { type: 'button', 'aria-pressed': String(k.id === st.at && !st.making), onclick: () => { st.at = k.id; st.view = k.page ? 'asked' : 'sees'; st.making = false; st.words = null; st.writing = false; st.step = phone() ? 'kitchen' : ''; st.open = k.asks.findIndex(a => !a.answer); draw(); } },
      h('span', h('b', k.name), h('small', k.page ? MODE[k.mode] + (k.share ? `, ${k.share}%` : '') : 'No page yet')), n ? h('em', `${n} to answer`) : null, pics.length ? h('span.kit-pics', pics.map(a => thumb(a.crop, 28))) : null);
  }
  function listEl() { return h('nav.kit-list', { 'aria-label': 'Kitchens' }, [...kitchens].sort((a, b) => !!left(b) - !!left(a)).map(line)); }
  function newKitchen() {
    const box = h('input', { type: 'text', maxlength: 60, 'aria-label': 'Name of the kitchen', placeholder: 'Restaurant or chef' });
    return h('section.kit-card', h('header', h('h2', 'New kitchen')), h('div.kit-form', box, P.key('Save kitchen', () => { const name = box.value.trim(); if (!name) return; kitchens.push({ id: 'n' + kitchens.length, name, share: 0, mode: 'planned', page: false, asks: [], notes: [] }); st.at = kitchens.at(-1).id; st.making = false; st.view = 'sees'; draw(); }, { look: 'go' }), P.key('Cancel', () => { st.making = false; draw(); }, { look: 'quiet' })));
  }
  const host = document.getElementById('hvWrap').parentElement, page = h('div.np-kit');
  host.append(page); host.classList.add('kit-host');
  function views(k) { const n = left(k), one = [['asked', 'Asked for'], ['sees', 'What they see']]; if (phone() && k.page) one.push(['notes', 'Notes']); return P.phoneTabs(k.name, one, st.view, v => { st.view = v; st.step = phone() ? 'kitchen' : ''; draw(); }); }
  function draw() {
    const k = now(), tall = host.scrollTop, body = () => st.view === 'asked' ? asked(k) : sees(k), side = () => st.view === 'asked' ? talk(k) : door(k);
    clear(page); page.dataset.step = st.step; page.dataset.view = st.view;
    if (phone()) {
      if (!st.step) page.append(P.phoneHead('Kitchens', { back: () => {}, keys: P.key('', () => {}, { icon: 'plus', look: 'white', label: 'New kitchen' }) }), listEl());
      else if (st.step !== 'kitchen') page.append(P.phoneHead(k.name, { note: st.step === 'tell' ? 'Your answer' : 'Their page', back: () => { st.step = 'kitchen'; draw(); } }), side());
      else {
        const n = k.asks.filter(a => a.answer && !a.sent).length, c = st.view === 'sees' ? changes(k).length : 0, foot = (word, to) => h('div.kit-foot', P.key(word, () => { st.step = to; draw(); }, { look: 'go', big: true }));
        page.append(P.phoneHead(k.name, { note: MODE[k.mode], back: () => { st.step = ''; draw(); } }), views(k));
        if (st.view === 'notes') page.append(talk(k));
        else if (st.view === 'sees') { if (!c) page.append(door(k)); page.append(h('section.kit-card', sees(k))); if (c && k.page) page.append(foot(`Next: ${c} ${c === 1 ? 'change' : 'changes'}`, 'save')); }
        else { if (k.asks.length) page.append(lead(k)); page.append(h('section.kit-card', asked(k))); if (n) page.append(foot('Next: tell them', 'tell')); }
      }
    } else {
      page.append(P.head('Kitchens', { tabs: [['harvest', 'Forecast'], ['pick', 'Harvest sheet'], ['orders', 'Orders'], ['stock', 'Inventory'], ['invoices', 'Invoices']], view: '', open: () => {}, name: 'Harvest', keys: P.key('New kitchen', () => { st.making = true; draw(); }, { icon: 'plus', look: 'white' }) }),
        h('div.kit-three', listEl(), st.making ? newKitchen() : h('div.kit-mid', lead(k), h('section.kit-card', body())), st.making ? null : h('div.kit-right', side())));
    }
    host.scrollTop = tall;
  }
  window.kitDraw = draw; addEventListener('resize', draw); App.on('phone', draw); draw();
})();
