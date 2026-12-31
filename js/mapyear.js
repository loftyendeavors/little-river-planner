/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* The Map through the year (#1750): one more of the Map's questions, and the one that moves the day. Every bed takes color as it is planted, turns
 * yellow-green while it is picked, and empties as it is cleared. At the foot stand the day, four keys that count the beds, the year's hill of planted
 * beds with its slide, and what comes next. How it is painted is js/mapyeardraw.js.
 *
 * What stands in a bed is the engine's word and nothing is worked out twice: a planting stands from occupancyFrom to shownThrough, is picked in its
 * pickWindows and lies on its footprint. Towers and crates take color but are not counted among the beds.
 *
 *   LRFMapYear.is(ask)                  is it this question?
 *   LRFMapYear.create({ own, view, go, slides, slid, play, today })      once, by the Map's page. go(day): another day; slides(exact), slid(): the hand on the hill
 *   LRFMapYear.stands(on)               it has the farm of a computer: its foot is up, and its beds lie over the Map's pictures
 *   LRFMapYear.shows()                  does it?
 *   LRFMapYear.phone(farm)              the same on a phone, in place of the tiles and the list (js/mapfarm.js); false: no more
 *   LRFMapYear.dayIs(day), .mark(exact), .plays(on)     another day, the hand of the hill, it runs by itself or stands
 *   LRFMapYear.name(garden, day), .pointed(bed, day), .words(bed, day)   beside a garden's name; the bed under the pointer; the same for who listens
 *   LRFMapYear.press(at), .choose(bed)  a press on the farm: a bed's own year takes the hill's place
 *   LRFMapYear.esc(), .leave()          one step back; nothing is pressed any more
 *   LRFMapYear.sample(canvas, beds, day, wide, tall)    its beds in the menu of questions
 *   LRFMapYear.on(day)                  { pick, grow, soon, empty, beds }: how many beds, and which, on a day
 */
(function (root) {
  'use strict';
  const UI = root.LRFUI, Parts = root.LRFParts, App = root.LRFApp, E = root.LRFEngine, Draw = root.LRFMapDraw, Paint = root.LRFMapYearDraw, { h, s } = UI, { clamp, still, later } = root.LRFSpring;
  const SOON = 14;             // days ahead that count as planting soon
  const GLIDE = 240;           // milliseconds for a bed to take or lose its color
  const FAST = 14;             // days a second while the year plays
  const FOOT = 196, STRIP = 68;   // pixels at the foot of a computer's Map: the year's, and the Map's own
  const NEAREST = 12;          // pixels: a press this far off a bed still means it
  const LINES = 3, PHONE = 12; // lines of the list
  const TILE = { high: 58, side: 16, gap: 8, columns: 3 };
  const KEYS = [['pick', 'Picking'], ['grow', 'Growing'], ['soon', 'Plant Soon'], ['empty', 'Empty']];
  const HEADS = { soon: 'Next To Plant', pick: 'Being Picked', grow: 'Growing', empty: 'Empty The Longest' };
  const NONE = { soon: 'Nothing goes in for two weeks.', pick: 'Nothing is being picked.', grow: 'Nothing is growing.', empty: 'Every bed is planted.' };
  const is = ask => ask === 'year';
  const uniq = a => [...new Set(a)];
  let page = null, year = null, parts = null, film = null, hill = null;
  let day = 0, playing = false, turn = 0, then = 0, told = '', wide = 0;
  /** state: which list; only: its beds alone are lit; pressed: a line of the list; chosen: the bed whose year is shown; open: on a phone, the garden that lists its beds. */
  const at = { state: 'soon', only: false, pressed: '', chosen: '', open: '' };
  let front = null;            // the beds in color, null: all

  // ── the plan, read once ──
  /** Crops that share a tower or a kind of crate at the same time lie side by side in it: each has a share of its length. */
  function shared(plants) {
    const ends = [];
    for (const p of plants) {
      let i = ends.findIndex(e => e < p.s);
      if (i < 0) i = ends.length;
      ends[i] = p.e;
      p.lane = i;
    }
    for (const p of plants) {
      const alone = !plants.some(o => o !== p && o.s <= p.e && p.s <= o.e);
      [p.a, p.z] = alone ? [0, 1] : [p.lane / ends.length, (p.lane + 1) / ends.length];
    }
    return plants;
  }
  function plantsOf(say, eng, b) {
    const cap = eng.capOf(b.bed), fromHead = b.level ? !b.flip : b.flip, out = [];
    for (const p of eng.plantingsIn(b.id)) {
      const r = eng.calc(p);
      if (!r || eng.neverInGround(p, r) || (p.established === true && r.planned.getFullYear() > App.planYear())) continue;
      const through = eng.shownThrough(p, r), s = say.dayOf(eng.occupancyFrom(p, r)), e = through === Infinity ? say.days : say.dayOf(through), place = eng.footprint(p, r);
      if (e < 0 || s >= say.days || e < s) continue;
      const picks = (eng.isCoverCrop(r.c) ? [] : eng.pickWindows(p, r)).map(w => w.map(say.dayOf)), a = place && cap ? clamp(place.a0 / cap) : 0, z = place && cap ? clamp(place.a1 / cap) : 1;
      const x = { id: p.id, crop: say.planting(p, r).crop, s, e, picks, stand: eng.standKey(p), a: fromHead ? a : 1 - z, z: fromHead ? z : 1 - a, x0: place ? place.x0 : 0, x1: place ? place.x1 : 1, laid: !!place, v: 0, out: false, back: !fromHead };
      // a stand that lives on is kept as one record a season, and is one planting all the same
      const same = x.stand && out.find(o => o.stand === x.stand && o.s <= x.e + 1 && x.s <= o.e + 1);
      if (same) Object.assign(same, { s: Math.min(same.s, x.s), e: Math.max(same.e, x.e), picks: [...same.picks, ...x.picks] });
      else out.push(x);
    }
    out.sort((x, y) => x.s - y.s);
    return dated(out.some(x => !x.laid) ? shared(out) : out);
  }
  const dated = plants => {
    for (const p of plants) Object.assign(p, p.picks.length ? { p0: Math.min(...p.picks.map(w => w[0])), p1: Math.max(...p.picks.map(w => w[1])) } : { p0: null, p1: null });
    return plants;
  };
  /** What a bed is on a day: picking, growing or empty; when the next crop goes in; whether that is within two weeks. */
  function read(b, d) {
    const now = b.plants.filter(p => p.s <= d && d <= p.e), next = b.plants.find(p => p.s > d) || null;
    return { now, next, is: now.some(p => Paint.picked(p, d)) ? 'pick' : now.length ? 'grow' : 'empty', soon: !!next && next.s - d <= SOON };
  }
  function reckon(say, lay) {
    const eng = App.state.engine, DAYS = say.days, made = (id, g, more) => ({ id, g, level: false, soon: 0, bare: 0, dim: 0, chosen: false, ...more });
    const gardens = lay.gardens.map(g => {
      const G = { id: g.id, g, lit: 0, crates: [] };
      if (g.kind === 'crates') {
        G.crates = say.crates().map(c => {
          const plants = c.plantings.map(x => ({ crop: c.crop, s: x.from, e: Math.min(x.through, DAYS), n: x.n, picks: x.first < Infinity ? [[x.first, x.last]] : [], x0: 0, x1: 1, v: 0, out: false, back: false })).filter(x => x.e >= 0 && x.s < DAYS).sort((a, b) => a.s - b.s);
          return made(`c${c.cropId}`, G, { name: c.crop, n: c.n, plants: dated(shared(plants)), has: 0, ripe: 0 });
        });
        G.beds = G.crates;
      } else G.beds = Parts.onPhone() ? inOrder(g).map(b => bedOf(b)) : g.beds.map(b => bedOf(b));
      function bedOf(b) {
        return made(b.id, G, { b, level: b.level, plants: plantsOf(say, eng, b), number: b.number || '', name: b.number ? UI.bedSaid(`${g.name} · ${b.number}`) : b.called || g.name });
      }
      return G;
    });
    const beds = gardens.filter(G => G.g.kind === 'beds').flatMap(G => G.beds), others = gardens.filter(G => G.g.kind !== 'beds').flatMap(G => G.beds), byId = new Map(gardens.flatMap(G => G.beds).map(b => [b.id, b]));
    const count = Array.from({ length: DAYS }, () => ({ pick: 0, grow: 0, soon: 0, empty: 0 }));
    for (const b of beds) for (let d = 0; d < DAYS; d++) {
      const r = read(b, d);
      count[d][r.is]++;
      if (r.soon) count[d].soon++;
    }
    const full = count.map(n => n.pick + n.grow), most = Math.max(1, ...full), dates = root.LRFFarmDates.read(eng), frost = key => {
      const on = dates.dates[key] && E.monthDayDate(dates.year, dates.dates[key]);
      return E.validDate(on) ? say.dayOf(on) : null;
    };
    return { say, lay, DAYS, gardens, beds, others, byId, count, full, most, peak: full.indexOf(most), last: frost('frostLast'), first: frost('frostFirst'), states: new Map(), day: -1 };
  }
  const inOrder = g => g.beds.slice().sort((a, b) => (a.number && b.number ? parseFloat(a.number) - parseFloat(b.number) : 0) || a.q[0] - b.q[0] || a.q[1] - b.q[1]);
  /** The plan as the page has it now. Another plan, or another arrangement: every bed stands at once as its day says. */
  function plan() {
    const say = root.LRFMapPage.say(), lay = root.LRFMapPage.lay(), phone = Parts.onPhone();
    if (year && year.say === say && year.lay === lay && year.phone === phone) return year;
    year = Object.assign(reckon(say, lay), { phone });
    if (!year.byId.has(at.chosen)) at.chosen = '';
    if (!year.gardens.some(G => G.id === at.open)) at.open = '';
    told = '';
    hill = null;
    return year;
  }
  /** A day as it is said. Garlic set in October is picked in the next year, which the slide does not reach: its month and year are said. */
  const said = d => {
    const { say, DAYS } = year;
    if (d < DAYS) return say.said(say.dateOf[Math.max(0, d)]);
    const on = new Date(App.planYear(), 0, 1 + d);
    return `${UI.MONTHS[on.getMonth()]} ${on.getFullYear()}`;
  };
  function statesOf(d) {
    if (year.day === d) return year.states;
    year.day = d;
    for (const G of year.gardens) for (const b of G.beds) year.states.set(b, read(b, d));
    return year.states;
  }
  const stateOf = b => statesOf(day).get(b);

  // ── the film: every mark moves toward what the day says ──
  /** ms: how much time has passed. True while something still moves. */
  function settle(ms) {
    let moving = false;
    const step = still() ? 1 : ms / GLIDE, states = statesOf(day), bare = at.only && at.state === 'empty', to = (v, t, size = 1) => {
      const n = v < t ? Math.min(t, v + step * size) : Math.max(t, v - step * size);
      if (n !== t) moving = true;
      return n;
    };
    for (const G of year.gardens) {
      let any = false;
      for (const b of G.beds) {
        const counted = G.g.kind === 'beds', r = states.get(b);
        for (const p of b.plants) {
          const on = p.s <= day && day <= p.e;
          if (!on && p.v === 1) p.out = day > p.e;
          if (on) p.out = false;
          p.v = to(p.v, on ? 1 : 0);
          any = any || on;
        }
        if (G.crates.length) {
          b.has = to(b.has, Math.min(b.n, r.now.reduce((n, p) => n + p.n, 0)), b.n);
          b.ripe = to(b.ripe, Math.min(b.n, r.now.filter(p => Paint.picked(p, day)).reduce((n, p) => n + p.n, 0)), b.n);
        }
        b.soon = to(b.soon, r.soon && counted && !bare ? 1 : 0);
        b.bare = to(b.bare, bare && front && front.has(b) && r.is === 'empty' ? 1 : 0);
        b.dim = to(b.dim, front && !front.has(b) ? 1 : 0);
        b.chosen = b.id === at.chosen;
      }
      G.lit = to(G.lit, any ? 1 : 0);
    }
    return moving;
  }
  function frame(now) {
    turn = 0;
    if (!film || !year) return;
    const more = settle(Math.min(60, now - then || 16));
    then = now;
    draw();
    if (more) turn = root.requestAnimationFrame(frame);
  }
  function wake() {
    if (turn || !film) return;
    then = root.performance.now();
    turn = root.requestAnimationFrame(frame);
  }
  /** Every bed at once as the day says. */
  function still1() {
    settle(1e6);
    settle(1e6);
    draw();
  }
  function sized(canvas, w, tall, dpr) {
    const W = Math.round(w * dpr), H = Math.round(tall * dpr);
    if (canvas.width !== W || canvas.height !== H) Object.assign(canvas, { width: W, height: H });
    const g = canvas.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, W, H);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    return g;
  }
  const draw = () => (!film || !year ? null : film.farm ? drawPhone() : drawFarm());

  // ── a computer's farm: the beds lie over the Map's own pictures, which are out of sight meanwhile ──
  const ROOF = 46;   // pixels round a garden that its roof, its light and its shadow need
  /** A garden's ground, kept as a picture for the scale the camera is going to: a house is a hundred strokes, and there is one a frame while the camera flies. */
  function groundOf(G, lit) {
    const { view } = page, S = view.mode && G.ground ? G.ground.S : view.s, key = `${S.toFixed(5)}|${view.dpr}|${G.g.sheet}`;
    if (!G.ground || G.ground.key !== key) G.ground = { key, S };
    const kept = G.ground;
    if (!kept[lit]) {
      const q = G.g.sheet, c = document.createElement('canvas'), w = q[2] * S + 2 * ROOF, tall = q[3] * S + 2 * ROOF;
      const g = sized(c, w, tall, view.dpr);
      g.translate(ROOF, ROOF);
      Paint.farmed(g, G.g, [0, 0, q[2] * S, q[3] * S], S, lit);
      kept[lit] = { c, w, tall };
    }
    return { ...kept[lit], S };
  }
  /** Where the crates' lines lie on their ground at this scale. */
  function cratesOf(G) {
    const { view } = page, s1 = view.mode && G.boxes ? G.boxes.S : view.s;
    if (!G.boxes || G.boxes.S !== s1 || G.boxes.at !== String(G.g.sheet)) {
      const card = view.screen(G.g.sheet), all = view.placesOf(G.g);
      G.boxes = { S: view.s, at: String(G.g.sheet), all: new Map([...all].map(([id, q]) => [id, [q[0] - card[0], q[1] - card[1], q[2], q[3]]])) };
    }
    const k = view.s / G.boxes.S, card = view.screen(G.g.sheet);
    return id => (G.boxes.all.get(id) || [0, 0, 0, 0]).map((v, i) => v * k + (card[i] || 0) * (i < 2 ? 1 : 0));
  }
  function drawFarm() {
    const { view } = page, g = sized(film.canvas, view.w, view.h, view.dpr), D = view.dpr, whole = v => (view.mode ? v : Math.round(v * D) / D);
    for (const G of year.gardens) {
      const [x, y, w, tall] = view.screen(G.g.sheet);
      if (x > view.w + ROOF || y > view.h + ROOF || x + w < -ROOF || y + tall < -ROOF) continue;
      for (const [lit, much] of [[0, 1 - G.lit], [1, G.lit]]) if (much > 0) {
        const pic = groundOf(G, lit), k = view.s / pic.S;
        g.globalAlpha = much;
        g.drawImage(pic.c, whole(x - ROOF * k), whole(y - ROOF * k), pic.w * k, pic.tall * k);
      }
      g.globalAlpha = 1;
      if (G.crates.length) {
        const boxOf = cratesOf(G);
        Paint.crates(g, G.crates.map(c => {
          const now = stateOf(c).now;
          return { box: boxOf(c.id), name: [c.name], n: c.n, grow: c.has, pick: c.ripe, dim: c.dim, tone: Paint.young(now.length ? Math.max(...now.map(p => Paint.share(p, day))) : 0) };
        }), G.lit);
      } else for (const b of G.beds) Paint.bed(g, b, view.place(b.id), day, G.lit, { round: G.g.kind === 'towers' });
    }
  }

  // ── words ──
  const cropsOf = list => uniq(list.map(p => p.crop)).join(', ');
  const lastPick = (list, d) => Math.max(...list.filter(p => Paint.picked(p, d)).map(p => p.p1));
  function what(b) {
    const r = stateOf(b);
    if (!r.now.length) return r.next ? `empty until ${said(r.next.s)}, then ${r.next.crop.toLowerCase()}` : 'empty, nothing more planned';
    const end = Math.max(...r.now.map(p => p.e));
    return [r.is === 'pick' ? 'picking' : '', end < year.DAYS - 1 ? `out ${said(end + 1)}` : 'stays the year'].filter(Boolean).join(', ');
  }
  /** Under the pointer: { number, name, rest, label } as js/mapsay.js gives it. */
  function pointed(id, d) {
    plan();
    const b = year.byId.get(id);
    if (!b) return null;
    if (d !== day) dayIs(d);
    const { now } = stateOf(b), rest = what(b);
    return { number: b.number, name: b.name, rest, label: [b.name, now.length ? `${cropsOf(now)}, ${rest}` : rest] };
  }
  const words = (id, d) => (pointed(id, d) ? pointed(id, d).label.join(': ') : '');
  /** Beside a garden's name: what goes in next, or while the empty beds are lit how many it has. Nothing while the year plays: it would flicker. */
  function name(g, d) {
    if (playing || g.kind !== 'beds' || !root.LRFMapPage.say()) return [];
    plan();
    const G = year.gardens.find(x => x.id === g.id);
    if (!G) return [];
    const R = G.beds.map(b => read(b, d));
    if (at.only && at.state === 'empty') {
      const n = R.filter(r => r.is === 'empty').length;
      return n ? [`${n} Empty`] : [];
    }
    const next = R.filter(r => r.soon).sort((a, b) => a.next.s - b.next.s)[0];
    return next ? [`${next.next.crop} ${said(next.next.s)}`, said(next.next.s)] : [];
  }

  // ── the list ──
  /** Beds as they are said: 1–4, 7. */
  function listed(beds) {
    const out = [];
    for (const b of beds) {
      const n = /^\d+$/.test(b.number) ? +b.number : NaN, last = out.at(-1);
      if (last && n === last[1] + 1) last[1] = n;
      else out.push([Number.isNaN(n) ? b.number || b.name : n, n]);
    }
    return out.map(([a, b]) => (typeof a !== 'number' || a === b ? `${a}` : `${a}–${b}`)).join(', ');
  }
  /** A bed or beds with their garden's name: as much of the name as the room holds, and always the number. */
  const within = (g, no, room, weight = 400) => {
    const says = year.lay.says(g).map(name => `${name} ${no}`.trim());
    return says.find(t => Draw.width(t, 15, weight) <= room) || says.at(-1);
  };
  const placeOf = (r, room) => {
    const beds = r.beds.slice().sort((a, b) => (parseFloat(a.number) || 0) - (parseFloat(b.number) || 0)), garden = beds[0].g.g, { name } = garden, no = listed(beds);
    if (r.empty) return beds.some(b => b.number) ? `${beds.length > 1 ? 'Beds' : 'Bed'} ${no}` : no === name ? '' : no;
    return no.startsWith(name) ? no : within(garden, no, room);
  };
  function rows() {
    const all = new Map(), put = (key, b, r) => {
      if (!all.has(key)) all.set(key, { key, ...r, beds: [] });
      all.get(key).beds.push(b);
    };
    for (const b of year.beds) {
      const r = stateOf(b), g = b.g.id;
      if (at.state === 'soon' && r.soon) for (const crop of uniq(b.plants.filter(p => p.s === r.next.s).map(p => p.crop))) put(`${crop}|${g}|${r.next.s}`, b, { title: crop, at: r.next.s, when: said(r.next.s) });
      if (at.state === 'empty' && r.is === 'empty') put(`${g}|${r.next ? r.next.s : ''}`, b, { empty: true, title: b.g.g.name, at: r.next ? -r.next.s : -Infinity, when: r.next ? `until ${said(r.next.s)}` : 'nothing planned' });
      if (at.state === 'pick' && r.is === 'pick') for (const crop of uniq(r.now.filter(p => Paint.picked(p, day)).map(p => p.crop))) {
        const to = lastPick(r.now.filter(p => p.crop === crop), day);
        put(`${crop}|${g}|${to}`, b, { title: crop, at: to, when: `to ${said(to)}` });
      }
      if (at.state === 'grow' && r.is === 'grow') {
        const p = r.now.filter(p => p.p0 > day).sort((x, y) => x.p0 - y.p0)[0] || r.now[0], picks = p.p0 > day;
        put(`${p.crop}|${g}|${picks ? p.p0 : p.e}`, b, { title: p.crop, at: picks ? p.p0 : p.e, when: picks ? `pick ${said(p.p0)}` : p.e < year.DAYS - 1 ? `out ${said(p.e + 1)}` : 'stays' });
      }
    }
    return [...all.values()].sort((a, b) => a.at - b.at || b.beds.length - a.beds.length);
  }
  /** On a phone: the beds of the garden pressed, each with what is in it and its next date. */
  function inside(G) {
    if (G.g.kind !== 'beds') return [];
    return G.beds.map(b => {
      const r = stateOf(b), first = Math.min(...r.now.filter(p => p.p0 > day).map(p => p.p0)), end = r.now.length && Math.max(...r.now.map(p => p.e));
      const when = r.is === 'pick' ? `picking to ${said(lastPick(r.now, day))}` : r.now.length ? (first < Infinity ? `pick ${said(first)}` : end < year.DAYS - 1 ? `out ${said(end + 1)}` : 'stays') : r.next ? `${r.next.crop} ${said(r.next.s)}` : 'nothing planned';
      return h('li', h('div', h('b', r.now.length ? cropsOf(r.now) : 'Empty'), h('span', b.number ? `Bed ${b.number}` : b.name), h('time', when)));
    });
  }
  function list() {
    const G = at.open && year.gardens.find(x => x.id === at.open);
    if (G) {
      const lines = inside(G);
      told = '';
      parts.title.textContent = G.g.name;
      parts.lines.replaceChildren(...lines);
      parts.none.textContent = lines.length ? '' : 'Its days are on the Map of today.';
      return;
    }
    const all = rows(), shown = all.slice(0, Parts.onPhone() ? PHONE : LINES), sign = JSON.stringify([at.state, at.pressed, shown.map(r => [r.key, r.beds.length])]);
    if (sign === told) return;
    told = sign;
    const small = Parts.onPhone(), room = r => parts.lines.clientWidth - 16 - Draw.width(r.when, 15, 400) - 8 - (small ? 0 : Math.min(Draw.width(r.title, 15, 600), parts.lines.clientWidth * 0.6) + 8);
    const titled = r => within(r.beds[0].g.g, '', parts.lines.clientWidth - 32 - Draw.width(r.when, 15, 400) - (small ? 0 : Draw.width(placeOf(r, 999), 15, 400) + 8), 600);
    const held = parts.lines.contains(document.activeElement) && document.activeElement.dataset.line;
    parts.title.textContent = HEADS[at.state];
    parts.lines.replaceChildren(...shown.map(r => h('li', h('button', { type: 'button', 'aria-pressed': String(at.pressed === r.key), dataset: { line: r.key }, onclick: () => {
      at.pressed = at.pressed === r.key ? '' : r.key;
      changed();
    } }, h('b', r.empty ? titled(r) : r.title), h('span', placeOf(r, room(r))), h('time', r.when)))));
    parts.none.textContent = all.length ? '' : NONE[at.state];
    if (held) parts.lines.querySelector(`[data-line="${CSS.escape(held)}"]`)?.focus({ preventScroll: true });
  }
  /** Which beds stand in color: those of a line, of the garden pressed, or all of the key pressed. */
  function choose() {
    if (at.pressed) {
      const r = rows().find(x => x.key === at.pressed);
      if (r) {
        front = new Set(r.beds);
        return;
      }
      at.pressed = '';
    }
    const G = at.open && year.gardens.find(x => x.id === at.open);
    front = G ? new Set(G.beds) : at.only ? new Set(year.beds.filter(b => (at.state === 'soon' ? stateOf(b).soon : stateOf(b).is === at.state))) : null;
  }
  /** Something was pressed: the beds, the words beside the gardens and the list follow. */
  function changed() {
    choose();
    for (const [key] of KEYS) parts.keys[key].setAttribute('aria-pressed', String(at.only && at.state === key));
    list();
    if (film && !film.farm) page.view.refresh();
    wake();
  }
  function press(key) {
    const same = at.only && at.state === key;
    Object.assign(at, { open: '', pressed: '', only: !same, state: same ? 'soon' : key });
    changed();
  }

  // ── the hill, or one bed's year in its place ──
  const X = d => d / (year.DAYS - 1) * 1000;
  /** Eleven days' mean: a hill, not a staircase. */
  const soft = f => f.map((_, d) => {
    const near = f.slice(Math.max(0, d - 5), d + 6);
    return near.reduce((a, b) => a + b, 0) / near.length;
  });
  function area(f) {
    let line = '';
    for (let d = 0; d < year.DAYS; d += 2) line += `L${X(d).toFixed(1)} ${(100 - f[d] / year.most * 74).toFixed(1)}`;
    return `M0 100${line}L1000 100Z`;
  }
  const shade = (id, a, b) => s('linearGradient', { id, x1: 0, y1: 0, x2: 0, y2: 1 }, s('stop', { offset: 0, 'stop-color': a }), s('stop', { offset: 1, 'stop-color': b }));
  const from = d => ({ left: `${(X(d) / 10).toFixed(2)}%` });
  function drawHill() {
    const b = at.chosen && year.byId.get(at.chosen), sign = `${at.chosen}|${parts.hill.clientWidth}`, { last, first } = year, w = parts.hill.clientWidth;
    if (hill === sign) return;
    hill = sign;
    wide = w;
    parts.chosen.hidden = !b;
    if (b) parts.chosen.firstChild.textContent = b.number ? within(b.g.g, b.number, Math.min(180, w - 60 - KEYS.reduce((n, [k]) => n + parts.keys[k].offsetWidth + 4, 0)), 600) : b.name;
    parts.hill.toggleAttribute('data-one', !!b);
    const cold = [last != null && last > 0 ? [0, last] : null, first != null && first < year.DAYS ? [first, year.DAYS - 1] : null].filter(Boolean);
    const picture = s('svg', { viewBox: '0 0 1000 100', preserveAspectRatio: 'none', 'aria-hidden': 'true' }, s('defs', shade('np-year-green', '#5fae62', '#1d6a45'), shade('np-year-pick', '#cfe04a', '#93b83a')),
      s('rect.np-year-warm', { width: 1000, height: 100 }), ...cold.map(([a, z]) => s('rect.np-year-frost', { x: X(a), width: X(z) - X(a), height: 100 })),
      ...(b ? [] : [s('path', { d: area(soft(year.full)), fill: 'url(#np-year-green)' }), s('path', { d: area(soft(year.count.map(n => n.pick))), fill: 'url(#np-year-pick)' })]));
    const months = UI.MONTHS.map((m, i) => h('u', { style: from(year.say.dayOf(new Date(App.planYear(), i, 1))) }, m));
    const note = b ? oneYear(b, w) : [...cold.map(([a], i) => h('em', { style: a ? { right: '8px' } : { left: '8px' }, dataset: { frost: i } }, 'Frost')), parts.top = h('em.np-year-top', { style: from(clamp(year.peak, year.DAYS * 0.1, year.DAYS * 0.9)) }, `${year.most} ${year.most === 1 ? 'Bed' : 'Beds'}`)];
    if (b) parts.top = null;
    parts.hill.replaceChildren(picture, ...months, ...note, parts.hand);
    hush();
  }
  /** One bed's crops through the year. Crops that share it at once are one bar with their names over it; an empty stretch says how long it is. */
  function oneYear(b, w) {
    const runs = [], px = d => d / (year.DAYS - 1) * w;
    for (const p of b.plants) {
      const s0 = Math.max(0, p.s), e = Math.min(p.e, year.DAYS - 1), r = runs.at(-1);
      if (r && s0 <= r.e) Object.assign(r, { e: Math.max(r.e, e), p0: Math.min(r.p0, p.p0 ?? Infinity), crops: uniq([...r.crops, p.crop]) });
      else runs.push({ s: s0, e, p0: p.p0 ?? Infinity, crops: [p.crop] });
    }
    if (!runs.length) return [h('em.np-year-nothing', 'Nothing planned this year')];
    return runs.flatMap((r, i) => {
      const next = runs[i + 1], room = px(next ? next.s : year.DAYS) - px(r.s) - 6, cut = clamp((r.p0 - r.s) / (r.e + 1 - r.s)) * 100, gap = next ? next.s - r.e - 1 : 0;
      return [h('i.np-year-bar', { style: { ...from(r.s), width: `${((X(r.e + 1) - X(r.s)) / 10).toFixed(2)}%`, '--cut': `${cut.toFixed(1)}%` } }), h('em.np-year-crop', { style: { ...from(r.s), maxWidth: `${Math.max(0, room)}px` } }, r.crops.join(', ')),
        px(gap) > 64 ? h('em.np-year-gap', { style: { ...from(r.e + 1), width: `${(X(gap) / 10).toFixed(2)}%` } }, `${gap} days`) : null].filter(Boolean);
    });
  }
  /** The hill's own figure gives way to the hand that stands over it. */
  const hush = () => {
    if (parts.top) parts.top.hidden = Math.abs(day - year.peak) < 20;
  };
  function mark(exact) {
    if (parts && year && wide) parts.hand.style.transform = `translateX(${(exact / (year.DAYS - 1) * wide).toFixed(1)}px)`;
  }

  // ── its parts, made once and used on both screens ──
  function make() {
    const key = (icon, label, act) => Parts.key('', act, { icon, look: 'white', label });
    const play = Parts.key('', () => page.play(), { icon: 'play', look: 'go', label: 'Play the year' }), date = h('strong'), count = h('p', { role: 'status' }), title = h('h2'), lines = h('ul'), none = h('p'), today = Parts.key('Today', () => page.today(), { look: 'white' });
    play.classList.add('np-year-play');
    const keys = Object.fromEntries(KEYS.map(([k, word]) => [k, h('button', { type: 'button', 'aria-pressed': 'false', dataset: { look: k }, onclick: () => press(k) }, h('i'), h('b', '0'), h('span', word))]));
    const chosen = h('button.np-year-chosen', { type: 'button', hidden: true, 'aria-label': 'Close this bed’s year', onclick: () => pick('') }, h('span'), Parts.icon('close'));
    const hand = h('div.np-year-hand'), slide = h('div.np-year-hill', { role: 'slider', tabindex: 0, 'aria-label': 'Day of the year', 'aria-valuemin': 0 }, hand);
    const el = h('section.np-year', { 'aria-label': 'The Year', dataset: { hook: 'map-year' } },
      h('div.np-year-day', play, h('div', date, count), h('div.np-year-step', key('left', 'A day back', () => page.go(day - 1)), key('right', 'A day on', () => page.go(day + 1)), today)),
      h('div.np-year-mid', h('div.np-year-keys', { role: 'group', 'aria-label': 'Only these beds' }, Object.values(keys), chosen), slide), h('div.np-year-list', title, lines, none));
    hands(slide);
    new root.ResizeObserver(() => {
      if (!year || !parts.hill.clientWidth) return;
      drawHill();
      mark(page.view.exact);
    }).observe(slide);
    return { el, play, date, count, title, lines, none, keys, chosen, hand, hill: slide, today, top: null };
  }
  function hands(el) {
    let on = false;
    const to = e => {
      const r = el.getBoundingClientRect();
      page.slides(clamp((e.clientX - r.left) / r.width) * (year.DAYS - 1));
    }, end = () => {
      if (on) page.slid();
      on = false;
    };
    el.addEventListener('pointerdown', e => {
      on = true;
      el.setPointerCapture(e.pointerId);
      to(e);
    });
    el.addEventListener('pointermove', e => (on ? to(e) : null));
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener('keydown', e => {
      const by = { ArrowLeft: -1, ArrowRight: 1, ArrowDown: -1, ArrowUp: 1, PageDown: -14, PageUp: 14 }[e.key], d = by ? day + by : { Home: 0, End: year.DAYS - 1 }[e.key];
      if (d == null) return;
      e.preventDefault();
      page.go(d);
    });
  }

  // ── the day ──
  function dayIs(d) {
    day = d;
    if (!film) return;
    plan();
    if (front || at.pressed || at.only) choose();
    const n = year.count[d], full = year.full[d], apart = full ? [] : uniq(year.others.filter(b => stateOf(b).now.length).map(b => b.g.g.kind)), words = apart.length ? (apart.length > 1 ? 'Crates and towers only' : `Only ${apart[0]} planted`) : `${full} of ${year.beds.length} beds planted`;
    parts.date.textContent = said(d);
    // crates and towers are not counted as beds, so a green one in March needs a word of its own
    if (parts.count.textContent !== words) parts.count.textContent = words;
    for (const [key] of KEYS) parts.keys[key].children[1].textContent = n[key];
    parts.hill.setAttribute('aria-valuemax', year.DAYS - 1);
    parts.hill.setAttribute('aria-valuenow', d);
    parts.hill.setAttribute('aria-valuetext', `${said(d)}, ${words}`);
    const { last, first } = year, cold = last == null || first == null ? 0 : Math.max(clamp((last + 8 - d) / 16), clamp((d - first + 8) / 16));
    for (const el of [page.own.root, document.querySelector('.np-behind')]) if (el) el.style.setProperty('--np-cold', `${Math.round(cold * 100)}%`);
    if (film.farm) for (const G of year.gardens) film.keys.get(G.id)?.toggleAttribute('data-lit', G.beds.some(b => stateOf(b).now.length));
    if (!playing || d % 7 === 0) list();   // while the year plays the list turns once a week, so it can be read
    hush();
    wake();
  }
  function plays(on) {
    playing = on;
    if (!parts) return;
    parts.play.setAttribute('aria-label', on ? 'Pause the year' : 'Play the year');
    parts.play.replaceChildren(Parts.icon(on ? 'pause' : 'play'));
    if (!film) return;
    if (!on) list();
    if (!film.farm) page.view.refresh();   // the dates beside the gardens wait while it plays
  }
  /** From where it plays, and to where: the last two weeks are left out, for nothing is known of what comes after them. */
  const run = d => {
    const { DAYS } = plan(), first = year.full.findIndex(n => n > 0);
    return { from: d > DAYS - 35 ? Math.max(0, first - 14) : d, to: DAYS - 14, pace: FAST };
  };

  // ── it comes and goes ──
  function pick(id) {
    at.chosen = at.chosen === id ? '' : id;
    drawHill();
    mark(page.view.exact);
    wake();
  }
  function show() {
    Object.assign(film, { say: plan().say, lay: year.lay });   // the plan it was set out for: any word asked may have read a newer one since
    front = null;
    choose();
    for (const [key] of KEYS) parts.keys[key].setAttribute('aria-pressed', String(at.only && at.state === key));
    drawHill();
    dayIs(page.view.day);
    list();
    mark(page.view.exact);
    still1();
  }
  function stands(on) {
    const { view, own } = page, { root: el } = own;
    if (!on) {
      if (!film || film.farm) return;
      const gone = film, near = view.near();
      film = null;
      view.film = null;
      own.year.inert = true;
      el.removeAttribute('data-year');
      view.foot = STRIP;
      if (!near && !view.asleep) view.fly(view.home());
      else view.refresh();
      // the Map's own pictures were made for another day: the year stays over them until they are new
      const wait = () => {
        if (film) return;
        if (!view.asleep && !page.idle()) {
          later(40, wait);
          return;
        }
        view.gds.removeAttribute('data-year');
        const { canvas } = gone;
        if (still() || view.asleep) canvas.remove();
        else canvas.animate([{ opacity: 1 }, { opacity: 0 }], { duration: GLIDE, easing: 'ease-out', fill: 'forwards' }).finished.then(() => canvas.remove(), () => canvas.remove());
      };
      wait();
      return;
    }
    if (!film || film.farm) {
      const near = view.near(), canvas = h('canvas.np-year-farm', { 'aria-hidden': 'true' });
      own.map.querySelectorAll('.np-year-farm').forEach(c => c.remove());
      view.labels.before(canvas);
      film = { canvas };
      view.film = { draw };
      view.gds.setAttribute('data-year', '');
      el.setAttribute('data-year', '');
      if (parts.el.parentNode !== own.year) own.year.append(parts.el);
      own.year.inert = false;
      view.foot = FOOT;
      if (!still()) canvas.animate([{ opacity: 0 }, { opacity: 1 }], { duration: GLIDE, easing: 'ease-out' });
      show();
      if (!near) view.fly(view.home());
      else view.refresh();
      return;
    }
    if (film.say !== root.LRFMapPage.say() || film.lay !== root.LRFMapPage.lay()) show();
  }

  // ── a phone: a tile a garden, painted on one canvas, and under them the same foot ──
  function phone(farm) {
    if (!farm) {
      if (!film || !film.farm) return;
      page.own.root.removeAttribute('data-year');
      film = null;
      return;
    }
    const known = film && film.farm === farm && film.wide === farm.wide && parts.el.isConnected && film.say === farm.say && film.lay === farm.lay;
    if (known) return;
    const { own } = page, canvas = h('canvas.np-year-tiles', { 'aria-hidden': 'true' });
    film = { farm, wide: farm.wide, canvas, keys: new Map() };
    own.root.setAttribute('data-year', '');
    plan();
    const order = farm.order(), w = (farm.wide - 2 * TILE.side - (TILE.columns - 1) * TILE.gap) / TILE.columns;
    order.forEach((g, i) => {
      const G = year.gardens.find(x => x.id === g.id), x = TILE.side + (i % TILE.columns) * (w + TILE.gap), y = Math.floor(i / TILE.columns) * (TILE.high + TILE.gap);
      G.box = [x, y, w, TILE.high];
      small(G);
      film.keys.set(g.id, h('button.np-fm-tile', { type: 'button', 'aria-label': `${g.name}, its beds`, dataset: { garden: g.id }, onclick: () => {
        Object.assign(at, { open: at.open === g.id ? '' : g.id, pressed: '', only: false, state: 'soon' });
        changed();
      } }, h('b', farm.fits(g, w - 2 * TILE.gap))));
    });
    film.tall = Math.ceil(order.length / TILE.columns) * (TILE.high + TILE.gap);
    canvas.style.height = `${film.tall}px`;
    farm.tiles.replaceChildren(canvas, ...film.keys.values());
    farm.list.replaceChildren(parts.el);
    show();
  }
  /** A tile's beds stand side by side: past ten of them in two ranks and past twenty-eight in three, or they are too thin to read. */
  function small(G) {
    const [x, y, w] = G.box, N = G.beds.length, ranks = N > 28 ? 3 : N > 10 ? 2 : 1, n = Math.ceil(N / ranks), gap = n > 9 ? 2 : 3, one = (w - 16 - gap * (n - 1)) / Math.max(1, n), tall = [24, 12, 8][ranks - 1];
    G.beds.forEach((b, j) => {
      b.at = [x + 8 + (j % n) * (one + gap), y + (ranks === 3 ? 24 : 25) + Math.floor(j / n) * (tall + (ranks === 3 ? 1.5 : 2)), one, tall];
      b.level = false;
    });
  }
  function drawPhone() {
    const dpr = Math.min(3, root.devicePixelRatio || 1), g = sized(film.canvas, film.wide, film.tall, dpr);
    for (const G of year.gardens) if (G.box) {
      Paint.ground(g, G.box, G.lit, true);
      for (const b of G.beds) Paint.bed(g, b, b.at, day, G.lit, { small: true });
    }
  }

  // ── a press, a step back ──
  function pressAt(p) {
    const { view } = page, beds = year.gardens.filter(G => !G.crates.length).flatMap(G => G.beds.map(b => b.b)), b = view.nearest(p, beds, x => x.q, NEAREST);
    if (b) pick(b.id);
    else if (at.chosen) pick('');
  }
  const none = () => Object.assign(at, { state: 'soon', only: false, pressed: '', chosen: '', open: '' });
  function esc() {
    if (!film || !(at.chosen || at.only || at.pressed || at.open)) return false;
    none();
    drawHill();
    changed();
    return true;
  }
  function leave() {
    none();
    front = null;
    hill = null;
    phone(null);
  }

  // ── its beds in the menu ──
  function sample(canvas, beds, d, w, tall) {
    const g = canvas.getContext('2d'), say = root.LRFMapPage.say(), eng = App.state.engine, edge = 4, gap = 3, one = (tall - 2 * edge - gap * (beds.length - 1)) / beds.length;
    g.clearRect(0, 0, w, tall);
    Paint.ground(g, [0, 0, w, tall], 1, false, 0);
    beds.forEach((b, i) => {
      const plants = plantsOf(say, eng, { ...b, level: true, flip: false }).map(p => ({ ...p, v: p.s <= d && d <= p.e ? 1 : 0 }));
      Paint.bed(g, { level: true, plants, soon: 0, bare: 0, dim: 0 }, [edge, edge + i * (one + gap), w - 2 * edge, one], d, 1);
    });
  }

  function create(it) {
    page = it;
    parts = make();
    it.own.year = h('div.np-year-card', { inert: true });
    it.own.over.insertBefore(it.own.year, it.own.scrim);
  }
  const on = d => {
    plan();
    const R = year.beds.map(b => [b.id, read(b, d)]), ids = test => R.filter(([, r]) => test(r)).map(([id]) => id);
    return { ...year.count[d], beds: { pick: ids(r => r.is === 'pick'), grow: ids(r => r.is === 'grow'), soon: ids(r => r.soon), empty: ids(r => r.is === 'empty') } };
  };
  root.LRFMapYear = { is, create, stands, shows: () => !!film && !film.farm, phone, dayIs, mark, plays, run, name, pointed, words, press: pressAt, choose: pick, esc, leave, sample, on,
    /** Which beds are in color now, and which one shows its year: for the checks. */
    lit: () => ({ front: front ? [...front].map(b => b.id) : null, chosen: at.chosen }) };
})(window);
