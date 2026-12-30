/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Set up a zone (#1489), a page of a garden on Water: the beds its valve waters, pressed, then its clock, its station and its longest run. The
 * gallons a minute are worked out from the garden's drip tape. js/gardenwaterview.js opens it and draws its head; js/zonesetup.js works it out.
 * Saving writes the plan and nothing else: no clock is told. */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, P = root.LRFParts, W = root.LRFWaterFeed, Z = root.LRFZoneSetup, H = root.LRFHydrawise;
  const { h, num } = UI, eng = () => App.state.engine, book = () => App.state.plan.lrfNext?.waterFeed || {};

  /**
   * The zone a page opens on. zoneId: one of the garden's, or '' for a new one; not said, a new one while a bed has no valve yet, else the first.
   * station: { clock, relay }, the one it was opened from; it goes to a zone that names none. face: what the right side shows.
   */
  function fresh(id, { zoneId, station } = {}) {
    const b = book(), zones = Z.zonesOf(b, id), held = station && H.zonesOf(Z.zonesOf(b), station.clock, station.relay)[0];
    const covered = new Set(zones.flatMap(z => Z.watersOf(eng(), b, z))), all = zones.length > 0 && Z.bedsOf(eng(), id).every(bed => covered.has(bed.id));
    const picked = zoneId ?? (held?.gardenId === id ? held.id : station ? zones.find(z => !z.controller)?.id || '' : all ? zones[0]?.id || '' : ''), draft = Z.draftOf(eng(), b, id, picked);
    if (station && !draft.clock) Object.assign(draft, { clock: station.clock, station: station.relay });
    return { ...draft, face: '', pick: (W.piece(b, 'tapes', draft.kit.tape) || W.standard(b, 'tapes')).id, form: {}, wrong: '', station: draft.station, from: station || null, past: null, then: null };
  }

  function page(v, t) {
    const { key, choice, dial, slot, typed, count } = t, zone = v.zone, all = Z.bedsOf(eng(), v.id), told = Z.zonesOf(v.book), shown = z => App.shows().inGarden(z.gardenId);
    const names = Z.clocks({ zones: told.filter(shown) }, H.seen(v.ctx.status, told, shown), zone.clock);
    if (!zone.chosen) Object.assign(zone, Z.waysOf(eng(), v.book, v.id));
    let now = Z.gives(eng(), v.book, zone, v.day);
    slot(h('i'), () => {
      now = Z.gives(eng(), v.book, zone, v.day);
      return null;
    });
    const set = change => {
      Object.assign(zone, { wrong: '' }, change);
      v.ctx.redraw();
    };
    const put = change => {
      Object.assign(zone, { wrong: '' }, change);
      typed();
    };
    const face = to => () => set({ face: to, form: {} });
    /** Another zone's page, or a new one's. The station it was opened from goes along to one that has none. */
    const to = (zoneId, gardenId = v.id) => {
      t.to(gardenId, fresh(gardenId, { zoneId, station: zone.from }));
      v.ctx.redraw();
    };
    const attempt = act => () => {
      try {
        act();
      } catch (error) {
        put({ wrong: error.message });
      }
    };

    // ── saving ──
    /** What comes after something is kept: the one question about past waterings, where the garden's flow changed and it would change them. Leaving it changes nothing. */
    function after(before, next, then) {
      const flow = b => JSON.stringify(b.setups?.[v.id] || null), past = flow(before) === flow(next) ? null : Z.past(eng(), next, v.id);
      if (!past) return then();
      set({ face: 'past', past, then });
    }
    const save = attempt(() => {
      const b = book(), { book: next, zone: kept } = Z.saved(eng(), b, zone, App.uid(), v.ctx.gardens());
      if (!v.ctx.save(next, `Zone saved · ${kept.name}`)) return;
      Object.assign(zone, Z.draftOf(eng(), next, v.id, kept.id));
      after(b, next, v.done);
    });
    const useTape = farm => attempt(() => {
      const b = book();
      Z.unmoved(b, zone);
      const next = Z.withKit(b, { ...zone.kit, tape: zone.pick }, farm);
      if (!v.ctx.save(next, `${farm ? 'Your usual drip tape' : 'Drip tape'} · ${W.piece(next, 'tapes', zone.pick).name}`)) return;
      Object.assign(zone, { chosen: false, rate: '' });
      after(b, next, () => set({ face: '' }));
    });

    // ── its beds ──
    const mine = bed => zone.beds.has(bed.id), others = Z.zonesOf(v.book, v.id).filter(z => z.id !== zone.id), ownerOf = bed => others.find(z => Z.watersOf(eng(), v.book, z).includes(bed.id));
    const press = bed => {
      if (!zone.beds.delete(bed.id)) zone.beds.add(bed.id);
      set({});
    };
    const bedKey = (bed, body, open) => h('button', { type: 'button', 'aria-pressed': String(mine(bed)), 'aria-label': `Bed ${bed.bed}${mine(bed) ? ', on this valve' : ownerOf(bed) ? `, on ${ownerOf(bed).name}` : ', on no valve'}`, dataset: { hook: 'zn-bed', bed: bed.id, open: String(!!open) }, onclick: () => press(bed) }, body);
    const label = z => (z.controller && z.station ? `Station ${z.station}` : z.name);
    /** Over the beds, which valve each stretch of them is on. Another valve's words are pressed to set that one up. */
    function valveRow() {
      const runs = [];
      for (const bed of all) {
        const on = mine(bed) ? zone : ownerOf(bed) || null, last = runs.at(-1);
        if (last && last.on === on) last.wide++;
        else runs.push({ on, wide: 1 });
      }
      return h('div.np-w-valves', { style: { '--np-beds': all.length } }, runs.map(({ on, wide }) => {
        const own = on === zone, words = own ? Z.calledBy(eng(), zone) : on ? label(on) : wide > 1 ? 'No valve yet' : 'None';
        return h('button', { type: 'button', style: { gridColumn: `span ${wide}` }, 'aria-current': own ? 'true' : null, disabled: own || (!on && !zone.id), dataset: { hook: 'zn-valve' }, onclick: () => to(on?.id || '') }, h('span', words));
      }));
    }
    const strips = () => [valveRow(), t.bedRow(all, Z.shownOn(eng(), v.id, v.day), bed => (eng().isSoilBed(bed) ? Z.linesIn(eng(), bed, v.day) : 0), bedKey, { picked: mine })];
    const tiles = () => {
      const dayOf = Z.shownOn(eng(), v.id, v.day);
      return h('div.np-w-bed-tiles', all.map(bed => {
        const holds = t.inBed(bed, dayOf(bed));
        return bedKey(bed, [h('b', String(bed.bed)), holds?.tile()], !holds);
      }));
    };
    const which = () => (others.length || zone.id ? choice('Which zone', [...Z.zonesOf(v.book, v.id).map(z => [z.id, root.LRFUI.own(z.name)]), ['', 'New zone']], zone.id, to, 'zn-which') : null);
    /** Whether one of the garden's zones is on no stretch of the row over the beds: it waters no bed that is there, or another is drawn on all of its beds. The row can't open it, so the list does. */
    const unseen = () => {
      const zones = Z.zonesOf(v.book, v.id), drawn = new Set(all.map(bed => zones.find(z => Z.watersOf(eng(), v.book, z).includes(bed.id))));
      return zones.some(z => !drawn.has(z));
    };
    const lead = [h('p', all.length ? 'Press the beds this valve waters.' : 'This garden has no beds yet.'), h('b.np-w-lead-beds', zone.beds.size ? count(zone.beds.size, 'bed') : 'No bed yet')];

    // ── the right side ──
    const row = (name, note, control) => h('div.np-w-row', h('p', h('b', name), note), control);
    const field = (name, value, change, { hook, words, type = 'number' }) => h('label.np-w-field', h('span', UI.units(name), words ? h('small', words) : null), h('input.np-input', { type, inputmode: type === 'number' ? 'decimal' : null, min: type === 'number' ? 0 : null, step: type === 'number' ? 'any' : null, value: value ?? '', dataset: { hook }, oninput: e => change(e.target.value) }));
    const top = (name, note, back = '') => h('header.np-w-back', key('', face(back), { hook: 'zn-back', icon: 'left', label: 'Back to the zone' }), h('p', h('b', name), h('small', note)));
    const trouble = () => {
      const [held] = Z.holders(eng(), v.book, zone, v.ctx.gardens()).here;
      return zone.wrong ? [h('p', zone.wrong), held && !zone.face ? key(UI.own(held.name, 'Open '), () => to(held.id, held.gardenId), { hook: 'zn-open-other', look: 'white' }) : null] : null;
    };
    const wrong = () => slot(h('div.np-w-wrong', { role: 'alert' }), trouble);
    const foot = (...keys) => h('footer.np-w-keys', wrong(), keys);

    function stationNote() {
      if (!zone.station) return h('small', 'Which one opens this valve');
      const { here: [held], away, gone: [lost] } = Z.holders(eng(), v.book, zone, v.ctx.gardens()), clock = (v.ctx.status?.controllers || []).find(c => c.name === zone.clock);
      if (held) return h('small', { 'data-bad': 'true' }, `Waters ${held.name} already`);
      if (away.length) return h('small', { 'data-bad': 'true' }, 'Waters a part you left out');
      if (lost) return h('small', `Was ${lost.name}, in ${eng().plan.gardens.find(g => g.id === lost.gardenId)?.name || 'a former garden'}`);
      return h('small', clock && !clock.zones?.some(s => s.relay === Number(zone.station)) ? 'This clock doesn’t list it' : 'Free on this clock');
    }
    function figures() {
      const figure = (value, words) => h('p', h('b', value), h('small', words)), span = `in ${num(now.minutes)} min`, coming = Z.comingOver(eng(), v.book, zone);
      const notes = [now.why && `${now.why}.`, now.usual ? `${count(now.usual, 'open bed')} counted with the drip lines most of the others have.` : '',
        ...coming.map(x => `${x.beds.length === 1 ? 'Bed' : 'Beds'} ${x.beds.map(id => eng().bedOf(id).bed).join(', ')} ${x.beds.length === 1 ? 'comes' : 'come'} over from ${x.zone.name}.`), ...(now.gpm === null ? [] : Z.warnings(v.book, zone, now.gpm))].filter(Boolean);
      return [figure(now.gpm === null ? '–' : `${num(now.gpm, 1)} gal`, 'a minute'), figure(now.gallons === null ? '–' : `${num(now.gallons, 0)} gal`, span), figure(now.inches === null ? '–' : `${num(now.inches, 2)} in.`, span),
        notes.map(text => h('p.np-w-said', { dataset: { hook: 'zn-note' } }, text))];
    }
    const tapeWords = tape => (tape ? `${num(tape.spacing)} in. apart, ${num(tape.gpm, 2)} gal` : 'Not on the list');
    function mainFace() {
      const tape = W.piece(v.book, 'tapes', zone.kit.tape), clock = name => (name === zone.clock && /^\d+$/.test(name) ? `Clock ${name}` : name);
      const pickClock = name => set({ clock: name, station: name === zone.clock ? zone.station : Z.freeStation(v.book, v.ctx.status, name) });
      return [names.length ? choice('Its clock', [...(names.length > 4 && !zone.clock ? [['', 'Choose its clock']] : []), ...names.map(name => [name, root.LRFUI.own(clock(name))])], zone.clock, pickClock, 'zn-clock') : null,
        h('div.np-w-rows', zone.clock ? row('Station', slot(h('span'), stationNote), dial('Station', zone.station, 1, station => put({ station }), { hook: 'zn-station', none: '–', first: 1 })) : null,
          row('Longest run', h('small', 'The planner’s limit'), dial('Longest run', zone.longest, 5, longest => put({ longest }), { hook: 'zn-longest', unit: 'min', none: '–', first: 60 })),
          row('Drip tape', h('small', zone.flow === 'typed' ? 'Its flow is typed' : 'The whole garden'), h('button.np-key', { type: 'button', 'data-look': 'line', dataset: { hook: 'zn-tape' }, onclick: () => set({ face: 'tape' }) }, zone.flow === 'typed' ? 'Typed flow' : tape ? root.LRFUI.units(`${num(tape.spacing)} in. drip`) : 'Choose one', P.icon('down')))),
        slot(h('div.np-w-three-figs'), figures)];
    }
    function tapeFace() {
      const usual = W.standard(v.book, 'tapes'), list = W.equipment(v.book, 'tapes').map((x, i) => ({ x, i })).sort((a, b) => (b.x.id === usual.id) - (a.x.id === usual.id) || b.x.spacing - a.x.spacing || a.i - b.i).map(o => o.x), inUse = zone.flow === 'tape' && v.book.setups?.[v.id]?.tape;
      const says = x => (x.id === usual.id ? 'Your usual tape' : !x.builtIn ? x.name : x.spacing <= 6 ? 'Carrots and greens, for one wet band' : x.spacing < usual.spacing ? 'Closer drips' : x.spacing > usual.spacing ? 'Drips further apart' : x.gpm > usual.gpm ? 'More water in the same time' : 'Less, for long beds');
      return [top('Drip tape', 'Gallons a minute for 100 feet'), h('div.np-w-tapes', { role: 'group', 'aria-label': 'Drip tape' }, list.map(x => h('button', { type: 'button', 'aria-pressed': String(x.id === zone.pick), dataset: { hook: 'zn-tape-row', tape: x.id }, onclick: () => set({ pick: x.id }) },
        h('span', h('b', tapeWords(x)), h('small', says(x))), x.id === inUse ? h('b', 'In use') : null))),
      h('div.np-w-which', key('Another tape', face('new:tapes'), { hook: 'zn-another' }), key('Type the flow', face('flow'), { hook: 'zn-type' })),
      foot(key('Use for this garden', useTape(false), { hook: 'zn-use', look: 'go', big: true, shut: v.shut }), key('Use for the whole farm', useTape(true), { hook: 'zn-use-farm', look: 'pale', big: true, shut: v.shut }))];
    }
    function flowFace() {
      const known = zone.form.rate ?? (zone.rate !== '' ? zone.rate : zone.flow === 'typed' && now.gpm !== null ? Math.round(now.gpm * 100) / 100 : '');
      return [top('Type the flow', 'Gallons a minute for this zone', 'tape'), dial('Gallons a minute', known, 0.5, rate => Object.assign(zone.form, { rate }), { hook: 'zn-rate', unit: 'gal', none: '–', big: true }),
        v.book.setups?.[v.id] ? h('p.np-w-said', `${v.name} stops using its drip tape, so each of its zones needs a flow of its own.`) : null,
        foot(key('Use this flow', attempt(() => {
          const rate = W.number(zone.form.rate ?? known, 'the gallons a minute', 0.000001);
          set({ flow: 'typed', rate, chosen: true, face: '', form: {} });
        }), { hook: 'zn-use-flow', look: 'go', big: true }))];
    }
    // a maker's figures, typed once: the farm's own list grows by one, and it is chosen here
    const NAME = { id: 'name', words: 'Name', hook: 'zn-part-name' }, PSI = { id: 'psi', hook: 'zn-part-psi' }, MOST = { id: 'maxGpm', words: 'Highest gallons a minute', hook: 'zn-part-maxGpm' };
    const PARTS = {
      tapes: ['Another tape', [NAME, { id: 'spacing', words: 'Inches between drips', hook: 'zn-part-spacing' }, { id: 'gpm', words: 'Gallons a minute for 100 feet', hook: 'zn-part-gpm' }, { ...PSI, words: 'At what pressure, psi' },
        { id: 'exponent', words: 'Emitter exponent', hook: 'zn-part-exponent' }, { id: 'minPsi', words: 'Lowest pressure, psi', hook: 'zn-part-minPsi' }, { id: 'maxPsi', words: 'Highest pressure, psi', hook: 'zn-part-maxPsi' }]],
      regulators: ['Another regulator', [NAME, { ...PSI, words: 'Pressure, psi' }, { id: 'minGpm', words: 'Lowest gallons a minute', hook: 'zn-part-minGpm' }, MOST]],
      injectors: ['Another injector', [NAME, MOST, { id: 'minRatio', words: 'Strongest, 1 to', hook: 'zn-part-minRatio' }, { id: 'maxRatio', words: 'Weakest, 1 to', hook: 'zn-part-maxRatio' }]],
    };
    const ONE = { regulators: 'regulator', injectors: 'injector' };
    function partFace(kind) {
      const [name, fields] = PARTS[kind], back = kind === 'tapes' ? 'tape' : 'more';
      return [top(name, 'From the maker’s sheet', back), h('div.np-w-about', fields.map(({ id, words, hook }) => field(words, zone.form[id], value => Object.assign(zone.form, { [id]: value }), { hook, type: id === 'name' ? 'text' : 'number' }))),
        foot(key('Add it', attempt(() => {
          const part = W.equipmentItem(kind, App.uid(), zone.form);
          if (!v.ctx.save(W.put(book(), kind, part), `${part.name} · added`)) return;
          set({ face: back, form: {}, ...(kind === 'tapes' ? { pick: part.id } : { chosen: true, kit: { ...zone.kit, [ONE[kind]]: part.id } }) });
        }), { hook: 'zn-part-add', look: 'go', big: true, shut: v.shut }))];
    }
    function moreFace() {
      const kit = change => ({ chosen: true, kit: { ...zone.kit, ...change } }), past = Z.past(eng(), v.book, v.id), number = value => (value === '' ? null : Number(value));
      const part = (kind, name, { hook }) => h('label.np-w-field', h('span', name), h('select.np-input', { dataset: { hook }, onchange: e => (e.target.value === 'new' ? set({ face: `new:${kind}`, form: {} }) : set(kit({ [ONE[kind]]: e.target.value }))) },
        W.equipment(v.book, kind).map(x => h('option', { value: x.id, selected: x.id === zone.kit[ONE[kind]] }, x.name)), h('option', { value: 'new' }, 'Another…')));
      return [top('More about it', 'Kept when you save the zone'), h('div.np-w-about', field('Its name', zone.name, name => put({ name }), { hook: 'zn-name', type: 'text', words: `Empty, it is ${Z.calledBy(eng(), { ...zone, name: '' })}` }),
        field('Its clock', zone.clock, clock => put({ clock, station: clock ? zone.station || Z.freeStation(v.book, v.ctx.status, clock) : '' }), { hook: 'zn-clock-name', type: 'text', words: 'Empty, it is watered by hand' }),
        zone.flow === 'typed' ? null : [part('regulators', 'Pressure regulator', { hook: 'zn-regulator' }), part('injectors', 'Injector', { hook: 'zn-injector' }),
          field('Pressure at the tape, psi', zone.kit.psi, psi => put(kit({ psi: number(psi) })), { hook: 'zn-psi', words: 'If you measured it' }), field('Catch test, mL', zone.kit.catchMl, catchMl => put(kit({ catchMl: number(catchMl) })), { hook: 'zn-catch', words: 'One drip, 5 minutes' })]),
      zone.id ? h('div.np-w-which', key('Add another valve', () => to(''), { hook: 'zn-new' })) : null,
      past ? h('div.np-w-past', h('p', pastWords(past)), key('Fix past waterings', () => set({ face: 'past', past, then: () => set({ face: 'more' }) }), { hook: 'zn-past', shut: v.shut })) : null,
      foot(key('Done', face(''), { hook: 'zn-more-done', big: true }))];
    }
    /** What working past waterings out again would do to their gallons. */
    function pastWords(past) {
      const total = (value, unknown) => `${num(value, 0)} gal${unknown ? ` and ${unknown} not known` : ''}`, was = total(past.before, past.unknownBefore), is = total(past.after, past.unknownAfter);
      return `${count(past.runs, 'past watering')} here ${past.runs === 1 ? 'was' : 'were'} worked out another way. ${was === is ? 'The gallons stay as they are; each bed’s share changes.' : `${was} would become ${is}.`}`;
    }
    function pastFace() {
      const { past, then } = zone;
      return [h('h3', 'Fix past waterings too?'), h('p', { dataset: { hook: 'zn-past-says' } }, pastWords(past)), past.left ? h('p.np-w-said', `${count(past.left, 'other')} can’t be worked out again and ${past.left === 1 ? 'stays' : 'stay'} as written.`) : null,
        h('p.np-w-said', 'A watering read from a meter keeps its gallons.'),
        foot(key('Fix them too', attempt(() => {
          const again = Z.past(eng(), book(), v.id);
          if (again && !v.ctx.save(again.book, `Past waterings worked out again · ${v.name}`)) return;
          then();
        }), { hook: 'zn-past-fix', look: 'go', big: true, shut: v.shut }), key('Leave them', then, { hook: 'zn-past-leave', look: 'pale', big: true }))];
    }
    const [open, kind] = zone.face.split(':'), side = { '': mainFace, tape: tapeFace, flow: flowFace, new: () => partFace(kind), more: moreFace, past: pastFace }[open]();
    const keep = [key('Save zone', save, { hook: 'zn-save', look: 'go', big: true, shut: v.shut })], more = key('More about it', face('more'), { hook: 'zn-more', look: 'quiet' });
    const panel = (...body) => h('section.np-card.np-w-side.np-w-setup', { 'aria-label': 'The zone', dataset: { face: open } }, body);
    if (v.phone) {
      if (zone.face) return [panel(side)];
      return [panel(lead, tiles(), which()), panel(side, more), h('footer.np-w-foot', wrong(), keep)];
    }
    return h('div.np-w-two', h('section.np-card.np-w-zone.np-w-setup', { 'aria-label': 'The beds it waters' }, all.length > 16 ? [which(), tiles()] : [unseen() ? which() : null, strips()]), panel(zone.face ? side : [lead, side, h('footer', wrong(), keep, more)]));
  }
  root.LRFZoneView = { fresh, page };
})(window);
