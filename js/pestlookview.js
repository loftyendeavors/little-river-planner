/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Pests · what to look for today, in photos, which beds to cover before a flight, and which insects to leave alone (#1307, docs/design/pests-and-diseases/three-lists-2). js/pestlooks.js
 * works them out; this file gives it the farm, draws what it answers on the Pests page (js/pestspage.js), and writes down that nothing was there, or
 * that the beds were covered. js/pestsay.js asks for the covers on Today too.
 * A find goes on to the record's own form (js/pestform.js), which asks for its beds.
 *
 * The heat of the season comes from the station readings the greenhouse service keeps for each day, and from its forecast. Where neither can be
 * read, the past seasons stand in for every day, and the dates are those of a usual year.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, E = root.LRFEngine, P = root.LRFParts, Log = root.LRFPestLog, Looks = root.LRFPestLooks, Heat = root.LRFInsectHeat, Finds = root.LRFWalkFinds, Page = root.LRFPestsPage;
  const { h, num, toast } = root.LRFUI;
  const ZONE = 'America/New_York';      // the past seasons are Hyannis airport's, so a farm that has them is in its zone
  const HOUSE = 'a';                    // the outside readings are one station's, the same with every house
  const FEWEST = 20;                    // station readings in a day under which its high or its low may have been missed
  const NONE = [];
  const AGAIN = 3 * 3600000, RETRY = 20 * 60000;
  const EMPTY = {}, phone = () => P.onPhone(), book = () => App.state.plan?.lrfNext?.waterFeed || EMPTY;
  const long = iso => E.s2d(iso).toLocaleDateString('en-US', { month: 'long', day: 'numeric' }).replace(' ', '\u00a0');

  // ── the farm, as the rules need it ──
  const place = () => root.LRFPlanShape.place((App.state.plan.settings || {}).place);
  const beds = id => (Page.named(id) && App.state.engine.plan.gardens.some(g => g.id === id && g.active !== false) ? Page.bedsOf(id) : []);
  let read = { days: [], at: 0, who: '', asking: false }, stood = {}, dated = {}, coming = {};
  /** The season's highs and lows, asked for again after some hours. Drawn once they come. */
  async function askHeat() {
    const who = root.LRFService.signIn(), now = Date.now();
    if (!who || App.crew || !App.feature('climate') || !Heat.seasonsNear(place())) return;
    if (read.asking || (read.who === who && now - read.at < (read.days.length ? AGAIN : RETRY))) return;
    const said = () => JSON.stringify(rowsNow().map(x => [x.name, x.where])), was = said();
    read = { days: read.who === who ? read.days : [], at: now, who, asking: true };
    const today = App.today(), ask = path => root.LRFService.ask(path, { what: 'the houses' }).catch(() => null);
    const [season, weather] = await Promise.all([ask(`/houses/season?house=${HOUSE}&from=${today.slice(0, 4)}-01-01&to=${today}`), ask('/houses/weather')]);
    const past = (season?.days || []).filter(d => d.date < today).flatMap(d => {
      const m = (d.reference || []).find(r => typeof r.metrics?.omax === 'number')?.metrics;
      return m && m.outsideReadings >= FEWEST ? [{ date: d.date, hiF: m.omax, loF: m.omin }] : [];
    });
    const had = new Set(past.map(d => d.date));
    read = { ...read, asking: false, days: [...past, ...Heat.daysOf([], root.LRFClimateKit.wxRows(weather), ZONE).filter(d => !had.has(d.date))] };
    Page.draw();
    if (App.state.view === 'sow' && said() !== was) root.LRFSowView.render();   // Today asks for the covers by these dates
  }
  /** What stands where: worked out again only when the plan changes. */
  function stands() {
    const eng = App.state.engine;
    if (stood.eng !== eng) stood = { eng, list: Looks.plantings(eng) };
    return stood.list;
  }
  function lines(today) {
    const past = Heat.seasonsNear(place());
    if (!past) return NONE;
    if (dated.today !== today || dated.days !== read.days) dated = { today, days: read.days, list: Heat.due({ today, days: read.days, past }) };
    return dated.list;
  }
  const farm = () => {
    const today = App.today();
    return { today, eng: App.state.engine, stands: stands(), book: book(), walked: Page.record().filter(row => row.walk), lines: lines(today), near: !!Heat.seasonsNear(place()), beds, order: Page.orderOf };
  };

  /** The next look, searched for again only when what it stands on has changed: the page is drawn every minute. */
  function nextOf(ctx) {
    const { today, stands, lines, book, nights } = ctx;
    if (Object.entries({ today, stands, lines, book, nights }).some(([k, v]) => coming[k] !== v)) coming = { today, stands, lines, book, nights, got: Looks.next(ctx) };
    return coming.got;
  }

  // ── words ──
  /** Gardens named together: "Houses A and B" and "Tower Rows 1 and 2" for names that differ in their last word. */
  function gardensSaid(places) {
    const runs = [];
    for (const { gardenId } of places) {
      const name = App.state.engine.plan.gardens.find(g => g.id === gardenId)?.name || '', at = name.lastIndexOf(' '), head = name.slice(0, Math.max(0, at)), tail = name.slice(at + 1).replace(/^#/, '');
      const run = runs.find(x => head && x.head === head && (head.includes(' ') || tail.length < 3));
      if (run) run.tails.push(tail);
      else runs.push({ head, name, tails: [tail] });
    }
    const said = runs.map(x => (x.tails.length < 2 ? x.name : `${x.head}${/(s|x|ch|sh)$/.test(x.head) ? 'es' : 's'} ${Page.list(x.tails)}`));
    return (runs.some(x => x.tails.length > 1) ? said.join(', ') : Page.list(said)).replace(/ (?=#?\w{1,2}(?!\w))/g, '\u00a0');   // a house's letter never stands alone on a line
  }
  /** Why a sign is asked for before its week is up: the nights that brought it forward, by js/diseaserisk.js. */
  const NIGHTS = {
    'gray-mold': { night: (where, hours, day) => `In ${where} the leaves were wet ${hours} hours in the night of ${day}.`, then: 'Gray mold shows 3 to 5 days later.' },
    'leaf-mold': { night: (where, hours, day) => `In ${where} it was damp ${hours} hours a day in the two weeks to ${day}.`, then: 'Leaf mold likes that.' }
  };
  const nightsSaid = x => (x.nights.length ? ['', ...x.nights.map(n => NIGHTS[x.look.id].night(gardensSaid([n]), num(n.value, 1), long(n.night))), NIGHTS[x.look.id].then].join(' ') : '');
  const pestOf = look => Page.problemName(look.code);
  const src = look => (look.pic ? Finds.findPic(look.pic) : '');
  const photo = look => (src(look) ? h('img', { src: src(look), alt: '', dataset: { look: look.id } }) : Page.pic('look'));

  // ── the photos ──
  /** Nothing was there: written down for each garden nobody has answered yet, one entry a garden, so that each can be put right by itself. */
  function clean(x) {
    let next = book();
    const day = App.today(), at = new Date().toISOString();
    for (const { gardenId, bedIds } of x.left) next = Log.save(next, { id: App.uid(), kind: 'look', day, places: [{ gardenId, bedIds }], none: true, code: x.look.code, at });
    const words = `Written down: no ${Page.low(pestOf(x.look))}`;
    if (App.saveWaterFeed(next, words)) toast(words, { label: 'Undo', run: App.undo });
  }
  /** A photo opened: the sign large, how to look for it, and what was seen in one press. */
  function open(x) {
    const left = x.left.length ? x.left : x.places, said = left.length > 1 ? gardensSaid(left) : Page.placeWords(left[0]).replace(/ (?=\d|to \d)/g, '\u00a0');
    const box = h('dialog.np.np-dialog.np-pest-win', { 'aria-label': x.look.title, dataset: { hook: 'pest-sign-open' } }), where = said + Page.heldWords(Page.read(), left);
    box.toggleAttribute('data-phone', phone());
    const shut = () => box.close(), cross = P.key('', shut, { icon: 'close', look: 'white', label: 'Close' });
    const seen = P.key('Found It', () => {
      shut();
      root.LRFPestForm.find(x.look, x.left);
    }, { big: true, hook: 'pest-sign-found' });
    const none = P.key('Nothing There', () => {
      shut();
      clean(x);
    }, { look: 'go', big: true, hook: 'pest-sign-none' });
    box.append(phone() ? P.phoneHead(root.LRFUI.own(x.look.title), { note: where, back: shut, scout: cross }) : h('header', h('div', h('h2', x.look.title), h('small', where)), cross),
      h('figure.np-pest-big', { 'data-none': !src(x.look) }, src(x.look) ? photo(x.look) : null, h('figcaption', pestOf(x.look), src(x.look) ? h('small', 'Illustration') : null)), h('p.np-pest-tell', `${x.look.say}${x.line ? ` ${x.look.told} ${long(x.line.likely)}.` : ''}${nightsSaid(x)}`), ...(x.left.length ? [h('div.np-pest-foot', h('div.np-pest-two', seen, none))] : []));
    box.addEventListener('close', () => box.remove(), { once: true });
    document.body.append(box);
    box.showModal();
  }
  /** One sign to look for, and from which hour where a spray still keeps people out. Answered, it is ticked, and a press opens what was written down, or the photo where the farm walk found it. */
  function tile(x, m) {
    const done = !x.left.length, own = [...x.found, ...x.clean].find(row => !row.walk);
    const said = !done ? pestOf(x.look) : x.found.length ? `${pestOf(x.look)} found today` : 'Nothing there today';
    return h('button.np-pest-sign', { type: 'button', dataset: { hook: 'pest-sign', look: x.look.id, done: done ? (x.found.length ? 'found' : 'none') : '' }, onclick: () => (own && done ? root.LRFPestForm.edit(own.id) : open(x)) },
      h('span', photo(x.look), done ? h('i', P.icon('tick')) : null), h('b', x.look.title), h('small', said), h('small', done ? gardensSaid(x.places) : gardensSaid(x.left) + Page.heldWords(m, x.left)));
  }
  function looks(m) {
    const ctx = { ...farm(), nights: root.LRFHouseRisk.suited(Page.draw) }, { list, more } = Looks.asked(ctx), then = list.length ? null : nextOf(ctx);
    const body = list.length ? [h('div.np-pest-signs', list.map(x => tile(x, m))), list.some(x => src(x.look)) ? h('p.np-pest-made', 'Illustrations, not photos. A real plant can look different.') : null]
      : h('p.np-pest-quiet', h('b', 'Nothing to look for today.'), then ? h('small', `The next look is on ${long(then.day)}: ${Page.low(then.look.title)}, for ${Page.low(pestOf(then.look))}.`) : null);
    return h('section.np-card.np-pest-looks', { 'aria-label': 'Look On Your Walk', dataset: { hook: 'pest-looks' } }, h('header', h('h3', 'Look On Your Walk'), more ? h('small', `${more} more soon`) : null), body);
  }

  // ── covers ──
  const cropPic = plantingId => {
    const eng = App.state.engine, p = eng.plan.plantings.find(q => q.id === plantingId), crop = eng.crop(p.cropId);
    return h('span.np-pest-pic', root.LRFThumbs.el({ varietyId: p.varietyId, cropId: p.cropId, color: eng.cropColor(crop), label: crop.name, size: 48 }));
  };
  /** The covers a day asks for, in words: { id, name, note, skip, where, until, places, pic, done }. until: the last day it is asked for. skip: a warning, where the plan doesn't say what a bed grew last year. The first flies are the day that matters until they are there; after it, the peak. */
  function rowsNow() {
    return App.crew ? [] : Looks.covers(farm()).map(x => {
      const Say = root.LRFMapSay, names = [...new Set(x.crops.map(name => Page.low(Say.plural(Say.cropWord(name)))))], crops = Page.list(names.length > 3 ? [...names.slice(0, 2), 'others'] : names);
      return { id: x.insect.id, name: `Cover ${crops}`, places: x.places, pic: () => cropPic(x.plantingId), done: () => laid(x, crops), where: x.places.map(p => Page.placeWords(p, true)).join(', '), until: Log.plus(x.line.likely, -1),
        note: x.line.first > App.today() ? `${x.insect.name} flies from about ${long(x.line.first)}` : `${x.insect.name} flies peak about ${long(x.line.likely)}`, skip: x.unsure ? `Skip beds that had ${x.insect.cover.kin} last year` : '' };
    });
  }
  const covers = m => rowsNow().map(x => ({ ...x, where: x.where + Page.heldWords(m, x.places), pic: x.pic() }));
  /** The beds are covered: one entry a garden, so that each can be put right by itself. */
  function laid(x, crops) {
    let next = book();
    const day = App.today(), at = new Date().toISOString();
    for (const { gardenId, bedIds } of x.places) next = Log.save(next, { id: App.uid(), kind: 'cover', day, places: [{ gardenId, bedIds }], why: x.code, at });
    const words = `${crops[0].toUpperCase()}${crops.slice(1)} covered`;
    if (App.saveWaterFeed(next, words)) toast(words, { label: 'Undo', run: App.undo });
  }

  // ── leave alone ──
  const COMES = { peak: who => `${who} peak`, flight: who => `${who} from`, hatch: () => 'Eggs hatch' };
  function alone() {
    const rows = Looks.alone({ ...farm(), covered: rowsNow().map(x => x.id) }).map(x => {
      return h('div.np-pest-row', { dataset: { insect: x.id } }, cropPic(x.plantingId),
        h('p', h('b', x.crops.length ? `${x.name} in ${Page.list(x.crops)}` : x.name), h('small', x.says || `${COMES[x.event](x.id === 'corn-borer' ? 'Moths' : 'Flies')} about ${long(x.day)}`)));
    });
    return rows.length ? h('section.np-card.np-pest-alone', { 'aria-label': 'Leave Alone', dataset: { hook: 'pest-alone' } }, h('header', h('h3', 'Leave Alone')), rows) : null;
  }
  /** No date can be given to an insect until the farm says where it is. */
  const needsPlace = () => !App.crew && !place() && stands().length > 0;

  root.LRFPestLookView = { looks, covers, alone, needsPlace, askHeat };
})(window);
