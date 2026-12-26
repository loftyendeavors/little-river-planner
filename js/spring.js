/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Springs: movement that can be turned round at any moment (#1389, carried over from the Map he kept on December 25, 2026).
 *
 * One spring for everything: critically damped, so it never swings past; three in a row, so it starts softly as well as it ends. Where a
 * thing is, how fast it goes and how that speed is changing are known at every moment, so a new press carries on from there.
 *
 *   const s = new LRFSpring.Spring({ k: 0 }, [[element, v => ({ transform: … })], v => draw(v)]);
 *   s.go({ k: 1 }, { d: LRFSpring.LEN.small })     goes there; o.from, o.speed: start elsewhere or at another speed; o.done when it stands
 *   s.set({ k: 0 })                                stands there at once
 *   s.now(), s.at(t), s.time()                     where it is now, where it is t seconds after its start, how long it has run
 *
 * A part given as [element, numbers => style] is handed to the browser's compositor as a finished animation; a part given as a function
 * draws, and is called every frame. How long things take is all here, in LEN. With less motion asked for, a thing stands where it goes.
 */
(function (root) {
  'use strict';
  /** Seconds. The hand is answered in press and bed; light needs a little longer, so that it is seen to travel; a garden opens in garden. */
  const LEN = { press: 0.1, bed: 0.2, light: 0.24, small: 0.36, dusk: 0.42, page: 0.5, garden: 0.62, grow: 0.62, far: 0.7 };
  /** How many springs in a row, and the pace at which each kind has all but arrived. */
  const PACE = { 2: 6.638, 3: 8.406, 4: 10.045 };
  const FACTORIAL = [1, 1, 2, 6], BINOMIAL = [[1], [1, 1], [1, 2, 1], [1, 3, 3, 1]];
  const less = root.matchMedia('(prefers-reduced-motion: reduce)');
  /** Has the computer been asked for less motion? */
  const still = () => less.matches;

  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const smooth = v => clamp(v) * clamp(v) * (3 - 2 * clamp(v));
  const round3 = v => Math.round(v * 1000) / 1000 || 0;
  const lerp = (a, b, t) => a + (b - a) * t;
  const round5 = v => Math.round(v * 1e5) / 1e5 || 0;
  const move = (x, y, scale) => `translate(${round3(x)}px,${round3(y)}px)${scale == null ? '' : ` scale(${round5(scale)})`}`;
  const clock = () => performance.now();

  /** Something to do a little later. `drop` takes it back. */
  function later(ms, act) {
    const job = { act };
    job.id = root.setTimeout(() => {
      const run = job.act;
      job.act = null;
      if (run) run();
    }, ms);
    return job;
  }
  function drop(job) {
    if (!job) return;
    job.act = null;
    root.clearTimeout(job.id);
  }

  /** What is too small to see: a third of a tenth of a pixel for a place or a size, less for a share or a scale. */
  const PIXELS = /^[xyltrbp]$/;
  const unseen = name => (PIXELS.test(name) ? 0.03 : 0.0006);
  /** One thing's way, frame by frame. While it can't be seen, two points are enough. */
  function frames(places, style) {
    const n = places.length - 1, all = places.map((v, i) => ({ ...style(v), offset: i / n }));
    return all.filter((k, i) => !i || i === n || k.opacity !== '0' || all[i - 1].opacity !== '0' || all[i + 1].opacity !== '0');
  }

  class Spring {
    constructor(numbers, parts = []) {
      this.v = { ...numbers };
      this.q = {};
      this.parts = parts.filter(p => Array.isArray(p));
      this.draws = parts.filter(p => typeof p === 'function');
      this.playing = [];
      this.run = false;
      this.wait = 0;
      this.show(this.v);
    }
    time() {
      const a = this.playing[0];
      return Math.max(0, (a ? a.currentTime || 0 : clock() - this.t0) / 1000 - this.wait);
    }
    /** Value, speed, change of speed and its change, of one number, t seconds after the start. */
    motion(name, t) {
      const { P, w } = this.q[name], e = Math.exp(-w * t), out = [];
      let p = P.slice();
      for (let i = 0; i < 4; i++) {
        let sum = 0;
        for (let k = p.length - 1; k >= 0; k--) sum = sum * t + p[k];
        out.push(e * sum);
        p = p.map((v, k) => (p[k + 1] || 0) * (k + 1) - w * v);
      }
      out[0] += this.v[name];
      return out;
    }
    moving(name) {
      return this.run && this.q[name] ? this.motion(name, this.time()) : [this.v[name], 0, 0, 0];
    }
    at(t) {
      const out = {};
      for (const name in this.v) {
        const q = this.q[name];
        let sum = 0;
        if (q) for (let k = q.P.length - 1; k >= 0; k--) sum = sum * t + q.P[k];
        out[name] = q ? this.v[name] + Math.exp(-q.w * t) * sum : this.v[name];
      }
      return out;
    }
    now() {
      return this.run ? this.at(this.time()) : { ...this.v };
    }
    show(v) {
      for (const [el, style] of this.parts) Object.assign(el.style, style(v));
      for (const draw of this.draws) draw(v);
    }
    halt() {
      for (const a of this.playing) a.cancel();
      this.playing = [];
      this.run = false;
      root.cancelAnimationFrame(this.raf);
    }
    set(v) {
      this.halt();
      Object.assign(this.v, v);
      this.show(this.v);
    }
    /**
     * o.d: how long, in seconds; o.each: its own length for one of the numbers; o.springs: how many in a row (2 answers sooner than 3);
     * o.wait: seconds before it starts; o.near: a share of what can be seen, for a thing whose last hundredth of a pixel shows.
     */
    go(to, o = {}) {
      const n = o.springs || 3, start = {}, old = this.playing;
      for (const name in this.v) {
        start[name] = this.moving(name);
        if (o.from && name in o.from) start[name] = [o.from[name], 0, 0, 0];
        if (o.speed && name in o.speed) start[name] = [start[name][0], o.speed[name], 0, 0];
      }
      root.cancelAnimationFrame(this.raf);
      Object.assign(this.v, to);
      this.q = {};
      let any = false;
      for (const name in this.v) {
        const w = PACE[n] / ((o.each && o.each[name]) || o.d || LEN.page), y = [start[name][0] - this.v[name], ...start[name].slice(1)], P = [];
        for (let k = 0; k < n; k++) {
          let sum = 0;
          for (let j = 0; j <= k; j++) sum += BINOMIAL[k][j] * w ** (k - j) * y[j];
          P.push(sum / FACTORIAL[k]);
        }
        this.q[name] = { P, w };
        if (Math.abs(y[0]) > unseen(name) || Math.abs(y[1]) > unseen(name) * 30) any = true;
      }
      const turn = this.turn = {};
      const arrive = () => {
        if (this.turn !== turn) return;
        this.halt();
        this.show(this.v);
        if (o.done) o.done();
      };
      if (still() || !any) {
        this.playing = [];
        this.run = false;
        for (const a of old) a.cancel();
        this.show(this.v);
        if (o.done) o.done();
        return this;
      }
      this.N = this.length(o.near || 1);
      this.wait = o.wait || 0;
      this.run = true;
      this.t0 = clock();
      if (this.parts.length) {
        const places = [];
        for (let i = 0; i < this.N; i++) places.push(this.at(i / 60));
        places.push(this.v);
        this.playing = this.parts.map(([el, style]) => el.animate(frames(places, style), { duration: this.N / 60 * 1000, delay: this.wait * 1000, fill: 'backwards', easing: 'linear' }));
        // turned round in the middle: the picture on the screen is already this one, so it goes on with the next, or it would stand still for a frame
        if (old.length && !this.wait) for (const a of this.playing) a.currentTime = 1000 / 60;
        this.show(this.v);
        this.playing[0].finished.then(arrive, () => {});
      }
      for (const a of old) a.cancel();
      if (this.draws.length) {
        this.end = this.parts.length ? null : arrive;
        this.frame();
      }
      return this;
    }
    /** How many sixtieths of a second until every number has arrived and stands. */
    length(near) {
      let n = 6;
      const there = name => {
        const [place, speed] = this.motion(name, n / 60), small = unseen(name) * near;
        return Math.abs(place - this.v[name]) < small && Math.abs(speed) < small * 40;
      };
      while (n < 200 && !Object.keys(this.v).every(there)) n++;
      return n;
    }
    frame() {
      if (!this.run) return;
      const t = this.time();
      if (t >= this.N / 60) {
        if (this.end) this.end();
        return;
      }
      const v = this.at(t);
      for (const draw of this.draws) draw(v);
      root.cancelAnimationFrame(this.raf);
      this.raf = root.requestAnimationFrame(() => this.frame());
    }
  }

  root.LRFSpring = { Spring, LEN, still, later, drop, clock, clamp, smooth, lerp, round3, round5, move };
})(window);
