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
    if (rule) return { rule, index: crop.includes(rule[1]) ? crop.indexOf(rule[1]) : crop.indexOf('Crop steering') };   // Autopilot is how a crop is steered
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
    return (pageFor[i] === 'map' || app.feature(pageFor[i])) && (i !== 2 || app.feature('climate')) && (i !== 4 || app.feature('pests'));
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
    return Array.from(beds, ([id, names]) => ({ bed: eng.bedOf(id).bed, names: distinct(names) }));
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
  // A line is one text for the screen and for the ear, or [on the screen, said] where a label would not make a sentence.
  function fit(unit) {
    if (unit.occupants.some((o) => !o.crop))
      return [['A crop has no climate profile. Check Crops before comparing the house.', 'One of the crops has no climate figures yet, so I can’t compare them. Add it on Crops and ask me again.']];
    const climate = C.climateFor(unit, { sun: 0.5, lean: 0, pace: 0 });
    if (climate.status === 'clash') return [['The crop temperature limits conflict. Review the planting dates or location.', 'These crops don’t suit one house. Their temperature limits clash, so look at the dates, or move one of them.']];
    if (climate.status !== 'ok') return [['No climate comparison for this mix.', 'I can’t compare the climate for this mix.']];
    const lines = [['Planning example · Medium light, no steering.', 'This is a planning example, with medium light and no steering.']];
    if (climate.compromise) {
      lines.push(['Shared target compared with each crop grown alone, day / night', '']);
      const delta = (n) => (n > 0 ? '+' : '') + n + ' °F';
      const said = (n) => (n ? Math.abs(n) + ' °F ' + (n > 0 ? 'warmer' : 'cooler') : 'no different');
      for (const r of climate.compromise)
        lines.push([
          r.crop + ' · ' + delta(r.dayOff) + ' / ' + delta(r.nightOff),
          'The ' + LRFScoutWords.crop(r.crop) + ' would be ' + said(r.dayOff) + ' by day and ' + said(r.nightOff) + ' at night than on its own.',
        ]);
      lines.push(['Compare both crops on the walk before considering a house-wide change.', 'Look at both crops on the walk before you change the whole house.']);
    } else {
      lines.push(['One climate profile. Check each variety separately on the walk.', 'They all want the same climate. Look at each variety on its own on the walk.']);
    }
    if (climate.blockedBy.length) lines.push(['Climate guidance still needs source review.', 'Some of those climate figures haven’t been checked against a source yet.']);
    return lines;
  }
  /** The week's one move and its reasons, from the same record Scout's AI is given (js/houseweek.js, told). */
  function steer(eng, g, day) {
    const w = LRFScoutReads.steered(eng, g, day), W = LRFScoutWords, { list } = W, small = s => s.charAt(0).toLowerCase() + s.slice(1), stop = s => (/[.!?]$/.test(s) ? s : s + '.');
    const missed = w.hoursNotRead ? [['No readings · ' + w.hoursNotRead.join(' · '), `Mind that nothing was read in the house for ${w.hoursNotReadInAll} of the last seven days’ hours.`]] : [];
    if (w.gap) return [stop(w.gap), ...missed];
    const lines = [w.walkedOn ? ['Walk · ' + w.walkedOn, ''] : ['No walk this week', w.move || !/^no walk/.test(w.decision) ? '' : `I have no walk for ${g.name} this week. Walk it and I can tell you.`]];
    if (w.decision === 'empty house') lines.length = 0;
    for (const note of w.mind || []) lines.push(stop(note));   // what bears on the move is said before it
    if (w.plants) lines.push(stop(w.plants));
    if (w.move && w.midday) lines.push(`From the midday check: ${w.midday}.`);
    if (w.move) {
      lines.push([`This week’s move · ${w.move}: ${w.how}`, `The move this week is ${small(w.move)}: ${small(w.how)}`], ['Why · ' + w.why, w.why]);
      if (w.onDays) lines.push(['On · ' + w.onDays.join(' · '), '']);
      if (w.alsoReaches) lines.push(`The ${list(w.alsoReaches)} get it too.`);
    } else lines.push([stop(w.action), /^no walk/.test(w.decision) ? '' : stop(w.action)]);
    for (const x of w.ruledOut || []) lines.push([`Ruled out · ${x.way}: ${x.reason}`, `${x.way} ${/s$/.test(x.way) ? 'are' : 'is'} out. ${x.reason}`]);
    if (w.alsoOpen) lines.push(['Also open · ' + w.alsoOpen.join(' · '), '']);
    if (w.walkedOn && !w.move && w.changesWith) lines.push([`What changes it · ${w.changesWith}`, '']);
    if (w.restsOn) lines.push(['Rests on · ' + w.restsOn.join(' · '), '']);
    if (w.missing) lines.push(['Missing · ' + w.missing.join(' · '), '']);
    return [...lines, ...missed];
  }
  function week(eng, g, day, unit) {
    const farm = LRFFarmWeek.farmWeek(eng, day, LRFFarmWeek.weekOpts(eng, day)),
      w = farm.weeks[g.id];
    if (!w) return [['No weekly reading for this crop mix. Check the crop profiles.', 'I don’t have a weekly reading for this mix of crops.']];
    if (w.mode === 'hand') return [['This house is on manual hold. Review the hold before considering a change.', 'You have this house on hold. Look at that before you change anything.']];
    const atWalk = C.units(eng, g.id, w.date).climate;
    const key = (u) => JSON.stringify(u.occupants.map((o) => [o.bedId, o.plantingId, o.crop]));
    if (key(atWalk) !== key(unit))
      return [['The planting mix changed since the walk. Check the beds again before using that reading.', 'The plantings have changed since the last walk, so look at the beds again before you go by it.']];
    const missing = farm.notKnown[g.id] || [];
    const lines = [];
    const valves = farm.valves[g.id] || [];
    if (unit.occupants.some((o) => !valves.some((v) => v.beds.includes(o.bedId))) && valves.length)
      lines.push('Some planned beds have no valve assignment. Confirm the links in Water.');
    if (!valves.length) return [['No saved water zones here. Confirm which beds share each valve in Water.', 'There are no water zones saved for this house. Set up which beds share a valve in Water.']];
    for (const v of valves) {
      const z = v.consensus;
      const name = v.name || 'Water zone';
      if (!v.beds.length || !v.beds.every((id) => unit.bedIds.includes(id))) {
        lines.push(name + ' · Check the bed assignments.');
      } else if (v.thisWeek.state === 'held') {
        lines.push([name + ' · Held', name + ' is on hold.']);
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
    if (missing.includes('walk')) lines.push(['No crop walk this week.', 'You haven’t walked it this week.']);
    if (missing.includes('forecast')) lines.push(['No forecast in this comparison. Review Water before acting.', 'That’s without a weather forecast, so check Water before you act on it.']);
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
    const said = day === app.today() ? [] : ['This is the plan for ' + LRFScoutWords.when(day, app.today(), { on: false }) + '.'];
    const push = (...lines) => {
      for (const line of lines) {
        const [shown, spoken] = Array.isArray(line) ? line : [line, line];
        result.lines.push(shown);
        if (spoken) said.push(spoken);
      }
    };
    if (!unit.occupants.length) {
      push(['No planting on the plan for this date.', 'There’s nothing planted there' + (said.length ? ' then.' : ' right now.')]);
    } else if (i === 2) {
      push(...steer(app.state.engine || eng, g, day));
    } else if (i === 0) {
      const beds = summary(eng, unit);
      push(...beds.map((b) => ['Bed ' + b.bed + ' · ' + few(b.names, 6), '']));
      said.splice(0, 1, LRFScoutWords.house(g.name, beds, day, app.today()));
    } else if (i === 1) {
      push(...fit(unit));
    } else if (i === 4) {
      push(
        [
          'The plan alone cannot establish disease risk. Confirm the crop and check recent temperature and humidity together in Climate.',
          'I can’t tell disease risk from the plan alone. Look at the plants, and at the recent temperature and humidity together in Climate.',
        ],
      );
    } else if (i === 5) {
      const feeds = units.feeds.filter((f) => !f.unknown && f.occupants.length);
      for (const f of feeds)
        push([
          (f.name || 'Feed tank') + ' · ' + few(distinct(f.occupants.map((o) => 'Bed ' + eng.bedOf(o.bedId).bed))),
          (f.name || 'The feed tank') + ' feeds ' + LRFScoutWords.places(distinct(f.occupants.map((o) => g.name + ' bed ' + eng.bedOf(o.bedId).bed)).join(', ')) + '.',
        ]);
      const covered = new Set(feeds.flatMap((f) => f.occupants.map((o) => o.bedId)));
      if (unit.occupants.some((o) => !covered.has(o.bedId))) push('Check missing tank links in Water.');
    } else {
      push(...week(eng, g, day, unit));
    }
    if (!current) {
      const next = future(eng, unit, day)[0];
      if (next) result.options.push({ label: 'Next planting · ' + stamp(next), id: g.id, date: next });
      if (i !== 0) result.options.push({ label: 'See planned varieties', index: 0, id: g.id, date: day });
      else if (available('climate') && unit.occupants.length)
        result.options.push({ label: 'Check crop fit', index: 1, id: g.id, date: day });
    }
    result.speech = LRFScoutWords.lines(said);
    return result;
  }
  /** Whether an answer rests on the houses' readings, so they are read before it is given. */
  const rests = req => !req.rule && req.index === 2;
  return { request, read, offered, rests };
})();
