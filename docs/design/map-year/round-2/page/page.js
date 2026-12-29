/* The Map through the year, a drawing. DATA is the made-up farm's plan as the planner's engine reads it (farm.py). Days are counted from January 1, 2027. */
(() => {
  'use strict';
  const $ = q => document.querySelector(q), DAYS = 365, TODAY = 122, SOON = 14, FAST = 14, GLIDE = 240;   // FAST: days a second while it plays
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches, MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const JAN = i => Math.round((new Date(2027, i, 1) - new Date(2027, 0, 1)) / 864e5), said = d => { const x = new Date(2027, 0, 1 + d); return `${MON[x.getMonth()]} ${x.getDate()}`; };
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), el = (t, c, ...kids) => { const e = document.createElement(t); if (c) e.className = c; e.append(...kids.filter(k => k != null)); return e; };
  const [LAST, FIRST] = DATA.frost;
  const gardens = DATA.gardens.map((g, i) => ({ ...g, i, lit: 0, beds: g.b.map((b, j) => ({ ...b, j, g: i, dim: 0, soon: 0, bare: 0, plants: b.p.map(([c, s, p0, p1, e, a, z, x0, x1]) => ({ c, s, p0, p1, e, a, z, x0, x1, v: 0 })) })) }));
  const beds = gardens.filter(g => g.k === 'beds').flatMap(g => g.beds), all = gardens.flatMap(g => g.beds);
  /** What a bed is on a day: picking, growing or empty; when the next crop goes in; whether that is within two weeks. */
  function read(b, d) {
    const now = b.plants.filter(p => p.s <= d && d <= p.e), next = b.plants.filter(p => p.s > d).sort((x, y) => x.s - y.s)[0];
    return { now, next, is: now.some(p => p.p0 <= d && d <= p.p1) ? 'pick' : now.length ? 'grow' : 'empty', soon: !!next && next.s - d <= SOON };
  }
  const count = Array.from({ length: DAYS }, (_, d) => { const n = { pick: 0, grow: 0, empty: 0, soon: 0 }; for (const b of beds) { const r = read(b, d); n[r.is]++; if (r.soon) n.soon++; } return n; });
  const full = count.map(n => n.pick + n.grow), most = Math.max(...full), peak = full.indexOf(most);

  // ── where things stand ──
  const c = $('canvas'), g2 = c.getContext('2d');
  let W = 0, H = 0, phone = false, S = 1;
  function lay() {
    phone = innerWidth <= 700;
    const farm = $('.my-farm'), dpr = Math.max(1, devicePixelRatio || 1);
    W = farm.clientWidth; H = farm.clientHeight;
    c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); g2.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (phone) {
      const w = (W - 32 - 16) / 3, h = 58, top = 76, L = [...gardens].sort((a, b) => Math.round(a.q[1] / 90) - Math.round(b.q[1] / 90) || a.q[0] - b.q[0]);
      L.forEach((g, i) => {
        const x = 16 + (i % 3) * (w + 8), y = top + Math.floor(i / 3) * (h + 8), N = g.beds.length, two = N > 10, n = two ? Math.ceil(N / 2) : N, gap = n > 9 ? 2 : 3, one = (w - 16 - gap * (n - 1)) / n;   // more than ten beds stand in two ranks, or they are too thin to read
        g.at = [x, y, w, h];
        g.beds.forEach((b, j) => { b.at = two ? [x + 8 + (j % n) * (one + gap), y + 25 + (j < n ? 0 : 14), one, 12] : [x + 8 + j * (one + gap), y + 26, one, h - 34]; b.level = false; });
      });
      $('.my-foot').style.setProperty('--sheet', `${top + Math.ceil(L.length / 3) * (h + 8) + 4}px`);
    } else {
      const x0 = Math.min(...gardens.map(g => g.q[0])), y0 = Math.min(...gardens.map(g => g.q[1])), x1 = Math.max(...gardens.map(g => g.q[0] + g.q[2])), y1 = Math.max(...gardens.map(g => g.q[1] + g.q[3]));
      const top = 94, foot = 220, wide = W - 64, high = H - top - foot;
      S = Math.min(wide / (x1 - x0), high / (y1 - y0));
      const ox = (W - (x1 - x0) * S) / 2 - x0 * S, oy = top + (high - (y1 - y0) * S) / 2 - y0 * S, px = q => [Math.round(ox + q[0] * S), Math.round(oy + q[1] * S), Math.round(q[2] * S), Math.round(q[3] * S)];
      for (const g of gardens) { g.at = px(g.q); for (const b of g.beds) { b.at = px(b.q); b.level = !!b.l; } }
    }
    names(); buttons();
  }

  // ── how it is drawn ──
  const rgb = s => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16)), mix = (a, b, t) => { const x = rgb(a), y = rgb(b); return `#${x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('')}`; };
  const NEW = '#2f8f58', NEAR = '#6cac49', PICK = '#cbd343', STAND = '#3d8a5b';   // just planted, near its first picking, being picked, standing after its last
  const tone = (p, d) => (d >= p.p0 && d <= p.p1 ? PICK : d > p.p1 ? (p.p1 === p.e ? PICK : STAND) : mix(NEW, NEAR, clamp((d - p.s) / Math.max(1, p.p0 - p.s))));
  const box = (x, y, w, h, r) => { g2.beginPath(); g2.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2)); };
  /** A garden's outline; a house has its gable, seen as on the Map. */
  function shape(g) {
    const [x, y, w, h] = g.at, r = phone ? 12 : 9;
    if (!g.h || phone) return box(x, y, w, h, r);
    const up = 11;
    g2.beginPath(); g2.moveTo(x, y + 4); g2.lineTo(x + w / 2, y - up); g2.lineTo(x + w, y + 4); g2.lineTo(x + w, y + h - r); g2.arcTo(x + w, y + h, x + w - r, y + h, r); g2.lineTo(x + r, y + h); g2.arcTo(x, y + h, x, y + h - r, r); g2.closePath();
  }
  function draw(d) {
    g2.clearRect(0, 0, W, H);
    for (const g of gardens) {
      const [x, y, w, h] = g.at, k = g.lit;
      if (k > 0) {
        g2.save(); g2.globalAlpha = k; g2.shadowColor = 'rgba(8,42,34,.28)'; g2.shadowBlur = phone ? 6 : 16; g2.shadowOffsetY = phone ? 2 : 6;
        const l = g2.createLinearGradient(x, y, x + w * 0.4, y + h); l.addColorStop(0, '#1b5a45'); l.addColorStop(1, '#0c3a30'); g2.fillStyle = l; shape(g); g2.fill(); g2.restore();
      }
      if (k < 1) { g2.save(); g2.globalAlpha = 1 - k; g2.fillStyle = 'rgba(247,250,246,.66)'; g2.strokeStyle = '#2f4a3d'; g2.lineWidth = 1.5; shape(g); g2.fill(); g2.stroke(); g2.restore(); }
      if (g.h && !phone) { g2.strokeStyle = k > 0.5 ? 'rgba(214,240,224,.4)' : 'rgba(61,90,76,.55)'; g2.lineWidth = 1; g2.beginPath(); g2.moveTo(x + w / 2 + 0.5, y - 10); g2.lineTo(x + w / 2 + 0.5, g.beds[0].at[1] - 2); g2.stroke(); }
      for (const b of g.beds) bed(b, d, k);
    }
  }
  const line = k => mix('#4a6457', '#7dab95', k);
  function bed(b, d, k) {
    const g_ = gardens[b.g].k, [x, y, w, h] = b.at, thick = Math.min(w, h), r = phone ? Math.min(3, w / 3) : thick * 0.2;
    g2.save();
    box(x + 0.5, y + 0.5, w - 1, h - 1, r); g2.strokeStyle = line(k); g2.lineWidth = 1; g2.globalAlpha = 1 - 0.75 * Math.max(0, ...b.plants.map(p => p.v)); if (!(phone && w < 5)) g2.stroke(); else { g2.globalAlpha = 0.35; g2.fillStyle = line(k); g2.fill(); } g2.globalAlpha = 1;
    if (b.bare > 0) { g2.globalAlpha = b.bare; box(x, y, w, h, r); g2.fillStyle = k > 0.5 ? '#f2f6f0' : '#1c4c3b'; g2.fill(); g2.globalAlpha = 1; }
    if (b.plants.some(p => p.v > 0)) {
      g2.save(); box(x, y, w, h, r); g2.clip();
      g2.globalAlpha = 0.13 * Math.max(...b.plants.map(p => p.v)); g2.fillStyle = '#dff2e4'; g2.fillRect(x, y, w, h); g2.globalAlpha = 1;
      for (const p of b.plants) if (p.v > 0) {
        // the color runs along the bed from the end where planting starts, and leaves the same way
        const a = p.a, z = p.z, from = p.out ? a + (z - a) * (1 - p.v) : a, to = p.out ? z : a + (z - a) * p.v, t = tone(p, Math.min(d, p.e));
        const X0 = b.level ? x + from * w : x + p.x0 * w, X1 = b.level ? x + to * w : x + p.x1 * w, Y0 = b.level ? y + p.x0 * h : y + (1 - to) * h, Y1 = b.level ? y + p.x1 * h : y + (1 - from) * h;
        const q = [Math.round(X0), Math.round(Y0), Math.round(X1) - Math.round(X0), Math.round(Y1) - Math.round(Y0)];   // whole pixels: no seam between two plantings
        const l = b.level ? g2.createLinearGradient(0, y, 0, y + h) : g2.createLinearGradient(x, 0, x + w, 0); l.addColorStop(0, mix(t, '#f2f7c8', 0.12)); l.addColorStop(1, mix(t, '#0c3a30', 0.12));
        // a young crop is a slim column within its bed and closes over it well before its first pick, so the ground still open shows round it; crops that share a stretch of bed, and a phone's small beds, go by color alone
        const own = !phone && g_ === 'beds' && p.x1 - p.x0 > 0.98 && !b.plants.some(o => o !== p && o.v > 0 && o.a < p.z - 0.01 && o.z > p.a + 0.01), s = own && p.s <= d && d < p.p0 ? 0.36 + 0.64 * clamp((d - p.s) / Math.max(1, p.p0 - p.s) / 0.7) : 1, in_ = Math.round((1 - s) * (b.level ? q[3] : q[2])) / 2, m = Math.min(in_, 5);
        const [ix, iy] = b.level ? [m, in_] : [in_, m], iw = q[2] - 2 * ix, ih = q[3] - 2 * iy;
        if (iw <= 0 || ih <= 0) continue;
        g2.fillStyle = l; if (in_ < 0.5) g2.fillRect(...q); else { box(q[0] + ix, q[1] + iy, iw, ih, r); g2.fill(); }
      }
      g2.restore();
    }
    if (b.dim > 0) { g2.globalAlpha = 0.8 * b.dim; box(x - 1, y - 1, w + 2, h + 2, r + 1); g2.fillStyle = k > 0.5 ? mix('#1b5a45', '#0c3a30', 0.5) : '#e8efe9'; g2.fill(); g2.globalAlpha = 1 - 0.8 * b.dim; }
    if (b.soon > 0.02) { g2.globalAlpha *= b.soon; const o = phone ? 0.75 : 1; box(x + o, y + o, w - 2 * o, h - 2 * o, r); g2.strokeStyle = k > 0.5 ? '#ffffff' : '#13241c'; g2.lineWidth = phone ? 1.5 : 2; g2.stroke(); }
    if (chosen === b) { box(x - 2.5, y - 2.5, w + 5, h + 5, r + 2.5); g2.strokeStyle = '#ffffff'; g2.lineWidth = 3; g2.stroke(); }
    g2.restore();
  }

  // ── the day ──
  let only = false, day = TODAY, exact = TODAY, playing = false, front = null, state = 'soon', pressed = '', chosen = null, then = 0, turn = 0;
  const states = new Map();
  /** Every mark moves toward what the day says, in one GLIDE; true while something still moves. */
  function settle(ms) {
    let moving = false;
    const step = still ? 1 : ms / GLIDE, to = (v, t) => { const n = v < t ? Math.min(t, v + step) : Math.max(t, v - step); if (n !== t) moving = true; return n; };
    for (const g of gardens) {
      let any = false;
      for (const b of g.beds) {
        const r = states.get(b);
        for (const p of b.plants) { const on = p.s <= day && day <= p.e; if (!on && p.v === 1) p.out = day > p.e; if (on) p.out = false; p.v = to(p.v, on ? 1 : 0); any = any || on; }
        b.soon = to(b.soon, r.soon && g.k === 'beds' && !(only && state === 'empty') ? 1 : 0); b.bare = to(b.bare, only && state === 'empty' && front && front.has(b) ? 1 : 0); b.dim = to(b.dim, front && !front.has(b) ? 1 : 0);
      }
      g.lit = to(g.lit, any ? 1 : 0);
    }
    return moving;
  }
  function frame(now) {
    turn = 0;
    const ms = Math.min(60, now - then || 16); then = now;
    if (playing) { exact = Math.min(DAYS - 14, exact + ms / 1000 * FAST); if (exact >= DAYS - 14) stop(); show(Math.floor(exact)); }
    mark();
    const more = settle(ms); draw(day);
    if (more || playing) ask();
  }
  const ask = () => { if (!turn) turn = requestAnimationFrame(frame); }, wake = () => { if (!turn) then = performance.now(); ask(); };
  function show(d) {
    d = clamp(d, 0, DAYS - 1);
    if (d === day && states.size) return;
    day = d; for (const b of all) states.set(b, read(b, d));
    const n = count[d]; if (front) choose();
    for (const e of document.querySelectorAll('.my-date')) e.textContent = said(d);
    $('.my-top small').textContent = d === TODAY ? 'Map, today' : 'Map';
    // crates and towers are not counted as beds, so green crates in March need a word of their own
    $('.my-say').textContent = !full[d] && all.some(b => b.plants.some(p => p.s <= d && d <= p.e)) ? 'Only crates planted' : `${full[d]} of ${beds.length} beds planted`; $('.my-day strong.big').textContent = said(d);
    for (const k of ['pick', 'grow', 'soon', 'empty']) $(`[data-k=${k}] b`).textContent = n[k];
    $('.my-week').textContent = DATA.week[d]; $('.my-weekof').textContent = d === TODAY ? 'This week' : `Week of ${said(d)}`; $('.my-open').textContent = DATA.open[d];
    $('.my-land').style.setProperty('--cold', (0.62 * Math.max(clamp((LAST + 8 - d) / 16), clamp((d - FIRST + 8) / 16))).toFixed(3));
    const h = $('.my-hill'); h.setAttribute('aria-valuenow', d); h.setAttribute('aria-valuetext', `${said(d)}, ${full[d]} of ${beds.length} beds planted`);
    says(); if (!playing || d % 7 === 0) list(); hush();   // while the year plays the list turns once a week, so it can be read
    if (!playing) label();
  }
  /** The hill's own figure gives way to the hand that stands over it. */
  function hush() { const t = $('.my-hill .top'); if (t) t.hidden = Math.abs(day - peak) < 20; }
  function mark() { $('.at').style.transform = `translateX(${(exact / (DAYS - 1) * $('.my-hill').clientWidth).toFixed(1)}px)`; }
  const go = d => { stop(); exact = clamp(Math.round(d), 0, DAYS - 1); show(exact); wake(); };
  function stop() { playing = false; keyPlay(); label(); if (states.size) list(); }
  function keyPlay() { const k = $('.my-play'); $('.my-names').classList.toggle('play', playing); k.dataset.on = playing ? 'pause' : 'play'; k.setAttribute('aria-label', playing ? 'Pause the year' : 'Play the year'); k.querySelector('path').setAttribute('d', playing ? 'M8.5 5.5v13M15.5 5.5v13' : 'M8 5.5v13L18.5 12Z'); }
  function play() { if (playing) return stop(), wake(); if (day > 330) { exact = 74; show(74); } playing = true; keyPlay(); wake(); }

  // ── words on the farm ──
  function names() {
    const host = $('.my-names'); host.replaceChildren();
    for (const g of gardens) { const [x, y] = g.at; g.word = el('div', 'my-name', g.n, el('span')); g.word.style.left = `${x + (phone ? 8 : 0)}px`; g.word.style.top = `${y + (phone ? 6 : g.h ? -34 : -24)}px`; if (phone) g.word.style.maxWidth = `${g.at[2] - 12}px`; host.append(g.word); }
    // how far a garden's words may run before they reach the next garden or its name
    if (!phone) for (const g of gardens) { const [x, y] = g.at; g.room = Math.min(W - 24, ...gardens.filter(o => o !== g && o.at[0] > x && o.at[1] - 40 < y && o.at[1] + o.at[3] > y - 30).map(o => o.at[0] - 10)) - x; }
  }
  const wide = (t, w) => { g2.font = `${w} 15px "Instrument Sans"`; return g2.measureText(t).width; };
  function says() {
    if (phone) { for (const g of gardens) g.word.classList.toggle('on', g.beds.some(b => states.get(b).now.length)); return; }
    for (const g of gardens) {
      const R = g.beds.map(b => states.get(b)); let ways = [''];
      if (g.k === 'beds') {
        if (state === 'empty' && front) { const E = R.filter(r => r.is === 'empty').length; ways = E ? [`${E} empty`] : ['']; }
        else { const n = R.filter(r => r.soon).sort((a, b) => a.next.s - b.next.s)[0]; if (n) ways = [`${DATA.crops[n.next.c]} ${said(n.next.s)}`, said(n.next.s)]; }
      }
      const room = g.room - wide(g.n, 600) - 6; g.word.lastChild.textContent = ways.find(t => wide(t, 400) <= room) || '';
    }
  }
  function buttons() {
    const host = $('.my-beds'); host.replaceChildren();
    if (phone) { for (const g of gardens) { const [x, y, w, h] = g.at, k = el('button', 'my-bed'); k.type = 'button'; k.setAttribute('aria-label', `${g.n}, its beds`); Object.assign(k.style, { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px`, borderRadius: '12px' }); k.onclick = () => { open = open === g ? null : g; pressed = ''; only = false; state = 'soon'; unpress(); choose(); was = ''; list(); wake(); }; host.append(k); } return; }
    for (const g of gardens) for (const b of g.beds) {
      const [x, y, w, h] = b.at, k = b.key = el('button', 'my-bed'); k.type = 'button'; Object.assign(k.style, { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px` });
      k.onclick = () => { chosen = chosen === b ? null : b; hill(); wake(); }; k.onpointerenter = e => { if (e.pointerType === 'mouse') tip(b); }; k.onpointerleave = () => tip(null); host.append(k);
    }
    label();
  }
  const called = b => `${gardens[b.g].n}${b.n && b.n !== gardens[b.g].n ? ` ${b.n}` : ''}`;
  function what(b) {
    const r = states.get(b), names = [...new Set(r.now.map(p => DATA.crops[p.c]))].join(', '), end = r.now.length && Math.max(...r.now.map(p => p.e));
    if (r.now.length) return `${names}${r.is === 'pick' ? ', picking' : ''}${end < 364 ? `, out ${said(end)}` : ''}`;
    return r.next ? `Empty until ${said(r.next.s)}, then ${DATA.crops[r.next.c].toLowerCase()}` : 'Empty, nothing more planned';
  }
  function label() { if (!phone && states.size) for (const b of all) if (b.key) b.key.setAttribute('aria-label', `${called(b)}: ${what(b)}`); }
  function tip(b) {
    const t = $('.my-tip'); t.hidden = !b || playing; if (t.hidden) return;
    t.replaceChildren(el('b', '', called(b)), what(b)); const [x, y, w] = b.at; t.style.top = `${Math.max(70, y - 4)}px`; t.style.left = `${x + w + 10 + t.offsetWidth > W ? x - t.offsetWidth - 10 : x + w + 10}px`;
  }

  // ── the list beside the hill ──
  const spans = L => { const n = [...new Set(L)], N = n.map(Number); if (N.some(v => !v)) return n.filter(Boolean).join(', '); N.sort((a, b) => a - b); const o = []; for (const v of N) { const l = o[o.length - 1]; if (l && v === l[1] + 1) l[1] = v; else o.push([v, v]); } return o.map(([a, b]) => (a === b ? a : `${a}\u2013${b}`)).join(', '); };
  const HEADS = { soon: 'Next to plant', pick: 'Being picked', grow: 'Growing', empty: 'Empty the longest' };
  function rows() {
    const G = new Map(), put = (k, b, r) => { const x = G.get(k) || { ...r, k, beds: [] }; x.beds.push(b); G.set(k, x); };
    for (const b of beds) {
      const r = states.get(b), g = gardens[b.g].n;
      if (state === 'soon' && r.soon) for (const c of new Set(b.plants.filter(p => p.s === r.next.s).map(p => p.c))) put(`${c}|${b.g}|${r.next.s}`, b, { t: DATA.crops[c], g, at: r.next.s, when: said(r.next.s) });
      if (state === 'empty' && r.is === 'empty') put(`${b.g}|${r.next ? r.next.s : ''}`, b, { t: g, g: 'Bed', at: r.next ? -r.next.s : -999, when: r.next ? `until ${said(r.next.s)}` : 'nothing planned' });
      if (state === 'pick' && r.is === 'pick') for (const c of new Set(r.now.filter(p => p.p0 <= day && day <= p.p1).map(p => p.c))) { const e = Math.max(...r.now.filter(p => p.c === c).map(p => p.p1)); put(`${c}|${b.g}|${e}`, b, { t: DATA.crops[c], g, at: e, when: `to ${said(e)}` }); }
      if (state === 'grow' && r.is === 'grow') { const p = [...r.now].filter(p => p.p0 > day).sort((a, b) => a.p0 - b.p0)[0]; if (p) put(`${p.c}|${b.g}|${p.p0}`, b, { t: DATA.crops[p.c], g, at: p.p0, when: `pick ${said(p.p0)}` }); }
    }
    return [...G.values()].sort((a, b) => a.at - b.at || b.beds.length - a.beds.length);
  }
  let was = '', open = null;
  const unpress = () => { for (const o of document.querySelectorAll('.my-key [data-k]')) o.setAttribute('aria-pressed', 'false'); };
  /** On a phone: the beds of the garden pressed, each with what is in it and its next date. */
  function inside() {
    const L = open.beds.filter(() => open.k === 'beds').map(b => { const r = states.get(b), p = r.now[0]; return el('li', '', el('div', '', el('b', '', p ? [...new Set(r.now.map(q => DATA.crops[q.c]))].join(', ') : 'Empty'), el('span', '', b.n && +b.n ? `Bed ${b.n}` : b.n || ''), el('time', '', p ? (r.is === 'pick' ? `picking to ${said(Math.max(...r.now.map(q => q.p1)))}` : `pick ${said(Math.min(...r.now.map(q => (q.p0 > day ? q.p0 : 999))))}`) : r.next ? `${DATA.crops[r.next.c]} ${said(r.next.s)}` : 'nothing planned'))); });
    $('.my-list h2').textContent = open.n; $('.my-list ul').replaceChildren(...L); $('.my-list p').textContent = L.length ? '' : 'Its days are on the Map of today.';
  }
  function list() {
    if (open) return inside();
    const L = rows(), shown = L.slice(0, phone ? 12 : 3), sig = JSON.stringify([state, pressed, shown.map(r => [r.k, r.beds.length])]);
    if (sig === was) return; was = sig;
    $('.my-list h2').textContent = HEADS[state];
    $('.my-list ul').replaceChildren(...shown.map(r => {
      const no = spans(r.beds.map(b => b.n)), place = r.g === 'Bed' ? (r.beds.length > 1 ? `Beds ${no}` : `Bed ${no}`) : `${r.g} ${no}`.trim(), k = el('button', '', el('b', '', r.t), el('span', '', place), el('time', '', r.when)); k.type = 'button'; k.setAttribute('aria-pressed', String(pressed === r.k));
      k.onclick = () => { pressed = pressed === r.k ? '' : r.k; choose(); was = ''; list(); wake(); }; return el('li', '', k);
    }));
    $('.my-list p').textContent = !L.length ? { soon: 'Nothing goes in for two weeks.', pick: 'Nothing is being picked.', grow: 'Nothing is growing.', empty: 'Every bed is planted.' }[state] : '';
  }
  /** Which beds stand in front: a line's own, or all of the state pressed. */
  function choose() {
    if (pressed) { const r = rows().find(x => x.k === pressed); if (r) { front = new Set(r.beds); return; } pressed = ''; }
    front = open ? new Set(open.beds) : only ? new Set(beds.filter(b => { const r = states.get(b); return state === 'soon' ? r.soon : r.is === state; })) : null;
  }
  for (const k of document.querySelectorAll('.my-key [data-k]')) k.onclick = () => {
    const same = only && state === k.dataset.k; open = null; only = !same; state = same ? 'soon' : k.dataset.k; pressed = '';
    for (const o of document.querySelectorAll('.my-key [data-k]')) o.setAttribute('aria-pressed', String(only && o.dataset.k === state)); choose(); says(); was = ''; list(); wake();
  };

  // ── the hill, or one bed's year in its place ──
  function hill() {
    const cl = $('.my-chosen'); cl.hidden = !chosen; if (chosen) cl.querySelector('span').textContent = called(chosen);
    const h = $('.my-hill'), at = h.querySelector('.at'), X = d => d / (DAYS - 1) * 1000, Y = v => 100 - v / most * 74, path = f => { let s = ''; for (let d = 0; d < DAYS; d += 2) s += `L${X(d).toFixed(1)} ${Y(f[d]).toFixed(1)}`; return `M0 100${s}L1000 100Z`; };
    // two weeks' mean: a hill, not a staircase
    const soft = f => f.map((_, d) => { let n = 0, s = 0; for (let i = -5; i <= 5; i++) if (f[d + i] != null) { s += f[d + i]; n++; } return s / n; });
    h.classList.toggle('one', !!chosen); h.querySelectorAll('svg, u, em, .bar').forEach(e => e.remove());
    h.insertAdjacentHTML('afterbegin', `<svg viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="hg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5fae62"/><stop offset="1" stop-color="#1d6a45"/></linearGradient><linearGradient id="hp" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#cfe04a"/><stop offset="1" stop-color="#93b83a"/></linearGradient><clipPath id="hr"><rect width="1000" height="100"/></clipPath></defs><g clip-path="url(#hr)"><rect width="${X(LAST)}" height="100" fill="#dbe8f3"/><rect x="${X(FIRST)}" width="1000" height="100" fill="#dbe8f3"/><rect x="${X(LAST)}" width="${X(FIRST) - X(LAST)}" height="100" fill="#eef4ec"/>${chosen ? '' : `<path d="${path(soft(full))}" fill="url(#hg)"/><path d="${path(soft(count.map(n => n.pick)))}" fill="url(#hp)"/>`}</g></svg>`);
    for (let i = 0; i < 12; i++) { const u = el('u', '', MON[i]); u.style.left = `${X(JAN(i)) / 10}%`; h.append(u); }
    const word = (t, l, top, right) => { const e = el('em', '', t); e.style[right ? 'right' : 'left'] = `${l}%`; e.style.top = `${top}px`; h.append(e); };
    if (chosen) {
      // crops that share the bed at once are one bar; its name stands over it, and an empty stretch says how long it is
      const runs = []; for (const p of [...chosen.plants].sort((a, b) => a.s - b.s)) { const r = runs[runs.length - 1]; if (r && p.s <= r.e) { r.e = Math.max(r.e, p.e); r.p0 = Math.min(r.p0, p.p0); r.c.add(p.c); } else runs.push({ s: p.s, e: p.e, p0: p.p0, c: new Set([p.c]) }); }
      const Wd = h.clientWidth, px = d => d / (DAYS - 1) * Wd;
      runs.forEach((r, i) => {
        const next = runs[i + 1], room = px(next ? next.s : DAYS) - px(r.s) - 6, b = el('div', 'bar'), cut = (r.p0 - r.s) / (r.e + 1 - r.s) * 100, n = el('em', 'crop', [...r.c].map(c => DATA.crops[c]).join(', '));
        b.style.left = `${X(r.s) / 10}%`; b.style.width = `${(X(r.e + 1) - X(r.s)) / 10}%`; b.style.background = `linear-gradient(90deg, #2f8f58, #4f9f57 ${cut}%, ${PICK} ${cut}%)`;
        n.style.left = `${X(r.s) / 10}%`; n.style.maxWidth = `${room}px`; h.append(b, n);
        if (next && px(next.s) - px(r.e) > 64) { const g = el('em', 'gap', `${next.s - r.e - 1} days`); g.style.left = `${X(r.e + 1) / 10}%`; g.style.width = `${X(next.s - r.e - 1) / 10}%`; h.append(g); }
      });
      if (!runs.length) word('Nothing planned this year', 40, 32);
    } else { word('Frost', 0.8, 4); word('Frost', 0.8, 4, true); word(`${most} beds`, X(peak) / 10, 4); h.querySelector('em:last-of-type').classList.add('top'); }
    h.append(at); hush();
  }
  {
    const h = $('.my-hill'); let on = false;
    const to = e => { const r = h.getBoundingClientRect(); stop(); exact = clamp((e.clientX - r.left) / r.width) * (DAYS - 1); show(Math.round(exact)); wake(); };
    h.onpointerdown = e => { on = true; h.setPointerCapture(e.pointerId); to(e); }; h.onpointermove = e => { if (on) to(e); }; h.onpointerup = h.onpointercancel = () => { on = false; };
    h.onkeydown = e => { const by = { ArrowLeft: -1, ArrowRight: 1, ArrowDown: -1, ArrowUp: 1, PageDown: -14, PageUp: 14 }[e.key]; if (by) { e.preventDefault(); go(day + by); } else if (e.key === 'Home' || e.key === 'End') { e.preventDefault(); go(e.key === 'Home' ? 0 : DAYS - 1); } };
  }
  $('.my-play').onclick = play; $('.my-chosen').onclick = () => { chosen = null; hill(); wake(); }; $('.my-back').onclick = () => go(day - 1); $('.my-on').onclick = () => go(day + 1); $('.my-now').onclick = () => go(TODAY);
  addEventListener('keydown', e => { if (e.key === 'Escape' && (chosen || only || pressed || open)) { open = null; chosen = null; only = false; pressed = ''; state = 'soon'; front = null; unpress(); hill(); was = ''; says(); list(); wake(); } });
  /** Every bed at once as the day says, for the first look and for a still. */
  const at = d => { stop(); day = -1; exact = clamp(d, 0, DAYS - 1); show(exact); settle(1e6); settle(1e6); mark(); draw(day); };
  const start = () => { for (const b of all) states.set(b, read(b, day)); lay(); hill(); at(exact); };
  document.fonts.load('600 15px "Instrument Sans"').then(start, start);
  let wait = 0; addEventListener('resize', () => { cancelAnimationFrame(wait); wait = requestAnimationFrame(() => { lay(); hill(); at(day); }); });
  // for the pictures: a day as it stands, and a step of the film without a clock
  window.drawing = { at, step: ms => { if (playing) { exact = Math.min(DAYS - 14, exact + ms / 1000 * FAST); show(Math.floor(exact)); } mark(); settle(ms); draw(day); }, film: () => { playing = true; keyPlay(); cancelAnimationFrame(turn); turn = -1; }, count, full };
})();
