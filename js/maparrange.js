/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Arranging the farm on the Map (#1391): any garden is picked up and set down where
 * the grower likes, or turned. Near an edge of a neighbor, or an even gap from it, it falls in line; the pale place under it is where it will stand,
 * and it never lands on another. The ground, the beds and their feet are not touched: that is Edit layout, which opens from here.
 *
 *   const arrange = LRFMapArrange.create(desk)     desk: what js/mapacts.js lends its tools
 *   arrange.start()
 *   arrange.tool                                   what js/mapacts.js asks while the grower arranges
 *
 * Each garden set down or turned is one step of the planner (App.setOnMap), and Undo takes it back. With the first, every garden's place is
 * kept as it is seen: else those not touched yet would be set out anew around the one that was moved (js/mapplace.js).
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, Parts = root.LRFParts;
  const { Spring, later, clamp, move: shift, round3 } = root.LRFSpring, { h } = root.LRFUI;
  const GAP = [14, 20];   // an even gap to a neighbor, across and down
  const LINE = 5;   // how near an edge must be to fall in line with it
  const PAST = [60, 32, 70, 58], ROOM = [76, 62, 86, 72];   // how far past the farm a garden can go, and the ground round it that is seen
  const within = (q, o, across, down) => q[0] < o[0] + o[2] + across && q[0] + q[2] + across > o[0] && q[1] < o[1] + o[3] + down && q[1] + q[3] + down > o[1];
  const hits = (q, o) => within(q, o, 9, 18.5), tight = (q, o) => within(q, o, 13.5, 19.5);
  const wider = (box, [l, t, r, b]) => [box[0] - l, box[1] - t, box[2] + r, box[3] + b];

  function create(desk) {
    const { view, own } = desk, gardens = () => desk.lay().gardens, one = id => gardens().find(g => g.id === id), record = g => App.state.plan.gardens.find(x => x.id === g.record);
    /** a: { edge, before: every garden's place when the grower pressed Arrange, steps, id: the garden in hand or last pressed, chosen, waits } */
    let a = null, foot = null;

    // ── where it may stand ──
    const others = id => gardens().filter(g => g.id !== id).map(g => g.sheet);
    /** The place nearest to x, y where a garden of w by h stands free, on the ground the grower arranges on. Null: there is none. */
    function freeAt(id, x, y, w, tall, edge = a.edge) {
      const O = others(id), X = v => clamp(v, edge[0], Math.max(edge[0], edge[2] - w)), Y = v => clamp(v, edge[1], Math.max(edge[1], edge[3] - tall)), free = (l, t) => !O.some(o => hits([l, t, w, tall], o));
      x = X(x);
      y = Y(y);
      if (free(x, y)) return [x, y];
      const xs = new Set([x, X(-1e4), X(1e4)]), ys = new Set([y, Y(-1e4), Y(1e4)]);
      for (const o of O) {
        for (const v of [o[0] - w - GAP[0], o[0] + o[2] + GAP[0], o[0] - w - 9.1, o[0] + o[2] + 9.1, o[0], o[0] + o[2] - w]) xs.add(X(v));
        for (const v of [o[1] - tall - GAP[1], o[1] + o[3] + GAP[1], o[1] - tall - 18.6, o[1] + o[3] + 18.6, o[1], o[1] + o[3] - tall]) ys.add(Y(v));
      }
      let best = null;
      for (const l of xs) for (const t of ys) {
        const far = Math.hypot(l - x, t - y) + (O.some(o => tight([l, t, w, tall], o)) ? 7 : 0);
        if ((!best || far < best[2]) && free(l, t)) best = [l, t, far];
      }
      return best && best.slice(0, 2);
    }
    /** In line with a neighbor's edge, or an even gap from it. x, y: where it falls; across, down: the line both edges stand on. */
    function inLine(id, x, y, w, tall) {
      let across = null, down = null;
      const tryX = (v, at, o) => {
        const far = Math.abs(v - x);
        if (far < LINE && (!across || far < across.far)) across = { v, at, far, o };
      };
      const tryY = (v, at, o) => {
        const far = Math.abs(v - y);
        if (far < LINE && (!down || far < down.far)) down = { v, at, far, o };
      };
      for (const o of others(id)) {
        if (o[1] < y + tall + 150 && o[1] + o[3] > y - 150) {
          tryX(o[0], o[0], o);
          tryX(o[0] + o[2] - w, o[0] + o[2], o);
          if (o[1] < y + tall && o[1] + o[3] > y) {
            tryX(o[0] + o[2] + GAP[0], null, o);
            tryX(o[0] - GAP[0] - w, null, o);
          }
        }
        if (o[0] < x + w + 260 && o[0] + o[2] > x - 260) {
          tryY(o[1], o[1], o);
          tryY(o[1] + o[3] - tall, o[1] + o[3], o);
          if (o[0] < x + w && o[0] + o[2] > x) {
            tryY(o[1] + o[3] + GAP[1], null, o);
            tryY(o[1] - GAP[1] - tall, null, o);
          }
        }
      }
      return { x: across ? across.v : x, y: down ? down.v : y, across, down };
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
        const was = record(o).onMap || {};
        if (o.id === g.id) return [{ id: o.record, onMap: { ...was, x: tidy(x), y: tidy(y), turned } }];
        return placed(was) ? [] : [{ id: o.record, onMap: { ...was, x: o.sheet[0], y: o.sheet[1], turned: o.turned } }];
      }), label);
    }

    // ── the frame round the garden the grower means, the place it will stand on, and the lines it falls in with ──
    const frame = h('i.np-frame', { 'aria-hidden': 'true' }), ground = h('i.np-place', { 'aria-hidden': 'true' });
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
    function drawLines(want) {
      const key = want.join('|');
      if (lines.key === key) return;
      for (const el of lines) el.remove();
      lines = want.map(([way, at, from, to]) => {
        const r = way === 'v' ? view.screen([at, from, 0, to - from]) : view.screen([from, at, to - from, 0]);
        return h('i.np-guide', { style: way === 'v' ? { left: `${r[0] - 0.75}px`, top: `${r[1]}px`, width: '1.5px', height: `${r[3]}px` } : { left: `${r[0]}px`, top: `${r[1] - 0.75}px`, width: `${r[2]}px`, height: '1.5px' } });
      });
      lines.key = key;
      own.over.append(...lines);
    }

    // ── by hand ──
    const mine = () => gardens().filter(g => !g.fixed), nearest = (at, most, head = 0) => view.nearest(view.at(...at), mine(), g => [g.sheet[0], g.sheet[1] - head, g.sheet[2], g.sheet[3] + head], most);
    function take(from) {
      const g = !a.waits && nearest(from, 6, 16);
      if (!g) return null;
      const [x0, y0, w, tall] = g.sheet, lifted = view.lift(g.id), stands = new Spring({ x: x0, y: y0, o: 0 }, [[ground, v => {
        const r = view.screen([v.x, v.y, w, tall]);
        return { transform: shift(r[0], r[1]), opacity: String(round3(clamp(v.o))) };
      }]]), r = view.screen(g.sheet);
      let land = [x0, y0];
      a.chosen = true;
      a.hand = g.id;
      mark(g.id);
      Object.assign(ground.style, { width: `${r[2]}px`, height: `${r[3]}px` });
      own.over.prepend(ground);
      own.root.setAttribute('data-hold', '');
      lifted.go({ k: 1 }, { d: 0.22 });
      stands.go({ o: 1 }, { d: 0.3 });
      return {
        move(at) {
          if (!a) return;
          const x = clamp(x0 + (at[0] - from[0]) / view.s, a.edge[0] - 14, a.edge[2] - w + 14), y = clamp(y0 + (at[1] - from[1]) / view.s, a.edge[1] - 14, a.edge[3] - tall + 14), to = inLine(g.id, x, y, w, tall), free = freeAt(g.id, to.x, to.y, w, tall) || [x0, y0];
          lifted.go({ x: to.x - x0, y: to.y - y0, k: 1 }, { d: 0.13, springs: 2 });
          if (Math.hypot(free[0] - land[0], free[1] - land[1]) > 0.05) {
            land = free;
            stands.go({ x: land[0], y: land[1], o: 1 }, { d: 0.22 });
          }
          const there = Math.abs(land[0] - to.x) < 0.1 && Math.abs(land[1] - to.y) < 0.1, want = [];
          if (there && to.across && to.across.at != null) want.push(['v', to.across.at, Math.min(to.across.o[1], land[1]) - 8, Math.max(to.across.o[1] + to.across.o[3], land[1] + tall) + 8]);
          if (there && to.down && to.down.at != null) want.push(['h', to.down.at, Math.min(to.down.o[0], land[0]) - 8, Math.max(to.down.o[0] + to.down.o[2], land[0] + w) + 8]);
          drawLines(want);
        },
        drop(at, ok) {
          drawLines([]);
          own.root.removeAttribute('data-hold');
          const to = ok ? land : [x0, y0];
          stands.go({ o: 0 }, { d: 0.3, done: () => ground.remove() });
          lifted.go({ x: to[0] - x0, y: to[1] - y0, k: 0 }, { d: 0.34, done: () => {
            if (a) a.hand = null;
            if (!a || Math.hypot(to[0] - x0, to[1] - y0) < 0.3 || !put(g, to, g.turned, `${g.name} on the Map`)) view.settle(g.id);
            if (a && !a.waits) mark(g.id);
          } });
        }
      };
    }
    /** It turns where it stands. With no room there, it takes the nearest place that has; on a full farm that is past its edge, and the ground grows with it. */
    function turn() {
      const g = a.id && one(a.id);
      if (!g || g.kind !== 'beds' || a.waits || a.hand) return;
      const [x, y, w, tall] = g.sheet, wish = [g.id, x + w / 2 - tall / 2, y + tall / 2 - w / 2, tall, w], to = freeAt(...wish) || freeAt(...wish, wider(a.edge, [tall, w, tall, w]));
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
      foot = { said, back, turns, over };
      return [Parts.key('Edit layout', () => root.LRFMapEdit.open(), { look: 'pale' }), Parts.key('Behind the Map', () => root.LRFMapPage.behind(), { look: 'white' }), h('p.np-answers', { role: 'status', dataset: { hook: 'arrange-says' } }, h('b', 'Arrange the farm'), said), h('div.np-keys', back, turns, over, Parts.key('Done', desk.back, { look: 'go' }))];
    }
    function fresh() {
      if (!a || !foot) return;
      const g = a.id && one(a.id);
      foot.said.textContent = g ? g.name : 'Drag a garden to where you want it';
      foot.back.disabled = !steps().length;
      foot.turns.disabled = !g || g.kind !== 'beds';
      foot.over.disabled = !changed().length;
    }

    /** The ground the grower arranges on: the farm, and some room round it. It grows with the farm, and never shrinks meanwhile. */
    function reach() {
      const { box } = desk.lay(), out = wider(box, PAST), e = a.edge;
      a.edge = e ? [Math.min(e[0], box[0]), Math.min(e[1], box[1]), Math.max(e[2], box[2]), Math.max(e[3], box[3])] : out;
      if (!e || String(e) !== String(a.edge)) view.setArena(wider(a.edge, ROOM.map((v, i) => v - PAST[i])));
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
        reach();
        later(0, () => a && mark(a.id));
        return true;
      },
      end() {
        a = foot = null;
        drawLines([]);
        ground.remove();
        glows.go({ o: 0 }, { d: 0.2, done: () => a || frame.remove() });
        for (const name of ['data-hold', 'data-grab']) own.root.removeAttribute(name);
        view.setArena(null);
      }
    };
    function start() {
      a = { edge: null, before: new Map(App.state.plan.gardens.map(g => [g.id, g.onMap || null])), steps: [], id: null, chosen: false, waits: false, hand: null };
      own.over.append(frame);
      desk.begin(tool);
      reach();
    }
    return { start, tool };
  }
  root.LRFMapArrange = { create };
})(window);
