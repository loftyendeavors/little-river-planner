/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Pointing at a bed on the Map (#1389): a line and a tray.
 *
 * The line: on the bed a press would pick, at once, a little off it so that it shows on a white bed too. It does not travel.
 * The tray: the ground under all beds of one variety that lie side by side is another tone, so they stand together. It stands still while the
 * hand moves among them, and flows over to the next group. A bed alone has none, only its line. Where the variety grows elsewhere, a fainter
 * tray comes once the hand rests. Nothing lies on a bed: its color and its words stay as they are.
 *
 * A picked bed keeps its color and its line, a little stronger than the one under the hand; the others step back behind it while its card is
 * open. While it is, only the line goes with the hand: nothing else on the page fades or moves, however many beds the hand goes over.
 *
 *   const pointer = new LRFMapPoint.Pointer(host, { place: id => [x, y, w, h], garden: id => its garden, bedsOf: garden => its beds, large })
 *   pointer.to(id, kin, pick, kept)   kin: the other beds of the same variety. pick: its card is open. null: at none. large: in an opened garden.
 *                                 kept: the bed whose card is open, when the hand is elsewhere
 *   pointer.press(id), pointer.release()     the line gives a little under the finger, and comes back
 *   pointer.group(id, kin)  the ids that share its tray
 */
(function (root) {
  'use strict';
  const { Spring, still, later, drop, clamp, round3 } = root.LRFSpring;
  const h = root.LRFUI.h;
  const CORNER = 0.2, REACH = 4.5, LARGE = 9, SHADE = 0.62;
  const around = boxes => {
    const x = Math.min(...boxes.map(q => q[0])), y = Math.min(...boxes.map(q => q[1]));
    return [x, y, Math.max(...boxes.map(q => q[0] + q[2])) - x, Math.max(...boxes.map(q => q[1] + q[3])) - y];
  };
  /** Two beds belong together when they lie side by side or end to end, no more than a bed's thickness apart. */
  function besides(a, b, thick) {
    const dx = Math.max(a[0], b[0]) - Math.min(a[0] + a[2], b[0] + b[2]), dy = Math.max(a[1], b[1]) - Math.min(a[1] + a[3], b[1] + b[3]);
    return (dx <= thick && dy < -3) || (dy <= thick && dx < -3);
  }
  const thin = q => Math.min(q[2], q[3]), corner = q => thin(q) * CORNER;
  /** A box with round corners, as a path. */
  function rounded(x, y, w, tall, r) {
    const n = v => round3(v), arc = (a, b) => `a${n(r)} ${n(r)} 0 0 1 ${n(a)} ${n(b)}`;
    return `M${n(x + r)} ${n(y)}h${n(w - 2 * r)}${arc(r, r)}v${n(tall - 2 * r)}${arc(-r, r)}h${n(2 * r - w)}${arc(-r, -r)}v${n(2 * r - tall)}${arc(r, -r)}z`;
  }

  class Pointer {
    constructor(host, asks) {
      this.asks = asks;
      this.tray = h('i.np-map-under');
      this.edges = [h('i.np-line-on'), h('i.np-line-on')];
      this.chosen = h('i.np-line-on', { dataset: { pick: '' } });
      this.shades = [h('i.np-shade'), h('i.np-shade')];
      this.el = h('div.np-pointer', { 'aria-hidden': 'true' }, this.shades, this.tray, this.edges, this.chosen);
      this.reach = asks.large ? LARGE : REACH;
      host.prepend(this.el);
      Object.assign(this, { on: null, pick: false, kept: null, dimmed: null, shaded: false, key: null, at: 0, shade: 0, far: [], apart: [], gardens: [], bed: 20 });
      const redraw = () => this.soon();
      // l t r b: the tray's sides; p: how far it reaches past the beds; a: 1 for a bed alone; o: how much it shows
      this.sides = new Spring({ l: 0, t: 0, r: 0, b: 0, p: 0, a: 0 }, [redraw]);
      this.shows = new Spring({ o: 0 }, [redraw]);
    }
    soon() {
      if (this.due) return;
      this.due = true;
      root.requestAnimationFrame(() => {
        this.due = false;
        this.draw();
      });
    }
    /** A tray at q, p past it on every side, with the beds of those gardens cut out of it. */
    lay(el, q, p, shows, gardens) {
      const [x, y, w, tall] = [q[0] - p, q[1] - p, q[2] + 2 * p, q[3] + 2 * p], holes = gardens.flatMap(this.asks.bedsOf).map(this.asks.place).filter(b => b[0] < x + w && b[0] + b[2] > x && b[1] < y + tall && b[1] + b[3] > y);
      const path = rounded(0, 0, w, tall, this.bed * CORNER + p) + holes.map(b => rounded(b[0] - x, b[1] - y, b[2], b[3], corner(b))).join('');
      el.style.cssText = `clip-path:path(evenodd,"${path}");transform:translate3d(${round3(x)}px,${round3(y)}px,0);width:${round3(w)}px;height:${round3(tall)}px;opacity:${round3(shows)};visibility:visible`;
    }
    draw() {
      const v = this.sides.now(), o = clamp(this.shows.now().o);
      if (o > 0.004) this.lay(this.tray, [v.l, v.t, v.r - v.l, v.b - v.t], v.p, o * clamp(1 - v.a * 1.4), this.gardens);
      else this.tray.style.visibility = 'hidden';
      for (const f of [...this.apart, ...this.far]) this.lay(f.el, f.q, this.reach, clamp(f.spring.now().o) * f.share, [f.garden]);
    }
    /**
     * The beds that belong together with this one: { ids, box, apart }. One box when nothing else lies in it; else the row the bed stands in,
     * and the others that join it, each by itself.
     */
    group(id, kin) {
      const at = this.asks.place, garden = this.asks.garden(id), mine = kin.filter(k => this.asks.garden(k) === garden), q0 = at(id), thick = thin(q0) * 0.9, level = q0[2] > q0[3];
      const walk = joined => {
        const got = [id], left = mine.slice();
        for (let i = 0; i < got.length; i++) for (let j = left.length - 1; j >= 0; j--) if (joined(at(got[i]), at(left[j]))) got.push(...left.splice(j, 1));
        return got;
      };
      const all = walk((a, b) => besides(a, b, thick)), box = around(all.map(at));
      if (this.clear(garden, all, box)) return { ids: all, box, apart: [] };
      const row = walk((a, b) => besides(a, b, thick) && (level ? Math.abs(a[0] - b[0]) < 4 && Math.abs(a[2] - b[2]) < 8 : Math.abs(a[1] + a[3] - b[1] - b[3]) < 4));
      return { ids: all, box: around(row.map(at)), apart: all.filter(i => !row.includes(i)) };
    }
    /** Does no other bed of the garden lie in this box? */
    clear(garden, ids, box) {
      return !this.asks.bedsOf(garden).some(i => {
        if (ids.includes(i)) return false;
        const q = this.asks.place(i), x = q[0] + q[2] / 2, y = q[1] + q[3] / 2;
        return x > box[0] && x < box[0] + box[2] && y > box[1] && y < box[1] + box[3];
      });
    }
    to(id, kin = [], pick = false, kept = pick ? id : null) {
      if (this.on === id && this.pick === pick && this.kept === kept) return;
      this.on = id;
      this.pick = pick;
      this.kept = kept;
      this.dim(kept);
      this.keep(kept);
      drop(this.leaves);
      drop(this.rests);
      this.edge(kept != null && id === kept ? null : id);
      if (kept != null) {
        this.key = null;
        this.shows.go({ o: 0 }, { d: 0.16 });
        for (const f of this.apart) this.remove(f);
        this.apart = [];
        this.elsewhere([]);
        return;
      }
      if (id == null) {
        this.key = null;
        this.leaves = later(120, () => {
          if (this.on != null) return;
          this.shows.go({ o: 0 }, { d: 0.24 });
          this.elsewhere([]);
        });
        return;
      }
      const G = this.group(id, kin), key = `${G.ids.slice().sort()}|${G.box.map(Math.round)}`, garden = this.asks.garden(id), first = this.shows.v.o < 0.05 && !this.shows.run;
      this.gardens = [...new Set([garden, ...this.gardens.slice(0, 1)])];
      if (this.key === key) return;
      this.key = key;
      const [x, y, w, tall] = G.box, alone = G.ids.length < 2, was = this.sides.now(), to = { l: x, t: y, r: x + w, b: y + tall };
      this.bed = thin(this.asks.place(id));
      if (first || still()) this.sides.set({ ...to, p: 0, a: alone ? 1 : 0 });
      // the side that goes ahead moves with the hand, the other follows softly
      const right = x + w / 2 > (was.l + was.r) / 2, down = y + tall / 2 > (was.t + was.b) / 2, pace = ahead => (first ? 0.3 : ahead ? 0.12 : 0.2);
      this.sides.go({ ...to, p: alone ? 2 : this.reach, a: alone ? 1 : 0 }, { springs: 2, d: 0.3, each: { l: pace(!right), r: pace(right), t: pace(!down), b: pace(down) } });
      this.shows.go({ o: 1 }, { d: 0.16 });
      for (const f of this.apart) this.remove(f);
      this.apart = G.apart.map(i => this.add(this.asks.place(i), garden, 1));
      this.elsewhere([]);
      const others = kin.filter(i => !G.ids.includes(i));
      if (others.length) this.rests = later(150, () => (this.key === key ? this.elsewhere(this.groups(others)) : null));
    }
    /** Where else it grows: one tray for beds that lie together with no other between them. */
    groups(ids) {
      const left = ids.slice(), out = [], at = this.asks.place;
      while (left.length) {
        const got = [left.shift()], garden = this.asks.garden(got[0]);
        for (let i = 0; i < got.length; i++) for (let j = left.length - 1; j >= 0; j--) if (this.asks.garden(left[j]) === garden && besides(at(got[i]), at(left[j]), thin(at(got[i])) * 0.9)) got.push(...left.splice(j, 1));
        const box = around(got.map(at));
        for (const q of this.clear(garden, got, box) ? [box] : got.map(at)) out.push({ q, garden });
      }
      return out;
    }
    add(q, garden, share) {
      const f = { q, garden, share, key: q.join(), el: h('i.np-map-under') };
      this.tray.after(f.el);
      f.spring = new Spring({ o: 0 }, [() => this.soon()]);
      f.spring.go({ o: 1 }, { d: 0.3 });
      return f;
    }
    remove(f) {
      f.spring.halt();
      f.el.remove();
    }
    elsewhere(list) {
      for (const f of this.far) if (!list.some(l => l.q.join() === f.key)) f.spring.go({ o: 0 }, { d: 0.24, done: () => {
        this.remove(f);
        this.far = this.far.filter(x => x !== f);
      } });
      for (const { q, garden } of list) {
        const had = this.far.find(f => f.key === q.join());
        if (had) had.spring.go({ o: 1 }, { d: 0.3 });
        else this.far.push(this.add(q, garden, 0.62));
      }
    }
    /** The line at a bed's place, with the bed's own corner, a fifth of its width: a mark on a drawing (DESIGN.md). */
    line(el, id) {
      const q = this.asks.place(id);
      el.style.cssText = `transform:translate3d(${q[0]}px,${q[1]}px,0);width:${q[2]}px;height:${q[3]}px;opacity:1`;
      el.style.setProperty('border-radius', `${corner(q)}px`);
    }
    keep(id) {
      for (const x of this.chosen.getAnimations()) x.cancel();
      if (id == null) this.chosen.style.opacity = 0;
      else this.line(this.chosen, id);
    }
    /** On the bed at once, off the last one a little slower. */
    edge(id) {
      const a = this.edges[this.at], b = this.edges[this.at ^= 1], shown = +a.style.opacity || 0;
      for (const el of this.edges) for (const x of el.getAnimations()) x.cancel();
      a.style.opacity = 0;
      if (shown && !still()) a.animate([{ opacity: shown }, { opacity: 0 }], { duration: 170, easing: 'ease-out' });
      if (id == null) return;
      this.line(b, id);
      if (!still()) b.animate([{ opacity: 0.35 }, { opacity: 1 }], { duration: 90, easing: 'ease-out' });
    }
    /** Two sheets of shade, each with one bed cut out: one goes as the other comes, so the others stay back when the next bed is picked. */
    dim(id) {
      if (id === this.dimmed && this.shaded === (id != null)) return;   // the same bed again: a second sheet over the first would pulse
      this.dimmed = id;
      if (id == null && !this.shaded) return;
      const show = (el, to) => {
        const from = +root.getComputedStyle(el).opacity;
        for (const a of el.getAnimations()) a.cancel();
        el.style.opacity = to;
        el.style.visibility = 'visible';
        const end = () => {
          if (!+el.style.opacity) el.style.visibility = 'hidden';
        };
        if (still()) end();
        else el.animate([{ opacity: from }, { opacity: to }], { duration: 240, easing: 'ease-out' }).finished.then(end, () => {});
      };
      show(this.shades[this.shade], 0);
      this.shaded = id != null;
      if (id == null) return;
      const el = this.shades[this.shade ^= 1], q = this.asks.place(id), past = 6;
      el.style.clipPath = `path(evenodd,"${rounded(0, 0, this.el.clientWidth, this.el.clientHeight, 16)}${rounded(q[0] - past, q[1] - past, q[2] + 2 * past, q[3] + 2 * past, corner(q) + past)}")`;
      show(el, SHADE);
    }
    held() {
      return this.kept != null && this.on === this.kept ? this.chosen : this.edges[this.at];
    }
    press(id) {
      if (this.on === id && !still()) this.held().animate([{ scale: 1 }, { scale: 0.985 }], { duration: 100, easing: 'ease-out', fill: 'forwards' });
    }
    release() {
      const el = this.held();
      for (const a of el.getAnimations()) a.cancel();
      if (!still()) el.animate([{ scale: 0.985 }, { scale: 1 }], { duration: 200, easing: 'cubic-bezier(.2,1.5,.35,1)' });
    }
    /** At once, with nothing left: the Map moves, or another day is drawn. */
    off() {
      this.to(null);
    }
  }
  root.LRFMapPoint = { Pointer };
})(window);
