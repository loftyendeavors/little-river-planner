/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* "Use your own yields next year?" (#1605): a side of the Forecast from December 1 until it is answered, and one line on Today that opens it.
 * js/ownyields.js reads the season; the answer is App.setOwnYields. A yield off its figure has one row: its weeks as dots, the figure now
 * and the grower's own, what the same plan would then give, and a switch.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, P = root.LRFParts, F = root.LRFForecast, Own = root.LRFOwnYields;
  const { h, num } = UI, plural = (n, one) => `${num(n)} ${one}${n === 1 ? '' : 's'}`;
  const WHERE = { field: 'In the field', tunnel: 'In the tunnels', heated: 'In the heated houses', tower: 'On the towers' };
  const FAR = 0.5;   // the strip ends at half under and half over; a week further off stands at its end
  // a saved record makes a new forecast, as it makes a new engine
  const reads = new WeakMap(), pressed = new Map();   // what the season says, for each forecast and day; and the switches pressed, by year and yield

  /** The season's yields to ask about, or null where there is nothing to ask today. */
  function asking() {
    const today = App.today(), year = App.planYear();
    if (!App.state.ready || !Own.due(App.state.plan, year, today)) return null;
    const model = root.LRFHarvestView.model('commercial'), was = reads.get(model);
    if (was && was.today === today) return was.led.asked.length ? was.led : null;
    // a part left out has no forecast from that day on, so a week it was picked in reads as far over: the yields are read from the beds that are left alone
    const eng = App.state.engine, shows = App.shows(eng), seen = App.seenEngine(), entries = App.harvestEntries();
    const [over, picks] = shows.all ? [model, entries] : [F.kept(seen, { year, use: 'commercial' }), entries.filter(x => shows.planting(eng.planting(x.plantingId)))];
    const brings = m => m.rows.reduce((n, r) => n + r.worth, 0);   // this season holds what a part gave before it was left out; the same plan again would not
    const led = { ...Own.read(over, seen, picks, today), year, worth: brings(model), again: brings(over) };
    reads.set(model, { today, led });
    return led.asked.length ? led : null;
  }
  const pressKey = (led, x) => led.year + '|' + x.key, isOn = (led, x) => pressed.get(pressKey(led, x)) ?? !x.thin;
  const money = n => `$${num(Math.round(Math.abs(n)))}`, sign = n => (n < 0 ? '−' : '+'), pct = n => `${Math.round(Math.abs(n) * 100)}%`;
  const nameOf = x => {
    const v = x.kind === 'varieties' ? App.state.engine.variety(x.id) : null;
    return UI.cropName(x.row.name) + (v && v.name ? ` · ${v.name}` : '');
  };
  const unitOf = x => `${F.unitWord(2, x.row.unit, x.row.group) || 'each'} a ${x.basis === 'ft' ? 'foot' : 'plant'}${x.weekly ? ' a week' : ''}`;

  /** A dot for each week written down, by how far it was from its forecast; the bar ends at the yield asked about. */
  function strip(x) {
    const at = v => 50 + Math.max(-FAR, Math.min(FAR, v)) / FAR * 48, end = at(x.off);
    return h('div.np-oy-strip', { role: 'img', 'aria-label': `${plural(x.told, x.once ? 'planting' : 'week')} written down, ${pct(x.off)} ${x.off < 0 ? 'under' : 'over'}`, 'data-way': x.off < 0 ? 'under' : 'over' },
      h('i.np-oy-bar', { style: { left: `${Math.min(50, end)}%`, width: `${Math.abs(end - 50)}%` } }), h('i.np-oy-mid'), x.parts.map(v => h('i.np-oy-dot', { style: { left: `${at(v)}%` } })));
  }
  function rowOf(led, x, i) {
    const on = isOn(led, x), next = led.year + 1, of = x.once ? 'plantings' : 'weeks';
    function press() {
      pressed.set(pressKey(led, x), !on);
      root.LRFHarvestView.render();
    }
    const toggle = P.toggle(`Use your own yield for ${nameOf(x)}, ${WHERE[x.env].toLowerCase()}, in ${next}`, press, on);
    toggle.id = 'hvOwn' + i;
    return h('li.np-oy-row', { 'data-on': on, dataset: { hook: 'own-yield', key: x.key } },
      h('div.np-oy-crop', P.tile({ cropId: x.row.cropId, color: x.row.color, label: x.row.name }, true), h('p', h('b', nameOf(x)), h('small', WHERE[x.env]))), strip(x),
      h('p.np-oy-yield', h('span', { 'data-used': !on, 'aria-label': `Now ${num(x.value, 3)}` }, num(x.value, 3)), h('b', { 'aria-label': `Yours ${num(x.to, 3)}` }, num(x.to, 3)), h('small', unitOf(x))),
      x.thin ? h('p.np-oy-next', { 'data-thin': true }, h('b', `Only ${x.told} of ${x.of} ${of} written down`), h('small', on ? `${sign(x.worth)}${money(x.worth)}` : 'Too few to go by, so it is left as it is'))
        : h('p.np-oy-next', h('b', sign(x.amount) + F.amount(Math.abs(x.amount), x.row.unit, x.row.group)), h('small', `${sign(x.worth)}${money(x.worth)}`)), toggle);
  }
  /** The question, as a page of its own under the Forecast's head. */
  function page(led) {
    const next = led.year + 1, on = led.asked.filter(x => isOn(led, x)), more = on.reduce((n, x) => n + x.worth, 0), phone = P.onPhone(), n = led.asked.length;
    const use = P.key(on.length ? `Use ${on.length === 1 ? 'this one' : `these ${num(on.length)}`} in ${next}` : 'Keep them all', () => App.setOwnYields(on), { look: 'go', big: phone, hook: 'own-use' });
    const none = P.key('Not this year', () => App.setOwnYields([]), { look: 'quiet', hook: 'own-none' }), keys = h('div.np-oy-keys', phone ? [use, none] : [none, use]);
    const rest = [led.close ? `The other ${num(led.close)} ${led.close === 1 ? 'was close, and stays' : 'were close, and stay'}.` : '', led.few ? `${num(led.few)} ${led.few === 1 ? 'has' : 'have'} too little written down to tell.` : ''].filter(Boolean).join(' ');
    return h('section.np-oy', { 'aria-label': `Use your own yields in ${next}?`, dataset: { hook: 'own-yields' } },
      h('header', h('div', h('h2', `Use your own yields in ${next}?`), h('p', `${plural(n, 'yield')} ${n === 1 ? 'was' : 'were'} ${Math.round(root.LRFPicked.OFF * 100)}% or more off ${n === 1 ? 'its' : 'their'} figure this season. ${rest}`)), phone ? null : keys),
      phone ? null : h('div.np-oy-row.np-oy-heads', { 'aria-hidden': 'true' }, h('span'), h('span.np-oy-scale', h('i', '50% under'), h('i', 'As forecast'), h('i', '50% over')), h('span', 'Yield now, and yours'), h('span', `The same plan in ${next}`), h('span', 'Use it')),
      h('ul', led.asked.map((x, i) => rowOf(led, x, i))),
      h('footer', h('p', h('b', `The same plan would bring ${money(led.again + more)} in ${next}`), h('small', `${on.length ? `${money(more)} ${more < 0 ? 'less' : 'more'} than by today’s figures. ` : ''}${led.year} stays as it was forecast.`)),
        h('p.np-oy-key', h('i.np-oy-dot'), led.asked.some(x => x.once) ? 'A dot is one week you wrote down, or one planting of a crop cut once' : 'A dot is one week you wrote down')), phone ? keys : null);
  }
  /** Today's one line while the question stands. */
  function line() {
    const led = asking();
    if (!led) return null;
    const n = led.asked.length;
    return h('div.np-line-card', { dataset: { hook: 'own-yields-line' } }, h('p', `${plural(n, 'yield')} ${n === 1 ? 'was' : 'were'} well off this season. Use your own in ${led.year + 1}?`),
      h('div', P.key('Look', () => root.LRFHarvestView.askYields(), { hook: 'own-yields-open' })));
  }
  root.LRFYieldAsk = { asking, page, line };
})(window);
