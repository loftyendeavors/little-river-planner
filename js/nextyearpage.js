/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* "Next year" (#1762), a page of Crops: how many beds of each crop to plant next year, settled one crop at a time. js/nextyear.js reads the
 * season. A crop's beds stand under the weeks they were picked: the ones that didn't sell are pale, and one that kitchens asked for is an
 * outline until it is taken. What is pressed is kept here until the answers are saved together, by App.setNextBeds. No planting moves.
 * Until a crop can be settled the page says from which day, and what it will go by.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, P = root.LRFParts, E = root.LRFEngine, F = root.LRFForecast, Next = root.LRFNextYear;
  const { h, num } = UI, WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
  // the crop on screen; open: on a phone, a crop is open; every: all its beds are listed there
  const state = { key: '', open: false, every: false };
  const settle = new Set(), pressed = new Map();   // the crops counted as sold out before their time, and what is pressed for a crop: { marks, done, add, entry, off, over }, both by year and crop: `entry` is the answer as it was given, `off` that the saved one was taken back, `over` the one that was saved then
  let kept = null;

  const total = (list, of) => list.reduce((n, x) => n + of(x), 0), wordOf = n => WORDS[n] || num(n), upper = s => s.charAt(0).toUpperCase() + s.slice(1);
  const PROPER = /^(Swiss|Asian|Brussels|Chinese|Thai|Italian|French)\b/, nameOf = x => UI.cropName(x.name), low = x => (PROPER.test(nameOf(x)) ? nameOf(x) : nameOf(x).charAt(0).toLowerCase() + nameOf(x).slice(1));
  const plural = (n, one) => (n === 1 ? one : one + 's'), beds = n => `${num(n)} ${plural(n, 'bed')}`, are = x => (/s$/.test(nameOf(x)) ? 'are' : 'is');
  const big = n => num(n, n < 10 ? 1 : 0), usd = n => `$${num(Math.round(n))}`, unitOf = (x, n = 2) => F.unitWord(n, x.unit, x.group) || 'each', day = iso => UI.day(E.s2d(iso)), long = iso => E.s2d(iso).toLocaleDateString('en-US', { month: 'long', day: 'numeric' });
  const names = list => (list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`);
  const asks = x => x.out.length + x.add.length > 0, many = x => x.out.length >= x.add.length;
  const own = () => App.state.plan.lrfNext || {};

  /** The season as js/nextyear.js reads it, worked out once for a plan, a day and what is counted as sold out. */
  function season() {
    const plan = App.state.plan, said = Next.answerOf(plan), saved = said && said.year === App.planYear() ? said.set : [], year = App.planYear(), today = App.today(), key = JSON.stringify([year, today, [...settle]]);
    if (kept && kept.plan === plan && kept.key === key) return kept.led;
    // a part of the farm left out has no forecast from that day on, so the season is read from the beds as they were before (js/yieldask.js does the same)
    const eng = App.state.engine, shows = App.shows(eng), seen = App.seenEngine(), entries = App.harvestEntries();
    const inSight = x => shows.planting(eng.planting(x.plantingId)), model = shows.all ? root.LRFHarvestView.model('commercial') : F.kept(seen, { year, use: 'commercial' });
    // an invoice doesn't say which part of the farm a crop came from, so what was picked on a part switched off is counted as there to sell
    const [picks, elsewhere] = shows.all ? [entries, []] : [entries.filter(inSight), entries.filter(x => !inSight(x) && F.pickUse(eng, x) === 'commercial')];
    // a crop with an answer saved has been settled, on this device or another
    const mine = new Set([...settle].filter(k => k.startsWith(year + '|')).map(k => k.slice(String(year).length + 1)).concat(saved.map(x => x.key)));
    const led = Next.read(model, seen, { entries: picks, elsewhere, sales: root.LRFSales.live(own().sales), book: own().waterFeed, today, settle: mine });
    const some = led.rows.filter(asks), told = new Set(saved.filter(x => x.out.length || x.add.length).map(x => x.key));
    // and one whose saved answer changes its beds stays on the page, also where the season no longer asks for it
    led.list = [...some.filter(many), ...some.filter(x => !many(x)), ...led.rows.filter(x => !asks(x) && told.has(x.key))];
    const each = led.rows.filter(x => x.each > 0);
    led.usual = each.length > 1 ? total(each, x => x.each) / each.length : 0;
    kept = { plan, key, led };
    return led;
  }

  // ── what is answered ──
  const pressKey = (led, x) => led.year + '|' + x.key;
  const saidOf = led => {
    const said = Next.answerOf(App.state.plan);
    return said && said.year === led.year ? said : null;
  };
  /** A crop's bars in the order they are picked: { bed, fresh, name, id }. */
  const barsOf = (x, add) => [...x.beds.map(bed => ({ bed, id: bed.ids.join(), name: bedName(bed) })), ...add.map((bed, i) => ({ bed, id: `new ${i} ${bed.from}`, fresh: true, name: 'New bed' }))].sort((a, b) => (a.bed.from < b.bed.from ? -1 : a.bed.from > b.bed.from ? 1 : 0));
  function bedName(bed) {
    const b = App.state.engine.bedOf(bed.bedId), g = b && App.state.engine.gardenOf(b);
    return b ? `${g ? g.name + ' ' : ''}${b.bed}` : 'A bed';
  }
  const savedOf = (led, x) => (saidOf(led)?.set || []).find(s => s.key === x.key);
  /** What is pressed for a crop, as long as its saved answer is the one it was pressed over: once that is saved anew, here or on another device, the plan's stands. */
  const pressedOf = (led, x) => {
    const now = pressed.get(pressKey(led, x));
    return now && now.over === JSON.stringify(savedOf(led, x)) ? now : null;
  };
  /** What stands for a crop: { marks, done, add }. `add` are its beds to add, and the marks the ones of all its beds that change: as pressed, or as saved, or as the season says. */
  function sayOf(led, x) {
    const now = pressedOf(led, x), said = savedOf(led, x);
    if (now) return { ...now, bars: barsOf(x, now.add) };
    if (!said) return { ...asRead(x), bars: barsOf(x, x.add) };
    const add = said.add.map(b => Next.bedOn(led, x, b)), bars = barsOf(x, add);
    return { marks: new Set(bars.filter(b => b.fresh || b.bed.ids.some(id => said.out.includes(id))).map(b => b.id)), done: true, add, bars };
  }
  /** A crop as the season asks for it, with nothing answered yet. */
  const asRead = x => ({ marks: new Set([...x.out.map(b => b.ids.join()), ...barsOf(x, x.add).filter(b => b.fresh).map(b => b.id)]), done: false, add: x.add });
  const split = say => ({ out: say.bars.filter(b => !b.fresh && say.marks.has(b.id)).map(b => b.bed), add: say.bars.filter(b => b.fresh && say.marks.has(b.id)).map(b => b.bed) });
  const bedsNext = (x, say) => x.beds.length - split(say).out.length + split(say).add.length;
  const draw = key => root.LRFCropView.focusNext(key);
  function put(led, x, say, focus) {
    const { marks, done, add, off } = say;
    pressed.set(pressKey(led, x), { marks, done, add, off: !done && off, over: JSON.stringify(savedOf(led, x)), entry: done ? Next.answer(led.year, [{ row: x, ...split(say) }]).set[0] : null });
    if (done) state.every = false;
    draw(focus);
  }
  function show(x, focus) {
    Object.assign(state, { key: x ? x.key : state.key, open: !!x, every: false });
    draw(focus);
    if (P.onPhone()) for (const el of [document.getElementById('assumeView'), document.getElementById('cdNext'), document.scrollingElement]) if (el) el.scrollTop = 0;
  }

  // ── the list ──
  const thumb = (x, size) => ({ cropId: x.cropId, color: x.color, label: x.name, size });
  function headline(led) {
    const over = total(led.list, x => x.out.length), few = total(led.list, x => x.add.length);
    if (over && few) return `${upper(wordOf(over))} ${plural(over, 'bed')} more than you sold, and ${wordOf(few)} too few.`;
    if (over) return `${upper(wordOf(over))} ${plural(over, 'bed')} more than you sold.`;
    if (few) return `Kitchens asked for ${wordOf(few)} more ${plural(few, 'bed')}.`;
    if (!led.rows.length || (!led.sales && !led.asked)) return 'No bed can be judged yet.';
    if (!led.sales) return 'Kitchens asked for no more beds.';
    return led.rows.length === 1 ? `${nameOf(led.rows[0])} sold about as grown.` : `${upper(wordOf(led.rows.length))} crops sold about as grown.`;
  }
  /** What the list leaves out, and why. */
  function rest(led) {
    const about = led.rows.length - led.list.length, why = of => led.unread.filter(x => of.includes(x.why)), said = [];
    if (about && led.list.length && led.sales) said.push(`The other ${about === 1 ? 'crop' : `${num(about)} crops`} sold about what ${about === 1 ? 'it' : 'they'} gave.`);
    const picking = led.later.filter(x => x.picking);
    if (picking.length) said.push(`${upper(wordOf(picking.length))} ${picking.length === 1 ? 'is' : 'are'} still picked; ${low(picking[0])} can be settled first, from ${day(picking[0].day)}.`);
    const few = why(['few']), books = why(['books', 'unit']), others = why(['split', 'place']);
    if (few.length) said.push(`${names(few.slice(0, 3).map((x, i) => (i ? low(x) : nameOf(x))))}${few.length > 3 ? ` and ${num(few.length - 3)} more` : ''} ${few.length === 1 ? 'has' : 'have'} too little written down.`);
    if (books.length) said.push(`Sales can’t be set against the picking of ${names(books.map(low))}.`);
    if (others.length) said.push(`${names(others.map((x, i) => (i ? low(x) : nameOf(x))))} ${others.length === 1 ? 'is' : 'are'} not counted by the bed.`);
    if (led.held) said.push(`${num(led.held)} invoice ${plural(led.held, 'line')} ${led.held === 1 ? 'names' : 'name'} no crop.`);
    if (!led.sales) said.push('What sold isn’t in the planner yet, so no bed is called too many.');
    return said.join(' ');
  }
  function list(led, at, phone) {
    const says = new Map(led.list.map(x => [x.key, sayOf(led, x)])), done = led.list.filter(x => says.get(x.key).done);
    const row = x => {
      const say = says.get(x.key), n = many(x) ? x.out.length : x.add.length;
      return h('button.np-ny-crop', { type: 'button', 'aria-current': String(!phone && x === at), dataset: { hook: 'ny-crop', crop: x.key, key: 'ny|' + x.key }, onclick: () => show(x, phone ? 'ny-answer' : 'ny|' + x.key) },
        P.tile(thumb(x)), h('b', { 'data-own': true }, nameOf(x)), h('span', { 'data-done': String(say.done) }, say.done ? [P.icon('check'), beds(bedsNext(x, say))] : n ? `${num(n)} too ${many(x) ? 'many' : 'few'}` : 'About right'));
    };
    const store = x => h('button.np-ny-crop', { type: 'button', 'aria-current': String(!phone && x === at), dataset: { hook: 'ny-store', crop: x.key, key: 'ny|' + x.key }, onclick: () => show(x, phone ? 'ny-answer' : 'ny|' + x.key) }, P.tile(thumb(x)), h('b', { 'data-own': true }, nameOf(x)), h('span', { 'data-done': 'true' }, `Until ${day(x.day)}`));
    const groups = [['Grew more than sold', led.list.filter(x => asks(x) && many(x)), row], ['Ran out', led.list.filter(x => !many(x)), row], ['Settled before', led.list.filter(x => !asks(x)), row], ['May still sell', led.later.filter(x => !x.picking), store]].filter(g => g[1].length);
    return h('section.np-ny-list', { 'aria-label': 'Crops to settle' }, h('h2.np-ny-ans', { 'data-own': true }, headline(led)),
      groups.map(([words, rows, line]) => [h('h3', words), h('div', rows.map(line))]), foot(led, says, done));
  }
  /** The saved answers go, and with them the presses that made them: they would stand again as answers waiting to be saved. */
  function takeBack(led) {
    for (const x of led.list) if (pressed.get(pressKey(led, x))?.done) pressed.delete(pressKey(led, x));
    App.setNextBeds(null);
  }
  /** What the answers come to, and the key that saves them. Saved, they can be taken back until next year's plan is made. */
  function foot(led, says, done) {
    const next = led.year + 1, set = done.map(x => ({ row: x, ...split(says.get(x.key)) })), said = saidOf(led), now = led.list.map(x => ({ key: x.key, ...pressedOf(led, x) }));
    // a saved answer stands word for word until the crop is answered again or its answer is taken back: a bed only pressed, or out of sight, changes nothing in it
    const answers = Next.keeping(said, { year: led.year, set: now.filter(x => x.done).map(x => x.entry) }, new Set(now.filter(x => x.off).map(x => x.key))), same = Next.sameAnswer(said, answers), kept = answers.set.length - set.length;
    const less = total(set, s => s.out.length), more = total(set, s => s.add.length), gain = total(set, s => total(s.add, b => b.amount) * s.row.price);
    const sums = [less || more ? `${upper([less ? `${wordOf(less)} ${plural(less, 'bed')} less` : '', more ? `${wordOf(more)}${less ? '' : ` ${plural(more, 'bed')}`} more` : ''].filter(Boolean).join(', '))}.${gain >= 1 ? ` About ${usd(gain)} more to sell.` : ''}` : set.length ? 'Every bed stays.' : ''];
    if (!answers.set.length) sums.push('Nothing is settled now, but the saved answers stand.');
    if (kept) sums.push(`${upper(wordOf(kept))}${set.length ? ' more' : ''} ${kept === 1 ? 'answer stays' : 'answers stay'} as saved.`);
    const keys = same || !answers.set.length ? P.key('Take them back', () => takeBack(led), { look: 'pale', hook: 'ny-back' }) : P.key(answers.set.length === 1 ? `Save this one for ${next}` : `Save these ${num(answers.set.length)} for ${next}`, () => App.setNextBeds(answers), { look: 'go', hook: 'ny-save' });
    if (keys) keys.dataset.key = 'ny-foot';
    return h('div.np-ny-foot', done.length || said ? [h('p', { dataset: { hook: 'ny-sums' } }, same ? h('b', `Your answers wait for the ${next} plan. `) : null, sums.filter(Boolean).join(' ')), keys] : h('p', `${rest(led)}${led.list.length ? ' Nothing changes until you say so.' : ''}`));
  }

  // ── one crop ──
  const answer = x => {
    if (!asks(x)) return `${nameOf(x)}: nothing more to change.`;
    const lost = x.out.length, all = x.beds.length, few = `${wordOf(x.add.length)} more ${plural(x.add.length, 'bed')}`;
    const sold = lost === all ? (all === 1 ? 'The one bed didn’t sell' : `None of ${wordOf(all)} beds sold`) : `${upper(wordOf(lost))} of ${wordOf(all)} beds didn’t sell`;
    return lost && x.add.length ? `${sold}, and kitchens asked for ${few}.` : lost ? `${sold}.` : `Kitchens asked for ${few}.`;
  };
  /** When the beds in question were picked, and what a bed of the crop brought. */
  function why(led, x) {
    const said = [], third = iso => {
      const d = E.s2d(iso);
      return `${d.getDate() <= 10 ? 'early in' : d.getDate() <= 20 ? 'in the middle of' : 'at the end of'} ${d.toLocaleDateString('en-US', { month: 'long' })}`;
    };
    if (x.none) said.push(`No invoice names ${low(x)}.`);
    else if (x.out.length) {
      const from = x.out.map(b => b.from).sort(), one = new Set(from.map(third));
      said.push(x.out.length === 1 ? `Its picking began ${third(from[0])}.` : one.size === 1 ? `${x.out.length === 2 ? 'Both' : `All ${wordOf(x.out.length)}`} began ${[...one][0]}.` : `Their picking began between ${long(from[0])} and ${long(from[from.length - 1])}.`);
    }
    if (x.add.length) {
      const weeks = [...x.short.keys()].sort((a, b) => a - b), week = weeks.reduce((a, b) => (x.short.get(b) > x.short.get(a) ? b : a));
      said.push(`They went short in ${wordOf(weeks.length)} ${plural(weeks.length, 'week')}${weeks.length > 1 ? ', most' : ','} in the week of ${long(led.week(week))}.`);
    }
    if (x.each >= 1) said.push(`A bed brought ${usd(x.each)}${led.usual ? `; your average is ${usd(led.usual)}` : ''}.`);
    return said.join(' ');
  }
  /** What the figures leave open, in one gray line under them. */
  function notes(x) {
    const untold = x.beds.filter(b => !b.told).length, said = [];
    if (untold) said.push(`${upper(wordOf(untold))} ${plural(untold, 'bed')} ${untold === 1 ? 'has' : 'have'} no harvest written down and ${untold === 1 ? 'stays' : 'stay'}.`);
    if (x.over > Math.max(1, 0.05 * x.picked)) said.push(`${F.amount(x.over, x.unit, x.group)} more sold than was written down as picked.`);
    if (x.more) said.push('A kitchen wanted more without saying how much.');
    if (x.out.length) said.push('Invoices don’t say which bed was sold: these are the ones the others could have sold for.');
    return said.join(' ');
  }

  const STEPS = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 5000], brief = n => (n >= 1000 ? `${num(n / 1000, 1)}k` : String(n));
  /** The weeks a crop's chart runs over, and where a day stands on it. */
  function span(led, bars, x) {
    const weeks = [...bars.flatMap(b => (b.bed.weeks.size ? [...b.bed.weeks.keys()] : [led.at(b.bed.from), led.at(b.bed.to)])), ...x.rest.weeks.keys()], from = Math.min(...weeks) - 1, to = Math.max(...weeks) + 2;
    const zero = E.s2d(led.week(0)), at = iso => E.dayDiff(E.s2d(iso), zero) / 7;
    return { from, to, at };
  }
  function chart(led, x, say, phone) {
    const { out, add } = split(say), { from, to, at } = span(led, say.bars, x), all = [...x.beds, x.rest], stay = all.filter(b => !out.includes(b)), plan = [...stay, ...add];
    const over = x.beds.some(b => out.includes(b)) || x.out.length > 0, flower = x.group === 'flower';
    const way = list => Array.from({ length: to - from }, (_, i) => [from + i + 0.5, total(list, b => b.weeks.get(from + i) || 0)]);
    const sheets = [], sheet = (list, look) => sheets.push({ points: way(list), ...look }) - 1;
    const taken = add.length ? sheet(plan, say.done ? { tone: flower ? 'was' : undefined } : { outline: true }) : -1, picked = over ? sheet(all, { tone: flower ? 'was' : undefined }) : -1, front = sheet(stay, { tone: flower ? 'flower' : undefined });
    const top = Math.max(...way([...all, ...add]).map(p => p[1])), step = STEPS.find(s => top / s <= 3.5) || top / 3, scale = [];
    for (let v = 0; v <= top; v += step) scale.push([v, v ? `${brief(v)}${v + step > top && !phone ? ' a week' : ''}` : '0']);
    const starts = Array.from({ length: 13 }, (_, m) => at(E.d2s(new Date(led.year, m, 1)))), months = starts.slice(0, 12).map((a, m) => [Math.max(a, from), Math.min(starts[m + 1], to), m]).filter(([a, z, m]) => z - a > 1.6 || all.concat(add).some(b => b.months.get(m) > 0 && z - a > 0));
    const mid = ([a, z]) => (a + z) / 2, each = list => months.map(([, , m]) => total(list, b => b.months.get(m) || 0));
    const { was, then } = Next.months(each(all), each(out), each(add));
    const cells = (list, look) => list.map((n, i) => [mid(months[i]), n ? brief(n) : '', look]), sum = list => (phone ? null : num(total(list, n => n)));
    const pins = [], peak = list => {   // of equal weeks the middle one
      const weeks = way(list), high = Math.max(...weeks.map(p => p[1])), same = weeks.filter(p => p[1] > high - 1e-6);
      return same[(same.length - 1) >> 1];
    };
    if (x.out.length) pins.push({ list: x.out, sheet: Math.max(picked, 0), name: 'Didn’t sell', n: x.unsold });
    if (x.add.length) pins.push({ list: x.add, sheet: taken < 0 ? front : taken, name: x.more ? 'Asked for, at least' : 'Asked for', n: total([...x.short.values()], n => n) });
    const most = peak(pins.length ? pins[0].list : all)[0];
    return P.land({ label: `${nameOf(x)}, ${unitOf(x)} a week. ${answer(x)}`, from, to, tall: phone ? 160 : 190, high: top * (phone ? 1.5 : 1.36), sheets, scale, shade: months.filter(m => m[2] % 2).map(([a, z]) => [a, z]),
      at: (months.find(([, z]) => most < z) || months[months.length - 1]).slice(0, 2), pins: pins.map(p => ({ x: peak(p.list)[0], sheet: p.sheet, name: p.name, figure: `${big(p.n)} ${unitOf(x, p.n)}`, look: 'strong', above: true })),
      places: months.map(m => [mid(m), UI.MONTHS[m[2]]]),
      rows: [{ sheet: picked < 0 ? front : picked, name: 'Picked', cells: cells(was), total: sum(was) }, { sheet: taken < 0 ? front : taken, name: 'Next year', cells: cells(then, 'strong'), total: sum(then) }] });
  }
  const lookOf = (say, b) => (b.fresh ? (say.marks.has(b.id) ? (say.done ? 'in' : 'ask') : 'off') : say.marks.has(b.id) ? (say.done ? 'out' : 'left') : b.bed.told ? '' : 'untold');
  const title = (x, b) => `${b.fresh ? 'A new bed' : b.name}, ${b.fresh || b.bed.told ? `${big(b.bed.amount)} ${unitOf(x, b.bed.amount)}, picked from ${long(b.bed.from)}` : 'nothing written down'}`;
  function press(led, x, say, b) {
    const marks = new Set(say.marks);
    if (!marks.delete(b.id)) marks.add(b.id);
    put(led, x, { ...say, marks, done: false }, 'ny-bed|' + b.id);
  }
  /** The beds under the weeks they were picked, side by side in as few lines as they need. A bar says its bed's name where most have the room, and what the bed gave where they don't. */
  function lanes(led, x, say) {
    const { from, to, at } = span(led, say.bars, x), wide = to - from, least = wide * 0.055, free = [];
    const bars = say.bars.map(b => {
      const z = Math.max(at(b.bed.to) + 1 / 7, at(b.bed.from) + least), a = Math.min(at(b.bed.from), to - least), n = free.findIndex(end => end <= a), line = n < 0 ? free.length : n;
      free[line] = z + 0.15;
      return h('button.np-ny-bed', { type: 'button', 'data-look': lookOf(say, b), 'aria-pressed': String(say.marks.has(b.id)), 'aria-label': title(x, b), dataset: { hook: 'ny-bed', bed: b.id, key: 'ny-bed|' + b.id }, onclick: () => press(led, x, say, b),
        style: { left: `${100 * (a - from) / wide}%`, width: `${100 * (Math.min(z, to) - a) / wide}%`, top: `${36 * line}px` } }, h('span', b.name), h('span', b.fresh ? 'New' : b.bed.told ? big(b.bed.amount) : '–'));
    });
    const field = h('div.np-ny-lanes', { role: 'cell', style: { height: `${36 * free.length - 4}px` } }, bars), head = h('span', { role: 'rowheader' }, 'Beds');
    new ResizeObserver(() => {
      if (!field.clientWidth) return;
      field.removeAttribute('data-short');
      const short = bars.filter(b => b.firstChild.scrollWidth > b.clientWidth - 8).length > 1;
      field.toggleAttribute('data-short', short);
      head.textContent = short ? `Beds, ${unitOf(x)}` : 'Beds';
    }).observe(field);
    return h('div.np-land-row.np-ny-beds', { role: 'row', 'data-rule': true, style: { gridRow: 4 } }, head, field);
  }
  /** A finger can't press a bar a week wide, so a phone lists the beds in question, and all of them when asked. */
  function lines(led, x, say) {
    const asked = new Set(x.out.map(b => b.ids.join())), some = say.bars.filter(b => state.every || b.fresh || say.marks.has(b.id) || asked.has(b.id));
    const every = h('button.np-ny-every', { type: 'button', dataset: { key: 'ny-every', hook: 'ny-every' }, onclick: () => {
      state.every = !state.every;
      draw('ny-every');
    } }, state.every ? 'Fewer beds' : `All ${beds(x.beds.length)}`);
    return h('div.np-ny-lines', some.map(b => h('button', { type: 'button', 'data-look': lookOf(say, b), 'aria-pressed': String(say.marks.has(b.id)), 'aria-label': title(x, b), dataset: { hook: 'ny-bed', bed: b.id, key: 'ny-bed|' + b.id }, onclick: () => press(led, x, say, b) },
      h('i'), h('b', b.fresh ? 'A new bed' : b.name), h('span', b.fresh || b.bed.told ? `${big(b.bed.amount)} from ${day(b.bed.from)}` : 'Not written down'))), x.out.length && !say.done && some.length + (state.every ? 1 : 0) !== say.bars.length ? every : null);
  }
  function keysOf(led, x, say, phone) {
    const { out, add } = split(say), n = say.marks.size, key = (words, act, look, hook) => {
      const el = P.key(words, act, { look, big: phone, hook });
      el.dataset.key = hook;
      return el;
    };
    if (say.done) {
      const i = led.list.indexOf(x), after = [...led.list.slice(i + 1), ...led.list.slice(0, i)].find(y => !sayOf(led, y).done);
      return h('div.np-ny-keys', h('p.np-ny-done', P.icon('check'), `${beds(bedsNext(x, say))} next year`),
        key('Undo', () => put(led, x, { ...asRead(x), off: true }, 'ny-yes'), 'pale', 'ny-undo'),
        after ? key(`Next: ${nameOf(after)}`, () => show(after, 'ny-answer'), 'go', 'ny-next') : phone ? key('See them all', () => show(null, 'ny-foot'), 'go', 'ny-next') : null,
        h('p', { dataset: { hook: 'ny-says' } }, says(out, add, true)));
    }
    const yes = [out.length ? `Leave out ${num(out.length)}` : '', add.length ? `${out.length ? 'add' : 'Add'} ${num(add.length)}` : ''].filter(Boolean).join(', '), to = () => (led.list.some(y => y !== x && !sayOf(led, y).done) || phone ? 'ny-next' : 'ny-undo');
    return h('div.np-ny-keys', n ? key(yes, () => put(led, x, { ...say, done: true }, to()), 'go', 'ny-yes') : null, key(`Keep ${num(x.beds.length)}`, () => put(led, x, { ...say, marks: new Set(), done: true }, to()), n ? 'pale' : 'go', 'ny-keep'), h('p', { dataset: { hook: 'ny-says' } }, says(out, add, false)));
  }
  const says = (out, add, done) => [out.length ? `${done ? 'Left out' : 'Leave out'}: ${names(out.map(bedName))}.` : '', add.length ? `${done ? 'Added, with the first picking' : 'First picking'} ${names(add.map(b => long(b.from)))}.` : ''].filter(Boolean).join(' ') || 'Every bed stays as it was.';
  function crop(led, x, phone) {
    const top = (title, ...said) => h('div.np-ny-top', h('span.np-ny-photo', root.LRFThumbs.el({ ...thumb(x, phone ? 320 : 128), cls: 'fill' })), h('div', phone ? null : h('p.np-ny-name', { 'data-own': true }, nameOf(x)), h('h2.np-ny-ans', { 'data-own': true, tabindex: -1, dataset: { key: 'ny-answer' } }, title), said));
    if (x.day) {
      const now = P.key('Settle it now', () => {
        settle.add(pressKey(led, x));
        if (season().list.some(y => y.key === x.key)) return void draw('ny-answer');
        // nothing to ask about it, so the page goes back to the list and says why
        const why = season().unread.find(y => y.key === x.key);
        UI.toast(why ? (why.why === 'few' ? `${nameOf(x)}: too little is written down to judge.` : `${nameOf(x)} can’t be judged by the bed.`) : led.sales ? `${nameOf(x)} sold about as grown.` : `Kitchens asked for no more ${low(x)}.`);
        show(null, 'ny-foot');
      }, { look: 'go', big: phone, hook: 'ny-settle' });
      return h('section.np-ny-one', { 'aria-label': nameOf(x), dataset: { hook: 'ny-one' } }, top(`${nameOf(x)} may still sell until ${day(x.day)}.`, h('p', `The last picking is over, and ${low(x)} ${are(x) === 'are' ? 'keep' : 'keeps'} until then. If none ${are(x) === 'are' ? 'are' : 'is'} left to sell, settle it now.`)), h('div.np-ny-keys', now));
    }
    const say = sayOf(led, x), land = chart(led, x, say, phone), note = notes(x);
    if (!phone) land.querySelector('.np-land-rows').append(lanes(led, x, say));
    return h('section.np-ny-one', { 'aria-label': nameOf(x), dataset: { hook: 'ny-one' } }, top(answer(x), h('p', why(led, x))), h('div.np-ny-hills', land), phone ? lines(led, x, say) : null, note ? h('p.np-ny-note', note) : null, keysOf(led, x, say, phone));
  }

  // ── before a crop can be settled ──
  function early(led) {
    const next = led.year + 1, first = led.later[0], late = first && !first.picking ? null : first, asks = root.LRFAskLog.read(own().waterFeed).filter(r => r.week.startsWith(String(led.year))), picks = App.harvestEntries().filter(e => e.date.startsWith(String(led.year)) && F.pickUse(App.state.engine, e) === 'commercial').length;
    const line = (name, words) => h('li', h('b', name), h('span', words));
    const title = first ? `Settle ${next}’s beds from ${day(first.day)}.` : led.unread.length ? 'Too little is written down to settle any crop.' : `Nothing to settle in ${led.year}.`;
    return h('section.np-ny-early', { dataset: { hook: 'ny-early' } }, late ? h('span.np-ny-photo', root.LRFThumbs.el({ ...thumb(first, 320), cls: 'fill' })) : null, h('div', h('h2.np-ny-ans', { 'data-own': true }, title),
      h('p', first ? `${nameOf(first)} ${are(first)} the first crop: by then the last of it is picked and sold. This page then says which beds didn’t sell and how many more kitchens asked for, crop by crop.` : 'This page says which beds didn’t sell and how many more kitchens asked for, once a season is written down.'),
      h('ul', line('Picked', picks ? `${num(picks)} ${plural(picks, 'picking')} written down in ${led.year}. A crop needs two thirds of its beds.` : `Nothing written down in ${led.year} yet. A crop needs two thirds of its beds.`),
        line('Asked for', asks.length ? `Kept for ${num(asks.length)} ${plural(asks.length, 'week')}, since ${day(asks[0].week)}.` : 'Kept week by week as kitchens ask.'),
        line('Sold', led.sales ? 'Read from your invoices.' : 'Not in the planner yet. Until invoices are read here, no bed is called too many.'))));
  }

  /** The page, under the head of Crops. */
  function page(host, phone) {
    const led = season(), store = led.later.filter(x => !x.picking), choices = [...led.list, ...store];
    if (!led.rows.length && !store.length) return UI.add(host, early(led));
    // a crop that has left the page is never answered for by the one that stands first
    const mine = choices.find(x => x.key === state.key), at = mine || choices[0];
    if (!mine) state.open = false;
    return UI.add(host, h('div.np-ny', { 'data-alone': !at, dataset: { hook: 'next-year' } }, phone && state.open ? null : list(led, at, phone), at && (!phone || state.open) ? crop(led, at, phone) : null));
  }
  /** On a phone: the crop open over the list, or ''. */
  function opened() {
    if (!state.open || !P.onPhone()) return '';
    const led = season(), x = [...led.list, ...led.later.filter(y => !y.picking)].find(y => y.key === state.key);
    return x ? nameOf(x) : '';
  }
  root.LRFNextYearPage = { draw: page, opened, close: () => show(null, state.key ? 'ny|' + state.key : null) };
})(window);
