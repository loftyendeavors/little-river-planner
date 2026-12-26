/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* What the Climate page is drawn with: the sun over the farm, the forecast, and every figure at the hour the page stands at. Moved from
 * the owner's Houses page (Dec 16, 2026, #505), where it was tuned on his own houses. The readings are js/houses.js's; the parts are
 * drawn by js/climatecharts.js, js/climatescene.js and js/climateview.js. It keeps nothing and asks for nothing.
 */
(function (root) {
  'use strict';
  const H = root.LRFHouses;
  // what is drawn from: set() puts it here, and the others read it through the getters at the foot
  let S = { houses: {}, days: {}, outside: null },
    W = null,
    OUT = [];
  const WX = { rows: [], long: [], fc: {}, out: null, strip: null };
  /* ---------- the houses, and the line of each figure through time ---------- */
  const TL = {};
  const pad2 = n => String(n).padStart(2, '0');
  /** Take what was read: the houses and their days (LRFHouses.shape) and the forecast (/houses/weather, or null). */
  function set(shaped, weather) {
    S = { houses: shaped.houses, days: shaped.days, outside: outsideRead(shaped.days) };
    W = weather || null;
    buildTL();
  }
  /* outside, as the houses' hours carry it: the airport's hourly reading, newest first */
  function outsideRead(days) {
    let best = null;
    for (const byDate of Object.values(days)) {
      for (const day of Object.values(byDate)) {
        for (const p of day.points) {
          const ms = pointMs(day.date, p.t);
          if (p.outF != null && ms <= Date.now() && (!best || ms > best.at)) best = { v: p.outF, at: ms, src: 'reading' };
        }
      }
    }
    return best;
  }
  function pointMs(date, t) {
    const [y, m, d] = date.split('-').map(Number),
      [hh, mm] = t.split(':').map(Number);
    return new Date(y, m - 1, d, hh, mm).getTime();
  }
  function money(v) {
    return '$' + Math.round(v || 0);
  }
  const sortedHouses = () => Object.values(S.houses).sort((a, b) => a.order - b.order);
  const shortName = H.short;
  const hasHum = h => h.sensors.humidity;
  /* every reading the page holds for a house, oldest first */
  function measured(h) {
    const out = [];
    for (const day of Object.values(S.days[h.id] || {})) {
      for (const p of day.points) out.push({ ...p, ms: pointMs(day.date, p.t), vpdKpa: p.rh == null ? null : H.vpd(p.tempF, p.rh), dewF: p.rh == null ? null : H.dewPoint(p.tempF, p.rh) });
    }
    return out.sort((a, b) => a.ms - b.ms);
  }
  function buildTL() {
    const now = Date.now();
    for (const id of Object.keys(TL)) delete TL[id];
    WX.long = wxRows(W);
    WX.rows = WX.long.filter(r => r.ms <= now + 48 * HOUR);
    WX.out = wxOutNow(S.outside, W, WX.rows, now);
    WX.fc = {};
    OUT = [];
    for (const h of sortedHouses()) {
      const n = h.now || {},
        at = Date.parse(n.at) || now;
      if (h.now && WX.rows.length) WX.fc[h.id] = wxInsideModel(wxHouseParams(h), WX.rows);
      const pts = measured(h)
        .filter(p => p.ms >= now - 25 * HOUR && p.ms < at - 10 * 60000)
        .map(p => ({ src: 'm', ...p }));
      pts.push({ ms: at, tempF: n.tempF, rh: n.rh, vpdKpa: n.vpdKpa, dewF: n.rh == null ? null : H.dewPoint(n.tempF, n.rh), setF: n.setF, heatOn: n.heatOn, ventPct: n.ventPct, coolOn: n.coolOn, outF: WX.out ? WX.out.v : null, src: 'n' });
      const ahead = (WX.fc[h.id] || []).filter(p => p.ms > Math.max(at + 10 * 60000, now - 30 * 60000));
      for (const p of ahead) pts.push({ src: 'f', ...p });
      TL[h.id] = { pts, at, hasFc: ahead.length > 0 };
      if (!OUT.length) OUT = pts.filter(p => p.outF != null).map(p => ({ ms: p.ms, v: p.outF, fc: p.src === 'f' }));
    }
    /* the weather's hours fill what the houses' own points leave: past hours are history, the rest forecast */
    for (const r of WX.long) {
      if (r.tempF != null && !OUT.some(p => Math.abs(p.ms - r.ms) < 40 * 60000)) OUT.push({ ms: r.ms, v: r.tempF, fc: r.ms > now, wx: true });
    }
    OUT.sort((a, b) => a.ms - b.ms);
    if (!OUT.length && WX.out) OUT = [{ ms: now, v: WX.out.v }];
  }
  /* ---------- the set point through the day ---------- */
  const minutesOf = s => {
    const m = /^(\d{1,2}):(\d{2})/.exec(String(s || ''));
    return m ? +m[1] * 60 + +m[2] : null;
  };
  /** What the house is set to at a time: as it was read; the reading's own now; ahead, the controller's programme. Null when not known. */
  function setAt(h, ms) {
    const tl = TL[h.id];
    if (!tl || !h.now) return null;
    if (ms <= tl.at) {
      let last = null;
      for (const p of tl.pts) if (p.src !== 'f' && p.setF != null && (p.ms <= ms || !last)) last = p;
      return last ? last.setF : h.now.setF;
    }
    if (ms <= Date.now() + 5 * 60000) return h.now.setF;
    const on = programmeAt(h, ms);
    return on === null ? h.now.setF : on;
  }
  /** The stages of the controller's day, earliest first: [minute it starts, its set point, which]. draft: set points not sent yet, by name, and `start` for when a stage starts. */
  function stagesOf(h, draft) {
    const { set, stageStart } = h.controller,
      f = { ...set, ...draft },
      s = { ...stageStart, ...(draft && draft.start) };
    return ['dif', 'day', 'nite'].map(k => [minutesOf(s[k]), f[k], k]).filter(q => q[0] != null && isNum(q[1])).sort((a, b) => a[0] - b[0]);
  }
  /** What the programme asks for at a time of day; null when the reading carried none. */
  function programmeAt(h, ms, draft) {
    const stages = stagesOf(h, draft);
    if (!stages.length) return null;
    const d = new Date(ms),
      m = d.getHours() * 60 + d.getMinutes();
    return (stages.filter(q => q[0] <= m).pop() || stages[stages.length - 1])[1];
  }
  /* where the controller brings its heat on. It is an offset the readings do not carry, so the model's own figure: 2 °F under */
  const heatPoint = h => (h.now && isNum(h.now.setF) ? h.now.setF - WXK.heatUnderSetF : null);
  /* and at an hour ahead, by the stage the programme will be in */
  const heatPointAt = (h, ms) => {
    const set = setAt(h, ms);
    return isNum(set) ? set - WXK.heatUnderSetF : null;
  };
  /** A heater on a thermostat of its own, from the house's record: what it starts or holds at, and what to call it. */
  function otherHeat(h) {
    const backup = ((h.plan && h.plan.heaters) || []).find(x => x.role === 'backup' && isNum(x.startsAtF));
    if (h.ownThermostatF != null) return { atF: h.ownThermostatF, name: 'Boiler thermostat', says: 'Keeps it at about ' + h.ownThermostatF + '°F' };
    return backup ? { atF: backup.startsAtF, name: 'Backup heater', says: 'Starts at ' + backup.startsAtF + '°F' } : null;
  }
  function valuesAt(h, ms) {
    const tl = TL[h.id];
    if (!tl) return null;
    /* between the last read and the clock's now the reading stands; nothing is modelled into the gap */
    const n = h.now || {},
      held = ms > tl.at && ms <= Date.now() + 3 * 60000,
      near = held || Math.abs(ms - tl.at) < 12 * 60000;
    const v = { temp: at(tl.pts, ms, 'tempF'), rh: at(tl.pts, ms, 'rh'), fc: !held && ms > tl.at + 5 * 60000 };
    if (near) {
      v.temp = n.tempF;
      v.rh = n.rh;
      v.heat = !!n.heatOn;
    } else if (ms < tl.at) {
      /* as read during that hour */
      const last = tl.pts.filter(p => p.src === 'm' && p.ms <= ms && ms - p.ms < 90 * 60000).pop();
      v.heat = !!last && last.heatOn;
      v.vent = last ? last.ventPct : null;
      v.cool = last ? last.coolOn : null;
    } else {
      /* ahead, the heat is worked out from the estimate of the air; what the vents and fans will do is not */
      const hpt = heatPointAt(h, ms);
      v.heat = v.temp != null && hpt != null && v.temp <= hpt + 2;
      v.vent = null;
      v.cool = null;
    }
    if (near) {
      v.vent = n.ventPct ?? null;
      v.cool = n.coolOn ?? null;
    }
    v.dew = v.temp == null || v.rh == null ? null : H.dewPoint(v.temp, v.rh);
    return v;
  }
  /* a day's low, high and heat, from its hours; nothing for a day the service has no hours of */
  function dayStats(h, ms) {
    const doc = (S.days[h.id] || {})[dateKey(new Date(ms))];
    return doc ? { min: doc.minF, max: doc.maxF, hh: doc.heaterHours, usd: doc.usd } : { min: null, max: null, hh: null, usd: null };
  }
  /* tonight at this house: from the controller's night stage to its day stage, or the next one when it is already day; and at least until an
     hour past sunrise, because a house that goes back to a lower day set point in the dark is coldest then */
  function tonight(h) {
    const s = h.controller.stageStart,
      nite = minutesOf(s.nite) == null ? 18 * 60 : minutesOf(s.nite),
      day = minutesOf(s.day) == null ? 6 * 60 : minutesOf(s.day),
      now = Date.now(),
      today = new Date(now);
    const span = k => {
      const a = new Date(today.getFullYear(), today.getMonth(), today.getDate() + k, 0, nite),
        b = new Date(today.getFullYear(), today.getMonth(), today.getDate() + k + 1, 0, day);
      return [Math.max(a.getTime(), now), Math.max(b.getTime(), (wxSunTimes(b.getTime()).rise || 0) + HOUR)];
    };
    return span(-1)[1] > now ? span(-1) : span(0);
  }
  /* ---------- the model of the air inside ----------
     The constants, in one place, to be tuned once the houses' own readings are compared with it. */
  const WXK = {
    gainF: { poly: 22, glass: 26 }, // °F the sun lifts a closed house over outside at a clear winter noon
    winterNoonSin: 0.42, // sine of the sun's height at noon in December here (about 25°): that counts as one
    skyCut: 0.75, // a full overcast takes away 75% of the sun's gain
    nightOverOutF: 3, // a closed house with the heat off sits about 3 °F over outside
    heatUnderSetF: 2, // the heat comes on about 2 °F under the set point
    lagH: 2, // the house follows the model with a 2-hour lag
    blendH: 2, // from the latest reading to the model over the first 2 hours
    frostF: 32,
    nearFrostF: 36,
    gustMph: 35,
    windMph: 25,
    rainPct: 60
  };
  /* what the model needs to know about a house */
  function wxHouseParams(h, draft) {
    const other = otherHeat(h),
      setF = ms => {
        const on = programmeAt(h, ms, draft);
        return on === null ? h.now.setF : on;
      };
    return {
      setF,
      glass: /glass/i.test((h.plan && h.plan.cover) || h.structure),
      startMs: Date.parse(h.now.at),
      startT: h.now.tempF,
      backupF: other ? other.atF : null,
      // the doors as they are marked to stand at a time (#1118, js/climatehand.js); null where nothing is marked
      doors: r => (doorsAt ? doorsAt(h.id, r) : null)
    };
  }
  let doorsAt = null;   // set by the page: (house id, forecast hour) -> { air: LRFCore.doorAir(), size, therms } or null
  /* inside air, hour by hour, from the outside forecast: an estimate, not yet checked against the houses, and always said as one */
  function wxInsideModel(p, rows) {
    const gain = p.glass ? WXK.gainF.glass : WXK.gainF.poly,
      pts = [];
    let ema = null,
      prev = null;
    for (const r of rows) {
      if (r.tempF == null) continue;
      const sky = r.skyPct == null ? 50 : r.skyPct;
      let to = r.tempF + WXK.nightOverOutF;
      if (!wxIsNight(r.ms)) to = Math.max(to, r.tempF + gain * wxSunFactor(r.ms) * (1 - (WXK.skyCut * sky) / 100));
      const set = p.setF(r.ms), unheated = to;
      if (isNum(set)) to = Math.max(to, set - WXK.heatUnderSetF / 2); // the heater cycles between coming on and the set point
      if (p.backupF != null) to = Math.max(to, p.backupF); // a heater on its own thermostat holds the house there whatever the controller does
      // both doors open with the wind known: the air going through thins the sun's lift and can be more than the heater makes up
      const doors = r.ms > p.startMs && p.doors ? p.doors(r) : null, air = doors && doors.air;
      if (air && air.state === 'both' && air.cfm) {
        const held = Math.max(isNum(set) ? set - WXK.heatUnderSetF / 2 : -Infinity, p.backupF ?? -Infinity);
        const open = root.LRFCore.insideWithDoors({ outF: r.tempF, unheatedF: unheated, heldF: isNum(held) ? held : null, cfm: air.cfm.mid, size: doors.size, therms: doors.therms });
        if (open !== null) to = open;
      }
      ema = ema == null ? to : ema + (to - ema) * (1 - Math.exp(-(r.ms - prev) / HOUR / WXK.lagH));
      prev = r.ms;
      if (r.ms <= p.startMs) continue;
      const w = clamp((r.ms - p.startMs) / (WXK.blendH * HOUR), 0, 1);
      pts.push({ ms: r.ms, tempF: Math.round(lerp(p.startT, ema, w) * 10) / 10, outF: r.tempF, ...(air && { door: air.state, cfm: air.cfm ? air.cfm.mid : null, doorWhy: air.why }) });
    }
    return pts;
  }
  /* outside now: the houses' own outside reading when it is the newest; else the forecast hour nearest now; else the station */
  function wxOutNow(read, w, rows, nowMs) {
    const st = read && nowMs - read.at < 3 * HOUR ? read : null;
    const stn = w && w.now && w.now.tempF != null ? { v: +w.now.tempF, at: Date.parse(w.now.at) || 0, src: 'station' } : null;
    if (stn && nowMs - stn.at < 3 * HOUR && (!st || stn.at > st.at)) return stn;
    if (st) return st;
    let best = null;
    for (const r of rows) {
      const off = Math.abs(r.ms - nowMs);
      if (r.tempF != null && off <= 45 * 60000 && (!best || off < Math.abs(best.at - nowMs))) best = { v: r.tempF, at: r.ms, src: 'forecast' };
    }
    return best;
  }
  /* " at 7:56 am" when the outside figure for this time is a reading more than 20 minutes old */
  function outAge(ms) {
    const lm = outHeld(ms);
    if (!lm) return '';
    const t = WX.out && WX.out.src !== 'forecast' && WX.out.v === lm.v ? WX.out.at : lm.ms;
    return Date.now() - t > 20 * 60000 ? ' at ' + hourText(new Date(t)) : '';
  }
  /* ---------- a house in words ---------- */
  /** What the air is doing and the next thing to expect: { text, sub }. */
  function headline(h) {
    if (H.isSilent(h, Date.now())) return { text: h.now ? 'No reading for over three hours.' : 'No reading from this house.', sub: '' };
    const F = factsOf(h),
      next = eventOf(F);
    return { text: leadOf(F) + (next ? ' ' + next : ''), sub: H.nightWords(h, Date.now()) };
  }
  function factsOf(h) {
    const tl = TL[h.id],
      n = h.now,
      read = tl.pts.filter(p => p.src !== 'f'),
      T3 = at(read, tl.at - 3 * HOUR, 'tempF');
    return {
      T: n.tempF,
      setF: n.setF,
      slope: T3 == null ? null : (n.tempF - T3) / 3,
      T2: tl.hasFc ? at(tl.pts, tl.at + 2 * HOUR, 'tempF') : null,
      night: isNightAt(tl.at),
      hpAt: ms => heatPointAt(h, ms),
      heatOn: n.heatOn,
      f24: tl.pts.filter(p => p.src === 'f' && p.ms > Date.now() && p.ms <= tl.at + 24 * HOUR)
    };
  }
  function leadOf(F) {
    const T = Math.round(F.T),
      in2 = Math.round(F.T2) + '°F in two hours.',
      d2 = F.T2 != null ? F.T2 - F.T : null,
      s = F.slope;
    if (isNum(F.setF) && F.T < F.setF - H.UNDER) return 'Cold at ' + T + '°F, under the ' + F.setF + '°F set point.';
    if (d2 != null && d2 <= -6) return 'Cooling fast: about ' + in2;
    if (d2 != null && d2 >= 6) return 'Warming fast: about ' + in2;
    if (s != null && s >= 2 && d2 != null && d2 <= 1) return (F.night ? 'Topping out at ' : "Near today's peak at ") + T + '°F.';
    if (s != null && s <= -2 && d2 != null && d2 >= -1) return 'Levelling off at ' + T + '°F.';
    if (s != null && s >= 1.5) return 'Warming: ' + T + '°F, up ' + Math.round(s) + '° an hour.';
    if (s != null && s <= -1.5) return 'Cooling: ' + T + '°F, down ' + Math.round(-s) + '° an hour.';
    if (d2 != null && d2 >= 3) return 'Warming slowly, about ' + in2;
    if (d2 != null && d2 <= -3) return 'Cooling slowly, about ' + in2;
    if (F.heatOn) return 'Holding at ' + T + '°F with the heater on.';
    return 'Steady at ' + T + '°F.';
  }
  /* the next notable thing in the coming 24 hours, by the estimate of the air inside and the forecast outside */
  function eventOf(F) {
    if (F.f24.length) {
      const turn = F.f24.find(p => {
        const hp = F.hpAt(p.ms);
        return hp !== null && (F.heatOn ? p.tempF > hp + 2 : p.tempF <= hp + 2);
      });
      if (turn) return 'The heater should ' + (F.heatOn ? 'stop ' : 'start ') + whenWords(turn.ms) + '.';
    }
    const frost = F.f24.filter(p => p.outF <= 32);
    if (!frost.length) return '';
    return 'Frost outside from ' + whenWords(frost[0].ms).replace(/^around /, '') + ', down to about ' + Math.round(minOf(frost.map(p => p.outF))) + '°F.';
  }
  const ventCmd = h => (h.now && h.now.ventPct) || 0;
  const heatOnNow = h => !!h.now && h.now.heatOn;
  const fansOnNow = h => !!h.now && h.now.coolOn === true;
  const readingAgeMin = h => H.age(h, Date.now());
  function viewName(h) {
    const s = shortName(h);
    return /\b(gh|greenhouse|tunnel|house)\b/i.test(s) ? s : 'House ' + s;
  }
  /**
   * What tonight asks of a house's heat, by the estimate of the air inside: { by: 'controller' | 'other' | '', ms, lowF, lowMs }; null with no
   * forecast for it. draft: set points not sent yet, to see what they would do.
   */
  function heatTonight(h, draft) {
    const [a, b] = tonight(h),
      ahead = draft ? (h.now && WX.rows.length ? wxInsideModel(wxHouseParams(h, draft), WX.rows) : []) : TL[h.id].pts.filter(p => p.src === 'f'),
      pts = ahead.filter(p => p.ms >= a && p.ms < b),
      point = ms => (draft ? programmeAt(h, ms, draft) - WXK.heatUnderSetF : heatPointAt(h, ms));
    if (!pts.length) return null;
    const other = otherHeat(h),
      low = pts.reduce((x, p) => (p.tempF < x.tempF ? p : x)),
      end = { lowF: low.tempF, lowMs: low.ms };
    const first = other ? pts.find(p => p.outF + WXK.nightOverOutF < other.atF && !(other.atF <= point(p.ms))) : null;
    const turn = pts.find(p => {
      const hp = point(p.ms);
      return hp !== null && p.tempF <= hp + 2;
    });
    if (first && !(turn && turn.ms < first.ms)) return { by: 'other', ms: first.ms, other, ...end };   // whichever is called on first
    return turn ? { by: 'controller', ms: turn.ms, ...end } : { by: '', ...end };
  }
  /** What the doors marked open add to tonight's main heat: { therms (null where it cannot be worked out), why: 'wind' | 'size' |
   * 'one' | null }; null where no door is marked open for the night, or there is no forecast. An estimate. */
  function doorNight(h) {
    const [a, b] = tonight(h), pts = ((TL[h.id] || {}).pts || []).filter(p => p.src === 'f' && p.ms >= a && p.ms < b);
    const open = pts.filter(p => p.door === 'both' || p.door === 'one');
    if (!open.length) return null;
    const called = p => {
      const hp = heatPointAt(h, p.ms);
      return hp !== null && p.tempF <= hp + 2;
    };
    /* an hour with the doors shut adds nothing; one with them not said is not known */
    const therms = root.LRFCore.doorTherms(pts.map(p => ({ inF: p.tempF, outF: p.outF, cfm: !p.door || p.door === 'shut' ? 0 : p.cfm, called: called(p) })), { therms: h.gas && h.gas.thermsPerHour });
    return { therms, why: therms !== null ? null : open.some(p => p.door === 'one') ? 'one' : (open.find(p => p.doorWhy) || {}).doorWhy || 'wind' };
  }
  /** The last day of a house, from its hours: the 24-hour average, and how many of its hours the air was damp. Null with under 12 hours read. */
  function lastDay(h, damp) {
    const now = Date.now(),
      pts = measured(h).filter(p => p.ms > now - 25 * HOUR && p.ms <= now).slice(-24);
    if (pts.length < 12) return null;
    const wet = pts.filter(p => p.rh != null);
    return {
      meanF: pts.reduce((x, p) => x + p.tempF, 0) / pts.length,
      hours: wet.length,
      damp: wet.filter(p => p.rh > damp).length
    };
  }

  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function clr(n) {
    while (n.firstChild) n.removeChild(n.firstChild);
    return n;
  }
  const HOUR = 3600000,
    NS = 'http://www.w3.org/2000/svg';
  const num = (v, d) => (v == null || isNaN(v) ? '–' : Number(v).toFixed(d == null ? 0 : d));
  const dateKey = d => d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)),
    lerp = (a, b, t) => a + (b - a) * t;
  const RM = window.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  function sv(tag, attrs, parent) {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }
  function txt(parent, x, y, s, anchor, cls) {
    const t = sv('text', { x: (+x).toFixed(1), y: (+y).toFixed(1) }, parent);
    if (anchor) t.setAttribute('text-anchor', anchor);
    if (cls) t.setAttribute('class', cls);
    t.textContent = s;
    return t;
  }
  const P1 = v => (+v).toFixed(1);
  const minOf = a => (a.length ? Math.min.apply(null, a) : null),
    maxOf = a => (a.length ? Math.max.apply(null, a) : null);
  function at(pts, ms, key) {
    let a = null,
      b = null;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      if (p[key] == null) continue;
      if (p.ms <= ms) a = p;
      else {
        b = p;
        break;
      }
    }
    const GAP = 100 * 60000;
    if (a && b) return lerp(a[key], b[key], (ms - a.ms) / (b.ms - a.ms || 1));
    if (a && ms - a.ms < GAP) return a[key];
    if (b && b.ms - ms < GAP) return b[key];
    return null;
  }
  function outHeld(ms) {
    const nowC = Date.now();
    if (ms > nowC + 3 * 60000) return null;
    let lm = null;
    OUT.forEach(p => {
      if (!p.fc && !p.wx && p.ms <= nowC) lm = p;
    });
    return lm && ms >= lm.ms && nowC - lm.ms < 3 * HOUR ? lm : null;
  }
  function outAt(ms) {
    const lm = outHeld(ms);
    return lm ? lm.v : at(OUT, ms, 'v');
  }
  /* a day's low, high and gas: the robot's summary where there is one, otherwise worked out from the points; a day to come from the forecast */
  function dayStart(ms) {
    const d = new Date(ms);
    d.setHours(0, 0, 0, 0);
    return d.getTime();
  }
  /* ---------- the sun (Osterville, 41.63 N) ---------- */
  const LAT = 41.63,
    LON = -70.39,
    RAD = Math.PI / 180;
  function sun(ms) {
    const n = (ms - 946728000000) / 864e5;
    const L = (280.46 + 0.9856474 * n) % 360,
      g = ((357.528 + 0.9856003 * n) % 360) * RAD;
    const lam = (L + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD,
      eps = (23.439 - 4e-7 * n) * RAD;
    const gmst = (((18.697374558 + 24.06570982441908 * n) % 24) + 24) % 24,
      lst = (gmst * 15 + LON) * RAD;
    const ra = Math.atan2(Math.cos(eps) * Math.sin(lam), Math.cos(lam)),
      dec = Math.asin(Math.sin(eps) * Math.sin(lam));
    const H = lst - ra,
      la = LAT * RAD;
    const alt = Math.asin(Math.sin(la) * Math.sin(dec) + Math.cos(la) * Math.cos(dec) * Math.cos(H));
    const az = Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(la) - Math.tan(dec) * Math.cos(la)) + Math.PI;
    return { alt: alt / RAD, az: az / RAD };
  }
  /* night spans [start, end] between two times, sun below 3° under the horizon, to a quarter hour */
  function nights(x0, x1) {
    const out = [];
    let s0 = null;
    const step = HOUR / 4;
    for (let t = x0; t <= x1 + step; t += step) {
      const dark = t <= x1 && sun(t).alt < -3;
      if (dark && s0 == null) s0 = t;
      if (!dark && s0 != null) {
        out.push([s0, Math.min(t, x1)]);
        s0 = null;
      }
    }
    return out;
  }
  function wxWeekday(ms) {
    return new Date(ms).toLocaleDateString([], { weekday: 'long' });
  }
  /* "today", "tonight", or the weekday */
  function wxDayWord(ms, nowMs) {
    return dayStart(ms) === dayStart(nowMs) ? (new Date(ms).getHours() >= 17 ? 'tonight' : 'today') : wxWeekday(ms);
  }
  /* a span of hours in words: "4 am to 5 am Sunday", "9 pm to 7 am tonight", "9 pm Sunday to 7 am Monday" */
  function wxSpan(a, b, nowMs) {
    const sameDay = dayStart(a) === dayStart(b - 1);
    if (sameDay) return hourText(new Date(a)) + ' to ' + hourText(new Date(b)) + ' ' + wxDayWord(a, nowMs);
    if (new Date(a).getHours() >= 17 && new Date(b).getHours() <= 10 && b - a <= 16 * 3600000)
      return hourText(new Date(a)) + ' to ' + hourText(new Date(b)) + ' ' + (dayStart(a) === dayStart(nowMs) ? 'tonight' : wxWeekday(a) + ' night');
    return hourText(new Date(a)) + ' ' + wxDayWord(a, nowMs) + ' to ' + hourText(new Date(b)) + ' ' + wxDayWord(b, nowMs);
  }
  /* runs of consecutive hours that pass a test: [{ a, b, rows }] with b one hour after the last row */
  function wxRuns(rows, test) {
    const out = [];
    let cur = null;
    rows.forEach(r => {
      if (test(r)) {
        if (cur && r.ms - cur.last <= 1.5 * HOUR) {
          cur.rows.push(r);
          cur.last = r.ms;
        } else {
          cur = { rows: [r], last: r.ms };
          out.push(cur);
        }
      } else cur = null;
    });
    return out.map(c => ({ a: c.rows[0].ms, b: c.last + HOUR, rows: c.rows }));
  }
  /* the snapshot's hourly table as objects */
  function wxRows(w) {
    if (!w || !Array.isArray(w.hours) || !Array.isArray(w.cols)) return [];
    const ix = {};
    w.cols.forEach((c, i) => {
      ix[c] = i;
    });
    const g = (r, k) => (ix[k] == null || !Array.isArray(r) ? null : r[ix[k]]),
      n = v => (v == null || v === '' || !isFinite(+v) ? null : +v);
    return w.hours
      .map(r => ({
        ms: Date.parse(g(r, 't')),
        tempF: n(g(r, 'tempF')),
        dewF: n(g(r, 'dewF')),
        chillF: n(g(r, 'chillF')),
        windMph: n(g(r, 'windMph')),
        windDir: g(r, 'windDir') == null ? null : String(g(r, 'windDir')),
        gustMph: n(g(r, 'gustMph')),
        skyPct: n(g(r, 'skyPct')),
        popPct: n(g(r, 'popPct')),
        rh: n(g(r, 'rh'))
      }))
      .filter(r => isFinite(r.ms))
      .sort((a, b) => a.ms - b.ms);
  }
  /* sunrise and sunset for the local day holding ms (sun's centre at −0.833°) */
  function wxSunTimes(ms) {
    const d0 = dayStart(ms),
      alt = t => sun(t).alt + 0.833,
      step = 10 * 60000,
      out = { rise: null, set: null };
    for (let t = d0; t < d0 + 864e5; t += step) {
      const a = alt(t),
        b = alt(t + step);
      if (a < 0 !== b < 0) {
        let lo = t,
          hi = t + step;
        for (let i = 0; i < 20; i++) {
          const m = (lo + hi) / 2;
          if (alt(m) < 0 === a < 0) lo = m;
          else hi = m;
        }
        if (a < 0) out.rise = (lo + hi) / 2;
        else out.set = (lo + hi) / 2;
      }
    }
    out.len = out.rise != null && out.set != null ? out.set - out.rise : null;
    return out;
  }
  function wxSunFactor(ms) {
    return Math.max(0, Math.sin((sun(ms).alt * Math.PI) / 180)) / WXK.winterNoonSin;
  }
  function wxIsNight(ms) {
    return sun(ms).alt <= 0;
  }
  /* the weather's own flags, as short lines with the hours */
  function wxFlags(w, rows, nowMs) {
    const out = [],
      H = rows.filter(r => r.ms >= nowMs - 30 * 60000),
      f = v => Math.round(v) + '°F';
    ((w && w.alerts) || []).forEach(a => {
      if (!a || !a.event) return;
      const b = Date.parse(a.to);
      if (b && b < nowMs) return;
      const s = Date.parse(a.from);
      out.push({
        k: 'alert',
        warn: true,
        text: String(a.event) + (s && b ? ', ' + wxSpan(Math.max(s, nowMs), b, nowMs) : ''),
        sub: a.text ? String(a.text) : '',
        a: s || null,
        b,
        name: String(a.event),
        gust: wxGust(a)
      });
    });
    wxRuns(H, r => r.tempF != null && r.tempF <= WXK.nearFrostF).forEach(run => {
      const fr = wxRuns(run.rows, r => r.tempF <= WXK.frostF);
      if (fr.length)
        fr.forEach(x =>
          out.push({
            k: 'frost',
            a: x.a,
            b: x.b,
            text:
              'Frost ' +
              wxSpan(x.a, x.b, nowMs) +
              ', ' +
              f(
                Math.min.apply(
                  null,
                  x.rows.map(r => r.tempF)
                )
              ),
            frost: true
          })
        );
      else
        out.push({
          k: 'near',
          text:
            'Near frost ' +
            wxSpan(run.a, run.b, nowMs) +
            ', ' +
            f(
              Math.min.apply(
                null,
                run.rows.map(r => r.tempF)
              )
            ),
          frost: true
        });
    });
    wxRuns(H, r => (r.gustMph != null && r.gustMph >= WXK.gustMph) || (r.windMph != null && r.windMph >= WXK.windMph)).forEach(x => {
      const g = Math.max.apply(
          null,
          x.rows.map(r => r.gustMph || 0)
        ),
        wv = Math.max.apply(
          null,
          x.rows.map(r => r.windMph || 0)
        );
      out.push({ k: 'wind', warn: true, text: 'High wind ' + wxSpan(x.a, x.b, nowMs) + ', ' + (g ? 'gusts to ' + g + ' mph' : wv + ' mph') });
    });
    wxRuns(H, r => r.popPct != null && r.popPct >= WXK.rainPct).forEach(x =>
      out.push({
        k: 'rain',
        text:
          'Rain likely ' +
          wxSpan(x.a, x.b, nowMs) +
          ', ' +
          Math.max.apply(
            null,
            x.rows.map(r => r.popPct)
          ) +
          '% chance'
      })
    );
    return out;
  }
  /* "Forecast from National Weather Service, made 4:13 pm", and whether it is old */
  function wxSource() {
    if (!W) return null;
    const m = Date.parse(W.madeAt),
      src = /national weather service/i.test(String(W.source || '')) ? 'National Weather Service' : String(W.source || 'the weather service');
    const when = !m ? '' : ', made ' + (dayStart(m) === dayStart(Date.now()) ? '' : dayWord(m) + ' ') + hourText(new Date(m));
    return { text: 'Forecast from ' + src + when, old: !m || Date.now() - m > 12 * HOUR, ahead: WX.rows.some(r => r.ms > Date.now() - 30 * 60000) };
  }
  function wxNear(ms) {
    let b = null;
    WX.rows.forEach(r => {
      if (Math.abs(r.ms - ms) <= 45 * 60000 && (!b || Math.abs(r.ms - ms) < Math.abs(b.ms - ms))) b = r;
    });
    return b;
  }
  function wxWind(mph, dir, gust) {
    if (mph == null) return null;
    if (mph < 1) return 'calm';
    return (dir ? dir + ' ' : '') + Math.round(mph) + ' mph' + (gust ? ', gusts ' + Math.round(gust) : '');
  }
  function wxGust(a) {
    const said = [...String((a && a.text) || '').matchAll(/(\d+)\s*mph/gi)].map(m => +m[1]);   // a wind's own words give the strongest last or not: the largest
    return /gust/i.test(String((a && a.text) || '')) && said.length ? Math.max(...said) : null;
  }
  function wxSkyWord(p) {
    return p == null ? '' : p <= 10 ? 'Clear' : p <= 35 ? 'Mostly clear' : p <= 65 ? 'Partly cloudy' : p <= 85 ? 'Mostly cloudy' : 'Overcast';
  }
  function wxRowAt(ms) {
    let b = null;
    (WX.long || WX.rows).forEach(r => {
      if (Math.abs(r.ms - ms) <= 90 * 60000 && (!b || Math.abs(r.ms - ms) < Math.abs(b.ms - ms))) b = r;
    });
    return b;
  }
  /* where the hour sits in the day: day 0..1 through twilight, gold near sunrise and sunset, frac along the sun's or the moon's arc */
  function wxPhase(ms) {
    const s = wxSunTimes(ms),
      tw = 40 * 60000;
    if (!s.rise || !s.set) return { day: 0.5, gold: 0, frac: 0.5, isDay: true };
    const day = clamp((ms - (s.rise - tw)) / (2 * tw), 0, 1) * clamp((s.set + tw - ms) / (2 * tw), 0, 1),
      gold = Math.max(0, 1 - Math.abs(ms - s.rise) / (75 * 60000), 1 - Math.abs(ms - s.set) / (75 * 60000));
    const isDay = ms >= s.rise && ms <= s.set;
    let frac;
    if (isDay) frac = (ms - s.rise) / (s.set - s.rise);
    else if (ms > s.set) {
      const n = wxSunTimes(ms + 864e5).rise || s.rise + 864e5;
      frac = (ms - s.set) / (n - s.set);
    } else {
      const p = wxSunTimes(ms - 864e5).set || s.set - 864e5;
      frac = (ms - p) / (s.rise - p);
    }
    return { day, gold, frac: clamp(frac, 0, 1), isDay };
  }
  function setText(node, s) {
    if (node.textContent !== s) node.textContent = s;
  }
  function dayWord(ms) {
    const d = dayLabel(ms);
    return /^(Today|Yesterday|Tomorrow)$/.test(d) ? d.toLowerCase() : d;
  }
  function dayLabel(ms) {
    const a = dayStart(Date.now()),
      n = Math.round((dayStart(ms) - a) / 864e5);
    return n === 0 ? 'Today' : n === -1 ? 'Yesterday' : n === 1 ? 'Tomorrow' : new Date(ms).toLocaleDateString([], { weekday: 'short' });
  }
  /* a monotone cubic through the points (Fritsch and Carlson): smooth, and never overshoots a reading */
  function monoPath(P, cont) {
    const n = P.length;
    if (!n) return '';
    let d = (cont ? 'L' : 'M') + P1(P[0][0]) + ',' + P1(P[0][1]);
    if (n === 1) return d;
    const dx = [],
      m = [],
      t = [];
    for (let i = 0; i < n - 1; i++) {
      dx[i] = P[i + 1][0] - P[i][0];
      m[i] = dx[i] ? (P[i + 1][1] - P[i][1]) / dx[i] : 0;
    }
    t[0] = m[0];
    t[n - 1] = m[n - 2];
    for (let i = 1; i < n - 1; i++) t[i] = m[i - 1] * m[i] <= 0 ? 0 : (m[i - 1] + m[i]) / 2;
    for (let i = 0; i < n - 1; i++) {
      if (!m[i]) {
        t[i] = t[i + 1] = 0;
        continue;
      }
      const a = t[i] / m[i],
        b = t[i + 1] / m[i],
        s = a * a + b * b;
      if (s > 9) {
        const k = 3 / Math.sqrt(s);
        t[i] = k * a * m[i];
        t[i + 1] = k * b * m[i];
      }
    }
    for (let i = 0; i < n - 1; i++) {
      const h3 = dx[i] / 3;
      d +=
        'C' +
        P1(P[i][0] + h3) +
        ',' +
        P1(P[i][1] + t[i] * h3) +
        ' ' +
        P1(P[i + 1][0] - h3) +
        ',' +
        P1(P[i + 1][1] - t[i + 1] * h3) +
        ' ' +
        P1(P[i + 1][0]) +
        ',' +
        P1(P[i + 1][1]);
    }
    return d;
  }
  function clockOf(ms) {
    return dayLabel(ms) + ' ' + hourText(new Date(Math.round(ms / 9e5) * 9e5));
  }
  function hourText(d) {
    let h = d.getHours();
    const m = d.getMinutes(),
      ap = h < 12 ? 'am' : 'pm';
    h = h % 12 || 12;
    return h + (m ? ':' + pad2(m) : '') + ' ' + ap;
  }
  function isNightAt(ms) {
    return sun(ms).alt < -3;
  }
  /* "around 3 am", "tonight around 9 pm", "tomorrow around 1 pm" */
  function whenWords(ms) {
    const d = new Date(Math.round(ms / HOUR) * HOUR),
      hr = d.getHours(),
      day = Math.round((dayStart(d.getTime()) - dayStart(Date.now())) / 864e5),
      clock = hr === 0 ? 'midnight' : hr === 12 ? 'noon' : hourText(d);
    if (day <= 0) return (hr >= 18 && new Date().getHours() < 18 ? 'tonight around ' : 'around ') + clock;
    if (day === 1 && hr < 7) return 'around ' + clock;
    if (day === 1) return 'tomorrow around ' + clock;
    return dayLabel(d.getTime()) + ' around ' + clock;
  }
  const isNum = v => typeof v === 'number' && isFinite(v);
  function ageText(min) {
    min = Math.round(min);
    if (min < 90) return min + ' min';
    if (min < 360) {
      const hh = Math.floor(min / 60),
        mm = min % 60;
      return hh + ' h' + (mm ? ' ' + mm + ' min' : '');
    }
    return Math.round(min / 60) + ' h';
  }
  function ago(min) {
    return min < 1 ? 'just now' : ageText(min) + ' ago';
  }

  root.LRFClimateKit = {
    get S() {
      return S;
    },
    get W() {
      return W;
    },
    get OUT() {
      return OUT;
    },
    WX,
    set,
    HOUR,
    LAT,
    LON,
    NS,
    P1,
    RAD,
    RM,
    TL,
    WXK,
    ageText,
    ago,
    at,
    buildTL,
    clamp,
    clockOf,
    clr,
    dateKey,
    dayLabel,
    dayStart,
    dayStats,
    dayWord,
    doorNight,
    set doorsAt(f) {
      doorsAt = f;
    },
    el,
    eventOf,
    factsOf,
    fansOnNow,
    hasHum,
    headline,
    heatOnNow,
    heatPoint,
    heatPointAt,
    heatTonight,
    hourText,
    isNightAt,
    isNum,
    lastDay,
    leadOf,
    lerp,
    maxOf,
    measured,
    minOf,
    minutesOf,
    money,
    monoPath,
    nights,
    num,
    otherHeat,
    outAge,
    outAt,
    outHeld,
    outsideRead,
    pad2,
    pointMs,
    programmeAt,
    readingAgeMin,
    setAt,
    setText,
    shortName,
    sortedHouses,
    stagesOf,
    sun,
    sv,
    tonight,
    txt,
    valuesAt,
    ventCmd,
    viewName,
    whenWords,
    wxDayWord,
    wxFlags,
    wxGust,
    wxHouseParams,
    wxInsideModel,
    wxIsNight,
    wxNear,
    wxOutNow,
    wxPhase,
    wxRowAt,
    wxRows,
    wxRuns,
    wxSkyWord,
    wxSource,
    wxSpan,
    wxSunFactor,
    wxSunTimes,
    wxWeekday,
    wxWind
  };
})(typeof window !== 'undefined' ? window : globalThis);
