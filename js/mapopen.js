/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* How an opened garden is drawn (#1390): every bed with its photo, its rows and its
 * number, what grows above it, which and when below it, and what comes then. Neighbors that share a crop or a variety say it once. Asked
 * what follows, a garden is rows on one scale, April to December: pale grows, deep is picked, white is open ground.
 *
 *   const open = LRFMapOpen.make(draw)      draw: what LRFMapDraw.make() gives
 *   open.opened({ spec, laid, dpr, on, run })   the garden as one finished picture: { c, box }, box counted from the corner of its card.
 *                                           on: { ink, mut, go }, for the words beside the card, which stand on what lies behind the Map
 *                                           run: { was: the spec before, ids }: also every one of those beds as it was and as it is
 *   open.cast({ spec, laid, dpr, on, three })   the garden in pieces, for the way it opens and closes: its card, every bed by itself, its words
 *   open.yearRows({ spec, laid, dpr, on })  the garden as rows
 *   open.paint(ctx, what, spec, laid, x, y) drawn into any canvas, for paper
 *
 * spec is js/mapsay.js's (opened, rows), laid js/maplay.js's (open, openRows): plain values, so that both can be sent to the painter's
 * thread. `make` holds everything it needs (js/mappaint.js). No plan is read in this file.
 */
(function (root) {
  'use strict';
  function make(draw) {
    'use strict';
    const { C, width } = draw, { on: K, clear, shades, growing, box, text, body, bed, ring, sheet, roofed, picture, pictured, plus, cropTone, openTone, CORNER } = draw.kit;
    let on = C;   // the colors of the words beside the garden's ground; draw.kit.on() are those of the words on it
    const mid = b => b.q[0] + b.q[2] / 2, middle = (a, b) => (a.q[0] + b.q[0] + b.q[2]) / 2;
    const say = (g, t, x, y, size, weight, color, align = 'center') => text(g, t, x, y, size, weight, color, align);
    /** A name on as few lines as it needs. */
    function lines(t, size, weight, most) {
      const out = [];
      let line = '';
      for (const word of String(t).split(' ')) {
        const longer = line ? `${line} ${word}` : word;
        if (line && width(longer, size, weight) > most) {
          out.push(line);
          line = word;
        } else line = longer;
      }
      return line ? [...out, line] : out;
    }
    const pale = (g, b, act) => {
      g.globalAlpha = b.dim ? 0.34 : 1;
      act();
      g.globalAlpha = 1;
    };
    /** Neighbors that say the same say it once: act(first, last) for each run of them. A bed with nothing to say is passed over. */
    function runs(beds, key, act) {
      for (let i = 0, j; i < beds.length; i = j + 1) {
        j = i;
        while (j + 1 < beds.length && key(beds[i]) && key(beds[i]) === key(beds[j + 1])) j++;
        if (key(beds[i])) act(i, j);
      }
    }

    // ── beds ──
    const blockOf = (L, id) => (L.blocks || {})[id] || '';
    function beds(g, spec, L, o) {
      const at = new Map(L.boxes), list = spec.beds.map(b => {
        const q = at.get(b.id);
        return { ...b, block: blockOf(L, b.id), q: [o.x + q[0], o.y + q[1], q[2], q[3]], level: L.level, dim: !!spec.front && !b.lit && !b.show };
      }).sort((a, b) => L.order.indexOf(a.id) - L.order.indexOf(b.id));
      if (!o.noBeds) for (const b of list) bed(g, b.q, { ...b, number: L.level || L.beside ? '' : b.number, follow: null });
      if (o.noWords) return;
      const Y = [o.y, o.y + L.h];
      if (L.level) levelWords(g, list, L, o.x);
      else {
        heads(g, list, L, Y[0]);
        (L.beside ? partWords : footWords)(g, list, L, Y[1]);
      }
    }
    const headColor = b => (b.crop === 'Open' ? on.go : on.ink);
    /** The crop over its beds, with a line to the ends of its run. */
    function heads(g, list, L, y) {
      const all = [];
      runs(list, b => b.crop + b.block, (i, j) => all.push([i, j]));
      const room = (i, j) => list[j].q[0] + list[j].q[2] - list[i].q[0] + (L.p - list[i].q[2]) * 0.9, size = [20, 16, 15, 14].find(z => all.every(([i, j]) => width(list[i].crop, z) <= room(i, j))) || 14;
      for (const [i, j] of all) {
        const c = middle(list[i], list[j]);
        pale(g, { dim: list.slice(i, j + 1).every(b => b.dim) }, () => {
          const whole = width(list[i].crop, size) <= room(i, j) ? [list[i].crop] : lines(list[i].crop, size, 600, room(i, j));
          const said = whole.length < 3 ? whole : [`${new Set(list[i].parts.map(p => p.crop)).size} crops`];
          said.forEach((t, n) => say(g, t, c, y - 19 - (said.length - 1 - n) * 17, size, 600, headColor(list[i])));
          rule(g, list[i], list[j], c, Math.max(...said.map(t => width(t, size))) / 2 + 12, y - 24.5);
        });
      }
    }
    function rule(g, a, b, c, half, y) {
      if (a === b) return;
      g.strokeStyle = clear(on.ink, 0.18);
      g.lineWidth = 1;
      g.lineCap = 'round';
      g.beginPath();
      for (const [from, to] of [[a.q[0] + 3, c - half], [c + half, b.q[0] + b.q[2] - 3]]) {
        if (to - from <= 6) continue;
        g.moveTo(from, y);
        g.lineTo(to, y);
      }
      g.stroke();
    }
    /** The first of these sizes at which every one of [words, weight, room] fits; 0: none. */
    const fits = (sizes, all) => sizes.find(z => all.every(([t, weight, most]) => width(t, z, weight) <= most)) || 0;
    /** Words cut to their room, as the last resort. */
    function shortened(t, size, weight, most) {
      let out = t;
      while (out.length > 2 && width(out, size, weight) > most) out = `${out.replace(/…$/, '').slice(0, -1).trim()}…`;
      return out;
    }
    /**
     * Under the card, in rows that run through the whole garden: the variety, its day, and what comes then. A row has one size of letters, and the
     * name stands right over its day. A long name has two lines at most: with more, it would push every bed's days into the strip at the foot of the page.
     */
    function footWords(g, list, L, foot) {
      // every planted bed has a name's row, so its day stands where its neighbors' do: with no variety set, the crop's name is there
      const p = L.p, names = [], named = b => (b.varieties.length || b.state !== 'crop' ? b.varieties : [b.crop]);
      runs(list, b => (named(b).length ? named(b).join('|') + b.block : ''), (i, j) => {
        const kinds = named(list[i]), most = (j - i + 1) * p - 8;
        names.push({ i, j, most, said: z => kinds.flatMap(v => lines(v, z, 600, most)), many: kinds.length > 1 ? `${kinds.length} varieties` : '' });
      });
      const told = (n, z) => (n.many && n.said(z).length > 2 ? lines(n.many, z, 600, n.most) : n.said(z)), whole = (n, z) => told(n, z).every(t => width(t, z) <= n.most + 4);
      const size = [16, 15, 14, 13].find(z => names.every(n => whole(n, z) && told(n, z).length < 3)) || [16, 15, 14, 13].find(z => names.every(n => whole(n, z))) || 13;
      for (const n of names) {
        const all = told(n, size);
        n.rows = (all.length > 2 ? [all[0], `${all[1]}…`] : all).map(t => shortened(t, size, 600, n.most + 4));
      }
      const last = foot + 28 + (names.some(n => n.rows.length > 1) ? 18 : 0), days = names.length ? last + 22 : last;
      for (const { i, j, rows } of names) {
        const c = middle(list[i], list[j]);
        pale(g, { dim: list.slice(i, j + 1).every(b => b.dim) }, () => {
          rows.forEach((t, n) => say(g, t, c, last - (rows.length - 1 - n) * 18, size, 600, on.ink));
          if (rows.length === 1) rule(g, list[i], list[j], c, width(rows[0], size) / 2 + 10, last - 5);
        });
      }
      const weight = b => (b.hot ? 600 : 400), whens = list.filter(b => b.when), ask = say => fits([15, 14, 13], whens.map(b => [say(b.when), weight(b), p - 8]));
      // a day is said shorter for the whole row and never cut: "Jul 3…" would be another day than "Jul 31". Last, an open bed with no day to keep says nothing here
      const date = t => t.replace(/^(Until|Pick) /, ''), ways = [t => t, t => t.replace(/^Until /, 'To '), date, t => date(t).replace(/^All season$/, '')], way = ways.find(ask) || ways[3], day = ask(way) || 13;
      for (const b of whens) pale(g, b, () => say(g, way(b.when), mid(b), days, day, weight(b), b.hot ? on.go : on.mut));
      // what comes then: on one line, on two, or without its "Then"; and not at all where the page is too short for it
      const next = list.filter(b => b.then), bare = ([what, when]) => [what.replace(/^Then (.)/, (_, a) => a.toUpperCase()), when], sizes = [14, 13].filter(z => z <= day);
      const forms = [b => [b.then.join(', ')], b => b.then, b => bare(b.then)], form = forms.find(say => fits(sizes, next.flatMap(b => say(b).map(t => [t, 400, p - 10])))) || forms[2], z = fits(sizes, next.flatMap(b => form(b).map(t => [t, 400, p - 10]))) || 13;
      const thens = days + 23;
      if (next.length && thens + (form(next[0]).length - 1) * 17 + 5 > foot + (L.under ?? Infinity)) return;
      for (const b of next) pale(g, b, () => form(b).forEach((t, n) => say(g, n ? t : shortened(t, z, 400, p - 6), mid(b), thens + n * 17, z, 400, on.mut)));
    }
    /** Beds with several varieties, one after the other: each says its name and its day beside its own photo. */
    function partWords(g, list, L, foot) {
      for (const b of list) pale(g, b, () => {
        if (b.number) say(g, b.number, mid(b), b.q[1] - 9, 16, 600, K().mut);
        if (b.state === 'crop') {
          const h = b.q[3], w = b.q[2], x = b.q[0] + w + 14, side = b.parts.length > 1 && !b.parts.some(p => p.f0 > 0);
          b.parts.forEach((part, n) => {
            const said = lines(part.full || part.crop, 16, 600, L.p - w - 22).slice(0, 2), last = b.q[1] + h * (1 - part.f0) - w / 2 - (side ? (b.parts.length - 1 - n) * 46 : 0) + (said.length * 18 - 10) / 2, y = last - (said.length - 1) * 18;
            said.forEach((t, m) => say(g, t, x, y + m * 18, 16, 600, K().ink, 'left'));
            // on a short screen a part of a bed has room for its name and not for its day too: the bed's card says the day
            const room = side ? 46 : h * (part.f1 - part.f0);
            if (b.parts.length === 1 || said.length * 18 + 18 <= room + 10) say(g, part.when, x, y + said.length * 18 + 1, 15, 400, K().mut, 'left');
          });
        } else if (b.when) say(g, b.when, mid(b), foot + 30, 16, 600, on.ink);
        if (b.then) say(g, b.then.join(', '), mid(b), foot + 30, 15, 400, on.mut);
      });
    }
    const PAIR = 38;   // from one level bed to the next: with less, two lines have no room beside a bed
    /** What stands beside a level bed: its name with a second line under it, or after it where the beds lie too close, if that has room. */
    function pair(g, L, [first, second], x, y, most, size, weight, color, quiet = on.mut) {
      const close = L.p < PAIR, after = x + width(first, size, weight) + 8;
      say(g, first, x, y + (second && !close ? -3 : 6), size, weight, color, 'left');
      if (!second) return;
      if (!close) say(g, second, x, y + 17, 15, 400, quiet, 'left');
      else if (after + width(second, 15, 400) <= x + most) say(g, second, after, y + 6, 15, 400, quiet, 'left');
    }
    /** Beds that lie level are read from the left: the number, the variety and its crop, the bed, the day and what comes then. */
    function levelWords(g, list, L, x0) {
      const most = L.columns > 1 ? 150 : 226, name = b => {
        const v = [b.varieties.join(', '), `${b.varieties.length} varieties`].find((t, i) => i || width(t, 16) <= most);
        return b.varieties.length ? [v, b.crop] : [b.crop, ''];
      };
      const wide = Math.min(228, Math.max(...list.map(b => width(name(b)[0], 16) + (L.p < PAIR ? 8 + width(name(b)[1], 15, 400) : 0))));
      for (const b of list) pale(g, b, () => {
        const q = b.q, y = q[1] + q[3] / 2, [first, second] = name(b);
        if (L.columns > 1) {
          const x = q[0] - 190;
          if (b.number) say(g, b.number, x + 18, y + 5.5, 16, 600, K().mut, 'right');
          pair(g, L, [first, second], x + 32, y, 150, 16, 600, b.crop === 'Open' ? K().go : K().ink, K().mut);
          say(g, b.when, q[0] + q[2] + 14, y + 5.5, 15, b.hot ? 600 : 400, b.hot ? K().go : K().ink, 'left');
          return;
        }
        const left = x0 - 22 - wide, right = x0 + L.w + 20;
        if (b.number) say(g, b.number, left - 16, y + (second && L.p >= PAIR ? -3 : 6), 16, 400, on.mut, 'right');
        pair(g, L, [first, second], left, y, wide, 16, 600, headColor(b));
        pair(g, L, [b.when, b.then && b.then.join(', ')], right, y, 236, 16, b.hot ? 600 : 400, b.hot ? on.go : on.ink);
      });
    }

    // ── towers and crates ──
    const { stand, towerPictures, crateParts } = draw.kit, back = (spec, t) => !!spec.front && !t.show && !t.lit;
    /** Every tower with its own crop and its own growth; under those that stand together, what they say and how many they are. */
    function towers(g, spec, L, o) {
      const at = new Map(L.boxes), of = new Map(spec.beds.map(t => [t.id, t])), pictures = towerPictures();
      if (!o.noBeds) for (const t of spec.beds) {
        const [x, y, w, h] = at.get(t.id), X = o.x + x + w / 2, Y = o.y + y + h, p = t.parts[0], round = [X - w * 0.42, Y - w * 0.84, w * 0.84, w * 0.84];
        pale(g, { dim: back(spec, t) }, () => {
          if (pictures) stand.tower(g, X, Y, h, t.tower, pictures);
          else body(g, [[round, p ? cropTone(p) : openTone()]], false, 0.5);
        });
        if (t.lit || t.on) ring(g, pictures ? [o.x + x + w * 0.04, o.y + y - w * 0.1, w * 0.92, h + w * 0.16] : round, w, t, pictures ? 0.3 : 0.5);
      }
      if (!o.noWords) for (const { ids, x, foot, wide } of L.groups) {
        const list = ids.map(id => of.get(id)).sort((a, b) => a.more - b.more), said = [...new Set(list.map(t => t.when))], count = `${ids.length} ${ids.length === 1 ? 'tower' : 'towers'}`;
        const words = said.length > 1 ? `${said[0].replace(/ each$/, '')} to ${said[said.length - 1]}` : said[0], size = fits([18, 16, 14], [[words, 600, wide]]) || 14;
        pale(g, { dim: list.every(t => back(spec, t)) }, () => {
          say(g, shortened(words, size, 600, wide), o.x + x, o.y + foot + 30, size, 600, K().ink);
          say(g, count, o.x + x, o.y + foot + 51, 15, 400, K().ink);
        });
      }
    }
    const DOES = { pick: 'Picking', in: 'Growing', later: 'To Plant' };
    /** A crop's photo, its name, its next day, and a square for each crate that is not done. What the squares mean stands over them, with how many there are. */
    function crates(g, spec, L, o) {
      const at = new Map(L.boxes), sums = new Map(), close = L.photo < 56;
      for (const c of spec.rows) pale(g, { dim: spec.front }, () => {
        const [bx, by] = at.get(c.id), x0 = o.x + bx, y0 = o.y + by, X = x0 + L.photo + 18, u = Math.max(0.5, L.step - Math.max(1, L.step * 0.17)), photo = pictured([c.photo]), parts = crateParts(c), rows = Math.ceil(parts.reduce((n, p) => n + p.n, 0) / L.per);
        if (!o.noBeds) {
          if (photo.length) picture(g, photo, x0 + L.photo / 2, y0 + L.photo / 2, L.photo);
          let i = 0;
          for (const p of parts) for (let k = 0; k < p.n; k++, i++) stand.crate(g, [X + (i % L.per) * L.step, y0 + L.photo - (rows - 1 - Math.floor(i / L.per)) * L.step - u, u, u], p.what, p.tone, photo.length ? (g, x, y, size) => picture(g, photo, x, y, size, 0.24) : null);
        }
        for (const p of parts) if (c.more == null) sums.set(p.what, { n: (sums.get(p.what) || { n: 0 }).n + p.n, tone: p.tone });
        if (o.noWords) return;
        const room = at.get(c.id)[2] - L.photo - 18, day = c.lines[0], after = X + width(c.crop, 17, 600) + 10;
        say(g, shortened(c.crop, close ? 17 : 19, 600, room), X, y0 + (close ? 14 : 17), close ? 17 : 19, 600, K().ink, 'left');
        if (!close) say(g, shortened(day, 15, c.hot ? 600 : 400, room), X, y0 + 39, 15, c.hot ? 600 : 400, K().ink, 'left');
        else if (after + width(day, 14, 400) <= X + room) say(g, day, after, y0 + 14, 14, 400, K().ink, 'left');
      });
      if (o.noWords || spec.front) return;
      let x = o.x + 4;
      const y = o.y - 40, lead = spec.rows.find(c => c.picking), photo = lead ? pictured([lead.photo]) : [];
      for (const [what, word] of Object.entries(DOES)) {
        const all = sums.get(what);
        if (!all) continue;
        const count = String(all.n), wide = width(count, 16, 600);
        if (K() !== C) {   // the square stands on the garden's green here too; paper is white all over
          const [, c, share] = K().ground[1];
          box(g, [x, y, 32, 32], 8);
          for (const color of [K().land, `rgba(${c},${share})`]) {
            g.fillStyle = color;
            g.fill();
          }
        }
        stand.crate(g, [x + 6, y + 6, 20, 20], what, all.tone, photo.length && L.step * 0.83 > 16 ? (g, x, y, size) => picture(g, photo, x, y, size, 0.24) : null);
        say(g, count, x + 42, y + 22, 16, 600, on.ink, 'left');
        say(g, word, x + 48 + wide, y + 22, 16, 400, on.ink, 'left');
        x += 78 + wide + width(word, 16, 400);
      }
    }
    const KINDS = { beds, towers, crates };
    /** o: { x, y: where the card's corner lies, noCard, noBeds, noWords } */
    function opened(g, spec, L, o) {
      const card = { sheet: [o.x, o.y, L.w, L.h], corner: 16, k: 1, house: spec.house, lift: true };
      if (!o.noCard && spec.house && K() !== C) roofed(g, card, spec.house);
      else if (!o.noCard) sheet(g, card);
      if (!o.noCard && spec.kind !== 'beds' && K() !== C) {
        const feet = spec.kind === 'towers' ? [...new Set(L.groups.map(u => o.y + u.foot))] : [o.y + L.h * 0.8];
        stand.hills(g, card.sheet, card.corner, feet, spec.kind === 'towers' ? L.high * 0.5 : L.h * 0.4, K().hills);
      }
      KINDS[spec.kind](g, spec, L, o);
    }

    // ── a garden as rows, on one scale from April to December ──
    const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const across = (L, day) => L.pad + (L.w - 2 * L.pad) * Math.max(0, Math.min(1, (day - L.from) / (L.to + 1 - L.from)));
    function bars(g, row, L, o, y, size) {
      const h = L.thick, x0 = o.x + L.pad, W = L.w - 2 * L.pad, X = d => o.x + across(L, d), grown = growing(1), ripe = shades('pick'), open = openTone();
      g.fillStyle = C.rest;
      box(g, [x0, y, W, h], h * CORNER);
      g.fill();
      for (const s of row.steps) {
        const a = X(s.from), wide = Math.max(h, X(s.to + 1) - a), first = Math.min(a + wide, Math.max(a, X(s.open || s.first == null ? s.to + 1 : s.first)));
        const bar = (from, to, tone) => {
          const l = g.createLinearGradient(0, y, 0, y + h);
          l.addColorStop(0, tone.a);
          l.addColorStop(1, tone.b);
          g.fillStyle = l;
          g.fillRect(from, y, to - from, h);
        };
        g.save();
        box(g, [a, y, wide, h], h * CORNER);
        g.clip();
        bar(a, a + wide, s.open ? open : grown);
        if (!s.open && first < a + wide - 1) bar(first, a + wide, ripe);
        g.restore();
        if (s.open) {
          g.strokeStyle = open.line;
          g.lineWidth = 1.5;
          box(g, [a + 0.75, y + 0.75, wide - 1.5, h - 1.5], h * CORNER);
          g.stroke();
        }
        const d = h - 5.2, photos = s.open ? [] : pictured(s.photos).slice(0, 3);
        let x = a + (s.open || photos.length ? h : h * 0.2) + size * 0.36;
        if (s.open) plus(g, a + h / 2, y + h / 2, d * 0.92);
        else if (photos.length < 2 || wide < h * 3.4) {
          if (photos.length) picture(g, photos.slice(0, 2), a + h / 2, y + h / 2, d);
        } else {
          for (let i = photos.length - 1; i >= 0; i--) picture(g, [photos[i]], a + h / 2 + i * h * 0.72, y + h / 2, d);
          x += (photos.length - 1) * h * 0.72;
        }
        const t = s.said.find(w => w && x + width(w, size) <= a + wide - size * 0.5);
        if (t) say(g, t, x, y + h / 2 + size * 0.355, size, 600, s.open ? C.go : C.on, 'left');
      }
    }
    /** day: drawn as a line through all rows, on paper; on the page the line is the page's own, so that it moves without a new picture. */
    function rowsOf(g, spec, L, o, day) {
      const size = Math.max(13, Math.min(17, L.thick * 0.54));
      sheet(g, { sheet: [o.x, o.y, L.w, L.h], corner: 16, k: 1, house: spec.house, lift: true });
      L.months.forEach(([d, m], i) => {
        const x = o.x + across(L, d);
        say(g, MONTHS[m], x + 2, o.y - 16, 15, 600, on.ink, 'left');
        if (!i) return;
        g.fillStyle = clear(K().ink, K() === C ? 0.18 : 0.34);
        g.fillRect(x - 0.5, o.y + 6, 1, L.h - 12);
      });
      spec.rows.forEach((row, i) => {
        const y = o.y + L.pad + i * L.p;
        bars(g, row, L, o, y, size);
        say(g, row.label, o.x - 18, y + L.thick / 2 + 6, 16, 600, on.ink, 'right');
      });
      if (day == null || day < L.from) return;
      g.fillStyle = C.ink;
      g.fillRect(o.x + across(L, day) - 1, o.y + 4, 2, L.h - 8);
    }

    // ── into canvases of their own ──
    const canvas = (w, h) => draw.kit.canvas(Math.max(1, Math.round(w)), Math.max(1, Math.round(h))), pen = c => c.getContext('2d', { willReadFrequently: true });
    /** A sheet of the garden's size with room for its words, and a painter on it that counts from the card's corner. */
    function page(L, dpr, words, act) {
      on = words || C;
      const [left, top, right, foot] = L.rim, w = L.w + left + right, h = L.h + top + foot, c = canvas(w * dpr, h * dpr), g = pen(c);
      g.scale(dpr, dpr);
      act(g, { x: left, y: top });
      on = C;
      return { c, box: [-left, -top, w, h] };
    }
    const onPixels = (q, dpr) => {
      const f = v => Math.round(v * dpr) / dpr, x = f(q[0]), y = f(q[1]);
      return q[2] > q[3] ? [x, y, f(q[0] + q[2]) - x, f(q[3])] : [x, y, f(q[2]), f(q[1] + q[3]) - y];
    };
    /** A part of a page, cut out into a canvas of its own. x, y from the page's corner. */
    function cut(c, dpr, x, y, w, h) {
      const n = canvas(w * dpr, h * dpr);
      n.getContext('2d').drawImage(c, -Math.round(x * dpr), -Math.round(y * dpr));
      return n;
    }
    function openedPicture({ spec, laid: L, dpr, on: words, run }) {
      const whole = page(L, dpr, words, (g, o) => opened(g, spec, L, o));
      if (!run) return whole;
      const pieces = [], at = new Map(L.boxes), [left, top] = L.rim;
      for (const [kind, s] of [['old', run.was], ['new', spec]]) {
        const { c } = page(L, dpr, words, (g, o) => opened(g, s, L, { ...o, noCard: true, noWords: true }));
        for (const id of run.ids) {
          const q = onPixels(at.get(id), dpr);
          pieces.push({ kind, id, c: cut(c, dpr, left + q[0], top + q[1], q[2], q[3]), box: q });
        }
      }
      return { ...whole, pieces };
    }
    const yearRows = ({ spec, laid: L, dpr, on: words }) => page(L, dpr, words, (g, o) => rowsOf(g, spec, L, o));

    /**
     * The garden in pieces. A bed whose shape changes on the way is in three: its two ends and its middle, so the ends keep their round and the
     * photo stays a photo while only the middle grows longer. Every box counts from the card's corner.
     */
    function cast({ spec, laid: L, dpr, on: said, three }) {
      const pieces = [], [left, top] = L.rim, f = v => Math.round(v * dpr) / dpr, PAST = 14, over = 3 / dpr;
      const layer = o => page(L, dpr, said, (g, at) => opened(g, spec, L, { ...at, ...o }));
      const card = layer({ noBeds: true, noWords: true });
      pieces.push({ kind: 'card', c: card.c, box: card.box });
      const all = spec.kind === 'towers' ? null : layer({ noCard: true, noWords: true }).c;
      for (const [id, q0] of L.boxes) {
        const to = onPixels(q0, dpr), [a, b, w, h] = to, level = q0[2] > q0[3], t = Math.min(w, h);
        const slices = !three || Math.max(w, h) <= t * 2.1 ? [['whole', -PAST, -PAST, w + 2 * PAST, h + 2 * PAST]]
          : level ? [['middle', t - over, -PAST, w - 2 * t + 2 * over, h + 2 * PAST], ['far', w - t, -PAST, t + PAST, h + 2 * PAST], ['head', -PAST, -PAST, t + PAST, h + 2 * PAST]]
            : [['middle', -PAST, t - over, w + 2 * PAST, h - 2 * t + 2 * over], ['far', -PAST, -PAST, w + 2 * PAST, t + PAST], ['head', -PAST, h - t, w + 2 * PAST, t + PAST]];
        for (const [kind, x, y, W, H] of slices) {
          const c = spec.kind === 'towers' ? alone(spec, L, dpr, id, a + x, b + y, W, H) : cut(all, dpr, left + a + x, top + b + y, W, H);
          if (kind === 'middle') trim(c, level, Math.round(over * dpr), Math.round(PAST * dpr));
          pieces.push({ kind, id, level, to, c, box: [f(x), f(y), W, H] });
        }
      }
      const words = layer({ noCard: true, noBeds: true }).c;
      for (const [ids, x0, y0, w0, h0] of wordPlaces(spec, L)) {
        const x = Math.max(-left, f(x0)), y = Math.max(-top, f(y0)), w = Math.min(f(w0), L.w + L.rim[2] - x), h = Math.min(f(h0), L.h + L.rim[3] - y);
        if (w > 1 && h > 1) pieces.push({ kind: 'word', ids, c: cut(words, dpr, x + left, y + top, w, h), box: [x, y, w, h] });
      }
      return { pieces };
    }
    /** One tower without its neighbors, whose leaves reach over its own ground. x, y from the card's corner. */
    function alone(spec, L, dpr, id, x, y, w, h) {
      const c = canvas(w * dpr, h * dpr), g = pen(c);
      g.scale(dpr, dpr);
      towers(g, { ...spec, beds: spec.beds.filter(t => t.id === id) }, L, { x: -x, y: -y, noWords: true });
      return c;
    }
    /** Where the middle lies over the ends, its shadow would be there twice. */
    function trim(c, level, n, past) {
      const g = c.getContext('2d'), w = c.width, h = c.height;
      for (const q of level ? [[0, 0, n, past], [0, h - past, n, past], [w - n, 0, n, past], [w - n, h - past, n, past]]
        : [[0, 0, past, n], [w - past, 0, past, n], [0, h - n, past, n], [w - past, h - n, past, n]]) g.clearRect(...q);
    }
    /** Its words, cut where no word runs across: [the beds they belong to, x, y, w, h]. */
    function wordPlaces(spec, L) {
      const [left, top, right, foot] = L.rim, all = L.boxes.map(b => b[0]), wide = L.w + left + right;
      if (spec.kind === 'towers') return L.groups.map(({ ids, x, foot, wide }) => [ids, x - wide / 2, foot + 10, wide, 52]);
      if (spec.kind === 'crates') return [[all, -left, -top, wide, top], ...L.boxes.map(([id, q]) => [[id], q[0] + L.photo + 12, q[1] - 4, q[2] - L.photo - 12, q[3] + 8])];
      if (L.columns > 1) return L.boxes.map(([id, q]) => [[id], q[0] - 190, q[1] - 12, q[2] + 300, q[3] + 24]);
      if (L.level) return L.boxes.flatMap(([id, q]) => [[[id], -left, q[1] - 13, left, q[3] + 26], [[id], L.w, q[1] - 13, right, q[3] + 26]]);
      if (L.beside) return [...L.boxes.map(([id, q], i) => {
        const x = i ? q[0] - 16 : 0;
        return [[id], x, 0, (i < L.boxes.length - 1 ? L.boxes[i + 1][1][0] - 16 : L.w) - x, L.h];
      }), [all, -left, -top, wide, top], [all, -left, L.h, wide, foot]];
      // neighbors that share a crop or a variety share their words
      const says = new Map(spec.beds.map(b => [b.id, b])), groups = [], center = q => q[0] + q[2] / 2;
      for (const [id, q] of L.boxes) {
        const b = says.get(id), block = blockOf(L, id), key = [b.crop + block, b.varieties.length ? b.varieties.join('|') + block : id], last = groups[groups.length - 1];
        if (last && (last.key[0] === key[0] || last.key[1] === key[1])) Object.assign(last, { to: q, key, ids: [...last.ids, id] });
        else groups.push({ ids: [id], from: q, to: q, key });
      }
      return groups.flatMap((o, i) => {
        const a = i ? (center(groups[i - 1].to) + center(o.from)) / 2 : -left, z = i < groups.length - 1 ? (center(o.to) + center(groups[i + 1].from)) / 2 : L.w + right;
        return [[o.ids, a, -top, z - a, top], [o.ids, a, L.h, z - a, foot]];
      });
    }
    const paint = (g, what, spec, L, x, y, day) => (what === 'rows' ? rowsOf(g, spec, L, { x, y }, day) : opened(g, spec, L, { x, y }));
    return { opened: openedPicture, cast, yearRows, paint, across };
  }
  root.LRFMapOpen = { make };
})(typeof window !== 'undefined' ? window : globalThis);
