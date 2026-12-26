/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* A garden on its way: it opens out of its own place and goes back there (#1390). Carried over from the Map he kept on December 25, 2026.
 *
 * What travels is the garden itself: its card, every bed with its photo, its rows and its number, and then its words. The painter hands it
 * over in pieces (js/mapopen.js, cast). Only place, size and opacity move, on springs, so that it can be turned round at any moment.
 *
 * A bed moves within its card: where the card is (p) and where the bed is in it (q) are two numbers, so no bed ever stands past the edge.
 * The bed under the hand is quickest, the others take up to LAG longer; the words of a bed come when it lands. A bed whose shape changes is
 * in three pieces: its two ends keep their round and the photo stays a photo, only the middle grows longer.
 *
 *   const cast = new LRFMapCast.Cast(key, garden, pieces);
 *   cast.lay(then)                  the pictures go to canvases that are already there, a few at a time, while nothing else moves
 *   cast.dress(host, box)           they stand in the page; box: the opened card's place
 *   cast.go(true, { from, at, … })  it opens; go(false, …) it goes home. from: where it lies on the farm (js/mapview.js, placesOf)
 *   cast.park(), cast.prime(), cast.hide(), cast.fade(), cast.end()     set out as opened, unseen; shown once too faint to see; put away, at once or
 *                                 softly; gone for good
 *   cast.state                      '' not begun, 'on', 'open', 'off', 'home'
 */
(function (root) {
  'use strict';
  const { Spring, LEN, clamp, round3, round5, lerp } = root.LRFSpring, { SMALL, hold } = root.LRFMapView;
  const h = root.LRFUI.h;
  const LAG = 0.34;
  const place = (x, y, a, c) => `translate3d(${round3(x)}px,${round3(y)}px,0) scale(${round5(a)},${round5(c)})`;
  const between = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));
  /** A box in shares of another. */
  const within = (q, o) => [(q[0] - o[0]) / o[2], (q[1] - o[1]) / o[3], q[2] / o[2], q[3] / o[3]];

  function small(piece) {
    const d = root.devicePixelRatio || 1, { width, height } = piece.c, c = hold(SMALL.take(), piece.c);
    c.style.width = `${width / d}px`;
    c.style.height = `${height / d}px`;
    return c;
  }

  class Cast {
    constructor(key, garden, pieces) {
      Object.assign(this, { key, garden, pieces, state: '', turn: 0, el: null, dropped: false });
    }
    lay(then) {
      const list = this.pieces, next = () => {
        if (this.dropped || this.pieces !== list) return;
        const few = list.filter(p => !p.canvas).slice(0, 4);
        for (const p of few) {
          p.canvas = small(p);
          p.c = null;
        }
        if (few.length) root.requestAnimationFrame(next);
        else then();
      };
      if (list) next();
      else then();
    }
    dress(host, box) {
      if (this.el) return this;
      this.el = h('div.np-cast', { style: { opacity: '0' } });
      this.beds = new Map();
      this.words = [];
      this.open = box;
      this.home = box;
      for (const p of this.pieces) {
        const c = p.canvas || small(p);
        this.el.append(c);
        if (p.kind === 'word') {
          c.style.left = `${p.box[0] + box[0]}px`;
          c.style.top = `${p.box[1] + box[1]}px`;
          this.words.push({ ids: p.ids, c, spring: new Spring({ y: 0, o: 0 }, [[c, v => ({ transform: `translate3d(0,${round3(v.y)}px,0)`, opacity: String(round3(clamp(v.o))) })]]) });
          continue;
        }
        const id = p.kind === 'card' ? 'card' : p.id, to = p.to ? [p.to[0] + box[0], p.to[1] + box[1], p.to[2], p.to[3]] : box;
        if (!this.beds.has(id)) this.beds.set(id, { id, level: p.level, to, from: null, parts: [] });
        this.beds.get(id).parts.push([c, p.kind, p.box]);
      }
      for (const b of this.beds.values()) {
        b.there = b.here = within(b.to, box);
        b.spring = new Spring({ p: 1, q: 1, a: 0 }, b.parts.map(([c, kind, q]) => [c, v => ({ transform: this.put(b, kind, q, this.box(b, v)) })]));
      }
      this.pieces = null;
      host.prepend(this.el);
      this.shows = new Spring({ o: 0 }, [[this.el, v => ({ opacity: String(round3(clamp(v.o))) })]]);
      return this;
    }
    /** The farm as it lies now: where the card and every bed come from, or go back to. */
    comesFrom(places) {
      const card = this.home = places.get('card');
      for (const [id, b] of this.beds) {
        b.from = places.get(id) || b.from || card;
        b.there = within(b.from, card);
      }
    }
    /**
     * Where a bed is: in the card as it lies at this moment. How thick it is goes by its own length, never by the card's, so it is never fat on
     * the way and its pictures stay round. v.a: how far the opened garden stood aside.
     */
    box(b, v) {
      const card = between(this.home, this.open, v.p), r = between(b.there, b.here, v.q), w = r[2] * card[2], tall = r[3] * card[3];
      const o = { x: card[0] + r[0] * card[2] + v.a, y: card[1] + r[1] * card[3], w, h: tall, q: v.q };
      if (b.id === 'card' || !b.from) return o;
      const [long, thick] = b.level ? [2, 3] : [3, 2], grows = b.to[long] - b.from[long], share = Math.abs(grows) > 12 ? clamp(((b.level ? w : tall) - b.from[long]) / grows) : clamp(v.q), t = lerp(b.from[thick], b.to[thick], share);
      if (b.level) return { ...o, y: o.y + (tall - t) / 2, h: t };
      return { ...o, x: o.x + (w - t) / 2, w: t };
    }
    /** Where one piece of a bed is when the bed is at v. A tower stays round, and small on the way: the row turns like a string of beads. */
    put(b, kind, [X, Y], v) {
      const [, , W, H] = b.to, T = Math.min(W, H);
      if (kind === 'whole' && b.from && Math.abs(W / H - 1) < 0.12) {
        const from = Math.min(b.from[2], b.from[3]), size = from + (T - from) * clamp(v.q) ** 2.2 * Math.max(1, v.q), k = size / T;
        return place(v.x + v.w / 2 - size / 2 + X * k, v.y + v.h / 2 - size / 2 + Y * k, k, k);
      }
      if (kind === 'whole' || kind === 'card') {
        const a = v.w / W, c = v.h / H;
        return place(v.x + X * a, v.y + Y * c, a, c);
      }
      const s = b.level ? v.h / H : v.w / W;
      if (kind === 'head') return b.level ? place(v.x + X * s, v.y + Y * s, s, s) : place(v.x + X * s, v.y + v.h - (H - Y) * s, s, s);
      if (kind === 'far') return b.level ? place(v.x + v.w - (W - X) * s, v.y + Y * s, s, s) : place(v.x + X * s, v.y + Y * s, s, s);
      const m = Math.max(0.0005, ((b.level ? v.w : v.h) - 2 * T * s) / ((b.level ? W : H) - 2 * T));
      return b.level ? place(v.x + T * s + (X - T) * m, v.y + Y * s, m, s) : place(v.x + X * s, v.y + T * s + (Y - T) * m, s, m);
    }
    /**
     * from: where the garden lies on the farm; at: the hand; dark: another garden is open, so the farm is not to be seen; wait: seconds;
     * aside: the opened garden stood this far from its place; within: its words lie among the beds; done.
     */
    go(on, { from, at, dark, wait = 0, aside = 0, within: among, done }) {
      const turn = ++this.turn, fresh = this.state === '', rests = this.state === 'open';
      this.state = on ? 'on' : 'off';
      if (fresh || rests) this.comesFrom(from);
      const card = from.get('card'), hand = at || [card[0] + card[2] / 2, card[1] + card[3] / 2], far = new Map();
      let most = 1, left = this.beds.size;
      for (const [id, { from: f }] of this.beds) {
        const d = id === 'card' ? 0 : Math.hypot(f[0] + f[2] / 2 - hand[0], f[1] + f[3] / 2 - hand[1]);
        far.set(id, d);
        most = Math.max(most, d);
      }
      const long = LEN.garden * (on ? 1 : 0.84);
      const arrived = () => {
        if (this.turn !== turn) return;
        this.state = on ? 'open' : 'home';
        if (done) done();
      };
      const one = () => {
        if (this.turn !== turn || --left) return;
        if (!on && !dark) this.shows.go({ o: 0 }, { d: LEN.press, done: arrived });
        else arrived();
      };
      // how much it shows is settled before anything moves: a garden closed before its pieces have begun is home at once, and must then be gone
      if (rests) this.shows.set({ o: 1 });
      if (dark) this.shows.go({ o: on ? 1 : 0 }, { d: on ? LEN.small : LEN.garden * 0.62, wait: on ? wait : 0, ...(fresh ? { from: { o: on ? 0 : 1 } } : {}) });
      else if (on && fresh) this.shows.go({ o: 1 }, { d: LEN.press * 1.4, from: { o: 0 } });
      else this.shows.set({ o: 1 });
      const to = on ? 1 : 0;
      for (const [id, b] of this.beds) {
        const k = id === 'card' ? 0 : far.get(id) / most, starts = fresh ? { from: { p: 1 - to, q: 1 - to, a: 0 } } : !on && aside ? { from: { a: aside } } : {};
        b.spring.go({ p: to, q: to, a: 0 }, { d: long, each: { q: long * (1 + LAG * k * (on ? 1 : 0.5)) }, near: 0.3, wait, done: one, ...starts });
      }
      for (const w of this.words) {
        const k = Math.min(...w.ids.map(i => far.get(i) ?? 0)) / most;
        if (on) w.spring.go({ y: 0, o: 1 }, { d: LEN.small, wait: wait + LEN.garden * ((among ? 0.69 : 0.43) + LAG * 0.6 * k), ...(fresh ? { from: { y: 14, o: 0 } } : {}) });
        else w.spring.go({ y: 5, o: 0 }, { d: 0.15 });
      }
    }
    /** It has done its part: the finished picture lies in its place, or the farm does. */
    hide() {
      if (!this.el) return;
      this.shows.set({ o: 0 });
      if (this.state === 'home') this.state = '';
    }
    /** Something else takes its place before it has arrived. */
    fade() {
      if (this.el) this.shows.go({ o: 0 }, { d: 0.16 });
    }
    /** Set out in its opened state, unseen: ready to go home. */
    park() {
      this.state = 'open';
      for (const b of this.beds.values()) b.spring.set({ p: 1, q: 1, a: 0 });
      for (const w of this.words) w.spring.set({ y: 0, o: 1 });
      return this;
    }
    /** Shown once, too faint to see, so that its first real frame costs nothing. */
    prime() {
      if (!this.el) return;
      this.el.style.opacity = '.006';
      root.requestAnimationFrame(() => root.requestAnimationFrame(() => {
        if (this.el && (this.state === 'open' || !this.state) && !this.shows.v.o) this.el.style.opacity = '0';
      }));
    }
    moving() {
      return this.state === 'on' || this.state === 'off';
    }
    end() {
      this.dropped = true;
      this.turn++;
      for (const p of this.pieces || []) if (p.canvas) SMALL.give(p.canvas);
      this.pieces = null;
      if (!this.el) return;
      this.shows.halt();
      for (const b of this.beds.values()) {
        b.spring.halt();
        for (const [c] of b.parts) SMALL.give(c);
      }
      for (const w of this.words) {
        w.spring.halt();
        SMALL.give(w.c);
      }
      this.el.remove();
      this.el = null;
    }
  }
  root.LRFMapCast = { Cast };
})(window);
