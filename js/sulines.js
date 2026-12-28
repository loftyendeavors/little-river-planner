/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* The lines of the panel Successions has on the Map (js/mapsuccession.js): Crop, Type, Repeats, When and Where. Each says in a tile what it is set
 * to, and pressed it opens in its place. What they change is the draft of js/successions.js, and every change is worked out again at once.
 *
 *   const lines = LRFSuLines.create({ changed, later })     changed(): the draft is another one; later(): something worked out in the meantime can be drawn
 *   lines.crop(eng)              the crop, its photo and its variety, pressed for another
 *   lines.tiles(eng, result)     the four others
 *   lines.shut()                 the open line closes: false when none was open
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, E = root.LRFEngine, S = root.LRFSuccession, Parts = root.LRFParts;
  const { h, day, num } = UI, iso = E.d2s, date = s => E.s2d(s), plural = (n, word) => `${num(n)} ${word}${n === 1 ? '' : 's'}`;
  const TYPES = { amount: 'A weekly amount', beds: 'Every so many days', refill: 'Back to back' };
  const FEW = 9, WIDE = root.matchMedia('(min-width: 2400px)');   // so wide, every line stands open

  /** A day that is stepped a week at a time or typed: "Aug 4". */
  function dayStep(name, value, by, take, id) {
    const box = h('input', { type: 'text', id, spellcheck: false, autocomplete: 'off', value: day(value), 'aria-label': name, onfocus: () => box.select(), onkeydown: e => {
      if (e.key === 'Enter') box.blur();
      if (e.key === 'Escape') box.value = day(value);
      else e.stopPropagation();
    }, onchange: () => {
      const d = root.LRFMapPlant.dayTyped(box.value, App.planYear());
      if (d) take(d);
      else box.value = day(value);
    } }), step = (sign, way, words) => Parts.key('', () => take(E.addDays(value, way * by)), { icon: sign, label: `${words}: ${name}` });
    return h('div.np-step.np-su-day', { role: 'group', 'aria-label': name }, step('minus', -1, 'Sooner'), h('label.np-figure', box), step('plus', 1, 'Later'));
  }
  const line = (name, control, note) => h('div.np-su-line-row', h('span', name, note ? h('small', note) : null), control);

  function create({ changed, later }) {
    const Su = root.LRFSuccessions, { D } = Su.state, Draft = Su.draft;
    let open = '', every = false, sought = '', allGardens = false, allKinds = false;
    /** A change to the draft: plantings set by hand belong to the draft before. keep: they stay. */
    const set = (change, keep) => {
      Object.assign(D, { drop: [], askedWindow: null }, keep ? null : { moved: {} }, change);
      changed();
    };
    const low = crop => UI.cropName(crop.name).toLowerCase();
    const unitOf = (eng, crop) => Draft.unit(eng, crop, D.by === 'amount' ? D.thing : '', D.varietyId);
    const amount = (n, eng, crop) => `${num(n, 2)} ${Draft.word(n, crop, unitOf(eng, crop))}`;

    // ── what is worked out between frames, and kept while the draft and the plan stand ──
    const kept = { eng: null, of: new Map() };
    function slow(eng, name, key, work) {
      if (kept.eng !== eng) Object.assign(kept, { eng, of: new Map() });
      const id = `${name} ${key}`;
      if (!kept.of.has(id)) {
        kept.of.set(id, null);
        root.setTimeout(() => {
          if (kept.eng !== eng) return;
          kept.of.set(id, work());
          later();
        }, 0);
      }
      return kept.of.get(id);
    }

    // ── Crop ──
    const tile = (eng, crop, varietyId) => root.LRFThumbs.el({ varietyId: varietyId || undefined, cropId: crop.id, color: eng.cropColor(crop), label: crop.name, size: 56 });
    function another(id) {
      const eng = App.seenEngine(), was = { garden: D.gardenId, first: D.first };
      Draft.changeCrop(id);
      if (was.first && D.gardenId === was.garden && S.suits(eng, eng.crop(id), eng.bedOf(was.first))) D.first = was.first;   // begun from that bed, the next crop is too
      changed();
    }
    function cropBody(eng, crop) {
      const all = Draft.crops(eng, null).filter(c => Draft.gardens(eng, c).some(g => g.kind === 'bed')), grown = new Set(S.candidates(eng, true).map(c => c.id)), short = root.LRFWeeksToFill.now(later).rows;
      const fills = c => [...short.values()].some(([g]) => g.row.cropId === c.id), rank = c => (c.id === crop.id ? 0 : fills(c) ? 1 : grown.has(c.id) ? 2 : 3), sorted = all.slice().sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
      const q = sought.trim().toLowerCase(), shown = every ? sorted.filter(c => !q || c.name.toLowerCase().includes(q)) : sorted.slice(0, FEW);
      const key = c => h('button.np-su-crop', { type: 'button', 'aria-pressed': String(c.id === crop.id), dataset: { key: 'crop' + c.id, hook: 'su-crop-tile', crop: c.id }, onclick: () => another(c.id) }, tile(eng, c), h('span', UI.cropName(c.name)));
      const kinds = eng.varietiesOf(crop.id), most = allKinds ? kinds.length : 6, mine = kinds.slice().sort((a, b) => (b.id === D.varietyId) - (a.id === D.varietyId));
      const find = every ? h('input.np-su-find', { type: 'search', id: 'suMapFind', placeholder: 'Find a crop', value: sought, 'aria-label': 'Find a crop', onkeydown: e => e.key !== 'Escape' && e.stopPropagation(), oninput: e => {
        sought = e.target.value;
        later();
      } }) : null;
      return [find, h('div.np-su-crops', { dataset: { all: every ? '' : 'no' } }, shown.map(key), every || all.length <= FEW ? null : h('button.np-su-crop', { type: 'button', dataset: { key: 'crops', hook: 'su-crop-all' }, onclick: () => {
        every = true;
        later();
      } }, h('b', num(all.length)), h('span', 'All crops'))),
      kinds.length ? [h('h4', 'Variety'), h('div.np-su-kinds', mine.slice(0, most).map(v => h('button', { type: 'button', 'aria-pressed': String(v.id === D.varietyId), dataset: { key: 'kind' + v.id, hook: 'su-variety' }, title: v.id === D.varietyId ? 'Press again for no variety' : v.name, onclick: () => set({ varietyId: v.id === D.varietyId ? '' : v.id, sourceId: '' }, true) },
        root.LRFThumbs.el({ varietyId: v.id, cropId: crop.id, color: eng.cropColor(crop), label: v.name, size: 40 }), h('span', v.name))),
      kinds.length > most ? h('button', { type: 'button', dataset: { key: 'kinds' }, onclick: () => {
        allKinds = true;
        later();
      } }, h('span', `${num(kinds.length - most)} more`)) : null)] : null];
    }

    // ── Type ──
    /** What it comes to planned this way: "2 beds, 21 days apart". */
    function comesTo(by, result) {
      if (!result) return ' ';
      if (result.error) return result.given ? 'the plan gives that much already' : 'needs a yield of your own';
      const n = result.sowings.length, beds = new Set(result.sowings.map(x => x.bed.id)).size;
      if (!n) return 'nothing in time';
      if (by === 'refill') return `${plural(n, 'sowing')} in ${plural(beds, 'bed')}`;
      return by === 'amount' ? `${plural(n, 'bed')}${n > 1 ? `, ${plural(result.every, 'day')} apart` : ''}` : `${plural(n, 'bed')} at ${plural(+D.every || 0, 'day')}`;
    }
    /** Three beds in small, as each way takes them: growing pale, picked dark. */
    const PICTURE = { amount: [[[0, 28, 22]], [[28, 28, 22]], [[56, 28, 16]]], beds: [[[0, 28, 22]], [[16, 28, 22]], [[32, 28, 22]]], refill: [[[0, 28, 16], [56, 28, 16]], [[10, 28, 16], [66, 22, 12]]] };
    const picture = by => h('span.np-su-way', { 'aria-hidden': 'true' }, PICTURE[by].map(row => h('i', row.map(([x, grow, pick]) => h('u', { style: { left: `${x}%`, width: `${grow + pick}%`, '--grow': `${grow / (grow + pick) * 100}%` } })))));
    function typeBody(eng, crop, result) {
      const key = JSON.stringify([D.cropId, D.varietyId, D.thing, D.want, D.margin, D.every, D.datesFor, D.from, D.to, D.gardenId, D.first, D.then, D.out, D.beds, D.even, D.gap, D.alreadyStarted, D.less]);
      const to = by => (by === 'amount' && !(+D.want > 0) ? { by, want: Draft.usual(eng, crop) } : { by });
      return h('div.np-su-ways', { role: 'group', 'aria-label': 'Type' }, Object.keys(TYPES).map(by => h('button', { type: 'button', 'aria-pressed': String(D.by === by), dataset: { key: 'by' + by, hook: 'su-by', by }, onclick: () => D.by !== by && set(to(by)) }, picture(by),
        h('span', h('b', TYPES[by]), h('small', comesTo(by, D.by === by ? result : slow(eng, by, key, () => Draft.peek({ ...to(by), drop: [], moved: {} }))))))));
    }

    // ── Repeats ──
    const repeats = (eng, crop) => (D.by === 'amount' ? `${root.LRFForecast.amount(+D.want || 0, unitOf(eng, crop), root.LRFForecast.groupOf(crop, unitOf(eng, crop), (eng.plan.lrfNext || {}).groups))} a week` : D.by === 'beds' ? `Every ${plural(+D.every || 0, 'day')}` : plural(+D.beds || 0, 'bed'));
    const typed = (id, name, field, least) => ({ id, set: v => (v != null && v >= least ? set({ [field]: String(v), ...(field === 'beds' ? { bedsHand: true } : {}) }) : changed()) });
    const unitNow = (eng = App.seenEngine()) => unitOf(eng, eng.crop(D.cropId));
    const stepper = (name, field, unit, by, id, least = 1, most) => {
      const n = +D[field] || 0;
      return Parts.stepper(name, D[field] === '' ? null : num(field === 'want' ? root.LRFForecast.sendShown(n, unitNow()) : n, 2).replace(/,/g, ''), unit, way => set({ [field]: String(Math.max(least, Math.round((n + way * by) * 100) / 100)), ...(field === 'beds' ? { bedsHand: true } : {}) }), { least, most, typed: typed(id, name, field, least) });
    };
    function repeatsBody(eng, crop) {
      if (D.by === 'beds') return line('Days apart', stepper('Days apart', 'every', '', 1, 'suMapEvery', 1, 366));
      if (D.by === 'refill') return [line('Beds', stepper('Beds', 'beds', '', 1, 'suMapBeds', 1, S.LIMIT), 'each sown again the day it clears'),
        line('First sowings', Parts.segment('First sowings', [[true, 'Spread evenly'], [false, 'Days apart']], D.even, even => set({ even, gap: D.gap || String(D.every) }))),
        D.even ? null : line('Days apart', stepper('Days apart', 'gap', '', 1, 'suMapGap', 1, 366))];
      const want = +D.want || 0, sold = Draft.things(eng, crop.id), unit = unitOf(eng, crop);
      return [line('A week', stepper('A week', 'want', Draft.word(want, crop, unit), want >= 20 ? 5 : want >= 2 ? 1 : 0.5, 'suMapWant', 0.1)),
        sold.length ? line('Sold as', h('select.np-su-pick', { id: 'suMapThing', 'aria-label': 'Sold as', onchange: e => set({ thing: e.target.value }) }, [['', `${Draft.word(2, crop, Draft.unit(eng, crop, '', D.varietyId))} of ${low(crop)}`], ...sold.map(t => [t.id, t.name])].map(([id, name]) => h('option', { value: id, selected: id === D.thing }, name)))) : null,
        line('Sow extra', Parts.stepper('Sow extra', num(+D.margin || 0), '%', way => set({ margin: Math.max(0, (+D.margin || 0) + way * 5) }), { least: 0, typed: { id: 'suMapExtra', set: v => set({ margin: Math.max(0, v || 0) }) } })),
        line(`Count ${low(crop)} already planned`, Parts.segment(`Count ${low(crop)} already planned`, [[true, 'Yes'], [false, 'No']], !!D.less, less => set({ less })))];
    }

    // ── When ──
    const span = () => (D.from === D.to ? day(date(D.from)) : `${day(date(D.from))} to ${day(date(D.to))}`);
    /** The last day a whole bed can go in and still be picked to its end before frost. */
    function beforeFrost(eng, result) {
      const lead = result.sowings[0], year = App.planYear(), frost = eng.frostDates(year).first;
      if (!lead || !E.validDate(frost)) return null;
      for (let d = frost, i = 0; i < 220; i++, d = E.addDays(d, -1)) {
        const p = { ...lead.p, date: iso(d) }, r = eng.calc(p);
        if (r && r.harvestDays > 0 && !S.frostNote(eng, p, r)) return i ? r : null;   // it stands the frost: there is no last day to say
      }
      return null;
    }
    function whenBody(eng, crop, result) {
      const picks = D.datesFor === 'picking', ok = result && !result.error, hold = ok && result.hold, today = Draft.today();
      const last = ok && result.sowings.length ? slow(eng, 'frost', JSON.stringify([D.cropId, D.varietyId, D.gardenId]), () => beforeFrost(eng, result) || 0) : null;
      const part = (kind, n, words) => (n > 0 ? h('i', { dataset: { part: kind }, style: { flexGrow: String(n) } }, words) : null);
      return [line('Dates are for', Parts.segment('Dates are for', [['picking', 'Picking'], ['planting', 'Planting']], D.datesFor, datesFor => set({ datesFor, ...other(datesFor, result) }))),
        line('First', dayStep(picks ? 'First pick' : 'First planting', date(D.from), 7, d => set({ from: iso(d), to: iso(d) > D.to ? iso(d) : D.to }), 'suMapFrom')),
        line('Last', dayStep(picks ? 'Last pick' : 'Last planting', date(D.to), 7, d => set({ to: iso(d), from: iso(d) < D.from ? iso(d) : D.from }), 'suMapTo')),
        D.from < today || D.alreadyStarted ? line('Already started', Parts.toggle('Already started', () => set({ alreadyStarted: !D.alreadyStarted }), D.alreadyStarted), 'days before today count, and no work is marked done') : null,
        hold ? h('div.np-su-hold', h('p', h('b', `Holds a bed ${plural(hold.days, 'day')}`), hold.turn > 0 ? h('small', `${num(hold.turn)} to clear`) : null), h('div', part('grow', hold.grow, `${num(hold.grow)} growing`), part('pick', hold.pick, `${num(hold.pick)} picking`), part('turn', hold.turn, ''))) : null,
        last ? h('p.np-su-said', 'Last full sowing before frost: ', h('b', day(last.sow || last.field))) : null];
    }
    /** From picking days to planting days, or back: the same plantings, by their other day. */
    function other(datesFor, result) {
      const list = result && !result.error ? result.sowings : [];
      if (!list.length) return {};
      const of = x => (datesFor === 'planting' ? x.plant : x.firstPick), days = list.map(of).sort((a, b) => a - b);
      return { from: iso(days[0]), to: iso(datesFor === 'planting' ? days[days.length - 1] : list.reduce((z, x) => (x.lastPick > z ? x.lastPick : z), days[0])) };
    }

    // ── Where ──
    const gardenName = id => ((App.state.plan.gardens || []).find(g => g.id === id) || {}).name || '';
    const where = () => (D.then.length ? `${gardenName(D.gardenId)} and ${num(D.then.length)} more` : gardenName(D.gardenId) || 'Choose a garden');
    /** The garden's beds as the draft finds them: its own, the open ones, those left out. A bed is open when one of the plantings could stand in it on its day. */
    function bedsOf(eng, crop, id, result) {
      const mine = new Set((result.sowings || []).map(x => x.bed.id)), days = [...(result.sowings || []).map(x => [x.plant, x.through]), ...(result.unplaced || []).filter(u => result.hold).map(u => {
        const plant = D.datesFor === 'planting' ? u.target : E.addDays(u.target, -result.hold.grow);
        return [plant, E.addDays(plant, result.hold.days - 1)];
      })];
      return S.spaces(eng, crop, [id]).filter(b => eng.spaceKind(b) === 'bed').map(bed => ({ bed, state: D.out.includes(bed.id) ? 'out' : mine.has(bed.id) ? 'own' : days.some(([a, z]) => !eng.holders(bed, a, z === Infinity ? E.addDays(a, 365) : z, null).length) ? 'open' : '' })).filter(x => x.state);
    }
    function turnBed(bed, state) {
      if (state === 'own') set({ out: [...D.out, bed.id], first: D.first === bed.id ? '' : D.first }, true);
      else if (state === 'out') set({ out: D.out.filter(id => id !== bed.id) }, true);
      else beginAt(bed);
    }
    /** An open bed is taken first: its garden leads, and the others follow. */
    function beginAt(bed) {
      const list = [D.gardenId, ...D.then].filter(id => id !== bed.gardenId);
      set({ gardenId: bed.gardenId, then: list, first: bed.id, out: D.out.filter(id => id !== bed.id), gardenHand: true, sourceId: '' });
    }
    const lead = ids => set({ gardenId: ids[0], then: ids.slice(1), first: '', gardenHand: true, sourceId: '' });
    function whereBody(eng, crop, result) {
      const order = [D.gardenId, ...D.then].filter(Boolean), ok = result && !result.error ? result : { sowings: [], unplaced: [] };
      const rows = order.map((id, i) => {
        const beds = bedsOf(eng, crop, id, ok), name = gardenName(id);
        return h('div.np-su-garden', { dataset: { garden: id } }, i ? Parts.key('', () => lead([...order.slice(0, i - 1), id, order[i - 1], ...order.slice(i + 1)]), { icon: 'up', label: `${name} before ${gardenName(order[i - 1])}` }) : null, h('p', h('i', num(i + 1)), name),
          h('div', { role: 'group', 'aria-label': `Beds of ${name}` }, beds.map(({ bed, state }) => h('button.np-su-round', { type: 'button', dataset: { state, key: 'bed' + bed.id, hook: 'su-bed', bed: bed.id }, 'aria-pressed': String(state === 'own'), title: { own: `Leave bed ${bed.bed} out`, open: `Begin with bed ${bed.bed}`, out: `Bed ${bed.bed} may be used again` }[state], onclick: () => turnBed(bed, state) }, String(bed.bed)))),
          i ? Parts.key('', () => set({ then: D.then.filter(x => x !== id) }), { icon: 'close', label: `Without ${name}` }) : null);
      });
      const free = Draft.free(eng, crop), more = Draft.gardens(eng, crop).filter(g => g.kind === 'bed' && !order.includes(g.garden.id) && free.get(g.garden.id) > 0).sort((a, b) => free.get(b.garden.id) - free.get(a.garden.id)), few = allGardens ? more : more.slice(0, 3);
      const none = ok.unplaced.filter(u => !u.pastSow), apart = none.length && D.by === 'beds' ? Draft.spacedOut() : null, days = none.map(u => day(u.target || u.to)).filter(Boolean), dot = (state, words) => h('span', h('i.np-su-dot', { dataset: { state } }), words);
      return [rows,
        more.length ? h('div.np-su-more', few.map(g => h('button', { type: 'button', dataset: { hook: 'su-garden-add', garden: g.garden.id }, title: `Goes on to ${g.garden.name} when the gardens before it have no bed`, onclick: () => set({ then: [...D.then, g.garden.id] }, true) }, Parts.icon('plus'), g.garden.name, h('small', plural(free.get(g.garden.id), 'bed')))),
          more.length > few.length ? h('button', { type: 'button', onclick: () => {
            allGardens = true;
            later();
          } }, `${num(more.length - few.length)} more`) : null) : null,
        h('div.np-su-foot-line', { dataset: { hot: none.length ? '' : 'no' } }, h('p', none.length ? `No bed for ${days.length > 3 ? `${days.slice(0, 2).join(', ')} and ${num(days.length - 2)} more` : days.join(' and ') || plural(none.length, 'date')}` : 'Every date has a bed'),
          none.length ? null : h('p', dot('own', `these ${low(crop)}`), dot('open', 'open'), dot('out', 'left out'))),
        apart ? Parts.key(`Space them out: every ${plural(apart, 'day')}`, () => set({ every: String(apart) }), { look: 'white', hook: 'su-space-out' }) : null];
    }

    // ── the panel's parts ──
    const press = which => () => {
      open = open === which ? '' : which;
      every = false;
      sought = '';
      later();
    };
    return {
      get open() {
        return open;
      },
      /** The crop's own line heads the panel. note: what stands under its name in place of the variety. */
      crop(eng, note) {
        const crop = eng.crop(D.cropId), v = eng.variety(D.varietyId);
        return h('button.np-su-head-crop', { type: 'button', 'aria-expanded': String(open === 'crop'), dataset: { key: 'line-crop', hook: 'su-line', line: 'crop' }, title: 'Another crop or variety', onclick: press('crop') }, Parts.tile({ varietyId: D.varietyId || undefined, cropId: crop.id, color: eng.cropColor(crop), label: crop.name }, true),
          h('span', h('b', UI.cropName(crop.name)), h('small', note || (v ? v.name : 'any variety'))), Parts.icon(open === 'crop' ? 'up' : 'down'));
      },
      /** Two tiles a row; a line that is open lies under its own row. */
      tiles(eng, result) {
        const crop = eng.crop(D.cropId), wide = WIDE.matches && !Parts.onPhone();
        const all = { type: ['Type', TYPES[D.by], typeBody], repeats: ['Repeats', repeats(eng, crop), repeatsBody], when: [D.datesFor === 'picking' ? 'When to pick' : 'When to plant', span(), whenBody], where: ['Where', where(), whereBody] };
        const none = result && !result.error && result.unplaced.some(u => !u.pastSow), body = (id, make) => h('div.np-su-body', { dataset: { line: id, hook: 'su-line-body' } }, make(eng, crop, result));
        const row = ids => [h('div.np-su-tiles', ids.map(id => h('button', { type: 'button', 'aria-expanded': String(open === id || wide), disabled: wide, dataset: { key: 'line-' + id, hook: 'su-line', line: id, hot: id === 'where' && none ? '' : 'no' }, onclick: press(id) }, h('small', all[id][0]), h('b', all[id][1])))), ids.filter(id => wide || open === id).map(id => body(id, all[id][2]))];
        return [open === 'crop' ? body('crop', cropBody) : null, row(['type', 'repeats']), row(['when', 'where'])];
      },
      show(which) {
        open = which;
      },
      shut() {
        const was = open;
        open = '';
        every = false;
        sought = '';
        return !!was;
      },
      turnBed, beginAt, bedsOf
    };
  }
  root.LRFSuLines = { create, dayStep, line };
})(window);
