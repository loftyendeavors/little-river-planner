/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* The Map on a phone (#1392).
 *
 * The farm fills the screen, folded once. A garden that is pressed grows out of its own place until it fills the screen, and stays that garden:
 * every bed where it lies in the field, its words upright. What is being done comes up from the foot, and the farm stays in sight over it.
 *
 *   LRFMapPocket.on()                         is the planner on a phone?
 *   LRFMapPocket.fold(lay, w, h)              the same farm for a screen of w by h: another { gardens, box, bed(id) } of js/maplay.js. A farm that is
 *                                             tall already keeps its shape
 *   new LRFMapPocket.Opened(over, { … })      js/mapgarden.js, which it is on a computer; on a phone the opened garden is this file's
 *   LRFMapPocket.sheet({ title, note, rows, keys })     what comes up from the foot, as elements. rows: as js/mapsay.js (inFront) lists them,
 *                                             each with go: what a press on it does
 *   LRFMapPocket.TOP, FOOT, SHEET             how far the head lies over the farm; how high its keys, and a sheet, stand at the foot
 */
(function (root) {
  'use strict';
  const UI = root.LRFUI, Parts = root.LRFParts, Cards = root.LRFMapCard, Draw = root.LRFMapDraw, Lay = root.LRFMapLay, { h } = UI;
  const { Spring, LEN, still, later, clamp, smooth, lerp, round3, round5, move } = root.LRFSpring;
  const TOP = 60, FOOT = 72, SHEET = 308, SIDE = 12, PAD = 12, GAP = 6;
  const on = Parts.onPhone;

  // ── the farm, folded ──
  const NAME = 24;   // the screen's pixels a garden's name needs between one garden and the next
  const bounds = list => {
    const x = Math.min(...list.map(o => o.q[0])), y = Math.min(...list.map(o => o.q[1]));
    return [x, y, Math.max(...list.map(o => o.q[0] + o.q[2])) - x, Math.max(...list.map(o => o.q[1] + o.q[3])) - y];
  };
  /** Cut from north to south where no garden stands in the way, with the east half under the west half: the cut that shows the farm largest. */
  function halves(all, W, H) {
    const whole = bounds(all);
    let best = { s: Math.min(W / whole[2], H / whole[3]), list: [all] };
    for (const x of all.map(o => o.q[0] - 3)) {
      if (all.some(o => o.q[0] < x && o.q[0] + o.q[2] > x)) continue;
      const west = all.filter(o => o.q[0] < x), east = all.filter(o => o.q[0] >= x);
      if (!west.length || !east.length) continue;
      const a = bounds(west), b = bounds(east), s = Math.min(W / Math.max(a[2], b[2]), H / (a[3] + b[3] + NAME));
      if (s > best.s * 1.05) best = { s, list: [west, east] };
    }
    return best;
  }
  /** How many gardens stand over each one, in the longest line of them; gardens that begin on one line count the same. */
  function depths(list) {
    for (const o of list) o.over = 0;
    for (const o of list.slice().sort((a, b) => a.q[1] - b.q[1])) {
      const above = list.filter(p => p.q[1] + p.q[3] <= o.q[1] + 1 && p.q[0] < o.q[0] + o.q[2] && p.q[0] + p.q[2] > o.q[0]);
      o.over = above.length ? 1 + Math.max(...above.map(p => p.over)) : 0;
      for (const p of list) if (Math.abs(p.q[1] - o.q[1]) < 3) p.over = o.over = Math.max(p.over, o.over);
    }
    return Math.max(...list.map(o => o.over));
  }
  /** The least ground between a garden and the one under it. */
  function closest(list) {
    const gaps = list.flatMap(o => list.filter(p => p !== o && p.q[1] >= o.q[1] + o.q[3] - 1 && p.q[0] < o.q[0] + o.q[2] && p.q[0] + p.q[2] > o.q[0]).map(p => p.q[1] - o.q[1] - o.q[3]));
    return gaps.length ? Math.min(...gaps) : Infinity;
  }
  function fold(lay, W, H) {
    if (!lay.gardens.length || !(W > 0) || !(H > 0)) return lay;
    const all = lay.gardens.map(g => ({ g, q: g.sheet })), { s, list } = halves(all, W, H), wide = Math.max(...list.map(half => bounds(half)[2])), scale = Math.min(W / wide, s * 1.5);
    const more = Math.max(0, NAME / scale - Math.min(...list.map(closest)));   // the rows move apart until each name has its room
    let from = 0;
    const lands = (p, q) => p.to[0] < q.to[0] + q.to[2] && p.to[0] + p.to[2] > q.to[0] && p.to[1] < q.to[1] + q.to[3] && p.to[1] + p.to[3] > q.to[1];
    /** One half on the screen. spread: its rows reach the full width. Without, it stands as it is, in the middle: then none can land on another. */
    function stand(half, deep, spread) {
      const [x, y, w, tall] = bounds(half), done = [];
      for (const o of half.slice().sort((a, b) => a.q[1] - b.q[1])) {
        if (done.includes(o)) continue;
        // a row of the narrower half is spread to the full width; what stands right under a garden goes along with it
        const row = half.filter(p => !done.includes(p) && Math.abs(p.q[1] - o.q[1]) < 3).sort((a, b) => a.q[0] - b.q[0]), over = row.length < 2 && done.find(p => Math.abs(p.q[0] - o.q[0]) < 3), ends = bounds(row), slack = list.length < 2 ? 0 : Math.max(0, wide - (ends[0] + ends[2] - x));
        row.forEach((p, i) => {
          p.aside = !spread ? (wide - w) / 2 : over ? over.aside : row.length > 1 ? slack * i / (row.length - 1) : 0;
          // gardens that stood on one line at the foot still do: upright beds grow longer with the ground, others move down
          const rest = (deep - p.over) * more, foot = rest > 0 && Math.abs(p.q[1] + p.q[3] - y - tall) < 3, grows = foot && p.g.kind === 'beds' && p.g.beds.every(b => !b.level);
          p.to = [p.q[0] - x + p.aside, p.q[1] - y + from + p.over * more + (foot && !grows ? rest : 0), p.q[2], p.q[3] + (grows ? rest : 0)];
          done.push(p);
        });
      }
    }
    for (const half of list) {
      const tall = bounds(half)[3], deep = depths(half);
      stand(half, deep, true);
      if (half.some((p, i) => half.slice(i + 1).some(q => lands(p, q)))) stand(half, deep, false);
      from += tall + deep * more + Math.max(NAME / scale, 18);
    }
    const where = new Map(), gardens = all.map(({ g, q, to }) => {
      const k = to[3] / q[3], beds = g.beds.map(b => ({ ...b, q: [b.q[0] - q[0] + to[0], (b.q[1] - q[1]) * k + to[1], b.q[2], b.q[3] * k] })), out = { ...g, sheet: to, beds };
      for (const b of beds) where.set(b.id, { ...b, garden: out });
      return out;
    }), [x, y, w, tall] = bounds(gardens.map(g => ({ q: g.sheet })));
    return { gardens, box: [x, y, x + w, y + tall], bed: id => where.get(id) };
  }

  // ── how the beds lie in an opened garden ──
  /**
   * { kind: 'standing' | 'lying' | 'level' | 'towers' | 'crates', w, h, boxes: [[bed's id, [x, y, w, h]], …], level }. Only a garden with more beds side
   * by side than a finger can tell apart lies down: the west bed at the top. parts(bed): how many crops stand in it end to end.
   */
  function laidOut(g, W, H, { rows, parts }) {
    const iw = W - 2 * PAD, ih = H - 2 * PAD, out = (kind, tall, boxes, more) => ({ kind, w: W, h: Math.round(tall + 2 * PAD), boxes, level: kind !== 'standing', ...more });
    if (g.kind === 'towers') {
      const lines = Math.max(...g.beds.map(b => b.line)) + 1, count = Array.from({ length: lines }, () => 0), most = Math.max(...count.map((_, i) => g.beds.filter(b => b.line === i).length)), p = clamp(ih / most, 49, 52);
      return out('towers', most * p - 5, g.beds.map(b => [b.id, [PAD + b.line * (iw / lines), PAD + count[b.line]++ * p, p - 5, p - 5]]), { pitch: p, column: iw / lines });
    }
    if (g.kind === 'crates') {
      const p = clamp((ih + 14) / Math.max(1, rows.length), 72, 84), most = Math.max(...rows.map(c => c.n));
      return out('crates', Math.max(1, rows.length) * p - 14, rows.map((c, i) => [c.id, [PAD, PAD + i * p + 24, iw * (0.4 + 0.6 * c.n / most), p - 38]]), { pitch: p });
    }
    const beds = g.beds, level = beds[0].level, longest = Math.max(...beds.map(b => b.long)), across = Lay.ranks(beds.map(b => b.q[0]), level ? 8 : 3), n = across.count, wide = (iw - GAP * (n - 1)) / n;
    if (level) {
      const columns = Array.from({ length: n }, (_, c) => beds.filter(b => across(b.q[0]) === c).sort((a, b) => a.q[1] - b.q[1])), p = clamp((ih + GAP) / Math.max(...columns.map(l => l.length)), 50, n > 1 ? 62 : 68);
      return out('level', Math.max(...columns.map(l => l.length)) * p - GAP, columns.flatMap((list, c) => list.map((b, i) => [b.id, [PAD + c * (wide + GAP), PAD + i * p, Math.max(p - GAP, wide * b.long / (n > 1 ? Math.max(...list.map(x => x.long)) : longest)), p - GAP]])));
    }
    if (wide < 60) {
      const p = clamp((ih + GAP) / beds.length, 42, 60);
      return out('lying', beds.length * p - GAP, beds.slice().sort((a, b) => a.q[0] - b.q[0] || a.q[1] - b.q[1]).map((b, i) => [b.id, [PAD, PAD + i * p, iw * Math.max(0.5, b.long / longest), p - GAP]]));
    }
    const south = Lay.ranks(beds.map(b => b.q[1] + b.q[3]), 3), r = south.count, need = Math.max(150, ...beds.map(b => 24 + 100 * parts(b))), tall = Math.min(Math.max(ih, r * 150), Math.max(iw * g.sheet[3] / g.sheet[2] * (n < 3 ? 0.8 : 1), r * need + GAP * (r - 1))), row = (tall - GAP * (r - 1)) / r;
    return out('standing', tall, beds.map(b => {
      const len = row * Math.max(0.4, b.long / longest);
      return [b.id, [PAD + across(b.q[0]) * (wide + GAP), PAD + south(b.q[1] + b.q[3]) * (row + GAP) + row - len, wide, len]];
    }), { wide });
  }

  // ── a bed as a button: its color and rows, its photo, its words ──
  const at = q => ({ left: `${round3(q[0])}px`, top: `${round3(q[1])}px`, width: `${round3(q[2])}px`, height: `${round3(q[3])}px` });
  const photo = (ids, size) => {
    const list = ids.map(id => root.LRFThumbs.get(id)).filter(Boolean).slice(0, 2);
    return list.length ? h('span.np-pit', { style: { width: `${round3(size)}px`, height: `${round3(size)}px` } }, list.map(src => h('img', { src, alt: '', draggable: 'false' }))) : null;
  };
  const plus = size => h('span.np-pit', { dataset: { plus: '' }, style: { width: `${round3(size)}px`, height: `${round3(size)}px` } }, Parts.icon('plus'));
  /** The rows a crop stands in, as soft lines along the bed. */
  function lines(parts, tone, level) {
    const { across } = parts.find(p => p.across) || {}, all = [...new Set(parts.flatMap(p => p.rows || []))].sort((a, b) => a - b);
    if (!across || !all.length) return '';
    const thick = Math.min(14, 46 / all.length), color = `color-mix(in srgb, ${tone.a} 80%, ${tone.m})`;
    return `linear-gradient(${level ? 180 : 90}deg, ${all.flatMap(a => {
      const m = 13 + 74 * clamp(a / across), [from, to] = [round3(m - thick / 2), round3(m + thick / 2)];
      return [`transparent ${from}%`, `${color} ${from}%`, `${color} ${to}%`, `transparent ${to}%`];
    }).join(', ')})`;
  }
  const paint = (parts, tone, level) => [lines(parts, tone, level), Draw.fill(tone)].filter(Boolean).join(', ');
  /** What stands end to end in a bed, from its head: [{ f0, f1, parts }]. */
  function pieces(parts) {
    const out = [];
    for (const p of parts) {
      const same = out.find(s => Math.abs(s.f0 - p.f0) < 0.01);
      if (same) same.parts.push(p);
      else out.push({ f0: p.f0, f1: p.f1, parts: [p] });
    }
    if (out.length === 1) Object.assign(out[0], { f0: 0, f1: 1 });
    return out;
  }
  const names = parts => [...new Set(parts.map(p => p.name))].join(', '), photosOf = parts => [...new Set(parts.flatMap(p => p.photos))];
  const toneOf = parts => Draw.tones.crop({ pick: parts.some(p => p.pick), grown: Math.max(...parts.map(p => p.grown || 0)) });
  const longestWord = (text, size) => Math.max(...text.split(' ').map(w => Draw.width(w, size, 600)));

  /** b: what js/mapsay.js says of the bed; q: where it lies; word: its one next date, or its answer to the question. */
  function bedOf(b, q, L, { word, small, label, press }) {
    const { level } = L, own = b.more != null ? Draw.tones.more(b.more) : null, list = pieces(b.parts), many = list.length > 1, first = list[0], tone = own || (first ? toneOf(first.parts) : b.state === 'open' ? Draw.tones.open() : Draw.tones.rest()), len = level ? q[2] : q[3];
    const ground = h('i.np-ground', { style: { background: many && !own ? 'var(--np-map-card)' : first && !own ? paint(first.parts, tone, level) : Draw.fill(tone) } }, many && !own ? list.map((s, i) => {
      const size = `${round3(len * (s.f1 - s.f0) - (i < list.length - 1 ? 2 : 0))}px`, from = `${round3(len * s.f0)}px`;
      return h('i', { style: { ...(level ? { left: from, width: size, top: 0, bottom: 0 } : { top: 'auto', bottom: from, height: size, left: 0, right: 0 }), background: paint(s.parts, toneOf(s.parts), level) } });
    }) : null);
    const number = b.number ? h('i.np-number', b.number) : null, said = word ? h('em', word) : null, state = first ? 'crop' : b.state, bare = { open: 'Open', rest: 'Resting' }[b.state];
    const el = h('button', { type: 'button', 'aria-label': label, dataset: { bed: b.id, state, lies: L.kind }, style: at(q), onclick: press }, ground);
    el.toggleAttribute('data-pick', !!first && first.parts.some(p => p.pick));
    el.toggleAttribute('data-small', !!small);
    el.toggleAttribute('data-clash', !!b.clash);
    el.toggleAttribute('data-bare', first ? !photo(photosOf(first.parts), 1) : b.state !== 'open');
    if (level) {
      const lying = L.kind === 'lying', size = q[3] - 8, room = q[2] - 8 - (lying ? 28 : 0) - (first || b.state === 'open' ? size + 10 : 0) - (lying && word ? Draw.width(word, 15, 400) + 12 : 0) - 10;
      const all = first ? names(first.parts) + (many ? ` and ${list.length - 1} more` : '') : bare, crop = first ? first.parts[0].crop : '', fits = t => Draw.width(t, lying ? 15 : 16, 600), beside = L.w - PAD - q[0] - q[2] - 10;
      // in the bed, on two lines if it must; else on the ground past its end, as on the whole farm
      const two = !lying && q[3] >= 40 && all.includes(' ') && longestWord(all, 16) <= room && fits(all) <= room * 1.7, text = fits(all) <= room || two ? all : [all, first ? names(first.parts.slice(0, 1)) : bare, crop].find(t => t && fits(t) <= Math.max(room, lying ? 0 : beside)) || all, out = !lying && L.columns === 1 && !two && fits(text) > room && beside > room;
      el.append(...[lying ? h('i.np-number', b.number) : null, first ? photo(photosOf(first.parts), size) : b.state === 'open' ? plus(size) : null, h('span.np-words-of', out ? { dataset: { out: '' }, style: { left: `${round3(q[2] + 10)}px` } } : null, h('b', text), said)].filter(Boolean));
      return el;
    }
    if (!first) {
      el.append(...[number, h('span.np-part', { style: { bottom: 0, height: `${round3(q[3] - 24)}px` } }, h('span.np-words-of', h('b', bare), said), b.state === 'open' ? plus(Math.min(64, q[2] - 8)) : null)].filter(Boolean));
      return el;
    }
    // several crops end to end: the bed's date stands once, beside its number, and each has its own name and photo
    const headed = [b.number, word].filter(Boolean).join('\u2002'), fits = Draw.width(headed, 13, 600) <= q[2] - 6;   // in a narrow bed the date goes under the name nearest its head
    if (many) el.append(h('i.np-number', fits ? headed : b.number));
    else if (number) el.append(number);
    const high = list.map((s, i) => len * (s.f1 - s.f0) - (i === list.length - 1 ? 22 : 0)), size = Math.min(q[2] - 8, 92, many ? Math.max(20, Math.min(...high) - (small ? 34 : 40) - (fits ? 0 : 16)) : high[0] * 0.5);
    list.forEach((s, i) => el.append(h('span.np-part', { style: { bottom: `${round3(len * s.f0)}px`, height: `${round3(high[i])}px` } }, h('span.np-words-of', h('b', b.called && !b.parts.some(p => p.name !== p.crop) ? b.called : names(s.parts)), many && (fits || i < list.length - 1) ? null : said), photo(photosOf(s.parts), size))));
    return el;
  }
  /** Which tower of a button the finger was on: the one nearest to it down the line. A press from the keyboard has no place: null. */
  function touched(e) {
    if (!e.detail) return null;
    const off = piece => {
      const r = piece.getBoundingClientRect();
      return Math.abs(r.top + r.height / 2 - e.clientY);
    };
    return [...e.currentTarget.querySelectorAll('[data-piece]')].reduce((best, piece) => (best && off(best) <= off(piece) ? best : piece), null)?.dataset.piece;
  }
  /** Towers side by side that say the same are one button, with their words beside them. Each is still itself: the one pressed opens. */
  function towersOf(beds, L, { due, name, press }) {
    const boxes = new Map(L.boxes), groups = [];
    for (const b of beds) {
      const last = groups[groups.length - 1], key = `${b.line}|${b.parts.map(p => p.name + p.photos + p.pick + p.grown).join()}|${b.more ?? ''}|${due(b.id)}`;
      if (last && last.key === key) last.beds.push(b);
      else groups.push({ key, beds: [b] });
    }
    return groups.map(({ beds: list }) => {
      const a = boxes.get(list[0].id), z = boxes.get(list[list.length - 1].id), part = list[0].parts[0], tone = list[0].more != null ? Draw.tones.more(list[0].more) : part ? Draw.tones.crop(part) : Draw.tones.open(), word = due(list[0].id), high = z[1] + z[3] - a[1], title = part ? part.name : 'Open';
      const one = list.length < 2 && Draw.width(title, 16, 600) + 8 + Draw.width(word, 15, 400) <= L.column - a[2] - 18;   // side by side where the line has room, else under each other
      const words = [h('b', title, one && word ? h('em', word) : null), !one && word ? h('em', word) : null, list.length > 2 ? h('em', `Towers ${list[0].number} to ${list[list.length - 1].number}`) : null];
      return h('button', { type: 'button', 'aria-label': name(list[0].id), dataset: { bed: list[0].id, lies: 'towers' }, style: at([a[0], a[1], L.column - 8, high]), onclick: e => press(touched(e) || list[0].id, e) },
        list.map(b => {
          const q = boxes.get(b.id);
          return h('span.np-tower', { dataset: { piece: b.id }, style: at([0, q[1] - a[1], q[2], q[3]]) }, h('i.np-ground', { style: { background: Draw.fill(tone) } }), part ? photo(part.photos, q[2] - 6) : null);
        }), h('span.np-words-of', { style: { left: `${round3(a[2] + 10)}px` } }, words));
    });
  }
  /** A crop's crates as one bar: picked, growing, still to plant, done. */
  function cratesOf(rows, L, { name, press }) {
    return rows.map((c, i) => {
      const q = L.boxes[i][1], unit = (q[2] - q[3]) / Math.max(1, c.n), list = [['picking', c.picking, Draw.tones.crop({ pick: true })], ['growing', c.standing - c.picking, Draw.tones.crop({ grown: 0.55 })], ['to plant', c.later, Draw.tones.open()], ['done', c.done, Draw.tones.rest()]].filter(x => x[1] > 0);
      let x = 0;
      const bar = list.map(([what, n, tone], j) => {
        const w = unit * n + (j ? 0 : q[3]), left = x, room = w - (j ? 16 : q[3] + 12);
        x += w;
        return h('i', { dataset: { what }, style: { left: `${round3(left)}px`, width: `${round3(w - (j < list.length - 1 ? 2 : 0))}px`, background: Draw.fill(tone), paddingLeft: `${j ? 8 : q[3] + 4}px` } }, [`${n} ${what}`, String(n)].find(t => Draw.width(t, 13, 600) <= room) || '');
      });
      return h('button', { type: 'button', 'aria-label': name(c.id), dataset: { bed: c.id, lies: 'crates' }, style: at([q[0], q[1] - 24, L.w - 2 * PAD, L.pitch - 8]), onclick: e => press(c.id, e) },
        h('span.np-words-of', h('b', c.crop), h('em', c.lines[0])), h('span.np-tower', { dataset: { piece: c.id }, style: at([0, 24, q[2], q[3]]) }, h('i.np-ground', { style: { background: 'var(--np-field)' } }, bar), photo([c.photo], q[3] - 8)));
    });
  }

  // ── a garden opened ──
  class Opened extends root.LRFMapGarden.Opened {
    constructor(over, page) {
      super(over, page);
      this.pane = h('div.np-pocket');
      this.pane.hidden = true;
      over.prepend(this.pane);
      this.fingers();
    }
    room() {
      return on() ? [this.view.w - 2 * SIDE, this.view.h - TOP - 12] : super.room();
    }
    asRows(g) {
      return !on() && super.asRows(g);
    }
    want(...a) {
      if (!on()) super.want(...a);
    }
    ready(...a) {
      if (!on()) super.ready(...a);
    }
    laid(g, rows) {
      if (!on()) return super.laid(g, rows);
      const [W, H] = this.room(), { say } = this, day = say.fullest ?? this.view.day;
      return laidOut(g, W, H, { rows: g.kind === 'crates' ? say.crateRows() : null, parts: b => pieces(say.partsOf(b, day)).length });
    }
    clear() {
      super.clear();
      this.pane.replaceChildren();
      this.pane.hidden = true;
    }
    /** The garden as it lies opened, not yet on the page. */
    make(g) {
      const L = this.laid(g), beds = h('div.np-map-beds'), card = h('i.np-pocket-card'), el = h('div.np-open', { role: 'group', 'aria-label': g.name, dataset: { garden: g.id, kind: g.kind }, style: { width: `${L.w}px`, height: `${L.h}px`, left: `${SIDE}px`, top: '8px' } }, h('i.np-pocket-shade'), card, beds);
      el.toggleAttribute('data-house', g.house);
      const S = { garden: g, laid: L, rows: false, at: [SIDE, TOP], el, card, beds, ok: false, key: '', springs: null, slide: null };
      this.fill(S);
      return S;
    }
    fill(S) {
      const { say, view } = this, { garden: g, laid: L } = S, { spec, key } = this.spec(g, false), full = `${key}|${view.ask}|${view.day}|${view.photos || 0}`;
      if (S.key === full) return;
      S.key = full;
      const name = id => this.tell.name(id, g), press = (id, e) => {
        if (Date.now() - (this.drawn || 0) > 300) this.tell.press(id, e);
      };
      const follows = id => {
        const { then } = say.followOf(this.lay.bed(id), say.partsOf(this.lay.bed(id), view.day), view.day);
        return then ? `${then.open ? 'open' : then.text} ${then.day}` : '';
      };
      const due = id => (view.ask === 'next' ? follows(id) : say.due(id, view.day)), held = S.beds.contains(document.activeElement) && document.activeElement.dataset.bed;
      let list;
      if (g.kind === 'crates') list = cratesOf(spec.rows, L, { name, press });
      else if (g.kind === 'towers') list = towersOf(spec.beds.map(b => ({ ...b, number: this.lay.bed(b.id).bed.bed })), L, { due: id => (['money', 'use'].includes(view.ask) ? spec.beds.find(b => b.id === id).said[0] : due(id)), name, press });
      else {
        const boxes = new Map(L.boxes), figure = ['money', 'use'].includes(view.ask), small = L.kind === 'standing' && spec.beds.some(b => b.parts.some(p => longestWord(p.name, 15) > L.wide - 8));
        L.columns = Lay.ranks(L.boxes.map(b => b[1][0]), 3).count;
        list = L.boxes.map(([id]) => spec.beds.find(b => b.id === id)).map(b => bedOf(b, boxes.get(b.id), L, { word: figure ? b.when : due(b.id), small, label: name(b.id), press: e => press(b.id, e) }));
      }
      list.forEach((el, i) => {
        el.tabIndex = i ? -1 : 0;
      });
      S.beds.replaceChildren(...list);
      if (this.picked != null) this.marks(S);
      if (held) (list.find(b => b.dataset.bed === held) || list[0]).focus({ preventScroll: true });
    }
    open(g, o = {}) {
      if (!on()) {
        super.open(g, o);
        return;
      }
      const old = this.now, { view } = this;
      if (old && old.garden.id === g.id) return;
      if (view.mode === 'fly') view.stand(view.goal);   // on its way home: it is there when the garden closes
      else if (view.mode) view.halt();
      if (old && !o.plain) {
        const all = this.order().map(x => x.id);
        this.turnTo(this.make(g), all.indexOf(g.id) < all.indexOf(old.garden.id) ? -1 : 1);
        return;
      }
      this.pane.replaceChildren();
      this.picked = null;
      const S = this.now = this.make(g);
      this.pane.hidden = false;
      this.pane.scrollTop = 0;
      this.pane.append(S.el);
      this.tell.opened(g);
      this.tell.headline(this.say.headline(g, view.day));
      view.away(true);
      const ok = () => this.stands(S);
      if (still() || o.plain) {
        ok();
        return;
      }
      this.ways(S, 0);
      this.travel(S, 1, LEN.garden, ok);
    }
    stands(S) {
      if (this.now !== S) return;
      S.ok = true;
      this.tell.stands(S);
    }
    /**
     * The way of every piece between its place on the farm and its place here: the ground by its own edges, a bed's body by its box, its photo by
     * itself, and its words last. k: where it is now, 0 on the farm and 1 opened.
     */
    ways(S, k) {
      const from = this.view.placesOf(S.garden), { laid: L } = S, places = new Map(L.boxes);
      const here = q => [q[0] - S.at[0], q[1] - S.at[1], q[2], q[3]], card = here(from.get('card')), drop = Math.min(0, card[1]) + Math.max(0, card[1] + card[3] - L.h), edge = [card[1] - drop, L.w - card[0] - card[2], L.h - (card[1] - drop + card[3]), card[0]];
      S.springs = [[new Spring({ k }, [[S.card, v => ({ transform: move(0, drop * (1 - v.k)), clipPath: `inset(${edge.map(e => `${round3(Math.max(0, e * (1 - v.k)))}px`).join(' ')} round ${round3(lerp(6, 18, v.k))}px)` })],
        [S.el.querySelector('.np-pocket-shade'), v => ({ opacity: String(round3(smooth((v.k - 0.9) / 0.1))) })]]), 0]];
      const words = [...S.beds.querySelectorAll('.np-words-of, .np-number')].map(el => [el, v => ({ opacity: String(round3(smooth((v.k - 0.86) / 0.14))) })]);
      if (words.length) S.springs.push([new Spring({ k }, words), 0]);
      const all = [...S.beds.querySelectorAll('[data-piece], button:not(:has([data-piece]))')], n = all.length;
      all.forEach((el, i) => {
        const id = el.dataset.piece || el.dataset.bed, f = from.get(id), q = places.get(id);
        if (!f || !q) return;
        const a = here(f), dx = a[0] - q[0], dy = a[1] - q[1], upright = a[3] > a[2], thick = Math.min(a[2], a[3]), box = el.getBoundingClientRect();
        const parts = [[el.querySelector('.np-ground'), v => ({ transform: `translate(${round3(dx * (1 - v.k))}px,${round3(dy * (1 - v.k))}px) scale(${round5(lerp(a[2] / q[2], 1, v.k))},${round5(lerp(a[3] / q[3], 1, v.k))})` })]];
        const pits = [...el.querySelectorAll('.np-pit')], starts = pits.length > 1 ? pieces(this.say.partsOf(this.lay.bed(id), this.view.day)).map(s => s.f0) : [0];
        pits.forEach((pit, j) => {
          const p = pit.getBoundingClientRect(), x = p.x - box.x, y = p.y - box.y, f0 = starts[j] || 0, m = thick * 0.078, size = thick - 2 * m;
          const fx = (upright ? m : a[2] * f0 + m) + dx, fy = (upright ? a[3] * (1 - f0) - thick + m : m) + dy;
          parts.push([pit, v => ({ transform: move((fx - x) * (1 - v.k), (fy - y) * (1 - v.k), lerp(size / p.width, 1, v.k)) })]);
        });
        S.springs.push([new Spring({ k }, parts), n > 1 ? (L.kind === 'lying' ? 0.13 : 0.04) * i / (n - 1) : 0]);
      });
    }
    travel(S, k, d, then) {
      let left = S.springs.length;
      for (const [spring, wait] of S.springs) spring.go({ k }, { d, wait: k ? wait : 0, done: () => {
        left -= 1;
        if (!left) then();
      } });
    }
    close(plain) {
      if (!on()) {
        super.close(plain);
        return;
      }
      const S = this.now;
      if (!S) return;
      this.now = null;
      this.picked = null;
      this.view.away(false);
      this.tell.closed(S);
      const gone = () => {
        S.el.remove();
        if (!this.now && !this.pane.childElementCount) this.pane.hidden = true;
      };
      for (const el of [...this.pane.children]) if (el !== S.el) el.remove();
      if (plain || still()) {
        gone();
        return;
      }
      S.el.inert = true;
      const y = this.pane.scrollTop;
      if (y) {   // it goes home from where the finger has drawn it
        this.pane.scrollTop = 0;
        S.at[1] -= y;
        S.el.style.top = `${8 - y}px`;
        S.springs = null;
      }
      if (S.slide) S.slide.set({ x: 0 });
      if (!S.springs) this.ways(S, 1);
      this.travel(S, 0, LEN.garden * 0.86, gone);
    }
    redraw(unroll, then) {
      if (!on()) {
        super.redraw(unroll, then);
        return;
      }
      const S = this.now;
      if (!S) return;
      this.tell.headline(this.say.headline(S.garden, this.view.day));
      const was = S.key;
      this.fill(S);
      if (S.key !== was) S.springs = null;   // other pieces: their ways are worked out again when it goes home
    }

    // ── from garden to garden, by the arrows or a finger drawn across: side by side, like pages ──
    step(by) {
      if (!on()) super.step(by);
      else if (this.now && this.lay.gardens.length > 1) this.turnTo(this.make(this.next(by)), by);
    }
    slides(S, x) {
      if (!S.slide) S.slide = new Spring({ x }, [[S.el, v => ({ transform: move(v.x, 0) })]]);
      return S.slide;
    }
    turnTo(S, way, speed) {
      const old = this.now, W = this.view.w, how = { d: LEN.page, ...(speed == null ? {} : { speed: { x: speed } }) };
      if (old.springs) for (const [s] of old.springs) s.set({ k: 1 });
      this.now = S;
      this.picked = null;
      for (const el of [...this.pane.children]) if (el !== old.el && el !== S.el) el.remove();
      if (!S.el.isConnected) this.pane.append(S.el);
      const y = this.pane.scrollTop;
      if (y) {
        old.el.style.top = `${8 - y}px`;
        this.pane.scrollTop = 0;
      }
      old.el.inert = true;
      this.slides(old, 0).go({ x: -way * W }, { ...how, done: () => old.el.remove() });
      this.slides(S, way * W).go({ x: 0 }, { ...how, done: () => this.stands(S) });
      this.tell.opened(S.garden);
      this.tell.headline(this.say.headline(S.garden, this.view.day));
    }
    fingers() {
      let c = null;
      const { pane } = this;
      pane.addEventListener('pointerdown', e => {
        if (!on() || !e.isPrimary || !this.now || !this.now.ok || e.button || this.lay.gardens.length < 2) return;
        c = { id: e.pointerId, x: e.clientX, y: e.clientY, last: e.clientX, t: e.timeStamp, speed: 0, way: 0, S: null };
      });
      pane.addEventListener('pointermove', e => {
        if (!c || e.pointerId !== c.id || !this.now) return;
        const dx = e.clientX - c.x, dy = e.clientY - c.y, W = this.view.w;
        if (!c.on) {
          if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) c = null;
          if (!c || Math.abs(dx) < 10) return;
          c.on = true;
          pane.setPointerCapture(c.id);
          if (this.now.springs) for (const [s] of this.now.springs) s.set({ k: 1 });
        }
        const way = dx < 0 ? 1 : -1;
        if (way !== c.way) {
          if (c.S) c.S.el.remove();
          c.way = way;
          c.S = this.make(this.next(way));
          c.S.el.style.top = `${8 + pane.scrollTop}px`;
          pane.append(c.S.el);
          this.slides(c.S, way * W);
        }
        c.speed = c.speed * 0.6 + 0.4 * (e.clientX - c.last) / Math.max(1, e.timeStamp - c.t) * 1000;
        c.last = e.clientX;
        c.t = e.timeStamp;
        this.slides(this.now, 0).set({ x: dx });
        c.S.slide.set({ x: dx + way * W });
      });
      const up = e => {
        if (!c || e.pointerId !== c.id) return;
        const { S, way, speed, x, on: drawn } = c, far = e.clientX - x + speed * 0.18;
        c = null;
        if (!drawn || !this.now) return;
        this.drawn = Date.now();   // the press that ends it is no press on a bed
        if (e.type === 'pointerup' && Math.abs(far) > this.view.w * 0.38 && Math.sign(far) === -way) {
          S.el.style.top = '8px';
          this.tell.turns();
          this.turnTo(S, way, speed);
          return;
        }
        this.now.slide.go({ x: 0 }, { d: LEN.small });
        S.slide.go({ x: way * this.view.w }, { d: LEN.small, done: () => S.el.remove() });
      };
      pane.addEventListener('pointerup', up);
      pane.addEventListener('pointercancel', up);
      // beside the garden: the whole farm again
      pane.addEventListener('click', e => {
        if (e.target === pane && this.now && this.now.ok && Date.now() - (this.drawn || 0) > 300) this.close();
      });
    }

    // ── a picked bed: it is marked, and stays where it is under its card ──
    marks(S) {
      for (const b of S.beds.children) b.toggleAttribute('data-on', b.dataset.bed === this.picked || !!b.querySelector(`[data-piece="${CSS.escape(this.picked ?? '')}"]`));
    }
    pick(id, room) {
      if (!on()) {
        super.pick(id, room);
        return;
      }
      this.picked = id;
      if (this.now) this.marks(this.now);
    }
    aside(id, room) {
      if (!on()) super.aside(id, room);
    }
    drip(id, lines) {
      if (!on()) super.drip(id, lines);   // on a phone the card lies over the garden, and shows the lines itself
    }
    point(id) {
      if (!on()) super.point(id);
    }
  }

  // ── what comes up from the foot ──
  /** Its head is a key: pressed, the list has the whole height, and pressed again the farm is in sight. */
  function sheet({ title, note, rows, keys, more }) {
    const head = h('b', title), about = h('small', note), list = h('div.np-map-list'), grip = h('button.np-grip', { type: 'button', 'aria-expanded': 'false', 'aria-label': 'The whole list', onclick: () => {
      const tall = grip.closest('.np-doing').toggleAttribute('data-tall');
      grip.setAttribute('aria-expanded', String(tall));
    } });
    let chosen = '';
    const set = (words, all) => {
      if (words) [head.textContent, about.textContent] = words;
      if (!all) return;
      const top = list.scrollTop, held = list.contains(document.activeElement) ? [...list.children].indexOf(document.activeElement) : -1;
      list.replaceChildren(...all.map(x => {
        const el = Cards.row({ thumb: x.photo ? Parts.tile(x.photo) : null, name: x.name, detail: x.detail, quiet: x.quiet, word: x.word || '', go: x.go });
        if (x.on != null) {
          el.dataset.choice = '';
          el.setAttribute('aria-pressed', String(!!x.on));
        }
        if (x.bed) el.dataset.bed = x.bed;
        return el;
      }));
      list.scrollTop = top;
      const mine = list.querySelector('[aria-pressed="true"]'), low = mine ? mine.offsetTop - list.offsetTop : 0;
      if (mine && mine.dataset.bed !== chosen && (low < top || low + mine.offsetHeight > top + list.clientHeight)) list.scrollTop = low;   // a bed pressed on the farm is brought into sight here, once
      chosen = mine ? mine.dataset.bed : '';
      if (held >= 0 && list.children[held]) list.children[held].focus({ preventScroll: true });
    };
    set(null, rows);
    return { parts: [grip, h('header', h('p.np-answers', { role: 'status' }, head, about), more || null), list, h('div.np-keys', keys)], set };
  }

  root.LRFMapPocket = { on, fold, Opened, sheet, TOP, FOOT, SHEET };
})(window);
