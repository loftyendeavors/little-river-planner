/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* The pickings Scout asks about as she goes through the day (js/scoutguide.js, #1256): how much came in of what is ordered and still to pick. What
 * there is to pick, and how it is recorded, is the Harvest sheet's (js/harvestpage.js); what an answer means is js/picktalk.js. Here is the question,
 * and the picking as it stands large on Today (js/todayasked.js).
 *
 *   LRFScoutPick.questions()   -> her questions, in the order the gardens are walked, each with its `garden`
 *   LRFScoutPick.up(keys)      is a picking what she asks about now: the keys Today was given
 *   LRFScoutPick.block(keys)   that picking, large, or null
 *   LRFScoutPick.unread()      the orders have not been read, so nothing is known of what to pick
 */
(root => {
  'use strict';
  const A = root.LRFApp, E = root.LRFEngine, F = root.LRFForecast, H = root.LRFHarvestDay, T = root.LRFPickTalk, Sheet = root.LRFHarvestPage;
  const { h, num } = root.LRFUI;
  const AHEAD = 2;       // days: what goes out later than this is picked nearer its day, so it keeps
  const MARK = 'pick:';
  const plus = (iso, n) => E.d2s(E.addDays(E.s2d(iso), n)), full = iso => E.s2d(iso).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
  const unitOf = (x, n) => F.unitWord(n, x.unit, x.group), amount = (x, n) => [num(n, 2), unitOf(x, n)].filter(Boolean).join(' ');

  const unread = () => root.LRFOrders.enabled(A) && !Sheet.deliveries().view;
  /** The sheet of the next deliveries where they are near enough to pick for, else null. */
  function sheet() {
    const now = A.today();
    if (!Sheet.deliveries().days.some(d => d.day >= now && d.day <= plus(now, AHEAD))) return null;
    const got = Sheet.toPick({ next: true });
    return got && got.asked && got.day >= now && got.day <= plus(now, AHEAD) ? got : null;
  }
  /** What a kitchen has asked for and can be picked now. */
  const asksFor = x => !!x.ask && !x.done && !x.held && x.garden !== null && x.need > 0;
  /** Her place for it: "Long Rows, bed 2". */
  function where(x) {
    const beds = H.numbers(x.plantings.map(p => p.bed)), many = new Set(x.plantings.map(p => p.bed)).size > 1;
    return [x.stop.name, `${x.kind ? x.kind.toLowerCase() + (many ? 's' : '') : ''} ${beds}`.trim()].filter(Boolean).join(', ');
  }
  const dayOf = iso => (iso === A.today() ? 'today' : iso === plus(A.today(), 1) ? 'tomorrow' : E.s2d(iso).toLocaleDateString('en-US', { weekday: 'long' }));

  function question(key) {
    const find = () => {
      const got = sheet(), x = got && got.lines.find(l => l.key === key);
      return { got, x };
    };
    const look = () => {
      const { got, x } = find();
      if (!x || !asksFor(x)) {
        const done = !!x && x.done;
        return { gone: true, done, said: done ? 'That one’s picked already.' : '', note: done ? 'Already picked' : '' };
      }
      return {
        lead: T.lead(x, dayOf(got.day)), ask: T.ask(x), again: T.ask(x), title: T.title(x), yes: `All ${amount(x, x.need)}`, no: 'Not yet', rows: [MARK + key],
        all: x.need, hear: text => T.hear(text, x, day => root.LRFRiverActions.dateOf(day, true)),
        /** The amount as she heard it, before it is saved. */
        back: (n, date) => {
          const day = date && date !== A.today() ? (date === plus(A.today(), -1) ? 'yesterday' : `on ${full(date)}`) : '';
          return { ask: T.back(x, n, x.stop.name, day), title: `${amount(x, n)}${day ? ` ${day}` : ''}, is that right?`, yes: `Yes, save ${amount(x, n)}`, no: 'No' };
        },
        // what was picked meanwhile, an order that changed or another bed makes it another question
        sig: JSON.stringify([got.day, x.need, x.have, x.plantings.map(p => [p.p.id, p.ripe])])
      };
    };
    function save(view, day, sure, n) {
      const now = look(), { got, x } = find(), today = A.today(), date = day || today, again = (refused, note) => ({ refused, note, again: true });
      if (now.gone || now.sig !== view.sig) return { changed: true };
      if (!(n > 0)) return again('I didn’t get how much.', 'How much was it?');
      if (date > today) return again('That day hasn’t come yet.', 'That day hasn’t come');
      if (date < got.week[0]) return again('That was before this week. Put it down on the Harvest page.', 'Put it down in Harvest');
      const no = H.fill(x, n).map(e => A.pickRefusal(e.plantingId, date)).find(Boolean);
      if (no) return again(date === today ? 'That bed can’t be picked today by the plan.' : 'By the plan, that bed wasn’t in yet on that day.', 'Not saved. Check Harvest');
      const before = A.state.undo.at(-1), wrote = Sheet.write(x, n, date), step = A.state.undo.at(-1);
      if (!wrote || step === before) return { refused: 'I couldn’t put that down.', note: 'Not saved. Check Harvest' };
      if (A.lastChange()?.stored === false) return { stop: 'This browser couldn’t save that. Check the farm’s page before you leave.', note: 'Not saved. See the farm’s page' };
      const left = find().x, more = left && !left.done ? left.need : 0, when = date === today ? '' : date === plus(today, -1) ? 'yesterday' : `on ${full(date)}`;
      return { step, part: more > 0, said: T.saved(x, n, more, when), note: more > 0 ? `${amount(x, more)} to go` : when ? `Saved for ${when.replace(/^on /, '')}` : '' };
    }
    return { look, save, left: 'Okay, it stays on the Harvest page.', items: [] };
  }
  function questions() {
    const got = sheet();
    return got ? got.lines.filter(asksFor).map(x => Object.assign(question(x.key), { place: x.stop.name, garden: x.garden, size: 1 })) : [];
  }

  const up = keys => [...keys].some(k => k.startsWith(MARK));
  function block(keys) {
    const key = [...keys].find(k => k.startsWith(MARK))?.slice(MARK.length), got = key ? sheet() : null, x = got && got.lines.find(l => l.key === key);
    if (!x) return null;
    const share = x.have / (x.have + x.need), words = `${x.name}: see it on the Harvest sheet`;
    const photo = h('button', { type: 'button', 'aria-label': words, title: words, dataset: { kind: 'photo', hook: 'guide-photo' }, onclick: () => Sheet.goTo(key, got.day) },
      h('span.np-asked-shots', { 'data-n': 1 }, h('span', root.LRFThumbs.el({ varietyId: x.photo || undefined, cropId: x.cropId, color: A.state.engine.cropColor(A.state.engine.crop(x.cropId)), label: x.name, size: 160 }))));
    const bar = x.have > 0 ? h('div.np-asked-bar', { style: { '--np-share': `${100 * share}%` } }, h('b', `${amount(x, x.have)} picked`), h('span', `${num(x.need, 2)} to go`)) : null;
    return root.LRFTodayAsked.block([MARK + key], { pics: h('div.np-asked-pics', photo), title: `Pick ${root.LRFScoutWords.crop(x.name)}`, n: amount(x, x.need), of: unitOf(x, 2) ? '' : 'to pick', where: where(x), more: bar });
  }
  root.LRFScoutPick = { questions, up, block, unread };
})(window);
