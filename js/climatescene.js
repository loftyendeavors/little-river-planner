/* The houses, drawn flat: vector drawings at one fixed three-quarter angle, moved from the owner's Houses page as they were (#505; his
 * word, Dec 15, 2026: "keep the scene flat I like it a lot"). No WebGL and no library. Each house is generated from its record's plan
 * in feet (x east, y up, z south) and projected once, as seen from the south-east. After that the browser only moves, scales and fades
 * finished layers. Nothing runs at rest: the page's loop calls frame() while something moves, and the few ambient motions (a fan, a
 * heater, snow) are stepped CSS, in js/climatecss.js.
 * start(view) draws into view.host and gives back { ok, frame, setTime, sync, open, close, focus, index, hover, layout }.
 * view: host, slot, cap (elements); LB, MN (labels and cards by house); FOCUS; kick, setFocus, openHouse, closeHouse.
 */
(function (root) {
  'use strict';
  const K = root.LRFClimateKit,
    H = root.LRFHouses;
  const { RAD, LON, LAT, RM, clamp, lerp, el, sv, sun, sortedHouses, valuesAt, hasHum, outAt, wxRowAt } = K;
  const DAMP = root.LRFClimateCharts.DAMP;
  function start(view) {
    const { host, slot, cap, LB, MN, FOCUS, kick, setFocus, openHouse, closeHouse } = view;
    let dead = false;

    const PHONE = () => innerWidth <= 520;
    let inFrame = false;
    const wake = () => {
      if (!inFrame) kick();
    }; /* the page's loop is already running while it draws us */
    const D2R = Math.PI / 180;
    const sstep = (a, b, x) => {
      const t = clamp((x - a) / (b - a), 0, 1);
      return t * t * (3 - 2 * t);
    };
    function rng(seed) {
      let a = 0;
      for (let i = 0; i < seed.length; i++) a = (a * 31 + seed.charCodeAt(i)) | 0;
      return () => {
        a |= 0;
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    }
    const H3 = s => [parseInt(s.slice(1, 3), 16), parseInt(s.slice(3, 5), 16), parseInt(s.slice(5, 7), 16)];
    const mx = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
    const tint = (a, b) => [(a[0] * b[0]) / 255, (a[1] * b[1]) / 255, (a[2] * b[2]) / 255];
    const css = c => 'rgb(' + Math.round(clamp(c[0], 0, 255)) + ',' + Math.round(clamp(c[1], 0, 255)) + ',' + Math.round(clamp(c[2], 0, 255)) + ')';
    const put = (e, k, v) => {
      if (e.getAttribute(k) !== v) e.setAttribute(k, v);
    };

    /* ---------- the one view: from the south-east, a little above eye height ---------- */
    const PHI = 30 * D2R,
      THETA = 13 * D2R,
      cP = Math.cos(PHI),
      sP = Math.sin(PHI),
      cT = Math.cos(THETA),
      sT = Math.sin(THETA);
    const VX = sP * cT,
      VY = sT; /* the view's share in a cross-section (x, y): a roof strip whose normal has n·V > 0 is seen */
    const PX = (x, y, z) => x * cP - z * sP,
      PY = (x, y, z) => -y * cT + (x * sP + z * cP) * sT;
    const f2 = v => String(Math.round(v * 100) / 100);
    const pt = p => f2(PX(p[0], p[1], p[2])) + ' ' + f2(PY(p[0], p[1], p[2]));
    const dP = pts => 'M' + pts.map(pt).join('L') + 'Z',
      dL = pts => 'M' + pts.map(pt).join('L');
    const m6 = (a, b, c, d, e, f) => 'matrix(' + [a, b, c, d, e, f].map(v => String(Math.round(v * 1e4) / 1e4)).join(' ') + ')';
    const A_END = z0 => [cP, sP * sT, 0, -cT, -z0 * sP, z0 * cP * sT],
      A_FLAT = y0 => [cP, sP * sT, -sP, cP * sT, 0, -y0 * cT];
    const M_END = z0 => m6.apply(null, A_END(z0)); /* a wall across the house: draw in (x, y) */
    const M_SIDE = x0 => m6(-sP, cP * sT, 0, -cT, x0 * cP, x0 * sP * sT); /* a wall along the house: draw in (z, y) */
    const M_FLAT = y0 => m6(cP, sP * sT, -sP, cP * sT, 0, -y0 * cT); /* a level plane: draw in (x, z) */
    const RIDGE = (cP * sT) / sP; /* how much the ridge climbs on the drawing for each unit it runs to the right */

    /* ---------- the stage: sky, far trees, field, then the houses ---------- */
    host.classList.add('fs');
    const stage = el('div', 'fs-stage');
    host.insertBefore(stage, host.firstChild);
    const skyB = stage.appendChild(el('div', 'fs-sky'));
    const NSV = 'http://www.w3.org/2000/svg';
    const svgEl = (cls, parent) => {
      const s = document.createElementNS(NSV, 'svg');
      s.setAttribute('class', cls);
      s.setAttribute('aria-hidden', 'true');
      if (parent) parent.appendChild(s);
      return s;
    };
    const starsS = svgEl('fs-stars', skyB),
      twB = skyB.appendChild(el('div', 'fs-tw'));
    const sunB = skyB.appendChild(el('div', 'fs-orb fs-sun'));
    const sunHalo = sunB.appendChild(el('i')),
      sunDisc = sunB.appendChild(el('b'));
    const moonB = skyB.appendChild(el('div', 'fs-orb fs-moon'));
    moonB.appendChild(el('i'));
    const moonS = svgEl('', moonB);
    moonS.setAttribute('width', 30);
    moonS.setAttribute('height', 30);
    moonS.setAttribute('viewBox', '-15 -15 30 30');
    const moonDark = sv('circle', { r: 10, fill: 'rgb(150 160 178 / 0.2)' }, moonS),
      moonLit = sv('path', { fill: '#f4f1e6' }, moonS);
    const clW = skyB.appendChild(el('div', 'fs-clw')),
      cloudB = clW.appendChild(el('div', 'fs-cl'));
    const fieldB = stage.appendChild(el('div', 'fs-field'));
    const tr2 = stage.appendChild(el('div', 'fs-trw')),
      tr1 = stage.appendChild(el('div', 'fs-trw'));
    const tr2S = svgEl('', tr2),
      tr1S = svgEl('', tr1);
    const tr2P = sv('path', {}, tr2S),
      tr1P = sv('path', {}, tr1S);
    const glints = stage.appendChild(el('div', 'fs-glints'));
    const housesB = stage.appendChild(el('div', 'fs-hs'));
    housesB.style.cssText = 'position:absolute;left:0;top:0;width:0;height:0';
    const pre = stage.appendChild(el('div', 'fs-pre'));
    for (let i = 0; i < 3; i++) pre.appendChild(el('b')).appendChild(el('i'));
    if (cap) cap.textContent = 'Tap the house to lift or replace its covering';

    /* ---------- materials: a lit colour, a shaded one and a night one; the light picks between them ---------- */
    const MAT = {
      skin: { lt: H3('#ffffff'), sh: H3('#bfd3ea'), nt: H3('#2e4064') },
      film: { lt: H3('#fbfdf8'), sh: H3('#bfd4e0'), nt: H3('#2f4262') },
      glass: { lt: H3('#dcf3f8'), sh: H3('#93c6e2'), nt: H3('#36507a') },
      frame: { lt: H3('#ffffff'), sh: H3('#bccbd8'), nt: H3('#283858') },
      board: { lt: H3('#ecc98a'), sh: H3('#b98b4e'), nt: H3('#33303c') },
      knee: { lt: H3('#fbf6ea'), sh: H3('#d9cdb6'), nt: H3('#46506a') },
      steel: { lt: H3('#d9e0e4'), sh: H3('#93a3b0'), nt: H3('#243150') },
      dark: { lt: H3('#6f7d82'), sh: H3('#4b585e'), nt: H3('#141d33') },
      floor: { lt: H3('#dcd0b4'), sh: H3('#b8ab8e'), nt: H3('#2a3344') },
      inside: { lt: H3('#e6eef0'), sh: H3('#b7c9d6'), nt: H3('#2b3a58') },
      pad: { lt: H3('#d6c59c'), sh: H3('#a99a78'), nt: H3('#27364a') },
      bench: { lt: H3('#f2efe6'), sh: H3('#c3c6c4'), nt: H3('#2e3a52') },
      heater: { lt: H3('#e3ded2'), sh: H3('#aaa89f'), nt: H3('#303a50') }
    };
    const leafMat = hex => {
      const c = H3(hex);
      return { lt: mx(c, [255, 255, 255], 0.16), sh: mx(c, [20, 40, 30], 0.3), nt: mx(c, [16, 28, 40], 0.78) };
    };
    const UP = [0, 1, 0],
      EAST = [1, 0, 0],
      SOUTH = [0, 0, 1];
    const SILC = H3('#a9adab'),
      WARMGLOW = H3('#ffc070'),
      GOLD = [255, 206, 158],
      LINE_D = H3('#6f8598'),
      LINE_N = H3('#111a30'),
      LINE_G = H3('#7a4a1e');
    const GLOW = [
      [30, '#d4e2ff'],
      [38, '#ffecc6'],
      [48, '#ffd694'],
      [62, '#ffbf6a'],
      [85, '#ff9f4a']
    ].map(s => [s[0], H3(s[1])]);
    function glowColor(t) {
      if (t == null) return GLOW[1][1];
      if (t <= GLOW[0][0]) return GLOW[0][1];
      for (let i = 1; i < GLOW.length; i++)
        if (t <= GLOW[i][0]) return mx(GLOW[i - 1][1], GLOW[i][1], (t - GLOW[i - 1][0]) / (GLOW[i][0] - GLOW[i - 1][0]));
      return GLOW[GLOW.length - 1][1];
    }

    /* ---------- the hour: sun, moon, sky, weather ---------- */
    const SKY = [
      /* sun altitude: top of the sky, the horizon */ [-14, '#081535', '#22386e'],
      [-7, '#132555', '#4a5a96'],
      [-2.5, '#2c3f86', '#f09a72'],
      [1.5, '#4f7fc8', '#ffc38a'],
      [7, '#5f9fe0', '#fbe3c4'],
      [18, '#62a8ea', '#d2eaf8'],
      [60, '#4f9be6', '#cfe8f8']
    ].map(r => ({ alt: r[0], top: H3(r[1]), hor: H3(r[2]) }));
    function skyAt(alt) {
      let i = 0;
      while (i < SKY.length - 2 && alt > SKY[i + 1].alt) i++;
      const a = SKY[i],
        b = SKY[i + 1],
        t = clamp((alt - a.alt) / (b.alt - a.alt), 0, 1);
      return { top: mx(a.top, b.top, t), hor: mx(a.hor, b.hor, t) };
    }
    function moonOf(ms) {
      const n = (ms - 946728000000) / 864e5,
        L0 = (280.46 + 0.9856474 * n) % 360,
        g0 = ((357.528 + 0.9856003 * n) % 360) * RAD;
      const lam = (L0 + 1.915 * Math.sin(g0) + 0.02 * Math.sin(2 * g0)) * RAD,
        eps = (23.439 - 4e-7 * n) * RAD,
        gmst = (((18.697374558 + 24.06570982441908 * n) % 24) + 24) % 24,
        lst = (gmst * 15 + LON) * RAD;
      const age = ((((ms - Date.UTC(2000, 0, 6, 18, 14)) / 864e5) % 29.530588) + 29.530588) % 29.530588,
        E = (age / 29.530588) * 2 * Math.PI,
        ml = lam + E;
      const ra = Math.atan2(Math.cos(eps) * Math.sin(ml), Math.cos(ml)),
        dec = Math.asin(Math.sin(eps) * Math.sin(ml)),
        H0 = lst - ra,
        la = LAT * RAD;
      const alt = Math.asin(Math.sin(la) * Math.sin(dec) + Math.cos(la) * Math.cos(dec) * Math.cos(H0)),
        az = Math.atan2(Math.sin(H0), Math.cos(H0) * Math.sin(la) - Math.tan(dec) * Math.cos(la)) + Math.PI;
      return { alt: alt / RAD, az: az / RAD, E };
    }
    const dirOf = (alt, az) => [Math.sin(az * D2R) * Math.cos(alt * D2R), Math.sin(alt * D2R), -Math.cos(az * D2R) * Math.cos(alt * D2R)];
    let TIME = Date.now();
    const ENV = {
      key: '',
      NIGHT: 0,
      gold: 0,
      dull: 0,
      sunI: 1,
      ld: [0, 1, 0],
      shU: [0, -1],
      shC: 1,
      shA: 0,
      shCol: 'rgb(24,44,38)',
      moonI: 0,
      frost: 0
    };
    function readHour(ms) {
      const s = sun(ms),
        m = moonOf(ms),
        row = wxRowAt(ms);
      const word = String((K.W && K.W.now && K.W.now.sky) || 'clear').toLowerCase();
      let dull = /overcast|cloud|snow|rain|fog/.test(word) ? (/overcast|fog/.test(word) ? 1 : 0.75) : 0,
        cover = dull * 90;
      if (row && row.skyPct != null) {
        cover = row.skyPct;
        dull = sstep(45, 95, row.skyPct);
      }
      const pop = row && row.popPct != null ? row.popPct : 0,
        tOut = row && row.tempF != null ? row.tempF : null;
      let windy = !!(row && ((row.gustMph || 0) >= 30 || (row.windMph || 0) >= 20));
      if (!windy && K.W && K.W.alerts)
        windy = K.W.alerts.some(a => {
          const f = Date.parse(a.from),
            t = Date.parse(a.to);
          return /wind|gale|storm/i.test(a.event || '') && f && t && ms >= f && ms <= t;
        });
      const E = ENV;
      E.alt = s.alt;
      E.az = s.az;
      E.moon = m;
      E.dull = dull;
      E.cover = cover;
      E.windy = windy;
      E.wet = pop >= 55 ? (tOut != null && tOut <= 33 ? 'snow' : 'rain') : '';
      E.NIGHT = 1 - sstep(-9, 3, s.alt);
      E.gold = sstep(-7, -1, s.alt) * (1 - sstep(5, 17, s.alt)) * (1 - 0.7 * dull);
      E.sunI = sstep(-1.5, 7, s.alt) * (1 - 0.78 * dull);
      const moonLitF = (1 - Math.cos(m.E)) / 2;
      E.moonI = m.alt > 0 ? E.NIGHT * sstep(0, 8, m.alt) * moonLitF * (1 - 0.8 * dull) : 0;
      /* the light that shapes the houses and throws the shadows: the sun, else the moon when it is up */
      let la = s.alt,
        lz = s.az,
        sh = 0.3 * E.sunI * sstep(0.5, 6, s.alt);
      if (E.sunI < 0.02) {
        if (E.moonI > 0.02) {
          la = m.alt;
          lz = m.az;
          sh = 0.2 * E.moonI;
        } else {
          la = 52;
          lz = 215;
          sh = 0;
        }
      }
      la = Math.max(la, 3);
      E.ld = dirOf(la, lz);
      const hl = Math.hypot(E.ld[0], E.ld[2]) || 1;
      E.shU = [-E.ld[0] / hl, -E.ld[2] / hl];
      E.shC = Math.min(1 / Math.tan(la * D2R), 2.2);
      E.shA = sh;
      E.shCol = E.sunI < 0.02 ? 'rgb(4,10,30)' : 'rgb(18,48,74)';
      const o = outAt(ms);
      E.frost = o == null ? 0 : sstep(36, 30, o);
      const q = (v, n) => Math.round(v * n);
      E.key = [
        s.alt > -18 && s.alt < 32 ? q(s.alt, 5) : q(s.alt, 0.4),
        q(s.az, 0.5),
        q(dull, 16),
        q(E.frost, 16),
        q(cover, 0.2),
        m.alt > -2 ? q(m.alt, 0.5) + ':' + q(m.az, 0.25) : 'd',
        E.wet,
        windy ? 1 : 0
      ].join(',');
    }
    /* a face's colour at this hour */
    function tone(M, n, a, sil) {
      const E = ENV,
        L = n ? Math.max(0, n[0] * E.ld[0] + n[1] * E.ld[1] + n[2] * E.ld[2]) : 0.55;
      const soft = E.dull * (1 - E.NIGHT),
        t = clamp(
          (E.sunI * Math.min(1, L * 1.3) + (1 - E.sunI) * (0.4 + soft * (0.2 + 0.2 * (n ? Math.max(0, n[1]) : 0.5)))) * (a == null ? 1 : a),
          0,
          1
        );
      let c = mx(M.sh, M.lt, t);
      if (E.gold > 0.01) c = mx(c, tint(c, GOLD), E.gold * (0.18 + 0.34 * t));
      c = mx(c, E.moonI > 0.02 && n ? mx(M.nt, [150, 168, 200], 0.16 * E.moonI * L) : M.nt, E.NIGHT);
      if (sil) c = mx(c, mx(SILC, [60, 66, 74], E.NIGHT * 0.8), sil * 0.78);
      return c;
    }

    /* ---------- geometry helpers ---------- */
    function bez(p0, p1, p2, p3, t) {
      const u = 1 - t;
      return [
        u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0],
        u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1]
      ];
    }
    /* the east half of a cross-section, base to ridge: [[x, y]...] */
    function halfGothic(hw, side, peak) {
      const P0 = [hw, side],
        P1 = [hw, side + (peak - side) * 0.5],
        P2 = [hw * 0.34, peak - hw * 0.34 * Math.tan(31 * D2R)],
        P3 = [0, peak];
      const out = [
        [hw, 0],
        [hw, side * 0.5]
      ];
      for (let i = 0; i <= 16; i++) out.push(bez(P0, P1, P2, P3, i / 16));
      return out;
    }
    function halfTunnel(hw) {
      const out = [];
      for (let i = 0; i <= 20; i++) {
        const a = ((i / 20) * Math.PI) / 2;
        out.push([Math.cos(a) * hw, Math.sin(a) * hw]);
      }
      return out;
    }
    function heightAt(half, x) {
      x = Math.abs(x);
      for (let i = 1; i < half.length; i++) {
        const a = half[i - 1],
          b = half[i];
        if ((a[0] - x) * (b[0] - x) <= 0 && a[0] !== b[0]) return lerp(a[1], b[1], (a[0] - x) / (a[0] - b[0]));
      }
      return half[half.length - 1][1];
    }
    function xAtHeight(half, y) {
      for (let i = 1; i < half.length; i++) {
        const a = half[i - 1],
          b = half[i];
        if ((a[1] - y) * (b[1] - y) <= 0 && a[1] !== b[1]) return lerp(a[0], b[0], (y - a[1]) / (b[1] - a[1]));
      }
      return 0;
    }
    function hull(pts) {
      const p = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]),
        cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]),
        lo = [],
        up = [];
      p.forEach(q => {
        while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop();
        lo.push(q);
      });
      for (let i = p.length - 1; i >= 0; i--) {
        const q = p[i];
        while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop();
        up.push(q);
      }
      lo.pop();
      up.pop();
      return lo.concat(up);
    }
    /* keep the part of a polygon at or below a line across the drawing (y >= y0) */
    function clipBelow(poly, y0) {
      const out = [];
      for (let i = 0; i < poly.length; i++) {
        const a = poly[i],
          b = poly[(i + 1) % poly.length],
          ia = a[1] >= y0,
          ib = b[1] >= y0;
        if (ia) out.push(a);
        if (ia !== ib) {
          const t = (y0 - a[1]) / (b[1] - a[1]);
          out.push([a[0] + (b[0] - a[0]) * t, y0]);
        }
      }
      return out;
    }

    /* ---------- a house ---------- */
    const HS = {}; /* id -> the built drawing and its state */
    let HZ = 9; /* how far up the drawing the field runs behind a house, in feet */
    function planOf(h) {
      const p = h.plan || {};
      return {
        shape: p.shape === 'glass' || p.shape === 'tunnel' ? p.shape : 'gothic',
        w: +p.widthFt || 24,
        l: +p.lengthFt || 40,
        doors: p.doors || [],
        ridge: !!p.ridgeVent,
        louvers: +p.louvers || 0,
        paddle: +p.paddleFans || 0,
        haf: +p.hafFans || 0,
        exhaust: +p.exhaustFans || 0,
        heaters: p.heaters || [],
        benches: p.benches || 'none',
        rollSides: !!p.rollSides
      };
    }
    function face(o, node, M, n, opt) {
      const f = { el: node, M, n: n || null, g: 0, gk: 1, a: 1, at: 'fill', last: '' };
      if (opt) Object.assign(f, opt);
      if (M === MAT.glass) {
        f.fo = +node.getAttribute('fill-opacity') || 1;
        f.lastFo = '';
      }
      o.faces.push(f);
      return node;
    }
    const quad = (o, parent, pts, M, n, opt) => face(o, sv('path', { d: dP(pts) }, parent), M, n, opt);
    /* the three seen faces of a box standing square to the house */
    function box3(o, parent, x0, x1, y0, y1, z0, z1, M, opt) {
      quad(
        o,
        parent,
        [
          [x0, y1, z0],
          [x1, y1, z0],
          [x1, y1, z1],
          [x0, y1, z1]
        ],
        M,
        UP,
        opt
      );
      quad(
        o,
        parent,
        [
          [x1, y0, z0],
          [x1, y0, z1],
          [x1, y1, z1],
          [x1, y1, z0]
        ],
        M,
        EAST,
        opt
      );
      quad(
        o,
        parent,
        [
          [x0, y0, z1],
          [x1, y0, z1],
          [x1, y1, z1],
          [x0, y1, z1]
        ],
        M,
        SOUTH,
        opt
      );
    }
    const lineEl = (o, parent, d, kind, w) => {
      const e = sv('path', { d, class: 'ns ' + (w || 'w1') }, parent);
      o.lines.push({ el: e, kind, last: '' });
      return e;
    };

    /* a small layer at a point of the drawing (feet), sized in feet; and a turning one lying in a plane of the house */
    function dynEl(o, parent, cls, x, y, w, h, kids) {
      const e = parent.appendChild(el('div', cls));
      for (let i = 0; i < (kids || 1); i++) e.appendChild(el('i'));
      o.dyn.push({ el: e, x, y, w, h });
      return e;
    }
    function fanEl(o, parent, A, cx, cy, r, cls) {
      const w = parent.appendChild(el('div', 'fs-fanw')),
        s = svgEl('fs-rot' + (cls ? ' ' + cls : ''), w);
      s.setAttribute('viewBox', [-r, -r, 2 * r, 2 * r].join(' '));
      o.fanw.push({ el: w, A });
      o.dyn.push({ el: s, x: cx, y: cy, w: 2 * r, h: 2 * r });
      return s;
    }
    function buildHouse(h, idx) {
      const P = planOf(h),
        W = P.w,
        L = P.l,
        hw = W / 2,
        hl = L / 2;
      const o = {
        id: h.id,
        P,
        W,
        L,
        hw,
        hl,
        faces: [],
        lines: [],
        heaters: [],
        ventQ: -1,
        kb: 0,
        st: { glow: 0, sil: 0, vent: 0, ventT: 0, cool: 0, ring: 0, mist: 0, heat: [] },
        pkey: '',
        glowC: WARMGLOW
      };
      const root = (o.root = el('div', 'fs-h'));
      root.dataset.id = h.id;
      const mk = c => svgEl('fs-l ' + c);
      o.g = mk('fs-g');
      o.up = el('div', 'fs-up');
      o.in = mk('fs-in');
      o.skin = mk('fs-skin');
      o.frame = mk('fs-frame');
      o.vent = mk('fs-vent');
      o.fx = mk('fs-fx');
      o.line = mk('fs-line');
      o.fi = el('div', 'fs-dyn fs-fi');
      o.fo = el('div', 'fs-dyn fs-fo');
      o.fxd = el('div', 'fs-dyn');
      o.dyn = [];
      o.fanw = [];
      root.appendChild(o.g);
      root.appendChild(o.up);
      [o.in, o.fi, o.skin, o.fo, o.frame, o.vent, o.fx, o.fxd, o.line].forEach(s => o.up.appendChild(s));
      if (P.shape === 'glass') {
        buildGlass(o, h);
        root.style.setProperty('--cut', '0.45');
      } else {
        buildArch(o, h);
        root.style.setProperty('--skin', '0.94');
      }
      buildGround(o);
      buildContents(o, h);
      /* the outline that firms under the pointer, and the shape to press */
      const sil = hull(
        o.prof.reduce((a, p) => {
          a.push([PX(p[0], p[1], hl), PY(p[0], p[1], hl)], [PX(p[0], p[1], -hl), PY(p[0], p[1], -hl)]);
          return a;
        }, [])
      );
      const sd = 'M' + sil.map(p => f2(p[0]) + ' ' + f2(p[1])).join('L') + 'Z';
      sv('path', { d: sd, class: 'hit' }, o.line);
      o.ol = sv('path', { d: sd, class: 'ol ns w2' }, o.line);
      /* how far the drawing reaches from the middle of the floor, in feet: the body, then the ground it stands on */
      const xs = sil.map(p => p[0]),
        ys = sil.map(p => p[1]),
        pm = 3.6,
        px = (hw + pm) * cP + (hl + pm) * sP,
        py = ((hw + pm) * sP + (hl + pm) * cP) * sT;
      o.ext = { l: Math.max(px, -Math.min.apply(null, xs)), r: Math.max(px, Math.max.apply(null, xs)), t: -Math.min.apply(null, ys), b: py };
      o.box = { x0: -o.ext.l - 3, x1: o.ext.r + 3, y0: -o.ext.t - 10, y1: py + 2 };
      const reach = o.peak * 2.2 + 1.5,
        gx = (hw + reach) * cP + (hl + reach) * sP,
        gy = ((hw + reach) * sP + (hl + reach) * cP) * sT;
      o.gbox = { x0: -gx, x1: gx, y0: -(py + 8), y1: gy }; /* room for the longest shadow; it is cut off at the far edge of the field */
      o.spk = [PX(0, o.peak, hl), PY(0, o.peak, hl)]; /* the ridge at the south end, where the label stands */
      o.far = py;
      return o;
    }

    /* gothic and tunnel houses: one cross-section carried the length of the house */
    function buildArch(o, h) {
      const P = o.P,
        W = o.W,
        L = o.L,
        hw = o.hw,
        hl = o.hl,
        tunnel = P.shape === 'tunnel';
      const half = tunnel ? halfTunnel(hw) : halfGothic(hw, 6, W >= 20 ? 13 : W * 0.5),
        peak = half[half.length - 1][1];
      o.half = half;
      o.peak = peak;
      const mSkin = tunnel ? MAT.film : MAT.skin,
        doors = P.doors.length ? P.doors : ['south'];
      /* the ridge vent: a flap about 3.4 ft down the east side, hinged at the ridge */
      let east = half.slice(),
        flap = null;
      if (!tunnel && P.ridge) {
        const rev = half.slice().reverse();
        let acc = 0;
        flap = [rev[0]];
        for (let i = 1; i < rev.length; i++) {
          const d = Math.hypot(rev[i][0] - rev[i - 1][0], rev[i][1] - rev[i - 1][1]);
          if (acc + d >= 3.4) {
            const t = (3.4 - acc) / d,
              cut = [lerp(rev[i - 1][0], rev[i][0], t), lerp(rev[i - 1][1], rev[i][1], t)];
            flap.push(cut);
            east = half.filter(p => p[1] < cut[1] - 1e-6).concat([cut]);
            break;
          }
          acc += d;
          flap.push(rev[i]);
        }
      }
      const west = half
        .slice(0, -1)
        .reverse()
        .map(p => [-p[0], p[1]]); /* ridge side first, down to the west base */
      const prof = (o.prof = half.concat(west));
      const nOf = (a, b) => {
        const tx = b[0] - a[0],
          ty = b[1] - a[1],
          l = Math.hypot(tx, ty) || 1;
        return [ty / l, -tx / l, 0];
      };
      const seen = n => n[0] * VX + n[1] * VY > 1e-4;
      /* inside, seen when the covering is lifted: the far end, the west wall and roof, the floor */
      const mIn = MAT.inside;
      face(o, sv('path', { d: dP(prof.map(p => [p[0], p[1], -hl])) }, o.in), mIn, SOUTH, { g: 0.8, gk: 0.92, a: 0.8 });
      const wAll = [[0, peak]].concat(west);
      for (let i = 0; i < wAll.length - 1; i++) {
        const a = wAll[i],
          b = wAll[i + 1],
          n = nOf(a, b);
        if (seen(n)) continue;
        quad(
          o,
          o.in,
          [
            [a[0], a[1], hl],
            [b[0], b[1], hl],
            [b[0], b[1], -hl],
            [a[0], a[1], -hl]
          ],
          mIn,
          [-n[0], -n[1], 0],
          { g: 0.8, gk: 0.86 + (0.1 * i) / wAll.length, a: 0.75 }
        );
      }
      quad(
        o,
        o.in,
        [
          [-hw + 0.2, 0, hl - 0.2],
          [hw - 0.2, 0, hl - 0.2],
          [hw - 0.2, 0, -hl + 0.2],
          [-hw + 0.2, 0, -hl + 0.2]
        ],
        MAT.floor,
        UP,
        { g: 0.95, gk: 1 }
      );
      /* the far bows and the far end's framing, quiet */
      const nb = Math.round(L / 4),
        zb = [];
      for (let i = 0; i <= nb; i++) zb.push(hl - (i * L) / nb);
      const backPts = wAll.filter((p, i) => i === 0 || !seen(nOf(wAll[i - 1], p)));
      lineEl(o, o.in, zb.map(z => dL(backPts.map(p => [p[0], p[1], z]))).join(''), 'back');
      o.contents = sv('g', {}, o.in);
      o.gear = sv('g', {}, o.in);
      /* the covering: every strip of the cross-section that faces the view, south end to north end */
      const strip = (a, b, i, parent) => {
        const n = nOf(a, b);
        quad(
          o,
          parent,
          [
            [a[0], a[1], hl],
            [b[0], b[1], hl],
            [b[0], b[1], -hl],
            [a[0], a[1], -hl]
          ],
          mSkin,
          n,
          { g: 1, gk: 0.88 + 0.12 * (1 - Math.abs(n[1])) }
        );
      };
      for (let i = 0; i < east.length - 1; i++) strip(east[i], east[i + 1], i, o.skin);
      for (let i = 0; i < wAll.length - 1; i++) {
        const n = nOf(wAll[i], wAll[i + 1]);
        if (seen(n)) strip(wAll[i], wAll[i + 1], i, o.skin);
      }
      face(o, sv('path', { d: dP(prof.map(p => [p[0], p[1], hl])) }, o.skin), mSkin, SOUTH, { g: 1, gk: 0.97 });
      const endS = sv('g', { transform: M_END(hl) }, o.skin);
      /* the frame on the near side: bows every 4 ft, purlins, the ridge pole */
      const frontPts = half.concat(wAll.slice(1).filter((p, i) => seen(nOf(wAll[i], p))));
      lineEl(
        o,
        o.frame,
        zb
          .slice(1)
          .map(z => dL(frontPts.map(p => [p[0], p[1], z])))
          .join(''),
        'bow'
      );
      const pIdx = tunnel ? [7, 14] : [2, 10];
      lineEl(
        o,
        o.frame,
        pIdx
          .map(i => {
            const p = half[Math.min(i, half.length - 2)];
            return dL([
              [p[0], p[1], hl],
              [p[0], p[1], -hl]
            ]);
          })
          .join(''),
        'bow'
      );
      lineEl(
        o,
        o.frame,
        dL([
          [0, peak, hl],
          [0, peak, -hl]
        ]),
        'edge',
        'w2'
      );
      /* base board and hip board along the east wall */
      const side = sv('g', { transform: M_SIDE(hw) }, o.frame);
      face(o, sv('rect', { x: -hl, y: 0, width: L, height: 0.9 }, side), MAT.board, EAST, { g: 0.22 });
      if (!tunnel) face(o, sv('rect', { x: -hl, y: 4.95, width: L, height: 0.9 }, side), MAT.board, EAST, { g: 0.22 });
      /* the south end: framing, doors, louvers, the shutter fan over the door */
      const end = sv('g', { transform: M_END(hl) }, o.frame),
        hasDoor = doors.includes('south');
      const dw = tunnel ? 4 : Math.min(10, W * 0.4),
        dh = tunnel ? 7 : 8,
        s = 3.1;
      const nl = Math.ceil(P.louvers / 2),
        lx = [];
      for (let i = 0; i < nl; i++) {
        const sd = nl === 1 ? 1 : i % 2 ? 1 : -1;
        lx.push(sd * Math.min(hw - s / 2 - 1.2, (hasDoor ? dw / 2 : 0) + 2 + s / 2 + (i > 1 ? s + 0.8 : 0)));
      }
      let fr = '';
      const studs = hasDoor ? [-dw / 2, dw / 2] : [0];
      (tunnel ? [hw * 0.55] : [dw / 2 + 3.8, dw / 2 + 7.6].filter(x => x < hw - 1)).forEach(x => studs.push(-x, x));
      studs
        .filter(x => !lx.some(q => Math.abs(q - x) < s / 2 + 0.35))
        .forEach(x => {
          fr += 'M' + f2(x) + ' 0V' + f2(heightAt(half, x));
        });
      {
        const gx = xAtHeight(half, dh + 0.15);
        fr += 'M' + f2(-gx) + ' ' + f2(dh + 0.15) + 'H' + f2(gx);
        if (!tunnel) {
          const g2 = xAtHeight(half, 3.2);
          fr += 'M' + f2(-g2) + ' 3.2H' + f2(hasDoor ? -dw / 2 : g2);
          if (hasDoor) fr += 'M' + f2(dw / 2) + ' 3.2H' + f2(g2);
        }
      }
      lineEl(o, end, fr, 'bow');
      lineEl(o, end, 'M' + prof.map(p => f2(p[0]) + ' ' + f2(p[1])).join('L'), 'edge', 'w2');
      face(o, sv('rect', { x: -hw, y: 0, width: W, height: 0.9 }, end), MAT.board, SOUTH, { g: 0.22 });
      if (hasDoor) {
        const n = tunnel ? 1 : 2,
          pw = dw / n;
        for (let i = 0; i < n; i++) {
          const x0 = -dw / 2 + pw * i;
          face(o, sv('rect', { x: f2(x0 + 0.12), y: 0.12, width: f2(pw - 0.24), height: f2(dh - 0.2) }, end), mSkin, SOUTH, { g: 1, gk: 1, a: 1.08 });
        }
        let dd = '';
        for (let i = 0; i < n; i++) {
          const x0 = -dw / 2 + pw * i;
          dd +=
            'M' +
            f2(x0 + 0.12) +
            ' .12h' +
            f2(pw - 0.24) +
            'v' +
            f2(dh - 0.2) +
            'h' +
            f2(-(pw - 0.24)) +
            'zM' +
            f2(x0 + 0.12) +
            ' ' +
            f2(dh * 0.45) +
            'h' +
            f2(pw - 0.24);
        }
        lineEl(o, end, dd, 'frame', 'w2');
        if (!tunnel) {
          face(o, sv('rect', { x: f2(-dw - 0.3), y: f2(dh + 0.2), width: f2(dw * 2 + 0.6), height: 0.26, rx: 0.1 }, end), MAT.steel, SOUTH, {
            g: 0.2
          });
          lineEl(o, end, 'M-.5 ' + f2(dh * 0.42) + 'v' + f2(dh * 0.16) + 'M.5 ' + f2(dh * 0.42) + 'v' + f2(dh * 0.16), 'ink', 'w2');
        }
      }
      /* louvers: a dark opening with slats that turn flat when cooling runs */
      const shutter = (x, y, sz, fan) => {
        const u = sv('g', { transform: 'translate(' + f2(x) + ' ' + f2(y) + ')' }, end);
        face(o, sv('rect', { x: f2(x - sz / 2), y: f2(y - sz / 2), width: sz, height: sz }, endS), MAT.dark, SOUTH, { g: 0.5, a: 0.9 });
        if (fan) {
          const sp = fanEl(o, o.fo, A_END(hl), x, y, sz * 0.44);
          for (let i = 0; i < 3; i++)
            face(
              o,
              sv('rect', { x: 0.15, y: -0.2, width: sz * 0.36, height: 0.4, rx: 0.18, transform: 'rotate(' + i * 120 + ')' }, sp),
              MAT.steel,
              SOUTH,
              { g: 0.3 }
            );
          face(o, sv('circle', { r: 0.26 }, sp), MAT.frame, SOUTH, { g: 0.3 });
        }
        const n = 5;
        for (let i = 0; i < n; i++) {
          const yy = -sz / 2 + (sz * i) / n;
          const r = sv('rect', { class: 'fs-sl', x: -sz / 2 + 0.08, y: f2(yy + 0.04), width: sz - 0.16, height: f2(sz / n - 0.08) }, u);
          r.style.transformOrigin = '0px ' + f2(yy + sz / n / 2) + 'px';
          face(o, r, MAT.steel, SOUTH, { g: 0.3, a: 1.05 });
        }
        lineEl(o, u, 'M' + f2(-sz / 2) + ' ' + f2(-sz / 2) + 'h' + sz + 'v' + sz + 'h' + -sz + 'z', 'frame', 'w2');
      };
      for (let i = 0; i < nl; i++) {
        const x = lx[i];
        shutter(x, Math.min(dh - s / 2 + 0.5, heightAt(half, Math.abs(x) + s / 2 + 0.2) - s / 2 - 0.6), s, false);
      }
      if (!tunnel && hasDoor && peak - dh > 4.4) shutter(0, dh + 0.55 + 1.5, 3, true);
      /* the vent flap, in its own layer so that opening it redraws nothing else */
      if (flap) {
        o.flap = { pts: flap, max: 38 * D2R, quads: [], rail: null };
        for (let i = 0; i < flap.length - 1; i++)
          o.flap.quads.push(face(o, sv('path', {}, o.vent), mSkin, nOf(flap[i + 1], flap[i]), { g: 1, gk: 0.9 }));
        o.flap.rail = lineEl(o, o.vent, '', 'frame', 'w2');
      } else if (tunnel && P.rollSides) {
        o.roll = {
          el: face(o, sv('path', {}, o.vent), MAT.dark, EAST, { g: 0.9, a: 0.7 }),
          tube: lineEl(o, o.vent, '', 'frame', 'w3'),
          top: 4.6,
          base: 0.9
        };
      }
      /* air and heat */
      const gear = o.gear;
      for (let i = 0; i < P.paddle; i++) paddle(o, gear, 0, peak - 1.6, hl - (L * (i + 0.5)) / P.paddle, peak);
      for (let i = 0; i < P.haf; i++) {
        const sd = i % 2 ? 1 : -1,
          k = Math.floor(i / 2),
          n = Math.ceil(P.haf / 2);
        haf(o, gear, sd * hw * 0.48, Math.min(7.6, peak - 4), hl - L * (n > 1 ? 0.22 + (0.56 * k) / (n - 1) : 0.5) + sd * 1.5);
      }
      P.heaters.forEach((ht, i) => heater(o, ht, i, half));
      mistOf(o, hw * 0.6, peak * 0.5);
    }

    function paddle(o, g, x, y, z, top) {
      lineEl(
        o,
        g,
        dL([
          [x, top, z],
          [x, y, z]
        ]),
        'back'
      );
      const sp = fanEl(o, o.fi, A_FLAT(y), x, z, 2.9);
      for (let i = 0; i < 4; i++)
        face(o, sv('rect', { x: 0.3, y: -0.21, width: 2.5, height: 0.42, rx: 0.2, transform: 'rotate(' + (17 + i * 90) + ')' }, sp), MAT.frame, UP, {
          g: 0.5
        });
      face(o, sv('circle', { r: 0.34 }, sp), MAT.steel, UP, { g: 0.5 });
    }
    function haf(o, g, x, y, z) {
      lineEl(
        o,
        g,
        dL([
          [x, y + 0.85, z],
          [x, y + 2.2, z]
        ]),
        'back'
      );
      const u = sv('g', { transform: M_END(z) + ' translate(' + f2(x) + ' ' + f2(y) + ')' }, g);
      o.lines.push({ el: sv('circle', { r: 0.85, class: 'ns w2' }, u), kind: 'steel', last: '' });
      const sp = fanEl(o, o.fi, A_END(z), x, y, 0.8, 'q');
      for (let i = 0; i < 3; i++)
        face(o, sv('rect', { x: 0.08, y: -0.11, width: 0.68, height: 0.22, rx: 0.1, transform: 'rotate(' + i * 120 + ')' }, sp), MAT.dark, SOUTH, {
          g: 0.4
        });
    }
    /* a unit heater hung in a corner, its flue through the roof */
    function heater(o, ht, i, half) {
      const c = String(ht.corner || 'nw').toLowerCase(),
        hw = o.hw,
        hl = o.hl,
        east = c.includes('e');
      const x = (east ? 1 : -1) * (hw - 2.4),
        z = c.includes('s') ? hl - 2.6 : -hl + 2.6,
        y = half ? Math.min(7.0, heightAt(half, Math.abs(x) + 1.3) - 1.5) : 6.2;
      const roof = half ? heightAt(half, x) : o.peak - 1,
        top = roof + 2.3,
        k = 'k' + i;
      box3(o, o.gear, x - 1.15, x + 1.15, y - 0.85, y + 0.85, z - 1, z + 1, MAT.heater, { g: 0.55 });
      const gr = sv('g', { transform: M_END(z + 1) }, o.gear);
      const grille = sv('rect', { x: f2(x - 0.95), y: f2(y - 0.65), width: 1.9, height: 1.3, rx: 0.1 }, gr);
      o.lines.push({
        el: sv('path', { d: [0, 1, 2, 3].map(q => 'M' + f2(x - 0.95) + ' ' + f2(y - 0.5 + q * 0.33) + 'h1.9').join(''), class: 'ns w1' }, gr),
        kind: 'ink',
        last: ''
      });
      lineEl(
        o,
        o.gear,
        dL([
          [x, y + 0.85, z],
          [x, roof, z]
        ]),
        'steel',
        'w3'
      );
      /* the flue above the roof: over the covering on the near side, behind it on the far side */
      const lay = east ? o.fx : o.gear;
      lineEl(
        o,
        lay,
        dL([
          [x, roof - 0.2, z],
          [x, top, z]
        ]),
        'steel',
        'w3'
      );
      lineEl(
        o,
        lay,
        dL([
          [x - 0.5, top, z],
          [x + 0.5, top, z]
        ]),
        'steel',
        'w3'
      );
      dynEl(o, o.fxd, 'fs-puff ' + k, PX(x, top + 0.9, z), PY(x, top + 0.9, z), 1.9, 1.9, 3);
      const halo = dynEl(o, o.fxd, 'fs-halo ' + k, PX(x, y, z), PY(x, y, z), 12, 12);
      o.heaters.push({ role: ht.role || 'controller', grille, halo });
    }
    /* fin-tube along the knee wall, for a house heated by hot water */
    function finTube(o, i) {
      const hw = o.hw,
        hl = o.hl,
        k = 'k' + i,
        y = 1.3,
        x = -hw + 0.9;
      const tube = sv(
        'path',
        {
          d:
            dL([
              [x, y, hl - 1],
              [x, y, -hl + 1]
            ]) +
            dL([
              [x, y, -hl + 1],
              [hw - 0.9, y, -hl + 1]
            ]),
          class: 'ns w3'
        },
        o.gear
      );
      const halo = dynEl(o, o.fxd, 'fs-halo ' + k, PX(x, y, 0), PY(x, y, 0), 2 * (hl * sP + 3), 8);
      o.heaters.push({ role: 'controller', tube, halo });
    }
    let gradN = 0;
    function gradOf(o, key, colr, a) {
      o.grads = o.grads || {};
      if (o.grads[key]) return o.grads[key];
      const id = 'fsg' + ++gradN,
        defs = sv('defs', {}, key === 'pool' ? o.g : o.fx),
        g = sv('radialGradient', { id }, defs);
      sv('stop', { offset: 0, 'stop-color': colr, 'stop-opacity': a }, g);
      sv('stop', { offset: 0.45, 'stop-color': colr, 'stop-opacity': a * 0.42 }, g);
      sv('stop', { offset: 1, 'stop-color': colr, 'stop-opacity': 0 }, g);
      o.grads[key] = id;
      o.gradEl = o.gradEl || {};
      o.gradEl[key] = g;
      return id;
    }
    function mistOf(o, rx, y) {
      [
        [-0.2, 0.35, 1],
        [0.25, 0.6, 0.8],
        [-0.05, 0.15, 0.7]
      ].forEach((m, i) =>
        dynEl(
          o,
          o.fxd,
          'fs-mistb m' + i,
          PX(0, y * (0.6 + m[1]), o.L * m[0]),
          PY(0, y * (0.6 + m[1]), o.L * m[0]),
          2 * (rx * m[2] + o.hl * sP * 0.5),
          y * 0.7
        )
      );
    }
    /* the glass house: knee wall, glazing bars, a pitched roof with vent lights along the ridge */
    function buildGlass(o, h) {
      const P = o.P,
        W = o.W,
        L = o.L,
        hw = o.hw,
        hl = o.hl,
        knee = 2.5,
        eave = 7.6,
        pitch = 26 * D2R,
        peak = eave + hw * Math.tan(pitch),
        dw = 3.6,
        dh = 7,
        mG = MAT.glass;
      o.peak = peak;
      o.half = [
        [hw, 0],
        [hw, eave],
        [0, peak]
      ];
      o.prof = [
        [hw, 0],
        [hw, eave],
        [0, peak],
        [-hw, eave],
        [-hw, 0]
      ];
      const doors = P.doors.length ? P.doors : ['south'],
        hasDoor = doors.includes('south'),
        nR = [Math.sin(pitch), Math.cos(pitch), 0];
      const GO = 0.34,
        bars = [];
      for (let z = hl; z >= -hl - 0.01; z -= 2.5) bars.push(z);
      /* inside and beyond: floor, the far knee walls, the far glass and its bars */
      quad(
        o,
        o.in,
        [
          [-hw + 0.6, 0, hl - 0.6],
          [hw - 0.6, 0, hl - 0.6],
          [hw - 0.6, 0, -hl + 0.6],
          [-hw + 0.6, 0, -hl + 0.6]
        ],
        MAT.floor,
        UP,
        { g: 0.95 }
      );
      box3(o, o.in, -hw, -hw + 0.6, 0, knee, -hl, hl, MAT.knee, { g: 0.7, a: 0.8 });
      box3(o, o.in, -hw, hw, 0, knee, -hl, -hl + 0.6, MAT.knee, { g: 0.7, a: 0.8 });
      face(
        o,
        sv(
          'path',
          {
            d: dP([
              [-hw, knee, -hl],
              [-hw, eave, -hl],
              [0, peak, -hl],
              [hw, eave, -hl],
              [hw, knee, -hl]
            ]),
            'fill-opacity': GO * 0.7
          },
          o.in
        ),
        mG,
        SOUTH,
        { g: 0.7, gk: 0.9, a: 0.8 }
      );
      face(
        o,
        sv(
          'path',
          {
            d: dP([
              [-hw, knee, hl],
              [-hw, eave, hl],
              [-hw, eave, -hl],
              [-hw, knee, -hl]
            ]),
            'fill-opacity': GO * 0.7
          },
          o.in
        ),
        mG,
        EAST,
        { g: 0.7, gk: 0.9, a: 0.8 }
      );
      face(
        o,
        sv(
          'path',
          {
            d: dP([
              [-hw, eave, hl],
              [0, peak, hl],
              [0, peak, -hl],
              [-hw, eave, -hl]
            ]),
            'fill-opacity': GO * 0.6
          },
          o.in
        ),
        mG,
        [nR[0], -nR[1], 0],
        { g: 0.7, gk: 0.85, a: 0.7 }
      );
      lineEl(
        o,
        o.in,
        bars
          .map(z =>
            dL([
              [-hw, knee, z],
              [-hw, eave, z],
              [0, peak, z]
            ])
          )
          .join('') +
          dL([
            [-hw, eave, hl],
            [-hw, eave, -hl]
          ]),
        'back'
      );
      o.contents = sv('g', {}, o.in);
      o.gear = sv('g', {}, o.in);
      /* the near glass */
      face(
        o,
        sv(
          'path',
          {
            d: dP([
              [hw, knee, hl],
              [hw, eave, hl],
              [hw, eave, -hl],
              [hw, knee, -hl]
            ]),
            'fill-opacity': GO
          },
          o.skin
        ),
        mG,
        EAST,
        { g: 0.95, gk: 1 }
      );
      const vl = P.ridge ? 2.6 : 0,
        cutR = [vl * Math.cos(pitch), peak - vl * Math.sin(pitch)];
      face(
        o,
        sv(
          'path',
          {
            d: dP([
              [hw, eave, hl],
              [cutR[0], cutR[1], hl],
              [cutR[0], cutR[1], -hl],
              [hw, eave, -hl]
            ]),
            'fill-opacity': GO
          },
          o.skin
        ),
        mG,
        nR,
        { g: 0.95, gk: 0.95 }
      );
      const endPts = [
        [-hw, knee, hl],
        [-hw, eave, hl],
        [0, peak, hl],
        [hw, eave, hl],
        [hw, knee, hl]
      ];
      face(o, sv('path', { d: dP(endPts), 'fill-opacity': GO }, o.skin), mG, SOUTH, { g: 0.95, gk: 1 });
      /* the near frame: knee walls, mullions, rafters, eave, ridge, the door */
      box3(o, o.frame, hw - 0.6, hw, 0, knee, -hl, hl, MAT.knee, { g: 0.25 });
      if (hasDoor) {
        const w2 = (W - dw) / 2;
        box3(o, o.frame, -hw, -hw + w2, 0, knee, hl - 0.6, hl, MAT.knee, { g: 0.25 });
        box3(o, o.frame, hw - w2, hw, 0, knee, hl - 0.6, hl, MAT.knee, { g: 0.25 });
      } else box3(o, o.frame, -hw, hw, 0, knee, hl - 0.6, hl, MAT.knee, { g: 0.25 });
      lineEl(
        o,
        o.frame,
        bars
          .map(z =>
            dL([
              [hw, knee, z],
              [hw, eave, z],
              [0, peak, z]
            ])
          )
          .join(''),
        'frame'
      );
      const end = sv('g', { transform: M_END(hl) }, o.frame);
      let gb = '';
      for (let x = -hw + 2.5; x < hw - 0.5; x += 2.5) {
        if (hasDoor && Math.abs(x) < dw / 2 + 0.2) continue;
        gb += 'M' + f2(x) + ' ' + knee + 'V' + f2(eave + (hw - Math.abs(x)) * Math.tan(pitch));
      }
      gb += 'M' + f2(-hw) + ' ' + f2(eave) + 'H' + f2(hw);
      lineEl(o, end, gb, 'frame');
      lineEl(o, end, 'M' + f2(-hw) + ' ' + knee + 'V' + f2(eave) + 'L0 ' + f2(peak) + 'L' + f2(hw) + ' ' + f2(eave) + 'V' + knee, 'frame', 'w2');
      lineEl(
        o,
        o.frame,
        dL([
          [hw, eave, hl],
          [hw, eave, -hl]
        ]) +
          dL([
            [0, peak, hl],
            [0, peak, -hl]
          ]) +
          dL([
            [hw, knee, hl],
            [hw, knee, -hl]
          ]),
        'frame',
        'w2'
      );
      if (hasDoor) {
        face(o, sv('rect', { x: f2(-dw / 2 + 0.15), y: 0.1, width: f2(dw - 0.3), height: f2(dh - 0.2), 'fill-opacity': 0.5 }, end), mG, SOUTH, {
          g: 0.8,
          a: 1.1
        });
        lineEl(
          o,
          end,
          'M' + f2(-dw / 2) + ' 0V' + dh + 'H' + f2(dw / 2) + 'V0M' + f2(-dw / 2) + ' ' + f2(dh * 0.42) + 'H' + f2(dw / 2),
          'frame',
          'w2'
        );
        lineEl(o, end, 'M' + f2(dw / 2 - 0.5) + ' ' + f2(dh * 0.44) + 'v.8', 'ink', 'w2');
      }
      /* vent lights along the ridge on the east side, hinged at the ridge */
      if (P.ridge) {
        const n = Math.max(1, Math.floor(L / 5)),
          seg = L / n;
        o.lights = { n, seg, vl, pitch, max: 32 * D2R, panes: [], bars: [] };
        for (let i = 0; i < n; i++) {
          o.lights.panes.push(face(o, sv('path', { 'fill-opacity': GO + 0.08 }, o.vent), mG, nR, { g: 0.95, gk: 1, a: 1.05 }));
          o.lights.bars.push(lineEl(o, o.vent, '', 'frame', 'w2'));
        }
      }
      /* air and heat: this house is warmed by fin-tube */
      for (let i = 0; i < P.haf; i++) {
        const sd = i % 2 ? 1 : -1;
        haf(o, o.gear, sd * hw * 0.45, 6.6, hl - L * (0.3 + 0.4 * (i % 2)));
      }
      for (let i = 0; i < (P.paddle || 0); i++) paddle(o, o.gear, 0, peak - 1.6, hl - (L * (i + 0.5)) / P.paddle, peak);
      if (P.heaters.length) finTube(o, 0);
      mistOf(o, hw * 0.6, peak * 0.5);
    }

    /* the ground a house stands on: its pad, its shadow, the pool of light at night, the ring for a watch or an alert */
    function buildGround(o) {
      const hw = o.hw,
        hl = o.hl,
        pm = 3.6,
        gp = sv('g', { transform: M_FLAT(0) }, o.g);
      o.pad = face(o, sv('rect', { x: -hw - pm, y: -hl - pm, width: o.W + 2 * pm, height: o.L + 2 * pm, rx: 3 }, gp), MAT.pad, UP, { g: 0.1, gk: 1 });
      o.lines.push({
        el: sv('rect', { x: -hw - pm, y: -hl - pm, width: o.W + 2 * pm, height: o.L + 2 * pm, rx: 3, class: 'ns w2' }, gp),
        kind: 'pad',
        last: ''
      });
      o.pool = sv('ellipse', { rx: f2((hw + 18) * 1.2), ry: f2(hl + 18), fill: 'url(#' + gradOf(o, 'pool', '#ffc57a', 0.95) + ')', opacity: 0 }, gp);
      o.contact = sv('rect', { x: -hw - 0.9, y: -hl - 0.9, width: o.W + 2.6, height: o.L + 2.6, rx: 1.4, fill: 'rgb(18,34,30)', opacity: 0.16 }, gp);
      o.shadow = sv('path', { fill: 'rgb(22,42,36)', opacity: 0 }, o.g);
      o.ring = sv(
        'rect',
        { x: -hw - pm - 1.6, y: -hl - pm - 1.6, width: o.W + 2 * pm + 3.2, height: o.L + 2 * pm + 3.2, rx: 4.4, class: 'ns w3 fs-ring', opacity: 0 },
        gp
      );
    }

    /* benches, rows and plants, by crop option */
    function buildContents(o, h) {
      const sig = JSON.stringify([h.crop, o.P.benches]);
      if (o.cropSig === sig) return;
      o.cropSig = sig;
      o.pkey = '';
      const c = o.contents;
      o.faces = o.faces.filter(f => !f.crop);
      o.lines = o.lines.filter(f => !f.crop);
      while (c.firstChild) c.removeChild(c.firstChild);
      const crop = h.crop || null /* no reading says what is planted: a house is drawn empty until the plan is joined to it */,
        W = o.W,
        hw = o.hw,
        hl = o.hl,
        r = rng(h.id + (crop || 'none')),
        glassy = o.P.shape === 'glass';
      const benches = o.P.benches === 'benches' || crop === 'plugs',
        CR = { crop: 1, g: 0.5 };
      if (benches) {
        const bw = glassy ? 4.2 : 5,
          gap = glassy ? 3.2 : 2.6,
          n = Math.max(1, Math.floor((W - 2 + gap) / (bw + gap))),
          tot = n * bw + (n - 1) * gap,
          bh = 2.7,
          z0 = glassy ? -hl + 2 : -hl + 3.5,
          z1 = glassy ? hl - 5 : hl - 3.5;
        for (let i = 0; i < n; i++) {
          const x = -tot / 2 + i * (bw + gap);
          let legs = '';
          for (let z = z0 + 0.5; z <= z1 - 0.4; z += 5)
            legs += dL([
              [x + bw - 0.3, 0, z],
              [x + bw - 0.3, bh - 0.14, z]
            ]);
          legs += dL([
            [x + 0.3, 0, z1 - 0.4],
            [x + 0.3, bh - 0.14, z1 - 0.4]
          ]);
          lineEl(o, c, legs, 'steel');
          o.lines[o.lines.length - 1].crop = 1;
          box3(o, c, x, x + bw, bh - 0.14, bh, z0, z1, MAT.bench, CR);
          if (crop) {
            const lm = leafMat(crop === 'plugs' ? '#6f9a4f' : '#5b8f45');
            const gf = sv('g', { transform: M_FLAT(bh + 0.22) }, c);
            for (let z = z0 + 0.25; z < z1 - 1.9; z += 2.05)
              for (let k = 0; k < Math.floor(bw / 1.12); k++)
                face(o, sv('rect', { x: f2(x + 0.1 + k * 1.12), y: f2(z), width: 1, height: 1.85, rx: 0.12 }, gf), lm, UP, {
                  crop: 1,
                  g: 0.4,
                  a: 0.86 + r() * 0.28
                });
          }
        }
        return;
      }
      if (!crop) return;
      const n = Math.max(2, Math.round(W / 6.5)),
        tall = crop === 'tomato' || crop === 'cucumber',
        hgt = tall ? 6.8 : 2.3,
        rw = tall ? 0.75 : 0.9,
        z0 = -hl + 3.5,
        z1 = hl - 3.5;
      const lm = leafMat(crop === 'cucumber' ? '#5b8f45' : crop === 'pepper' ? '#557f3d' : '#4c7838');
      for (let i = 0; i < n; i++) {
        const x = -hw + (W * (i + 0.5)) / n;
        if (tall) {
          lineEl(
            o,
            c,
            dL([
              [x, 8.4, z0 - 1],
              [x, 8.4, z1 + 1]
            ]),
            'back'
          );
          o.lines[o.lines.length - 1].crop = 1;
        }
        box3(o, c, x - rw, x + rw, 0.2, hgt, z0, z1, lm, CR);
        if (crop !== 'cucumber') {
          const gs = sv('g', { transform: M_SIDE(x + rw) }, c);
          for (let z = z0 + 0.8; z < z1; z += tall ? 1.9 : 1.5)
            if (r() < 0.6)
              sv(
                'circle',
                {
                  cx: f2(z + r() * 0.6),
                  cy: f2(tall ? 1.2 + r() * 2.8 : 0.7 + r() * 1.1),
                  r: tall ? 0.24 : 0.2,
                  fill: r() < 0.7 ? '#c4402c' : '#d9892b'
                },
                gs
              );
        }
      }
    }

    /* the moving parts, redrawn only when they move */
    function drawVent(o, v) {
      const q = Math.round(v * 80);
      if (q === o.ventQ) return;
      o.ventQ = q;
      v = q / 80;
      const hl = o.hl,
        peak = o.peak;
      if (o.flap) {
        const a = v * o.flap.max,
          ca = Math.cos(a),
          sa = Math.sin(a),
          pts = o.flap.pts.map(p => {
            const x = p[0],
              y = p[1] - peak;
            return [x * ca - y * sa, peak + x * sa + y * ca];
          });
        o.flap.quads.forEach((e, i) =>
          put(
            e,
            'd',
            dP([
              [pts[i][0], pts[i][1], hl - 0.1],
              [pts[i + 1][0], pts[i + 1][1], hl - 0.1],
              [pts[i + 1][0], pts[i + 1][1], -hl + 0.1],
              [pts[i][0], pts[i][1], -hl + 0.1]
            ])
          )
        );
        const e = pts[pts.length - 1];
        put(
          o.flap.rail,
          'd',
          dL([
            [e[0], e[1], hl - 0.1],
            [e[0], e[1], -hl + 0.1]
          ]) +
            dL(pts.map(p => [p[0], p[1], hl - 0.1])) +
            dL(pts.map(p => [p[0], p[1], -hl + 0.1]))
        );
      }
      if (o.lights) {
        const lt = o.lights,
          a = lt.pitch - v * lt.max,
          ex = lt.vl * Math.cos(a),
          ey = peak - lt.vl * Math.sin(a);
        for (let i = 0; i < lt.n; i++) {
          const za = hl - lt.seg * i - 0.15,
            zb = hl - lt.seg * (i + 1) + 0.15;
          put(
            lt.panes[i],
            'd',
            dP([
              [0, peak, za],
              [ex, ey, za],
              [ex, ey, zb],
              [0, peak, zb]
            ])
          );
          put(
            lt.bars[i],
            'd',
            dL([
              [0, peak, za],
              [ex, ey, za],
              [ex, ey, zb],
              [0, peak, zb]
            ])
          );
        }
      }
      if (o.roll) {
        const y = lerp(o.roll.base, o.roll.top - 0.3, v),
          pts = o.half.filter(p => p[1] > o.roll.base && p[1] < y),
          xa = xAtHeight(o.half, o.roll.base),
          xb = xAtHeight(o.half, y),
          line = [[xa, o.roll.base]].concat(pts, [[xb, y]]);
        put(
          o.roll.el,
          'd',
          v < 0.02
            ? ''
            : dP(
                line
                  .map(p => [p[0], p[1], hl - 1])
                  .concat(
                    line
                      .slice()
                      .reverse()
                      .map(p => [p[0], p[1], -hl + 1])
                  )
              )
        );
        put(
          o.roll.tube,
          'd',
          dL([
            [xb + 0.15, y, hl - 0.5],
            [xb + 0.15, y, -hl + 0.5]
          ])
        );
      }
    }
    function drawShadow(o) {
      const E = ENV;
      if (E.shA < 0.012) {
        put(o.shadow, 'opacity', '0');
        return;
      }
      const c = E.shC,
        ux = E.shU[0],
        uz = E.shU[1],
        pts = [];
      o.prof.forEach(p => {
        pts.push([p[0] + p[1] * c * ux, o.hl + p[1] * c * uz], [p[0] + p[1] * c * ux, -o.hl + p[1] * c * uz]);
      });
      const poly = clipBelow(
        hull(pts).map(p => [PX(p[0], 0, p[1]), PY(p[0], 0, p[1])]),
        -HZ
      );
      put(o.shadow, 'd', poly.length > 2 ? 'M' + poly.map(p => f2(p[0]) + ' ' + f2(p[1])).join('L') + 'Z' : '');
      put(o.shadow, 'fill', E.shCol);
      put(o.shadow, 'opacity', f2(E.shA));
    }
    /* a house's colours at this hour and in its state */
    function paintHouse(o, force) {
      const E = ENV,
        st = o.st,
        gq = Math.round(st.glow * 24) / 24,
        key = E.key + '|' + gq + '|' + st.sil + '|' + st.ring + '|' + css(o.glowC);
      if (key === o.pkey && !force) return;
      o.pkey = key;
      const glow = gq,
        sil = st.sil,
        gc = o.glowC;
      o.faces.forEach(f => {
        let c = tone(f.M, f.n, f.a, sil);
        if (f.g && glow > 0.004) c = mx(c, f.gk === 1 ? gc : [gc[0] * f.gk, gc[1] * f.gk, gc[2] * f.gk], Math.min(1, glow * f.g));
        const s = css(c);
        if (s !== f.last) {
          f.last = s;
          f.el.setAttribute(f.at, s);
        }
        if (f.fo) {
          const fo = f2(Math.min(0.92, f.fo + glow * 0.5));
          if (fo !== f.lastFo) {
            f.lastFo = fo;
            f.el.setAttribute('fill-opacity', fo);
          }
        }
      });
      /* the lines: bows seen through the covering, edges, the white frame, the ink of small things */
      const skinMid = tone(MAT.skin, null, 1, sil),
        k = {
          bow: mx(mx(mx(skinMid, LINE_D, 0.42), LINE_N, E.NIGHT * 0.75), LINE_G, glow * 0.9),
          back: mx(mx(mx(skinMid, LINE_D, 0.3), LINE_N, E.NIGHT * 0.6), LINE_G, glow * 0.55),
          edge: mx(mx(mx(skinMid, LINE_D, 0.6), LINE_N, E.NIGHT * 0.8), LINE_G, glow * 0.95),
          frame: mx(tone(MAT.frame, null, 1.5, sil), LINE_G, glow * 0.85),
          steel: mx(tone(MAT.steel, null, 1, sil), LINE_G, glow * 0.5),
          ink: mx(tone(MAT.dark, null, 0.6, sil), [30, 20, 14], glow * 0.6),
          pad: mx(tone(MAT.pad, UP, 0.55, sil), [20, 30, 34], 0.16),
          wisp: mx([255, 255, 255], [214, 224, 240], E.NIGHT)
        };
      const ks = {};
      for (const q in k) ks[q] = css(k[q]);
      o.lines.forEach(l => {
        const s = ks[l.kind];
        if (s !== l.last) {
          l.last = s;
          l.el.setAttribute('stroke', s);
        }
      });
      put(o.ol, 'stroke', css(mx([19, 36, 28], [255, 244, 226], E.NIGHT)));
      put(o.pool, 'opacity', f2(glow * 0.8 * E.NIGHT));
      if (o.gradEl && o.gradEl.pool) {
        const s = css(gc);
        Array.from(o.gradEl.pool.children).forEach(n => put(n, 'stop-color', s));
      }
      put(o.contact, 'opacity', f2(0.17 * (1 - E.NIGHT * 0.5)));
      put(o.ring, 'stroke', st.ring === 2 ? '#c8321e' : '#e09412');
      put(o.ring, 'opacity', st.ring ? '.95' : '0');
      o.heaters.forEach((ht, i) => {
        const on = st.heat[i] ? 1 : 0;
        if (ht.grille) put(ht.grille, 'fill', css(mx(tone(MAT.dark, SOUTH, 1, sil), [255, 138, 51], on * lerp(0.8, 1, E.NIGHT))));
        if (ht.tube) put(ht.tube, 'stroke', css(mx(tone(MAT.steel, null, 1, sil), [255, 132, 48], on * 0.9)));
      });
      {
        const hv = f2(lerp(0.34, 0.9, E.NIGHT));
        if (hv !== o.haloV) {
          o.haloV = hv;
          o.root.style.setProperty('--halo', hv);
        }
      }
      drawShadow(o);
    }
    function classes(o) {
      const st = o.st,
        c = o.root.classList;
      c.toggle('cool', !!st.cool);
      c.toggle('mist', !!st.mist);
      for (let i = 0; i < 3; i++) c.toggle('h' + i, !!st.heat[i]);
    }

    /* ---------- houses in their places: a strip, the house in focus in the middle ---------- */
    let order = [];
    /* FL.f is the strip's position in house indexes (0 = the first house in the middle). It follows a finger 1:1, and otherwise
     a critically damped spring carries it to FL.to, keeping the velocity it had. The strip does not wrap: past the ends it
     gives like a rubber band. */
    const FL = { f: 0, v: 0, to: 0, drag: false, lastF: null, settling: false };
    const S1 = 0.6,
      S2 = 0.46,
      OMEGA = (2 * Math.PI) / 0.62;
    function slotScale(r) {
      const q = Math.abs(r);
      return q <= 1 ? lerp(1, S1, q) : lerp(S1, S2, clamp(q - 1, 0, 1));
    }
    function slotX(r) {
      const q = Math.abs(r);
      return Math.sign(r) * (q <= 1 ? REST.d1 * q : REST.d1 + REST.d2 * (q - 1));
    }
    const band = x => {
      const k = 0.55;
      return (1 - 1 / (x * k + 1)) / k;
    };
    function clampRubber(f) {
      const n = order.length;
      if (f < 0) return -band(-f) * 0.55;
      if (f > n - 1) return n - 1 + band(f - n + 1) * 0.55;
      return f;
    }
    let entered = false;
    function sync() {
      const hs = sortedHouses();
      Object.keys(HS).forEach(k => {
        if (!K.S.houses[k]) {
          HS[k].root.remove();
          delete HS[k];
        }
      });
      hs.forEach((h, i) => {
        const sig = JSON.stringify(h.plan || null);
        let o = HS[h.id];
        if (o && o.sig !== sig) {
          o.root.remove();
          o = null;
        }
        if (!o) {
          o = HS[h.id] = buildHouse(h, i);
          o.sig = sig;
          housesB.appendChild(o.root);
          if (!entered && !RM.matches) enter(o, i);
        } else buildContents(o, h);
      });
      if (hs.length && !entered) {
        entered = true;
        if (!RM.matches) {
          host.classList.add('fs-entering');
          setTimeout(() => host.classList.remove('fs-entering'), 500 + hs.length * 130);
        }
      }
      const was = order[Math.round(FL.to)];
      order = hs.map(h => h.id);
      const want = FOCUS.id && order.includes(FOCUS.id) ? FOCUS.id : order[0];
      if (order.length && (order[Math.round(FL.to)] !== want || was !== want)) {
        const k = order.indexOf(want);
        FL.f = FL.to = k;
        FL.v = 0;
        FL.lastF = null;
      }
      if (!MODE.open && !FLY) REST = null;
      layout();
      setTime(TIME);
      need = true;
      wake();
    }
    function enter(o, i) {
      o.root.style.setProperty('--i', String(i));
      o.root.classList.add('fs-enter');
      const done = () => o.root.classList.remove('fs-enter');
      o.up.addEventListener('animationend', e => {
        if (e.animationName === 'fs-in-up' && e.target === o.up) done();
      });
      setTimeout(done, 4000 + i * 130);
    }
    function focus(id, idx, instant) {
      const k = order.indexOf(id);
      if (k < 0) return;
      FL.drag = false;
      FL.to = k;
      if (instant || RM.matches) {
        FL.f = k;
        FL.v = 0;
      }
      FL.settling = FL.f !== FL.to || Math.abs(FL.v) > 1e-4;
      need = true;
      wake();
    }
    /* the spring, in small fixed steps so that a long frame does not overshoot */
    function stepSpring(dt) {
      let t = Math.min(dt, 64) / 1000;
      while (t > 0) {
        const h = Math.min(t, 1 / 240);
        const a = OMEGA * OMEGA * (FL.to - FL.f) - 2 * OMEGA * FL.v;
        FL.v += a * h;
        FL.f += FL.v * h;
        t -= h;
      }
      if (Math.abs(FL.to - FL.f) < 5e-4 && Math.abs(FL.v) < 5e-3) {
        FL.f = FL.to;
        FL.v = 0;
        FL.settling = false;
      }
    }

    /* ---------- the layout: how large the houses stand, and where ---------- */
    const SIZE = { w: 1, h: 1 };
    let REST = null,
      OPENL = null,
      need = true;
    const ease = (() => {
      /* the planner's cubic-bezier(0.22, 0.9, 0.3, 1) */ const x1 = 0.22,
        y1 = 0.9,
        x2 = 0.3,
        y2 = 1;
      const bx = t => 3 * x1 * t * (1 - t) * (1 - t) + 3 * x2 * t * t * (1 - t) + t * t * t,
        by = t => 3 * y1 * t * (1 - t) * (1 - t) + 3 * y2 * t * t * (1 - t) + t * t * t;
      return x => {
        if (x <= 0) return 0;
        if (x >= 1) return 1;
        let lo = 0,
          hi = 1,
          t = x;
        for (let i = 0; i < 22; i++) {
          t = (lo + hi) / 2;
          if (bx(t) < x) lo = t;
          else hi = t;
        }
        return by(t);
      };
    })();
    function extents() {
      const e = { l: 1, r: 1, t: 1, b: 1, sp: 0, far: 0 };
      let any = false;
      order.forEach(id => {
        const o = HS[id];
        if (!o) return;
        any = true;
        e.l = Math.max(e.l, o.ext.l);
        e.r = Math.max(e.r, o.ext.r);
        e.t = Math.max(e.t, o.ext.t);
        e.b = Math.max(e.b, o.ext.b);
        e.sp = Math.max(e.sp, -o.spk[1]);
        e.far = Math.max(e.far, o.far);
      });
      if (!any) {
        e.l = e.r = 27;
        e.t = 18;
        e.b = 8;
        e.sp = 8;
        e.far = 8;
      }
      return e;
    }
    /* where a label stands: over the south gable, tucked under the ridge as it climbs away. In focus it carries its state
     beside it, and the pair is placed as one. Returns the label's centre and its bottom edge. */
    const LABX = 0.2,
      LABGAP = 7;
    function labelSize(id) {
      const L = id && LB[id];
      if (L && L.lab) {
        if (!L.w || L.dirty) {
          L.w = L.lab.offsetWidth;
          L.h = L.lab.offsetHeight;
          L.pw = L.st ? L.st.offsetWidth : 0;
          L.dirty = false;
        }
        if (L.w) return { w: L.w, h: L.h, pw: L.pw || 0 };
      }
      return PHONE() ? { w: 96, h: 48, pw: 84 } : { w: 118, h: 60, pw: 96 };
    }
    function labelAt(px, py, run, lw, pw, near) {
      const shift = near * (pw + 6) * 0.5,
        x = px + lw * LABX - shift,
        ridge = xx => py - clamp(xx - px, 0, run) * RIDGE;
      const y1 = ridge(x + lw / 2) - LABGAP,
        y2 = Math.min(y1, ridge(x + lw / 2 + 6 + pw) - LABGAP + 7);
      return { x, y: lerp(y1, y2, near), stem: ridge(x) };
    }
    /* the resting view: the houses in a row at one depth; the one in focus in the middle, the others smaller to the sides */
    function restLayout(w, h) {
      const phone = PHONE(),
        n = Math.max(1, order.length),
        e = extents(),
        fw = e.l + e.r,
        fh = e.t + e.b;
      const lab = labelSize(order[Math.round(clamp(FL.to, 0, n - 1))]);
      const navB = 40,
        marg = phone ? 4 : 24,
        gap = phone ? 8 : 28,
        topM = phone ? 6 : 10,
        availH = Math.max(40, h - topM - navB),
        labOver = lab.h - labelAt(0, 0, 1e4, lab.w, lab.pw, 1).y;
      /* as large as the plate's height allows, the label counted in; every other house fits beside it when it stands at an end */
      const far = n >= 3 ? S2 : S1,
        coef = 0.5 + S1 / 2 + (Math.max(0, n - 2) * (S1 + S2)) / 2 + (n >= 2 ? far / 2 : 0);
      const kH = Math.min(availH / fh, (availH - labOver) / (e.b + e.sp)),
        kW = n > 1 ? (w / 2 - marg - gap * (n - 1)) / (coef * fw) : (w - 2 * marg) / fw;
      const k = Math.max(1, Math.min(kH, Math.max(kW, kH * (phone ? 0.8 : 0.78)), ((phone ? 0.62 : 0.42) * w) / fw)),
        cw = fw * k;
      const d1min = cw * (0.5 + S1 / 2) + gap,
        d2 = cw * (S1 / 2 + S2 / 2) + gap,
        d1max = w / 2 - marg - d2 * Math.max(0, n - 2) - (cw * far) / 2;
      const d1 = n > 1 ? Math.max(d1min, Math.min(w * (phone ? 0.34 : 0.29), d1max)) : 0;
      /* up and down: the block of label, house and pad centred in the whole plate, and never lower than the dots allow */
      const top = Math.min(-e.t * k, -e.sp * k - labOver),
        bh = e.b * k - top;
      const y0 = clamp((h - bh) / 2, topM, Math.max(topM, h - navB - bh));
      return { k, d1, d2, w, h, by: y0 - top, cw };
    }
    function openLayout(id, w, h) {
      const o = HS[id];
      if (!o) return null;
      const phone = PHONE(),
        e = o.ext,
        fw = e.l + e.r,
        fh = e.t + e.b;
      const k = Math.min((w * (phone ? 0.96 : 0.88)) / fw, (h * (phone ? 0.8 : 0.7)) / fh, 26),
        bh = fh * k,
        top = clamp((h - bh) * 0.5, 8, Math.max(8, h - bh - 28));
      return { k, x: 0, y: top + e.t * k - h / 2 };
    }
    let MODE = { open: null },
      FLY = null,
      PIC = null,
      OPENK = 0,
      LASTOPEN = null,
      CUT = true;
    function setKb(o, kb) {
      kb = Math.round(kb * 1000) / 1000;
      if (o.kb === kb) return;
      o.kb = kb;
      const fit = (s, b) => {
        const l = Math.floor(b.x0 * kb),
          t = Math.floor(b.y0 * kb),
          w = Math.ceil(b.x1 * kb) - l + 1,
          h = Math.ceil(b.y1 * kb) - t + 1;
        s.style.left = l + 'px';
        s.style.top = t + 'px';
        s.style.width = w + 'px';
        s.style.height = h + 'px';
        s.setAttribute('viewBox', [l / kb, t / kb, w / kb, h / kb].map(v => v.toFixed(4)).join(' '));
      };
      fit(o.g, o.gbox);
      [o.in, o.skin, o.frame, o.vent, o.fx, o.line].forEach(s => fit(s, o.box));
      o.dyn.forEach(d => {
        const st = d.el.style;
        st.left = ((d.x - d.w / 2) * kb).toFixed(2) + 'px';
        st.top = ((d.y - d.h / 2) * kb).toFixed(2) + 'px';
        st.width = (d.w * kb).toFixed(2) + 'px';
        st.height = (d.h * kb).toFixed(2) + 'px';
      });
      o.fanw.forEach(f => {
        const A = f.A;
        f.el.style.transform = 'matrix(' + [A[0], A[1], A[2], A[3], A[4] * kb, A[5] * kb].map(v => v.toFixed(4)).join(',') + ')';
      });
      const r = o.root.style;
      r.setProperty('--w1', clamp(0.105 * kb, 0.75, 1.7).toFixed(2) + 'px');
      r.setProperty('--w2', clamp(0.16 * kb, 1, 2.4).toFixed(2) + 'px');
      r.setProperty('--w3', clamp(0.24 * kb, 1.3, 3.4).toFixed(2) + 'px');
    }
    function layout() {
      if (MODE.open || FLY) return;
      const r = slot.getBoundingClientRect();
      if (!r.width || !r.height) return;
      SIZE.w = Math.round(r.width);
      SIZE.h = Math.round(r.height);
      REST = restLayout(SIZE.w, SIZE.h);
      FL.lastF = null;
      const e = extents();
      HZ = e.far + 1.4;
      order.forEach(id => {
        const o = HS[id];
        if (o) {
          setKb(o, REST.k);
          drawShadow(o);
        }
      });
      backdrop();
      need = true;
      wake();
    }
    /* the trees, stars and clouds are drawn for the plate's width, once */
    const BD = { w: 0, hy: -1, starsW: 0, skyH: 0, par: 150 };
    function blobs(w, h, seed, step, tall) {
      const r = rng(seed);
      let d = 'M0 ' + h + 'V' + f2(h * 0.62) + 'H' + w + 'V' + h + 'Z';
      for (let x = -30; x < w + 30; x += step * (0.5 + r() * 0.9)) {
        const pine = r() < 0.1,
          ry = h * (pine ? 0.34 + r() * 0.12 : 0.2 + r() * 0.2) * tall,
          rx = pine ? ry * 0.42 : ry * (1.05 + r() * 0.75),
          cy = pine ? h - ry * 1.05 : h * (0.36 + r() * 0.3) + ry * 0.2;
        d += 'M' + f2(x - rx) + ' ' + f2(cy) + 'a' + f2(rx) + ' ' + f2(ry) + ' 0 1 1 ' + f2(rx * 2) + ' 0V' + h + 'h' + f2(-rx * 2) + 'Z';
      }
      return d;
    }
    function backdrop() {
      const w = SIZE.w;
      if (!REST) return;
      const maxW = Math.max(w, REST.w) + 2 * BD.par;
      if (maxW > BD.w + 1 || BD.k !== Math.round(REST.k * 4)) {
        BD.w = maxW;
        BD.k = Math.round(REST.k * 4);
        const h2 = clamp(REST.k * 5.6, 18, 50),
          h1 = clamp(REST.k * 2.6, 9, 22);
        [
          [tr2S, tr2P, h2, 'far', 24, 1],
          [tr1S, tr1P, h1, 'near', 15, 0.85]
        ].forEach(t => {
          t[0].setAttribute('width', maxW);
          t[0].setAttribute('height', Math.ceil(t[2]));
          t[0].setAttribute('viewBox', '0 0 ' + maxW + ' ' + Math.ceil(t[2]));
          t[0].style.left = -BD.par + 'px';
          t[1].setAttribute('d', blobs(maxW, Math.ceil(t[2]), t[3], t[4] * clamp(REST.k / 8, 0.6, 1.5), t[5]));
        });
        BD.treeKey = '';
      }
      placeBackdrop(true);
      if (!MODE.open && !FLY) clouds(SIZE.w + 40, BD.hy);
    }
    function stars(w, hy) {
      if (w <= BD.starsW && hy <= BD.skyH) return;
      BD.starsW = Math.max(w, BD.starsW);
      BD.skyH = Math.max(hy, BD.skyH);
      const W2 = BD.starsW,
        H2 = BD.skyH,
        r = rng('stars'),
        n = Math.round(clamp((W2 * H2) / 1500, 60, 900)),
        d = ['', '', ''];
      while (starsS.firstChild) starsS.removeChild(starsS.firstChild);
      while (twB.firstChild) twB.removeChild(twB.firstChild);
      starsS.setAttribute('width', W2);
      starsS.setAttribute('height', H2);
      starsS.setAttribute('viewBox', '0 0 ' + W2 + ' ' + H2);
      for (let i = 0; i < n; i++) {
        const x = r() * W2,
          y = Math.pow(r(), 1.25) * H2,
          q = r();
        d[q < 0.68 ? 0 : q < 0.93 ? 1 : 2] += 'M' + x.toFixed(1) + ' ' + y.toFixed(1) + 'h.01';
      }
      [
        [1.05, 0.7],
        [1.6, 0.85],
        [2.3, 1]
      ].forEach((s, i) =>
        sv(
          'path',
          { d: d[i], stroke: i === 2 ? '#fffdf2' : '#eaf0ff', 'stroke-width': s[0], 'stroke-linecap': 'round', 'stroke-opacity': s[1], fill: 'none' },
          starsS
        )
      );
      const nt = Math.round(clamp(W2 / 150, 5, 16));
      for (let i = 0; i < nt; i++) {
        const t = twB.appendChild(el('i'));
        t.style.left = (r() * W2).toFixed(0) + 'px';
        t.style.top = (r() * H2 * 0.8).toFixed(0) + 'px';
        t.style.animationDuration = (3.5 + r() * 5).toFixed(1) + 's';
        t.style.animationDelay = (-r() * 6).toFixed(1) + 's';
      }
      BD.skyKey = '';
      if (ENV.moon) paintBackdrop();
    }
    /* clouds, soft and natural: one field of noise, made once, thinner towards the horizon as a real cloud base looks from
     below. Cut at a high level it gives a few small clouds, lower down more of the same clouds grown together, and at the
     bottom a whole mottled deck; so the sky fills in as the forecast's cover rises, and clears the same way. Each level is a
     small canvas (lit cloud over its shaded base) that is only re-tinted when the hour's colours change, and drifts as a layer. */
    const CL = { TW: 1680, w: 840, h: 96, n: null, tex: null, cv: null, key: [], copies: 0, H: 0, ms: 0 };
    /* the field is worked out once, in idle time, the first time any cloud is called for: a clear sky never pays for it */
    function cloudNoise() {
      if (CL.n) return;
      const t0 = performance.now(),
        w = CL.w,
        h = CL.h,
        D = (CL.D = 3),
        r = rng('cloudfield'),
        n = new Float32Array(w * (h + D));
      for (let o = 0, a = 0.5; o < 5; o++, a *= 0.5) {
        const nx = 6 << o,
          ny = Math.round(nx * 0.6) + 2,
          g = new Float32Array(nx * ny);
        for (let i = 0; i < g.length; i++) g[i] = r();
        const i0 = new Uint16Array(w),
          i1 = new Uint16Array(w),
          ux = new Float32Array(w);
        for (let x = 0; x < w; x++) {
          const fx = (x / w) * nx,
            ix = Math.floor(fx),
            t = fx - ix;
          i0[x] = ix % nx;
          i1[x] = (ix + 1) % nx;
          ux[x] = t * t * (3 - 2 * t);
        }
        for (let y = 0; y < h + D; y++) {
          const yy = Math.max(0, (y - D) / h),
            fy = (-Math.log(1 - 0.8 * yy) / 1.61) * (ny - 1.001),
            iy = Math.floor(fy),
            t = fy - iy,
            uy = t * t * (3 - 2 * t),
            r0 = iy * nx,
            r1 = r0 + nx,
            row = y * w;
          for (let x = 0; x < w; x++) {
            const u = ux[x],
              p = g[r0 + i0[x]],
              q = g[r1 + i0[x]];
            n[row + x] += a * ((p + (g[r0 + i1[x]] - p) * u) * (1 - uy) + (q + (g[r1 + i1[x]] - q) * u) * uy);
          }
        }
      }
      for (let y = 0; y < h + D; y++) {
        const add = 0.5 + (Math.max(0, (y - D) / h) - 0.45) * 0.14,
          row = y * w;
        for (let x = 0; x < w; x++) {
          const v = (n[row + x] / 0.96875 - 0.5) * 2.1 + add;
          n[row + x] = v < 0 ? 0 : v > 1 ? 1 : v;
        }
      }
      CL.n = n;
      CL.tex = [];
      CL.t1 = document.createElement('canvas');
      CL.t2 = document.createElement('canvas');
      CL.t1.width = CL.t2.width = w;
      CL.t1.height = CL.t2.height = h;
      CL.ms = performance.now() - t0;
    }
    /* one level's two pictures, made when that level is first shown: the lit cloud, and the same shape a little lower for its base */
    function cloudTex(i) {
      if (CL.tex[i]) return CL.tex[i];
      const t0 = performance.now(),
        w = CL.w,
        h = CL.h,
        D = CL.D,
        n = CL.n,
        T = [0.66, 0.56, 0.47][i],
        deck = i === 3;
      const mk = () => {
          const c = document.createElement('canvas');
          c.width = w;
          c.height = h;
          const g = c.getContext('2d'),
            im = g.createImageData(w, h);
          im.data.fill(255);
          return { c, g, im, d: im.data };
        },
        L = mk(),
        S = mk(),
        ss = t => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
      for (let y = 0; y < h; y++) {
        const yy = y / h,
          ra = (y + D) * w,
          rb = y * w,
          k0 = y * w * 4 + 3,
          f = 1 - ss((yy - 0.84) / 0.16),
          fl = 0.62 * (1 - ss((yy - 0.7) / 0.3)),
          fd = 1 - ss((yy - 0.3) / 0.65);
        for (let x = 0; x < w; x++) {
          const a = n[ra + x],
            k = k0 + x * 4;
          if (deck) {
            L.d[k] = 255 * ss((a - 0.48) / 0.34) * fl;
            S.d[k] = 255 * (0.5 + 0.5 * (1 - a)) * fd;
          } else {
            L.d[k] = 255 * ss((a - T) / 0.075) * f;
            S.d[k] = 255 * ss((n[rb + x] - T) / 0.075) * f;
          }
        }
      }
      L.g.putImageData(L.im, 0, 0);
      S.g.putImageData(S.im, 0, 0);
      CL.ms += performance.now() - t0;
      return (CL.tex[i] = { lt: L.c, sh: S.c });
    }
    function clouds(wpx, hy) {
      const copies = Math.ceil(wpx / CL.TW) + 1;
      if (CL.copies === copies && CL.H && hy > CL.H * 0.8 && hy < CL.H * 1.35) return;
      CL.copies = copies;
      CL.H = Math.round(hy);
      if (!CL.cv)
        CL.cv = [0, 1, 2, 3].map(() => {
          const c = cloudB.appendChild(document.createElement('canvas'));
          c.style.display = 'none';
          return c;
        });
      CL.cv.forEach(c => {
        c.width = CL.w * copies;
        c.height = CL.h;
        c.style.width = CL.TW * copies + 'px';
        c.style.height = CL.H + 'px';
      });
      CL.key = [];
      BD.skyKey = '';
      if (ENV.moon) paintBackdrop();
    }
    function tintCloud(i, lit, shd) {
      const key = lit + shd;
      if (CL.key[i] === key) return;
      CL.key[i] = key;
      const t = cloudTex(i),
        a = CL.t1.getContext('2d'),
        b = CL.t2.getContext('2d'),
        W = CL.w,
        H = CL.h;
      [
        [a, t.sh, shd],
        [b, t.lt, lit]
      ].forEach(q => {
        const g = q[0];
        g.globalCompositeOperation = 'copy';
        g.drawImage(q[1], 0, 0);
        g.globalCompositeOperation = 'source-in';
        g.fillStyle = q[2];
        g.fillRect(0, 0, W, H);
      });
      a.globalCompositeOperation = 'source-over';
      a.drawImage(CL.t2, 0, 0);
      const g = CL.cv[i].getContext('2d');
      g.clearRect(0, 0, W * CL.copies, H);
      for (let c = 0; c < CL.copies; c++) g.drawImage(CL.t1, c * W, 0);
    }
    /* the glints of frost on the grass, placed once */
    (function () {
      const r = rng('glints');
      for (let i = 0; i < 18; i++) {
        const g = glints.appendChild(el('i'));
        g.style.left = (4 + r() * 92).toFixed(1) + '%';
        g.style.top = (12 + r() * 80).toFixed(1) + '%';
        g.style.animationDuration = (1.8 + r() * 2.4).toFixed(1) + 's';
        g.style.animationDelay = (-r() * 4).toFixed(1) + 's';
      }
    })();
    const tile = (w, h, body) =>
      'url("data:image/svg+xml,' +
      encodeURIComponent("<svg xmlns='http://www.w3.org/2000/svg' width='" + w + "' height='" + h + "'>" + body + '</svg>') +
      '")';
    function precipTiles(kind, night) {
      const key = kind + (night ? 'n' : 'd');
      if (BD.preKey === key) return;
      BD.preKey = key;
      const r = rng('pre' + kind),
        T = 320,
        out = ['', '', ''];
      if (kind === 'rain') {
        const c = night ? 'rgb(204,218,238)' : 'rgb(72,102,128)';
        [
          [30, 15, 0.8, 0.2],
          [16, 24, 1, 0.32]
        ].forEach((d, q) => {
          for (let i = 0; i < d[0]; i++) {
            const x = (r() * T).toFixed(1),
              y = r() * (T - d[1]);
            out[q] +=
              "<line x1='" +
              x +
              "' y1='" +
              y.toFixed(1) +
              "' x2='" +
              x +
              "' y2='" +
              (y + d[1]).toFixed(1) +
              "' stroke='" +
              c +
              "' stroke-opacity='" +
              (d[3] * (0.7 + r() * 0.6)).toFixed(2) +
              "' stroke-width='" +
              d[2] +
              "' stroke-linecap='round'/>";
          }
        });
      } else {
        const g =
          "<defs><radialGradient id='g'><stop offset='0' stop-color='#fff'/><stop offset='.45' stop-color='#fff' stop-opacity='.75'/><stop offset='1' stop-color='#fff' stop-opacity='0'/></radialGradient></defs>";
        [
          [70, 0.8, 1.3, 0.5],
          [34, 1.3, 2.1, 0.68],
          [10, 2.2, 3.2, 0.7]
        ].forEach((d, q) => {
          out[q] = g;
          for (let i = 0; i < d[0]; i++) {
            const rr = d[1] + r() * (d[2] - d[1]);
            out[q] +=
              "<circle cx='" +
              (rr + r() * (T - 2 * rr)).toFixed(1) +
              "' cy='" +
              (rr + r() * (T - 2 * rr)).toFixed(1) +
              "' r='" +
              rr.toFixed(2) +
              "' fill='url(#g)' opacity='" +
              (d[3] * (0.6 + r() * 0.4) * (night ? 0.9 : 1)).toFixed(2) +
              "'/>";
          }
        });
      }
      for (let q = 0; q < 3; q++) pre.children[q].firstChild.style.backgroundImage = out[q] ? tile(T, T, out[q]) : 'none';
    }
    /* where the horizon, the trees, the sun and the moon stand in the plate as it is now */
    function horizonY() {
      const cy = SIZE.h / 2,
        e = OPENK,
        rest = cy + REST.by - REST.h / 2 - HZ * REST.k;
      return e > 0 && OPENL ? lerp(rest, cy + OPENL.y - HZ * OPENL.k, e) : rest;
    }
    function placeBackdrop(force) {
      if (!REST) return;
      const w = SIZE.w,
        h = SIZE.h,
        hy = Math.round(clamp(horizonY(), 12, h - 8));
      if (hy !== BD.hy || force) {
        BD.hy = hy;
        skyB.style.height = hy + 'px';
        fieldB.style.top = hy + 'px';
        glints.style.top = hy + 'px';
        stars(w + 40, hy + 30);
      }
      const n = Math.max(1, order.length),
        off = (FL.f - (n - 1) / 2) * (REST.d1 || 0),
        par = BD.par - 4;
      tr2.style.transform = 'translate3d(' + clamp(-off * 0.1, -par, par).toFixed(1) + 'px,' + hy + 'px,0)';
      tr1.style.transform = 'translate3d(' + clamp(-off * 0.2, -par, par).toFixed(1) + 'px,' + hy + 'px,0)';
      /* the sky is narrow and the view looks north-west, so the sun and the moon are shown where they would read:
       east on the right, west on the left, higher in the band of sky the higher they stand */
      const E = ENV,
        at = (az, alt) => {
          const xf = clamp(1 - (az - 70) / 220, 0.05, 0.95),
            top = Math.min(hy - 26, 26);
          return [xf * w, alt < 0 ? hy + 4 - alt * 2.2 : lerp(hy - 2, top, Math.pow(clamp(alt / 42, 0, 1), 0.85))];
        };
      if (E.moon) {
        const s = at(E.az, Math.max(-12, E.alt)),
          m = at(E.moon.az, Math.max(-12, E.moon.alt));
        sunB.style.transform = 'translate3d(' + s[0].toFixed(1) + 'px,' + s[1].toFixed(1) + 'px,0)';
        moonB.style.transform = 'translate3d(' + m[0].toFixed(1) + 'px,' + m[1].toFixed(1) + 'px,0)';
      }
    }
    /* the colours of the sky, the field and the trees at this hour */
    const FIELD_N = H3('#6fae4e'),
      FIELD_F = H3('#a2cf7c'),
      FROSTC = H3('#d6ebe4'),
      TREE_F = H3('#6ea486'),
      TREE_N = H3('#3f8554');
    function paintBackdrop() {
      const E = ENV;
      if (BD.skyKey === E.key) return;
      BD.skyKey = E.key;
      const k = skyAt(E.alt),
        dull = E.dull;
      /* under cloud the sky itself changes: slate above and pearl at the horizon by day, a muted mauve at dusk, near black at night */
      const dayK = sstep(-6, 8, E.alt),
        twK = sstep(-8, -1, E.alt) * (1 - sstep(3, 12, E.alt));
      const ovTop = mx(mx(H3('#0b1222'), H3('#7f93ac'), dayK), H3('#4a5070'), twK * 0.45),
        ovHor = mx(mx(H3('#1a2436'), H3('#e2e9ee'), dayK), H3('#b99aa2'), twK * 0.5);
      if (dull) {
        k.top = mx(k.top, ovTop, 0.94 * dull);
        k.hor = mx(k.hor, ovHor, 0.94 * dull);
      }
      skyB.style.background = 'linear-gradient(' + css(k.top) + ',' + css(mx(k.top, k.hor, 0.55)) + ' 58%,' + css(k.hor) + ')';
      stage.style.backgroundColor = css(k.hor);
      const fr = E.frost * lerp(0.62, 0.14, E.NIGHT),
        day = 1 - E.NIGHT,
        li = lerp(0.82, 1, E.sunI);
      const grade = (c, nt) => {
        let q = [c[0] * li, c[1] * li, c[2] * li];
        if (dull) {
          const av = (q[0] + q[1] + q[2]) / 3;
          q = mx(q, [av, av * 1.04, av], dull * 0.16);
        }
        if (E.gold > 0.01) q = mx(q, tint(q, GOLD), E.gold * 0.3);
        q = mx(q, FROSTC, fr);
        return mx(q, nt, E.NIGHT);
      };
      fieldB.style.background =
        'linear-gradient(' + css(mx(grade(FIELD_F, H3('#1d3550')), k.hor, 0.1 * day)) + ',' + css(grade(FIELD_N, H3('#12263a'))) + ' 70%)';
      /* far trees take a little of the sky's haze by day; against a low sun they stand darker */
      const hz = (0.22 * day + 0.06) * (1 - 0.7 * E.gold),
        dk = [48, 70, 96],
        tf = css(mx(mx(grade(TREE_F, H3('#13244a')), dk, E.gold * 0.3 * day), k.hor, hz)),
        tn = css(mx(mx(grade(TREE_N, H3('#0c1a36')), dk, E.gold * 0.36 * day), k.hor, hz * 0.3));
      if (tf + tn !== BD.treeKey) {
        BD.treeKey = tf + tn;
        tr2P.setAttribute('fill', tf);
        tr1P.setAttribute('fill', tn);
      }
      starsS.style.opacity = twB.style.opacity = f2(0.9 * sstep(-6, -14, E.alt) * (1 - dull));
      /* the sun: a disc and its halo, warmer the lower it stands */
      const warm = sstep(0, 22, E.alt),
        sc = mx(H3('#ff9a4a'), H3('#fff2c2'), warm),
        up = sstep(-5, 1, E.alt) * (1 - 0.85 * dull);
      sunB.style.opacity = f2(up);
      sunDisc.style.opacity = f2(1 - sstep(0.3, 0.8, dull));
      sunDisc.style.background = css(mx(sc, [255, 255, 255], 0.35));
      sunHalo.style.background =
        'radial-gradient(closest-side, rgb(' +
        sc.map(Math.round).join(' ') +
        ' / ' +
        f2(lerp(0.6, 0.42, warm)) +
        '), rgb(' +
        sc.map(Math.round).join(' ') +
        ' / ' +
        f2(lerp(0.22, 0.12, warm)) +
        ') 38%, rgb(' +
        sc.map(Math.round).join(' ') +
        ' / 0) 100%)';
      /* the moon and its phase: waxing lit on the right */
      const m = E.moon,
        ph = ((m.E % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI),
        wax = ph < Math.PI,
        gib = Math.cos(ph) < 0,
        rx = Math.max(0.05, Math.abs(Math.cos(ph)) * 10);
      moonLit.setAttribute(
        'd',
        'M0 -10A10 10 0 0 ' + (wax ? 1 : 0) + ' 0 10A' + f2(rx) + ' 10 0 0 ' + (wax ? (gib ? 1 : 0) : gib ? 0 : 1) + ' 0 -10Z'
      );
      moonDark.setAttribute('opacity', f2(E.NIGHT));
      moonB.style.opacity = f2(
        sstep(0.04, 0.12, (1 - Math.cos(m.E)) / 2) * sstep(-1, 3, m.alt) * (1 - sstep(-4, 6, E.alt) * 0.75) * (1 - 0.85 * dull)
      );
      /* clouds by the forecast's sky cover; rain or snow; wind in the trees; frost glinting at first light */
      if (CL.cv) {
        const cv = E.cover,
          u = [sstep(6, 20, cv), sstep(28, 44, cv), sstep(52, 68, cv), sstep(76, 94, cv)],
          op = [
            u[1] > 0.999 ? 0 : u[0],
            u[2] > 0.999 ? 0 : u[1],
            u[2] * (1 - 0.45 * u[3]),
            u[3]
          ]; /* under a full deck the brighter breaks are quieter */
        const lit = mx(mx(mx([255, 255, 255], H3('#e4eaef'), dull * 0.7), tint([255, 255, 255], GOLD), E.gold * 0.75), H3('#34466f'), E.NIGHT * 0.9),
          shd = mx(lit, mx(k.top, [58, 78, 118], 0.45), 0.42 + 0.1 * dull);
        const dLt = css(mx(k.hor, [255, 255, 255], 0.25 * dayK)),
          dDk = css(mx(k.top, [44, 56, 78], 0.36));
        if (!CL.n && op.some(o => o >= 0.004)) {
          if (!CL.pending) {
            CL.pending = true;
            const go = () => {
              cloudNoise();
              CL.pending = false;
              BD.skyKey = '';
              paintBackdrop();
            };
            if (window.requestIdleCallback) requestIdleCallback(go, { timeout: 500 });
            else setTimeout(go, 30);
          }
        } else
          op.forEach((o, i) => {
            const c = CL.cv[i],
              d = o < 0.004 ? 'none' : '';
            if (c.style.display !== d) c.style.display = d;
            if (o >= 0.004) {
              const os = f2(o);
              if (c.style.opacity !== os) c.style.opacity = os;
              if (i < 3) tintCloud(i, css(lit), css(shd));
              else tintCloud(3, dLt, dDk);
            }
          });
      }
      stage.classList.toggle('windy', !!E.windy);
      if (E.wet) precipTiles(E.wet, E.NIGHT > 0.5);
      pre.className = 'fs-pre' + (E.wet ? ' on ' + E.wet : '');
      glints.style.opacity = f2(sstep(0.5, 0.9, E.frost) * sstep(-3, 1, E.alt) * (1 - sstep(10, 18, E.alt)) * (1 - dull));
    }

    /* the scene plate flying between its slot and the opened house's picture */
    function rectOf(n) {
      const r = n.getBoundingClientRect();
      return { l: r.left, t: r.top, w: r.width, h: r.height };
    }
    function setRect(r) {
      host.style.left = r.l.toFixed(1) + 'px';
      host.style.top = r.t.toFixed(1) + 'px';
      host.style.width = r.w.toFixed(1) + 'px';
      host.style.height = r.h.toFixed(1) + 'px';
    }
    function setSize(w, h) {
      w = Math.max(1, Math.round(w));
      h = Math.max(1, Math.round(h));
      if (w === SIZE.w && h === SIZE.h) return false;
      SIZE.w = w;
      SIZE.h = h;
      return true;
    }
    function open(id, pic, switching) {
      if (!REST) layout();
      const prev = MODE.open;
      MODE.open = id;
      LASTOPEN = id;
      hover(null);
      const from = rectOf(host),
        to = rectOf(pic);
      host.classList.add('open');
      host.classList.remove('flying');
      OPENL = openLayout(id, to.w, to.h);
      if (prev && prev !== id && HS[prev]) {
        HS[prev].root.classList.remove('cut');
        setKb(HS[prev], REST.k);
      }
      const o = HS[id];
      if (o && OPENL) {
        setKb(o, Math.max(REST.k, OPENL.k));
        o.root.classList.toggle('cut', CUT);
      }
      if (switching || RM.matches) {
        FLY = null;
        setRect(to);
        setSize(to.w, to.h);
        OPENK = 1;
      } else {
        FLY = { from, to: () => rectOf(pic), t0: performance.now(), d: 700, end: null };
        setRect(from);
      }
      PIC = pic;
      need = true;
      wake();
    }
    function close(instant) {
      if (!MODE.open) return;
      const id = MODE.open;
      MODE.open = null;
      const pic = PIC;
      PIC = null;
      const from = pic ? rectOf(pic) : rectOf(host),
        o = HS[id];
      if (o) o.root.classList.remove('cut');
      const done = () => {
        host.classList.remove('open', 'flying');
        host.style.left = host.style.top = host.style.width = host.style.height = '';
        FLY = null;
        OPENK = 0;
        OPENL = null;
        layout();
        need = true;
        wake();
      };
      if (instant || RM.matches) {
        done();
        return;
      }
      host.classList.remove('open');
      host.classList.add('flying');
      FLY = { from, to: () => rectOf(slot), t0: performance.now(), d: 640, end: done };
      need = true;
      wake();
    }

    /* ---------- the scene at a time ---------- */
    function setTime(ms) {
      TIME = ms;
      readHour(ms);
      const E = ENV;
      order.forEach(id => {
        const o = HS[id],
          h = K.S.houses[id];
        if (!o || !h) return;
        const v = valuesAt(h, ms) || {},
          hs = H.state(h, Date.now()),
          silent = hs.level === 'silent',
          st = o.st;
        o.glowC = mx(glowColor(v.temp), WARMGLOW, 0.6); /* the lit house stays a warm lamp at a low setpoint */
        st.glow = silent ? 0 : sstep(0.06, 0.6, E.NIGHT) * (0.92 + 0.08 * clamp(((v.temp == null ? 45 : v.temp) - 35) / 30, 0, 1));
        st.heat = o.heaters.map(ht => (!silent && !!v.heat && (ht.role !== 'backup' || (v.temp != null && v.temp < 34)) ? 1 : 0));
        st.ventT = silent ? 0 : clamp((v.vent || 0) / 100, 0, 1);
        st.cool = !silent && v.cool ? 1 : 0;
        st.sil = silent ? 1 : 0;
        st.ring = hs.level === 'alert' ? 2 : hs.level === 'watch' ? 1 : 0;
        st.mist = !silent && hasHum(h) && v.rh != null && v.rh > DAMP ? 1 : 0;
        if (st.vent !== st.ventT) {
          if (RM.matches || o.ventQ < 0) st.vent = st.ventT;
          else venting = true;
        }
        drawVent(o, st.vent);
        classes(o);
        paintHouse(o);
      });
      paintBackdrop();
      placeBackdrop();
      need = true;
    }
    let venting = false;
    function stepVents(dt) {
      let busy = false;
      const k = 1 - Math.exp(-dt / 170);
      order.forEach(id => {
        const o = HS[id];
        if (!o) return;
        const st = o.st;
        if (Math.abs(st.ventT - st.vent) > 0.004) {
          st.vent += (st.ventT - st.vent) * k;
          busy = true;
        } else st.vent = st.ventT;
        drawVent(o, st.vent);
      });
      venting = busy;
      return busy;
    }

    /* ---------- placing: one transform a house, one a label ---------- */
    function place(moving) {
      if (!REST) return;
      const w = SIZE.w,
        h = SIZE.h,
        cx = w / 2,
        cy = h / 2,
        e = OPENK,
        openId = MODE.open || (FLY ? LASTOPEN : null),
        oi = order.indexOf(openId);
      order.forEach((id, i) => {
        const o = HS[id];
        if (!o) return;
        const r = i - FL.f;
        let x = slotX(r),
          y = REST.by - REST.h / 2,
          k = REST.k * slotScale(r),
          op = 1;
        if (e > 0 && OPENL) {
          if (id === openId) {
            x = lerp(x, OPENL.x, e);
            y = lerp(y, OPENL.y, e);
            k = k * Math.pow(OPENL.k / k, e);
          } else {
            const dir = Math.sign(x) || Math.sign(i - oi) || 1;
            x = x * lerp(1, OPENL.k / REST.k, e) + dir * e * w * 0.3;
            y = lerp(y, OPENL.y, e);
            k *= lerp(1, OPENL.k / REST.k, e);
            op = 1 - sstep(0, 0.5, e);
          }
        }
        o.sx = cx + x;
        o.sy = cy + y;
        o.sk = k;
        o.rel = r;
        const tx = moving ? o.sx.toFixed(2) : Math.round(o.sx),
          ty = moving ? o.sy.toFixed(2) : Math.round(o.sy),
          sc = k / o.kb;
        const t = 'translate3d(' + tx + 'px,' + ty + 'px,0)' + (Math.abs(sc - 1) > 1e-4 ? ' scale(' + sc.toFixed(4) + ')' : '');
        if (t !== o.lastT) {
          o.lastT = t;
          o.root.style.transform = t;
        }
        const ops = op >= 0.999 ? '' : op.toFixed(3);
        if (ops !== o.lastO) {
          o.lastO = ops;
          o.root.style.opacity = ops;
          o.root.style.visibility = op < 0.004 ? 'hidden' : '';
        }
        const z = String(20 - Math.round(Math.abs(r) * 4));
        if (z !== o.lastZ) {
          o.lastZ = z;
          o.root.style.zIndex = z;
        }
      });
      placeBackdrop();
      placeLabels();
    }
    /* labels move with their houses by transform alone: their size is measured once, when their text changes */
    function placeLabels() {
      const w = SIZE.w,
        h = SIZE.h;
      order.forEach(id => {
        const o = HS[id],
          L = LB[id];
        if (!o || !L || o.sk == null) return;
        const lab = L.lab;
        if (!L.w || L.dirty) {
          L.w = lab.offsetWidth;
          L.h = lab.offsetHeight;
          L.pw = L.st ? L.st.offsetWidth : 0;
          L.dirty = false;
        }
        const near = MODE.open ? (id === MODE.open ? 1 : 0) : clamp(1 - Math.abs(o.rel || 0), 0, 1),
          sc = lerp(0.82, 1, near),
          lw = L.w * sc,
          lh = L.h * sc;
        let show = !(MODE.open || FLY) || id === (MODE.open || LASTOPEN);
        /* over the south gable, its right end just clear of the ridge as it climbs away */
        const px = o.sx + o.spk[0] * o.sk,
          at = labelAt(px, o.sy + o.spk[1] * o.sk, o.L * sP * o.sk, lw, (L.pw || 0) * sc, near),
          x = at.x;
        if (x < px) {
          const dx = (px - x) / o.sk;
          at.stem += ((o.peak - heightAt(o.half, Math.min(o.hw, dx / cP))) * cT - (dx / cP) * sP * sT) * o.sk;
        }
        let y = at.y;
        if (y - lh < 5) y = lh + 5;
        const stem = clamp((at.stem - y) / sc, 4, 160);
        if (x - lw / 2 < 2 || x + lw / 2 > w - 2 || y > h - 30) show = false;
        if (L.shown !== show) {
          L.shown = show;
          lab.classList.toggle('off', !show);
        }
        const hl = HOVER === id && !MODE.open && near < 0.5;
        if (L.hl !== hl) {
          L.hl = hl;
          lab.classList.toggle('hl', hl);
        }
        if (show) {
          lab.style.transform = 'translate(' + (x - L.w / 2).toFixed(1) + 'px,' + (y - L.h).toFixed(1) + 'px) scale(' + sc.toFixed(3) + ')';
          L.st.style.opacity = near < 0.02 ? '0' : near.toFixed(2);
          const sq = Math.round(stem / 2) * 2;
          if (L.stem !== sq) {
            L.stem = sq;
            lab.style.setProperty('--stem', sq + 'px');
          }
        }
        const f = near > 0.5;
        if (L.f !== f) {
          L.f = f;
          lab.setAttribute('aria-current', String(f));
        }
      });
    }

    /* ---------- pressing, hovering, swiping ---------- */
    let HOVER = null;
    const pick = e => {
      const t = e.target && e.target.closest ? e.target.closest('.fs-h') : null;
      return t ? t.dataset.id : null;
    };
    function hover(id, from) {
      if (id === HOVER) return;
      if (HOVER && MN[HOVER]) MN[HOVER].card.classList.remove('hl');
      if (HOVER && HS[HOVER]) HS[HOVER].root.classList.remove('hov');
      HOVER = id;
      if (id && HS[id] && !MODE.open) HS[id].root.classList.add('hov');
      if (id && MN[id] && from !== 'dom') MN[id].card.classList.add('hl');
      host.classList.toggle('hovering', !!id && !MODE.open);
      placeLabels();
    }
    let down = null;
    stage.addEventListener('pointerdown', e => {
      if (e.button > 0) return;
      down = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId, moved: false, swipe: false, f0: FL.f, hist: [], pick: pick(e) };
    });
    stage.addEventListener('pointermove', e => {
      if (down) {
        const dx = e.clientX - down.x,
          dy = e.clientY - down.y;
        if (Math.hypot(dx, dy) > 6) down.moved = true;
        if (MODE.open) return;
        if (!down.swipe && Math.abs(dx) > 6 && Math.abs(dx) > Math.abs(dy) * 1.2 && order.length > 1 && REST) {
          /* take hold of the strip where it is, even while it is still settling */
          down.swipe = true;
          down.x = e.clientX;
          down.f0 = FL.f;
          try {
            stage.setPointerCapture(e.pointerId);
          } catch (x) {}
          FL.drag = true;
          FL.v = 0;
          FL.settling = false;
          host.classList.add('swiping');
          hover(null);
        }
        if (down.swipe) {
          FL.f = clampRubber(down.f0 - (e.clientX - down.x) / REST.d1);
          need = true;
          wake();
          const now = performance.now();
          down.hist.push([FL.f, now]);
          while (down.hist.length > 2 && now - down.hist[0][1] > 100) down.hist.shift();
        }
        return;
      }
      if (e.pointerType === 'mouse' && !MODE.open) hover(pick(e));
    });
    function release(d) {
      const hh = d.hist,
        a = hh[0],
        b = hh[hh.length - 1],
        vel = a && b && b[1] > a[1] ? (b[0] - a[0]) / ((b[1] - a[1]) / 1000) : 0; /* houses a second */
      const n = order.length,
        target = clamp(Math.round(FL.f + clamp(vel, -12, 12) * 0.16), 0, n - 1);
      FL.drag = false;
      FL.v = clamp(vel, -12, 12);
      setFocus(order[target], { idx: target, dir: target >= Math.round(d.f0) ? 1 : -1 });
      if (FOCUS.id === order[target]) {
        FL.to = target;
        FL.settling = true;
        need = true;
        wake();
      }
    }
    const up = e => {
      if (!down) return;
      const d = down;
      down = null;
      host.classList.remove('dragging', 'swiping');
      if (d.swipe) {
        release(d);
        return;
      }
      if (d.moved || performance.now() - d.t > 600) return;
      const id = pick(e) || d.pick;
      if (MODE.open) {
        if (id === MODE.open) {
          CUT = !CUT;
          const o = HS[id];
          if (o) o.root.classList.toggle('cut', CUT);
        } else if (id) openHouse(id);
        else closeHouse();
        return;
      }
      if (!id) return;
      if (id === FOCUS.id) openHouse(id);
      else setFocus(id);
    };
    stage.addEventListener('pointerup', up);
    stage.addEventListener('pointercancel', () => {
      const d = down;
      down = null;
      host.classList.remove('dragging', 'swiping');
      if (d && d.swipe) release(d);
    });
    stage.addEventListener('pointerleave', () => {
      if (!down) hover(null);
    });

    /* ---------- frames, on demand; at most about ninety a second however fast the screen asks ---------- */
    let lastSig = '',
      lastTs = 0,
      lastPic = '';
    function frame(ts) {
      inFrame = true;
      try {
        return frame1(ts);
      } finally {
        inFrame = false;
      }
    }
    function frame1(ts) {
      if (dead) return false;
      const moving0 = !!FLY || (FL.settling && !FL.drag) || venting;
      if (moving0 && lastTs && ts - lastTs < 10.5 && ts >= lastTs) return true;
      const dt = lastTs && ts > lastTs ? Math.min(64, ts - lastTs) : 16;
      lastTs = ts;
      let busy = false,
        sized = false;
      /* the plate's rectangle */
      if (FLY) {
        const p = FLY.d ? clamp((performance.now() - FLY.t0) / FLY.d, 0, 1) : 1,
          e = ease(p),
          to = FLY.to(),
          r = { l: lerp(FLY.from.l, to.l, e), t: lerp(FLY.from.t, to.t, e), w: lerp(FLY.from.w, to.w, e), h: lerp(FLY.from.h, to.h, e) };
        setRect(r);
        sized = setSize(r.w, r.h);
        busy = true;
        OPENK = MODE.open ? e : 1 - e;
        if (MODE.open && OPENL) {
          const ol = openLayout(MODE.open, to.w, to.h);
          if (ol) OPENL = ol;
        }
        if (p >= 1) {
          const end = FLY.end;
          FLY = null;
          if (end) end();
          else if (MODE.open && OPENL && HS[MODE.open]) setKb(HS[MODE.open], Math.max(REST.k, OPENL.k));
        }
      } else if (MODE.open && PIC) {
        const r = rectOf(PIC),
          sig = [r.l, r.t, r.w, r.h].map(Math.round).join(',');
        OPENK = 1;
        if (sig !== lastPic) {
          lastPic = sig;
          setRect(r);
          if (setSize(r.w, r.h)) {
            OPENL = openLayout(MODE.open, r.w, r.h) || OPENL;
            const o = HS[MODE.open];
            if (o && OPENL) setKb(o, Math.max(REST.k, OPENL.k));
          }
          need = true;
        }
      } else {
        const r = slot.getBoundingClientRect(),
          sig = [r.width, r.height].map(Math.round).join(',');
        if (sig !== lastSig) {
          lastSig = sig;
          layout();
        }
      }
      /* the carousel glides to the house in focus */
      if (!FL.drag && FL.settling) {
        stepSpring(dt);
        busy = true;
      }
      if (FL.f !== FL.lastF && REST) {
        FL.lastF = FL.f;
        need = true;
      }
      if (venting && stepVents(dt)) busy = true;
      if (busy || need || sized) {
        need = false;
        place(busy || FL.drag);
      }
      if (!busy) lastTs = 0;
      return busy;
    }

    if (window.ResizeObserver)
      new ResizeObserver(() => {
        need = true;
        wake();
      }).observe(slot);
    addEventListener('resize', () => {
      lastSig = '';
      lastPic = '';
      need = true;
      wake();
    });
    const scene = {
      ok: () => !dead,
      frame,
      setTime,
      sync,
      open,
      close,
      focus,
      index: () => Math.round(FL.to),
      hover: (id, from) => hover(id, from),
      layout: () => {
        layout();
      }
    };
    sync();
    return scene;
  }
  root.LRFClimateScene = { start };
})(typeof window !== 'undefined' ? window : globalThis);
