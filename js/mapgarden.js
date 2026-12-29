/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* A garden opened on the Map (#1390): it opens out of its own place, stands over the
 * farm, which goes from sight, and goes back there. From one garden to the next, one goes home while the other opens. Asked what follows,
 * its beds turn into rows.
 *
 *   const open = new LRFMapGarden.Opened(over, { view, studio, tell })     over: the layer over the farm
 *   open.farm(lay, say)              another plan: an open garden is drawn again where it stands, or goes if it is gone
 *   open.open(garden, { at })        at: where the hand came down. open.close(), open.step(1): the next garden
 *   open.ready(garden, urgency)      its pieces are made ahead: the hand is over it
 *   open.redraw(unroll)              another day, or another question
 *   open.point(id), open.pick(id, room)   a bed under the hand; a picked one, moved clear of the card (room: how wide the card is). null: none
 *   open.now                         { garden, laid, el, rows, ok }: null while the farm is seen
 * tell: { name(id, garden), headline(words), made(now), opened(garden), stands(now), closed(now), press(id, event) }
 */
(function (root) {
  'use strict';
  const { Spring, LEN, still, later, drop, clamp, smooth, lerp, round3, move } = root.LRFSpring, { clearOut } = root.LRFMapView;
  const { h, s } = root.LRFUI, Lay = root.LRFMapLay, Draw = root.LRFMapDraw, { Cast } = root.LRFMapCast;
  /** The room over an opened garden for its crops' names, and under it for its varieties and days: less where the page gives its lower part to something else (view.below). */
  const TOP = 52, BELOW = 130, KEPT = 4;
  const placed = q => ({ left: `${q[0]}px`, top: `${q[1]}px`, width: `${q[2]}px`, height: `${q[3]}px` }), place = (el, q) => Object.assign(el.style, placed(q));
  const mixed = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));

  class Opened {
    constructor(over, { view, studio, tell }) {
      Object.assign(this, { over, view, studio, tell, now: null, casts: new Map(), asked: new Map(), specs: new Map(), lay: null, say: null, picked: null });
    }
    farm(lay, say) {
      this.lay = lay;
      this.say = say;
      this.specs.clear();
      const S = this.now;
      if (!S) return;
      // where a big field has other rows, the ten that holds the picked bed is open, or its first
      const was = S.garden, field = x => x.field || x.id, held = this.picked && lay.bed(this.picked), g = held && field(held.opens) === field(was) ? held.opens : lay.room(was.id);
      if (!g) {
        this.close(true);
        return;
      }
      S.garden = g;
      if (g.id !== was.id) {
        this.again();
        return;
      }
      S.el.setAttribute('aria-label', g.name);
      const laid = this.laid(g);
      if (JSON.stringify(laid) === JSON.stringify(S.laid)) this.redraw();
      else this.again();
    }
    /** What it has read of the beds no longer holds. */
    forget() {
      this.specs.clear();
    }
    /** What stands open is set out anew, at once: the page has another size, or the garden other beds. */
    again() {
      const { garden } = this.now;
      this.clear();
      this.open(garden, { plain: true });
    }
    clear() {
      const S = this.now;
      this.now = null;
      this.studio.drop('opened');
      if (S) clearOut(S.el);
      for (const c of this.casts.values()) c.end();
      this.casts.clear();
      this.asked.clear();
      for (const el of this.over.querySelectorAll('.np-turning')) el.remove();
    }

    // ── how it lies ──
    room() {
      return [Math.min(1640, this.view.w - 40), Math.max(150, this.view.h - this.view.foot - TOP - (this.view.below || BELOW))];
    }
    asRows(g) {
      return this.view.ask === 'next' && !this.view.front && g.kind !== 'crates';
    }
    laid(g, rows = this.asRows(g)) {
      const [W, H] = this.room();
      if (rows) return Lay.openRows(this.say.rows(g).spec.rows, W, H + 94, this.say.months, g.kind === 'towers');
      const L = Lay.open(g, W, H, { beside: this.say.beside(g), rows: g.kind === 'crates' ? this.say.crateRows() : null, towers: g.kind === 'towers' ? this.say.together(g, this.view.day) : null });
      return { ...L, under: Math.floor(this.view.h - this.view.foot - this.corner(L)[1] - L.h) };   // the room for words between the garden and the strip
    }
    corner(L) {
      const D = this.view.dpr, f = v => Math.round(v * D) / D, H = this.room()[1] + (L.rows ? 94 : 0);
      return [f((this.view.w - L.w) / 2), f(TOP + (L.rows ? 4 : 0) + Math.max(0, (H - L.h) / 2.2))];
    }
    /** What the painter draws, asked once for a day and a question. */
    spec(g, rows) {
      const { day, ask, front } = this.view, had = this.specs.get(g.id);
      if (had && had.day === day && had.ask === ask && had.front === front && had.rows === rows && had.say === this.say) return had.made;
      const made = rows ? this.say.rows(g) : this.say.opened(g, day, ask, front);
      this.specs.set(g.id, { day, ask, front, rows, say: this.say, made });
      return made;
    }

    /** The colors of the words beside an opened garden: they stand on what lies behind the Map. Undefined where nothing does. */
    words() {
      const page = this.view.host.closest('.np-map'), land = page.dataset.land;
      if (this.land !== land) {
        const css = root.getComputedStyle(page), color = name => css.getPropertyValue(name).trim();
        this.land = land;
        this.on = land ? { ink: color('--np-on'), mut: color('--np-on-mut'), go: color('--np-on-count') } : undefined;
      }
      return this.on;
    }

    // ── its pieces, made ahead ──
    castKey(g) {
      return [this.spec(g, false).key, g.kind === 'towers' ? this.say.together(g, this.view.day).join(' ') : '', this.words() && this.land, this.studio.ground, this.view.w, this.view.h, this.view.dpr, (this.view.s * Lay.THICK).toFixed(1), g.sheet].join('|');
    }
    /** Ask the painter for a garden in pieces; then(cast) when they are there. Without `then` they are only laid ready. */
    want(g, urgency, then) {
      if (still() || this.asRows(g)) return;
      const key = this.castKey(g), had = this.casts.get(g.id), asked = this.asked.get(g.id);
      if (had && had.key === key && !had.stale) {
        if (then) then(had);
        return;
      }
      if (asked && asked.key === key && this.studio.hurry(asked.place, asked.job, then ? urgency : 9)) {
        if (then) asked.then.push(then);
        return;
      }
      const laid = this.laid(g, false), from = this.view.placesOf(g), wish = { key, then: then ? [then] : [], place: then || urgency < 7 ? `cast ${g.id}` : `ahead ${urgency}` };
      const three = g.kind !== 'towers' && laid.boxes.some(([id, q]) => {
        const f = from.get(id), shape = q[2] / q[3];
        return f && Math.abs(shape - 1) > 0.12 && Math.abs(f[2] / f[3] / shape - 1) > 0.03;
      });
      this.asked.set(g.id, wish);
      const over = this.now;
      wish.job = { what: 'cast', spec: this.spec(g, false).spec, laid, dpr: this.view.dpr, on: this.words(), three };
      this.studio.ask(wish.place, wish.job, urgency, (_, __, pieces) => {
        if (this.asked.get(g.id) !== wish) return;   // wished for on another day, another plan or another page since
        this.asked.delete(g.id);
        const cast = new Cast(key, g, pieces), was = this.casts.get(g.id);
        if (was && was.moving()) was.stale = true;
        else if (was) this.end(was);
        this.casts.delete(g.id);
        this.casts.set(g.id, cast);
        this.trim();
        if (wish.then.length) {
          for (const f of wish.then) f(cast);
          return;
        }
        cast.lay(() => {
          const S = this.now;
          if ((!over && S) || cast.el || this.casts.get(g.id) !== cast) return;
          // the open garden has changed: the pieces that will carry it home are laid ready
          if (S && S === over && S.garden.id === g.id && S.ok && this.castKey(S.garden) === key) {
            this.dress(cast, S);
            cast.park().prime();
            S.cast = cast;
          }
        });
      });
    }
    end(cast) {
      if (this.now && this.now.cast === cast) this.now.cast = null;
      cast.end();
    }
    trim() {
      for (const [id, c] of [...this.casts]) {
        if (this.casts.size <= KEPT) break;
        if (c.moving() || (this.now && (this.now.garden.id === id || this.now.cast === c))) continue;
        this.end(c);
        this.casts.delete(id);
      }
    }
    dress(cast, S) {
      if (cast.el) return;
      const L = S ? S.laid : this.laid(cast.garden, false), at = S ? S.at : this.corner(L);
      cast.dress(this.over, [...at, L.w, L.h]);
    }
    /** The hand comes over a garden, or down on it: its pieces are made, and with the hand down they are laid out. */
    ready(g, urgency = 0) {
      if (!g || still() || (this.now && this.now.garden.id === g.id)) return;
      if (urgency) this.want(g, urgency);
      else this.want(g, 0, cast => cast.lay(() => {
        if (cast.el || (this.now && this.now.garden.id === g.id)) return;
        this.dress(cast);
        cast.prime();
      }));
    }

    // ── it opens ──
    open(g, { at, turn, plain } = {}) {
      const { view } = this, old = this.now, rows = this.asRows(g), L = this.laid(g), corner = this.corner(L);
      if (old && old.garden.id === g.id && !turn) return;
      if (view.mode) view.halt();
      if (old && old.pointer) old.pointer.off();
      this.picked = null;
      const beds = h('div.np-map-beds', L.boxes.map(([id, q], i) => h('button', { type: 'button', tabindex: i ? -1 : 0, dataset: { bed: id }, 'aria-label': this.tell.name(id, g), style: placed(q), onclick: e => this.tell.press(id, e) })));
      const line = rows ? h('i.np-day-line', { 'aria-hidden': 'true' }, h('b')) : null, pics = h('div.np-open-pics');
      const el = h('div.np-open', { role: 'group', 'aria-label': g.name, dataset: { garden: g.id, kind: rows ? 'rows' : g.kind }, style: { width: `${L.w}px`, height: `${L.h}px`, left: `${corner[0]}px`, top: `${corner[1]}px`, opacity: '0' } }, pics, line, beds);
      const S = this.now = { garden: g, laid: L, rows, at: corner, el, pics, beds, line, runner: { el, over: null }, ok: false, shown: false, key: '', cast: null, then: [] };
      this.hands(S);
      this.tell.made(S);
      const casts = turn ? [] : [...this.over.querySelectorAll(':scope > .np-cast')];
      if (casts.length) casts[casts.length - 1].after(el);
      else this.over.prepend(el);
      S.spring = new Spring({ x: 0, y: 0, s: 1, o: 0 }, [[el, v => ({ transform: move(v.x, v.y, v.s), opacity: String(round3(clamp(v.o))) })]]);
      this.tell.opened(g);
      const dark = !!old && !turn;
      if (dark) this.goHome(old, true);
      const ok = () => {
        if (this.now !== S) return;
        S.ok = true;
        this.tell.stands(S);
        later(420, () => this.ahead(S));
      };
      // as rows, laid another way, or without movement: the finished picture comes as a whole
      if (turn || rows || plain || still()) {
        view.away(true);
        this.redraw(false, () => {
          const x = -(S.aside || 0);   // a bed picked before the picture is there has moved the garden aside for its card already
          if (still() || plain) S.spring.set({ x, y: 0, s: 1, o: 1 });
          else S.spring.go({ x, y: 0, s: 1, o: 1 }, { from: turn ? { x: 0, y: 0, s: 1, o: 0 } : { ...this.home(S), o: 0 }, d: LEN.garden * 0.8, wait: turn ? 0.64 : 0 });
        });
        later(plain || still() ? 0 : turn ? 1000 : LEN.garden * 800, ok);
        return;
      }
      // the pieces go; when they stand, the finished picture lies under them to the pixel and takes over
      let there = false, drawn = false;
      const end = () => {
        if (this.now !== S || !there || !drawn) return;
        S.spring.set({ ...S.spring.v, o: 1 });
        root.requestAnimationFrame(() => root.requestAnimationFrame(() => {
          if (S.cast && S.cast.state === 'open') S.cast.hide();
        }));
        ok();
      };
      this.want(g, 0, cast => {
        if (this.now !== S) return;
        S.cast = cast;
        this.dress(cast, S);
        if (!dark) view.away(true);
        cast.go(true, { from: view.placesOf(g), at, dark, wait: dark ? 0.07 : 0, within: L.beside || g.kind !== 'beds', done: () => {
          there = true;
          end();
        } });
      });
      this.redraw(false, () => {
        drawn = true;
        end();
      });
    }
    /** Once it stands: the pieces for its way home, and its neighbors' on the arrows. */
    ahead(S) {
      if (this.now !== S || this.view.playing) return;
      if (!S.rows && !still() && !S.cast) this.want(S.garden, 8);
      this.want(this.next(1), 9);
      this.want(this.next(-1), 10);
    }
    /** The garden before or after it: from north to south, each row from west to east. A big field is gone through ten by ten. */
    next(by) {
      const all = this.order(), i = all.findIndex(g => g.id === this.now.garden.id);
      return all[(i + by + all.length) % all.length];
    }
    order() {
      const waiting = this.lay.gardens.slice().sort((a, b) => a.sheet[1] - b.sheet[1] || a.sheet[0] - b.sheet[0]), out = [];
      while (waiting.length) {
        const y = waiting[0].sheet[1] + waiting[0].sheet[3] / 2, row = waiting.filter(g => g.sheet[1] < y);
        out.push(...row.sort((a, b) => a.sheet[0] - b.sheet[0]));
        for (const g of row) waiting.splice(waiting.indexOf(g), 1);
      }
      return out.flatMap(g => g.tens || [g]);
    }
    step(by) {
      if (this.now) this.open(this.next(by));
    }

    // ── it goes home ──
    close(plain) {
      const S = this.now;
      if (!S) return;
      this.now = null;
      this.picked = null;
      this.studio.drop('opened');
      S.el.style.pointerEvents = 'none';
      this.view.away(false, plain || still() ? 0 : LEN.garden * 0.4);   // the farm comes once the garden is most of the way home, never under it at full size
      this.tell.closed(S);
      if (plain || still() || (!S.cast && !S.shown)) clearOut(S.el);
      else this.goHome(S);
    }
    /** Its place on the farm, as a place to shrink to. */
    home(S) {
      const q = this.view.screen(S.garden.sheet), L = S.laid;
      return { x: q[0] + q[2] / 2 - S.at[0] - L.w / 2, y: q[1] + q[3] / 2 - S.at[1] - L.h / 2, s: Math.min(q[2] / L.w, q[3] / L.h) };
    }
    goHome(S, dark) {
      const cast = !S.rows && S.cast && S.cast.el && (S.cast.state === 'on' || (S.cast.key === this.castKey(S.garden) && !S.cast.stale)) ? S.cast : null, now = S.spring.now();
      S.el.style.pointerEvents = 'none';
      if (!cast) {
        S.spring.go({ ...this.home(S), o: -0.05 }, { d: LEN.garden * 0.5, done: () => clearOut(S.el) });
        return;
      }
      const stood = cast.state === 'open';
      clearOut(S.el);
      cast.go(false, { from: this.view.placesOf(S.garden), dark, aside: stood ? now.x : 0, done: () => {
        cast.hide();
        if (cast.stale || this.casts.get(S.garden.id) !== cast) {
          if (this.casts.get(S.garden.id) === cast) this.casts.delete(S.garden.id);
          cast.end();
        }
      } });
    }

    // ── another day, another question ──
    redraw(unroll, then) {
      const S = this.now;
      if (!S) return;
      const { view, studio } = this, { garden: g } = S, rows = this.asRows(g);
      this.tell.headline(this.say.headline(g, view.day));
      if (!then && S.rows !== rows) {
        this.turn(S);
        return;
      }
      if (g.kind === 'towers' && !rows) this.regroup(S);
      if (then) S.then.push(then);
      const on = this.words(), { spec, key: said } = this.spec(g, S.rows), key = `${said}|${this.land}|${this.studio.ground}`;
      if (S.rows) this.dayLine(S);
      if (S.key === key) {
        this.arrived(S);
        return;
      }
      const plain = view.ask + !!view.front, change = !S.rows && S.shown && !unroll && S.plain === plain && S.day !== view.day ? view.changed({ day: S.day, ask: view.ask, front: !!view.front, marks: this.say.marks(S.day) }, { day: view.day, ask: view.ask, front: !!view.front, marks: this.say.marks(view.day) }) : new Map();
      const ids = g.kind === 'towers' ? [] : g.beds.map(b => b.id).filter(id => change.has(id)), first = !S.shown;
      const job = S.rows ? { what: 'yearRows', spec, laid: S.laid, dpr: view.dpr, on } : { what: 'opened', spec, laid: S.laid, dpr: view.dpr, on, run: ids.length ? { was: S.spec, ids } : null };
      Object.assign(S, { key, spec, plain, day: view.day, shown: true });
      drop(S.waits);
      S.waits = later(300, () => {
        if (this.now === S && S.ok && !view.playing) this.want(g, 8);
      });
      for (const b of S.beds.children) if (b.dataset.bed) b.setAttribute('aria-label', this.tell.name(b.dataset.bed, g));
      studio.ask('opened', job, 0, (picture, box, pieces) => {
        if (this.now !== S) return;
        if (pieces && S.ok && S.key === key) view.runs(S.runner, pieces, [0, 0], 1, change);
        if (unroll && !still() && !first) view.unrollIn(S.pics, picture, box, !S.laid.level);
        else view.show(S.pics, picture, box, first ? 0 : LEN.small);
        this.arrived(S);
      });
    }
    /** On another day other towers stand together: they are laid out anew, and what is drawn there stays where it is till the new drawing comes. */
    regroup(S) {
      const L = this.laid(S.garden);
      if (JSON.stringify(L) === JSON.stringify(S.laid)) return;
      const at = this.corner(L), way = move(S.at[0] - at[0], S.at[1] - at[1]), boxes = new Map(L.boxes);
      for (const c of S.pics.children) c.style.transform = `${way} ${c.style.transform}`;
      Object.assign(S, { laid: L, at, key: '' });
      Object.assign(S.el.style, { width: `${L.w}px`, height: `${L.h}px`, left: `${at[0]}px`, top: `${at[1]}px` });
      for (const b of S.beds.children) if (boxes.has(b.dataset.bed)) place(b, boxes.get(b.dataset.bed));
      if (this.picked) this.aside(this.picked, S.room);
    }
    arrived(S) {
      for (const f of S.then.splice(0)) f();
      this.layDrip();   // the drawing has changed under them: its photo is there now, or the bed is of another day
    }
    dayLine(S) {
      const { from, to, pad, w } = S.laid, day = this.view.day, x = pad + (w - 2 * pad) * clamp((day - from) / (to + 1 - from));
      S.line.style.transform = `translateX(${x.toFixed(1)}px)`;
      S.line.style.opacity = day < from ? 0 : 1;
      S.line.firstChild.textContent = this.say.said(this.say.dateOf[day]);
    }
    /** The day under the pointer in a garden of rows. */
    dayAt(e) {
      const S = this.now, { from, to, pad, w } = S.laid, r = S.el.getBoundingClientRect();
      return Math.round(from + clamp((e.clientX - r.left - pad) / (w - 2 * pad)) * (to + 1 - from));
    }
    /**
     * Another question lays the beds another way. Every bed draws itself in to its photo, the photos go from their line to their column, and each
     * opens out again as a level row; and the same way back.
     */
    turn(S) {
      const g = S.garden, from = S.at, boxes = S.laid.boxes, level = S.laid.level, was = S.rows, L0 = S.laid;
      S.el.style.pointerEvents = 'none';
      if (S.pointer) S.pointer.off();
      if (S.cast && !S.ok) S.cast.fade();   // asked while it was still opening: the pieces on their way make room
      this.open(g, { turn: true });
      const N = this.now, to = new Map(N.laid.boxes), away = () => clearOut(S.el);
      if (still()) {
        away();
        return;
      }
      S.spring.go({ o: -0.2 }, { d: 0.16, done: away });
      const card = h('i.np-turning-card'), host = h('div.np-turning', { 'aria-hidden': 'true' }, card), at = (q, o) => [q[0] + o[0], q[1] + o[1], q[2], q[3]];
      const end = (q, flat) => {
        const d = Math.min(q[2], q[3]);
        return flat ? [q[0], q[1], d, d] : [q[0], q[1] + q[3] - d, d, d];
      };
      const list = boxes.filter(([id]) => to.has(id)).map(([id, q]) => {
        const b = this.lay.bed(id), parts = this.say.partsOf(b, this.view.day), tone = parts.length ? Draw.tones.crop(parts[0]) : this.say.isOpen(id, this.view.day) ? Draw.tones.open() : Draw.tones.rest(), uri = parts.length && root.LRFThumbs.pic(parts[0].photos[0]);
        const photo = uri ? h('img', { src: uri, alt: '' }) : null, white = h('u'), el = h('i', { style: { background: Draw.fill(tone) } }, photo, white), own = (q, flat) => (g.kind === 'towers' && !flat ? end(q, false) : q), a = at(own(q, level), from), z = at(own(to.get(id), N.laid.level), N.at);   // a tower comes and goes at its foot, never as a tall bar
        host.append(el);
        return { el, photo, white, a, z, ha: end(a, level), hz: end(z, N.laid.level) };
      });
      this.over.prepend(host);
      const put = (el, q) => {
        el.style.transform = move(q[0], q[1]);
        el.style.width = `${round3(q[2])}px`;
        el.style.height = `${round3(q[3])}px`;
      };
      const a = [...from, L0.w, L0.h], z = [...N.at, N.laid.w, N.laid.h];
      const draw = v => {
        const k = clamp(v.k), out = k > 0.97 ? round3((1 - k) / 0.03) : 1;
        put(card, mixed(a, z, smooth((k - 0.15) / 0.6)));
        card.style.opacity = out;
        list.forEach((b, i) => {
          const w = list.length > 1 ? i / (list.length - 1) * 0.1 : 0, x = smooth((k - w) / 0.3), y = smooth((k - 0.18 - w) / 0.42), t = smooth((k - 0.52 - w) / 0.36);
          const q = t > 0 ? mixed(b.hz, b.z, t) : y > 0 ? mixed(mixed(b.a, b.ha, x), b.hz, y) : mixed(b.a, b.ha, x);
          put(b.el, q);
          b.el.style.opacity = out;
          b.white.style.opacity = round3(N.rows ? smooth((k - 0.6 - w) / 0.3) : was ? 1 - smooth(k / 0.2) : 0);
          if (!b.photo) return;
          const d = Math.min(q[2], q[3]), m = d * 0.078;
          b.photo.style.width = b.photo.style.height = `${round3(d - 2 * m)}px`;
          b.photo.style.left = b.photo.style.bottom = `${round3(m)}px`;
          b.photo.style.opacity = round3(N.rows ? 1 - t : was ? smooth((k - 0.12) / 0.2) : 1);
        });
      };
      new Spring({ k: 0 }, [draw]).go({ k: 1 }, { d: 0.9, springs: 2, done: () => host.remove() });
    }

    // ── the hand, and a picked bed ──
    hands(S) {
      if (S.rows || S.garden.kind !== 'beds') return;
      const D = this.view.dpr, f = v => Math.round(v * D) / D, at = new Map(S.laid.boxes.map(([id, q]) => {
        const x = f(q[0]), y = f(q[1]);
        return [id, q[2] > q[3] ? [x, y, f(q[0] + q[2]) - x, f(q[3])] : [x, y, f(q[2]), f(q[1] + q[3]) - y]];
      }));
      S.pointer = new root.LRFMapPoint.Pointer(S.beds, { place: id => at.get(id), garden: () => S.garden.id, bedsOf: () => [...at.keys()], large: true });
      const bedOf = e => (e.target.closest('button') || { dataset: {} }).dataset.bed;
      S.beds.addEventListener('pointerover', e => this.point(e.pointerType === 'mouse' ? bedOf(e) : null));
      S.beds.addEventListener('pointerleave', () => this.point(null));
      S.beds.addEventListener('pointerdown', e => {
        const id = bedOf(e);
        if (!id || !S.ok || e.button) return;
        this.point(id);
        S.pointer.press(id);
      });
    }
    point(id) {
      const S = this.now;
      if (!S || !S.pointer || !S.ok || this.view.front) return;
      const on = id ?? this.picked, picked = on != null && on === this.picked;
      S.pointer.to(on ?? null, on == null ? [] : this.say.kin(on, this.view.day).filter(k => S.garden.beds.some(b => b.id === k)), picked, this.picked);
    }
    /** A picked bed: the others step back, and the garden stands aside so that the card covers nothing of it. */
    pick(id, room = 0) {
      const S = this.now, again = this.picked === id;
      this.picked = id;
      if (this.dripped && this.dripped.id !== id) this.drip(id, null);
      if (!S) return;
      for (const b of S.beds.children) if (b.dataset.bed) b.toggleAttribute('data-on', b.dataset.bed === id);
      if (S.pointer) {
        if (S.pointer.on !== id || !S.pointer.pick) this.point(id);
        if (id != null && !again && S.ok) S.pointer.release();
      }
      this.aside(id, room);
    }
    /** The drip lines of a picked bed, over its rows in the drawing. lines: { across: inches of the bed's top, at: each line's inches }, or null. */
    drip(id, lines) {
      this.dripped = lines ? { id, lines } : null;
      this.layDrip();
    }
    layDrip() {
      const S = this.now, { id, lines } = this.dripped || {};
      if (!S) return;
      if (S.drip) S.drip.remove();
      S.drip = null;
      const box = lines && !S.rows && !this.view.front && S.garden.kind === 'beds' && S.laid.boxes.find(([bed]) => bed === id);
      if (!box) return;
      const { kit, tape } = Draw, bed = this.spec(S.garden, false).spec.beds.find(b => b.id === id), { level, beside } = S.laid, D = this.view.dpr, q = kit.snap({ getTransform: () => ({ a: D, b: 0 }) }, box[1]);
      const boxes = tape(q, { ...lines, level, number: level || beside ? '' : bed.number, photo: kit.pictured(bed.parts.flatMap(p => p.photos)).length > 0 }, D);
      S.drip = s('svg', { class: 'np-drip', 'aria-hidden': 'true' }, boxes.map(([x, y, width, height]) => s('rect', { x, y, width, height, rx: Math.min(width, height) / 2 })));   // drawn, for a box of the page is rounded to pixels by the browser itself
      S.beds.append(S.drip);
    }
    /** The whole garden goes a little to the left, as far as a bed needs to stand clear of what has slid in. */
    aside(id, room = 0) {
      const S = this.now;
      if (!S) return;
      const box = id != null && !S.rows && S.laid.boxes.find(b => b[0] === id), D = this.view.dpr;
      const past = box ? Math.max(0, S.at[0] + box[1][0] + box[1][2] + 26 - (this.view.w - room)) : 0;
      Object.assign(S, { aside: Math.round(past * D) / D, room });
      S.spring.go({ x: -S.aside, y: 0, s: 1, o: S.ok ? 1 : S.spring.v.o }, { d: LEN.dusk });
    }
  }
  root.LRFMapGarden = { Opened };
})(window);
