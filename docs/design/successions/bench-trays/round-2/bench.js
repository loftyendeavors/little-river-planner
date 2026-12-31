/* Bench trays on Successions, polished: what is sown every Monday, the extra on top of it, and the room left on the heated benches.
   D holds figures the planner's own code worked out (benchRoom, batches): the benches week by week, and what one extra tray a week of each crop adds. */
window.BenchTrays = (host, D, { photo, small, back, amounts }) => {
  const { h, clear, s } = LRFUI, P = LRFParts, M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const date = k => new Date(`${k}T12:00:00`), say = (k, long) => `${(long ? LONG : M)[date(k).getMonth()]} ${date(k).getDate()}`, num = n => n.toLocaleString('en-US');
  const sunday = k => { const d = date(k); d.setDate(d.getDate() + 6); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };   // the last day of a week
  const words = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six'];
  const from = small() ? '2027-03-15' : '2027-03-01', until = '2027-11-29', lo = D.keys.findIndex(k => k >= from), hi = D.keys.findIndex(k => k >= until), ks = D.keys.slice(lo, hi + 1), n = ks.length;
  const x = k => (date(k) - date(ks[0])) / 6048e5, part = v => `${(100 * v / n).toFixed(2)}%`;
  const first = D.crops.map(() => 1), S = { ex: first.slice(), saved: D.crops.map(() => 0), open: null, at: null, was: null };
  Object.assign(S, host.__start || {});
  const months = ks.reduce((out, k, i) => { const m = date(k).getMonth(), l = out.at(-1); if (l?.m === m) l.z = i + 1; else out.push({ m, a: i, z: i + 1 }); return out; }, []);
  const total = ex => D.crops.reduce((a, c, i) => a + c.trays + c.more * ex[i], 0);
  const benches = ex => D.base.map((b, k) => Math.round(b + D.crops.reduce((a, c, i) => a + ex[i] * c.inc[k], 0)));

  function draw(focus) {
    const tiny = small(), w = benches(S.ex), base = D.base.map(Math.round), top = Math.max(...w), peak = w.indexOf(top), over = w.map((v, k) => [k, v]).filter(([, v]) => v > D.cap);
    const more = total(S.ex) - total(S.saved), extra = total(S.ex) - total(D.crops.map(() => 0)), same = S.ex.every(v => v === S.ex[0]), some = S.ex.map((v, i) => [v, i]).filter(([v]) => v), kept = !more && S.ex.join() === S.saved.join() && extra > 0;
    const ans = over.length ? `${num(top - D.cap)} tray${top - D.cap > 1 ? 's' : ''} too many on ${say(D.keys[peak], true)}.`
      : !extra ? 'No tray to spare if one fails.'
      : same ? `${words[S.ex[0]] || S.ex[0]} extra of each ${S.ex[0] > 1 ? 'fit' : 'fits'} all season.`
      : some.length === 1 ? `${words[some[0][0]] || some[0][0]} extra ${D.crops[some[0][1]].name} ${some[0][0] > 1 ? 'fit' : 'fits'} all season.` : 'The extra trays fit all season.';
    const soon = some.map(([, i]) => D.crops[i].runs[0].from).sort()[0];
    const run = over.length ? `The heated benches are over full from ${say(D.keys[over[0][0]], true)} to ${say(sunday(D.keys[over.at(-1)[0]]), true)}. Take some off to add the rest.`
      : !extra ? 'What is sown is exactly what the kitchens want.' : `The first extra is sown Monday, ${say(soon, true)}.`;
    const at = S.at ?? peak, free = D.cap - w[at], X = k => k - lo + 0.5;
    const pts = v => ks.map((_, i) => [i + 0.5, v[i + lo]]), high = 330;
    const hill = P.land({ label: 'Trays on the heated benches', from: 0, to: n, tall: tiny ? 168 : 180, high: Math.max(high, top + 60),
      scale: [[0, '0'], [100, '100'], [200, tiny ? '200' : '200 trays']], sheets: extra ? [{ points: pts(w) }, { points: pts(base), tone: 'pale' }] : [{ points: pts(base), tone: 'pale' }],
      shade: months.filter(q => q.m % 2).map(q => [q.a, q.z]), line: { at: D.cap, words: `Full, ${D.cap}` },
      pins: [{ x: X(at), y: w[at], name: say(D.keys[at]), figure: free < 0 ? `${-free} too many` : `${free} free`, look: free < 0 ? 'needs' : 'strong' }],
      places: months.filter(q => q.z - q.a > 2).map(q => [q.a + 0.15, M[q.m]]),
      own: over.length ? c => { const id = 'bt-over-clip', p = pts(w); return { over: [s('clipPath', { id }, s('rect', { x: 0, y: -40, width: c.wide, height: c.Y(D.cap) + 40 })), s('path', { class: 'bt-over', fill: 'var(--np-hot)', d: `${c.edge(p)}V${c.tall + 9}H${c.X(p[0][0])}Z`, 'clip-path': `url(#${id})` })] }; } : null });
    const view = hill.querySelector('.np-land-view'), seek = e => { const r = view.getBoundingClientRect(), k = lo + Math.max(0, Math.min(n - 1, Math.floor((e.clientX - r.left) / r.width * n))); if (k !== at) { S.at = k; draw(); } };
    view.addEventListener('pointerdown', e => { S.drag = true; seek(e); });
    view.addEventListener('pointermove', e => { if (S.drag) seek(e); });
    const row = (c, i) => {
      const e = S.ex[i], open = S.open === i;
      return h('div.bt-crop', h('div.bt-row',
        h('button.bt-who', { type: 'button', 'aria-expanded': String(open), dataset: { k: `who${i}` }, onclick: () => { S.open = open ? null : i; draw(`who${i}`); } }, photo(i), h('span', h('b', c.name), h('span', `${Math.round((date(c.runs[0].ready) - date(c.runs[0].from)) / 864e5)} days to ready`, P.icon('down')))),
        h('div.bt-line', c.runs.map(q => h('span.bt-run', { style: { left: part(x(q.from)), width: part(x(q.last) + 1 - x(q.from)), '--bt-extra': `${(100 * e / (q.n + e)).toFixed(1)}%` } }, h('i'), h('span', h('b', num(q.n + e)), h('em', say(q.from)))))),
        P.stepper(`Extra ${c.name}`, e, '', d => { S.ex[i] = Math.max(0, Math.min(9, e + d)); S.at = null; draw(`step${i}${d}`); }, { least: 0, most: 9 })),
        open ? h('div.bt-list', c.runs.map(q => h('div', h('span', h('b', `${q.n + e} every Monday`)), h('span', `${say(q.from)} to ${say(q.last)}`), h('span', e ? `${q.n} for the kitchens, ${e} extra` : `all ${q.n} for the kitchens`)))) : null);
    };
    const save = () => { S.was = S.saved.slice(); S.saved = S.ex.slice(); draw('go'); }, undo = () => { S.saved = S.was || D.crops.map(() => 0); S.was = null; draw('go'); };
    const state = kept ? h('p', { role: 'status' }, P.icon('tick'), h('span', h('b', `${num(extra)} ${tiny ? 'added' : 'extra trays are in the plan'}`), S.was ? null : ''))
      : h('p', { role: 'status', 'data-over': over.length ? 'true' : null }, h('span', h('b', over.length ? `${num(top - D.cap)} too many` : `${num(D.cap - top)} places free`), tiny ? `on ${say(D.keys[peak])}` : `on the fullest day, ${say(D.keys[peak], true)}`));
    const go = kept ? P.key('Undo', undo, { look: 'pale' }) : over.length ? P.key('Does Not Fit', () => {}, { shut: true })
      : more > 0 ? P.key(`Add ${num(more)} Trays`, save, { look: 'go' }) : more < 0 ? P.key(`Take ${num(-more)} Trays Off`, save, { look: 'go' }) : S.ex.join() !== S.saved.join() ? P.key('Save The Change', save, { look: 'go' }) : P.key('Nothing To Add', () => {}, { shut: true });
    go.dataset.k = 'go';
    const scroll = host.scrollTop;
    clear(host).classList.add('bt');
    host.append(...[tiny ? h('button.np-cs-back', { type: 'button', onclick: back }, P.icon('left'), 'All Crops') : null,
      h('header', h('div', h('p', 'Bench Trays'), h('h2.np-cs-ans', ans), h('p', run))),
      h('div.bt-time', h('div.bt-sum', h('p', h('b', num(total(S.ex))), tiny ? 'trays' : 'trays this season'), h('p', h('b', num(extra)), 'of them extra')), h('div.bt-hill', hill)),
      h('div.bt-names', h('h3', 'Sown Every Monday'), h('h3', 'Extra A Week')), h('div', D.crops.map(row)),
      tiny ? P.key('Kitchens’ Amounts', amounts, { look: 'pale' }) : null,
      h('div.bt-foot', state, tiny ? null : P.key('Kitchens’ Amounts', amounts, { look: 'pale' }), go)].filter(Boolean));
    if (tiny) host.querySelector(':scope > .np-key').classList.add('bt-more');
    D.crops.forEach((_, i) => { const [a, b] = host.querySelectorAll('.bt-crop')[i].querySelectorAll('.np-step .np-key'); a.dataset.k = `step${i}-1`; b.dataset.k = `step${i}1`; });
    host.scrollTop = scroll;
    if (focus) host.querySelector(`[data-k="${focus}"]`)?.focus({ preventScroll: true });
  }
  addEventListener('pointerup', () => { S.drag = false; });
  addEventListener('pointercancel', () => { S.drag = false; });
  draw();
  return { S, draw, benches, total };
};
