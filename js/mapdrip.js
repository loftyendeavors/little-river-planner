/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* A bed's drip lines on its card (#1490): the bed from above, its rows running from left to right, a dot for each plant at its spacing, and every
 * drip line where it lies, and Adjust, where the grower says how many there are and how far each lies from its row.
 *
 *   const drip = LRFMapDrip.create({ again, close, moved })     again: the card is to be drawn once more; close: it is put away; moved: the lines in Adjust lie another way
 *   drip.adjust(card)        Adjust in the card's place while it is open for this planting, or null
 *   drip.lines(card)         { across, at }: the lines as the card shows them, for the same bed on the Map; null where none are known
 *   drip.start(card)         Adjust opens for this card's planting
 *   drip.end()               Adjust goes, and what was not saved with it; false when it was not open
 *
 * card is what js/mapsay.js gives. Where rows and lines lie is js/bedlines.js; how many there are, js/waterfeed.js. What is changed in Adjust is
 * a draft, seen here and on the Map, until one of the two Save keys writes it.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, Parts = root.LRFParts, { h, s } = UI;
  const { round3 } = root.LRFSpring;

  // ── the picture ──
  /** The room a plant is drawn with, in inches across: its spacing in the row, held small enough for the gap between rows. */
  const span = (inRow, gap) => Math.max(1.6, Math.min(10.5, inRow * 0.9, gap * 0.78));
  const DOT = 0.56;   // of its room, how much the plant's own dot takes
  let made = 0;
  /**
   * One dot a plant, and the pale room round it, as two layers: the drip lines lie over the room and under the dots, so a line right on its row is
   * still seen between the plants. sets: { spots: [[x, y, how faint, 0 to 1, where it fades]], size: half the room's width, pale }.
   */
  function dots(sets) {
    const id = `np-dot-${++made}`, layer = (name, share, fill) => s('g', { class: name }, sets.map(({ spots, size, pale }) => s('g', { opacity: pale ? 0.45 : null }, spots.map(([x, y, faint]) => s('circle', { cx: round3(x), cy: round3(y), r: round3(size * share), fill, opacity: faint || null })))));
    return {
      shade: s('linearGradient', { id, x1: 0, y1: 0, x2: 0, y2: 1 }, s('stop', { offset: 0, 'stop-color': '#2f8a58' }), s('stop', { offset: 1, 'stop-color': '#185535' })),
      rooms: layer('np-dot-room', 1), plants: layer('np-dots', DOT, `url(#${id})`)
    };
  }
  /**
   * Where the plants of one planting stand, in pixels. Three rows and more are set in between each other. Seed closer than span's least is drawn
   * a little wider than it stands: its inches are written.
   */
  function stand(p, R, k, wide) {
    const dia = span(p.inRow, R.gap || R.W), step = Math.max(p.inRow, dia) * k, size = dia * k / 2, from = p.from * wide, end = p.to < 1 ? p.to * wide - size * 0.6 : wide + size;
    const rows = p.at.map((y, row) => {
      const spots = [];
      for (let x = from + Math.max(size + 2, step / 2) + (R.n > 2 ? (row % 2) * step / 2 : 0); x < end; x += step) spots.push([x, y * k]);
      return spots;
    });
    return { rows, spots: rows.flat(), size, step, pale: p.pale };
  }

  // ── its inches ──
  const TAG = 20, said = v => `${UI.num(v, 1)} in.`;
  const tag = (x, y, wide, word) => s('g', { class: 'np-inch' }, s('rect', { x: round3(x), y: round3(y - TAG / 2), width: wide, height: TAG, rx: TAG / 2 }), s('text', { x: round3(x + wide / 2), y: round3(y + 4.5), 'text-anchor': 'middle' }, word));
  const tagWide = word => Math.ceil(root.LRFMapDraw.width(word, 13, 600)) + 14;
  const bracket = d => s('path', { class: 'np-inch-line', d });
  /**
   * From plant to plant and from row to row, for a bed with one planting. The first stands where it hides neither plants nor drip lines if there is
   * such a place; the second at the right, in ground the dots leave free (room: how much). Plants too close for a bracket have the words alone.
   */
  function measures(p, S, at, k, W, H) {
    const across = p.at.length > 1 && p.rowSp > 0, end = Math.min(W, p.to * W), short = W - end > 80, lines = at.map(v => v * k), ys = p.at.map(v => v * k), out = [];
    const near = (y, list) => Math.min(...list.map(v => Math.abs(v - y)), 999);
    let room = 0;
    if (across) {
      const word = said(p.rowSp), wide = tagWide(word), [a, b] = ys, beside = b - a < TAG + 18;   // too low for the words on the bracket: they stand beside it
      const x = short ? end + 14 : W - 12 - wide + (beside ? -8 : wide / 2), mids = Array.from({ length: Math.max(1, Math.floor((b - a - TAG - 10) / 2)) }, (_, i) => (a + b) / 2 + (i % 2 ? 1 : -1) * Math.ceil(i / 2));
      const y = beside ? (a + b) / 2 : mids.find(v => near(v, lines) > TAG / 2 + 2) || (a + b) / 2;
      out.push(bracket(`M${round3(x - 5)} ${round3(a)}H${round3(x)}V${round3(b)}H${round3(x - 5)}`), tag(beside ? x + 8 : short ? Math.max(x - wide / 2, end) : x - wide / 2, y, wide, word));
      room = short ? 0 : W - x + (beside ? 12 : wide / 2 + 6);
    }
    const limit = end - room, free = S.size * DOT, clear = ({ y }) => Math.min(0, near(y, ys) - free - TAG / 2 + 2) + Math.min(0, near(y, lines) - TAG / 2 - 2);
    const spots = [...ys.slice(1).map((y, i) => ({ y: (y + ys[i]) / 2, row: i, way: -1 })), { y: ys[0] - S.size - 14, row: 0, way: 1 }, { y: ys[ys.length - 1] + S.size + 14, row: ys.length - 1, way: -1 }].filter(o => o.y >= TAG / 2 + 3 && o.y <= H - TAG / 2 - 3);
    const o = (spots.length ? spots : [{ y: H / 2, row: 0, way: -1 }]).reduce((best, v) => (clear(v) > clear(best) + 0.5 ? v : best)), row = S.rows[o.row].map(v => v[0]);
    const i = ys.length > 1 && row[2] < limit ? 1 : 0, [a, b] = [row[i], row[i + 1]], word = said(p.inRow), wide = tagWide(word), on = b - a >= wide + 4;
    if (b - a >= 14 && near(o.y, ys) > free + 5 && (on ? b : b + 8 + wide) < limit) {
      const tick = o.y + o.way * Math.max(4, Math.min(10, near(o.y, ys) - S.size - 2));
      out.push(bracket(`M${round3(a)} ${round3(tick)}V${round3(o.y)}H${round3(b)}${on ? `V${round3(tick)}` : `V${round3(tick)}M${round3(b)} ${round3(o.y)}h8`}`), tag(on ? (a + b - wide) / 2 : b + 8, o.y, wide, word));
    } else {
      const apart = `${word} apart`, all = tagWide(apart);
      if (all + 24 < limit) out.push(tag(p.from * W + 12, o.y, all, apart));
    }
    return { room, marks: out };
  }
  const inches = v => {
    const half = Math.round(v * 2) / 2;
    return `${Number.isInteger(half) ? half : half.toFixed(1)} in.`;
  };
  /**
   * The bed from above, W wide and H high. Every line lies on whole pixels of the screen and all are equally thick, so none is blurred or looks stronger. They are
   * drawn, not boxes of the page: a browser rounds a box's edges by itself, and two lines of one thickness then differ by a pixel.
   * parts: { at: the inches of its rows, from, to: 0 to 1 along the bed, inRow, rowSp, pale }, one for each planting; one alone has its inches written.
   * chosen: the line in hand in Adjust. pale: the lines are Scout's and nobody has taken them.
   */
  function plot({ R, at, parts, chosen, pale }, W, H) {
    const D = root.devicePixelRatio || 1, f = v => Math.round(v * D) / D, k = H / R.W, band = Math.min(10.7, (R.gap || R.W) * 0.86) * k, thick = Math.max(1, Math.round(Math.max(1.5, Math.min(chosen == null ? 2.5 : 4, k * 0.72)) * D)) / D;
    const line = (v, i) => {
      const size = thick + (i === chosen ? Math.max(1, Math.round(D)) / D : 0);
      return s('rect', { class: pale ? 'np-drip-line pen' : 'np-drip-line', width: '100%', y: f(v * k - size / 2), height: size });
    };
    const sets = parts.map(p => stand(p, R, k, W)), { room, marks } = parts.length === 1 ? measures(parts[0], sets[0], at, k, W, H) : { room: 0, marks: [] };
    if (parts.length === 1 && parts[0].to >= 1) {   // it runs on past the picture: whole plants, fainter toward the end, which is before the inches between the rows
      const end = W - room - sets[0].size;
      sets[0].spots = sets[0].spots.filter(v => v[0] <= end).map(([x, y]) => [x, y, x > end - 60 ? round3(0.2 + 0.8 * (end - x) / 60) : 0]);
    }
    const { shade, rooms, plants } = dots(sets);
    return s('svg', { class: 'np-bed-above', 'aria-hidden': 'true', style: { height: `${H}px` } },
      s('defs', {}, shade),
      parts.map(p => p.at.map(y => s('rect', { class: 'np-bed-row', x: `${p.from * 100}%`, width: `${(p.to - p.from) * 100}%`, y: f(y * k - band / 2), height: f(band), opacity: p.pale ? 0.55 : null }))),
      rooms, at.map(line), plants, marks);
  }
  /** The same for Adjust, over the whole bed. choose: one line is in hand, and each says its inches at the left. */
  function picture({ R, at, inRow, rowSp }, { chosen, choose } = {}) {
    const BL = root.LRFBedLines, phone = Parts.onPhone(), D = root.devicePixelRatio || 1, f = v => Math.round(v * D) / D, low = root.innerHeight < 780, tall = choose ? (phone || low ? 190 : 230) : phone ? 126 : low ? 136 : 170, k = tall / R.W;
    const bed = plot({ R, at, parts: [{ at: R.at, from: 0, to: 1, inRow, rowSp }], chosen }, (phone ? root.innerWidth - 32 : 380) - (choose ? 66 : 0), tall);
    if (!choose) return bed;
    const mid = i => (at[i] + at[i + 1]) / 2 * k, off = v => inches(Math.abs(v - BL.beside(v, R)));
    return h('div.np-bed-lines', { role: 'group', 'aria-label': 'The bed’s drip lines' }, bed, at.map((v, i) => {
      const y = f(v * k), top = Math.max(i ? mid(i - 1) : 0, y - 22), foot = Math.min(i < at.length - 1 ? mid(i) : tall, y + 22);
      return h('button', { type: 'button', 'aria-pressed': String(i === chosen), 'aria-label': `Line ${i + 1}, ${off(v)} from its row`, style: { top: `${f(top)}px`, height: `${f(foot - top)}px`, '--np-at': `${round3(y - top)}px` }, onclick: () => choose(i) }, h('span', off(v)), h('i'));
    }));
  }

  // ── its words ──
  const many = n => `${n} drip line${n === 1 ? '' : 's'}`;
  /** Where the lines lie, in one phrase: "4 in. from the rows", "Midway, 10 in. from the rows". */
  function where({ R, at }) {
    const BL = root.LRFBedLines, row = R.n > 1 ? 'the rows' : 'the row', mids = at.filter(v => BL.midwayAfter(v, R) >= 0).length, all = mids === at.length;
    const off = at.filter(v => all || BL.midwayAfter(v, R) < 0).map(v => Math.abs(v - BL.beside(v, R))), near = inches(Math.min(...off)), far = inches(Math.max(...off));
    const said = far === '0 in.' ? `Right on ${row}` : `${near === far ? near : `${near.replace(' in.', '')} to ${far}`} from ${row}`;
    return all ? `Midway, ${said}` : mids ? `${said}, ${mids} midway` : said;
  }
  const cropOf = p => UI.cropOne((App.state.engine.crop(p.cropId) || {}).name).toLowerCase();

  function create({ again, close, moved }) {
    let draft = null;   // { of, was, at: null until the grower says how many, side of each line's row, chosen }
    /** The lines of a card's planting on its day; null where the ground has no drip lines. */
    function read(card) {
      const eng = App.state.engine, p = card.planting && card.date && eng.planting(card.planting), bed = p && eng.bedOf(p.bedId);
      if (!p || !eng.isSoilBed(bed) || eng.isPool(bed)) return null;
      const T = root.LRFBedLines.tapeOf(eng, p, { date: card.date }), R = T.R || root.LRFBedLines.rowsAcross(eng, bed, p);
      return R.n ? { p, T, R, n: T.n, at: T.at, inRow: +eng.calc(p).inRow || 12, rowSp: +eng.calc(p).rowSp || 0, date: card.date } : null;
    }
    const most = () => root.LRFWaterFeed.MOST_LINES, known = x => x.n > 0 && x.n <= most();
    const usualOf = x => (App.state.engine.crop(x.p.cropId) || {}).tapeLines;
    function said(label) {
      UI.toast(label, { label: 'Undo', run: App.undo });
    }
    /** One planting for each bed of this crop in its garden, by the plan as it is now. */
    const bedsOf = x => root.LRFBedLines.cropBeds(App.state.engine, x.p, x.date);
    /**
     * One step, one Undo. x: the bed as the card shows it; all: the plantings of the crop's beds as the key counted them, or null for this bed.
     * A card can stand a moment after the plan has changed under it (another device's, or this one's on another page), and a planting is written
     * whole: so the plantings are taken from the plan as it is now, and where the bed is another than the one shown, the card is drawn again instead.
     */
    function save(card, x, at, all) {
      const y = read(card), of = y && (all ? bedsOf(y) : [y.p]), ids = list => list.map(p => p.id).join();
      if (!y || key(y) !== key(x) || (all && ids(of) !== ids(all))) {
        draft = null;
        again();
        return;
      }
      const eng = App.state.engine, now = new Date().toISOString(), ops = of.flatMap(p => root.LRFBedLines.layOps(eng, p, at, x.R, x.date, now)), label = `${of.length > 1 ? `${of.length} ${cropOf(x.p)} beds` : App.cropLabel(x.p)}: ${many(at.length)}, ${where({ R: x.R, at }).replace(/^\w/, c => c.toLowerCase())}`;
      draft = null;
      // nothing of the plan's dates, ground or rows is touched, so there is nothing to check it against
      if (ops.length && App.commit(label, ops, { unchecked: true })) said(label);
      again();   // at once: the Map draws itself again only a moment after a change
    }
    const sides = (side, choose) => Parts.segment('Where the drip lines lie', [['rows', 'On the rows'], ['between', 'Between rows']], side, choose);
    /** What the grower is asked where the count is not known, or is more than a bed takes. */
    const asks = x => (x.n ? `Saved with ${x.n}, and ${most()} is the most. How many are in this bed?` : 'How many are in this bed?');

    function start(card) {
      const x = read(card);
      if (!x || App.windowState()) return;
      draft = { of: x.p.id, was: null, at: null, ways: [], chosen: 0 };
      again();
    }

    const key = x => JSON.stringify([x.p.bedId, x.n, x.at, x.R.at]);
    /** The draft is this planting's, and the plan under it is as it was when Adjust opened. */
    function open(card) {
      const x = draft && read(card);
      if (x && draft.was == null) Object.assign(draft, { was: key(x), at: known(x) ? x.at : null });   // from the plan as it is now: a card can stand a moment after an Undo
      if (!x || draft.of !== x.p.id || draft.was !== key(x) || App.windowState()) draft = null;
      return draft && x;
    }
    function adjust(card) {
      const x = open(card), BL = root.LRFBedLines;
      if (!x) return null;
      const el = h('div.np-adjust'), { R } = x, others = bedsOf(x), all = `Save all ${others.length} ${cropOf(x.p)} beds`;
      const lay = at => Object.assign(draft, { at, ways: [], chosen: Math.min(draft.chosen, at.length - 1) });
      function fill() {
        const { at, chosen } = draft, held = el.contains(document.activeElement) && nameOf(document.activeElement);
        /** A press on a draft that has gone (saved a moment ago, the bed changed, the plan taken by another window) brings the card back. */
        const still = act => () => (open(card) ? act() : again());
        const change = act => still(() => {
          act();
          fill();
          moved();
        });
        const by = way => BL.nudge(at, R, chosen, way, draft.ways[chosen]);
        el.replaceChildren(...[
          h('header.np-drawer-head', Parts.key('', () => {
            draft = null;
            again();
          }, { icon: 'left', label: 'Back' }), h('p', h('b', 'Drip lines'), h('small', `${card.name}, ${card.place}`)), root.LRFMapCard.close(close)),
          at ? picture({ ...x, at }, { chosen, choose: i => change(() => { draft.chosen = i; })() }) : picture(x),
          at ? null : h('p.np-drip-ask', asks(x)),
          at && R.n > 1 ? sides(BL.sideOf(at, R), side => change(() => side === BL.sideOf(at, R) || lay(BL.onSide(side, R, usualOf(x), most()).at))()) : null,
          h('div.np-drip-row', h('b', 'Lines in this bed'), Parts.segment('Lines in this bed', Array.from({ length: most() }, (_, i) => [i + 1, String(i + 1)]), at ? at.length : 0, n => change(() => (at && at.length === n) || lay(BL.laid(BL.usual(n, R), R)))())),
          at ? h('div.np-drip-row', h('b', `Line ${chosen + 1}, from its row`), distance(at[chosen], by, change)) : null,
          h('div.np-card-keys', others.length > 1 ? Parts.key(root.LRFMapDraw.width(all, 15, 600) < 192 ? all : `Save all ${others.length} beds`, still(() => save(card, x, draft.at, others)), { look: 'pale', shut: !at }) : null, Parts.key('Save this bed', still(() => save(card, x, draft.at, null)), { look: 'go', shut: !at }))
        ].filter(Boolean));
        const next = held && [...el.querySelectorAll('button')].find(b => nameOf(b) === held);
        if (next) next.focus({ preventScroll: true });
      }
      /** Minus and plus: an inch nearer to its row, an inch farther. The side of the row it lies on is kept, also from right on the row. */
      function distance(v, by, change) {
        const step = way => change(() => {
          const off = v - BL.beside(v, R), next = by(way);
          if (off && BL.midwayAfter(v, R) < 0) draft.ways[draft.chosen] = Math.sign(off);   // midway it is as near to either row, and keeps the one it came from
          if (next) draft.at = next;
        })();
        const box = Parts.stepper(`Line ${draft.chosen + 1}, inches from its row`, inches(Math.abs(v - BL.beside(v, R))), '', step), [less, more] = box.querySelectorAll('button');
        less.disabled = !by(-1);
        more.disabled = !by(1);
        return box;
      }
      fill();
      return [el];
    }
    const nameOf = b => b.getAttribute('aria-label') || b.textContent;
    return {
      start, adjust,
      lines(card) {
        const x = read(card), at = x && (draft && open(card) && draft.at ? draft.at : x.at);
        return at && at.length ? { across: x.R.W, at } : null;
      },
      end() {
        const was = !!draft;
        draft = null;
        return was;
      }
    };
  }
  root.LRFMapDrip = { create, plot, where, dots, span };
})(window);
