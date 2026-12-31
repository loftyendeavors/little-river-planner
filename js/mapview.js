/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* The Map's camera and its finished pictures (#1389).
 *
 * One layer is the world: every garden, as a finished picture. The camera only moves that layer; the browser's own compositor does the rest.
 * A garden has a picture for the whole farm and, near, one made for exactly the scale the camera is going to. A new picture comes over the old
 * one; nothing is drawn on the way.
 *
 * Why it is smooth, and must stay so: pictures are handed to canvases that stay, never to new ones (a new canvas costs a laptop up to half a
 * second); each is used once, unseen, ahead of the hand; only place, size and opacity move; the Map begins on a whole pixel of the screen.
 *
 *   const view = new LRFMapView.View(host, { studio, foot: 68, tell });
 *   view.farm(lay, say, ask)          another plan or another arrangement
 *   view.setDay(day), view.setAsk(ask), view.play(from, to), view.stop()
 *   view.fly(to), view.zoomBy(step, x, y), view.home()        to: { s: pixels to one of the Map's units, x, y: what stands in the middle }
 *                                     zoomBy from the wheel over a garden: it slides to the middle as it grows, and stops where it fits whole;
 *                                     the next turn of the wheel goes closer
 *   view.place(id)                    a bed's box on the screen, on the whole pixels it is drawn on
 *   view.near()                       is the camera closer than the whole farm?
 *   view.film                         { draw() }: the year lies over the pictures (js/mapyear.js), which wait meanwhile; drawn anew wherever the camera goes
 *   view.setFront(day => front)       some beds come forward, the others step back (js/mapsay.js, inFront); null: none
 *   view.placesOf(garden)             where each of a garden's beds lies on the screen, its card under 'card'
 *   view.nearest(at, things, box, most)   the thing nearest to a place on the ground, no more than `most` pixels off
 *   view.away(on, wait)               the farm goes from sight while a garden stands open; wait: seconds before it comes back
 *   view.show(host, picture, box, fade), view.unrollIn(host, picture, box, upright)   a finished picture into any place, over the last one
 *   view.roll(x, y)                   the ground moves on under a garden in hand, by so many pixels
 *   view.setArena(box)                more ground round the farm, to arrange it on; view.lift(id), view.settle(id): a garden comes off the page, and stands again
 *   view.sleep(on)                    a phone shows the farm its own way (js/mapfarm.js): the day, the question and what comes forward are kept here, and
 *                                     nothing is drawn. Awake again, it waits for view.farm
 *   view.adopt(event, at => held)     what was pulled out of an opened garden goes on in the hand over the farm
 * tell: { day, mark, stop, rest, hand, point, far, press }, each called as its name says. tell.take(from, at, event): the hand pulls at a place
 * of the farm; what it holds from then on is { move(at, event), drop(at, ok, event) }, or null, and the farm itself moves.
 */
(function (root) {
  'use strict';
  const { Spring, LEN, still, later, drop, clock, clamp, round3, round5 } = root.LRFSpring;
  const h = root.LRFUI.h, Draw = root.LRFMapDraw;
  const EASE = 'cubic-bezier(.45,.05,.15,1)';
  const ROOM = [28, 38, 28, 14];   // left of what is fitted, over it (a name's room), right of it, and under it above the foot's strip
  const GESTURE = 300;   // turns of the wheel closer together than this, in milliseconds, are one

  // ── canvases that stay ──
  const quiet = el => {
    for (const a of el.getAnimations()) a.cancel();
  };
  /** Hand a finished picture to a canvas. */
  function hold(canvas, picture) {
    if (picture instanceof root.ImageBitmap) canvas.getContext('bitmaprenderer').transferFromImageBitmap(picture);
    else {
      canvas.width = picture.width;
      canvas.height = picture.height;
      canvas.getContext('2d').drawImage(picture, 0, 0);
    }
    return canvas;
  }
  /** Canvases for one use, made and shown ahead, and used again. */
  class Pool {
    constructor(name, most) {
      this.name = name;
      this.most = most;
      this.free = [];
      this.lent = new WeakMap();   // a mark for each use of a canvas: what ends late gives back only its own use
    }
    take() {
      const c = this.free.pop() || document.createElement('canvas');
      this.lent.set(c, {});
      quiet(c);
      c.className = this.name;
      c.style.cssText = '';
      return c;
    }
    give(c) {
      if (this.free.includes(c)) return;
      this.lent.delete(c);
      quiet(c);   // while it is on the page: off it, a browser no longer names the fade that has ended, and the canvas would come back unseen
      this.keep(c);
    }
    keep(c) {
      c.remove();
      if (this.free.length < this.most) this.free.push(c);
    }
    /** Give it back when something has ended. Asked twice, or given back in the meantime, it still comes back once: two places never hold one canvas. */
    giveAfter(c, ended) {
      const use = this.lent.get(c), end = () => {
        if (use && this.lent.get(c) === use) this.give(c);
      };
      ended.then(end, end);
    }
    /** Make n of them and show each once where nobody looks, so that their first use costs nothing. */
    async ready(n) {
      const corner = h('div.np-ahead', { 'aria-hidden': 'true' });
      document.body.append(corner);
      for (let i = 0; i < n; i += 10) {
        const few = Array.from({ length: 10 }, () => document.createElement('canvas'));
        for (const c of few) {
          if (root.OffscreenCanvas) {
            const o = new OffscreenCanvas(8, 8), g = o.getContext('2d');
            g.fillStyle = Draw.C.pick;
            g.fillRect(0, 0, 8, 8);
            hold(c, o.transferToImageBitmap());
          }
          corner.append(c);
        }
        await new Promise(done => root.setTimeout(done, 60));
        for (const c of few) this.keep(c);   // new ones have no fade to end, and to ask for one works out the styles of the whole page, whichever page is open
      }
      corner.remove();
    }
  }
  const NEAR = new Pool('np-pic', 24), SMALL = new Pool('np-pic', 170);
  /** A canvas goes back to the pool that lent it; one that has gone back already only leaves the page. */
  const giveBack = c => {
    const pool = [NEAR, SMALL].find(p => p.lent.has(c));
    if (pool) pool.give(c);
    else c.remove();
  };

  /** An element with pictures in it goes, and its canvases go back to where they came from. */
  function clearOut(el) {
    for (const c of el.matches('canvas') ? [el] : el.querySelectorAll('canvas.np-pic')) giveBack(c);
    el.remove();
  }

  function clearAfter(list, ended) {
    for (const el of list) {
      if (el.matches('canvas')) NEAR.giveAfter(el, ended);
      else {
        const end = () => (el.isConnected ? clearOut(el) : null);
        ended.then(end, end);
      }
    }
  }

  /**
   * One picture gives way to the next. A garden's ground lets the land through, so the two are never seen on top of each other: what one loses the
   * other gains, point by point.
   */
  function cross(next, lasts, seconds) {
    const o = { duration: seconds * 1000, easing: 'ease-out', fill: 'both' }, all = [next, ...lasts];
    for (const el of all) el.style.mixBlendMode = 'plus-lighter';
    for (const el of lasts) el.animate([{ opacity: 1 }, { opacity: 0 }], o);
    const come = next.animate([{ opacity: 0 }, { opacity: 1 }], o), end = () => {
      for (const el of all) el.style.mixBlendMode = '';
      come.cancel();
    };
    return come.finished.then(end, end);
  }
  /** A place that always shows one picture, with a second canvas under it for the next. The next fades in over it, or runs along the beds. */
  class Pair {
    constructor(host) {
      this.el = h('div.np-map-pair');
      host.append(this.el);
      this.at = 0;
      this.two = [0, 1].map(() => {
        const canvas = h('canvas.np-pic'), inner = h('div', canvas), outer = h('div.np-window', { style: { opacity: 0 } }, inner);
        this.el.append(outer);
        return { outer, inner, canvas };
      });
    }
    fill(one, picture, box, z) {
      const w = picture.width, tall = picture.height;
      quiet(one.outer);
      quiet(one.inner);
      hold(one.canvas, picture);
      one.canvas.style.cssText = `width:${w}px;height:${tall}px;transform:scale(${box[2] / w},${box[3] / tall})`;
      one.outer.style.cssText = `width:${box[2]}px;height:${box[3]}px;z-index:${z};opacity:1;transform:translate3d(${box[0]}px,${box[1]}px,0)`;
    }
    /** how: { fade: seconds } or { run: when, upright } */
    put(picture, box, how = {}) {
      this.at ^= 1;
      const next = this.two[this.at], last = this.two[this.at ^ 1], turn = this.turn = {};
      if (how.run == null) {
        quiet(last.outer);
        quiet(last.inner);
        last.outer.style.opacity = 1;
      }
      this.fill(next, picture, box, 1);
      last.outer.style.zIndex = 0;
      const end = () => {
        if (this.turn !== turn) return;
        last.outer.style.opacity = 0;
        quiet(last.outer);
        quiet(last.inner);
      };
      if (still() || (!how.fade && how.run == null)) end();
      else if (how.run != null) slide(next, box, how.upright, how.run, last).finished.then(end, () => {});
      else cross(next.outer, [last.outer], how.fade).then(end);
    }
    /** The second canvas is used once while nobody looks. */
    warm(picture, box) {
      const last = this.two[this.at ^ 1], turn = this.turn;
      this.fill(last, picture, box, 0);
      last.outer.style.opacity = 0.01;
      later(300, () => {
        if (this.turn === turn) last.outer.style.opacity = 0;
      });
    }
  }
  /** A picture comes along the beds, from their photos to their feet. last: the one that lies there, which goes as far as this one has come. */
  function slide({ outer, inner }, box, upright, wait, last) {
    const at = (x, y) => `translate3d(${x}px,${y}px,0)`, k = upright ? [0, box[3]] : [box[2], 0], o = { duration: 480, delay: wait, easing: EASE, fill: 'backwards' };
    if (last) {
      const goes = { ...o, fill: 'both' };
      last.outer.animate([{ transform: at(box[0], box[1]) }, { transform: at(box[0] + k[0], box[1] + k[1]) }], goes);
      last.inner.animate([{ transform: at(0, 0) }, { transform: at(-k[0], -k[1]) }], goes);
    }
    inner.animate([{ transform: at(...k) }, { transform: at(0, 0) }], o);
    return outer.animate([{ transform: at(box[0] - k[0], box[1] - k[1]) }, { transform: at(box[0], box[1]) }], o);
  }
  /**
   * One bed changes by itself: what is new runs along it from its photo's end. back: what was there draws in again to the photo, and goes.
   * flat: it only fades (open ground that comes to rest).
   */
  function runBed(host, over, under, q, { back, flat }) {
    const [x, y, w, tall] = q, level = w > tall, size = { width: `${w}px`, height: `${tall}px` }, inner = h('i.np-run', { style: size }), outer = h('i.np-run', { style: { ...size, left: `${x}px`, top: `${y}px` } }, under, inner);
    const far = flat ? 0 : Math.max(0, Math.max(w, tall) - Math.min(w, tall)), at = d => (level ? `translate3d(${-d}px,0,0)` : `translate3d(0,${d}px,0)`);
    const o = { duration: LEN.grow * 1000, easing: back ? 'cubic-bezier(.5,.02,.3,1)' : 'cubic-bezier(.3,.05,.12,1)', fill: 'both' }, way = (a, b) => (back ? [{ transform: b }, { transform: a }] : [{ transform: a }, { transform: b }]);
    inner.append(over);
    host.append(outer);
    const run = inner.animate(way(at(far), at(0)), o);
    over.animate(way(at(-far), at(0)), o);
    if (flat) inner.animate([{ opacity: 0 }, { opacity: 1, offset: 0.6 }, { opacity: 1 }], { ...o, easing: 'linear' });
    if (back) outer.animate([{ opacity: 1 }, { opacity: 1, offset: 0.72 }, { opacity: 0 }], { ...o, easing: 'linear' });
    for (const c of [over, under]) SMALL.giveAfter(c, run.finished);
    const end = () => outer.remove();
    run.finished.then(end, end);
  }

  class View {
    constructor(host, { studio, foot, tell }) {
      Object.assign(this, { host, studio, foot, tell, day: 0, ask: 'name', front: null, gardens: new Map(), names: new Map(), speed: { z: 0, x: 0, y: 0 }, mode: '', cam: { x: 0, y: 0, z: 0 } });
      this.gds = h('div.np-gardens');
      this.world = h('div.np-world', this.gds);
      this.labels = h('div.np-map-names', { 'aria-hidden': 'true' });
      this.leaks = h('div.np-map-leaks');
      this.signs = new Map();
      host.append(this.world, this.labels, this.leaks);
      this.sight = new Spring({ o: 1 }, [[this.gds, v => ({ opacity: String(round3(clamp(1 - (1 - v.o) * 1.15))) })], [this.labels, v => ({ opacity: String(round3(clamp(v.o))) })], [this.leaks, v => ({ opacity: String(round3(clamp(v.o))), visibility: v.o < 0.5 ? 'hidden' : '' })]]);
      this.film = null;
      this.size();
      this.hands();
    }
    /** Another plan, or another arrangement: gardens that stay keep their canvases, and their last picture until the new one is there. */
    farm(lay, say, ask) {
      const first = !this.lay, was = this.arena && !first ? new Map(this.lay.gardens.map(g => [g.id, g.sheet])) : new Map(), moved = first || JSON.stringify(this.lay.gardens.map(g => [g.id, g.sheet])) !== JSON.stringify(lay.gardens.map(g => [g.id, g.sheet]));
      Object.assign(this, { lay, say, ask });
      if (this.asleep) {
        this.refresh();
        return;
      }
      for (const [id, G] of this.gardens) {
        if (lay.gardens.some(g => g.id === id)) continue;
        G.el.remove();
        this.names.get(id).el.remove();
        this.gardens.delete(id);
        this.names.delete(id);
      }
      for (const g of lay.gardens) {
        if (!this.gardens.has(g.id)) {
          const el = h('div.np-garden', { dataset: { garden: g.id } }), label = h('div.np-map-name');
          this.gds.append(el);
          this.labels.append(label);
          this.gardens.set(g.id, { el, pair: new Pair(el) });
          this.names.set(g.id, { el: label });
        }
        this.gardens.get(g.id).g = g;
        this.names.get(g.id).g = g;
        if (was.has(g.id) && String(was.get(g.id)) !== String(g.sheet)) this.sends(g, was.get(g.id));
      }
      this.before = null;
      if (moved && !this.arena) this.stand(this.home());
      this.refresh();
    }

    sleep(on) {
      Object.assign(this, { asleep: on, lay: null, goal: null });
      for (const el of [this.gds, this.labels]) el.setAttribute('data-waits', '');
    }

    // ── gardens that go to another place (js/maparrange.js) ──
    /** More ground round the farm, to arrange it on. Null: the farm alone. */
    setArena(box) {
      this.arena = box;
      if (this.lay && this.lay.box) this.fly(this.home());
    }
    /** A garden comes off the page, and its name with it. The spring's x, y: how far from where it stood; k: 1 lifted, 0 set down. */
    lift(id) {
      const G = this.gardens.get(id), n = this.names.get(id), q = G.g.sheet, mid = [q[0] + q[2] / 2, q[1] + q[3] / 2];
      if (!G.shade) {
        G.shade = h('i.np-garden-shade');
        G.el.prepend(G.shade);
      }
      Object.assign(G.shade.style, { left: `${q[0]}px`, top: `${q[1]}px`, width: `${q[2]}px`, height: `${q[3]}px` });
      G.el.style.zIndex = 6;
      const named = v => {
        n.off = [v.x - q[2] * 0.011 * v.k, v.y - q[3] * 0.011 * v.k - v.k];
        const a = this.screen([q[0] + n.off[0], q[1] + n.off[1], q[2], q[3]]);
        for (const [other, m] of this.names) {   // a name it lies on steps aside
          const b = this.screen(m.g.sheet);
          if (other !== id) m.el.toggleAttribute('data-aside', b[0] < a[0] + a[2] + 4 && b[0] + (m.w || 0) > a[0] - 4 && b[1] - 26 < a[1] + a[3] && b[1] - 4 > a[1] - 26);
        }
        this.put(!this.mode);
      };
      G.goes = new Spring({ x: 0, y: 0, k: 0 }, [[G.el, v => ({ transform: `translate3d(${round3(mid[0] + v.x)}px,${round3(mid[1] + v.y)}px,0) scale(${round5(1 + v.k * 0.022)}) translate(${-mid[0]}px,${-mid[1]}px)` })], [G.shade, v => ({ opacity: String(round3(clamp(v.k))) })], named]);
      return G.goes;
    }
    /** It stands where its picture is drawn. */
    settle(id) {
      const G = this.gardens.get(id), n = this.names.get(id);
      if (!G) return;
      if (G.goes) G.goes.halt();
      G.goes = null;
      G.el.style.transform = G.el.style.zIndex = '';
      n.off = null;
      for (const m of this.names.values()) m.el.removeAttribute('data-aside');
      this.put(!this.mode);
    }
    /** Another place: its last picture stays where the grower sees it until the one for the new place is there, which then goes over from there. */
    sends(g, old) {
      const G = this.gardens.get(g.id), n = this.names.get(g.id), q = g.sheet, off = n.off || [0, 0], turned = Math.abs(old[2] - q[2]) > 1 || Math.abs(old[3] - q[3]) > 1;
      const from = { x: old[0] + old[2] / 2 + off[0] - q[0] - q[2] / 2, y: old[1] + old[3] / 2 + off[1] - q[1] - q[3] / 2, r: turned ? 90 : 0 };
      if (G.close) this.farther(G, g.id);
      G.sent = from;
      n.off = turned ? null : [from.x, from.y];
    }
    comes(G, id) {
      const from = G.sent, n = this.names.get(id), q = G.g.sheet, mid = [q[0] + q[2] / 2, q[1] + q[3] / 2];
      G.sent = null;
      this.settle(id);
      if (still() || (!from.r && Math.hypot(from.x, from.y) < 0.1)) return;
      G.el.style.zIndex = 5;
      G.goes = new Spring({ x: 0, y: 0, r: 0 }, [[G.el, v => ({ transform: `translate3d(${round3(mid[0] + v.x)}px,${round3(mid[1] + v.y)}px,0) rotate(${round3(v.r)}deg) translate(${-mid[0]}px,${-mid[1]}px)` })], v => {
        n.off = from.r ? null : [v.x, v.y];
        this.put(!this.mode);
      }]);
      G.goes.go({ x: 0, y: 0, r: 0 }, { from, d: LEN.garden, done: () => this.settle(id) });
    }
    stand(to) {
      if (this.asleep) return;
      Object.assign(this.cam, { z: Math.log(to.s), x: to.x, y: to.y });
      this.goal = to;
      this.mode = '';
      this.put(true);
    }
    /** The gardens come: they settle on the ground from the middle outward, in half a second. Once, when the page opens. */
    arrive() {
      if (!this.gds.hasAttribute('data-waits')) return;
      const B = this.lay.box, mid = [(B[0] + B[2]) / 2, (B[1] + B[3]) / 2];
      for (const el of [this.gds, this.labels]) el.removeAttribute('data-waits');
      if (still()) return;
      for (const { el, g } of this.gardens.values()) {
        const x = g.sheet[0] + g.sheet[2] / 2, y = g.sheet[1] + g.sheet[3] / 2, d = Math.min(1, Math.hypot((x - mid[0]) / 480, (y - mid[1]) / 250));
        el.style.transformOrigin = `${x}px ${y}px`;
        el.animate([{ opacity: 0, transform: 'translate3d(0,9px,0) scale(.965)' }, { opacity: 1, transform: 'none' }], { duration: 520, delay: 60 + 190 * d, easing: 'cubic-bezier(.16,.84,.3,1)', fill: 'backwards' })
          .finished.then(() => {
            el.style.transformOrigin = '';
          }, () => {});
      }
      this.labels.animate([{ opacity: 0 }, { opacity: 0, offset: 0.35 }, { opacity: 1 }], { duration: 620, easing: 'ease-out', fill: 'backwards' });
    }

    // ── where things are ──
    /** The Map begins on a whole pixel of the screen, at any zoom of the browser: else every letter and photo on it is smeared over two. */
    size() {
      const el = this.host.parentElement, d = root.devicePixelRatio || 1;
      this.w = this.host.clientWidth;
      this.h = this.host.clientHeight;
      this.dpr = Math.min(3, d);
      el.style.translate = '';
      const r = el.getBoundingClientRect(), off = v => (Math.round(v * d) - v * d) / d;
      if (off(r.x) || off(r.y)) el.style.translate = `${off(r.x)}px ${off(r.y)}px`;   // none at all where none is needed: it would hold a phone's cards under the head
    }
    /** The whole farm, as large as the page allows above the strip at its foot, with even room on every side and a name's room on top. */
    home() {
      const B = this.arena || this.lay.box || [0, 0, 1, 1], [left, top, right, foot] = ROOM, w = this.w - left - right, tall = this.h - this.foot - top - foot;
      const s = Math.max(0.05, Math.min(2.4, w / (B[2] - B[0]), tall / (B[3] - B[1])));
      return { s, x: (B[0] + B[2]) / 2, y: (B[1] + B[3]) / 2 - (top - foot - this.foot) / 2 / s };
    }
    /** The ground moves on under the hand, by so many pixels: past the farm too, until the next fly. */
    roll(x, y) {
      this.cam.x += x / this.s;
      this.cam.y += y / this.s;
      this.put(false);
    }
    get s() {
      return Math.exp(this.cam.z);
    }
    at(x, y) {
      return [(x - this.w / 2) / this.s + this.cam.x, (y - this.h / 2) / this.s + this.cam.y];
    }
    screen(q) {
      const s = this.s;
      return [(q[0] - this.cam.x) * s + this.w / 2, (q[1] - this.cam.y) * s + this.h / 2, q[2] * s, q[3] * s];
    }
    place(id) {
      const q = this.lay.bed(id).q, s = this.s, D = this.dpr, K = s * D, f = Math.round, X = f((this.w / 2 - this.cam.x * s) * D), Y = f((this.h / 2 - this.cam.y * s) * D), x = f(q[0] * K), y = f(q[1] * K), level = q[2] > q[3];
      return [(X + x) / D, (Y + y) / D, (level ? f((q[0] + q[2]) * K) - x : f(q[2] * K)) / D, (level ? f(q[3] * K) : f((q[1] + q[3]) * K) - y) / D];
    }
    /** Where every bed of a garden lies on the screen now, and its card: where an opened garden comes from and goes back to. */
    placesOf(g) {
      const out = new Map([['card', this.screen(g.sheet)]]);
      if (g.kind !== 'beds') {
        const { spec } = this.say.garden(g, this.day, this.ask, this.front), s = this.s, x = this.w / 2 - this.cam.x * s, y = this.h / 2 - this.cam.y * s;
        for (const [id, q] of Draw[g.kind === 'crates' ? 'crateBoxes' : 'towerBoxes'](spec, { S: s, dpr: this.dpr })) out.set(id, [q[0] + x, q[1] + y, q[2], q[3]]);
      } else for (const b of g.beds) out.set(b.id, this.place(b.id));
      return out;
    }
    nearest([x, y], things, box, most) {
      const far = q => Math.hypot(Math.max(q[0] - x, 0, x - q[0] - q[2]), Math.max(q[1] - y, 0, y - q[1] - q[3]));
      const [first] = things.map(t => [far(box(t)), t]).sort((a, b) => a[0] - b[0]);
      return first && first[0] * this.s <= most ? first[1] : null;
    }
    away(on, wait = 0) {
      this.sight.go({ o: on ? 0 : 1 }, { d: 0.38, wait });
    }
    near() {
      return !this.asleep && !!this.goal && this.goal.s > this.home().s * 1.06;
    }
    least() {
      return this.home().s * 0.98;
    }
    get most() {
      return 8;
    }
    /** The nearest place the middle of the view may stand: the farm never leaves the page. */
    held(x, y, s) {
      const w = this.w / 2 / s, tall = this.h / 2 / s, B = this.arena || this.lay.box, H = this.home(), m = 70 / s, P = this.stood;
      // a garden the wheel has brought to the middle may stay there, also at the farm's edge
      const within = (v, a, b, p) => (p != null ? clamp(v, Math.min(a, b, p), Math.max(a, b, p)) : a > b ? null : clamp(v, a, b));
      const X = within(x, B[0] - m + w, B[2] + m - w, P && P[0]), Y = within(y, B[1] - m + tall, B[3] + m + this.foot / s - tall, P && P[1]);
      return [X ?? (B[0] + B[2]) / 2, Y ?? (B[1] + B[3]) / 2 - ((B[1] + B[3]) / 2 - H.y) * H.s / s];
    }

    // ── the way between two views: out a little, over and down again, as far as the distance asks (van Wijk and Nuij). A press in the middle
    // starts from here, and the speed there was dies away on top of it ──
    fly(to) {
      if (this.asleep) return;
      this.slide = this.stood = null;
      const cam = this.cam, [x, y] = this.held(to.x, to.y, to.s);
      this.goal = { s: to.s, x, y };
      this.refresh();
      this.tell.far();
      if (still()) {
        this.stand(this.goal);
        return;
      }
      const s = this.s, w0 = this.w / s, w1 = this.w / to.s, dx = x - cam.x, dy = y - cam.y, u = Math.hypot(dx, dy), R = 1.12, R2 = R * R;
      let length, way;
      if (u < 0.5) {
        const q = Math.log(w1 / w0);
        length = Math.abs(q) / R;
        way = k => ({ w: w0 * Math.exp(q * k), u: u * k });
      } else {
        const r = i => -Math.asinh((w1 * w1 - w0 * w0 + (i ? -1 : 1) * R2 * R2 * u * u) / (2 * (i ? w1 : w0) * R2 * u)), r0 = r(0);
        length = (r(1) - r0) / R;
        way = k => ({ w: w0 * Math.cosh(r0) / Math.cosh(R * k * length + r0), u: w0 / R2 * (Math.cosh(r0) * Math.tanh(R * k * length + r0) - Math.sinh(r0)) });
      }
      if (!(length > 0.002) && !this.speed.z && !this.speed.x) {
        this.mode = '';
        this.put(true);
        return;
      }
      const v = this.speed;
      this.spin = new Spring({ z: 0, x: 0, y: 0 });
      if (this.mode) this.spin.go({ z: 0, x: 0, y: 0 }, { d: 0.6, speed: { z: v.z, x: v.x * s, y: v.y * s } });
      this.way = { way, x: cam.x, y: cam.y, ux: u ? dx / u : 0, uy: u ? dy / u : 0, to: { z: Math.log(to.s), x, y } };
      this.along = new Spring({ k: 0 });
      this.along.go({ k: 1 }, { d: clamp(0.62 + 0.13 * length, 0.7, 1.15) });
      this.mode = 'fly';
      this.go();
    }
    /** The garden the wheel is bringing closer: the one under the hand as this turn of it began, until it fits whole. Null: none. */
    toward(step, px, py) {
      const now = clock(), was = this.reached;
      this.reached = null;
      if (step <= 0 || !this.lay.gardens.length) return null;
      let to = was && now - was.t < GESTURE && Math.hypot(px - was.px, py - was.py) < 40 ? was : null;
      if (!to) {
        const [x, y] = this.at(px, py), name = 26 / this.s, g = this.lay.gardens.find(({ sheet: q }) => x >= q[0] && x <= q[0] + q[2] && y >= q[1] - name && y <= q[1] + q[3]);
        if (!g) return null;
        const [left, top, right, foot] = ROOM, q = g.sheet, z = Math.log(Math.min(this.most, (this.w - left - right) / q[2], (this.h - this.foot - top - foot) / q[3]));
        if (z < this.cam.z + 0.02) return null;
        to = { z, mid: [q[0] + q[2] / 2, q[1] + q[3] / 2] };
      }
      return this.reached = Object.assign(to, { t: now, px, py });
    }
    /** Where the camera stands at zoom z, on the way that takes a garden from where it is on the page to the middle of it. */
    slid(z) {
      const { mid, from, to, z0, z1 } = this.slide, k = z1 - z0 > 1e-4 ? clamp((z - z0) / (z1 - z0)) : 1, s = Math.exp(z);
      return [mid[0] - (from[0] + (to[0] - from[0]) * k - this.w / 2) / s, mid[1] - (from[1] + (to[1] - from[1]) * k - this.h / 2) / s];
    }
    zoomBy(step, px, py, wheel) {
      if (this.asleep) return;
      this.tell.hand();
      if (this.mode !== 'free') {
        this.zoomTo = this.cam.z;
        this.mode = 'free';
        this.glide = [0, 0];
        this.under = null;
      }
      if (!this.under || Math.hypot(px - this.hand[0], py - this.hand[1]) > 3) {
        this.under = this.at(px, py);
        this.off = [0, 0];
      }
      const near = wheel ? this.toward(step, px, py) : null;
      this.zoomTo = clamp(this.zoomTo + step, Math.log(this.least()), near ? Math.max(near.z, this.zoomTo) : Math.log(this.most));
      this.hand = [px, py];
      const s = Math.exp(this.zoomTo);
      if (step < 0) this.stood = null;
      let x, y;
      if (near) {
        const at = this.screen([...near.mid, 0, 0]), [, top, , foot] = ROOM;
        this.stood = near.mid;
        this.slide = { mid: near.mid, from: [at[0], at[1]], to: [this.w / 2, (this.h - this.foot + top - foot) / 2], z0: this.cam.z, z1: near.z };
        [x, y] = this.slid(this.zoomTo);
        this.under = null;   // the ground moves under the hand: the next turn takes it up anew
        this.glide = [0, 0];
      } else {
        this.slide = null;
        [x, y] = this.held(this.under[0] - (px - this.w / 2) / s, this.under[1] - (py - this.h / 2) / s, s);
      }
      this.goal = { s, x, y };
      this.tell.far();
      if (still()) {
        this.stand(this.goal);
        this.refresh();
        return;
      }
      drop(this.waits);
      this.waits = later(110, () => this.refresh());
      this.go();
    }
    step(dt) {
      const c = this.cam, was = { ...c };
      if (this.mode === 'fly') this.stepFly();
      else if (this.mode === 'free') {
        this.stepFree(dt);
        if (dt) Object.assign(this.speed, { x: (c.x - was.x) / dt, y: (c.y - was.y) / dt });
        if (!this.mode) this.landed();
        return;
      }
      if (dt) this.speed = { z: (c.z - was.z) / dt, x: (c.x - was.x) / dt, y: (c.y - was.y) / dt };
      if (!this.mode) this.landed();
    }
    stepFly() {
      const c = this.cam, t = this.along.time(), end = !this.along.run || t >= this.along.N / 60, w = this.way, q = w.way(end ? 1 : this.along.at(t).k), r = this.spin, late = r.run && r.time() < r.N / 60, over = late ? r.at(r.time()) : { z: 0, x: 0, y: 0 };
      const z = end ? w.to.z : Math.log(this.w / q.w), x = end ? w.to.x : w.x + w.ux * q.u, y = end ? w.to.y : w.y + w.uy * q.u, s = Math.exp(z + over.z);
      Object.assign(c, { z: z + over.z, x: x + over.x / s, y: y + over.y / s });
      if (end && !late) {
        this.mode = '';
        Object.assign(c, w.to);
      }
    }
    /** Led by the wheel, or let go by the hand: the ground stays under the pointer, and glides out. */
    stepFree(dt) {
      const c = this.cam, v = this.speed, W = 13, y = c.z - this.zoomTo, e = Math.exp(-W * dt), q = v.z + W * y, g = (!this.holding && this.under) || this.at(...this.hand);
      c.z = this.zoomTo + (y + q * dt) * e;
      const speed = (v.z - W * q * dt) * e, s = this.s;
      if (this.slide && !this.holding) {
        const there = Math.abs(c.z - this.zoomTo) < 0.0006 && Math.abs(speed) < 0.006;
        if (there) {
          this.mode = '';
          c.z = this.zoomTo;
        }
        [c.x, c.y] = this.slid(c.z);
        if (there) this.slide = null;
        v.z = speed;
        return;
      }
      c.x = g[0] - (this.hand[0] - this.w / 2) / s;
      c.y = g[1] - (this.hand[1] - this.h / 2) / s;
      if (!this.holding) {
        this.glide = this.glide.map(n => n * Math.exp(-dt / 0.32));
        const move = this.glide.map(n => n * dt / s);
        c.x += move[0];
        c.y += move[1];
        if (this.under) {
          this.under = [this.under[0] + move[0], this.under[1] + move[1]];
          const [x, yy] = this.held(c.x, c.y, s), b = 1 - Math.exp(-dt * 14);
          this.off = [this.off[0] + (x - c.x - this.off[0]) * b, this.off[1] + (yy - c.y - this.off[1]) * b];
          c.x += this.off[0];
          c.y += this.off[1];
        }
        const [x, yy] = this.held(c.x, c.y, s), b = this.under ? 0 : 1 - Math.exp(-dt * 10);
        if (Math.abs(x - c.x) > 1e-3) {
          c.x += (x - c.x) * b;
          this.glide[0] *= 0.8;
        }
        if (Math.abs(yy - c.y) > 1e-3) {
          c.y += (yy - c.y) * b;
          this.glide[1] *= 0.8;
        }
        if (Math.abs(c.z - this.zoomTo) < 0.0006 && Math.abs(speed) < 0.006 && Math.hypot(...this.glide) < 4 && Math.hypot((x - c.x) * s, (yy - c.y) * s) < 0.15) {
          this.mode = '';
          c.z = this.zoomTo;
          this.glide = [0, 0];
        }
      }
      v.z = speed;
    }
    /** It stops where it is. */
    halt() {
      this.mode = '';
      this.slide = null;
      this.holding = false;
      this.landed();
    }
    landed() {
      this.speed = { z: 0, x: 0, y: 0 };
      this.goal = { s: this.s, x: this.cam.x, y: this.cam.y };
      this.put(true);
      this.refresh();
      this.tell.rest();
    }
    go() {
      if (this.raf) return;
      this.last = null;
      const frame = () => {
        this.raf = 0;
        const t = clock(), dt = this.last == null ? 1 / 60 : Math.min(0.05, (t - this.last) / 1000);
        this.last = t;
        if (this.mode) this.step(dt);
        if (this.mode) this.put(false);
        if (this.mode || this.holding) this.raf = root.requestAnimationFrame(frame);
      };
      this.raf = root.requestAnimationFrame(frame);
    }
    /** The only work of a frame: where the world is, and where the names are. */
    put(standing) {
      const s = this.s, d = this.dpr, whole = v => Math.round(v * d) / d;
      let x = this.w / 2 - this.cam.x * s, y = this.h / 2 - this.cam.y * s;
      if (standing) [x, y] = [whole(x), whole(y)];
      this.world.style.transform = `translate3d(${x.toFixed(3)}px,${y.toFixed(3)}px,0) scale(${s.toFixed(6)})`;
      for (const n of this.names.values()) {
        if (!n.text) continue;
        const [dx, dy] = n.off || [0, 0], X = (n.g.sheet[0] + dx) * s + x + 1 + (n.aside || 0), Y = (n.g.sheet[1] + dy) * s + y - n.up, seen = X < this.w && X + n.w > 0 && Y > -16 && Y < this.h - this.foot;
        if (seen) n.el.style.transform = `translate3d(${standing ? whole(X) : X.toFixed(2)}px,${standing ? whole(Y) : Y.toFixed(2)}px,0)`;
        else if (n.seen !== false) n.el.style.transform = 'translate3d(-999px,0,0)';
        n.seen = seen;
      }
      for (const { el, mid } of this.signs.values()) el.style.transform = `translate3d(${(mid[0] * s + x).toFixed(2)}px,${(mid[1] * s + y).toFixed(2)}px,0)`;
      if (this.film) this.film.draw();
    }
    /** A leak's sign over the middle of its beds, while the Map says how the water stands. */
    leaking() {
      const Care = root.LRFMapCare, now = this.arena || this.front ? [] : Care.signs(this.ask);
      for (const [id, { el }] of this.signs) if (!now.some(m => m.id === id)) {
        el.remove();
        this.signs.delete(id);
      }
      for (const m of now) {
        const q = m.beds.map(b => this.lay.bed(b.id).q), x = Math.min(...q.map(a => a[0])), y = Math.min(...q.map(a => a[1])), mid = [(x + Math.max(...q.map(a => a[0] + a[2]))) / 2, (y + Math.max(...q.map(a => a[1] + a[3]))) / 2], was = this.signs.get(m.id);
        if (was && was.verdict === m.verdict) was.mid = mid;
        else {
          const el = h('div', m.marker(() => Care.pressed(m.id)));
          el.addEventListener('pointerdown', p => p.stopPropagation());   // or the hand would take hold of the farm under it
          if (was) was.el.replaceWith(el);
          else this.leaks.append(el);
          this.signs.set(m.id, { el, mid, verdict: m.verdict });
        }
      }
      this.put(!this.mode);
    }

    // ── hands: wheel, mouse, one finger, two. The ground stays under the hand; let go, it glides out ──
    hands() {
      const el = this.host, fingers = new Map(), at = p => {
        const r = el.getBoundingClientRect();
        return [p.clientX - r.left, p.clientY - r.top];
      };
      const middle = () => [...fingers.values()].reduce((n, p) => [n[0] + p[0] / fingers.size, n[1] + p[1] / fingers.size], [0, 0]);
      const gap = () => {
        const [a, b] = [...fingers.values()];
        return Math.hypot(a[0] - b[0], a[1] - b[1]);
      };
      el.addEventListener('wheel', p => {
        p.preventDefault();
        if (held) return;
        const d = p.deltaMode === 1 ? p.deltaY * 16 : p.deltaY;
        this.tell.point(null);
        this.zoomBy(-clamp(d, -140, 140) * (p.ctrlKey ? 0.011 : 0.0032), ...at(p), true);
      }, { passive: false });
      let moved = 0, t = 0, speed = [0, 0], began = null, held = null;   // held: what the hand took off the farm instead of moving it (js/mapmove.js, js/maparrange.js)
      const enough = p => moved >= (p.pointerType === 'touch' ? 12 : 5);
      el.addEventListener('pointerdown', p => {
        el.setPointerCapture(p.pointerId);
        fingers.set(p.pointerId, at(p));
        moved = fingers.size === 1 ? 0 : 99;
        began = fingers.size === 1 ? at(p) : null;
        speed = [0, 0];
        t = p.timeStamp;
      });
      /** What was pulled elsewhere (out of an opened garden) goes on in this hand: make(at) gives what holds it. */
      this.adopt = (p, make) => {
        const taken = make(at(p));
        if (!taken) return;
        el.setPointerCapture(p.pointerId);
        fingers.set(p.pointerId, at(p));
        moved = 99;
        held = taken;
      };
      el.addEventListener('pointermove', p => {
        if (!fingers.has(p.pointerId)) {
          if (!this.mode && p.pointerType === 'mouse') this.tell.point(at(p));
          return;
        }
        if (held) {
          fingers.set(p.pointerId, at(p));
          held.move(at(p), p);
          return;
        }
        const a = middle(), apart = fingers.size > 1 ? gap() : 0, first = !enough(p);
        fingers.set(p.pointerId, at(p));
        const b = middle(), c = this.cam;
        moved += Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (!enough(p)) return;
        if (first && began && p.pointerType !== 'touch' && (p.buttons & 1) && !this.mode) {
          held = this.tell.take(began, at(p), p);
          if (held) {
            this.tell.point(null);
            return;
          }
        }
        this.tell.point(null);
        if (this.mode !== 'free' || !this.holding) {
          Object.assign(this, { mode: 'free', zoomTo: c.z, speed: { z: 0, x: 0, y: 0 }, holding: true, under: null, slide: null, glide: [0, 0], hand: b });
          this.tell.hand();
          el.dataset.held = '';
        }
        const s = this.s, dt = Math.max(1, p.timeStamp - t) / 1000, [x, y] = this.held(c.x, c.y, s), soft = over => 1 / (1 + Math.abs(over) * s / 70);
        t = p.timeStamp;
        let dx = a[0] - b[0], dy = a[1] - b[1];
        if ((c.x - x) * dx > 0) dx *= soft(c.x - x);
        if ((c.y - y) * dy > 0) dy *= soft(c.y - y);
        c.x += dx / s;
        c.y += dy / s;
        speed = [speed[0] * 0.6 + dx / dt * 0.4, speed[1] * 0.6 + dy / dt * 0.4];
        if (fingers.size > 1) {
          const g = this.at(...b), z = clamp(c.z + Math.log(gap() / apart), Math.log(this.least()) - 0.15, Math.log(this.most) + 0.15);
          c.z = z;
          c.x = g[0] - (b[0] - this.w / 2) / this.s;
          c.y = g[1] - (b[1] - this.h / 2) / this.s;
          this.zoomTo = z;
        }
        this.hand = b;
        this.go();
      });
      const up = p => {
        if (!fingers.delete(p.pointerId) || fingers.size) return;
        if (held) {
          const taken = held;
          held = null;
          taken.drop(at(p), p.type === 'pointerup', p);
          return;
        }
        const was = this.holding, late = still() || p.timeStamp - t > 90;
        this.holding = false;
        delete el.dataset.held;
        if (!enough(p) && p.type === 'pointerup' && !p.button) this.tell.press(at(p));
        if (!enough(p) || !was) return;
        this.glide = late ? [0, 0] : speed.map(v => clamp(v, -3200, 3200));
        this.zoomTo = clamp(this.cam.z, Math.log(this.least()), Math.log(this.most));
        this.go();
      };
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', up);
      el.addEventListener('pointerleave', () => this.tell.point(null));
    }

    // ── pictures ──
    /** and: what else gives way to it, an element of the same place. */
    show(host, picture, box, fade, and = []) {
      const w = picture.width, tall = picture.height, c = hold(NEAR.take(), picture), old = [...host.children].filter(e => e.style.zIndex === '1');
      c.style.cssText = `width:${w}px;height:${tall}px;z-index:1;transform:translate3d(${box[0]}px,${box[1]}px,0) scale(${box[2] / w},${box[3] / tall})`;
      host.append(c);
      const ended = still() || !fade ? Promise.resolve() : cross(c, [...old, ...and], fade);
      clearAfter(old, ended);
      return { c, ended };
    }
    /** The same, and the new one runs along the beds from their photos to their feet. */
    unrollIn(host, picture, box, upright) {
      const old = [...host.children], w = picture.width, tall = picture.height;   // read first: a picture that has been handed to a canvas has no size left
      const c = hold(NEAR.take(), picture), inner = h('div', c), outer = h('div.np-window', inner);
      c.style.cssText = `width:${w}px;height:${tall}px;transform:scale(${box[2] / w},${box[3] / tall})`;
      outer.style.cssText = `width:${box[2]}px;height:${box[3]}px;z-index:1;transform:translate3d(${box[0]}px,${box[1]}px,0)`;
      host.append(outer);
      clearAfter(old, slide({ outer, inner }, box, upright, 0).finished);
    }
    /**
     * Another question: every garden's answer is made first, then all of them come together. The new word and its green run along each bed from the
     * photo to the foot, one garden after the other across the farm.
     */
    setAsk(ask) {
      if (this.ask === ask) return;
      this.ask = ask;
      if (still()) {
        this.refresh();
        return;
      }
      const sweep = this.sweep = { due: 0, list: [] };
      this.refresh();
      this.sweep = null;
      if (sweep.due) later(900, () => this.unroll(sweep));
    }
    unroll(sweep) {
      if (sweep.done) return;
      sweep.done = true;
      const x = sweep.list.map(l => l.x), a = Math.min(...x), b = Math.max(...x);
      for (const l of sweep.list) later(300 * (l.x - a) / Math.max(1, b - a), () => l.come(0));
    }
    /** Which beds change between two days, and how. A leap over so many days that most of the farm changes is one soft change instead. */
    changed(from, to) {
      if (!this.studio.apart || still() || !from || from.day === to.day || from.ask !== this.ask || from.front || to.front) return new Map();
      const out = new Map();
      for (const [id, [now, what]] of to.marks) {
        const [was, before] = from.marks.get(id) || [0, ''];
        if (now !== was || what !== before) out.set(id, now ? {} : was ? { back: true } : { flat: true });
      }
      return out.size > 40 ? new Map() : out;
    }
    setFront(of) {
      this.frontOf = of;
      this.refresh();
    }
    refresh() {
      if (!this.lay || !this.lay.gardens.length) return;
      this.front = this.frontOf ? this.frontOf(this.day) : null;
      if (this.asleep) return;
      this.leaking();
      if (this.film) {
        this.before = null;
        this.name(this.goal.s);
        return;
      }
      const home = this.home(), to = this.goal, near = Math.abs(to.s / home.s - 1) > 0.003, w = this.w / 2 / to.s, tall = this.h / 2 / to.s, sweep = this.sweep;
      const today = { day: this.day, ask: this.ask, front: !!this.front, marks: this.before && this.before.day === this.day ? this.before.marks : this.say.marks(this.day) }, change = this.changed(this.before, today);
      this.before = today;
      for (const [id, G] of this.gardens) {
        const g = G.g, q = g.sheet, seen = q[0] < to.x + w && q[0] + q[2] > to.x - w && q[1] < to.y + tall && q[1] + q[3] > to.y - tall, { spec, key } = this.say.garden(g, this.day, this.ask, this.front);
        const upright = g.kind !== 'crates' && !(g.beds[0] || {}).level, roll = (box, come, plain) => {
          if (!sweep || sweep.done) {
            plain();
            return;
          }
          sweep.list.push({ x: box[0], come });
          if (sweep.list.length >= sweep.due) this.unroll(sweep);
        };
        const close = this.beside(g, home.s), stands = `${key}|${home.s.toFixed(4)}|${this.dpr}|${this.photos || 0}|${q}|${this.studio.ground}|${close.join(';')}`;
        if (G.stands !== stands) {
          const swept = sweep && !G.hidden && G.drawn, ids = g.kind !== 'towers' && G.spec && G.drawn && !G.hidden && !swept && G.scale === home.s ? g.beds.filter(b => change.has(b.id)).map(b => b.id) : [], run = ids.length ? { was: G.spec, ids } : null;
          if (swept) sweep.due++;
          Object.assign(G, { stands, spec, scale: home.s });
          this.studio.ask(`farm ${id}`, { spec, S: home.s, dpr: this.dpr, near: close, run }, near ? (seen ? 4 : 6) : 2, (picture, box, pieces) => {
            if (G.sent) {
              G.pair.put(picture, box);
              Object.assign(G, { drawn: true, shown: stands });
              this.comes(G, id);
              if (near) this.refresh();
              return;
            }
            const plain = () => {
              if (pieces && !G.hidden) this.runs(G, pieces, box, home.s, change);
              G.pair.put(picture, box, { fade: G.hidden ? 0 : !G.drawn ? LEN.light : pieces ? LEN.small : LEN.bed });
              G.drawn = true;
              G.shown = stands;
            };
            // a later question or day has been asked since: its own picture is on the way, and this one must not lie over it
            if (swept) roll(box, wait => {
              if (G.stands !== stands) return;
              G.pair.put(picture, box, { run: wait, upright });
              G.shown = stands;
            }, plain);
            else plain();
          });
        }
        if (near && seen && !G.sent) this.nearer(G, id, spec, `${stands}|${to.s.toFixed(4)}`);
        else if (G.close) this.farther(G, id);
      }
      this.name(to.s);
    }
    /** The gardens that stand so close to this one that its light would fall on them. */
    beside(g, s) {
      const [x, y, w, tall] = g.sheet, far = 36 / s;
      return this.lay.gardens.filter(o => o !== g && o.sheet[0] < x + w + far && o.sheet[0] + o.sheet[2] > x - far && o.sheet[1] < y + tall + far && o.sheet[1] + o.sheet[3] > y - far).map(o => o.sheet);
    }
    /** At any scale but the whole farm's own, a garden has a second picture, made for exactly the scale the camera is going to: a stretched one has soft letters. The far one rests while it lies over it. */
    nearer(G, id, spec, close) {
      if (G.close === close) return;
      const had = !!G.top;
      G.close = close;
      this.studio.ask(`near ${id}`, { spec, S: this.goal.s, dpr: this.dpr, near: this.beside(G.g, this.goal.s) }, 3, (picture, box) => {
        if (G.close !== close) return;
        const { c: top, ended } = this.show(G.el, picture, box, had && !this.mode ? 0.2 : 0.32, G.hidden ? [] : [G.pair.el]);
        G.top = top;
        ended.then(() => {
          if (G.top === top) this.showFar(G, false);
        });
      });
    }
    farther(G, id) {
      G.close = null;
      G.top = null;
      this.showFar(G, true);
      this.studio.drop(`near ${id}`);
      const gone = [...G.el.children].filter(e => e.style.zIndex === '1');
      for (const c of gone) c.style.zIndex = 2;
      clearAfter(gone, gone.length && !still() ? cross(G.pair.el, gone, 0.38) : Promise.resolve());
    }
    showFar(G, on) {
      G.hidden = !on;
      quiet(G.pair.el);
      G.pair.el.style.visibility = on ? '' : 'hidden';
    }
    /** Each bed that changes does it by itself, over its garden's new picture. */
    runs(G, pieces, box, s, change) {
      if (!G.over) {
        G.over = h('div.np-over');
        G.el.append(G.over);
      }
      if (G.over.childElementCount + pieces.length / 2 > 26) return;
      G.over.style.transform = `translate(${box[0]}px,${box[1]}px) scale(${1 / s})`;
      const beds = new Map(), d = this.dpr;
      for (const p of pieces) beds.set(p.id, { ...beds.get(p.id), [p.kind]: p });
      const small = p => {
        const c = hold(SMALL.take(), p.c);
        c.style.cssText = `left:0;top:0;width:${p.box[2]}px;height:${p.box[3]}px`;
        return c;
      };
      for (const [id, { old, new: now }] of beds) {
        const how = change.get(id) || {}, a = small(now), b = small(old), q = now.box.map((v, i) => (i < 2 ? Math.round((v - 0) * d) / d : v));
        runBed(G.over, how.back ? b : a, how.back ? a : b, q, how);
      }
    }
    /** Once, when the first pictures stand: every garden's second canvas, and a few for near pictures. */
    ready() {
      const s = this.home().s;
      for (const [id, G] of this.gardens) this.studio.ask(`ready ${id}`, { spec: G.spec, S: s, dpr: this.dpr, near: this.beside(G.g, s) }, 8, (picture, box) => G.pair.warm(picture, box));
      return SMALL.ready(120).then(() => NEAR.ready(10));
    }
    /**
     * A garden's name, always over it, and its count where there is room before the next name on its line. Where two gardens want the
     * same room the larger one's name is written and the smaller one's gives way: a name cut to a few letters names nothing, and one
     * laid over another garden reads as that garden's.
     */
    name(s) {
      const far = s < 2, scale = far ? this.home().s : s, area = g => g.sheet[2] * g.sheet[3], done = new Set(), gone = new Set();
      let any = false;
      for (const n of [...this.names.values()].sort((a, b) => area(b.g) - area(a.g))) {
        const q = n.g.sheet, up = this.nameUp(n.g, scale), line = q[1] - (up - 8) / scale, high = g => g.sheet[1] * scale - this.nameUp(g, scale), beside = g => Math.abs(g.sheet[1] - q[1]) < 9 || Math.abs(high(g) - high(n.g)) < 17, after = this.lay.gardens.filter(g => g !== n.g && g.sheet[0] > q[0]), named = after.filter(beside), [bold, thin] = [16, 15], size = t => Draw.width(t, bold, 600);
        // a name centered over its house may begin before the house does
        const begins = g => g.sheet[0] * scale + (done.has(g) && this.names.get(g.id)?.w ? Math.min(0, this.names.get(g.id).aside || 0) : 0);
        const upTo = list => (list.length ? Math.min(...list.map(begins)) - q[0] * scale - 10 : Math.max(q[2] * scale, this.screenRoom(q, scale)));
        const covers = g => g.sheet[1] < line + 5 / scale && g.sheet[1] + g.sheet[3] > line - 5 / scale, across = after.filter(covers);
        // a name with no room says less of itself (js/maplay.js), then takes the room of a smaller neighbor's name
        const says = this.lay.says(n.g), whole = room => says.find(t => size(t) <= room);
        let room = [...named, ...across], edge = upTo(room), text = whole(edge), aside = 0;
        // a name wider than its house stands over its middle, or as near to that as the free ground on both sides lets it
        if (n.g.house) {
          const W = q[2] * scale, before = this.lay.gardens.filter(g => g !== n.g && g.sheet[0] <= q[0] && (covers(g) || beside(g)));
          const by = g => this.names.get(g.id), starts = g => g.sheet[0] * scale;
          // where the garden to the left and its name end; one not yet named keeps room for its shortest name
          const ends = g => Math.max(starts(g) + (covers(g) ? g.sheet[2] * scale : 0), done.has(g) && by(g) ? starts(g) + (by(g).aside || 0) + by(g).w : Math.min(starts(n.g) - 8, starts(g) + size(this.lay.says(g).at(-1))));
          const from = Math.max(far ? this.home().x * scale - this.w / 2 + 2 : -Infinity, ...before.map(ends));
          const left = from + 8 - q[0] * scale, place = t => (size(t) <= W ? 0 : Math.min(0, Math.max(left, Math.min((W - size(t)) / 2, edge - size(t)))));
          const fits = says.find(t => place(t) + size(t) <= edge && (size(t) <= W || (place(t) >= left && place(t) + size(t) >= W)));
          if (fits) [text, aside] = [fits, Math.floor(place(fits))];
        }
        if (!text && named.length) {
          room = [...named.filter(g => done.has(g)), ...across];
          edge = upTo(room);
          text = whole(edge);
          if (text) for (const g of named) if (!done.has(g) && (g.sheet[0] - q[0]) * scale - 10 < size(text)) gone.add(g);
        }
        const under = this.lay.gardens.some(g => g !== n.g && area(g) > area(n.g) && g.sheet[0] <= q[0] && g.sheet[0] + g.sheet[2] > q[0] && covers(g));
        // what stops it short: the nearest garden to its right. One already named is the larger of the two
        const wall = room.reduce((a, g) => (a && a.sheet[0] <= g.sheet[0] ? a : g), null);
        // under a larger garden only counts from far off: gardens that touch would otherwise hold the name back at every zoom
        let way = gone.has(n.g) || (far && under) || (!text && done.has(wall));
        done.add(n.g);
        text = text || n.g.name;
        while (text.length > 2 && aside + size(text) > edge) text = `${text.replace(/…$/, '').slice(0, -1).trim()}…`;
        if (far && /^.{1,6}…$/.test(text)) way = true;
        const next = named.length ? Math.min(edge, upTo(named)) : edge;   // the count never takes a neighbor's room, as a name may
        const count = this.arena || way ? '' : this.say.name(n.g, this.day, this.front ? 'name' : this.ask).find(t => aside + size(text) + 7 + Draw.width(t, thin, 400) <= next) || '', hot = !!count && !this.front && root.LRFMapCare.is(this.ask) && root.LRFMapCare.hot(n.g, this.ask), leak = hot && root.LRFMapCare.leaking(n.g, this.ask), key = `${text}|${count}|${bold}|${way}|${aside}|${up}|${hot}|${leak}`;
        if (n.key === key) continue;
        any = true;
        Object.assign(n, { key, text, aside, up, w: way ? 0 : size(text) + (count ? 7 + Draw.width(count, thin, 400) : 0) });
        n.el.replaceChildren(h('b', text), ...(count ? [h('span', hot ? { [leak ? 'data-leak' : 'data-hot']: '' } : null, count)] : []));
        n.el.toggleAttribute('data-gave-way', way);
      }
      if (any) this.put(!this.mode);
    }
    /** How far a name stands above its garden: over a roof a little higher, where the garden above leaves room. */
    nameUp(g, scale) {
      if (!g.house || !g.above) return g.house ? 29 : 23;
      const [room, house] = g.above;
      return clamp(Math.floor(room * scale) - (house ? 7 : 1), 23, 29);
    }
    /** With no garden after it on its line, a name may run to the edge of the page. */
    screenRoom(q, scale) {
      const H = this.home();
      return (H.x - q[0]) * scale + this.w / 2 - 12;
    }

    // ── the day ──
    setDay(day) {
      this.exact = clamp(day, 0, this.say.days - 1);
      const whole = Math.round(this.exact);
      if (whole !== this.day) {
        this.day = whole;
        this.refresh();
        this.tell.day(whole);
      }
      this.tell.mark(this.exact);
    }
    /** The season runs by itself, ten days a second unless it is told another pace; each garden's new picture comes in softly as its beds change. */
    play(from, to, PACE = 10) {
      const t0 = clock(), GATHER = 0.8;
      this.playing = true;
      const frame = () => {
        if (!this.playing) return;
        const t = (clock() - t0) / 1000, day = from + (t < GATHER ? PACE * t * t / 2 / GATHER : PACE * (t - GATHER / 2));
        this.setDay(Math.min(day, to));
        if (day >= to) this.stop();
        else this.beat = root.requestAnimationFrame(frame);
      };
      frame();
    }
    stop() {
      if (!this.playing) return;
      this.playing = false;
      root.cancelAnimationFrame(this.beat);
      this.setDay(Math.round(this.exact));
      this.tell.stop();
    }
    resize() {
      if (this.asleep) return;
      const was = [this.w, this.h, this.dpr], home = this.lay && this.lay.box ? this.home() : null, far = home && this.goal.s <= home.s * 1.05;
      this.size();
      if (!this.w || !home || was.join() === [this.w, this.h, this.dpr].join()) return;
      if (far) this.stand(this.home());
      else {
        const [x, y] = this.held(this.cam.x, this.cam.y, this.s);
        this.stand({ s: this.s, x, y });
      }
      this.refresh();
    }
  }
  root.LRFMapView = { View, SMALL, hold, clearOut };
})(window);
