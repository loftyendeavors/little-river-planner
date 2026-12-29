/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Moving a planting on the Map (#1391): from its card with a press, or by hand. A
 * planted bed is simply pulled; the beds that can have it show their edge, and the one under the hand says when it would be picked there.
 * Carried past the edge of its garden, the garden closes under the hand and the whole farm answers. Let go over nothing, it goes back.
 *
 *   const move = LRFMapMove.create(desk)          desk: what js/mapacts.js lends its tools
 *   move.start(planting)                          "Move to another bed" on its card
 *   move.take(bed, at, planting)                  pulled on the farm: gives what the view asks while the hand is down ({ move, drop }); null: nothing to carry
 *   move.hands(open)                              the same out of an opened garden (js/mapgarden.js tells of each that opens)
 *   move.tool                                     what js/mapacts.js asks while a planting is in hand
 *
 * The planner decides: App.preview, over js/mapanswer.js, says where it can stand, no worse for the season than now, and with what it would trade; App.place moves it, and Alt
 * leaves a copy. A bed that trades is lit in its own garden; anywhere else it says so under the hand, and letting go trades.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, E = root.LRFEngine, Parts = root.LRFParts, Draw = root.LRFMapDraw, Answer = root.LRFMapAnswer;
  const { Spring, LEN, still, later, clamp, move: shift, round3 } = root.LRFSpring, { h, clear } = UI;
  const START = 8, P = 20;   // how far a pull goes before it carries; the room round what the hand holds, for its shadow

  function create(desk) {
    const say = () => desk.say(), eng = () => App.state.engine, said = d => say().said(d), ask = () => Answer.of(eng(), desk.lay(), say());
    const picks = r => (!r || !E.validDate(r.first) || eng().isCoverCrop(r.c) ? '' : +r.first === +r.last ? `pick ${said(r.first)}` : `pick ${said(r.first)} to ${said(r.last)}`);
    /** m: { p, id: its bed, name, date, can: every bed's answer, far, to, hot, hand, lifts } */
    let m = null, leaves = false, front = null, foot = null;
    const nameOf = p => {
      const x = say().planting(p, eng().calc(p));
      return x.name || x.crop;
    };
    const cropOf = p => say().planting(p, eng().calc(p)).crop;
    const payload = copy => ({ plantingId: m.p.id, ...(copy ? { copy: true } : {}) }), gardenOf = id => desk.lay().bed(id).opens, garden = () => desk.garden.now;
    /** Do two beds stand in one garden? A big field is one, whichever ten of it is open. */
    const together = (a, b) => desk.lay().bed(a).garden.id === desk.lay().bed(b).garden.id;
    const TAKES = ['whole', 'part', 'trade'];

    /** To trade a variety for itself moves nothing. */
    const same = (p, a) => a.how === 'trade' && a.res.traded.every(q => q.cropId === p.cropId && q.varietyId === p.varietyId);
    function look(p) {
      const can = new Map();
      for (const [id, a] of ask().all({ plantingId: p.id }, E.s2d(p.date))) if (id !== p.bedId && TAKES.includes(a.how) && !same(p, a)) can.set(id, a);
      return can;
    }
    /** The beds that show their edge: free ones everywhere, one that would trade in its own garden. */
    const lit = () => [...m.can.values()].filter(a => a.how !== 'trade' || together(a.id, m.id)).filter(a => m.far || gardenOf(a.id).id === gardenOf(m.id).id);
    const traded = a => (a.res.traded || []).map(nameOf).join(' and ');
    function begin(p, far) {
      const can = look(p);
      if (!can.size) {
        UI.toast(`No other bed can take ${nameOf(p)} on its days.`);
        return false;
      }
      m = { p, id: p.bedId, name: nameOf(p), date: E.s2d(p.date), can, far, to: null, hot: null, hand: null, lifts: [] };
      m.far = far || !lit().length;
      made();
      return true;
    }
    function made() {
      const list = lit(), to = m.to && m.can.get(m.to), words = new Map(), stands = m.lifts.length > 0;   // what is lifted on its own is not drawn in its bed as well
      for (const a of list) if (a.id !== m.to) words.set(a.id, a.how === 'trade' ? ['Trade'] : a.how === 'part' ? [`${UI.num(a.res.r.physicalLength, 1)} ft free`, `${UI.num(a.res.r.physicalLength, 1)} ft`] : m.far && E.validDate(a.first) ? [`Pick ${said(a.first)}`, 'Free'] : ['Free']);
      if (!m.far) words.set(m.id, [to ? (to.how === 'trade' ? traded(to) : 'Open') : 'From here']);
      if (to && !m.far) words.set(m.to, [m.name]);
      const swap = to && to.how === 'trade' ? to.res.ops.filter(o => o.before.id !== m.p.id) : [], laid = !to || stands ? [] : [{ bed: m.to, p: to.res.p, r: to.res.r }, ...swap.map(o => ({ bed: o.after.bedId, p: o.after, r: eng().calc(o.after) }))];
      front = { kind: 'move', speaks: true, day: desk.day(), lit: new Set(list.map(a => a.id).filter(id => id !== m.to)), show: new Set([m.id, ...(m.to ? [m.to] : [])]), words, coming: new Map(), on: m.to,
        heads: !m.far ? new Map([[m.id, to && !swap.length ? 'Open' : cropOf(to ? swap[0].before : m.p)], ...(to ? [[m.to, cropOf(m.p)]] : [])]) : null,
        gone: new Set(m.hand || to || stands ? [m.p.id, ...swap.map(o => o.before.id)] : []), laid, title: '', note: '' };
    }

    // ── what is lifted: the bed itself, drawn once more ──
    /** One planting as a bed of its own. big: as it stands in its opened garden, w and h its size there. */
    function picture(p, w, tall, big) {
      const id = p.bedId, b = desk.lay().bed(id), dpr = desk.view.dpr, spec = big ? say().opened(b.opens, desk.day(), 'name', null).spec : say().garden(b.garden, desk.day(), 'name', null).spec;
      const own = spec.beds.find(x => x.id === id), part = say().partOf(b, desk.day(), p.id), one = { ...own, parts: part ? [{ ...own.parts[part.at], f0: 0, f1: 1 }] : own.parts, crops: part ? part.crops : own.crops, clash: false, q: [P, P, w, tall], number: '', called: null };
      const c = document.createElement('canvas'), g = c.getContext('2d');
      c.width = Math.ceil((w + 2 * P) * dpr);
      c.height = Math.ceil((tall + 2 * P) * dpr);
      c.style.width = `${c.width / dpr}px`;
      c.style.height = `${c.height / dpr}px`;
      g.scale(dpr, dpr);
      if (big) Draw.kit.bed(g, one.q, one);
      else Draw.one(g, Draw.ready({ ...spec, sheet: [0, 0, w + 2 * P, tall + 2 * P], thick: Math.min(w, tall), beds: [one] }, { S: 1 }), id, one.q);
      const under = h('i', { style: { left: `${P}px`, top: `${P}px`, width: `${w}px`, height: `${tall}px`, borderRadius: `${Math.min(w, tall) * 0.2}px` } });
      return h('div.np-lifted', { 'aria-hidden': 'true' }, under, c);
    }
    const share = p => {
      const part = say().partOf(desk.lay().bed(p.bedId), desk.day(), p.id);
      return part ? part.f1 - part.f0 : 1;
    };

    // ── in its own garden: it is lifted off its bed, goes over to the bed that is pressed, and what stood there comes back under it ──
    const boxOf = id => (garden().laid.boxes.find(b => b[0] === id) || [])[1];
    function lift(p, up) {
      const q = boxOf(p.bedId), part = say().partOf(desk.lay().bed(p.bedId), desk.day(), p.id), level = q[2] > q[3], a = part ? part.f0 : 0, size = share(p);
      const own = level ? [q[0] + q[2] * a, q[1], q[2] * size, q[3]] : [q[0], q[1] + q[3] * (1 - a - size), q[2], q[3] * size], el = picture(p, own[2], own[3], true);
      el.style.left = `${own[0] - P}px`;
      el.style.top = `${own[1] - P}px`;
      el.toggleAttribute('data-up', !!up);
      garden().el.append(el);
      const L = { el, own, at: p.bedId, up, s: new Spring({ x: 0, y: 0, s: 1, o: 1 }, [[el, v => ({ transform: shift(v.x, v.y, v.s), opacity: String(round3(clamp(v.o))) })]]) };
      if (up) L.s.go({ x: 0, y: -4, s: 1.03, o: 1 }, { d: LEN.small });
      return L;
    }
    function send(L, id) {
      const q = boxOf(id), level = q[2] > q[3];
      L.at = id;
      L.s.go({ x: q[0] - L.own[0], y: (level ? q[1] : q[1] + q[3] - L.own[3]) - L.own[1] - (L.up ? 4 : 0), s: L.up ? 1.03 : 1, o: 1 }, { d: 0.62 });
    }
    function drop(L, wait) {
      later(still() ? 0 : wait, () => L.s.go({ ...L.s.v, o: 0 }, { d: 0.25, done: () => L.el.remove() }));
    }
    const lifted = () => garden() && !garden().rows && gardenOf(m.id).id === garden().garden.id && garden().ok;

    function start(p) {
      const g = gardenOf(p.bedId);
      if (!begin(p, Parts.onPhone())) return;   // on a phone the whole farm answers at once
      const inside = !m.far && garden() && garden().garden.id === g.id;
      desk.begin(tool, { stay: inside });
      if (m.far) return;
      if (!inside || garden().rows) desk.garden.open(g, {});
      up();
    }
    /** Once its garden stands, the crop is lifted. */
    function up(tries = 0) {
      if (!m || m.far || m.lifts.length || m.hand) return;
      if (!lifted()) {
        if (tries < 40) later(60, () => up(tries + 1));
        return;
      }
      m.lifts = [lift(m.p, true)];
      made();
      desk.again();
    }
    /** The bed the grower means to move it to; pressed, not yet moved. */
    function choose(id) {
      const a = m.can.get(id);
      if (!a || m.to === id || (!m.far && !lit().some(x => x.id === id))) return;
      m.to = id;
      if (m.lifts.length && lifted()) {
        const [mine, other] = m.lifts;
        if (other) drop(other, 0);
        m.lifts = [mine];
        send(mine, id);
        const back = a.how === 'trade' ? a.res.ops.find(o => o.before.id !== m.p.id && o.before.bedId === id) : null;
        if (back) {
          const L = lift(back.before, false);
          m.lifts.push(L);
          send(L, m.id);
        }
      }
      made();
      desk.again();
      fresh();
    }
    async function go(copy) {
      if (!m || !m.to || leaves) return;
      const { to, p, date, name } = m;
      // a copy has none of the work recorded on the planting, so its days, and what the season says to them, can be others
      if (copy && ask().bed(payload(true), to, date).how === 'worse') {
        UI.toast(`${say().where(to)} cannot take a copy of ${name} on its days.`);
        desk.back();
        return;
      }
      const a = m.can.get(to), swap = !copy && a.how === 'trade' ? traded(a) : '';
      leaves = true;   // what is drawn stays until the new plan has been read (farm)
      const ok = await desk.quietly(() => App.place(payload(copy), to, date));
      if (!ok || (!copy && (eng().planting(p.id) || {}).bedId !== to)) {
        leaves = false;
        if (m) desk.back();
        return;
      }
      UI.toast(swap ? (a.res.traded.length > 1 ? `${name} traded places with ${swap}` : `${name} and ${swap} traded places`) : copy ? `${name} is in ${say().where(to)} too` : `${name} is in ${say().where(to)}`, { label: 'Undo', run: App.undo });
    }
    /** Nothing is moved: what was lifted goes back to its bed. */
    function cancel() {
      if (!m) return;
      const [mine, other] = m.lifts;
      if (mine && garden()) send(mine, m.id);
      if (other && garden()) send(other, m.to);
      const was = m;
      later(still() || !mine ? 0 : 400, () => m === was && desk.back());
    }
    /** The whole farm answers. */
    function widely() {
      for (const L of m.lifts) L.el.remove();
      Object.assign(m, { far: true, to: null, lifts: [] });
      made();
      desk.again();
      desk.stripAgain();
    }
    function everywhere() {
      widely();
      desk.garden.close();
      if (desk.view.near()) desk.view.fly(desk.view.home());
    }

    // ── by hand ──
    /** at: a point of the farm's map. What the hand holds is the bed, a little larger. */
    function hold(at, grab) {
      const { view, own } = desk, big = garden() && !m.far, b = desk.lay().bed(m.id), q = big ? boxOf(m.id) : b.q, k = big ? 1 : view.goal.s * 1.18, size = share(m.p), level = q[2] > q[3];
      // a small part of a bed is held a little longer than it is, so that its name can be read
      const long = big ? 1 : 3.4, most = big ? Infinity : 240, w = Math.min(level ? Math.max(q[2] * size, q[3] * long) * k : q[2] * k, most), tall = Math.min(level ? q[3] * k : Math.max(q[3] * size, q[2] * long) * k, most), el = picture(m.p, w, tall, big);
      el.dataset.up = '';
      own.over.append(el);
      const ox = P + (big && grab ? grab[0] : level ? Math.min(w * 0.3, 40) : w / 2), oy = P + (big && grab ? grab[1] : level ? tall / 2 : tall - Math.min(tall * 0.3, 40));
      m.hand = { el, ox, oy, s: new Spring({ x: at[0] - ox, y: at[1] - oy, s: 0.85, o: 1 }, [[el, v => ({ transform: shift(v.x, v.y, v.s), opacity: String(round3(clamp(v.o))) })]]) };
      m.hand.s.go({ x: at[0] - ox, y: at[1] - oy, s: big ? 1.03 : 1, o: 1 }, { d: 0.2 });
      own.root.setAttribute('data-hold', '');
      fresh();
    }
    const hot = h('i.np-target', { hidden: true }), tip = h('p.np-tip', { hidden: true, dataset: { hook: 'move-tip' } });
    function over(at, copy) {
      const { view, own } = desk, S = garden();
      let id = null, r = null;
      if (S && !m.far) {
        const x = at[0] - S.at[0], y = at[1] - S.at[1], found = S.laid.boxes.find(([bed, q]) => m.can.has(bed) && x > q[0] - 8 && x < q[0] + q[2] + 8 && y > q[1] - 30 && y < q[1] + q[3] + 30);
        if (found) [id, r] = [found[0], [found[1][0] + S.at[0], found[1][1] + S.at[1], found[1][2], found[1][3]]];
      } else {
        const b = view.nearest(view.at(...at), [...m.can.keys()].map(k => desk.lay().bed(k)).filter(Boolean), x => x.q, 12);
        if (b) [id, r] = [b.id, view.place(b.id)];
      }
      if (id === m.hot && copy === m.copy) return;
      m.hot = id;
      m.copy = copy;
      if (!hot.isConnected) own.over.append(hot, tip);
      hot.hidden = tip.hidden = !id;
      if (!id) return;
      const a = m.can.get(id), b = copy ? ask().bed(payload(true), id, m.date) : a;
      Object.assign(hot.style, { left: `${r[0] - 3}px`, top: `${r[1] - 3}px`, width: `${r[2] + 6}px`, height: `${r[3] + 6}px`, borderRadius: `${Math.min(r[2], r[3]) * 0.2 + 3}px` });
      clear(tip).append(h('b', say().where(id)), h('small', copy ? (TAKES.includes(b.how) ? `a copy, ${picks(b.res.r)}` : 'cannot take a copy') : a.how === 'trade' ? `trades with ${traded(a)}` : a.how === 'part' ? `${UI.num(a.res.r.physicalLength, 1)} ft free, ${picks(a.res.r)}` : picks(a.res.r)));
      tip.style.left = `${Math.round(clamp(r[0] + r[2] / 2 - tip.offsetWidth / 2, 8, Math.max(8, view.w - tip.offsetWidth - 8)))}px`;
      tip.style.top = `${Math.round(r[1] > 60 ? r[1] - 44 : r[1] + r[3] + 12)}px`;
    }
    const still_ = () => {
      hot.remove();
      tip.remove();
      desk.own.root.removeAttribute('data-hold');
    };
    /** Past the edge of its garden the garden closes under the hand, and the farm answers. */
    function past(at) {
      const S = garden();
      return !!S && !m.far && (at[0] < S.at[0] - 30 || at[0] > S.at[0] + S.laid.w + 30 || at[1] < S.at[1] - 58 || at[1] > S.at[1] + S.laid.h + 70);
    }
    const carrier = {
      move(at, e) {
        if (!m || !m.hand) return;
        if (past(at)) {
          m.hand.el.remove();
          m.hand = null;
          m.hot = null;
          everywhere();
          hold(at);
          made();
          desk.again();
        }
        const { ox, oy } = m.hand;
        m.hand.s.set({ x: at[0] - ox, y: at[1] - oy, s: m.far ? 1 : 1.03, o: 1 });
        over(at, !!e.altKey);
      },
      drop(at, ok, e) {
        if (!m || !m.hand) return;
        if (ok) over(at, !!e.altKey);
        const { hand, hot: to } = m, S = garden(), id = (ok && to) || m.id, q = S && !m.far ? boxOf(id) : null, r = q ? [q[0] + S.at[0], q[1] + S.at[1], q[2], q[3]] : desk.view.place(id), { el } = hand;
        still_();
        m.hand = null;
        hand.s.go({ x: r[0] + r[2] / 2 - el.offsetWidth / 2, y: r[1] + r[3] / 2 - el.offsetHeight / 2, s: q ? 1 : 0.86, o: ok && to ? 1 : 0.2 }, { d: 0.3, done: () => el.remove() });
        const was = m;
        if (ok && to) {
          m.to = to;
          later(still() ? 0 : 180, () => m === was && go(!!e.altKey));
        } else later(still() ? 0 : 200, () => m === was && desk.back());
      }
    };
    function take(bed, at, planting, grab) {
      const p = eng().planting(planting), far = !garden();
      if (!p || !begin(p, far)) return null;
      m.far = far;
      desk.begin(tool, { stay: true });
      hold(at, grab);
      made();
      desk.again();
      return carrier;
    }
    /** An opened garden's beds are pulled the same way. */
    function hands(S) {
      if (S.rows || S.garden.kind !== 'beds') return;
      let from = null;
      S.beds.addEventListener('pointerdown', e => {
        const b = e.target.closest('button');
        from = b && !e.button && e.pointerType !== 'touch' && !desk.tool() ? { id: b.dataset.bed, x: e.clientX, y: e.clientY } : null;
      });
      S.beds.addEventListener('pointermove', e => {
        if (!from || !(e.buttons & 1) || !S.ok || Math.hypot(e.clientX - from.x, e.clientY - from.y) < START) return;
        const { id, x, y } = from, r = S.beds.querySelector(`[data-bed="${CSS.escape(id)}"]`).getBoundingClientRect(), p = say().plantingAt(id, desk.day(), [x - r.left, y - r.top], [r.width, r.height]);
        from = null;
        if (!p) return;
        const part = say().partOf(desk.lay().bed(id), desk.day(), p), level = r.width > r.height, a = level ? r.width * (part ? part.f0 : 0) : r.height * (1 - (part ? part.f1 : 1));
        desk.view.adopt(e, at => take(id, at, p, level ? [x - r.left - a, y - r.top] : [x - r.left, y - r.top - a]));
      });
      S.beds.addEventListener('pointerup', () => {
        from = null;
      });
    }

    // ── the line at the foot ──
    /** On a phone the beds that can have it are listed in their garden or under the farm (js/mapfarm.js). */
    function small() {
      const off = Parts.key('Cancel', cancel, { look: 'white' }), go_ = Parts.key('Move it', () => go(false), { look: 'go' }), bar = root.LRFMapFarm.bar([off, go_]);
      foot = { go: go_, bar };
      return bar.parts;
    }
    function strip() {
      if (Parts.onPhone()) return small();
      const lead = h('b'), note = h('small'), other = Parts.key('Another garden', everywhere, { look: 'white' }), off = Parts.key('Cancel', cancel, { look: 'white' }), go_ = Parts.key('Move it', () => go(false), { look: 'go' });
      foot = { lead, note, other, go: go_ };
      return [h('p.np-answers', { role: 'status', dataset: { hook: 'move-says' } }, lead, note), h('div.np-keys', other, off, go_)];
    }
    const near = id => {
      const b = desk.lay().bed(id);
      return together(id, m.id) && b.number ? `bed ${b.number}` : say().where(id);
    };
    function fresh() {
      if (!m || !foot) return;
      const a = m.to && m.can.get(m.to), n = lit().length;
      foot.go.disabled = !a;
      foot.go.textContent = a && a.how === 'trade' ? 'Trade places' : 'Move it';
      const note = a ? `To ${near(m.to)}, ${picks(a.res.r)}${a.how === 'trade' ? `. ${traded(a)} comes to ${near(m.id)}` : ''}` : m.hand ? 'Let go over a marked bed. With Alt a copy is left' : m.far ? `${n} bed${n === 1 ? '' : 's'} on the farm can take it` : 'Press one of the marked beds';
      if (foot.bar) {
        foot.bar.set(`Move ${m.name}`, note);
        return;
      }
      foot.lead.textContent = `Move ${m.name}`;
      foot.note.textContent = note;
      foot.other.hidden = m.far;
    }

    const tool = {
      kind: 'move',
      near: () => (m.far ? lit().map(a => a.id) : []),
      /** The beds that can have it, its own garden's first. */
      offers() {
        const other = a => (together(a.id, m.id) ? 0 : 1);
        return lit().slice().sort((a, b) => other(a) - other(b)).map(a => ({ bed: a.id, detail: a.how === 'trade' ? `Trades with ${traded(a)}` : a.how === 'part' ? `${UI.num(a.res.r.physicalLength, 1)} ft free` : '', word: E.validDate(a.first) ? 'Pick' : '', day: E.validDate(a.first) ? said(a.first) : '', on: m.to === a.id }));
      },
      front(day) {
        if (front.day !== day) made();
        return front;
      },
      strip, fresh,
      press: id => choose(id),
      pointed(id) {
        const a = m.can.get(id);
        return !a ? null : a.how === 'trade' ? { name: `Trades with ${traded(a)}`, rest: '' } : { name: a.how === 'part' ? `${UI.num(a.res.r.physicalLength, 1)} ft free` : 'Free', rest: picks(a.res.r) };
      },
      /** The garden the grower stood in is closed: the farm answers now. */
      away() {
        if (!m.far) widely();
      },
      /** The grower has gone on to another garden with it. */
      into(g) {
        if (!m.far && g.id !== gardenOf(m.id).id) widely();
      },
      esc() {
        cancel();
        return true;
      },
      farm() {
        const p = eng().planting(m.p.id);
        if (leaves || !p || !desk.lay().bed(p.bedId)) return false;
        for (const L of m.lifts) L.el.remove();
        Object.assign(m, { p, id: p.bedId, name: nameOf(p), date: E.s2d(p.date), can: look(p), to: null, lifts: [] });
        made();
        later(0, up);
        return true;
      },
      end() {
        for (const L of m ? m.lifts : []) drop(L, 190);
        if (m && m.hand) m.hand.el.remove();
        still_();
        m = front = foot = null;
        leaves = false;
      }
    };
    return { start, take, hands, tool };
  }
  root.LRFMapMove = { create };
})(window);
