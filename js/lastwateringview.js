/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* The last watering of the zone that is open on Water: one answer, one chart and three figures (js/lastwatering.js works them out).
 * What the meter read is the hill in front, and what the approved week counted on is the pale one behind it. It sends and saves nothing. */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, P = root.LRFParts, L = root.LRFLastWatering, E = root.LRFEquipment;
  const { h, num } = UI;
  const HARDLY = 2;   // points: a meter reads in whole percents, so one up is no rise
  let why = '';       // the zone whose Why is open

  const percent = v => `${Math.round(v)}%`, own = words => h('span', { dataset: { own: '' } }, words);
  const hourWords = hour => (at => (at === 0 ? '12 am' : at === 12 ? 'Noon' : at > 12 ? `${at - 12} pm` : `${at} am`))((hour + 24) % 24);
  const count = n => `${n} point${n === 1 ? '' : 's'}`;

  function answerOf(it, weekday, today) {
    const rose = it.gain >= HARDLY, change = it.after && it.before ? `From ${percent(it.before.pct)} to ${percent(it.after.pct)} of usable water` : '', ran = `It ran at ${hourWords(Math.round(it.hourOf(it.run.ms)))}`;
    return {
      read: [rose ? `Up ${count(it.gain)}` : 'Hardly moved', change],
      early: ['No reading yet', `${ran}. The next one tells`],
      silent: ['No reading since', `${ran}. No report after it`],
      unread: ['No reading before', `${ran}. The meter wasn’t heard just before it`],
      rain: ['Rain fell too', `${num(it.rain?.inches, 2)} in ${it.rain?.day === it.day ? 'that day' : `on ${weekday(it.rain?.day)}`}, so the run can’t be told from it`],
      unsure: [today ? 'Rain not known yet' : 'Rain not known', `${change}. That is the run’s doing only if it stayed dry`],
      doubt: ['Its reports don’t agree', 'Irrigation shows them, to keep the right one'],
    }[it.state];
  }
  function chart(it, phone) {
    const x = it.hourOf, first = Math.ceil(x(it.from)), hours = Array.from({ length: Math.floor(x(it.to)) - first + 1 }, (_, i) => first + i), ran = Math.min(hours.at(-1), Math.max(first, Math.round(x(it.run.ms))));
    const read = it.points.map(p => [x(p.ms), p.pct]), expected = (it.expected || []).map(([ms, pct]) => [x(ms), pct]);
    const near = (list, hour) => list.filter(p => Math.abs(p[0] - hour) <= 0.6).sort((a, b) => Math.abs(a[0] - hour) - Math.abs(b[0] - hour))[0], cells = (list, look) => hours.map(hour => [hour, near(list, hour) ? percent(near(list, hour)[1]) : '', look]);
    const all = [...read, ...expected].map(p => p[1]), low = Math.max(0, Math.min(it.line, ...all) - 10), high = Math.max(it.line, ...all) + 12, front = expected.length ? 1 : 0, last = read.at(-1), both = it.state === 'read' || it.state === 'unsure', top = both ? it.after : it.points.at(-1);
    const pins = top ? [{ x: x(top.ms), sheet: front, name: both ? 'After' : 'Last read', figure: percent(top.pct), look: 'strong' }] : [];
    if (both && last[0] - x(top.ms) >= 1.5) pins.push({ x: last[0], sheet: front, name: hourWords(Math.round(last[0])), figure: percent(last[1]) });
    return P.land({ label: `Usable water at the meter, ${hourWords(first)} to ${hourWords(hours.at(-1))}. Under ${percent(it.line)} it is too dry`, from: first - 0.5, to: hours.at(-1) + 0.5, low, high, tall: phone ? 188 : 196,
      sheets: [...(front ? [{ tone: 'more', points: expected }] : []), { tone: 'water', points: read }], line: { at: it.line }, pins, at: [ran - 0.5, ran + 0.5],
      places: hours.map(hour => [hour, own(hourWords(hour)), hour === ran ? 'strong' : null]), rows: [{ cells: cells(read, 'strong') }] });
  }
  const legend = it => h('p.np-ww-legend', h('span', h('i', { dataset: { shade: 'meter' } }), 'Meter'), it.expected ? h('span', h('i', { dataset: { shade: 'forecast' } }), 'Forecast') : null, h('span', h('i', { dataset: { shade: 'line' } }), `Dry line ${percent(it.line)}`));
  function figures(it) {
    const { run, last } = it, off = it.state === 'read' && last?.expected != null ? Math.round(last.pct) - Math.round(last.expected) : null, figure = (words, under) => h('p', h('b', words), h('small', under));
    return h('div.np-ww-totals', figure(run.minutes == null ? 'Not known' : `${num(run.minutes, 0)} min`, run.approved == null ? 'ran' : Math.round(run.minutes) === Math.round(run.approved) ? 'as approved' : `approved ${num(run.approved, 0)}`),
      figure(run.gallons == null ? 'Not known' : `${num(run.gallons, 0)} gal`, run.metered ? 'metered' : run.gallons == null ? 'gallons' : 'estimated'),
      it.state === 'silent' || it.state === 'early' ? figure('Not known', 'at the roots') : off === null ? null : off === 0 ? figure('On forecast', `at ${hourWords(Math.round(it.hourOf(last.ms)))}`) : figure(count(Math.abs(off)), off < 0 ? 'under forecast' : 'over forecast'));
  }
  const reasons = it => ['The meter reads one spot. It can’t say the rest of the bed got wet.', it.run.metered || it.run.gallons == null ? '' : 'The gallons are worked out from the minutes. No flow meter measured them.',
    it.state === 'unsure' ? 'A day’s rain is read once the day has ended.' : '', it.expected ? 'The forecast is this run’s water on top of the reading before it, less what the approved week had the crop drink.' : !it.dry ? 'There is no forecast to set beside it: a forecast of the run alone counts no rain.' : it.before ? 'There is no forecast to set beside it: none was kept with an approved week for that day.' : ''].filter(Boolean);

  /** The card for a zone, or null where it has no marked meter or did not run in the last week. rainOn: the inches known to have fallen on a day, or null. */
  function card(z, { phone, weekday, today, rainOn, redraw }) {
    const book = App.state.plan.lrfNext?.waterFeed || {}, eng = App.state.engine, it = L.look(eng, book, z.id, Date.now(), { soil: z.row.soil, rainOn });
    if (!it) return null;
    const bed = eng.bedOf(it.bedId)?.bed ?? it.bedId, [title, source] = answerOf(it, weekday, E.farmDayOf((it.after || it.run).ms, E.farmTimeZone(eng.plan)) === today), open = why === z.id, feel = it.state === 'silent';
    return h('section.np-card.np-ww-panel', { 'aria-label': 'Last watering', dataset: { hook: 'ww-last', state: it.state } }, h('header', h('h3', 'Last watering'), h('small', UI.own(bed, 'Bed '), `, ${weekday(it.day)}`)),
      h('div.np-ww-says', h('h2', { 'data-own': true }, title), P.key('Why', () => {
        why = open ? '' : z.id;
        redraw();
      }, { hook: 'ww-last-why', look: 'quiet', on: open || null })), h('p.np-ww-source', source), open ? h('ul.np-ww-why', reasons(it).map(words => h('li', words))) : null,
      it.points.length > 1 || it.expected ? [legend(it), chart(it, phone)] : null, figures(it), feel ? h('p.np-ww-feel', h('b', 'Feel the soil in ', UI.own(bed, 'Bed ')), h('small', 'At root depth, on the next walk')) : null);
  }
  root.LRFLastWateringView = { card };
})(window);
