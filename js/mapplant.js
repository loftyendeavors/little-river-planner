/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Planting on the Map (#1391; drawings: docs/design/map-look/round-8 and round-7/planting
 * on design/all-together): the grower picks a crop, every bed that can take it says so, and a press on one plants it.
 *
 *   const plant = LRFMapPlant.create(desk)      desk: what js/mapacts.js lends its tools (see there)
 *   plant.list(bed)                             the crops, in the drawer: all of them, or for one open bed
 *   plant.pick(payload, bed)                    a crop taken up: { cropId, varietyId } or { waitingId }; bed: laid in there at once if it suits
 *   plant.tool                                  what js/mapacts.js asks while a crop is in hand
 *
 * What a bed says is js/mapanswer.js. The planner plants: App.place, App.placeWaiting, App.shareDrop, App.addPlantings; its Undo takes it back.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, E = root.LRFEngine, Parts = root.LRFParts, Cards = root.LRFMapCard, Rails = root.LRFRails, Answer = root.LRFMapAnswer;
  const { h, clear, num } = UI;

  /** A day as the grower types it: "Aug 4", "aug 4", "4 Aug", "8/4". Null: no day of the year. */
  function dayTyped(text, year) {
    const m = /^\s*([a-z]{3,})\.?\s+(\d{1,2})\s*$/i.exec(text) || /^\s*(\d{1,2})\s*\/\s*(\d{1,2})(?:\s*\/\s*\d+)?\s*$/.exec(text), back = /^\s*(\d{1,2})\s+([a-z]{3,})\.?\s*$/i.exec(text), [month, date] = m ? [m[1], +m[2]] : back ? [back[2], +back[1]] : [];
    const i = /^\d/.test(month || '') ? month - 1 : UI.MONTHS.findIndex(n => n.toLowerCase() === String(month).slice(0, 3).toLowerCase()), d = new Date(year, i, date);
    return i >= 0 && i < 12 && d.getMonth() === i ? d : null;
  }
  const plain = s => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]/g, ''), beds = n => `${n} bed${n === 1 ? '' : 's'}`;

  function create(desk) {
    const say = () => desk.say(), ask = () => Answer.of(App.state.engine, desk.lay(), say()), eng = () => App.state.engine, said = d => say().said(d);

    // ── the crops, in the drawer ──
    let finder = null, want = null, unfolded = '';
    function list(bed = null) {
      want = bed;
      unfolded = '';
      finder = Cards.find({ title: bed ? say().where(bed) : 'Plant a crop', note: bed ? 'Which crop?' : 'Which crop? The beds will answer.', close: desk.back, type: fill });
      desk.drawer.show('crops', finder.parts, { whole: true, name: 'Plant a crop' });
      fill('');
      if (bed) desk.mark(bed);
      if (!Parts.onPhone()) root.setTimeout(() => finder.input.focus({ preventScroll: true }), 200);   // on a phone the letters would cover the crops
    }
    /** A crop and its variety, as a payload and as words. */
    const nameOf = payload => {
      const p = payload.waitingId ? App.waitingOne(payload.waitingId) : payload, crop = eng().crop(p.cropId) || {}, v = eng().variety(p.varietyId);
      return { crop: root.LRFMapSay.cropWord(crop.name), variety: v ? root.LRFMapSay.varietyWord(v.name, crop.name) : '', short: v ? v.short || root.LRFMapSay.varietyWord(v.name, crop.name) : root.LRFMapSay.cropWord(crop.name),
        photo: { varietyId: p.varietyId || root.LRFThumbs.varietyOf(p.cropId), cropId: p.cropId, color: eng().cropColor(crop), label: (v && v.name) || crop.name } };
    };
    const load = (c, kind) => ({ cropId: c.crop.id, ...(kind ? { varietyId: kind.id } : {}) });
    function row(c, day, kind) {
      const a = ask().answer(load(c, kind || c.kinds[0]), day, want), { photo } = nameOf(load(c, kind || c.kinds[0])), several = !kind && c.kinds.length > 1;
      const word = a.whole ? [h('small', 'Pick '), a.first ? said(a.first) : ''] : '';
      const el = Cards.row({ thumb: Parts.tile(photo), name: kind ? kind.name : c.name, detail: kind ? '' : several ? `${c.kinds.length} varieties` : (c.kinds[0] || {}).name || '', word, go: () => (several ? unfold(c.crop.id) : pick(load(c, kind || c.kinds[0]), want)) });
      if (kind) el.dataset.kind = '';
      if (several) {
        el.setAttribute('aria-expanded', String(unfolded === c.crop.id));
        el.append(Parts.icon('down'));
      }
      el.dataset.crop = c.crop.id;
      return el;
    }
    function unfold(id) {
      unfolded = unfolded === id ? '' : id;
      fill(finder.input.value, true);
      const el = finder.list.querySelector(`[data-crop="${CSS.escape(id)}"]`);
      if (el) el.focus({ preventScroll: true });
    }
    /** Plantings that were sent off their beds wait for one, with their own day; pressed, that day is the Map's. */
    function waiting(q) {
      return App.waiting().filter(w => !want && eng().crop(w.cropId) && (!q || plain(App.cropLabel(w)).includes(q))).map(w => {
        const { crop, variety, photo } = nameOf({ waitingId: w.id }), el = Cards.row({ thumb: Parts.tile(photo), name: variety || crop, detail: variety ? crop : '', word: said(E.s2d(w.date)), go: () => pick({ waitingId: w.id }) });
        el.dataset.waiting = w.id;
        return el;
      });
    }
    function fill(words, stay) {
      const q = plain(words), day = desk.day(), today = say().dayOf(new Date()) === day, at = stay ? finder.list.scrollTop : 0, all = ask().crops();
      const twice = new Set(all.filter(c => c.listed).map(c => c.name).filter((n, i, list) => list.indexOf(n) !== i));   // two crops of one name are told apart by the planner's own
      for (const c of all) if (twice.has(c.name)) c.name = c.crop.name;
      const hits = all.filter(c => (q ? plain(c.name).includes(q) || plain(c.crop.name).includes(q) || c.kinds.some(k => plain(k.name).includes(q)) : c.listed)).sort((a, z) => z.listed - a.listed || a.name.localeCompare(z.name));
      const groups = [[], [], [], []];
      for (const c of hits) {
        const kinds = q && !plain(c.name).includes(q) ? c.kinds.filter(k => plain(k.name).includes(q)) : null;   // a variety the grower typed
        const rows = kinds && kinds.length ? kinds.map(k => row(c, day, k)) : [row(c, day), ...(unfolded === c.crop.id ? c.kinds.map(k => row(c, day, k)) : [])], told = (kinds && kinds.length ? kinds : c.kinds.length ? c.kinds : [undefined]).map(k => ask().answer(load(c, k), day, want));
        groups[told.some(a => a.whole) ? (c.crop.method === 'TP' ? 1 : 0) : told.some(a => a.gone) ? 2 : 3].push(...rows);
      }
      const none = !groups[0].length && !groups[1].length, heads = [['Sow in the bed ', h('b', today ? 'today' : said(say().dateOf[day]))], 'Set out plants you have started', 'Too late to sow for this day. Press one for its first day', none && !groups[2].length ? `Nothing goes in on ${said(say().dateOf[day])}. Press a crop for its first day` : want ? 'Not in this bed' : 'Not on this day'];
      const waits = waiting(q), parts = [...(waits.length ? [h('h4', 'Waiting for a bed'), ...waits] : []), ...groups.flatMap((g, i) => (g.length ? [h('h4', heads[i]), ...g] : []))];
      finder.fill(parts.length ? parts : [h('p', q ? `No crop matches “${words.trim()}”.` : 'No crop on your list yet. Type one to find it in the library.')]);
      finder.list.scrollTop = at;
    }

    // ── a crop in hand ──
    /** hand: { payload, offers, by id, chosen: { a, p, r }, amount, day }. */
    let hand = null, details = false, leaves = null;
    /** Crates are not beds here: a farm that has them is told where they are planted, when no bed takes the crop. */
    const byCrate = lead => (desk.lay().gardens.some(g => g.kind === 'crates') ? `${lead}Crates are planted from their own garden: open it and press Plant crates.` : '');
    function pick(payload, bed) {
      const w = payload.waitingId && App.waitingOne(payload.waitingId), name = nameOf(payload);
      let day = w ? say().dayOf(E.s2d(w.date)) : desk.day();
      if (w && (day < 0 || day > ask().last)) {
        UI.toast(`${name.short} waits for ${said(E.s2d(w.date))}, ${E.s2d(w.date).getFullYear()}: change its day on the Timeline first.`);
        return;
      }
      const now = w ? [] : bed ? [ask().bed(payload, bed, day)].filter(a => a.how === 'whole') : ask().offered(payload, day).beds;
      if (!w && !now.some(a => !a.gone)) {
        const first = ask().firstDay(payload, day);
        if (first == null) {
          UI.toast(`No bed takes ${name.crop.toLowerCase()} this year.${byCrate(' ')}`);
          return;
        }
        day = first;
      }
      hand = { payload, name, day: -1, offers: null, chosen: null, amount: { by: 'whole' }, sown: !w && eng().crop(payload.cropId).method === 'TP' ? false : null };
      if (day !== desk.day()) desk.goDay(day);
      answer(desk.day());
      const here = bed && hand.of.has(bed) ? bed : null;
      if (here) {
        lay(here, true);
        made();
      }
      details = false;
      desk.begin(tool, { stay: !!here });
    }
    /** Another day, or another plan: the beds answer again, and the crop stays in its bed if that still suits it. */
    function answer(day) {
      const was = hand.chosen && hand.chosen.id;
      hand.day = day;
      hand.offers = ask().offered(hand.payload, day);
      hand.of = new Map(hand.offers.beds.map(a => [a.id, a]));
      hand.chosen = null;
      if (was && hand.of.has(was)) lay(was, true);
      made();
    }
    /** The crop laid into a bed before the grower agrees: the bed takes its color, and the line at the foot gives the picking dates. */
    function lay(id, quiet) {
      const a = hand.of.get(id) || hand.offers.all.get(id), res = App.preview(hand.payload, { bedId: id, date: say().dateOf[hand.day] });
      if (!res.p) return;
      if ((hand.chosen && hand.chosen.id !== id) || (a && a.how === 'part')) hand.amount = { by: 'whole' };   // of a part bed, all that is free
      hand.chosen = { id, a, base: res.p };
      reckon();
      if (quiet) return;
      made();
      desk.again();
      fresh();
    }
    /** The planting as the grower has set its amount. */
    function reckon() {
      const c = hand.chosen, { by, ft, rows, count, inRow } = hand.amount, bed = desk.lay().bed(c.id).bed;
      let p = { ...c.base };
      if (count) p.rowsPerBed = count;
      if (inRow) p.inRow = inRow;
      if (by === 'feet' && ft > 0) p.ft = Math.min(ft, eng().capOf(bed));
      const r = eng().calc(p);
      c.rows = r ? r.rows : 0;   // across the whole bed
      const change = by === 'rows' && rows > 0 && r && rows < r.rows ? Rails.rowsChange(eng(), p, 0, rows, r.rows) : null;
      if (change) p = Object.fromEntries(Object.entries({ ...p, ...change }).filter(([, v]) => v != null));
      c.p = p;
      c.r = eng().calc(p) || r;
      c.own = by !== 'whole' || !!count || !!inRow;
    }
    /** What the beds are drawn by while a crop is in hand (js/mapsay.js). */
    let front = null;
    function made() {
      const c = hand.chosen, { beds: offers } = hand.offers;
      front = { kind: 'plant', day: hand.day, lit: new Set(offers.map(a => a.id).filter(id => !c || id !== c.id)), show: new Set(c ? [c.id] : []), words: new Map(offers.filter(a => !c || a.id !== c.id).map(a => [a.id, a.words])), coming: new Map(),
        tier: new Map(offers.map(a => [a.id, c && a.tier === 1 ? 2 : a.tier])), on: c ? c.id : null, laid: c ? [{ bed: c.id, p: c.p, r: c.r }] : [], title: '', note: '' };
    }

    // ── the line at the foot ──
    const picks = r => (!E.validDate(r.first) || eng().isCoverCrop(r.c) ? '' : +r.first === +r.last ? `Pick ${said(r.first)}` : `Pick ${said(r.first)} to ${said(r.last)}`);
    /** What is said of a bed on a day the crop can no longer be sown for. */
    const lateSeed = a => (a && a.gone ? `Seed was due ${said(a.gone)}. For plants you have` : '');
    /** [what, and its picking dates]: of the bed chosen, else of all that are offered. */
    function line() {
      const c = hand.chosen, { whole, beds: offers } = hand.offers;
      if (c) return [say().where(c.id), lateSeed(c.a) || (c.a && c.a.how === 'late' ? `${picks(c.r)}, after the ground closes` : picks(c.r))];
      if (!offers.length) return ['No bed takes it on this day', `Try another day, or press a bed to share it.${byCrate(' ')}`];
      if (offers.every(a => a.gone)) return [`${beds(offers.length)} open`, lateSeed(offers[0])];
      const all = whole.length ? whole : offers, one = !all[0].first || all.every(a => +a.first === +all[0].first && +a.last === +all[0].last), first = all.reduce((a, z) => (z.first < a.first ? z : a));
      return [whole.length ? `${beds(whole.length)} ${whole.length === 1 ? 'has' : 'have'} room` : `${beds(offers.length)} ${offers.length === 1 ? 'has' : 'have'} room in part`,
        `${all.length > 1 && whole.length ? `${say().where(all[0].id)} is best. ` : ''}${one ? picks(all[0].res.r) : `Pick from ${said(first.first)}`}`];
    }
    /** The day of the field: the day it goes into the bed, or for plants the grower starts, the day they are sown. */
    const sowDay = () => {
      const r = hand.chosen ? hand.chosen.r : (hand.offers.beds[0] || [...hand.offers.all.values()].find(a => a.res.r && a.res.r.sow) || { res: {} }).res.r;
      return r && r.sow ? say().dayOf(r.sow) - say().dayOf(r.field) + hand.day : hand.day;
    };
    function dateField(cls) {
      const box = h('input', { type: 'text', spellcheck: false, autocomplete: 'off', 'aria-label': 'The day it goes in', dataset: { hook: 'plant-day' }, readonly: !!hand.payload.waitingId, onfocus: () => box.select(), onkeydown: e => {
        if (e.key === 'Enter') box.blur();
        if (e.key === 'Escape') {
          box.value = '';
          box.blur();
        }
        e.stopPropagation();
      }, onchange: () => {
        const d = dayTyped(box.value, App.planYear());
        if (d) desk.goDay(say().dayOf(d) + (hand.sown ? hand.day - sowDay() : 0));
        fresh();
      }, onblur: () => fresh() }), what = h('small');
      return { el: h(`label.np-map-field.np-day-field${cls || ''}`, cls && hand.sown != null ? null : what, box), fresh() {
        what.textContent = hand.sown || hand.sown == null ? 'Sown' : 'Set out';
        if (hand.payload.waitingId) what.textContent = 'Its day';
        if (document.activeElement !== box) box.value = said(E.addDays(say().dateOf[0], hand.sown ? sowDay() : hand.day));   // sown before New Year for a bed in January: its own day, of the year before
      } };
    }
    const step = by => desk.goDay(desk.day() + by), square = (icon, label, act) => Parts.key('', act, { icon, look: 'white', label });
    const amountSaid = () => {
      const { by, ft, rows } = hand.amount, c = hand.chosen;
      return by === 'feet' ? `${num(ft, 1)} ft` : by === 'rows' ? `${num(Math.min(rows, c.rows))} of ${num(c.rows)} rows` : c && c.a && c.a.tier === Answer.PART ? c.a.words[0] : 'Whole bed';
    };
    let foot = null;
    /** On a phone the beds on offer are listed in their garden or under the farm (js/mapfarm.js), and what is in hand stands under them with its keys. */
    function small() {
      const off = Parts.key('Cancel', () => (hand.chosen ? unlay() : desk.back()), { look: 'white' }), go = Parts.key('Plant it', () => plant(false), { look: 'go' }), bar = root.LRFMapFarm.bar([off, go], Parts.key('Details', () => tool.details(), { look: 'pale' }));
      foot = { off, go, bar };
      return bar.parts;
    }
    function freshSmall() {
      const { name, chosen: c, offers } = hand, [lead, note] = line();
      const goes = c && (c.r.sow && c.r.sow < c.r.field && !(c.a && c.a.gone) ? `Sow ${said(c.r.sow)}, goes in ${said(c.r.field)}` : `Goes in ${said(c.r.field)}`);
      foot.bar.set([name.crop, name.variety].filter(Boolean).join(', '), c ? [lead, goes, note].filter(Boolean).map((t, i) => (i ? t[0].toLowerCase() + t.slice(1) : t)).join(', ') : offers.beds.length ? lead : `${lead}. ${note}`);
    }
    function strip() {
      if (Parts.onPhone()) return small();
      const lead = h('b'), note = h('small'), crop = h('button.np-map-field', { type: 'button', 'aria-label': 'Another crop', dataset: { hook: 'plant-crop' }, onclick: () => desk.list(hand.chosen ? hand.chosen.id : null) }), date = dateField(), size = h('button.np-map-field.np-size', { type: 'button', dataset: { hook: 'plant-size' }, onclick: () => tool.details() });
      const off = Parts.key('Cancel', () => (hand.chosen ? unlay() : desk.back()), { look: 'white' }), go = Parts.key('Plant it', e => plant(e.shiftKey), { look: 'go' }), more = Parts.key('Details', () => tool.details(), { look: 'white' }), days = [square('left', 'A day back', () => step(-1)), square('right', 'A day on', () => step(1))];
      go.title = 'With Shift the crop stays in your hand for the next bed';
      for (const k of days) k.disabled = !!hand.payload.waitingId;
      foot = { lead, note, crop, date, size, off, go };
      return [crop, days[0], date.el, days[1], size, more, h('p.np-answers', { role: 'status', dataset: { hook: 'plant-says' } }, lead, note), h('div.np-keys', off, go)];
    }
    /** What the line, and the details where they are open, say now. */
    function fresh() {
      if (!hand || !foot) return;
      const [lead, note] = line(), { name } = hand, c = hand.chosen;
      foot.off.textContent = c ? 'Not here' : 'Cancel';
      foot.go.disabled = !c;
      if (foot.bar) {
        freshSmall();
        if (details) drawDetails();
        return;
      }
      foot.lead.textContent = lead;
      foot.note.textContent = note;
      clear(foot.crop).append(Parts.tile(name.photo), h('b', name.crop), name.variety ? h('small', name.variety) : '', Parts.icon('down'));
      foot.date.fresh();
      clear(foot.size).append(h('b', amountSaid()), Parts.icon('down'));
      if (details) drawDetails();
    }
    function unlay() {
      hand.chosen = null;
      hand.amount = { by: 'whole' };
      made();
      desk.again();
      fresh();
    }

    // ── its details, where a bed's card opens ──
    let form = null, body = null;
    const line2 = (name, ...parts) => h('div.np-form-row', h('span', name), h('div', parts)), button = (words, act, hook) => h('button.np-map-field.np-wide', { type: 'button', onclick: act, dataset: { hook } }, words, Parts.icon('down'));
    function figure(value, unit, name, take, before) {
      const box = h('input', { type: 'text', inputmode: 'decimal', value: String(value), 'aria-label': name, onfocus: () => box.select(), onkeydown: e => {
        if (e.key === 'Enter') box.blur();
        if (e.key !== 'Escape') e.stopPropagation();
      }, onchange: () => {
        const v = parseFloat(box.value);
        if (v > 0) take(v);
        root.setTimeout(() => {
          if (hand && details) drawDetails(true);
        }, 0);
      } });
      return h('label.np-map-field.np-figure', before ? h('small', before) : null, box, unit ? h('small', unit) : null);
    }
    const fact = (value, unit) => h('span.np-fact', h('b', value), unit ? h('small', unit) : null);
    function set(change) {
      hand.amount = { ...hand.amount, ...change };
      reckon();
      made();
      desk.again();
      fresh();
    }
    /** Drawn again as a whole, but never while the grower types in it. */
    function drawDetails(always) {
      if (!details || (!always && desk.drawer.el.contains(document.activeElement) && document.activeElement.matches('input'))) return;
      const { name, amount, chosen: c, payload } = hand, shown = c || hand.offers.beds[0], r = c ? c.r : shown && shown.res.r, w = !!payload.waitingId, soil = !c || eng().isSoilBed(desk.lay().bed(c.id).bed), part = c && c.a && c.a.tier === Answer.PART;
      const kind = eng().crop(eng().crop(payload.cropId || App.waitingOne(payload.waitingId).cropId).id);
      form = { date: dateField('.np-wide') };
      const how = by => set(by === 'feet' ? { by, ft: Math.floor(c.r.physicalLength) } : by === 'rows' ? { by, rows: Math.max(1, Math.ceil(c.rows / 2)) } : { by });
      const size = !c || w || !soil || part ? h('div.np-form-line', h('span', part ? c.a.words[0] : 'The whole bed')) : h('div.np-form-line', Parts.segment('How much', [['whole', 'Whole bed'], ['feet', 'Feet'], ['rows', 'Rows']], amount.by, how));
      const own = c && !w && soil && !part;
      const rows = [h('div.np-form', line2('Crop', button([Parts.tile(name.photo), h('b', name.crop), name.variety ? h('small', name.variety) : ''], () => desk.list(c ? c.id : null), 'details-crop')), line2('Bed', h('span.np-fact', { 'data-quiet': !c }, h('b', c ? say().where(c.id) : 'Press one on the Map'))),
        line2('Date', hand.sown == null ? null : Parts.segment('Which day', [['sown', 'Sown'], ['out', 'Set out']], hand.sown ? 'sown' : 'out', v => {
          hand.sown = v === 'sown';
          fresh();
          drawDetails(true);
        }), form.date.el), line2('How much', size, own && amount.by === 'feet' ? figure(num(amount.ft, 1), `of ${num(eng().capOf(desk.lay().bed(c.id).bed), 1)} ft`, 'Feet', v => set({ ft: v })) : null, own && amount.by === 'rows' ? figure(amount.rows, `of ${num(c.rows)} rows`, 'Rows of it', v => set({ rows: Math.round(v) })) : null))];
      if (r) rows.push(h('div.np-form.np-form-more',
        soil && r.rows ? line2('Rows', own && amount.by !== 'rows' ? figure(num(r.rows), '', 'Rows', v => set({ count: Math.round(v) })) : fact(num(r.rows)), own ? figure(num(r.inRow, 1), 'in. apart', 'Inches between plants', v => set({ inRow: v }), 'Plants') : fact(num(r.inRow, 1), 'in. apart')) : null,
        r.trays ? line2('Trays', fact(num(r.trays), `of ${num(r.c.tray)} cells`)) : null,
        r.seeds ? line2('Seed', fact(num(r.seeds), 'seeds'), r.sow && kind.method === 'TP' ? h('em', `Sow ${said(r.sow)}`) : null) : null));
      const was = body ? body.scrollTop : 0;
      body = h('div.np-form-body', rows);
      const go = Parts.key('Plant it', e => plant(e.shiftKey), { look: 'go', shut: !c });
      desk.drawer.show('planting', [h('header.np-drawer-head', h('p', h('b', 'Plant a crop')), Parts.key('', () => tool.details(), { icon: 'close', label: 'Close the details' })), body, h('p.np-led-2', r ? picks(r) : ''), h('div.np-drawer-keys', Parts.key('Cancel', desk.back), go)], { name: 'Plant a crop' });
      form.date.fresh();
      body.scrollTop = was;   // on a low window it scrolls, and what was set stays under the hand
    }

    // ── it is planted ──
    const target = id => ({ bedId: id, date: say().dateOf[hand.day] });
    function done(ok, id, keep) {
      if (!ok || !hand) return;
      desk.goesTo(id);
      leaves = keep ? 'stays' : 'goes';   // what is laid in stays drawn until the new plan has been read (farm)
      UI.toast(`${hand.name.short} is in ${say().where(id)}`, { label: 'Undo', run: App.undo });
    }
    async function plant(keep) {
      const c = hand && hand.chosen;
      if (!c || leaves) return;
      const { payload } = hand;
      const ok = await desk.quietly(() => (payload.waitingId ? App.placeWaiting(payload.waitingId, c.id, {}, c.a.how === 'part' ? 'free' : undefined)
        : c.own ? App.addPlantings([c.p], `Plant ${App.cropLabel(c.p)}`, { page: true }) : App.place(payload, c.id, say().dateOf[hand.day])));
      done(ok, c.id, keep && !payload.waitingId);
    }
    /** A bed that is taken: share its length, share its rows, or replace what stands there. What can't be shared says why. */
    async function shareIt(id) {
      const { payload } = hand, res = App.preview(payload, target(id));
      if (payload.waitingId) {
        done(await desk.quietly(() => App.placeWaiting(payload.waitingId, id, {})), id);
        return;
      }
      const ok = await desk.quietly(() => (res.state === 'split' ? App.shareDrop(payload, target(id), res) : App.place(payload, id, say().dateOf[hand.day])));
      done(ok, id);
    }
    function press(id) {
      if (!hand || leaves) return;
      const said = () => hand.of.get(id) || hand.offers.all.get(id);
      let a = said();
      if (hand.chosen && hand.chosen.id === id) return;
      if (a && a.res.shiftedFrom && ['ok', 'partial'].includes(a.res.state)) {   // its ground opens later in the year: the Map goes to that day, and the beds answer for it
        const day = say().dayOf(a.res.r.field);
        desk.goDay(day);
        if (hand.day !== day) answer(day);
        a = said();
        desk.again();
        fresh();
      }
      if (a && (hand.of.has(id) || a.how === 'late')) lay(id);
      else if (a) shareIt(id);
      else UI.toast(`${hand.name.crop} can't stand in ${say().where(id)}.`);
    }

    const tool = {
      kind: 'plant',
      /** The beds a press near them means. */
      near: () => (leaves ? [] : [...hand.of.keys()]),
      /** The beds that can take it, the best first. */
      offers: () => hand.offers.beds.map(a => ({ bed: a.id, detail: a.how === 'part' ? a.words[0] : '', word: a.first ? 'Pick' : '', day: a.first ? said(a.first) : '', on: !!hand.chosen && hand.chosen.id === a.id })),
      front(day) {
        if (day !== hand.day) answer(day);
        return front;
      },
      /** With the details open the season stands at the foot again. */
      strip: () => (details ? null : strip()),
      fresh,
      press,
      on: () => (hand && details && hand.chosen ? hand.chosen.id : null),
      /** What is said of a bed under the pointer: when it would be picked, and why it suits. */
      pointed(id) {
        const a = hand.of.get(id) || hand.offers.all.get(id);
        if (!a) return null;
        if (a.how === 'taken') return { name: a.res.text.split(' · ')[0], rest: 'press to share or replace' };
        if (a.how === 'no') return { name: a.res.text, rest: '' };
        return { name: E.validDate(a.first) ? picks(a.res.r) : 'Room for it', rest: a.how === 'late' ? 'after the ground closes' : a.why };
      },
      details() {
        details = !details;
        if (details) drawDetails(true);
        else desk.drawer.hide();
        desk.stripAgain();
        fresh();
      },
      esc() {
        if (details) this.details();
        else if (hand.chosen) unlay();
        else return false;
        return true;
      },
      farm() {
        const how = leaves;
        leaves = null;
        if (how === 'goes') return false;
        if (hand.payload.waitingId && !App.waitingOne(hand.payload.waitingId)) return false;
        if (how) {
          hand.chosen = null;
          hand.amount = { by: 'whole' };
        }
        answer(desk.day());
        return true;
      },
      end() {
        hand = null;
        front = null;
        foot = null;
        leaves = null;
        if (details) desk.drawer.hide();
        details = false;
      }
    };
    return { list, pick, fill: () => fill(finder.input.value, true), tool };
  }
  root.LRFMapPlant = { create, dayTyped };
})(window);
