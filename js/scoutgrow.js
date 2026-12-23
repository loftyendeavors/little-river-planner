/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Read the visible plan locally. Keep map-date scenarios separate from the
   farm's current week. Nothing in this adapter supplies an edit or an AI prompt. */
window.LRFScoutGrow = (() => {
  'use strict';
  const E = LRFEngine,
    C = LRFCore,
    norm = LRFRiverActions.norm;
  const crop = ['Crop plan', 'Crop fit', 'Crop steering', 'Water week', 'Disease risk', 'Feed links'];
  const questions = [
    /^(?:crop plan|house crops|what(?:s| is| are we) (?:planned|growing|planted)|what(?:s| is) in(?= (?:production |the )?(?:house|greenhouse|tunnel)\b)|what crops(?: are planned| are growing| share the house)?|which crops share the house)\b/,
    /^(?:crop fit|climate fit|how (?:well )?do (?:the |my )?crops fit|do (?:the |my |these )?crops fit(?: together)?|which crops share the climate)\b/,
    /^(?:crop steering|steering|how (?:are|should) (?:we|i) steer(?:ing)?|why (?:is )?autopilot (?:waiting|holding))\b/,
    /^(?:water week|water plan|why (?:this weeks |the |my )?(?:water plan|irrigation plan|watering plan|water week|water|watering|irrigation)|which bed sets (?:the )?(?:run time|run|watering time)|explain (?:this weeks |the |my )?(?:water plan|watering|irrigation))\b/,
    /^(?:disease risk|leaf mou?ld risk|grey mou?ld risk|gray mou?ld risk|what(?:s| is) (?:the )?disease risk)\b/,
    /^(?:feed links|which (?:crops|beds) share (?:a |the )?(?:tank|dosatron|feed)|feed plan)\b/,
  ];
  const rules = [
    [
      'how does autopilot work',
      'Autopilot',
      'Review one steering move per house each week. Following light is the baseline. An approval covers only the change shown.',
    ],
    [
      'how does crop steering work',
      'Crop steering',
      'Read the crop on the walk. The farm model checks shared air, water and feed before choosing a move. Judge the result on the next walk.',
    ],
    [
      'how does the water week work',
      'Water week',
      'Beds on a shared valve are considered together. Review the whole farm before approving the week. Midweek adjustments need separate review.',
    ],
    [
      'how does disease risk work',
      'Disease risk',
      'Exposure depends on temperature and humidity together over time. Confirm the crop and check the plants before drawing conclusions.',
    ],
  ];
  function request(words) {
    const q = norm(words)
      .replace(/^(?:hey )?scout /, '')
      .replace(/^please /, '')
      .replace(/ please$/, '');
    const rule = rules.find(([key]) => q === key);
    if (rule) return { rule };
    const index = questions.findIndex((re) => re.test(q));
    if (index < 0) return null;
    // One bed is a different question from a whole house, and has its own answer.
    if (index === 0 && /\bbeds?\b/.test(q)) return null;
    const tail = q
      .replace(questions[index], '')
      .trim()
      .replace(/^(?:in|for|at) /, '');
    const today = /(?:^| )(?:today|this week)$/.test(tail);
    const scope = tail
      .replace(/^the /, '')
      .replace(/(?:^| )(?:today|this week|on the map|on the map date)$/, '')
      .trim();
    return { index, scope, today };
  }
  const stamp = (day) => E.s2d(day).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  const distinct = (values) => [...new Set(values)];
  const few = (names, n = 3) => names.slice(0, n).join(', ') + (names.length > n ? ' + ' + (names.length - n) + ' more' : '');
  const pageFor = ['map', 'climate', 'water', 'water', 'climate', 'water'];
  function offered(i, app) {
    return (pageFor[i] === 'map' || app.feature(pageFor[i])) && (i !== 2 || app.feature('climate'));
  }
  function choices(eng) {
    const ids = new Set(C.houseIds(eng));
    return eng.plan.gardens.filter((g) => ids.has(g.id) && g.active !== false);
  }
  function summary(eng, unit) {
    const beds = new Map();
    for (const o of unit.occupants) {
      if (!beds.has(o.bedId)) beds.set(o.bedId, []);
      const p = eng.planting(o.plantingId);
      const name = eng.variety(p.varietyId)?.name || p.variety || eng.calc(p).c.name;
      beds.get(o.bedId).push(name);
    }
    return Array.from(beds, ([id, names]) => 'Bed ' + eng.bedOf(id).bed + ' · ' + few(distinct(names), 6));
  }
  function future(eng, unit, day) {
    const dates = [];
    for (const id of unit.bedIds) {
      for (const p of eng.plantingsIn(id)) {
        const r = eng.calc(p);
        if (!E.validDate(r?.field) || E.d2s(r.field) <= day) continue;
        if (eng.cropsAt(id, r.field).some((x) => x.planting.id === p.id)) dates.push(E.d2s(r.field));
      }
    }
    return distinct(dates).sort();
  }
  function fit(unit) {
    if (unit.occupants.some((o) => !o.crop))
      return ['A crop has no climate profile. Check Crop data before comparing the house.'];
    const climate = C.climateFor(unit, { sun: 0.5, lean: 0, pace: 0 });
    if (climate.status === 'clash') return ['The crop temperature limits conflict. Review the planting dates or location.'];
    if (climate.status !== 'ok') return ['No climate comparison for this mix.'];
    const lines = ['Planning example · Medium light, no steering.'];
    if (climate.compromise) {
      lines.push('Shared target compared with each crop grown alone, day / night');
      const delta = (n) => (n > 0 ? '+' : '') + n + ' °F';
      for (const r of climate.compromise) lines.push(r.crop + ' · ' + delta(r.dayOff) + ' / ' + delta(r.nightOff));
      lines.push('Compare both crops on the walk before considering a house-wide change.');
    } else {
      lines.push('One climate profile. Check each variety separately on the walk.');
    }
    if (climate.blockedBy.length) lines.push('Climate guidance still needs source review.');
    return lines;
  }
  function week(eng, g, day, unit, steering) {
    const farm = LRFFarmWeek.farmWeek(eng, day, LRFFarmWeek.weekOpts(eng, day)),
      w = farm.weeks[g.id];
    if (!w) return ['No weekly reading for this crop mix. Check the crop profiles.'];
    if (w.mode === 'hand') return ['This house is on manual hold. Review the hold before considering a change.'];
    const atWalk = C.units(eng, g.id, w.date).climate;
    const key = (u) => JSON.stringify(u.occupants.map((o) => [o.bedId, o.plantingId, o.crop]));
    if (key(atWalk) !== key(unit))
      return ['The planting mix changed since the walk. Check the beds again before using that reading.'];
    const missing = farm.notKnown[g.id] || [];
    const lines = [];
    if (steering) {
      if (unit.occupants.some((o) => !o.crop)) return ['Check the crop without a profile before steering the house.'];
      if (missing.includes('walk') || w.mode === 'guard')
        return ['No crop balance reading for this week. Check the plants on the walk before steering.'];
      const d = C.digest(w, farm.current[g.id]);
      lines.push('Walk · ' + stamp(w.date), d.say.plant);
      if (d.status === 'cant-tell') lines.push('Check the crop again on the walk.');
      else {
        lines.push(w.move.kind === 'move' ? 'This week’s move · ' + d.say.action : d.say.action);
        if (w.flags.some((f) => f.code === 'crops-disagree')) lines.push('The crops need different steering. Check which controls they share.');
      }
      return lines;
    }
    const valves = farm.valves[g.id] || [];
    if (unit.occupants.some((o) => !valves.some((v) => v.beds.includes(o.bedId))) && valves.length)
      lines.push('Some planned beds have no valve assignment. Confirm the links in Water.');
    if (!valves.length) return ['No saved water zones here. Confirm which beds share each valve in Water.'];
    for (const v of valves) {
      const z = v.consensus;
      const name = v.name || 'Water zone';
      if (!v.beds.length || !v.beds.every((id) => unit.bedIds.includes(id))) {
        lines.push(name + ' · Check the bed assignments.');
      } else if (v.thisWeek.state === 'held') {
        lines.push(name + ' · Held');
      } else if (z?.lead && z.beds.length > 1) {
        lines.push(
          name +
            ' · Bed ' +
            z.lead.bed +
            ' sets the modeled run' +
            (z.beds.some((b) => b.assumed) ? ' (estimated lines)' : '') +
            '.',
        );
      } else if (v.beds.length > 1) {
        lines.push(name + ' · No shared-bed comparison. Check plantings and flow.');
      } else {
        lines.push(name + ' · No other bed on this valve.');
      }
    }
    if (missing.includes('walk')) lines.push('No crop walk this week.');
    if (missing.includes('forecast')) lines.push('No forecast in this comparison. Review Water before acting.');
    return lines;
  }
  function read(req, app, selected, onDate) {
    if (req.rule) return { title: req.rule[1], lines: [req.rule[2]] };
    const { index: i, scope } = req;
    const page = pageFor[i];
    const visible = (id) => LRFFind.riverRoutes().some((r) => r.id === 'view:' + id);
    const available = (id) => visible(id) && app.feature(id);
    if (!visible('map') || (page !== 'map' && !available(page)) || (i === 2 && !available('climate')))
      return { title: crop[i], lines: ['This view is unavailable on this farm. Check enabled features.'] };
    const eng = app.seenEngine();
    const houses = choices(eng);
    const matches = houses.filter((g) => {
      const full = norm(g.name);
      return !scope || scope === full || scope === full.replace(/^production /, '');
    });
    if (!selected && (matches.length !== 1 || !scope)) {
      const list = matches.length ? matches : houses;
      return {
        title: crop[i],
        lines: [list.length ? 'Which house?' : 'No active houses in this plan.'],
        options: list.map((g) => ({ label: g.name, id: g.id })),
      };
    }
    const g = selected ? houses.find((h) => h.id === selected) : matches[0];
    if (!g) return { title: crop[i], lines: ['Check the house and ask again.'] };
    const current = i === 2 || i === 3 || i === 4;
    const day = current || req.today ? app.today() : onDate || E.d2s(app.state.date);
    const units = C.units(eng, g.id, day);
    const unit = units.climate;
    const title = g.name + ' · ' + crop[i];
    const result = { title, day, lines: [(current ? 'This week · ' : 'Plan · ') + stamp(day)], page, options: [] };
    const push = (...lines) => result.lines.push(...lines);
    if (!unit.occupants.length) {
      push('No planting on the plan for this date.');
    } else if (i === 0) {
      push(...summary(eng, unit));
    } else if (i === 1) {
      push(...fit(unit));
    } else if (i === 4) {
      push(
        'The plan alone cannot establish disease risk. Confirm the crop and check recent temperature and humidity together in Climate.',
      );
    } else if (i === 5) {
      const feeds = units.feeds.filter((f) => !f.unknown && f.occupants.length);
      for (const f of feeds)
        push((f.name || 'Feed tank') + ' · ' + few(distinct(f.occupants.map((o) => 'Bed ' + eng.bedOf(o.bedId).bed))));
      const covered = new Set(feeds.flatMap((f) => f.occupants.map((o) => o.bedId)));
      if (unit.occupants.some((o) => !covered.has(o.bedId))) push('Check missing tank links in Water.');
    } else {
      push(...week(eng, g, day, unit, i === 2));
    }
    if (!current) {
      const next = future(eng, unit, day)[0];
      if (next) result.options.push({ label: 'Next planting · ' + stamp(next), id: g.id, date: next });
      if (i !== 0) result.options.push({ label: 'See planned varieties', index: 0, id: g.id, date: day });
      else if (available('climate') && unit.occupants.length)
        result.options.push({ label: 'Check crop fit', index: 1, id: g.id, date: day });
    }
    return result;
  }
  return { request, read, offered };
})();
