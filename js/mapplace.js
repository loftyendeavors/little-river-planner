/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Little River Farm Planner — where each garden stands on the Map (#1387).
 *
 * The Map draws the gardens as cards on an open page, not in their true places. What the grower set by hand is kept with the plan
 * (gardens[].onMap, written by App.setOnMap). What the grower has not set is worked out here: gardens keep their order and their side as they
 * lie on the ground, and the space between them closes. The rule is the one of the kept drawing (docs/design/map-look/round-8,
 * src/place.js, on the branch design/all-together). Nothing here writes to a plan, and nothing here moves a bed on the ground.
 *
 *   LRFMapPlace.of(engine, { shows, several, page, floors })    the cards of a farm, in the plan's order of gardens. `shows` is App.shows(engine),
 *                                so that what Features hides takes no room; `several` lists the ids of the gardens whose beds hold several
 *                                crops, which stand wider apart (the page says it, because the rule reads no crop); `page` is the room for
 *                                the farm in pixels, { wide, high }, which only a big field asks for; `floors` gives a house's size on the
 *                                ground, { garden's id: [wide, long] in feet }: houses are drawn on one scale, however many beds each has
 *   LRFMapPlace.short(variety)   the variety's short name as it may be read, or ''
 *
 * A card is { id, ids, kind, x, y, turned, long, apart, spare, free, lead, name, up, wide, high }:
 *   id, ids      the garden whose record the card has (the id to hand to App.setOnMap), and every garden that stands on it
 *   kind         'garden', 'towers' or 'crates'. All gardens of towers stand on one card and all gardens of crates on one, and their
 *                record is on the first of them in the plan's order. A garden that also holds beds is a garden, and pots are beds
 *   x, y         its upper left corner, in the Map's own units
 *   turned       its beds lie the other way than on the ground
 *   long, apart  how long its longest bed is drawn, and from one bed to the next. Towers have no `long`, crates neither: 0. js/maparrange.js saves it
 *                with a place that is new: the page chose it, and a big field stands in rows by it
 *   spare        free ground past the beds, for their words
 *   free, lead   the floor a house has beside its beds, more than their rows take, and how much ground lies before the first bed, half of `spare` too; 0 for the rest
 *   up           its beds stand upright on the Map, `turned` already counted
 *   fold         a big field: how its beds are laid in rows (js/mapfold.js), else null
 *   turns(long)  the ground it takes once it is turned, with its beds as long as they are drawn now: [wide, high]. A big field gets other rows then.
 *                Only a garden of beds has it
 *   wide, high   the card's size, `turned` already counted
 *
 * What is saved wins, part by part, and a part outside its bounds (LRFPlanShape.onMap) counts as not saved, as
 * all of it does where that file did not load. Where no garden is
 * placed, the rule places all of them and makes the upright beds as long as the page has room for. Where some are, those never move, and each
 * of the others goes to the nearest free place beside its true neighbor. Only what a house would cover, drawn wider or longer than its own beds
 * make it, is drawn as far past it as it was set down. The answer is kept until a garden, a bed or what is shown changes; a
 * change of crops does not work it out again.
 * A field that is the whole farm is laid in rows for the page at hand. Beside other gardens it always has the rows of a laptop's page: with
 * more or fewer of them it would lie over a neighbor.
 * The same farm gives the same answer in every browser: only + - * / and square roots are used, which are the same everywhere.
 *
 * No DOM and no storage in this file. It runs in the browser and in Node.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./mapgeo.js'), require('./planshape.js'), require('./mapfold.js'));
  else root.LRFMapPlace = factory(root.LRFMapGeo, root.LRFPlanShape, root.LRFMapFold);
})(typeof self !== 'undefined' ? self : this, function (Geo, Shape, Fold) {
  'use strict';
  // the sizes of the kept Map, in its own units
  const THICK = 14.6, EDGE = 5, JOIN = 5;                          // a bed; the ground round the beds; between two beds end to end
  const APART = { up: 18.6, level: 18.1, several: 26, towers: 5.52 };
  const SPARE = { several: 12, house: 16, short: 30 };             // for a name with no room in the bed: several crops, and in a house, half on each side of its rows; a bed much shorter than its longest neighbor
  const CRATES = { wide: 130, high: 97 }, TOWERS_A_LINE = 20;
  const GAP_X = 20, GAP_Y = 26, HEAD = 18;                         // between two cards; a name over the top row
  const BESIDE = 18.6;                                             // between a card and one set down beside it later
  const BEFORE = 0.5;                                              // of the floor a house has free, how much lies before its first bed: half, for the plan knows no walls
  const WIDER = 2;                                                 // how many times as wide as its beds make it a house of another size may be drawn
  const FIRST = { x: 10, y: 20 };                                  // where the first card stands
  const PAGE = { wide: 1601, high: 560 }, MOST = 2.4;   // the farm's room on a laptop, and how far a farm is enlarged
  const SHARE = [60, 133], LEAST = 40;                             // how much shorter or longer the beds may be drawn, in hundredths, and never under this
  const TRIES = 24000, PAIRS = 200;                                // tries for a farm of up to so many pairs of cards; fewer for a larger one, so the time stays the same

  const half = n => Math.round(n * 2) / 2;
  const root2 = (x, y) => Math.sqrt(x * x + y * y);
  const finite = v => v !== null && v !== '' && Number.isFinite(+v);

  // ── the ground: every drawn garden with its beds where they truly lie, in feet ──
  /** A space's size in feet, across and along as the layout draws it. Pots and crates are as large as their rows. */
  function sizeOf(eng, bed, type) {
    if (eng.isTower(bed)) return [3, 3];
    if (eng.isCt(bed)) {
      const [cw, cl] = eng.ctDims(type || { shape: 'round', diam: 12 }), cfg = bed.potLayout || {};
      const grid = Geo.crateGrid({ count: +bed.count || 1, columns: +cfg.columns || 0, across: cfg.across, cw, cl, gap: +cfg.gapFt || 0, aisle: Geo.aisleOf(cfg) });
      return [grid.W, grid.L];
    }
    return eng.isRack(bed) ? [+bed.w || 4, +bed.l || 8] : [+bed.w || 3, +bed.l || 20];
  }
  /** How many pairs of these spaces lie on each other. */
  function clashes(spaces) {
    let n = 0;
    spaces.forEach((a, i) => spaces.slice(i + 1).forEach(b => {
      if (Geo.overlaps(a, b, 0.5)) n++;
    }));
    return n;
  }
  /**
   * A bed's turn is its px.rot. A plan may also say "EW" of a bed whose turn is 0 (a copy that lost its turns does). Then the beds
   * lie level, unless they would lie on each other that way and clear of each other as drawn: those were turned by hand since.
   */
  function settleTurns(spaces) {
    const said = spaces.filter(s => s.placed && s.rot % 180 === 0 && s.orient === 'EW' && s.solid);
    if (!said.length) return;
    const drawn = clashes(spaces);
    for (const s of said) s.rot = 90;
    if (clashes(spaces) > drawn) for (const s of said) s.rot = 0;
  }
  /** Spaces with no place on the map yet: beside the last placed one of their garden, or the whole garden as one tidy block. */
  function setOut(gardens) {
    const PATH = 2, WRAP = 420, BETWEEN = 26;
    const placed = gardens.flatMap(g => g.spaces.filter(s => s.placed));
    let x = 0, y = placed.length ? Math.max(...placed.map(s => s.y)) + 60 : 0, tall = 0;
    for (const g of gardens) {
      const todo = g.spaces.filter(s => !s.placed), here = g.spaces.filter(s => s.placed);
      if (!todo.length) continue;
      const level = here.length ? !box(here[here.length - 1]).tall : todo.every(s => s.orient === 'EW');
      let at = here.length ? { ...here[here.length - 1] } : null;
      let wide = 0, high = 0;
      for (const s of todo) {
        s.rot = level ? 90 : 0;
        const { hu, hv } = box(s), last = at && box(at);
        if (here.length) {
          s.x = at.x + (level ? 0 : last.hu + PATH + hu);
          s.y = at.y + (level ? last.hv + PATH + hv : 0);
          at = s;
          continue;
        }
        s.x = level ? hu : wide + hu;
        s.y = level ? high + hv : hv;
        wide = level ? Math.max(wide, 2 * hu) : wide + 2 * hu + PATH;
        high = level ? high + 2 * hv + PATH : Math.max(high, 2 * hv);
      }
      if (here.length) continue;
      if (x > 0 && x + wide > WRAP) {
        x = 0;
        y += tall + BETWEEN * 1.6;
        tall = 0;
      }
      for (const s of todo) {
        s.x += x;
        s.y += y;
      }
      x += wide + BETWEEN;
      tall = Math.max(tall, high);
    }
  }
  /** Half a space's room from left to right and from top to bottom, and whether it stands upright. */
  function box(s) {
    const [hu, hv] = Geo.half(s, 0);
    return { hu, hv, tall: hv >= hu };
  }

  /** What the rule reads of a farm, and nothing else: the text that says whether it has to be worked out again. (A garden's kind tells its towers and benches.) */
  function read(eng, shows, several, floors) {
    const plan = eng.plan, map = plan.map || {};
    const drawn = g => g.active !== false && (!shows || shows.garden(g));
    const gardens = plan.gardens.filter(drawn).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    const beds = new Map(gardens.map(g => [g.id, []]));
    for (const b of plan.beds) {
      if (b.active === false || !beds.has(b.gardenId) || eng.isPool(b) || (shows && !shows.bed(b))) continue;
      beds.get(b.gardenId).push([b.type, b.px || null, b.w, b.l, b.orient, b.ct, b.count, b.potLayout]);
    }
    return JSON.stringify([map.ftPerPx, plan.containers, gardens.map(g => [g.id, g.name, g.type, g.mapScale, g.onMap, several.has(g.id), beds.get(g.id), floors[g.id] || null])]);
  }
  /** The cards with their beds on the ground: one a garden, one for all towers, one for all crates. */
  function cardsOf(eng, text, page) {
    const [scale, containers, list] = JSON.parse(text), ft = +scale > 0 ? +scale : eng.lib.blankFeetPerPx;
    const gardens = list.filter(g => g[6].length).map(([id, name, , mapScale, onMap, several, beds, floor]) => {
      const k = typeof mapScale === 'number' && mapScale >= 0.05 && mapScale <= 20 ? mapScale : 1;
      let towers = 0, crates = 0;
      const spaces = beds.map(([kind, px, w, l, orient, ct, count, potLayout]) => {
        const bed = { type: kind, w, l, ct, count, potLayout, gardenId: id };
        const holder = eng.isCt(bed) ? (containers || []).find(c => c.id === ct) || (containers || [])[0] || { shape: 'rect', w: 1, l: 1 } : null;   // one no longer on the list is the first of it, as the engine has it
        if (eng.isTower(bed)) towers++;
        if (holder && holder.shape !== 'round') crates++;
        const [across, along] = sizeOf(eng, bed, holder), placed = !!px && finite(px.x) && finite(px.y);
        return { x: placed ? +px.x * ft : 0, y: placed ? +px.y * ft : 0, rot: (placed && +px.rot) || 0, W: across * k, L: along * k, len: Math.max(across, along), orient, placed, solid: !eng.isCt(bed) };
      });
      settleTurns(spaces);
      return { id, name: name || 'Garden', kind: towers === beds.length ? 'towers' : crates === beds.length ? 'crates' : 'garden', onMap, several, spaces, floor };
    });
    setOut(gardens);
    const cards = [], one = new Map();
    for (const g of gardens) {
      const same = one.get(g.kind);
      if (same) {
        same.gardens.push(g);
        continue;
      }
      const card = { ...g, gardens: [g] };
      if (g.kind !== 'garden') one.set(g.kind, card);
      cards.push(card);
    }
    return alike(cards.map(card => sized(card, cards.length < 2 ? { ...page, own: true } : PAGE)));
  }
  /**
   * Houses stand on one scale, that of the house whose beds need the most room for each foot of its width: one twice as wide is drawn twice as wide,
   * however many beds each has. Houses with one floor also have beds as far apart; elsewhere the rows share out the floor they have over. Only a house
   * whose beds run along it says how wide it is across them. One laid in rows for the page keeps its own size.
   */
  function alike(cards) {
    const houses = cards.filter(c => c.card.kind === 'garden' && c.card.floor && !c.out.fold), sizes = new Map();
    for (const c of houses) sizes.set(String(c.card.floor), [...(sizes.get(String(c.card.floor)) || []), c]);
    const groups = [...sizes.values()].map(same => {
      const most = of => Math.max(...same.map(of)), apart = most(c => c.out.apart), sides = most(c => c.sides + (c.across - 1) * ((c.saved.apart || apart) - c.out.apart));
      const along = same.every(c => Math.max(...c.card.spaces.map(s => s.len)) > c.card.floor[0]);
      return { same, most, apart, sides, foot: along ? same[0].card.floor[0] : 0 };
    });
    const scale = Math.max(0, ...groups.filter(g => g.foot).map(g => g.sides / g.foot));
    return cards.map(c => {
      const it = groups.find(g => g.same.includes(c));
      if (!it) return c;
      const wide = Math.max(it.sides, Math.min(it.foot * scale, it.sides * WIDER)), over = wide - it.sides;
      if (it.same.length < 2 && over < 0.5) return c;
      const like = { apart: it.same.length < 2 ? it.apart + over / (c.across + 1) : it.apart, sides: wide, ends: it.most(o => o.ends), kept: it.same.some(o => o.saved.long || !o.out.up) };
      return { ...sized(c.card, null, like), own: [c.out.wide, c.out.high] };
    });
  }
  /** How many rows these places make: two are one row when they are no more than `near` apart. */
  function rows(places, near) {
    let n = 0, last = 0;
    for (const v of [...places].sort((a, b) => a - b)) {
      if (n && v - last <= near) continue;
      n++;
      last = v;
    }
    return n;
  }
  /** A card's measures, saved ones first, and the box of its beds on the ground. page: the room its beds are laid in rows for, and own where that is all of the page's; null: they stay in one row. like: the ground and the measures it shares with houses of its size; kept where the page has no say in their length. */
  function sized(card, page, like = null) {
    const saved = Shape?.onMap(card.onMap).on || {}, spaces = card.gardens.flatMap(g => g.spaces), boxes = spaces.map(box);
    const ground = [
      Math.min(...spaces.map((s, i) => s.x - boxes[i].hu)), Math.min(...spaces.map((s, i) => s.y - boxes[i].hv)),
      Math.max(...spaces.map((s, i) => s.x + boxes[i].hu)), Math.max(...spaces.map((s, i) => s.y + boxes[i].hv)),
    ];
    const turned = saved.turned === true, { own } = page || {};
    let up = true, rule, wide, high, fold = null, long = 0, lines = 1, turns = null, free = 0, across = 1, lies = [0, 0];
    if (card.kind === 'towers') {
      // as drawn: a line of small rounds for each garden, side by side, and a new line where one would grow too long
      rule = { long: 0, apart: APART.towers, spare: 0 };
      const lines = card.gardens.reduce((n, g) => n + Math.ceil(g.spaces.length / TOWERS_A_LINE), 0), most = Math.min(TOWERS_A_LINE, Math.max(...card.gardens.map(g => g.spaces.length)));
      wide = 30.2 + (lines - 1) * 8;
      high = 15.4 + (most - 1) * (saved.apart || rule.apart);
    } else if (card.kind === 'crates') {
      rule = { long: 0, apart: 0, spare: 0 };
      wide = CRATES.wide;
      high = CRATES.high;
    } else {
      const longest = Math.max(...spaces.map(s => s.len)), shortest = Math.min(...spaces.map(s => s.len));
      const pots = spaces.every(s => !s.solid);   // groups of pots stand anyhow on the ground: the Map sets them upright, side by side
      up = pots || boxes.filter(b => b.tall).length * 2 >= boxes.length;
      rule = {
        long: Math.round(Math.max(54, Math.min(190, 45 + 1.6 * longest))),
        apart: like ? like.apart : !up ? APART.level : card.several ? APART.several : APART.up,
        spare: card.several ? (card.floor && up ? SPARE.house : SPARE.several) : !up && shortest < longest * 0.45 ? SPARE.short : 0,
      };
      // counted in the beds' own lines, so that a garden lying a little askew has its rows all the same
      const turn = Geo.frameOf(spaces), at = spaces.map(s => Geo.into(turn, s.x, s.y));
      const along = pots ? 1 : rows(at.map(([u, v]) => (up ? v : u)), longest * 0.6);
      across = pots ? spaces.length : rows(at.map(([u, v]) => (up ? u : v)), 1.2);
      const n = spaces.length, { apart, spare } = { ...rule, ...saved }, besides = up ? spare : 0, past = up ? 0 : spare;   // a bed's words stand beside it, or past its end
      // the same ground from end to end, however many beds stand behind each other in it
      if (like) rule.long = Math.max(LEAST, (like.ends - past - 2 * EDGE - (along - 1) * JOIN) / along);
      const row = page && !pots && along === 1 && across === n;
      /** Its rows, the length of its beds and the ground they take, lying as they do or the other way. kept: the length saved with its place. */
      const lying = (way, kept, rows) => {
        const down = up === way, laid = rows && row ? Fold.rows(n, { wide: down ? page.high : page.wide, high: down ? page.wide : page.high, apart, down }) : null;
        const len = laid && (own || !kept) ? laid.long : kept || rule.long;   // a field that is the whole farm is as high as the page at hand, whatever page it was set down on
        const [sides, ends] = laid ? Fold.size(laid, n, { long: len, apart }) : [2 * EDGE + (across - 1) * apart + THICK + free, 2 * EDGE + along * len + (along - 1) * JOIN];
        return { fold: laid, long: len, size: up ? [sides + spare, ends] : [ends + spare, sides] };
      };
      if (like) free = Math.max(0, like.sides - besides - (2 * EDGE + (across - 1) * apart + THICK));
      // js/maparrange.js saves with a garden's place how long its beds are drawn. A place without that is older than the rows: the garden was set down in one
      const inRows = !('x' in saved) || !!saved.long;
      ({ fold, long, size: [wide, high] } = lying(turned, like ? rule.long : saved.long, inRows));
      lies = [wide, high];
      lines = fold ? fold.lines : along;
      turns = drawn => {
        const { size: [w, tall] } = lying(!turned, 'x' in saved && !like ? saved.long : drawn, inRows);
        return turned ? [w, tall] : [tall, w];
      };
    }
    const name = saved.name || (card.gardens.length < 2 ? card.name : card.kind === 'towers' ? 'Towers' : 'Crates');
    return {
      card, ground, saved, across, sides: lies[up ? 0 : 1], ends: lies[up ? 1 : 0], ids: card.gardens.map(g => g.id),
      /** How many beds stand end to end from top to bottom, where the page has a say in their length; 0 where it has none, or has had it. */
      lines: up !== turned && card.kind === 'garden' && !(like ? like.kept : saved.long) && !(fold && own) ? lines : 0,
      out: { id: card.id, kind: card.kind, turned, long: long || saved.long || rule.long, apart: saved.apart || rule.apart, spare: saved.spare ?? rule.spare, free, lead: free * BEFORE + (card.floor && up && !fold ? (saved.spare ?? rule.spare) / 2 : 0), name, up: up !== turned, fold, turns, wide: turned ? high : wide, high: turned ? wide : high },
    };
  }

  // ── no garden is placed: all of them, as they lie on the ground, with the space between them closed ──
  /**
   * Two cards are parted from left to right or from top to bottom, and always in their true order there. Which of the two counts,
   * where both could, is tried many times over: the largest beds win, and among those the arrangement closest to the true one.
   * What the page has left over then goes to the beds and not to the ground between them.
   */
  function placeAll(cards, { shape, page }) {
    const n = cards.length, ground = cards.map(c => c.ground), midX = ground.map(g => (g[0] + g[2]) / 2), midY = ground.map(g => (g[1] + g[3]) / 2);
    const x0 = Math.min(...ground.map(g => g[0])), y0 = Math.min(...ground.map(g => g[1]));
    const overX = Math.max(...ground.map(g => g[2])) - x0 || 1, overY = Math.max(...ground.map(g => g[3])) - y0 || 1;
    const order = mid => cards.map((c, i) => i).sort((a, b) => mid[a] - mid[b] || a - b);
    const axis = (mid, first, over, size, gap) => {
      const by = order(mid), rank = [];
      by.forEach((i, r) => {
        rank[i] = r;
      });
      return { by, rank, gap, size: Float64Array.from(by, i => cards[i].out[size]), want: Float64Array.from(by, i => (mid[i] - first) / over), at: new Float64Array(n), late: new Float64Array(n) };
    };
    const X = axis(midX, x0, overX, 'wide', GAP_X), Y = axis(midY, y0, overY, 'high', GAP_Y);
    // which way each pair is parted, by the two cards' ranks: 1 from left to right, 0 from top to bottom
    const pairs = [];
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const a = ground[i], b = ground[j], [xa, xb] = [X.rank[i], X.rank[j]].sort((p, q) => p - q), [ya, yb] = [Y.rank[i], Y.rank[j]].sort((p, q) => p - q);
        pairs.push({ inX: xa * n + xb, inY: ya * n + yb, sx: Math.max(a[0], b[0]) - Math.min(a[2], b[2]), sy: Math.max(a[1], b[1]) - Math.min(a[3], b[3]) });
      }
    }
    X.parts = new Uint8Array(n * n);
    Y.parts = new Uint8Array(n * n);
    const set = (p, left) => {
      X.parts[p.inX] = left ? 1 : 0;
      Y.parts[p.inY] = left ? 0 : 1;
    };
    /** Every card as far to the first side as those before it allow; the length this makes. */
    const pack = ({ parts, at, size, gap }) => {
      let end = 0;
      for (let q = 0; q < n; q++) {
        let here = 0;
        for (let p = 0, k = q; p < q; p++, k += n) if (parts[k] === 1 && at[p] + size[p] + gap > here) here = at[p] + size[p] + gap;
        at[q] = here;
        if (here + size[q] > end) end = here + size[q];
      }
      return end;
    };
    /** Every card moved on toward its true place, as far as those after it allow. */
    const settle = ({ parts, at, late, size, want, gap }, length) => {
      for (let p = n - 1; p >= 0; p--) {
        let here = length - size[p];
        for (let q = p + 1; q < n; q++) if (parts[p * n + q] === 1 && late[q] - gap - size[p] < here) here = late[q] - gap - size[p];
        late[p] = here;
      }
      for (let q = 0; q < n; q++) {
        let here = Math.max(at[q], Math.min(late[q], want[q] * length - size[q] / 2));
        for (let p = 0, k = q; p < q; p++, k += n) if (parts[k] === 1 && at[p] + size[p] + gap > here) here = at[p] + size[p] + gap;
        at[q] = here;
      }
    };
    /** How good the arrangement in hand is: the smaller the page the larger the beds, less how far the cards are from their true places. */
    const value = () => {
      const w = pack(X), wide = Math.max(w, (pack(Y) + HEAD) * shape), high = wide / shape - HEAD;
      settle(X, wide);
      settle(Y, high);
      let off = 0;
      for (let i = 0; i < n; i++) {
        const p = X.rank[i], q = Y.rank[i];
        off += root2((X.at[p] + X.size[p] / 2) / wide - X.want[p], ((Y.at[q] + Y.size[q] / 2) / high - Y.want[q]) / 1.6);
      }
      return -wide / 900 - off / n * 1.4;
    };
    let best = null;
    const keep = (v, ways) => {
      if (!best || v > best.v) best = { v, ways: ways.slice() };
    };
    for (const b of [0.25, 0.35, 0.5, 0.7, 1, 1.4, 2, 2.8, 4]) {
      const ways = pairs.map(p => p.sx > p.sy * b || (p.sy <= 0 && p.sx > 0));
      pairs.forEach((p, i) => set(p, ways[i]));
      keep(value(), ways);
    }
    // a run of chance of its own, always the same one
    let seed = 7;
    const chance = () => {
      seed = seed * 16807 % 2147483647;
      return seed / 2147483647;
    };
    const ways = best.ways.slice(), tries = pairs.length ? Math.round(TRIES * Math.min(1, PAIRS / pairs.length)) : 0;
    let now = best.v;
    pairs.forEach((p, i) => set(p, ways[i]));
    for (let k = 0; k < tries; k++) {
      const flips = [];
      for (let c = chance() < 0.3 ? 2 : 1; c--;) flips.push(Math.floor(chance() * pairs.length));
      const flip = () => {
        for (const i of flips) {
          ways[i] = !ways[i];
          set(pairs[i], ways[i]);
        }
      };
      flip();
      // a worse one is taken now and then, less and less often: 1 / (1 + q + q²/2 + q³/6) falls as e^-q does, and is the same in every browser
      const v = value(), left = 1 - k / tries, q = (now - v) / Math.max(1e-5, 0.02 * left * left);
      if (q < 0 || chance() * (1 + q * (1 + q * (0.5 + q / 6))) < 1) {
        now = v;
        keep(v, ways);
      } else flip();
    }
    // The gardens close up until only a name's room lies between them, and all upright beds are made longer or shorter by one same share until the farm
    // is as high as the page: so the page's width alone says how wide a bed is, and with it how large its letters are.
    pairs.forEach((p, i) => set(p, best.ways[i]));
    const wide = pack(X), plain = Y.size.slice(), was = cards.map(c => c.out.long);
    const longer = share => {
      cards.forEach((c, i) => {
        if (!c.lines) return;
        c.out.long = Math.max(LEAST, Math.round(was[i] * share / 100));
        c.out.high = Y.size[Y.rank[i]] = plain[Y.rank[i]] + c.lines * (c.out.long - was[i]);
      });
      return pack(Y);
    };
    // where level beds alone make the farm higher than the page, shorter upright beds would gain nothing
    const room = Math.max(Math.max(wide, page) / shape - HEAD, longer(SHARE[0]));
    let share = SHARE[1];
    while (longer(share) > room) share--;
    settle(X, wide);
    settle(Y, longer(share));
    cards.forEach((c, i) => {
      c.out.x = half(X.at[X.rank[i]] + FIRST.x);
      c.out.y = half(Y.at[Y.rank[i]] + FIRST.y);
    });
  }

  // ── some gardens are placed: each of the others beside its true neighbor ──
  /** How far apart two boxes are, 0 where they touch or lie on each other. */
  const apartBy = (a, b) => root2(Math.max(0, a[0] - b[2], b[0] - a[2]), Math.max(0, a[1] - b[3], b[1] - a[3]));
  const boxOn = ({ x, y, wide, high }) => [x, y, x + wide, y + high];
  function placeBeside(card, near, placed) {
    const { wide, high } = card.out, there = placed.map(c => boxOn(c.out)), by = boxOn(near.out), a = card.ground, b = near.ground;
    // on its true side of its neighbor, and as far up or down (or left or right) along it as it truly lies
    const over = (i, j) => (a[i] + a[j] - b[i] - b[j]) / 2, room = (i, j) => (a[j] - a[i] + b[j] - b[i]) / 2 || 1;
    const dx = over(0, 2) / room(0, 2), dy = over(1, 3) / room(1, 3), sideways = Math.abs(dx) >= Math.abs(dy), held = v => Math.max(-1, Math.min(1, v));
    const reach = [(by[2] - by[0] + wide) / 2, (by[3] - by[1] + high) / 2];
    const want = [(by[0] + by[2]) / 2 + (sideways ? (dx < 0 ? -1 : 1) * (reach[0] + BESIDE) : held(dx) * reach[0]), (by[1] + by[3]) / 2 + (sideways ? held(dy) * reach[1] : (dy < 0 ? -1 : 1) * (reach[1] + BESIDE))];
    // every place that touches or lines up with a card that stands: past the last of them there is always room
    const lines = (size, lo, hi) => [...new Set(there.flatMap(t => [t[lo] - BESIDE - size, t[lo], t[hi] - size, t[hi] + BESIDE]))];
    const free = at => there.every(t => at[0] >= t[2] + BESIDE - 1e-6 || at[2] <= t[0] - BESIDE + 1e-6 || at[1] >= t[3] + BESIDE - 1e-6 || at[3] <= t[1] - BESIDE + 1e-6);
    let best = null;
    const downs = lines(high, 1, 3);
    for (const x of lines(wide, 0, 2)) {
      for (const y of downs) {
        const at = [x, y, x + wide, y + high], cost = 3 * apartBy(at, by) + root2(x + wide / 2 - want[0], y + high / 2 - want[1]);
        if ((!best || cost < best.cost) && free(at)) best = { cost, x, y };
      }
    }
    card.out.x = Math.round(best.x * 10) / 10;
    card.out.y = Math.round(best.y * 10) / 10;
  }
  /** What a house drawn larger than its own beds make it would cover: moved on, to the right or down, until it is as far past it as it was set down. */
  function makeRoom(placed) {
    if (!placed.some(c => c.own)) return;
    const was = new Map(placed.map(c => [c, boxOn({ ...c.out, wide: (c.own || [c.out.wide])[0], high: (c.own || [0, c.out.high])[1] })]));
    const over = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
    for (let moved = true, n = placed.length; moved && n--;) {   // one that is moved may cover the next
      moved = false;
      for (const c of placed) for (const o of placed) {
        const a = was.get(c), b = was.get(o), now = boxOn(c.out);
        if (c === o || over(a, b) || !over(now, boxOn(o.out))) continue;
        if (b[0] >= a[2]) o.out.x = now[2] + b[0] - a[2];
        else if (b[1] >= a[3] && a[0] < b[2]) o.out.y = now[3] + b[1] - a[3];
        else continue;
        moved = true;
      }
    }
  }
  function placeRest(cards) {
    const placed = cards.filter(c => 'x' in c.saved), rest = cards.filter(c => !('x' in c.saved));
    for (const c of placed) Object.assign(c.out, { x: c.saved.x, y: c.saved.y });
    // a field the grower set down before it was big, or on another plan: what stands beside it never moves, so where its rows would lie over that it stays in one
    const over = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
    for (const c of placed) if (c.out.fold && placed.some(o => o !== c && over(boxOn(c.out), boxOn(o.out)))) Object.assign(c.out, sized(c.card, null).out, { x: c.saved.x, y: c.saved.y });
    makeRoom(placed);
    while (rest.length) {
      let next = null;
      for (const card of rest) for (const near of placed) {
        const far = apartBy(card.ground, near.ground);
        if (!next || far < next.far) next = { card, near, far };
      }
      placeBeside(next.card, next.near, placed);
      placed.push(next.card);
      rest.splice(rest.indexOf(next.card), 1);
    }
  }

  let last = null;   // the answer in hand, the text of the farm it was worked out for, and the page where that counts
  function of(eng, options = {}) {
    const text = read(eng, options.shows || null, new Set(options.several || []), options.floors || {}), page = options.page || PAGE;
    const forPage = alone => (alone ? JSON.stringify(page) : '');
    if (last && last.text === text && last.page === forPage(last.alone)) return last.cards;
    const cards = cardsOf(eng, text, page), alone = cards.length === 1;
    if (cards.some(c => 'x' in c.saved)) placeRest(cards);
    else if (cards.length) placeAll(cards, { shape: PAGE.wide / PAGE.high, page: PAGE.wide / MOST });
    last = { alone, text, page: forPage(alone), cards: cards.map(c => ({ ...c.out, ids: c.ids })) };
    return last.cards;
  }
  const short = variety => (Shape ? Shape.shortName(variety && variety.short) : '');

  return { of, short };
});
