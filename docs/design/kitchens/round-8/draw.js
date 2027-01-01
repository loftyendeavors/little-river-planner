/* Drawing only: more than its share for one kitchen in one week, laid over the running planner. Not the code to build.
 * The amounts are the planner's own (js/forecast.js, weekSupply) and the shares are the plan's. Nothing is saved. */
(root => {
  const App = root.LRFApp, F = root.LRFForecast, P = root.LRFParts, { h, num } = root.LRFUI;
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], day = k => `${MON[+k.slice(5, 7) - 1]} ${+k.slice(8)}`;
  const G = root.GIVE = { row: 'lettuce_head|head', crop: 'lettuce_head', name: 'Lettuce', ask: 120, unit: 'heads', who: 'guest', from: '2027-07-01', to: '2027-09-01', given: {}, falls: {}, st: null };
  const model = () => F.kept(App.state.engine, { use: 'commercial' });
  const supply = k => G.falls[k] ?? Math.floor(F.weekSupply(model(), App.state.engine, G.row, k, { use: 'commercial' }).available);
  const weeks = () => F.periods(model(), 'week').map(w => w.key).filter(k => k >= G.from && k < G.to);
  const buyers = () => App.state.plan.customers.filter(c => c.share > 0);
  /** A week divided: what is free goes first, then the others give up in step with their shares. */
  function split(k, amount) {
    const S = supply(k), all = buyers(), total = all.reduce((n, c) => n + c.share, 0), of = c => Math.floor(S * c.share / Math.max(100, total));
    const me = all.find(c => c.id === G.who), was = of(me), g = amount ?? was, others = all.filter(c => c !== me).map(c => ({ name: c.name, share: c.share, was: of(c) }));
    const kept = others.reduce((n, o) => n + o.was, 0), over = Math.max(0, Math.min(g, S) + kept - S), sum = others.reduce((n, o) => n + o.share, 0);
    for (const o of others) o.now = o.was - Math.round(over * o.share / sum);
    const now = Math.min(g, S);
    return { S, was, g, now, others, free: Math.max(0, S - now - others.reduce((n, o) => n + o.now, 0)), gone: Math.max(0, g - S) };
  }
  let box = null;
  function draw() {
    const { week, amount } = G.st, keys = weeks(), top = Math.max(G.ask, ...keys.map(supply)), TALL = 272, px = n => n / top * TALL, s = split(week, amount);
    const set = n => { G.st.amount = Math.max(0, Math.min(supply(week), Math.round(n))); draw(); };
    const part = (of, n, name, was) => (n > 0 ? h('i', { style: { height: `${px(n)}px`, flex: 'none' }, dataset: { of }, 'data-thin': !!name && px(n) < 24 }, name ? [h('span', name), was != null && was !== n && px(n) > 20 ? h('small', `was ${num(was)}`) : null, h('b', num(n))] : null) : null);
    const cols = keys.map(k => {
      const on = k === week, d = on ? s : split(k, G.given[k]);
      return h(on ? 'div.kg-week' : 'button.kg-week', { type: on ? null : 'button', 'data-on': on, 'aria-label': `Week of ${day(k)}`, onclick: () => { if (!on) { G.st = { week: k, amount: G.given[k] ?? Math.min(G.ask, supply(k)) }; draw(); } } },
        part('them', d.now, on && 'Guest Kitchen', d.gone ? null : d.was), part('other', d.others.reduce((n, o) => n + o.now, 0), on && 'Everyone else', d.others.reduce((n, o) => n + o.was, 0)), part('free', d.free, on && 'Free'), part('gone', d.gone, on && 'Not coming'),
        on ? h('div.kg-grip', { role: 'slider', tabIndex: 0, 'aria-label': 'Heads for Guest Kitchen', 'aria-valuenow': s.now, 'aria-valuemin': 0, 'aria-valuemax': s.S, style: { bottom: `${px(d.now)}px` }, onkeydown: e => { const by = { ArrowUp: 1, ArrowDown: -1 }[e.key]; if (by) { e.preventDefault(); set(s.g + by); } },
          onpointerdown: e => { const y = e.clientY, from = s.g, move = m => set(from + (y - m.clientY) / TALL * top), stop = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', stop); }; addEventListener('pointermove', move); addEventListener('pointerup', stop); } }) : null);
    });
    const lose = s.others.filter(o => o.now < o.was), given = G.given[week] === s.g;
    const says = s.gone ? `Only ${num(s.S)} are coming now. You gave ${num(s.g)}, and that stands until you change it.` : s.g <= s.was ? 'This is their share.' : lose.length ? 'More than is free, so the others give up:' : 'It comes from what is free. Nobody gives anything up.';
    const step = P.stepper('Heads for Guest Kitchen', s.g, G.unit, by => set(s.g + by * 5), { least: 0, most: s.S, typed: { id: 'kgAmount', set: n => set(n ?? s.g) } });
    const body = [
      h('div.kg-pic', { style: { height: `${TALL + 24}px` } }, cols, h('div.kg-ask', { style: { bottom: `${px(G.ask)}px` } })),
      h('div.kg-days', keys.map(k => h('span', { 'data-on': k === week }, k === week ? `Week of ${day(k)}` : +k.slice(8) < 8 ? MON[+k.slice(5, 7) - 1] : ''))),
      h('div.kg-set', step, h('p', { role: 'status', 'data-is': s.gone ? 'short' : null }, says)),
      lose.length && !s.gone ? h('ul.kg-lose', lose.map(o => h('li', h('span', o.name), h('b', `${num(o.was - o.now)}`), h('small', `of their ${num(o.was)}`)))) : null,
      h('footer', s.gone ? P.key(`Give ${num(s.S)} instead`, () => { G.given[week] = s.S; set(s.S); }, { look: 'go' }) : P.key(given ? `Given ${num(s.g)}` : `Give ${num(s.g)} heads`, () => { G.given[week] = s.g; close(); }, { look: 'go', shut: given || s.g === s.was }), P.key(`Back to their share, ${num(s.was)}`, () => { delete G.given[week]; set(s.was); }))];
    const next = P.sheet('Lettuce for Guest Kitchen', { note: h('small.kg-key', `They asked for ${num(G.ask)} a week`), close, id: 'kgBox' }, body);
    next.classList.add('kg');
    next.querySelector('header > div').prepend(h('span.np-kt-photo', root.LRFThumbs.el({ varietyId: App.state.engine.varietiesOf(G.crop)[0].id, cropId: G.crop, label: G.name, size: 96 })));
    if (box) box.replaceChildren(...next.childNodes);
    else { document.body.append(box = next); box.tabIndex = -1; box.showModal(); box.focus(); }
  }
  function close() { box?.close(); box?.remove(); box = null; mark(); }
  G.open = (week, amount) => { G.st = { week, amount: amount ?? G.given[week] ?? Math.min(G.ask, supply(week)) }; draw(); };
  /** The line on the kept card that leads here, and the week that was given. */
  function mark() {
    const card = document.querySelector('[data-kitchen="guest"] [data-ask*="lettuce"] .np-kt-open');
    if (!card) return;
    const given = Object.entries(G.given), key = JSON.stringify(given), had = card.querySelector('.kg-more');
    if (had?.dataset.of === key) return;
    had?.remove();
    const own = weeks().map(k => split(k)), least = Math.min(...own.map(s => s.was)), most = Math.max(...own.map(s => s.was));
    card.querySelector('.np-kt-under').after(h('div.kg-more', { dataset: { of: key } }, h('p', given.length ? `You gave them ${given.map(([k, n]) => `${num(n)} for ${day(k)}`).join(', ')}. Other weeks stop at their share.` : `Their page stops at their share, ${least} to ${most} heads a week.`), P.key(given.length ? 'Change it' : 'Give more in a week', () => G.open(weeks().reduce((a, k) => a || (split(k).was < G.ask * 0.9 ? k : ''), '')), { look: 'quiet' })));
  }
  new MutationObserver(mark).observe(document.getElementById('ktWrap'), { childList: true, subtree: true });
})(window);
