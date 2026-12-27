/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* What a press on the Map does (#1390): a garden opens, a bed's card slides in, and This week, Open ground and Find bring the beds they mean
 * forward and let the others step back.
 *
 * What is picked is the planner's own pick (App.state.sel), so every door that picks a bed or a planting (Find, Tasks, Openings, Forecast,
 * Loose ends, Scout, Undo) arrives here the same way as a press: its garden opens on a day it stands there, the bed is marked, its card is in.
 * "All details" is the crop card (js/cropcard.js), drawn by js/card.js into the same drawer; it opens too for what has no card of its own: a bed at
 * rest, an opening, a planting that waits for a bed. An open bed asks what goes in.
 *
 * Planting, moving and arranging (#1391) are tools: one at a time has the farm in hand, brings its own beds forward and stands at the foot with
 * its keys. A tool is { kind, front(day), strip(), fresh(), press(id), esc(), end(), … } (js/mapplant.js, js/mapmove.js, js/maparrange.js).
 *
 *   const acts = LRFMapActs.create(page)       page: { own, view, studio, say(), lay(), day(d), pick(), unsay(), takeFocus() }
 *   acts.crops(bed), acts.arrange()            the crops to plant (for one open bed); the farm arranged by hand
 *   acts.take(from, now)                       the hand pulls on the farm at a point: a planting comes with it, or null and the farm moves
 *   acts.run()                                 the beds a succession being planned would take (js/successions.js)
 *   acts.takes(), then acts.farm()             another plan stands: what is open stays open
 *   acts.anew()                                another farm or a file was opened: nothing of the last one is kept
 *   acts.press(p), acts.over(garden), acts.down(garden)     a press on the farm at p; the hand over a garden, and down on it
 *   acts.week(), acts.open(), acts.find(), acts.whole(), acts.next(1), acts.esc()     what the keys do; esc: false when nothing was left to close
 *   acts.dayIs(), acts.asked()                 another day, another question
 *   acts.settings(), acts.waits()              the opened garden's own settings (js/gardencard.js), or away again; a change in them waits for Save
 *   acts.beside()                              a press beside a card: false while a change in it waits for Save, so that nothing typed is lost by it
 *   acts.reveal(bed), acts.goGarden(id)        for the doors that name a bed or a garden
 *   acts.enter(bed)                            the same as a press, from the keyboard
 *   acts.keys()                                the keyboard goes to the card of what a door has picked
 *   acts.full(planting)                        a planting picked, with All details open
 *   acts.details()                             where js/card.js draws, while All details is open
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, Parts = root.LRFParts, Cards = root.LRFMapCard, Drip = root.LRFMapDrip, Pocket = root.LRFMapPocket, phone = Parts.onPhone;
  const { Spring, LEN, clamp, later, move, round3, still } = root.LRFSpring;
  const { h, clear } = UI;
  const NEAR = 2.2;   // gone this close, a bed can be pressed on the farm itself. On a very wide screen the whole farm is as large, and a press still opens its garden
  const HURRY = 350;   // milliseconds: a second press within them belongs to the first, which opened the garden

  function create(page) {
    const { own, view, studio } = page, say = () => page.say(), lay = () => page.lay();
    /** face: what the drawer holds: { kind: 'bed' | 'crate' | 'details', bed, planting, day, crate, back }. mode: '', 'week', 'open', 'find', 'crop', 'crops', 'garden',
     *  or the kind of the tool in hand: 'plant', 'move', 'arrange'. muted: the planner's pick is the tool's own doing, and nothing opens for it. */
    let mode = '', tool = null, sought = null, muted = false, face = null, opened = 0, asked = null, sowing = '', keyboard = false, fromPage = false, cameFrom = null;   // cameFrom: on a phone, the garden the grower comes back to after planting or moving
    const drawer = new Cards.Drawer(), host = h('div.np-details-card');
    own.menu.before(drawer.el);

    /** A phone's head has no room for a field's name and a ten's numbers in one line: the numbers come first, the field's name under them. */
    const titled = g => (phone() && g.field ? `Beds ${g.says}` : g.name);
    const garden = new Pocket.Opened(own.over, { view, studio, tell: {
      name: (id, g) => page.words(id, g),
      headline: words => {
        const g = garden.now && garden.now.garden;
        if (g) own.name.textContent = titled(g);   // here and not as it opens alone: its name can change while it stands open
        const [open] = g && phone() && g.kind === 'beds' ? say().name(g, view.day, 'name') : [];
        own.about.textContent = g && phone() && g.kind === 'beds' ? [g.field ? lay().bed(g.beds[0].id).garden.name : beds(g.beds.length), open && open.toLowerCase()].filter(Boolean).join(', ') : words;
      },
      made: S => mover.hands(S),
      turns: () => putAway(),
      opened: g => {
        opened = Date.now();
        if (own.root.hasAttribute('data-season')) page.season(false);
        own.name.textContent = titled(g);
        own.root.setAttribute('data-open', '');
        page.unsay();
        if (tool && tool.into) tool.into(g);
      },
      stands: () => {
        if (face && garden.now.laid.boxes.some(([id]) => id === face.bed)) pickFace();
      },
      closed: () => {
        own.root.removeAttribute('data-open');
        own.name.textContent = '';
        own.about.textContent = '';
        if (mode === 'garden') back();
        if (tool && tool.away) tool.away();
      },
      press: (id, e) => {
        if (e.detail > 1 || (e.detail && Date.now() - opened < HURRY) || settings.waits()) return;   // the second press of two in a hurry belongs to the garden
        keyboard = !e.detail;
        if (tool) tool.press(id);
        else pressBed(id, garden.now.rows && e.detail ? garden.dayAt(e) : null);
      }
    } });

    // ── which beds come forward ──
    /** The succession being planned in Successions, once it has been asked to be seen: what it would plant, and where. */
    const planned = () => {
      const run = root.LRFSuccessions.ghosts();
      return run && run.placed.some(x => lay().bed(x.bed.id)) ? run.placed : null;
    };
    const front = () => {
      if (tool) return tool.front && (day => tool.front(day));
      if (!['week', 'open', 'crop', 'run'].includes(mode)) return null;
      const kept = {}, kind = mode, what = sought, run = kind === 'run' && planned();
      return day => {
        if (kept.day !== day || kept.say !== say()) Object.assign(kept, { day, say: say(), front: say().inFront(kind, day, run || (what && say().spot(what.crop, what.variety, day))) });
        return kept.front;
      };
    };
    function setMode(next, by = null) {
      const was = tool;
      if (mode === 'garden') settings.end();
      tool = by;
      mode = next;
      if (was && was !== by) was.end();
      if (mode !== 'crop') sought = null;
      page.unsay();
      view.setFront(front());
      garden.redraw();
      waits();
      own.where.setAttribute('aria-expanded', String(mode === 'garden'));
      own.week.setAttribute('aria-pressed', String(mode === 'week'));
      own.open.setAttribute('aria-pressed', String(mode === 'open'));
      if (next && own.root.hasAttribute('data-season')) page.season(false);
      strip();
      room();
    }
    /** While a tool has the farm, or a garden's settings wait for Save, the head's keys are at rest. */
    function waits() {
      const busy = !!tool || settings.waits();
      own.root.toggleAttribute('data-busy', busy);
      own.keys.inert = busy;
    }
    /** On a phone the farm is drawn into what a list from the foot leaves of the screen. */
    function room() {
      if (!phone()) return;
      const far = !view.near(), whole = strip.on, foot = whole ? Pocket.SHEET : Pocket.FOOT;
      own.root.toggleAttribute('data-list', whole);
      if (view.foot === foot && view.phone.whole === whole) return;
      Object.assign(view.phone, { whole });
      view.foot = foot;
      if (far && lay().box) view.fly(view.home());
    }
    /** A line of a list: its bed's garden with the bed's card, or its garden. A planting still to go in is shown on the day it does. */
    const listed = rows => (rows || []).map(x => ({ ...x, go: e => {
      const keys = !(e && e.detail);
      back();
      keyboard = keys;
      if (x.garden) {
        garden.open(lay().room(x.garden), {});
        if (keys && garden.now) garden.now.beds.querySelector('button').focus({ preventScroll: true });
      } else if (x.planting) App.select({ type: 'planting', id: x.planting });
      else if (say().cropsOn(x.bed, view.day).length) pressBed(x.bed, null);
      else select({ type: 'bed', id: x.bed });
    } }));
    /** What is being done stands at the foot, in the season's place: a title, one line, and its keys. */
    function strip() {
      const f = view.front, key = (words, act) => Parts.key(words, act, { look: 'white' });
      if (tool || !f) strip.sheet = null;
      if (tool && strip.of === tool) {   // what the grower types into it stays
        tool.fresh();
        return;
      }
      strip.of = tool;
      const made = tool && tool.strip(), on = tool ? !!made : !!f;
      if (made) {
        own.doing.removeAttribute('data-tall');
        clear(own.doing).append(...made);
      }
      if (tool) tool.fresh();
      else if (on && phone()) {
        const keys = mode === 'week' ? [key('Before', () => page.day(view.day - 7)), key('Next week', () => page.day(view.day + 7)), key('Close', back)]
          : mode === 'open' ? [key('Close', back), Parts.key('Plant a crop', () => crops(), { look: 'go' })] : mode === 'crop' ? [key('Find another', find), key('Close', back)] : [key('Close', back)];
        const words = [f.title, f.note], rows = listed(f.rows);
        if (strip.sheet && strip.sheet.kind === mode && strip.on) strip.sheet.set(words, rows);
        else {
          strip.sheet = { kind: mode, ...Pocket.sheet({ title: f.title, note: f.note, rows, keys }) };
          own.doing.removeAttribute('data-tall');
          clear(own.doing).append(...strip.sheet.parts);
        }
      } else if (on) {
        clear(own.doing).append(h('p', h('b', f.title), h('small', f.note)), h('div.np-keys', mode === 'week' ? [key('Week before', () => page.day(view.day - 7)), key('Next week', () => page.day(view.day + 7))] : null,
          mode === 'crop' ? key('Find another', find) : null, key('Close', back)));
      }
      own.three.inert = on || !!tool;
      if (on === strip.on) return;
      strip.on = on;
      if (!on) own.doing.removeAttribute('data-tall');
      own.doing.inert = !on;
      own.foot.inert = on && !phone();
      strip.comes.go({ k: on ? 1 : 0 }, { d: LEN.small });
      strip.goes.go({ k: on ? 1 : 0 }, { d: LEN.small });
    }
    strip.on = false;
    strip.comes = new Spring({ k: 0 }, [[own.doing, v => ({ transform: move(0, (1 - v.k) * (phone() ? Pocket.SHEET + 30 : 90)), opacity: phone() ? '1' : String(round3(clamp(v.k * 1.4))) })]]);
    strip.goes = new Spring({ k: 0 }, [[own.foot, v => (phone() ? { transform: 'none', opacity: '1' } : { transform: move(0, v.k * 90), opacity: String(round3(clamp(1 - v.k * 1.4))) })],
      [own.three, v => ({ transform: move(0, v.k * 90), opacity: String(round3(clamp(1 - v.k * 1.4))) })]]);
    own.doing.inert = true;

    const home = () => {
      if (view.near()) view.fly(view.home());
    };
    /** What stands in the drawer without anything having been picked. */
    const listing = () => ['find', 'crops', 'garden'].includes(mode);
    function back() {
      const held = mode === 'garden' && drawer.el.contains(document.activeElement);
      if (listing()) drawer.hide();
      if (mode === 'crops') unmark();
      const had = !!tool || mode === 'crops';
      setMode('');
      if (had) comeBack();
      if (!held) return;
      if (garden.now) own.where.focus({ preventScroll: true });
      else page.takeFocus();
    }
    /** On a phone the farm stands in for the garden while a crop has the hand; then the garden is there again. */
    function comeBack() {
      const id = cameFrom, g = id && lay().room(id);
      cameFrom = null;
      if (!g || !phone() || garden.now) return;
      view.fly(view.home());
      garden.open(g, {});
    }
    const unmark = () => {
      garden.pick(null);
      page.mark(null);
    };
    /** This week and Open ground: pressed again, they go. */
    function toggle(which) {
      const on = mode === which;
      view.stop();
      shut();
      garden.close();
      if (listing()) drawer.hide();
      setMode(on ? '' : which);
      home();
    }

    // ── Find: a crop's beds stay, all others step back. What is found elsewhere in the planner stands under it ──
    let finder = null;
    function find() {
      view.stop();
      shut();
      garden.close();
      setMode('find');
      finder = Cards.find({ close: back, type: fill });
      fill('');
      drawer.show('find', finder.parts, { whole: true, name: 'Find' });
      if (!phone()) later(still() ? 0 : 200, () => finder.input.focus({ preventScroll: true }));
    }
    const plain = s => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]/g, '');
    const beds = n => `${n} bed${n === 1 ? '' : 's'}`;
    function fill(words) {
      const q = plain(words), all = say().onFarm(view.day), row = (x, variety) => Cards.row({ thumb: Parts.tile({ ...thumbOf(x) }), name: x.name, detail: variety ? x.crop : '', quiet: x.now.size ? '' : x.later.size ? 'later ' : 'done', word: x.now.size ? beds(x.now.size) : x.later.size ? beds(x.later.size) : '', go: () => seek(x.crop, variety ? x.name : '') });
      if (!q) {
        finder.fill(all.filter(x => x.now.size).map(x => row(x)));
        return;
      }
      const crops = all.filter(x => plain(x.name).includes(q)), kinds = all.flatMap(x => [...x.varieties.values()]).filter(x => plain(x.name).includes(q) || crops.some(c => c.name === x.crop)).sort((a, b) => b.now.size - a.now.size);
      const rows = [...crops.map(x => row(x)), ...kinds.map(x => row(x, true))], elsewhere = root.LRFFind.search(words).flatMap(g => [h('h4', g.label), ...g.items.map(t => Cards.row({ thumb: t.thumb, name: t.name, detail: t.detail, go: () => {
        back();
        t.go();
      } }))]);
      finder.fill(rows.length || elsewhere.length ? [...rows, ...elsewhere] : [h('p', `Nothing in the plan matches “${words.trim()}”.`)]);
    }
    const thumbOf = x => ({ varietyId: x.photo, label: x.name, color: x.color });
    function seek(crop, variety) {
      let s = say().spot(crop, variety, view.day);
      if (!s.now.length && s.later != null) {
        page.day(s.later);
        s = say().spot(crop, variety, view.day);
      }
      if (!s.now.length) {
        UI.toast(`${s.name} is done for the year.`);
        return;
      }
      drawer.hide();
      sought = { crop, variety };
      setMode('crop');
      home();
      page.takeFocus();
    }

    // ── the opened garden's own settings, from its name ──
    const settings = root.LRFGardenCard.create({ close: () => back(), changed: () => waits(), again: () => {
      const parts = settings.parts();
      if (parts) drawer.show('garden', parts, { name: 'Garden settings' });
      else back();
    } });
    function setUp() {
      if (mode === 'garden') {
        back();
        return;
      }
      if (!garden.now || tool) return;
      view.stop();
      shut();
      if (mode) back();
      if (!settings.open(garden.now.garden)) return;
      setMode('garden');
      drawer.show('garden', settings.parts(), { name: 'Garden settings' });
    }
    /** Another garden is on its way: what stands in the drawer is this one's. */
    function putAway() {
      shut();
      if (mode === 'garden') back();
    }

    // ── planting, moving, arranging: one of them at a time has the farm in hand ──
    const desk = {
      say, lay, drawer, back, garden, tool: () => tool, day: () => view.day, goDay: d => page.day(d), view, own, studio,
      list: bed => crops(bed),
      /** On a phone the grower is in this bed's garden when the tool is put away. */
      goesTo: bed => {
        cameFrom = (gardenOf(bed) || {}).id || cameFrom;
      },
      mark: bed => (garden.now ? garden.pick(bed, Cards.WIDE) : page.mark(bed)),
      /** stay: the garden that is open stays open. */
      begin(next, { stay } = {}) {
        view.stop();
        if (face) shut();
        if (listing()) drawer.hide();
        unmark();
        if (phone()) {
          cameFrom = garden.now ? garden.now.garden.id : cameFrom;
          stay = false;
          garden.close(true);
        }
        if (!stay) garden.close();
        setMode(next.kind, next);
        if (!stay) home();
        page.takeFocus();
      },
      again() {
        view.setFront(front());
        garden.redraw();
        if (tool && tool.on) garden.aside(tool.on(), Cards.WIDE);
      },
      stripAgain() {
        strip.of = null;
        strip();
        if (tool && tool.on) garden.aside(tool.on(), Cards.WIDE);
      },
      /** What the planner picks while it plants or moves opens nothing here. */
      async quietly(act) {
        muted = true;
        try {
          return await act();
        } finally {
          if (App.state.sel) App.select(null);
          muted = false;
        }
      }
    };
    const plant = root.LRFMapPlant.create(desk), mover = root.LRFMapMove.create(desk), arranger = root.LRFMapArrange.create(desk);
    /** The hand pulls on the farm: what stands in a bed comes with it. */
    function take(from, now) {
      if (phone()) return null;   // there a finger draws the farm along
      if (tool) return tool.take ? tool.take(from, now) : null;
      if (garden.now || mode === 'find' || mode === 'crops') return null;
      const at = view.at(...from), all = lay().gardens.filter(g => g.kind === 'beds').flatMap(g => g.beds).filter(b => say().cropsOn(b.id, view.day).length), b = view.nearest(at, all, x => x.q, 2);
      return b ? mover.take(b.id, now, say().plantingAt(b.id, view.day, [at[0] - b.q[0], at[1] - b.q[1]], [b.q[2], b.q[3]])) : null;
    }
    /** The crops to plant, in the drawer; bed: for one open bed. */
    function crops(bed = null) {
      view.stop();
      shut();
      setMode('crops');
      plant.list(bed);
    }
    /** The plus of an open bed is a key of its own, on the whole farm too: a square at the end its photo would stand. */
    function plusAt(at) {
      const open = lay().gardens.filter(g => g.kind === 'beds').flatMap(g => g.beds).filter(b => say().isOpen(b.id, view.day));
      return view.nearest(at, open, ({ q, level }) => (level ? [q[0], q[1], q[3], q[3]] : [q[0], q[1] + q[3] - q[2], q[2], q[2]]), 2);
    }
    /** On the farm the bed that is pressed is meant itself; beside it, the nearest that takes what is in hand. */
    function pressWith(at, all) {
      if (phone()) {   // a finger on the whole farm means the nearest bed on offer; from close by, the bed under it, so that one that is taken can be shared
        const offered = new Set(tool.near()), exact = view.near() && view.nearest(at, all, x => x.q, 0), b = exact || view.nearest(at, all.filter(x => offered.has(x.id)), x => x.q, 28);
        if (b) tool.press(b.id);
        return;
      }
      const near = new Set(tool.near()), b = view.nearest(at, all, x => x.q, 0) || view.nearest(at, all.filter(x => near.has(x.id)), x => x.q, 24);
      if (b) tool.press(b.id);
    }

    // ── a press ──
    function openGarden(g, at) {
      if (phone() && mode && !tool) back();
      garden.open(g, { at });
    }
    function press(p) {
      const at = view.at(...p), { front: f } = view, all = lay().gardens.flatMap(x => x.beds), boxOf = b => b.q;
      keyboard = false;
      if (garden.now) {
        if (Date.now() - opened < HURRY) return;
        if (mode === 'garden') {
          if (!settings.waits()) back();
        } else if (face) shut();
        else garden.close();
        return;
      }
      if (tool) {
        if (tool.near) pressWith(at, all);
        else tool.press(at);
        return;
      }
      const open = (!phone() || (view.s > NEAR && view.near())) && plusAt(at);   // on a phone's whole farm a plus is too small to be meant
      if (open && (!f || mode === 'open')) {
        crops(open.id);
        return;
      }
      if (mode === 'find' || mode === 'crops') {
        back();
        return;
      }
      if (f) {
        const b = view.nearest(at, all.filter(x => f.show.has(x.id) || f.lit.has(x.id)), boxOf, mode === 'open' ? 30 : 14);
        if (b) openGarden(gardenOf(b.id), p);
        else if (mode !== 'open') back();
        return;
      }
      if (face) {
        shut();
        return;
      }
      const b = view.s > NEAR && view.near() ? view.nearest(at, all, boxOf, 3) : null, g = b ? null : view.nearest(at, lay().gardens, x => x.sheet, 36);
      if (b) pressBed(b.id, null, true);
      else if (g) openGarden(g.tens ? gardenOf(view.nearest(at, g.beds, boxOf, Infinity).id) : g, p);
    }
    /** near: pressed on the farm itself, where its card comes without its garden being opened. */
    function pressBed(id, at, near) {
      const g = garden.now && garden.now.garden;
      if (g && g.kind === 'crates') {
        select({ type: 'bed', id: say().crateBedOf(id), crate: id });
        return;
      }
      let day = view.day;
      if (at != null) {   // on the year's scale the crop under the hand is meant, on the day in hand while it stands then
        const step = say().stepsOf(id).find(s => s.from <= at && at <= s.to);
        if (step && !(step.from <= day && day <= step.to)) day = step.from;
      }
      const here = say().cropsOn(id, day), on = day === view.day ? undefined : day;   // a day of its own only for a crop of another day
      if (!here.length && say().isOpen(id, day)) {   // open ground asks what goes in
        if (on) page.day(day);
        crops(id);
        return;
      }
      select(here.length === 1 ? { type: 'planting', id: here[0].id, day: on, near } : { type: 'bed', id, day: on, near });
    }
    /** The planner's pick, made here: it needs no other day and no other garden. */
    function select(sel) {
      fromPage = true;
      page.pick();
      App.select(sel);
      fromPage = false;
    }

    // ── what is picked, wherever it was picked ──
    /** The bed a pick is about: { bed, planting }. */
    function about(sel) {
      const p = sel.type === 'planting' ? App.state.engine.planting(sel.id) : null;
      return { planting: p, bed: p ? p.bedId : sel.type === 'bed' ? sel.id : sel.type === 'opening' ? sel.bedId : '' };
    }
    /** What opens at a press on a bed: its garden, or its ten in a big field. */
    const gardenOf = bed => {
      const b = lay().bed(bed);
      return b ? b.opens : lay().gardens.find(g => g.holds && g.holds.some(x => x.id === bed)) || null;
    };
    /** stay: the plan was drawn again under the same pick, so the day and the garden stay as they are. */
    function follow(stay) {
      const sel = App.state.sel;
      if (muted) return;
      if (!page.stands()) {
        asked = { sel: true };
        return;
      }
      if (!sel) {
        shut(true);
        return;
      }
      const { planting: p, bed } = about(sel), g = gardenOf(bed), inside = fromPage || stay;
      if (sel.type === 'planting' ? !p : bed && !App.state.engine.bedOf(bed)) {   // it is not in the plan: there is nothing to show
        sowing = '';
        shut(true);
        return;
      }
      if (p && g && !inside) {
        const day = say().dayFor(p, view.day);
        if (day != null && day !== view.day) page.day(day);
      }
      if (g && !sel.near && !(stay && !garden.now) && !(garden.now && garden.now.garden.id === g.id)) {
        if (!inside && mode) back();
        garden.open(g, {});
      }
      const same = face && face.kind === 'details' && ((p && face.planting === p.id) || (bed && face.bed === bed)), day = sel.day ?? view.day;
      const crate = g && g.kind === 'crates' ? sel.crate || (p && `c${p.cropId}`) || null : null, card = crate ? say().crateCard(crate, view.day) : g && g.kind !== 'crates' && ['planting', 'bed'].includes(sel.type) ? say().card(bed, day, p && p.id) : null;
      // a planting that is not in the card of that day (another year's, one that has failed) has only its details
      const known = card && (!p || card.planting === p.id || (card.several && card.several.some(x => x.id === p.id)));
      const next = { kind: known ? (crate ? 'crate' : 'bed') : 'details', bed: crate || (g ? bed : null), planting: p ? p.id : null, day: sel.day ?? null, crate, back: known, near: !!sel.near };
      if (sowing === 'details' || (known && same) || (root.LRFCard && root.LRFCard.walking())) next.kind = 'details';
      sowing = '';
      show(next, card);
    }
    function show(next, card) {
      face = { ...next, sel: App.state.sel };
      if (mode === 'find' || mode === 'garden') setMode('');
      if (face.kind === 'details') showDetails();
      else {
        showBed(card);
        if (root.LRFCard) root.LRFCard.redraw();
      }
      if (garden.now) pickFace();
      else if (face.near) page.mark(face.bed);
      if (keyboard) drawer.el.focus({ preventScroll: true });
    }
    /** A bed's card, or Adjust in its place while the grower sets its drip lines. */
    function showBed(card) {
      const adjust = drip.adjust(card), name = `${card.name}, ${card.sub}`;
      if (adjust) drawer.show(`drip ${face.bed}`, adjust, { name: `Drip lines, ${name}` });
      else drawer.show(`${face.kind} ${face.bed}`, Cards.bed(card, { ...keysOf(), drip: drip.part(card) }), { name });
    }
    /** The bed of the card is marked in its garden, and its drip lines lie over its rows there as the card has them. */
    function pickFace() {
      garden.pick(face.bed, Cards.WIDE);
      const card = face.kind === 'bed' && cardNow();
      garden.drip(face.bed, card ? drip.lines(card) : null);
    }
    function cardAgain() {
      const card = face && face.kind === 'bed' && cardNow();
      if (!card) return;
      showBed(card);
      if (garden.now) pickFace();
    }
    const drip = Drip.create({ close: () => shut(), moved: () => face && garden.now && pickFace(), again: cardAgain });
    /** What a bed's card can do. One planting can be moved from it; of several, the one the grower opens. */
    const keysOf = () => ({ close: () => shut(), details, move: face.crate ? null : id => mover.start(App.state.engine.planting(id)) });
    function cardNow() {
      return face.crate ? say().crateCard(face.crate, view.day) : face.bed ? say().card(face.bed, face.day ?? view.day, face.planting) : null;
    }
    /** Today's crop card, with a way back to the bed's card where there is one. */
    function showDetails() {
      const card = face.back ? cardNow() : null, key = `details ${face.planting || face.bed}`, wayBack = card ? Parts.key(card.name, () => {
        show({ ...face, kind: face.crate ? 'crate' : 'bed' }, cardNow() || card);
      }, { icon: 'left' }) : null;
      if (drawer.key === key && host.isConnected) {   // the same card, drawn again by js/card.js where it stands: the grower keeps the place in it
        const was = host.previousElementSibling, said = b => (b ? b.textContent : '');
        if (said(was) === said(wayBack)) return;
        if (was) was.remove();
        if (wayBack) host.before(wayBack);
        return;
      }
      host.replaceChildren();
      drawer.show(key, [wayBack, host], { whole: true, name: 'All details' });
      if (root.LRFCard) root.LRFCard.redraw();
    }
    /** "All details" pressed, on the card's own crop, or on one of several. */
    function details(planting) {
      if (!planting && face.crate) planting = ((cardNow() || {}).several || [{}])[0].id;   // crates of one crop stand among others on their line: its own first sowing
      const sel = App.state.sel, { planting: p } = sel ? about(sel) : {};
      if (planting && !(p && p.id === planting)) {
        sowing = 'details';
        select({ type: 'planting', id: planting, day: face.day ?? undefined, near: face.near });
        return;
      }
      face = { ...face, kind: 'details' };
      showDetails();
    }
    /** The card goes, and its pick with it; what has been picked since, on another page, stays. told: the pick is gone already. */
    function shut(told) {
      const since = !!face && face.sel !== App.state.sel;
      if (face) {
        const { bed } = face, now = garden.now, inside = drawer.el.contains(document.activeElement);
        face = null;
        drip.end();
        drawer.hide();
        garden.pick(null);
        page.mark(null);
        if (inside) {
          const button = now && [...now.beds.children].find(b => b.dataset.bed === bed);
          if (button) button.focus({ preventScroll: true });
          else page.takeFocus();
        }
      }
      if (!told && !since && App.state.sel) App.select(null);
    }

    // ── one step back ──
    function esc() {
      if (tool) {
        if (!tool.esc()) back();
      } else if (face && face.kind === 'details' && face.back && !(root.LRFCard && root.LRFCard.walking())) {
        const card = cardNow();
        if (card) show({ ...face, kind: face.crate ? 'crate' : 'bed' }, card);
        else shut();   // another day since, and nothing stands there on it
      } else if (face && drip.end()) cardAgain();
      else if (face) shut();
      else if (mode === 'garden' && settings.esc()) return true;
      else if (listing()) back();
      else if (garden.now) closeGarden();
      else if (mode) back();
      else if (view.near()) view.fly(view.home());
      else return false;
      return true;
    }
    function closeGarden() {
      const inside = garden.now.el.contains(document.activeElement), button = inside && document.activeElement.dataset.bed;
      garden.close();
      if (!inside) return;
      page.stand(button);
      page.takeFocus();
    }

    return {
      press, take, find, esc, follow, details: () => (face && face.kind === 'details' ? host : null),
      arrange: () => (phone() ? null : mode === 'arrange' ? back() : arranger.start()),   // a folded farm is not where the gardens are kept
      week: () => toggle('week'),
      /** Nothing is brought forward or in the drawer: the season comes up in its place. */
      clears() {
        if (mode && !tool) back();
        shut();
      },
      open: () => toggle('open'),
      settings: setUp, waits: () => settings.waits(),
      beside: () => !settings.waits() && esc(),
      mode: () => mode,
      garden, face: () => face, crops, tool: () => tool,
      /** Another plan: what is in hand and the garden that is open take it in before anything is asked of them, for a bed of theirs may be gone. */
      takes() {
        const kept = !tool || tool.farm();   // no: it is planted, or moved, and the new plan shows it; or what was in hand is gone
        if (!kept) {
          tool.end();
          tool = null;
          mode = '';
        }
        view.setFront(front());
        garden.farm(lay(), say());
        if (!kept) {
          setMode('');
          comeBack();
        }
      },
      /** The same plan on a page of another shape, where a big field has other rows: the garden that is open and the list at the foot follow. */
      laid() {
        view.setFront(front());
        garden.farm(lay(), say());
        if (face && garden.now) pickFace();
        strip();
      },
      farm() {
        strip();
        if (mode === 'find' && finder) fill(finder.input.value);
        if (mode === 'crops') plant.fill();
        if (mode === 'garden') settings.plan();
        const wish = asked;
        asked = null;
        if (wish && wish.garden) this.goGarden(wish.garden);
        else follow(!wish);
        this.run();
      },
      /** What Successions would plant stands forward here too, until it is added or put away there. */
      run() {
        if (!planned()) {
          if (mode === 'run') back();
        } else if (!mode && !garden.now && !face) setMode('run');
      },
      /** A garden by its id in the plan: all towers stand on one card, all crates on one. */
      goGarden(id) {
        if (!page.stands()) {
          asked = { garden: id };
          return;
        }
        const g = lay().rooms.find(x => x.ids.includes(id));
        if (!g) return;
        shut();
        if (mode) back();
        garden.open(g, {});
      },
      reveal(bed) {
        if (App.state.sel && App.state.sel.near) return;   // pressed on the farm itself, from close by: the grower stays there
        const g = page.stands() && gardenOf(bed);
        if (g && !(garden.now && garden.now.garden.id === g.id)) garden.open(g, {});
      },
      over: g => garden.ready(g, 6),
      down: g => garden.ready(g),
      next: by => {
        if (!garden.now) return;
        putAway();
        garden.step(by);
      },
      ahead: by => garden.now && garden.ready(garden.next(by)),
      /** The planner has come to a phone, or left it: the same page, set out the other way. */
      turned() {
        if (mode) back();
        cameFrom = null;
        garden.clear();
        view.away(false);
        own.root.removeAttribute('data-open');
        for (const s of [strip.comes, strip.goes]) s.set(s.v);
        own.root.removeAttribute('data-list');
        own.foot.inert = false;
      },
      whole() {
        shut();
        garden.close();
        view.fly(view.home());
      },
      anew() {
        asked = null;
        sowing = '';
        if (mode) back();
        shut(true);
        garden.close(true);
      },
      /** Another day: the open garden and what comes forward answer again; a card stays while its crop still stands. */
      dayIs() {
        garden.redraw();
        if (view.front || tool) strip();
        if (mode === 'find' && finder) fill(finder.input.value);
        if (mode === 'crops') plant.fill();
        if (!face || face.kind === 'details' || face.day != null) return;
        const card = cardNow();
        if (!card || (face.planting && card.planting !== face.planting && !(card.several || []).some(p => p.id === face.planting))) shut();
        else {
          showBed(card);
          if (garden.now) pickFace();
        }
      },
      asked() {
        if (mode) back();
        garden.redraw(true);
      },
      /** A planting with all its details at once: for what is asked of them from a menu. */
      full(id) {
        sowing = 'details';
        App.select({ type: 'planting', id });
      },
      enter(bed) {
        if (tool) {
          if (tool.near) tool.press(bed);
          return;
        }
        const g = gardenOf(bed), box = view.place(bed);
        openGarden(g, [box[0] + box[2] / 2, box[1] + box[3] / 2]);
        keyboard = true;
        pressBed(bed, null);
      },
      /** What a door picked has the keyboard: now, or as soon as its card stands. */
      keys() {
        keyboard = true;
        if (face) drawer.el.focus({ preventScroll: true });
      },
      plays() {
        if (tool || ['crop', 'find', 'crops'].includes(mode)) back();
        shut();
      },
      resize() {
        if (garden.now) garden.again();
        else garden.clear();
        if (face && garden.now) pickFace();
        if (tool && tool.rest) tool.rest();
      },
      redraw() {
        garden.specs.clear();
        view.refresh();
        garden.redraw();
      }
    };
  }
  root.LRFMapActs = { create };
})(window);
