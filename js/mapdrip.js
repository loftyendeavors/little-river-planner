/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* A bed's drip lines on its card (#1490): the bed from above, its rows running from left to right with the plants at their spacing and every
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
  const LEAF = 'M0 0C-.2-.14-.36-.52 0-1C.32-.58.2-.16 0 0Z';
  /** A round head from above: its edge in nine soft waves. */
  const HEAD = (() => {
    const at = (i, r) => {
      const a = i / 18 * 2 * Math.PI;
      return `${round3(Math.sin(a) * r)} ${round3(-Math.cos(a) * r)}`;
    };
    return `M${at(17, 0.86)}${Array.from({ length: 9 }, (_, i) => `Q${at(2 * i, 1.16)} ${at(2 * i + 1, 0.86)}`).join('')}Z`;
  })();
  /** How wide across a plant is drawn, in inches: its spacing in the row, held small enough for the gap between rows. */
  const span = (inRow, gap) => Math.max(1.6, Math.min(10.5, inRow * 0.9, gap * 0.78));
  /** One plant from above in a circle of radius 1, for a picture's <defs>: a <use> of #id draws it. A rosette, or a round head where rows stand close. */
  function glyph(id, close) {
    const use = (what, turn, scale, fill) => s('use', { href: `#${id}-${what}`, transform: `rotate(${turn}) scale(${scale})`, fill });
    const one = close ? [use('head', 0, 1, '#5ead6a'), use('head', 20, 0.7, '#8bca8c'), use('head', 0, 0.42, '#c0e8b0'), s('circle', { r: 0.2, fill: '#def4cb' })]
      : [...[0, 1, 2, 3, 4, 5, 6].map(i => use('leaf', i * 360 / 7, 1, `url(#${id}-deep)`)), ...[0, 1, 2, 3, 4].map(i => use('leaf', 26 + i * 72, 0.62, `url(#${id}-pale)`)), s('circle', { r: 0.11, fill: '#c5efc6' })];
    const fade = (name, from, to) => s('linearGradient', { id: `${id}-${name}`, x1: 0, y1: 1, x2: 0, y2: 0 }, s('stop', { offset: 0, 'stop-color': from }), s('stop', { offset: 1, 'stop-color': to }));
    return [s('path', { id: `${id}-leaf`, d: LEAF }), s('path', { id: `${id}-head`, d: HEAD }), fade('deep', '#2c7a50', '#4f9c6d'), fade('pale', '#4c9a6c', '#93d3a5'), s('g', { id }, one)];
  }
  /** The darker ground under a row, for a picture's <defs>. */
  const band = id => s('linearGradient', { id, x1: 0, y1: 0, x2: 0, y2: 1 }, [['0', '#b9dcc1'], ['0.5', '#aad4b3'], ['1', '#b9dcc1']].map(([offset, color]) => s('stop', { offset, 'stop-color': color })));
  let made = 0;
  /**
   * The plants of every row, over the bands of the rows and the drip lines (under), clipped by the picture's edge. k: pixels to an inch. Rows of
   * three and more stand close and are round heads, set in between each other. parts: who has which rows of it, from where to where along it.
   */
  function plants(R, parts, k, wide, under) {
    const id = `np-plant-${++made}`, close = R.n > 2;
    const sets = parts.map(p => {
      const dia = span(p.inRow, R.gap || R.W), step = Math.max(p.inRow, dia), size = dia * k / 2, a = p.from * wide, end = p.to < 1 ? p.to * wide - size * 0.6 : wide + size, spots = [];
      p.at.forEach((y, row) => {
        for (let i = 0, x = step * (close ? 0.5 + (row % 2) / 2 : 0.5); a + x * k < end; i++, x += step) spots.push([a + x * k, y * k, i * 13 + row * 29]);
      });
      return { size, spots, pale: p.pale };
    });
    return s('svg', { class: 'np-bed-above', 'aria-hidden': 'true', style: { height: `${R.W * k}px` } },
      s('defs', {}, band(`${id}-band`), glyph(id, close)),
      under(`url(#${id}-band)`),
      sets.map(({ size, spots, pale }) => s('g', { class: 'np-plants', opacity: pale ? 0.5 : null }, spots.map(([x, y, turn]) => s('use', { href: `#${id}`, transform: `translate(${round3(x)} ${round3(y)}) rotate(${turn}) scale(${round3(size)})` })))));
  }
  const inches = v => {
    const half = Math.round(v * 2) / 2;
    return `${Number.isInteger(half) ? half : half.toFixed(1)} in.`;
  };
  /**
   * The bed from above, W wide and H high. Every line lies on whole pixels of the screen and all are equally thick, so none is blurred or looks stronger. They are
   * drawn, not boxes of the page: a browser rounds a box's edges by itself, and two lines of one thickness then differ by a pixel.
   * parts: { at: the inches of its rows, from, to: 0 to 1 along the bed, inRow, pale }, one for each planting. chosen: the line in hand in Adjust.
   */
  function plot({ R, at, parts, chosen }, W, H) {
    const D = root.devicePixelRatio || 1, f = v => Math.round(v * D) / D, k = H / R.W, band = Math.min(10.7, (R.gap || R.W) * 0.86) * k, thick = Math.max(1, Math.round(Math.max(1.5, Math.min(chosen == null ? 2.5 : 4, k * 0.72)) * D)) / D;
    const line = (v, i) => {
      const size = thick + (i === chosen ? Math.max(1, Math.round(D)) / D : 0);
      return s('rect', { class: 'np-drip-line', width: '100%', y: f(v * k - size / 2), height: size });
    };
    return plants(R, parts, k, W, fill => [parts.map(p => p.at.map(y => s('rect', { x: `${p.from * 100}%`, width: `${(p.to - p.from) * 100}%`, y: f(y * k - band / 2), height: f(band), fill, opacity: p.pale ? 0.55 : null }))), at.map(line)]);
  }
  /** The same for Adjust, over the whole bed. choose: one line is in hand, and each says its inches at the left. */
  function picture({ R, at }, inRow, { chosen, choose } = {}) {
    const BL = root.LRFBedLines, phone = Parts.onPhone(), D = root.devicePixelRatio || 1, f = v => Math.round(v * D) / D, low = root.innerHeight < 780, tall = choose ? (phone || low ? 190 : 230) : phone ? 126 : low ? 136 : 170, k = tall / R.W;
    const bed = plot({ R, at, parts: [{ at: R.at, from: 0, to: 1, inRow }], chosen }, phone ? root.innerWidth : 388, tall);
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
      return R.n ? { p, T, R, n: T.n, at: T.at, inRow: +eng.calc(p).inRow || 12, date: card.date } : null;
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
          at ? picture({ R, at }, x.inRow, { chosen, choose: i => change(() => { draft.chosen = i; })() }) : picture(x, x.inRow),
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
  root.LRFMapDrip = { create, plot, where, glyph, band, span };
})(window);
