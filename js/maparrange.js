/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Arranging the farm on the Map (#1391): any garden is picked up and set down where
 * the grower likes, or turned. Near an edge of a neighbor it falls in line with it, and beside one it stops where they touch or at the gap the
 * grower chose for the whole farm; Ctrl leaves it free. The pale place under it is where it will stand, and it never lands on another. All the page
 * shows is ground to set it down on, and pulled past the page's edge the ground moves on with it. The land, the beds and their feet are not touched:
 * that is Edit layout, which opens from here.
 *
 *   const arrange = LRFMapArrange.create(desk)     desk: what js/mapacts.js lends its tools
 *   arrange.start()
 *   arrange.tool                                   what js/mapacts.js asks while the grower arranges
 *
 * Each garden set down or turned is one step of the planner (App.setOnMap), and Undo takes it back. With the first, every garden's place, and the
 * length of its beds where the page chose it, is kept as it is seen: else those not touched yet would be set out anew around the one that was moved (js/mapplace.js).
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, Parts = root.LRFParts;
  const { Spring, later, clamp, move: shift, round3 } = root.LRFSpring, { h } = root.LRFUI;
  // the gaps a garden stops at beside another, across and down; down there is always room for its name
  const KEY = 'lrf-next:map-gap', TOUCH = [0.1, 18.6], GAPS = { touch: TOUCH, close: [7, 18.6], even: [14, 20], wide: [28, 34] };
  const WORDS = [['touch', 'Touching'], ['close', 'Close'], ['even', 'Even'], ['wide', 'Wide']];
  const LINE = 9;   // how many pixels an edge can be off and still fall in line
  const REACH = [900, 600];   // how far past the farm a garden can be carried: farther, and the farm would be too small to read
  const PAST = [60, 32, 70, 58], ROOM = [76, 62, 86, 72];   // how far past the farm a garden can go, and the ground round it that is seen
  const within = (q, o, across, down) => q[0] < o[0] + o[2] + across && q[0] + q[2] + across > o[0] && q[1] < o[1] + o[3] + down && q[1] + q[3] + down > o[1];
  const hits = (q, o) => within(q, o, 0, 18.5);
  const wider = (box, [l, t, r, b]) => [box[0] - l, box[1] - t, box[2] + r, box[3] + b];
  const both = (p, q) => [Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[2], q[2]), Math.max(p[3], q[3])];
  /** The gap the grower chose, on this device: it is how the farm is set out by hand, and no part of the plan. */
  function chosen() {
    try {
      const kept = root.localStorage.getItem(KEY);
      return kept in GAPS ? kept : 'even';
    } catch (_) { return 'even'; }
  }

  function create(desk) {
    const { view, own } = desk, gardens = () => desk.lay().gardens, one = id => gardens().find(g => g.id === id), record = g => App.state.plan.gardens.find(x => x.id === g.record);
    /** a: { edge, before: every garden's place when the grower pressed Arrange, steps, id: the garden in hand or last pressed, chosen, waits } */
    let a = null, foot = null;

    // ── where it may stand ──
    const others = id => gardens().filter(g => g.id !== id).map(g => g.sheet);
    /** All the ground there is to set a garden down on: the farm with some room round it, and whatever else the page shows. */
    function ground() {
      const [l, t] = view.at(8, 30), [r, b] = view.at(view.w - 8, view.h - view.foot - 8), [across, down] = REACH, most = wider(desk.lay().box, [across, down, across, down]), all = both(a.edge, [l, t, r, b]);
      return [Math.max(all[0], most[0], -4900), Math.max(all[1], most[1], -4900), Math.min(all[2], most[2], 4900), Math.min(all[3], most[3], 4900)];
    }
    /** The place nearest to x, y where a garden of w by h stands free. Null: there is none on this ground. */
    function freeAt(id, x, y, w, tall, edge = ground()) {
      const O = others(id), X = v => clamp(v, edge[0], Math.max(edge[0], edge[2] - w)), Y = v => clamp(v, edge[1], Math.max(edge[1], edge[3] - tall)), free = (l, t) => !O.some(o => hits([l, t, w, tall], o));
      x = X(x);
      y = Y(y);
      if (free(x, y)) return [x, y];
      const gap = GAPS[a.gap], xs = new Set([x, X(-1e4), X(1e4)]), ys = new Set([y, Y(-1e4), Y(1e4)]);
      for (const o of O) {
        for (const v of [o[0], o[0] + o[2] - w, ...[gap, TOUCH].flatMap(g => [o[0] - w - g[0], o[0] + o[2] + g[0]])]) xs.add(X(v));
        for (const v of [o[1], o[1] + o[3] - tall, ...[gap, TOUCH].flatMap(g => [o[1] - tall - g[1], o[1] + o[3] + g[1]])]) ys.add(Y(v));
      }
      let best = null;
      for (const l of xs) for (const t of ys) {
        const far = Math.hypot(l - x, t - y) + (O.some(o => within([l, t, w, tall], o, gap[0] - 0.5, gap[1] - 0.5)) ? 7 : 0);
        if ((!best || far < best[2]) && free(l, t)) best = [l, t, far];
      }
      return best && best.slice(0, 2);
    }
    /**
     * In line with a neighbor's edge, touching it, or the chosen gap from it. x, y: where the garden falls; across, down: everything it falls
     * in with that way, each { v, o: the neighbor, at: the line both edges stand on, or from: the neighbor's edge the gap is counted from }.
     */
    function inLine(id, x, y, w, tall) {
      const across = [], down = [], near = LINE / view.s, gaps = a.gap === 'touch' ? [TOUCH] : [TOUCH, GAPS[a.gap]];
      for (const o of others(id)) {
        const [l, t, r, b] = [o[0], o[1], o[0] + o[2], o[1] + o[3]];
        if (t < y + tall + 150 && b > y - 150) across.push({ v: l, at: l, o }, { v: r - w, at: r, o });
        if (t < y + tall && b > y) for (const g of gaps) across.push({ v: r + g[0], from: r, o }, { v: l - g[0] - w, from: l, o });
        if (l < x + w + 260 && r > x - 260) down.push({ v: t, at: t, o }, { v: b - tall, at: b, o });
        if (l < x + w && r > x) for (const g of gaps) down.push({ v: b + g[1], from: b, o }, { v: t - g[1] - tall, from: t, o });
      }
      const fall = (list, at) => {
        const best = list.reduce((p, q) => (Math.abs(q.v - at) < Math.abs((p ? p.v : at + near) - at) ? q : p), null);
        return best ? list.filter(q => Math.abs(q.v - best.v) < 0.06) : [];
      };
      const one = fall(across, x), two = fall(down, y);
      return { x: one.length ? one[0].v : x, y: two.length ? two[0].v : y, across: one, down: two };
    }

    // ── kept with the plan ──
    const same = (x, y) => JSON.stringify(x || null) === JSON.stringify(y || null), placed = x => !!x && x.x != null;
    const changed = () => App.state.plan.gardens.filter(g => a.before.has(g.id) && !same(g.onMap, a.before.get(g.id)));
    const steps = () => a.steps.filter(s => App.state.undo.includes(s));
    /** One step. False: nothing was changed. */
    function keep(list, label) {
      a.waits = true;   // until the new plan is drawn (farm)
      if (!App.setOnMap(list, label)) {
        a.waits = false;
        return false;
      }
      a.steps.push(App.state.undo[App.state.undo.length - 1]);
      return true;
    }
    const tidy = v => Math.round(v * 10) / 10;
    function put(g, [x, y], turned, label) {
      return keep(gardens().filter(o => !o.fixed).flatMap(o => {
        // how long its beds are drawn goes with a place that is new: the page chose it, and without it they would jump back to their own length
        const was = record(o).onMap || {}, long = o.long && !placed(was) ? { long: o.long } : null;
        if (o.id === g.id) return [{ id: o.record, onMap: { ...was, ...long, x: tidy(x), y: tidy(y), turned } }];
        return placed(was) ? [] : [{ id: o.record, onMap: { ...was, ...long, x: o.sheet[0], y: o.sheet[1], turned: o.turned } }];
      }), label);
    }

    // ── the frame round the garden the grower means, the place it will stand on, and the lines it falls in with ──
    const frame = h('i.np-frame', { 'aria-hidden': 'true' }), under = h('i.np-place', { 'aria-hidden': 'true' });
    const frames = new Spring({ x: 0, y: 0, w: 0, t: 0 }, [v => Object.assign(frame.style, { transform: shift(v.x, v.y), width: `${round3(v.w)}px`, height: `${round3(v.t)}px` })]), glows = new Spring({ o: 0 }, [[frame, v => ({ opacity: String(round3(clamp(v.o))) })]]);
    function mark(id) {
      a.id = id;
      const g = id && one(id);
      if (g && !view.mode && !a.hand) {
        const r = view.screen(g.sheet), to = { x: r[0] - 4, y: r[1] - 4, w: r[2] + 8, t: r[3] + 8 };
        if (glows.v.o === 0) frames.set(to);
        else frames.go(to, { d: 0.3 });
        glows.go({ o: 1 }, { d: 0.2 });
      } else glows.go({ o: 0 }, { d: 0.2 });
      fresh();
    }
    let lines = [];
    /** Lines and gaps, each [look, way, x, y, w, h] on the ground. */
    function drawLines(want) {
      const key = want.length ? `${want.join('|')} ${view.cam.x} ${view.cam.y}` : '';
      if (lines.key === key) return;
      for (const el of lines) el.remove();
      lines = want.map(([look, way, ...q]) => {
        const [x, y, w, tall] = view.screen(q);
        return h(`i.np-${look}`, { 'aria-hidden': 'true', dataset: { way }, style: { left: `${x}px`, top: `${y}px`, width: w ? `${w}px` : null, height: tall ? `${tall}px` : null } });
      });
      lines.key = key;
      own.over.append(...lines);
    }
    /** What the garden falls in with where it stands: a line along both edges, or the gap between the two filled. */
    function said(to, [x, y], w, tall) {
      const want = [];
      for (const { at, from, o } of to.across) {
        if (at != null) want.push(['guide', 'v', at, Math.min(o[1], y) - 8, 0, Math.max(o[1] + o[3], y + tall) - Math.min(o[1], y) + 16]);
        else {
          const top = Math.max(o[1], y), high = Math.min(o[1] + o[3], y + tall) - top, l = Math.min(from, x < from ? x + w : x), wide = Math.abs(from - (x < from ? x + w : x));
          want.push(wide < 1 ? ['guide', 'v', from, top, 0, high] : ['gap', 'v', l, top, wide, high]);
        }
      }
      for (const { at, from, o } of to.down) {
        if (at != null) want.push(['guide', 'h', Math.min(o[0], x) - 8, at, Math.max(o[0] + o[2], x + w) - Math.min(o[0], x) + 16, 0]);
        else {
          const l = Math.max(o[0], x), edge = y < from ? y + tall : y;
          want.push(['gap', 'h', l, Math.min(from, edge), Math.min(o[0] + o[2], x + w) - l, Math.abs(from - edge)]);
        }
      }
      return want;
    }

    // ── by hand ──
    const mine = () => gardens().filter(g => !g.fixed), nearest = (at, most, head = 0) => view.nearest(view.at(...at), mine(), g => [g.sheet[0], g.sheet[1] - head, g.sheet[2], g.sheet[3] + head], most);
    /** How fast the ground moves on under a garden pulled past the page's edge, in pixels a second: faster the farther out, and only on the side the hand is near. */
    function rolls([x, y], [l, t, w, tall], most) {
      const r = view.screen([l, t, w, tall]), foot = view.h - view.foot, by = over => clamp(over / 70) * 520;
      let across = 0, down = 0;
      if (x < 170 && view.at(0, 0)[0] > most[0]) across = -by(8 - r[0]);
      else if (x > view.w - 170 && view.at(view.w, 0)[0] < most[2]) across = by(r[0] + r[2] - view.w + 8);
      if (y < 130 && view.at(0, 0)[1] > most[1]) down = -by(30 - r[1]);
      else if (y > foot - 130 && view.at(0, foot)[1] < most[3]) down = by(r[1] + r[3] - foot + 8);
      return [across, down];
    }
    function take(from) {
      const g = !a.waits && nearest(from, 6, 16);
      if (!g) return null;
      const [x0, y0, w, tall] = g.sheet, lifted = view.lift(g.id), stands = new Spring({ x: x0, y: y0, o: 0 }, [[under, v => {
        const r = view.screen([v.x, v.y, w, tall]);
        return { transform: shift(r[0], r[1]), opacity: String(round3(clamp(v.o))) };
      }]]), r = view.screen(g.sheet), grab = view.at(...from), [across, down] = REACH, most = wider(desk.lay().box, [across, down, across, down]);
      let land = [x0, y0], hand = from, loose = false, raf = 0, last = 0, rolled = false, held = true;
      a.chosen = true;
      a.hand = g.id;
      mark(g.id);
      Object.assign(under.style, { width: `${r[2]}px`, height: `${r[3]}px` });
      own.over.prepend(under);
      own.root.setAttribute('data-hold', '');
      lifted.go({ k: 1 }, { d: 0.22 });
      stands.go({ o: 1 }, { d: 0.3 });
      const where = () => {
        const at = view.at(...hand);
        return [x0 + at[0] - grab[0], y0 + at[1] - grab[1]];
      };
      function follow() {
        const [x, y] = where(), to = loose ? { x, y, across: [], down: [] } : inLine(g.id, x, y, w, tall), free = freeAt(g.id, to.x, to.y, w, tall) || [x0, y0];
        lifted.go({ x: to.x - x0, y: to.y - y0, k: 1 }, { d: 0.13, springs: 2 });
        if (Math.hypot(free[0] - land[0], free[1] - land[1]) > 0.05) {
          land = free;
          stands.go({ x: land[0], y: land[1], o: 1 }, { d: 0.22 });
        }
        drawLines(Math.abs(land[0] - to.x) < 0.1 && Math.abs(land[1] - to.y) < 0.1 ? said(to, land, w, tall) : []);
      }
      function roll(now) {
        raf = 0;
        if (!a || !held) return;
        const [across, down] = rolls(hand, [...where(), w, tall], most), dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        if (!across && !down) return;
        rolled = true;
        view.roll(across * dt, down * dt);
        stands.set({ x: land[0], y: land[1], o: 1 });
        follow();
        raf = root.requestAnimationFrame(roll);
      }
      return {
        move(at, e) {
          if (!a) return;
          hand = [clamp(at[0], -40, view.w + 40), clamp(at[1], -40, view.h - view.foot + 40)];   // a hand outside the page still has its garden in sight
          loose = !!e && (e.ctrlKey || e.metaKey);
          follow();
          if (raf || !rolls(hand, [...where(), w, tall], most).some(Boolean)) return;
          last = performance.now();
          raf = root.requestAnimationFrame(roll);
        },
        drop(at, ok) {
          held = false;
          root.cancelAnimationFrame(raf);
          drawLines([]);
          own.root.removeAttribute('data-hold');
          const to = ok ? land : [x0, y0];
          stands.go({ o: 0 }, { d: 0.3, done: () => under.remove() });
          lifted.go({ x: to[0] - x0, y: to[1] - y0, k: 0 }, { d: 0.34, done: () => {
            if (a) a.hand = null;
            if (!a || Math.hypot(to[0] - x0, to[1] - y0) < 0.3 || !put(g, to, g.turned, `${g.name} on the Map`)) view.settle(g.id);
            if (a && !a.waits) mark(g.id);
          } });
          if (a && !room([to[0], to[1], to[0] + w, to[1] + tall]) && rolled) view.fly(view.near() ? { s: view.s, x: view.cam.x, y: view.cam.y } : view.home());
        }
      };
    }
    /** It turns where it stands. With no room there, it takes the nearest place that has; on a full farm that is past its edge, and the ground grows with it. */
    function turn() {
      const g = a.id && one(a.id);
      if (!g || g.kind !== 'beds' || a.waits || a.hand) return;
      const [x, y, w, tall] = g.sheet, size = g.turns(g.long), [across, down] = size, wish = [g.id, x + (w - across) / 2, y + (tall - down) / 2, ...size], to = freeAt(...wish) || freeAt(...wish, wider(ground(), [...size, ...size]));
      a.chosen = true;
      put(g, to, !g.turned, `${g.name} turned on the Map`);
    }
    function undo() {
      const last = steps().pop();
      if (!last || a.waits) return;
      const was = App.state.plan;
      a.waits = App.undo({ quiet: true, forStep: last }) && App.state.plan !== was;   // nothing left of the step to take back: no plan to wait for
      forget();
    }
    /** The farm as it stood when the grower pressed Arrange, as one step. */
    function again() {
      if (!a.waits && changed().length) keep(changed().map(g => ({ id: g.id, onMap: a.before.get(g.id) })), 'The Map as it was');
      forget();
    }
    function forget() {
      a.chosen = false;
      mark(null);
    }

    // ── the line at the foot ──
    function strip() {
      const said = h('small'), back = Parts.key('Undo', undo, { icon: 'undo', look: 'white' }), turns = Parts.key('Turn it', turn, { look: 'white' }), over = Parts.key('Start over', again, { look: 'white' });
      foot = { said, back, turns, over, gaps: h('div.np-map-gaps') };
      gaps();
      return [Parts.key('Edit layout', () => root.LRFMapEdit.open(), { look: 'pale' }), Parts.key('Behind the Map', () => root.LRFMapPage.behind(), { look: 'white' }), h('p.np-answers', { role: 'status', dataset: { hook: 'arrange-says' } }, h('b', 'Arrange the farm'), said), foot.gaps, h('div.np-keys', back, turns, over, Parts.key('Done', desk.back, { look: 'go' }))];
    }
    function gaps() {
      foot.gaps.replaceChildren(h('span', 'Gap'), Parts.segment('Gap between gardens', WORDS, a.gap, gap => {
        a.gap = gap;
        try {
          root.localStorage.setItem(KEY, gap);
        } catch (_) { /* a browser that keeps nothing: chosen for this visit only */ }
        gaps();
        foot.gaps.querySelector('[aria-pressed="true"]').focus();
      }));
    }
    function fresh() {
      if (!a || !foot) return;
      const g = a.id && one(a.id);
      foot.said.textContent = g ? g.name : 'Drag a garden to where you want it';
      foot.back.disabled = !steps().length;
      foot.turns.disabled = !g || g.kind !== 'beds';
      foot.over.disabled = !changed().length;
    }

    /** The part of the ground that is always seen: the farm, and some room round it. It grows with the farm, and never shrinks meanwhile. True: it grew. */
    function room(box) {
      const e = a.edge, edge = e ? both(e, box) : wider(box, PAST);
      if (e && edge.every((v, i) => Math.abs(v - e[i]) < 0.1)) return false;
      a.edge = edge;
      view.setArena(wider(edge, ROOM.map((v, i) => v - PAST[i])));
      return true;
    }
    const tool = {
      kind: 'arrange',
      strip, fresh, take,
      press(at) {
        const g = view.nearest(at, mine(), o => o.sheet, 10);
        a.chosen = !!g;
        mark(g ? g.id : null);
      },
      /** The mouse over a garden, before the grower has pressed one. */
      hover(at) {
        const g = at && !view.mode ? nearest(at, 8) : null;
        own.root.toggleAttribute('data-grab', !!g);
        if (!a.hand && !a.chosen && (g ? g.id : null) !== a.id && (g || at)) mark(g ? g.id : null);
      },
      hand: () => glows.go({ o: 0 }, { d: 0.1 }),
      rest: () => a && mark(a.id),
      esc: () => false,
      farm() {
        a.waits = false;
        if (a.id && !one(a.id)) a.id = null;
        room(desk.lay().box);
        later(0, () => a && mark(a.id));
        return true;
      },
      end() {
        a = foot = null;
        drawLines([]);
        under.remove();
        glows.go({ o: 0 }, { d: 0.2, done: () => a || frame.remove() });
        for (const name of ['data-hold', 'data-grab']) own.root.removeAttribute(name);
        view.setArena(null);
      }
    };
    function start() {
      a = { edge: null, before: new Map(App.state.plan.gardens.map(g => [g.id, g.onMap || null])), steps: [], gap: chosen(), id: null, chosen: false, waits: false, hand: null };
      own.over.append(frame);
      desk.begin(tool);
      room(desk.lay().box);
    }
    return { start, tool };
  }
  root.LRFMapArrange = { create };
})(window);
