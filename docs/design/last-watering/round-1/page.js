/* The drawing itself: what js/waterweekview.js would build, from the planner's own parts. Sample readings, one an hour. */
(function (root) {
  'use strict';
  const { h } = root.LRFUI, P = root.LRFParts;
  const HOURS = [10, 11, 12, 13, 14, 15, 16, 17, 18, 19], said = x => (x > 12 ? `${x - 12} pm` : x === 12 ? 'Noon' : `${x} am`), clock = x => h('span', { dataset: { own: '' } }, said(x));
  const METER = [65, 64, 62, 61, 70, 69, 68, 67, 65, 64], FORECAST = [65, 64, 62, 61, 72, 72, 71, 70, 69, 68], RUN = 13;
  const percent = v => (v == null ? '' : `${v}%`), figure = (b, small) => h('p', h('b', b), h('small', small));

  function chart(read, phone) {
    const cells = (list, look) => HOURS.map((x, i) => [x, percent(list[i]), look && look(x)]), last = read.findLastIndex(v => v != null), whole = last === HOURS.length - 1;
    const pins = whole ? [{ x: 14, sheet: 1, name: 'After', figure: '70%', look: 'strong' }, { x: 19, sheet: 1, name: '7 pm', figure: '64%' }]
      : [{ x: HOURS[last], sheet: 1, name: 'Last read', figure: percent(read[last]), look: 'strong' }];
    return P.land({ label: `Usable water at the meter in Bed 3, ${said(HOURS[0])} to ${said(HOURS[HOURS.length - 1])}. Under 50% it is too dry`, from: 9.5, to: 19.5, low: 40, high: 82, tall: phone ? 188 : 216,
      sheets: [{ tone: 'more', points: HOURS.map((x, i) => [x, FORECAST[i]]) }, { tone: 'water', points: HOURS.map((x, i) => [x, read[i]]) }],
      scale: phone ? [] : [[60, '60%'], [70, '70%'], [80, '80%']], line: { at: 50, words: phone ? null : 'Dry line 50%' }, pins, at: [RUN - 0.5, RUN + 0.5], places: HOURS.map(x => [x, clock(x), x === RUN ? 'strong' : null]),
      rows: phone ? [{ cells: cells(read, () => 'strong') }] : [{ sheet: 1, name: 'Meter', cells: cells(read, () => 'strong') }, { sheet: 0, name: 'Forecast', cells: cells(FORECAST) }] });
  }
  const legend = () => h('p.np-ww-legend.lw-legend', h('span', h('i', { dataset: { shade: 'meter' } }), 'Meter'), h('span', h('i', { dataset: { shade: 'forecast' } }), 'Forecast'), h('span', h('i', { dataset: { shade: 'line' } }), 'Dry line 50%'));
  function panel({ read, answer, source, figures, next, why }) {
    const phone = root.innerWidth < 700, more = h('div.np-ww-why', { hidden: true }, why.map(words => h('p', words)));
    const key = P.key('Why', () => { more.hidden = !more.hidden; key.setAttribute('aria-expanded', String(!more.hidden)); }, { look: 'quiet' });
    key.setAttribute('aria-expanded', 'false');
    return h('section.np-card.np-ww-panel', { 'aria-label': 'Last watering' }, h('header', h('h3', 'Last watering'), h('small', 'Bed 3, Monday')),
      h('div.np-ww-says', h('h2', { dataset: { own: '' } }, answer), key), h('p.np-ww-source', source), more, phone ? legend() : null, chart(read, phone),
      h('div.np-ww-totals', figures.map(f => figure(...f))), next ? h('p.lw-next', h('b', next[0]), h('small', next[1])) : null);
  }
  const RAN = ['20 min', 'as approved'], GAVE = ['20 gal', 'estimated'];
  const SPOT = 'The meter reads one spot, in the middle of the bed. It can’t say the ends got wet.', FLOW = 'The clock reports minutes. At 1 gallon a minute, 20 minutes is about 20 gallons. No flow meter measured it.';
  const STATES = {
    read: { read: METER, answer: 'Up 9 points', source: 'From 61% to 70% of usable water', figures: [RAN, GAVE, ['4 points', 'under forecast']], why: ['At 7 pm the meter read 64%. The forecast was 68%.', SPOT, FLOW] },
    missing: { read: METER.map((v, i) => (HOURS[i] > RUN ? null : v)), answer: 'No reading yet', source: 'The clock ran at 1 pm. No report since', figures: [RAN, GAVE, ['Not known', 'at the roots']],
      next: ['Feel the soil in the middle of Bed 3', 'At root depth, on the next walk'], why: ['The pale hill is the forecast, not a reading.', FLOW] },
  };
  const show = () => root.document.getElementById('all').replaceChildren(...Object.values(STATES).map(panel));
  root.addEventListener('DOMContentLoaded', show);
})(window);
