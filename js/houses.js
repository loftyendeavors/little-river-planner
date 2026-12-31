/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* The greenhouses' readings, in the shapes the Climate page draws: rules only, no screen and nothing kept. The answers are the sync
 * service's (/houses/now, /hours, /night), as the Houses Worker read them from the controllers; the records are js/housesdata.js.
 * °F as the controllers log them; hours and days are the clock of the browser the farm is looked at from.
 * What a controller does not say is left out, never filled in: a day with no hours has no figures, and a humidity of 0 is a
 * controller with no sensor, not dry air.
 */
(function (root) {
  'use strict';
  const HOUR = 3600000;
  const OFFLINE = 30;     // minutes: past this a controller is treated as offline before any send
  const OLD = 45;         // minutes: past this a reading is called old (the Worker reads every 15)
  const SILENT = 180;     // minutes: past this the house is taken to have gone quiet
  const UNDER = 3;        // °F under the set point that is worth a word: a heater cycles within it
  const DAYS = 7;         // the days the page draws: today and the six before it
  const fin = v => typeof v === 'number' && Number.isFinite(v);
  const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
  const pad = n => String(n).padStart(2, '0');
  const one = v => Math.round(v * 10) / 10;
  const dateKey = ms => {
    const d = new Date(ms);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  };
  /** The days to ask for, oldest first, today last. */
  function dates(now, days = DAYS) {
    const noon = new Date(now);
    noon.setHours(12, 0, 0, 0);
    return Array.from({ length: days }, (_, i) => {
      const d = new Date(noon);
      d.setDate(d.getDate() - (days - 1 - i));
      return dateKey(d.getTime());
    });
  }
  /** Vapour pressure deficit in kPa: FAO Irrigation and Drainage Paper 56, equation 11, times what the air lacks. */
  function vpd(tempF, rh) {
    const c = (tempF - 32) / 1.8;
    const es = 0.6108 * Math.exp((17.27 * c) / (c + 237.3));
    return Math.round(es * (1 - rh / 100) * 100) / 100;
  }
  /** Dew point in °F: the air's temperature at which what it holds is all it can hold (FAO-56, equation 11 turned round). */
  function dewPoint(tempF, rh) {
    const c = (tempF - 32) / 1.8;
    const x = (17.27 * c) / (c + 237.3) + Math.log(rh / 100);
    return one(((237.3 * x) / (17.27 - x)) * 1.8 + 32);
  }
  const humidity = rh => (fin(rh) && rh > 0 ? rh : null);
  /** Hours the controller's first heat stage ran: each hour's share of its reads. Only the hour under way counts for the part of it that was
   *  read (30 reads is a whole one); a past hour with fewer reads was read less often, not for less of the hour. */
  const heaterHours = (points, running) => one(points.reduce((sum, p) => {
    const share = (fin(p.heatPct) ? p.heatPct : 0) / 100;
    return sum + share * (p.hour === running ? Math.min(1, (fin(p.n) ? p.n : 30) / 30) : 1);
  }, 0));
  function burned(gas, hours) {
    if (!gas || !fin(hours)) return { therms: null, usd: null };
    const therms = hours * gas.thermsPerHour;
    return { therms: one(therms), usd: fin(gas.dollarsPerTherm) ? Math.round(therms * gas.dollarsPerTherm) : null };   // a fuel with no known price is never $0
  }

  /** One day of one house from its hours; null when the service has none, so that no reading never reads as zero. */
  function day(answer, date, gas, now) {
    const hours = (Array.isArray(answer) ? answer : []).filter(p => isObj(p) && p.date === date && fin(p.hour) && fin(p.t)).sort((a, b) => a.hour - b.hour);
    if (!hours.length) return null;
    const of = key => hours.map(p => p[key]).filter(fin);
    const mean = list => (list.length ? Math.round(list.reduce((a, b) => a + b, 0) / list.length) : null);
    const ran = heaterHours(hours, date === dateKey(now) ? new Date(now).getHours() : null), cost = burned(gas, ran);
    return {
      date,
      points: hours.map(p => ({
        t: pad(p.hour) + ':00',
        tempF: one(p.t),
        rh: humidity(p.rh) === null ? null : one(p.rh),
        setF: fin(p.setF) ? p.setF : null,
        heatOn: (p.heatPct || 0) > 0,
        ventPct: fin(p.vent) ? p.vent : null,
        coolOn: fin(p.coolPct) ? p.coolPct > 0 : null,
        outF: fin(p.outF) ? p.outF : null
      })),
      minF: Math.min(...of('t'), ...of('tmin')),
      maxF: Math.max(...of('t'), ...of('tmax')),
      meanF: mean(of('t')),
      rhMean: mean(hours.map(p => humidity(p.rh)).filter(fin)),
      heaterHours: ran,
      therms: cost.therms,
      usd: cost.usd
    };
  }

  /** How far a house's vents are open, in percent: the widest of the roof's and the sides', each by the output its record says works it (Vent C
   * in a house that does not say). null where one of them was not read and the other is not open, because it may stand open. */
  function openPct(w, gear) {
    const on = ['ridge', 'sides'].map(kind => gear?.[kind]?.by).filter(by => by === 'vent3' || by === 'vent4');
    const read = (on.length ? on : ['vent3']).map(by => (by === 'vent4' ? w.ventD : w.ventC === undefined ? w.vent : w.ventC));   // vent is Vent D's where Vent C was not read
    const widest = Math.max(0, ...read.filter(fin));
    return widest > 0 || read.every(fin) ? widest : null;
  }
  function reading(w, gear) {
    const at = isObj(w) ? Date.parse(w.at) : NaN;
    if (!Number.isFinite(at) || !fin(w.t)) return null;
    const rh = humidity(w.rh), cool = Array.isArray(w.cool) && w.cool.length ? w.cool : null;
    const said = typeof w.alarm === 'string' && w.alarm !== '';
    return {
      at: new Date(at).toISOString(),
      tempF: w.t,
      rh,
      vpdKpa: rh === null ? null : vpd(w.t, rh),
      setF: fin(w.setF) ? w.setF : null,
      stage: w.stage || null,
      heatOn: !!w.heat1 || !!w.heat2,
      coolOn: cool ? cool.some(Boolean) : null,
      ventPct: openPct(w, gear),
      alarm: said && w.alarm !== 'NONE' ? w.alarm : null,
      alarmKnown: said
    };
  }
  /** The controller's own programme: its three set points and when each starts; null when the reading carries none. */
  function programme(prog) {
    if (!isObj(prog) || ![prog.daysp, prog.nitsp, prog.difsp].every(fin)) return null;
    return { set: { day: prog.daysp, nite: prog.nitsp, dif: prog.difsp }, stageStart: { day: prog.dayst, nite: prog.nitst, dif: prog.difst } };
  }

  /**
   * Every house the farm has a record of, and any other the service names, with what was last read. One the service did not give
   * stays, with no reading (now: null).
   * clock: the time now, in ms. answers: { now: /houses/now, hours: { [house]: { [date]: /houses/hours } }, night: { [house]: /houses/night } }
   */
  function shape(records, answers, clock) {
    const now = isObj(answers.now) ? answers.now : {}, hours = answers.hours || {}, night = answers.night || {};
    const known = new Map((records || []).map(r => [r.id, r]));
    const ids = [...known.keys(), ...Object.keys(now).filter(id => isObj(now[id]) && !known.has(id))];
    const houses = {}, days = {};
    ids.forEach((id, i) => {
      const record = known.get(id) || { id, gas: null, plan: null }, w = now[id], read = reading(w, record.gear);
      days[id] = {};
      for (const [date, answer] of Object.entries(hours[id] || {})) {
        const d = day(answer, date, record.gas, clock);
        if (d) days[id][date] = d;
      }
      const sensed = (read && read.rh !== null) || Object.values(days[id]).some(d => d.points.some(p => p.rh !== null));
      const prog = isObj(w) ? programme(w.prog) : null;
      houses[id] = {
        id,
        order: i + 1,
        name: record.name || (isObj(w) && w.name) || id,
        structure: record.structure || '',
        plan: record.plan || null,
        gas: record.gas || null,
        drives: record.drives || {},
        gear: record.gear || {},
        ownThermostatF: fin(record.ownThermostatF) ? record.ownThermostatF : null,
        sensors: { humidity: sensed },
        now: read,
        controller: prog || { set: {}, stageStart: {} },
        hold: isObj(w) && w.hold === true,
        sends: isObj(w) && w.writes === true,
        stopped: isObj(w) && isObj(w.block) ? { why: String(w.block.why || ''), at: w.block.at || null } : null,
        night: isObj(night[id]) && fin(night[id].lowF) ? night[id] : null
      };
    });
    return { houses, days };
  }

  /** Minutes since a house was read; null with no reading. */
  const age = (h, now) => (h.now ? (now - Date.parse(h.now.at)) / 60000 : null);
  const isOffline = (h, now) => h.now === null || age(h, now) > OFFLINE;
  const isOld = (h, now) => h.now === null || age(h, now) > OLD;
  const isSilent = (h, now) => h.now === null || age(h, now) > SILENT;
  const under = h => (h.now && fin(h.now.setF) ? h.now.setF - h.now.tempF : 0);
  /** How a house stands, in a dot and a word. */
  function state(h, now) {
    if (!h.now) return { level: 'silent', word: 'No reading' };
    if (isSilent(h, now)) return { level: 'silent', word: 'No signal' };
    if (h.now.alarm) return { level: 'alert', word: 'Alarm' };
    if (isOld(h, now)) return { level: 'watch', word: 'Old reading' };
    if (under(h) > UNDER) return { level: 'alert', word: 'Below set point' };
    if (h.stopped) return { level: 'alert', word: 'Changes stopped' };
    if (h.hold) return { level: 'watch', word: 'Settings locked' };
    if (h.now.heatOn) return { level: 'ok', word: 'Heating' };
    return { level: 'ok', word: fin(h.now.setF) ? `Set point ${h.now.setF}°F` : 'Read' };
  }

  const span = minutes => (minutes < 90 ? `${Math.round(minutes)} minutes` : `${Math.round(minutes / 60)} hours`);
  const hoursWord = h => (h < 1 ? `${Math.max(1, Math.round(h * 60))} minutes` : `${one(h)} hours`);
  const short = h => h.name.replace(/^Production\s+/i, '');
  /**
   * What needs the grower about the houses, worst first: what failed and what is out of line at this reading. Nothing here is advice,
   * and nothing is listed that a reading or the greenhouse service itself did not say. Each: { id, level, house, title, text }.
   * notices: the service's own (/houses/status), of the last day; the stop after a failed change is said by the house itself.
   */
  function needs(houses, notices, now) {
    const out = [], list = Object.values(houses).sort((a, b) => a.order - b.order);
    const add = (h, key, level, title, text) => out.push({ id: `${h.id}-${key}`, level, house: h.id, title, text });
    const quiet = list.filter(h => isSilent(h, now)), all = list.length > 1 && quiet.length === list.length;
    if (all) {
      const last = Math.min(...list.filter(h => h.now).map(h => age(h, now)));
      const since = Number.isFinite(last) ? `The last reading is ${span(last)} old. ` : '';
      out.push({ id: 'all-silent', level: 'alert', house: null, title: 'No reading from any house', text: `${since}Check that the controllers are online in HeadGrower.` });
    }
    const aged = list.filter(h => !isSilent(h, now) && isOld(h, now)), allOld = list.length > 1 && aged.length === list.length;
    if (allOld) out.push({ id: 'all-old', level: 'watch', house: null, title: 'The readings are old', text: `The newest is ${span(Math.min(...aged.map(h => age(h, now))))} old. The controllers are read every 15 minutes.` });
    for (const h of list) {
      if (isSilent(h, now)) {
        if (!all) add(h, 'silent', 'alert', 'No reading from the controller', `${h.now ? `The last reading is ${span(age(h, now))} old. ` : ''}Check that the controller is online in HeadGrower.`);
        continue;
      }
      const n = h.now;
      if (n.alarm) add(h, 'alarm', 'alert', `Alarm at the controller: ${n.alarm}`, `Read at ${Math.round(n.tempF)}°F.`);
      if (h.stopped) add(h, 'stopped', 'alert', 'A change did not go through', `${h.stopped.why} Nothing more is sent to this house until you allow it on the Houses page.`.trim());
      if (isOld(h, now)) {
        if (!allOld) add(h, 'old', 'watch', 'The reading is old', `The last one is ${span(age(h, now))} old. The controllers are read every 15 minutes.`);
        continue;
      }
      if (under(h) > UNDER) add(h, 'under', 'alert', `${Math.round(under(h))}°F below set point`, `${Math.round(n.tempF)}°F inside, set point ${n.setF}°F, heat ${n.heatOn ? 'on' : 'off'}.`);
      const open = [n.ventPct > 0 ? `the vents ${Math.round(n.ventPct)}% open` : '', n.coolOn ? 'the fans on' : ''].filter(Boolean);
      if (n.heatOn && open.length) add(h, 'heatvent', 'watch', 'Heat on while vents or fans run', `The controller is asking for the heat and for ${open.join(' and ')}.`);
    }
    for (const notice of Array.isArray(notices) ? notices : []) {
      const key = isObj(notice) ? String(notice.k || '') : '', at = isObj(notice) ? Date.parse(notice.at) : NaN;
      if (!isObj(notice) || !notice.text || !(now - at < 24 * HOUR) || key.startsWith('block:')) continue;
      const house = houses[key.split(':')[1]], text = String(notice.text), first = text.split(/(?<=[.!?])\s/)[0];
      out.push({ id: key, level: 'watch', house: house ? house.id : null, title: key.startsWith('drift:') ? 'Changed outside Houses' : first.replace(/\.$/, ''), text });
    }
    const rank = { alert: 0, watch: 1 };
    return out.sort((a, b) => rank[a.level] - rank[b.level]);
  }
  /** Last night in words, from the service's night record; empty when there is none for the night that ended today. */
  function nightWords(h, now) {
    const n = h.night;
    if (!n || n.date !== dateKey(now)) return '';
    const low = `${n.complete === false ? 'Low so far tonight' : 'Low last night'} ${Math.round(n.lowF)}°F${fin(n.outLowF) ? `, with ${Math.round(n.outLowF)}°F outside` : ''}.`;
    const heat = fin(n.heaterHours) && n.heaterHours > 0 ? `The main heat ran ${hoursWord(n.heaterHours)}.` : "The main heat did not run.";
    const other = !h.backupCounted && isObj(n.otherHeat) && fin(n.otherHeat.estBurnerHours) && n.otherHeat.estBurnerHours > 0 ? ` Other heat ran about ${hoursWord(n.otherHeat.estBurnerHours)}, estimated.` : '';
    return `${low} ${heat}${other}`;
  }
  /**
   * The hours of the last seven days with no reading: { gaps, unasked }. gaps: one stretch after another, { from, to } in ms, to being the hour the readings go on.
   * unasked: the days with an hour nobody can speak for, because the day was last asked for before that hour was over. days: a house's from shape().
   * askedAt(date): when that day's hours were last fetched, in ms, 0 for never. An hour counts only where it had been over for half an hour by then, since the last one may still be on its way.
   */
  function unread(days, now, askedAt = () => now) {
    const seen = new Set(Object.entries(days || {}).flatMap(([date, d]) => d.points.map(p => date + p.t))), gaps = [], unasked = new Set();
    for (let ms = new Date(dates(now)[0] + 'T00:00:00').getTime(); ms + 1.5 * HOUR <= now; ms += HOUR) {   // hour by hour in real time, so the clocks changing makes no gap
      const date = dateKey(ms), last = gaps.at(-1);
      if (seen.has(`${date}${pad(new Date(ms).getHours())}:00`)) continue;
      if (ms + 1.5 * HOUR > askedAt(date)) {
        if (ms + 2 * HOUR <= now) unasked.add(date);   // today's hours are fetched every quarter of an hour, so the newest one may not be owed yet
      } else if (last && last.to === ms) last.to = ms + HOUR;
      else gaps.push({ from: ms, to: ms + HOUR });
    }
    return { gaps, unasked: [...unasked] };
  }
  root.LRFHouses = { OFFLINE, OLD, SILENT, UNDER, unread, dateKey, dates, vpd, dewPoint, day, programme, shape, age, isOffline, isOld, isSilent, state, needs, nightWords, hoursWord, short };
})(typeof window !== 'undefined' ? window : globalThis);
