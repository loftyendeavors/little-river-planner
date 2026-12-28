/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* The Climate page's dials and charts, and what they say of a reading.
 * Each draws one house's figures from js/climatekit.js into a box. A colour here is a mark's; the page's own are in js/climatecss.js.
 */
(function (root) {
  'use strict';
  const H = root.LRFHouses,
    K = root.LRFClimateKit;
  const {
    P1,
    WX,
    HOUR,
    TL,
    WXK,
    ago,
    clamp,
    clockOf,
    clr,
    dateKey,
    dayLabel,
    dayStart,
    dayStats,
    el,
    hourText,
    isNum,
    lerp,
    maxOf,
    minOf,
    money,
    monoPath,
    nights,
    num,
    programmeAt,
    readingAgeMin,
    setAt,
    setText,
    sv,
    txt,
    valuesAt,
    wxHouseParams,
    wxInsideModel,
    wxNear,
    wxSunTimes,
    wxWind
  } = K;
  const INK = 'var(--ink)',
    INK2 = 'var(--ink-2)',
    MUTED = 'var(--muted)',
    COLD = 'var(--frost)',
    COLDD = 'color-mix(in srgb, var(--frost) 70%, var(--ink))',   // the same blue for words
    HEATC = 'var(--warn)',
    GOODV = 'var(--good)',
    WARNT = 'var(--warn)',
    FLAGC = 'var(--bad)';
  /* ---------- how a reading is said ---------- */
  const DAMP = 85; // % humidity from which the air is called damp: the Houses page's own line, with no crop in the house to set another
  const oldRead = h => H.isOld(h, Date.now());
  const readAgo = h => (h.now ? 'read ' + ago(readingAgeMin(h)) : 'no reading');
  const ReadAgo = h => (h.now ? 'Read ' + ago(readingAgeMin(h)) : 'No reading');
  /** Where the air stands against what the house is set to. The set point is where the heat holds it: over it is no fault. */
  function verdict(h, t, ms) {
    const set = setAt(h, ms);
    if (t == null) return { w: 'No reading', k: 'na' };
    if (nearNow(ms) && h.now && h.now.alarm) return { w: 'Alarm: ' + h.now.alarm, k: 'bad' };
    if (set == null) return { w: '', k: '' };
    const off = Math.round(t - set);
    if (t < set - H.UNDER) return { w: -off + '° below set point', k: 'cold' };
    return off > H.UNDER ? { w: off + '° above set point', k: 'in' } : { w: 'At set point', k: 'in' };
  }
  function tempRing(g, h, t, ms, quiet) {
    const set = setAt(h, ms),
      vals = [t, set].filter(x => x != null),
      lo = Math.min(20, Math.floor(((minOf(vals) == null ? 40 : minOf(vals)) - 10) / 10) * 10),
      hi = Math.max(90, Math.ceil(((maxOf(vals) == null ? 60 : maxOf(vals)) + 10) / 10) * 10),
      vd = verdict(h, t, ms);
    const when = nearNow(ms) && oldRead(h) ? ', ' + readAgo(h) : '';
    g.set({
      v: quiet ? null : t,
      lo,
      hi,
      zone: set == null ? null : [set, hi],
      zc: GOODV,
      kc: KNOB[vd.k],
      big: t == null || quiet ? '–' : Math.round(t) + '°',
      label: h.name + (t == null ? ', no reading' : ' ' + Math.round(t) + ' degrees' + when + (set == null ? '' : ', set to ' + set))
    });
    return vd;
  }
  /** What the equipment is doing: as last read, as read during a past hour, or (the heat only) as estimated for an hour ahead. */
  function eqNow(h, ms) {
    const near = nearNow(ms),
      n = h.now,
      past = !near && ms < Date.now(),
      stale = near && oldRead(h),
      v = valuesAt(h, ms) || {};
    return {
      heat: !!v.heat,
      vent: v.vent == null ? null : Math.round(v.vent),
      fans: v.cool == null ? null : v.cool,
      past,
      est: !near && !past,
      stale,
      unk: !n,
      asOf: stale && n ? 'as of ' + hourText(new Date(n.at)) : past ? 'that hour' : '',
      alarm: near && n ? n.alarm : null,
      alarmUnk: near && !!n && !n.alarmKnown
    };
  }
  /** The set point through a stretch of time: [ms, °F], a point wherever an hour has one. */
  const setLine = (h, a, b) => (TL[h.id] ? TL[h.id].pts.filter(p => p.src !== 'f' && p.setF != null && p.ms >= a && p.ms <= b).map(p => [p.ms, p.setF]) : []);
  /* a set point holds until it is changed: drawn as steps, not as a slope between two hours */
  const steps = (P, pts) => pts.map((p, i) => (i ? 'H' + P1(P.X(p[0])) + 'V' + P1(P.Y(p[1])) : 'M' + P1(P.X(p[0])) + ',' + P1(P.Y(p[1])))).join('');

  const ICONS = {
    flame: 'M12 3c1 3 4 5 4 9a4 4 0 0 1-8 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-5 0-8z',
    vent: 'M4 8l16-2M4 13l16-2M4 18l16-2',
    fan: 'M12 10c-1-4 1-7 4-6 1 2-1 5-4 6zM14 12c4-1 7 1 6 4-2 1-5-1-6-4zM12 14c1 4-1 7-4 6-1-2 1-5 4-6zM10 12c-4 1-7-1-6-4 2-1 5 1 6 4z',
    spark: 'M12 3l1.8 6.2L20 11l-6.2 1.8L12 19l-1.8-6.2L4 11l6.2-1.8zM19 16v4M17 18h4',
    louver: 'M5 4h14v16H5zM5 8h14M5 12h14M5 16h14',
    shutter: 'M4 4h16v16H4zM12 11c-1-3 1-5 3-4 1 2-1 4-3 4zM13 12c3-1 5 1 4 3-2 1-4-1-4-3zM12 13c1 3-1 5-3 4-1-2 1-4 3-4zM11 12c-3 1-5-1-4-3 2-1 4 1 4 3z',
    none: 'M12 4a8 8 0 1 0 0 16 8 8 0 1 0 0-16zM6.5 6.5l11 11',
    ask: 'M9 9a3 3 0 1 1 4.2 2.8c-.8.4-1.2 1-1.2 2.2M12 17.5v.1',
    lock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3',
    clock: 'M12 4a8 8 0 1 0 0 16 8 8 0 1 0 0-16zM12 8v4l3 2',
    dial: 'M4 8h9M17 8h3M4 16h3M11 16h9M15 6a2 2 0 1 0 0 4 2 2 0 1 0 0-4zM9 14a2 2 0 1 0 0 4 2 2 0 1 0 0-4z',
    shade: 'M4 5h16M5 5v7c2 2 5 2 7 0 2 2 5 2 7 0V5M12 5v7',
    bell: 'M6 16v-5a6 6 0 0 1 12 0v5l2 2H4l2-2zM10 20a2 2 0 0 0 4 0',
    sun: 'M12 8a4 4 0 1 0 0 8a4 4 0 1 0 0-8zM12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4L7 17M17 7l1.4-1.4',
    dawn: 'M4 18h16M7 18a5 5 0 0 1 10 0M12 4v5M9.5 6.5L12 4l2.5 2.5M4.5 11.5l1.5 1M19.5 11.5l-1.5 1',
    closeup: 'M10 12.5l5.5-4.5 5.5 4.5M11.5 12v8h8v-8M2 10h5a2 2 0 1 0-2-2M2 14h6M2 18h4.5',
    done: 'M5 12.5l4.5 4.5L19 7.5',
    moon: 'M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z',
    drop: 'M12 3c3 4 6 7 6 11a6 6 0 0 1-12 0c0-4 3-7 6-11z',
    wind: 'M3 9h11a3 3 0 1 0-3-3M3 14h15a3 3 0 1 1-3 3M3 19h7',
    cloud: 'M7 18a4 4 0 0 1-.6-7.95A5.5 5.5 0 0 1 17 9.5a4.25 4.25 0 0 1 0 8.5z',
    rain: 'M7 15a4 4 0 0 1-.6-7.95A5.5 5.5 0 0 1 17 6.5a4.25 4.25 0 0 1 0 8.5zM8 18v3M12 18v3M16 18v3',
    fwd: 'M9 5l7 7-7 7'
  };
  function ico(name, size) {
    const s = sv('svg', { viewBox: '0 0 24 24', width: size || 20, height: size || 20, 'aria-hidden': 'true', class: 'cl-ico' });
    sv('path', { d: ICONS[name] }, s);
    return s;
  }
  const T = (p, x, y, s, size, fill, weight, anchor) => {
    const t = sv('text', { x: P1(x), y: P1(y), 'font-size': size, 'font-weight': weight || 500, fill: fill || MUTED }, p);
    if (anchor) t.setAttribute('text-anchor', anchor);
    t.textContent = s;
    return t;
  };
  const halo = t => {
    t.setAttribute('class', 'cl-halo');
    return t;
  };
  const nearNow = ms => Math.abs(ms - Date.now()) < 6 * 60000;
  /* ---------- the ring: one shape for every reading. A track, the target as a zone, a knob where the reading is ---------- */
  function ring(size) {
    const cx = 85,
      cy = 78,
      r = 58,
      A0 = 135,
      A1 = 405,
      s = sv('svg', { viewBox: '0 0 170 140', width: size, height: Math.round((size * 140) / 170), role: 'img', class: 'cl-ring' });
    const pol = (a, rr) => [cx + rr * Math.cos((a * Math.PI) / 180), cy + rr * Math.sin((a * Math.PI) / 180)];
    const arc = (a0, a1) => {
      const p0 = pol(a0, r),
        p1 = pol(a1, r);
      return 'M' + P1(p0[0]) + ' ' + P1(p0[1]) + ' A' + r + ' ' + r + ' 0 ' + (a1 - a0 > 180 ? 1 : 0) + ' 1 ' + P1(p1[0]) + ' ' + P1(p1[1]);
    };
    sv('path', { d: arc(A0, A1), class: 'cl-ring-t' }, s);
    const zone = sv('path', { class: 'cl-ring-z', d: '' }, s),
      zl = [0, 1].map(() => sv('text', { class: 'cl-ring-l', 'text-anchor': 'middle' }, s));
    const kg = sv('g', { class: 'cl-ring-g' }, s),
      knob = sv('circle', { cx: cx + r, cy: cy, r: 9.5, class: 'cl-ring-k' }, kg),
      big = sv('text', { x: cx, y: cy + 10, class: 'cl-ring-n', 'text-anchor': 'middle' }, s);
    return {
      el: s,
      set(o) {
        const lo = o.lo,
          hi = o.hi,
          ang = x => A0 + ((clamp(x, lo, hi) - lo) / (hi - lo)) * (A1 - A0),
          has = o.v != null && isFinite(o.v);
        if (o.zone && o.zone[1] > o.zone[0]) {
          const a = ang(o.zone[0]),
            b = ang(o.zone[1]);
          zone.setAttribute('d', b - a > 0.5 ? arc(a, b) : '');
          zone.style.stroke = o.zc || '';
          o.zone.forEach((z, i) => {
            const t = zl[i];
            if (z > lo && z < hi) {
              const p = pol(ang(z), r + 15);
              t.setAttribute('x', P1(p[0]));
              t.setAttribute('y', P1(p[1] + 4));
              setText(t, String(Math.round(z)));
            } else setText(t, '');
          });
        } else {
          zone.setAttribute('d', '');
          zl.forEach(t => setText(t, ''));
        }
        kg.style.display = has ? '' : 'none';
        if (has) {
          kg.style.transform = 'rotate(' + P1(ang(o.v)) + 'deg)';
          knob.style.fill = o.kc || '';
        }
        setText(big, o.big);
        big.classList.toggle('long', o.big.length >= 5);
        big.classList.toggle('na', !has);
        s.setAttribute('aria-label', o.label || o.big);
      }
    };
  }
  const KNOB = { in: INK, cold: COLDD, warm: WARNT, bad: FLAGC, na: MUTED, '': INK };
  /* the page's outside figure, with what it is: a forecast row, a reading with its time, or a reading under 20 minutes old (tag "") */
  function outNow() {
    const o = WX.out;
    if (!o || !isNum(o.v)) return null;
    const at = (typeof o.at === 'number' ? o.at : Date.parse(o.at)) || 0,
      fc = o.src === 'forecast',
      age = at ? (Date.now() - at) / 60000 : null;
    return {
      v: o.v,
      fc,
      age,
      live: !fc && age != null && age <= 180,
      tag: fc ? 'forecast' : !at ? 'time not known' : age > 20 ? 'at ' + hourText(new Date(at)) : ''
    };
  }
  /** What a house's equipment does at an hour, on its card: a word for each part. What runs is in ink, the rest in grey. */
  function chipRow(host, h, ms) {
    const e = eqNow(h, ms),
      key = [e.heat, e.vent, e.fans, e.alarm, e.est, e.asOf, e.unk].join('|');
    if (host._k === key) return;
    host._k = key;
    clr(host);
    host.classList.toggle('est', e.est || e.stale);
    const c = (ic, word, on, bad) => {
      const s = host.appendChild(el('span', 'cl-eq' + (on ? ' on' : '')));
      s.append(bad ? el('i', 'cl-dot alert') : ic ? ico(ic, 18) : '', word);
    };
    if (e.unk) {
      c('', 'Equipment not known, no reading');
      return;
    }
    if (e.alarm && !e.stale) c('bell', 'Alarm: ' + String(e.alarm), true, true);
    c('flame', e.heat ? 'Heat on' : 'Heat off', e.heat);
    if (e.vent !== null) c('vent', e.vent > 0 ? 'Vents ' + e.vent + '%' : 'Vents closed', e.vent > 0);
    if (!e.est) c('fan', e.fans === null ? 'Fans not known' : e.fans ? 'Fans on' : 'Fans off', e.fans === true);
    if (e.asOf || e.est) c('', e.asOf || 'estimated');
  }
  /* ---------- what the last 24 hours hold, from the page's own timeline ---------- */
  function last24(h) {
    const now = Date.now(),
      a = now - 24 * HOUR,
      tl = TL[h.id],
      pts = tl ? tl.pts.filter(p => p.src !== 'f' && p.ms >= a && p.ms <= now + 5 * 60000) : [];
    return {
      a,
      now,
      at: tl ? tl.at : now,
      ins: pts.filter(p => p.tempF != null).map(p => [p.ms, p.tempF]),
      rh: pts.filter(p => p.rh != null).map(p => [p.ms, p.rh]),
      out: K.OUT.filter(p => !p.fc && p.ms >= a && p.ms <= now).map(p => [p.ms, p.v])
    };
  }
  const line = (P, pts) => monoPath(pts.map(p => [P.X(p[0]), P.Y(p[1])]));
  function axis(vals, step) {
    const lo = Math.floor((minOf(vals) - 3) / step) * step,
      hi = Math.ceil((maxOf(vals) + 3) / step) * step;
    return [lo, Math.max(hi, lo + step * 2)];
  }
  function hourTicks(a, b, every) {
    const out = [],
      d = new Date(a);
    d.setMinutes(0, 0, 0);
    for (let t = d.getTime(); t <= b; t += HOUR) {
      const hr = new Date(t).getHours();
      if (t >= a + 40 * 60000 && t <= b - 40 * 60000 && hr % every === 0) out.push([t, hr === 0 ? 'Midnight' : hr === 12 ? 'Noon' : hourText(new Date(t))]);
    }
    return out;
  }
  /**
   * The house's day, a day back and a day ahead on one line of time: the air inside and outside, its dew point, and the set point as steps;
   * ahead of now, the estimate inside, the forecast outside and the controller's own programme. Under it a lane for each thing that runs
   * or stands in the air: heat, vents, fans, damp. draft: set points not sent yet ({ day, nite, dif }), drawn in orange with what they would do.
   * Gives back { msAt, hover, unhover, setPlayhead } for the pointer, or null where there is too little to draw.
   */
  function drawDay(box, h, draft) {
    const Wd = box.clientWidth;
    if (!Wd) return null;
    const tipWas = box.querySelector('.cl-tip');
    clr(box);
    const now = Date.now(),
      tl = TL[h.id],
      narrow = Wd < 480,
      back = now - (narrow ? 12 : 24) * HOUR,
      fc = tl ? tl.pts.filter(p => p.src === 'f' && p.ms <= now + 24 * HOUR) : [],
      end = fc.length > 2 ? fc[fc.length - 1].ms : now + HOUR / 2,
      read = tl ? tl.pts.filter(p => p.src !== 'f' && p.ms >= back) : [],
      ins = read.filter(p => p.tempF != null);
    if (ins.length < 2) {
      box.appendChild(el('p', 'cl-none', 'Not enough readings in the last day to draw it.'));
      return null;
    }
    const last = ins[ins.length - 1],
      pair = key => p => [p.ms, p[key]],
      inLine = ins.map(pair('tempF')),
      dew = read.filter(p => p.dewF != null).map(pair('dewF')),
      outs = K.OUT.filter(p => p.ms >= back && p.ms <= end),
      outBack = outs.filter(p => !p.fc).map(p => [p.ms, p.v]),
      outAhead = outs.filter(p => p.fc).map(p => [p.ms, p.v]),
      est = [[last.ms, last.tempF]].concat(fc.map(pair('tempF'))),
      set = setLine(h, back, now);
    if (outBack.length) outAhead.unshift(outBack[outBack.length - 1]);
    const ahead = d => {
      const out = [];
      for (let t = now; t <= end; t += HOUR / 4) {
        const v = programmeAt(h, t, d);
        if (v !== null) out.push([t, v]);
      }
      return out;
    };
    const plan = fc.length ? ahead() : [],
      want = draft && fc.length ? ahead(draft) : [],
      would = draft && fc.length && h.now ? [[last.ms, last.tempF]].concat(wxInsideModel(wxHouseParams(h, draft), WX.rows).filter(p => p.ms > now && p.ms <= end).map(pair('tempF'))) : [];
    const lanes = [
      ['Heat', p => (p.heatOn ? 1 : 0), HEATC],
      ['Vents', p => (p.ventPct || 0) / 100, INK2],
      ['Fans', p => (p.coolOn ? 1 : 0), INK2]
    ];
    if (h.sensors.humidity) lanes.push(['>85%', p => (p.rh > DAMP ? 1 : 0), COLD]);
    const vals = [inLine, dew, outBack, outAhead, est, set, plan, want, would].flat().map(p => p[1]),
      rng = axis(vals, 10),
      x0 = 44,
      y0 = 24,
      laneH = 20,
      hh = narrow ? 190 : 232,
      w = Wd - x0 - 8,
      foot = y0 + hh + 24,
      Hh = foot + 8 + lanes.length * laneH;
    const P = { X: t => x0 + ((t - back) / (end - back)) * w, Y: f => y0 + ((rng[1] - f) / (rng[1] - rng[0])) * hh },
      s = sv('svg', { viewBox: `0 0 ${Wd} ${Hh}`, width: Wd, height: Hh, role: 'img', class: 'cl-chart' }, box),
      stroke = (d, colour, width, more) => sv('path', { d, fill: 'none', stroke: colour, 'stroke-width': width, 'stroke-linejoin': 'round', 'stroke-linecap': 'round', ...more }, s),
      xn = P.X(now);
    sv('rect', { x: x0, y: y0, width: P1(w), height: P1(hh), rx: 8, fill: 'rgb(19 36 28 / 0.025)' }, s);
    for (const [a, b] of nights(back, end)) {
      sv('rect', { x: P1(P.X(a)), y: y0, width: P1(P.X(b) - P.X(a)), height: P1(hh), fill: 'rgb(19 36 28 / 0.045)' }, s);
      if (P.X(b) - P.X(a) > 64) T(s, (P.X(a) + P.X(b)) / 2, y0 + 16, 'Night', 11, MUTED, 600, 'middle');
    }
    for (let f = Math.ceil(rng[0] / 10) * 10; f <= rng[1]; f += 10) {
      if (f > rng[0] && f < rng[1]) sv('line', { x1: x0, x2: P1(x0 + w), y1: P1(P.Y(f)), y2: P1(P.Y(f)), stroke: 'rgb(19 36 28 / 0.07)' }, s);
      T(s, x0 - 8, P.Y(f) + 4, f + '°', 11, MUTED, 500, 'end');
    }
    if (rng[0] < 32 && rng[1] > 32) {
      sv('line', { x1: x0, x2: P1(x0 + w), y1: P1(P.Y(32)), y2: P1(P.Y(32)), stroke: COLD, 'stroke-width': 1 }, s);
      halo(T(s, x0 + w - 6, P.Y(32) - 5, 'Frost, 32°', 11, COLDD, 600, 'end'));
    }
    if (dew.length > 1) stroke(line(P, dew), COLD, 2);
    if (outBack.length > 1) stroke(line(P, outBack), MUTED, 1.5);
    if (outAhead.length > 1) stroke(line(P, outAhead), MUTED, 1.5, { 'stroke-dasharray': '2 5' });
    if (set.length > 1) stroke(steps(P, set) + 'H' + P1(xn), GOODV, 2);
    if (plan.length > 1) stroke(steps(P, plan), GOODV, 2, { 'stroke-dasharray': '2 5' });
    if (est.length > 2) stroke(line(P, est), INK, 2.5, { 'stroke-dasharray': '1 6' });
    if (want.length > 1) stroke(steps(P, want), 'var(--flag)', 2.5);
    if (would.length > 2) stroke(line(P, would), 'var(--flag)', 2.5, { 'stroke-dasharray': '1 6' });
    stroke(line(P, inLine), INK, 3);
    /* now: where what was read stops and what is expected starts */
    sv('line', { x1: P1(xn), x2: P1(xn), y1: y0 - 4, y2: Hh - 4, stroke: 'rgb(19 36 28 / 0.3)', 'stroke-width': 1 }, s);
    const tag = `${hourText(new Date(now))}`,
      tagW = tag.length * 6.3 + 16;
    sv('rect', { x: P1(xn - tagW / 2), y: 0, width: P1(tagW), height: 20, rx: 10, fill: INK }, s);
    T(s, xn, 14, tag, 11, '#fff', 700, 'middle');
    if (!narrow || xn - x0 > 120) T(s, xn - tagW / 2 - 8, 14, 'measured', 11, MUTED, 500, 'end');
    if (fc.length && x0 + w - xn > 120) T(s, xn + tagW / 2 + 8, 14, 'estimated', 11, MUTED, 500, 'start');
    sv('circle', { cx: P1(P.X(last.ms)), cy: P1(P.Y(last.tempF)), r: 6, fill: oldRead(h) ? MUTED : INK, stroke: '#fff', 'stroke-width': 2.5 }, s);
    /* the estimate's low, said where it falls */
    const low = (would.length > 2 ? would : est).slice(1).reduce((x, p) => (!x || p[1] < x[1] ? p : x), null);
    if (low && fc.length > 4) {
      const lx = P.X(low[0]),
        c = would.length > 2 ? 'var(--flag-deep)' : INK;
      sv('circle', { cx: P1(lx), cy: P1(P.Y(low[1])), r: 4, fill: '#fff', stroke: c, 'stroke-width': 2 }, s);
      halo(T(s, Math.max(lx + 4, xn + 76), P.Y(low[1]) + (would.length > 2 ? 20 : -12), `lowest, about ${Math.round(low[1])}°`, 11, c, 700, 'end'));
    }
    hourTicks(back, end, narrow ? 12 : 6).forEach(([t, word]) => T(s, clamp(P.X(t), x0 + 14, x0 + w - 18), y0 + hh + 16, word, 11, MUTED, 500, 'middle'));
    lanes.forEach(([name, of, colour], i) => {
      const y = foot + 8 + i * laneH;
      T(s, x0 - 8, y + 8, name, 11, MUTED, 500, 'end');
      sv('rect', { x: x0, y: y + 1, width: P1(xn - x0), height: 6, rx: 3, fill: 'rgb(19 36 28 / 0.06)' }, s);
      for (const [a, b, v] of runs(read, of)) sv('rect', { x: P1(P.X(Math.max(a, back))), y: y + 1, width: P1(Math.max(4, P.X(Math.min(b, now)) - P.X(Math.max(a, back)))), height: 6, rx: 3, fill: colour, opacity: P1(0.35 + 0.65 * v) }, s);
    });
    const head = sv('line', { y1: y0 - 4, y2: Hh - 4, stroke: 'var(--flag)', 'stroke-width': 2, opacity: 0 }, s),
      tip = box.appendChild(tipWas || el('div', 'cl-tip'));
    tip.setAttribute('aria-hidden', 'true');
    tip.classList.remove('on');
    s.setAttribute('aria-label', `Inside ${Math.round(minOf(inLine.map(p => p[1])))} to ${Math.round(maxOf(inLine.map(p => p[1])))} degrees measured${low && fc.length > 4 ? `, and by the estimate a low of about ${Math.round(low[1])} in the next day` : ''}.`);
    const api = {
      msAt: x => clamp(back + ((x - x0) / w) * (end - back), back, end),
      setPlayhead(ms) {
        const on = Math.abs(ms - Date.now()) > 3 * 60000 && ms >= back && ms <= end;
        head.setAttribute('opacity', on ? 1 : 0);
        if (on) for (const k of ['x1', 'x2']) head.setAttribute(k, P1(P.X(ms)));
      },
      hover(x) {
        const ms = api.msAt(x),
          v = valuesAt(h, ms) || {},
          o = K.outAt(ms),
          goal = setAt(h, ms);
        clr(tip).append(el('b', null, v.temp == null ? '–' : `${v.fc ? 'About ' : ''}${Math.round(v.temp)}°F`), el('span', null, clockOf(ms) + (v.fc ? ', estimated' : '')));
        const rows = [['Outside', o === null ? '' : Math.round(o) + '°'], ['Set point', goal == null ? '' : Math.round(goal) + '°'], ['Humidity', v.rh == null ? '' : Math.round(v.rh) + '%'], ['Dew point', v.dew == null ? '' : Math.round(v.dew) + '°']];
        for (const [word, figure] of rows) if (figure) tip.appendChild(el('i', null, word + ' ' + figure));
        tip.classList.add('on');
        const at = P.X(ms),
          tw = tip.offsetWidth;
        tip.style.left = P1(clamp(at + 12 + tw > Wd ? at - 12 - tw : at + 12, 0, Wd - tw)) + 'px';
        tip.style.top = y0 + 8 + 'px';
      },
      unhover: () => tip.classList.remove('on')
    };
    return api;
  }
  /** Stretches of hours in which something ran, each with how much at most: [from, to, 0 to 1]. */
  function runs(pts, of) {
    const out = [];
    for (const p of pts) {
      const v = clamp(of(p) || 0, 0, 1);
      if (!v) continue;
      const a = p.src === 'm' ? p.ms : p.ms - 15 * 60000,
        b = p.src === 'm' ? p.ms + HOUR : p.ms,
        l = out[out.length - 1];
      if (l && a - l[1] < 10 * 60000) {
        l[1] = Math.max(l[1], b);
        l[2] = Math.max(l[2], v);
      } else out.push([a, b, v]);
    }
    return out;
  }
  function drawRh(box, h) {
    const Wd = box.clientWidth;
    if (!Wd) return;
    clr(box);
    const d = last24(h),
      ceil = DAMP,
      Hh = 150;
    if (d.rh.length < 2) {
      box.appendChild(el('p', 'cl-none', 'No humidity readings in the last 24 hours.'));
      return;
    }
    const lo = Math.min(40, Math.floor((minOf(d.rh.map(p => p[1])) - 5) / 10) * 10),
      x0 = 34,
      y0 = 8,
      w = Wd - x0 - 10,
      hh = Hh - y0 - 28,
      P = { X: t => x0 + ((t - d.a) / (d.now - d.a)) * w, Y: f => y0 + ((100 - f) / (100 - lo)) * hh };
    const s = sv('svg', { viewBox: '0 0 ' + Wd + ' ' + Hh, width: Wd, height: Hh, role: 'img', class: 'cl-chart' }, box);
    sv('rect', { x: x0, y: y0, width: P1(w), height: P1(hh), rx: 6, fill: 'rgb(19 36 28 / 0.025)' }, s);
    sv('rect', { x: x0, y: y0, width: P1(w), height: P1(P.Y(ceil) - y0), fill: 'rgb(45 155 224 / 0.16)' }, s);
    [60, 80].forEach(f => {
      if (f > lo) {
        sv('line', { x1: x0, x2: P1(x0 + w), y1: P1(P.Y(f)), y2: P1(P.Y(f)), stroke: 'rgb(19 36 28 / 0.07)' }, s);
        T(s, x0 - 6, P.Y(f) + 4, f + '%', 11, MUTED, 500, 'end');
      }
    });
    const pts = d.rh.map(p => [P.X(p[0]), P.Y(p[1])]),
      ln = monoPath(pts);
    sv(
      'path',
      {
        d: ln + ' L' + P1(pts[pts.length - 1][0]) + ',' + P1(y0 + hh) + ' L' + P1(pts[0][0]) + ',' + P1(y0 + hh) + ' Z',
        fill: 'rgb(45 155 224 / 0.12)'
      },
      s
    );
    sv(
      'path',
      {
        d: ln,
        fill: 'none',
        stroke: COLD,
        'stroke-width': 2.5,
        'stroke-linejoin': 'round',
        'stroke-linecap': 'round'
      },
      s
    );
    /* the band's name stands under its edge on a damp day, when the line runs through the band, and inside it on a dry one */
    {
      const damp = d.rh.filter(p => p[1] > ceil).length > d.rh.length / 2;
      halo(T(s, x0 + 8, P.Y(ceil) + (damp ? 16 : -6), 'High, over ' + ceil + '%', 11, COLDD, 700));
    }
    sv('circle', { cx: P1(pts[pts.length - 1][0]), cy: P1(pts[pts.length - 1][1]), r: 5, fill: COLD, stroke: '#fff', 'stroke-width': 2 }, s);
    hourTicks(d.a, d.now, Wd < 300 ? 12 : 6).forEach(q => {
      const x = P.X(q[0]),
        end = x > x0 + w - 26;
      T(s, end ? x0 + w : x, y0 + hh + 16, q[1], 11, MUTED, 500, end ? 'end' : 'middle');
    });
    s.setAttribute(
      'aria-label',
      'Humidity, last 24 hours, ' +
        Math.round(minOf(d.rh.map(p => p[1]))) +
        ' to ' +
        Math.round(maxOf(d.rh.map(p => p[1]))) +
        ' percent. High is over ' +
        ceil +
        '.'
    );
  }
  function week(h, f) {
    const out = [];
    for (let i = 6; i >= 0; i--) {
      const t = dayStart(Date.now()) - i * 864e5,
        st = dayStats(h, t + HOUR);
      out.push({ t, today: i === 0, v: f(st), day: new Date(t).toLocaleDateString([], { weekday: 'short' }) });
    }
    return out;
  }
  function drawWeek(box, h) {
    const Wd = box.clientWidth;
    if (!Wd) return;
    clr(box);
    const days = week(h, st => (st.min != null && st.max != null ? [Math.round(st.min), Math.round(st.max)] : null)).filter(d => d.v),
      Hh = 150;
    if (!days.length) {
      box.appendChild(el('p', 'cl-none', 'No daily highs and lows recorded yet.'));
      return;
    }
    const rng = axis(
        days.flatMap(d => d.v),
        10
      ),
      x0 = 34,
      y0 = 8,
      w = Wd - x0 - 10,
      hh = Hh - y0 - 28,
      Y = f => y0 + ((rng[1] - f) / (rng[1] - rng[0])) * hh,
      s = sv('svg', { viewBox: '0 0 ' + Wd + ' ' + Hh, width: Wd, height: Hh, role: 'img', class: 'cl-chart' }, box);
    sv('rect', { x: x0, y: y0, width: P1(w), height: P1(hh), rx: 6, fill: 'rgb(19 36 28 / 0.025)' }, s);
    for (let f = Math.ceil(rng[0] / 20) * 20; f < rng[1]; f += 20)
      if (f > rng[0]) {
        sv('line', { x1: x0, x2: P1(x0 + w), y1: P1(Y(f)), y2: P1(Y(f)), stroke: 'rgb(19 36 28 / 0.07)' }, s);
        T(s, x0 - 6, Y(f) + 4, f + '°', 11, MUTED, 500, 'end');
      }
    days.forEach((d, i) => {
      const x = x0 + ((i + 0.5) / days.length) * w,
        top = Y(d.v[1]),
        bot = Y(d.v[0]);
      sv('rect', { x: P1(x - 7), y: P1(top), width: 14, height: P1(Math.max(6, bot - top)), rx: 7, fill: d.today ? INK : 'var(--muted)' }, s);
      T(s, x, top - 4, String(d.v[1]), 11, INK, 700, 'middle');
      if (d.v[1] - d.v[0] >= 4) T(s, x, Math.min(bot + 12, y0 + hh - 2), String(d.v[0]), 11, INK2, 600, 'middle');
      T(s, x, y0 + hh + 16, d.today ? 'Today' : d.day, 11, d.today ? INK : MUTED, d.today ? 700 : 500, 'middle');
    });
    s.setAttribute(
      'aria-label',
      'Daily high and low, last ' + days.length + ' days: ' + days.map(d => d.day + ' ' + d.v[0] + ' to ' + d.v[1]).join(', ') + '.'
    );
  }
  /** The backup's own figure over its light part, never added to the main heater's: one amount, or the two ends of a range. */
  function estimateWords(low, high, gk) {
    const under = v => gk && v < 0.5, say = v => (under(v) ? 'under $1' : gk ? money(v) : num(v, 1) + ' h');
    if (say(low) === say(high)) return under(high) ? say(high) : 'about ' + say(high);
    if (under(low)) return 'up to ' + say(high);
    return gk ? say(low) + '–' + say(high) : num(low, 1) + '–' + say(high);
  }
  /** On one line where the day's column holds it, else on two, a range parted after its dash. */
  function backupFigure(s, x, y, width, words) {
    const one = T(s, x, y, words, 11, INK2, 600, 'middle');
    one.dataset.hook = 'climate-backup-figure';
    if (one.getComputedTextLength() <= width) return;
    const cut = Math.max(words.lastIndexOf(' '), words.lastIndexOf('–')) + 1;
    if (!cut) return;
    one.textContent = words.slice(cut);
    T(s, x, y - 16, words.slice(0, cut).trim(), 11, INK2, 600, 'middle').dataset.hook = 'climate-backup-figure';
  }
  const UNCOUNTED = 15;   // the height of the dashed part that stands for a backup nobody counted
  function drawGas(box, h) {
    const Wd = box.clientWidth;
    if (!Wd) return;
    clr(box);
    const gk = !!(h.gas && h.gas.dollarsPerTherm),
      days = week(h, st => (gk ? st.usd : st.hh)),
      each = gk ? (h.backup && h.backup.rate.dollars) : 1,   // #1133: the backup's estimate, in the chart's own unit, as a lighter part
      estimate = d => {
        const e = each && h.backup && h.backup.days[dateKey(new Date(d.t + 12 * HOUR))];
        if (!e || !(e.kind === 'about' || e.kind === 'range')) return [0, 0];
        return e.kind === 'about' ? [e.hours * each, e.hours * each] : [e.low * each, e.high * each];
      },
      est = days.map(estimate),
      blind = days.map(d => !!each && !!h.backup && d.v != null && h.backup.unknown.includes(dateKey(new Date(d.t + 12 * HOUR)))),   // read, but its backup not counted
      have = days.filter((d, i) => d.v != null || est[i][1]),
      beside = est.some(e => e[1]) || blind.includes(true),   // the backup's own figure needs room of its own over its part
      Hh = beside ? 158 : 124,
      room = 78;
    if (!have.length) {
      box.appendChild(el('p', 'cl-none', gk ? 'No gas recorded this week.' : 'No heater hours recorded this week.'));
      return;
    }
    const tops = days.map((d, i) => (d.v || 0) + est[i][1]);
    if (!maxOf(tops) && !blind.includes(true)) {
      box.appendChild(el('p', 'cl-none', `Under ${gk ? '$1' : '0.1 h'} ${have.length === 1 ? 'on the one day' : `on each of the ${have.length} days`} with readings.`));
      return;
    }
    const mx = Math.max(maxOf(tops), gk ? 4 : 0.5),
      bw = Wd / days.length,
      s = sv('svg', { viewBox: '0 0 ' + Wd + ' ' + Hh, width: Wd, height: Hh, role: 'img', class: 'cl-chart' }, box),
      say = v => (gk ? money(v) : num(v, 1) + ' h');
    days.forEach((d, i) => {
      const x = i * bw + bw * 0.2,
        w = bw * 0.6,
        px = v => (room * v) / mx,
        bh = d.v == null ? 0 : Math.max(3, px(d.v)),
        [low, high] = est[i];
      let top = Hh - 22 - bh, figure = null, lift = 0;
      const none = blind[i] && d.v < (gk ? 0.5 : 0.05);   // no main heat and a backup nobody counted is not a day without gas: a $0 is never drawn for it
      if (d.v != null && !none) {
        const r = sv('rect', { x: P1(x), y: P1(top), width: P1(w), height: P1(bh), rx: 5, fill: HEATC }, s);
        if (!d.today) r.setAttribute('opacity', '.62');
        figure = T(s, x + w / 2, Hh - 28 - bh, say(d.v), 11, INK, 700, 'middle');
        figure.dataset.hook = 'climate-gas-figure';
        // beside an estimate the main heater's figure is inside its own bar; on a bar too small for it, it stays on top and the backup's part starts above it
        if (beside && bh >= 18 && figure.getComputedTextLength() <= w) {
          figure.setAttribute('y', P1(top + 13));
          if (d.today) figure.setAttribute('fill', '#fff');
        } else if (high || blind[i]) lift = 16;
      } else if (none) top = Hh - 22;
      else if (!high) T(s, x + w / 2, Hh - 28, '–', 11, MUTED, 500, 'middle');
      top -= lift;
      // the low end of the estimate, then the rest of a range fainter still
      for (const [v, opacity] of [[low, '.32'], [high - low, '.14']]) {
        if (!v) continue;
        top -= px(v);
        const part = sv('rect', { x: P1(x), y: P1(top), width: P1(w), height: P1(px(v)), rx: 3, fill: HEATC, opacity }, s);
        part.dataset.hook = 'climate-backup-bar';
      }
      if (blind[i]) {
        top -= UNCOUNTED;
        const part = sv('rect', { x: P1(x + 0.5), y: P1(top + 0.5), width: P1(w - 1), height: UNCOUNTED - 3, rx: 3, fill: 'none', stroke: HEATC, 'stroke-dasharray': '3 3' }, s);
        part.dataset.hook = 'climate-backup-uncounted';
      }
      if (high || blind[i]) backupFigure(s, x + w / 2, top - 4, bw - 3, blind[i] ? 'no count' : estimateWords(low, high, gk));
      T(s, x + w / 2, Hh - 5, d.today ? 'Today' : d.day, 11, d.today ? INK : MUTED, d.today ? 700 : 500, 'middle');
    });
    s.setAttribute('aria-label', (gk ? 'Gas by day: ' : 'Heater hours by day: ') + days.map((d, i) => [d, est[i], blind[i]]).filter(([d, e]) => d.v != null || e[1])
      .map(([d, e, no]) => d.day + (d.v != null ? ' ' + say(d.v) : '') + (no ? ', backup not counted' : e[1] ? `, backup estimated ${say(e[0])}${e[1] > e[0] ? ' to ' + say(e[1]) : ''}` : '')).join('; ') + '.');
  }
  /** One scale for every house's card, so that the three can be read against each other: the air inside and outside over the last day. A set
   * point far under all of it would press the lines flat: it is left out of the scale, and said at the foot. */
  function sparkScale() {
    const days = Object.values(K.S.houses).map(last24).filter(d => d.ins.length > 1),
      air = days.flatMap(d => [...d.ins, ...d.out]).map(p => p[1]),
      sets = Object.values(K.S.houses).flatMap(h => (days[0] ? setLine(h, days[0].a, days[0].now) : [])).map(p => p[1]);
    if (!air.length) return null;
    const all = [...air, ...sets.filter(v => v > minOf(air) - 6)],
      lo = minOf(all),
      hi = maxOf(all),
      more = Math.max(0, 20 - (hi - lo)) / 2;   // never less than 20°: a degree or two must not look like a swing
    return [lo - more - 1, hi + more + 1];
  }
  /**
   * The last day on a house's card. Inside a thick line that ends in the air now (a dot), outside a thin one, the set point as steps that end
   * in a ring; each named at its end, the day's highest and lowest said where they were, and under it a square for each hour the air was damp.
   */
  function drawSpark(box, h) {
    const Wd = box.clientWidth;
    if (!Wd) return;
    clr(box);
    const d = last24(h),
      rng = sparkScale();
    if (d.ins.length < 2 || !rng) return;
    const hum = h.sensors.humidity,
      right = 76,
      top = 16,
      foot = 92,
      Hh = hum ? 126 : 110,
      xr = Wd - right,
      P = { X: t => 2 + ((t - d.a) / (d.now - d.a)) * (xr - 2), Y: f => top + ((rng[1] - f) / (rng[1] - rng[0])) * (foot - top - 14) },
      s = sv('svg', { viewBox: `0 0 ${Wd} ${Hh}`, width: Wd, height: Hh, role: 'img', class: 'cl-chart' }, box),
      set = setLine(h, d.a, d.now),
      low = set.length && maxOf(set.map(p => p[1])) < rng[0],
      deg = v => Math.round(v) + '°';
    for (const [a, b] of nights(d.a, d.now)) sv('rect', { x: P1(P.X(a)), y: 4, width: P1(P.X(b) - P.X(a)), height: foot - 4, rx: 4, fill: 'rgb(19 36 28 / 0.045)' }, s);
    sv('line', { x1: 2, x2: P1(xr), y1: foot + 0.5, y2: foot + 0.5, stroke: 'rgb(19 36 28 / 0.14)' }, s);
    const ends = [];
    if (set.length > 1 && !low) {
      const y = P.Y(set[set.length - 1][1]);
      sv('path', { d: steps(P, set) + 'H' + P1(xr), fill: 'none', stroke: GOODV, 'stroke-width': 2, 'stroke-linejoin': 'round' }, s);
      sv('circle', { cx: P1(xr), cy: P1(y), r: 4, fill: '#fff', stroke: GOODV, 'stroke-width': 2 }, s);
      ends.push({ y, name: 'set to', v: deg(set[set.length - 1][1]) });
    }
    if (d.out.length > 1) {
      const o = d.out[d.out.length - 1];
      sv('path', { d: line(P, d.out), fill: 'none', stroke: 'rgb(19 36 28 / 0.42)', 'stroke-width': 1.5 }, s);
      ends.push({ y: P.Y(o[1]), name: 'outside', v: deg(o[1]) });
    }
    sv('path', { d: line(P, d.ins), fill: 'none', stroke: INK, 'stroke-width': 2.5, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, s);
    const l = d.ins[d.ins.length - 1];
    sv('circle', { cx: P1(P.X(l[0])), cy: P1(P.Y(l[1])), r: 4.5, fill: INK, stroke: '#fff', 'stroke-width': 2 }, s);
    ends.push({ y: P.Y(l[1]), name: 'inside', v: deg(l[1]), ink: true });
    /* the names, at the ends of their lines, kept apart */
    ends.sort((a, b) => a.y - b.y);
    for (let i = 1; i < ends.length; i++) ends[i].y = Math.max(ends[i].y, ends[i - 1].y + 14);
    const over = Math.max(0, ends[ends.length - 1].y - (foot - 4 - (low ? 14 : 0)));
    for (const e of ends) {
      const t = T(s, xr + 10, e.y - over + 4, '', 11, e.ink ? INK : MUTED, e.ink ? 700 : 500);
      sv('tspan', { 'font-weight': 700, fill: e.ink ? INK : INK2 }, t).textContent = e.v;
      sv('tspan', {}, t).textContent = ' ' + e.name;
    }
    if (low) T(s, xr + 10, foot, '↓ set to ' + deg(set[set.length - 1][1]), 11, MUTED);
    /* where the day's highest and lowest were */
    const hi = d.ins.reduce((a, p) => (p[1] > a[1] ? p : a)),
      lo = d.ins.reduce((a, p) => (p[1] < a[1] ? p : a));
    if (hi[1] - lo[1] >= 3) {
      for (const [p, dy] of [[hi, -8], [lo, 16]]) if (P.X(l[0]) - P.X(p[0]) > 24) halo(T(s, clamp(P.X(p[0]), 14, xr - 14), P.Y(p[1]) + dy, deg(p[1]), 11, INK, 700, 'middle'));
    }
    if (hum) {
      const w = (xr - 2) / 24,
        pts = TL[h.id].pts.filter(p => p.src !== 'f' && p.rh != null);
      for (let i = 0; i < 24; i++) {
        const a = d.a + i * HOUR,
          p = pts.find(q => Math.abs(q.ms - a - HOUR / 2) <= HOUR / 2);
        sv('rect', { x: P1(2 + i * w + 1), y: Hh - 10, width: P1(Math.max(2, w - 2)), height: 10, rx: 2, fill: p && p.rh > DAMP ? COLD : 'rgb(19 36 28 / 0.08)' }, s);
      }
    }
    for (const [t, word] of hourTicks(d.a, d.now, 6)) if (P.X(t) > 14 && P.X(t) < xr - 24) T(s, P.X(t), foot + 15, word, 11, MUTED, 500, 'middle');
    s.setAttribute('aria-label', `Inside over the last 24 hours: between ${deg(lo[1])} and ${deg(hi[1])}, now ${deg(l[1])}.`);
  }
  /**
   * Tonight, the houses side by side over the cold outside: a bar stands on the lowest it gets out there and reaches the lowest it gets in the
   * house, so its length is what the house keeps over the cold. Warm: a heater has to hold it there. Grey: it stays there by itself.
   * out: { v, at }. rows: [{ name, v, held, by, from, press }]; one without a figure says why.
   */
  function drawNight(box, out, rows) {
    clr(box);
    const known = rows.map(r => r.v).filter(isNum),
      foot = Math.min(32, out.v, ...known),
      span = (Math.max(46, out.v, ...known) - foot) / 0.6,   // the room over the tallest bar is its figure's, and under the lowest line its name's
      lo = foot - span * 0.17,
      hi = lo + span,
      pct = v => (((v - lo) / (hi - lo)) * 100).toFixed(1) + '%',
      under = out.v < 32;
    box.style.setProperty('--n', rows.length);
    const back = box.appendChild(el('div', 'cl-lows-b' + (under ? ' under' : '')));
    back.style.setProperty('--cold-h', pct(32));
    back.style.setProperty('--out-h', pct(out.v));
    back.append(el('i', 'frost'), el('i', 'out'), el('span', 'frost', 'Frost 32°'), el('span', 'out', `Outside ${Math.round(out.v)}°`));
    for (const r of rows) {
      const c = box.appendChild(el('button', 'cl-low-c' + (r.held ? ' held' : '') + (isNum(r.v) && r.v <= 34 ? ' cold' : ''))),
        plot = c.appendChild(el('span', 'cl-low-p'));
      c.type = 'button';
      c.style.gridColumn = rows.indexOf(r) + 2;
      c.setAttribute('aria-label', `${r.name}: ${isNum(r.v) ? `lowest about ${Math.round(r.v)} degrees, ${Math.round(r.v - out.v)} over outside. ` : ''}${r.by}${r.from ? ' ' + r.from : ''}`);
      c.addEventListener('click', r.press);
      if (isNum(r.v)) {
        const bar = plot.appendChild(el('i'));
        bar.style.bottom = pct(Math.min(out.v, r.v));
        bar.style.height = (((Math.abs(r.v - out.v)) / (hi - lo)) * 100).toFixed(1) + '%';
        plot.appendChild(el('b', null, Math.round(r.v) + '°')).style.bottom = pct(Math.max(out.v, r.v));
      } else plot.appendChild(el('b', 'none', '–')).style.bottom = pct(out.v);
      c.appendChild(el('span', 'cl-low-f')).append(el('b', null, r.name), el('span', null, r.by), el('span', null, r.from));
    }
  }

  /* ---------- stacked panels on one time axis: one question a panel, names on the lines ---------- */
  function wxRange(vals, span) {
    let lo = minOf(vals),
      hi = maxOf(vals);
    if (hi - lo < span) {
      const c = (hi + lo) / 2;
      lo = c - span / 2;
      hi = c + span / 2;
    }
    lo -= 3;
    hi += 3;
    const step = hi - lo > 34 ? 20 : 10,
      ticks = [];
    for (let v = Math.ceil((lo + 2) / step) * step; v <= hi - 2; v += step) ticks.push(v);
    return { lo, hi, ticks: ticks.slice(0, 3) };
  }
  function chartEmpty(box, text) {
    const old = box.querySelector('svg');
    if (old) old.remove();
    const Wd = box.clientWidth || 300;
    box.style.height = '72px';
    const s = sv('svg', { width: Wd, height: 72 }, null);
    box.insertBefore(s, box.firstChild);
    txt(s, Wd / 2, 40, text, 'middle', 'ax');
    return null;
  }
  function stackChart(box, o) {
    const old = box.querySelector('svg');
    if (old) old.remove();
    const Wd = box.clientWidth;
    if (!Wd) return null;
    const gl = 32,
      gr = o.gr != null ? o.gr : 78,
      tH = 22,
      gap = 14,
      foot = 22,
      xr = Wd - gr;
    let y = 0;
    o.panels.forEach(p => {
      p.y0 = y + tH;
      p.y1 = p.y0 + p.h;
      y = p.y1 + gap;
    });
    const Hh = y - gap + foot;
    if (box.style.height !== Hh + 'px') box.style.height = Hh + 'px';
    const X = ms => gl + ((ms - o.x0) / (o.x1 - o.x0 || 1)) * (xr - gl);
    const svg = sv('svg', { width: Wd, height: Hh, viewBox: '0 0 ' + Wd + ' ' + Hh, role: 'img' }, null);
    box.insertBefore(svg, box.firstChild);
    svg.setAttribute('aria-label', o.aria || '');
    const P0 = o.panels[0],
      PN = o.panels[o.panels.length - 1];
    const halo = t => {
      t.setAttribute('paint-order', 'stroke');
      t.setAttribute('stroke', '#fff');
      t.setAttribute('stroke-width', '3.5');
      t.setAttribute('stroke-linejoin', 'round');
      return t;
    };
    /* night, sunset to sunrise, through every panel */
    for (let d = dayStart(o.x0) - 864e5; d < o.x1 + 864e5; d += 864e5) {
      const a = wxSunTimes(d + 12 * HOUR),
        b = wxSunTimes(d + 36 * HOUR);
      if (!a.set || !b.rise) continue;
      const s = Math.max(o.x0, a.set),
        e = Math.min(o.x1, b.rise);
      if (e > s) o.panels.forEach(p => sv('rect', { x: P1(X(s)), y: p.y0, width: P1(X(e) - X(s)), height: p.h, fill: 'rgb(19 36 28 / 0.045)' }, svg));
    }
    /* the days */
    for (let t = dayStart(o.x0); t < o.x1; t += 864e5) {
      const a = Math.max(o.x0, t),
        b = Math.min(o.x1, t + 864e5);
      if (t > o.x0) o.panels.forEach(p => sv('line', { x1: P1(X(t)), x2: P1(X(t)), y1: p.y0, y2: p.y1, stroke: 'rgb(19 36 28 / 0.12)' }, svg));
      if (X(b) - X(a) >= 44) txt(svg, clamp(X(t + 12 * HOUR), X(a) + 24, X(b) - 24), Hh - 5, dayLabel(t), 'middle', 'dy');
      if (X(t + 864e5) - X(t) >= 200)
        [6, 18].forEach(hr => {
          const m = t + hr * HOUR;
          if (m > o.x0 + 2 * HOUR && m < o.x1 - 2 * HOUR) txt(svg, X(m), Hh - 5, hr === 6 ? '6 am' : '6 pm', 'middle', 'ax');
        });
    }
    o.panels.forEach(p => {
      const pad = p.pad != null ? p.pad : 10,
        Y = v => p.y0 + pad + ((p.hi - v) / (p.hi - p.lo || 1)) * (p.h - 2 * pad);
      {
        const tt = txt(svg, 0, p.y0 - 8, p.title, 'start', 'pt');
        if (p.note) {
          const nt = txt(svg, Wd, p.y0 - 8, p.note, 'end', 'ax'),
            clash = () => {
              try {
                return tt.getComputedTextLength() + nt.getComputedTextLength() + 12 > Wd;
              } catch (e) {
                return false;
              }
            };
          if (clash() && p.short) setText(tt, p.short);
          if (clash()) nt.remove();
        }
      }
      (p.ticks || []).forEach(v => {
        const yy = Y(v);
        sv('line', { x1: gl, x2: xr, y1: P1(yy), y2: P1(yy), stroke: 'rgb(19 36 28 / 0.06)' }, svg);
        txt(svg, gl - 6, yy + 4, (p.fmt || (q => q + '°'))(v), 'end', 'ax');
      });
      sv('line', { x1: gl, x2: xr, y1: p.y1 + 0.5, y2: p.y1 + 0.5, stroke: 'rgb(19 36 28 / 0.14)' }, svg);
      const ends = [];
      p.draw({
        svg,
        X,
        Y,
        gl,
        xr,
        p,
        halo,
        line(pts, attrs, name) {
          const P = pts.filter(q => q[1] != null).map(q => [X(q[0]), Y(q[1])]);
          if (P.length < 2) return;
          sv('path', Object.assign({ d: monoPath(P), fill: 'none', 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, attrs), svg);
          if (name) ends.push({ y: P[P.length - 1][1], name, col: attrs.stroke });
        },
        end(v, name, col) {
          ends.push({ y: Y(v), name, col });
        },
        shade(ms, half, fill, op) {
          const a = Math.max(gl, X(ms) - half),
            b = Math.min(xr, X(ms) + half);
          if (b > a) sv('rect', { x: P1(a), y: p.y0, width: P1(b - a), height: p.h, fill, opacity: op }, svg);
        },
        mark(ms, v, s, below) {
          return halo(txt(svg, clamp(X(ms), gl + 14, xr - 14), Y(v) + (below ? 16 : -8), s, 'middle', 's'));
        }
      });
      ends.sort((a, b) => a.y - b.y);
      ends.forEach(e => {
        e.y = clamp(e.y, p.y0 + 6, p.y1 - 4);
      });
      for (let i = 1; i < ends.length; i++) if (ends[i].y - ends[i - 1].y < 14) ends[i].y = ends[i - 1].y + 14;
      const over = ends.length ? ends[ends.length - 1].y - (p.y1 - 3) : 0;
      if (over > 0)
        ends.forEach(e => {
          e.y -= over;
        });
      ends.forEach(e => {
        const t = txt(svg, xr + 7, e.y + 4, e.name, 'start', 'el');
        if (e.col) t.style.fill = e.col;
      });
    });
    const api = { msAt: x => clamp(o.x0 + ((x - gl) / (xr - gl || 1)) * (o.x1 - o.x0), o.x0, o.x1) },
      pg = sv('g', { opacity: 0 }, svg);
    const pl = sv('line', { x1: 0, x2: 0, y1: P0.y0, y2: PN.y1, stroke: 'var(--flag)', 'stroke-width': 1.5 }, pg);
    api.setPlayhead = ms => {
      const on = Math.abs(ms - Date.now()) > 3 * 60000 && ms >= o.x0 && ms <= o.x1;
      pg.setAttribute('opacity', on ? 1 : 0);
      if (on) {
        pl.setAttribute('x1', P1(X(ms)));
        pl.setAttribute('x2', P1(X(ms)));
      }
    };
    let tip = box.querySelector('.cl-tip');
    if (!tip) {
      tip = box.appendChild(el('div', 'cl-tip'));
      tip.setAttribute('aria-hidden', 'true');
    }
    tip.classList.remove('on');
    api.hover = x => {
      const ms = api.msAt(x);
      clr(tip);
      o.tip(tip, ms);
      tip.classList.add('on');
      const tw2 = tip.offsetWidth,
        xx = X(ms);
      let tx = xx + 12;
      if (tx + tw2 > Wd - 2) tx = xx - 12 - tw2;
      tip.style.left = P1(Math.max(2, tx)) + 'px';
      tip.style.top = '0px';
    };
    api.unhover = () => tip.classList.remove('on');
    return api;
  }
  /* the 48 hours outside, three rows on one axis: temperature and dew point, wind, cloud */
  function drawWxStrip(box) {
    const now = Date.now(),
      rows = WX.rows.filter(r => r.ms >= now - 2 * HOUR);
    if (!box.clientWidth) return null;
    if (rows.length < 2) return chartEmpty(box, 'No forecast yet');
    const x0 = Math.max(rows[0].ms, now - HOUR),
      x1 = rows[rows.length - 1].ms,
      phone = box.clientWidth < 440,
      half = (box.clientWidth - 110) / Math.max(1, (x1 - x0) / HOUR) / 2;
    const tv = [32];
    rows.forEach(r => {
      if (r.tempF != null) tv.push(r.tempF);
      if (r.dewF != null) tv.push(r.dewF);
    });
    const R = wxRange(tv, 18);
    const tr = rows.filter(r => r.tempF != null && r.ms >= x0),
      mx = tr.length ? tr.reduce((a, b) => (b.tempF > a.tempF ? b : a)) : null,
      mn = tr.length ? tr.reduce((a, b) => (b.tempF < a.tempF ? b : a)) : null;
    const pkOf = r => Math.max(r.windMph || 0, r.gustMph || 0),
      wr = rows.filter(r => r.windMph != null),
      pk = wr.length ? wr.reduce((a, b) => (pkOf(b) > pkOf(a) ? b : a)) : null,
      wmax = Math.max(20, Math.ceil((pk ? pkOf(pk) : 0) / 10) * 10);
    const sk = rows.filter(r => r.skyPct != null);
    const at = (ms, k) => {
      const r = WX.rows.filter(q => q[k] != null);
      for (let i = 0; i < r.length - 1; i++)
        if (r[i].ms <= ms && r[i + 1].ms >= ms) return lerp(r[i][k], r[i + 1][k], (ms - r[i].ms) / (r[i + 1].ms - r[i].ms || 1));
      return null;
    };
    const panels = [
      {
        title: 'Temperature and dew point',
        h: phone ? 156 : 176,
        lo: R.lo,
        hi: R.hi,
        ticks: R.ticks,
        draw(c) {
          if (R.lo < 32 && R.hi > 32) {
            const fy = c.Y(32);
            sv(
              'line',
              { x1: c.gl, x2: c.xr, y1: P1(fy), y2: P1(fy), stroke: 'var(--frost)', 'stroke-width': 1, 'stroke-dasharray': '3 3', opacity: 0.85 },
              c.svg
            );
            c.end(32, 'frost 32°', 'var(--frost)');
          }
          c.line(
            rows.map(r => [r.ms, r.dewF]),
            { stroke: 'var(--frost)', 'stroke-width': 1.75, 'stroke-dasharray': '5 3' },
            'dew point'
          );
          c.line(
            rows.map(r => [r.ms, r.tempF]),
            { stroke: 'var(--ink)', 'stroke-width': 2.25 },
            'outside'
          );
          if (mx) c.mark(mx.ms, mx.tempF, Math.round(mx.tempF) + '°');
          if (mn && mn !== mx) c.mark(mn.ms, mn.tempF, Math.round(mn.tempF) + '°', true);
        }
      }
    ];
    if (wr.length > 1)
      panels.push({
        title: 'Wind',
        note: pk
          ? 'peaks ' +
            Math.round(pk.windMph) +
            ' mph' +
            (pk.gustMph ? ', gusts ' + Math.round(pk.gustMph) : '') +
            ', ' +
            hourText(new Date(pk.ms)) +
            ' ' +
            dayLabel(pk.ms)
          : '',
        h: 50,
        pad: 4,
        lo: 0,
        hi: wmax,
        ticks: [wmax],
        fmt: v => v + '',
        draw(c) {
          const bw = Math.max(1.5, half * 2 - 1.5),
            base = c.Y(0);
          rows.forEach(r => {
            if (r.windMph == null || r.ms < x0) return;
            const x = c.X(r.ms) - bw / 2;
            sv(
              'rect',
              {
                x: P1(Math.max(c.gl, x)),
                y: P1(c.Y(r.windMph)),
                width: P1(bw),
                height: P1(Math.max(1, base - c.Y(r.windMph))),
                rx: 1,
                fill: 'var(--good)',
                opacity: 0.6
              },
              c.svg
            );
            if (r.gustMph != null)
              sv(
                'rect',
                {
                  x: P1(Math.max(c.gl, x)),
                  y: P1(c.Y(r.gustMph) - 1),
                  width: P1(bw),
                  height: 2,
                  fill: r.gustMph >= WXK.gustMph ? 'var(--warn)' : 'var(--ink-2)',
                  opacity: r.gustMph >= WXK.gustMph ? 1 : 0.55
                },
                c.svg
              );
          });
          c.end(wmax * 0.5, 'mph', 'var(--muted)');
        }
      });
    if (rows.some(r => r.rh != null))
      panels.push({
        title: 'Humidity and chance of rain',
        h: 64,
        pad: 5,
        lo: 0,
        hi: 100,
        ticks: [50],
        fmt: v => v + '%',
        draw(c) {
          const bw = Math.max(1.5, half * 2 - 1.5),
            base = c.Y(0);
          rows.forEach(r => {
            if (!r.popPct || r.ms < x0) return;
            sv(
              'rect',
              {
                x: P1(Math.max(c.gl, c.X(r.ms) - bw / 2)),
                y: P1(c.Y(r.popPct)),
                width: P1(bw),
                height: P1(Math.max(1, base - c.Y(r.popPct))),
                rx: 1,
                fill: 'var(--frost)',
                opacity: 0.55
              },
              c.svg
            );
          });
          c.line(
            rows.map(r => [r.ms, r.rh]),
            { stroke: 'var(--ink-2)', 'stroke-width': 1.75 },
            'humidity'
          );
          if (rows.some(r => (r.popPct || 0) > 0)) c.end(8, 'rain', 'var(--frost)');
        }
      });
    if (sk.length > 1)
      panels.push({
        title: 'Cloud cover',
        h: 30,
        pad: 3,
        lo: 0,
        hi: 100,
        ticks: [],
        draw(c) {
          const P = sk.filter(r => r.ms >= x0 - HOUR).map(r => [Math.max(c.gl, c.X(r.ms)), c.Y(r.skyPct)]);
          if (P.length < 2) return;
          sv(
            'path',
            {
              d: monoPath(P) + 'L' + P1(P[P.length - 1][0]) + ',' + P1(c.Y(0)) + 'L' + P1(P[0][0]) + ',' + P1(c.Y(0)) + 'Z',
              fill: 'var(--muted)',
              opacity: 0.38
            },
            c.svg
          );
          const l = sk[sk.length - 1];
          c.end(50, Math.round(l.skyPct) + '%', 'var(--muted)');
        }
      });
    return stackChart(box, {
      x0,
      x1,
      aria: 'Outside temperature and dew point, wind and cloud, the next 48 hours, forecast',
      panels,
      tip(tip, ms) {
        const r = wxNear(ms),
          v = at(ms, 'tempF');
        tip.appendChild(el('b', null, v == null ? '–' : Math.round(v) + '°F'));
        tip.appendChild(el('span', 'cl-tip-f', 'forecast'));
        tip.appendChild(el('span', null, clockOf(ms)));
        if (r) {
          if (r.dewF != null) tip.appendChild(el('span', null, 'dew point ' + Math.round(r.dewF) + '°F'));
          const wd = wxWind(r.windMph, r.windDir, r.gustMph);
          if (wd) tip.appendChild(el('span', null, 'wind ' + wd));
          if (r.rh != null) tip.appendChild(el('span', null, 'humidity ' + Math.round(r.rh) + '%'));
          if (r.skyPct != null) tip.appendChild(el('span', null, 'cloud ' + Math.round(r.skyPct) + '%'));
          if (r.popPct) tip.appendChild(el('span', null, 'rain ' + r.popPct + '%'));
        }
      }
    });
  }

  root.LRFClimateCharts = {
    DAMP,
    COLD,
    COLDD,
    INK,
    MUTED,
    ico,
    ring,
    verdict,
    tempRing,
    outNow,
    oldRead,
    readAgo,
    ReadAgo,
    nearNow,
    eqNow,
    chipRow,
    drawDay,
    drawNight,
    drawRh,
    drawWeek,
    drawGas,
    drawSpark,
    drawWxStrip
  };
})(typeof window !== 'undefined' ? window : globalThis);
