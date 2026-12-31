/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Little River Farm: the farm's working core (#441). One model for the weekly farm walk, climate, water and feed.
   No screen, no saved data, no network. It reads the plan through the engine (js/engine.js) and the week's readings, and says
   what each house should do next week, why, and what it costs. Screens read only digest(); storage belongs to the plan.

   The model in one paragraph:
   - PLACES: a house (a garden) holds beds. Things that act on beds are UNITS: one climate unit per controller zone, water zones
     (ideally one per distinct crop in a house, set by the grower), and feed sources (Dosatrons). Who a unit serves on a date
     follows from what the engine says stands in its beds that day (cropsAt).
   - CROPS IN TIME: age, weight (the ground a planting holds) and the day it comes out (removalOf) come from the engine, never
     from raw planting fields.
   - OBSERVATIONS: the weekly farm walk, sensors and lab tests are dated facts, added and never edited.
   - KNOWLEDGE: a crop profile says what a crop wants, with sources; figures without a source are marked START.
   - DECISIONS: once a week the walk leads to one move a house, or to none (houseMove, #1011). Climate, water, feed or a job by
     hand carries it out, and no other part leans that week; a week told to wait stays at age and light. Every number is a sum
     of named layers. Climate goes to Houses as air targets; Houses asks a quick approval before each change. A reading never
     moves a figure by itself.

   Words: a crop "runs to fruit" (thin heads) or "to leaf" (thick heads); the grower "steers to leaf" or "to fruit". Units are
   the farm's: °F, inches, gallons, ppm and mS/cm, feet. Dates are YYYY-MM-DD in farm time. */
(function (root) {
  'use strict';
  const node = typeof module === 'object' && module.exports;
  const G = node ? require('./cropguide.js') : root.LRFCropGuide;
  const C = node ? require('./climate.js') : root.LRFClimate;
  const E = node ? require('./engine.js') : root.LRFEngine;
  const W = node ? require('./waterfeed.js') : root.LRFWaterFeed;
  const D = node ? require('./dosatrons.js') : root.LRFDosatrons;
  if (!G || !C || !E || !W || !D) {
    throw Error('farmcore needs js/cropguide.js, js/engine.js, js/waterfeed.js, js/dosatrons.js and js/climate.js loaded first.');
  }

  const finite = v => typeof v === 'number' && Number.isFinite(v);
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const round = (v, p = 1) => Number(v.toFixed(p));
  // farm days are the engine's: local calendar days (s2d, d2s, addDays, dayDiff), never UTC
  const asDate = s => E.s2d(String(s).slice(0, 10));
  const day = s => asDate(s).getTime();
  const iso = d => (d instanceof Date ? E.d2s(d) : d === Infinity ? null : d || null);
  const addDays = (s, n) => E.d2s(E.addDays(asDate(s), n));
  const daysBetween = (a, b) => E.dayDiff(asDate(b), asDate(a));
  const median = list => {
    const s = list.filter(finite).sort((a, b) => a - b);
    if (!s.length) return null;
    const m = s.length >> 1;
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
  };
  const weightedMean = pairs => {
    const w = pairs.reduce((a, p) => a + p.w, 0);
    return w ? pairs.reduce((a, p) => a + p.v * p.w, 0) / w : null;
  };

  /* ---------- Knowledge: crop profiles ----------
     All crop figures live in js/cropguide.js with their source, review date and kind. */
  const START = 'starting value, no source';
  const PROFILES = Object.fromEntries(Object.entries(G.crops).map(([crop, entry]) => [crop, {
    climate: crop,
    plant: {
      measure: entry.plant.measure,
      band: entry.plant.stem ? entry.plant.stem.value : null,
      tolerance: entry.plant.tolerance ? entry.plant.tolerance.value : null,
      matureLeaves: entry.plant.matureLeaves ? entry.plant.matureLeaves.value : null,
      pace: entry.plant.paceField,
      paceTarget: entry.plant.paceTarget ? entry.plant.paceTarget.value : null,
      paceTolerance: entry.plant.paceTolerance ? entry.plant.paceTolerance.value : null
    },
    water: {
      lastRunHours: entry.water.lastRunHours.value,
      leanShiftHours: entry.water.leanShiftHours.value,
      heat: entry.water.heat.value,
      fullSizeDays: entry.water.fullSizeDays.value
    },
    feed: { schedule: entry.feed.schedule.value },
    levers: entry.levers.byMethod.value,
    end: { topDays: entry.end && entry.end.topDays ? entry.end.topDays.value : null }
  }]));
  const SOURCES = {
    profile: START,
    water316: G.SOURCES.water316.url,
    climate: C.SOURCES,
    guide: G.SOURCES,
    fao56Ch3: 'https://www.fao.org/4/x0490e/x0490e07.htm',
    fao56Ch4: 'https://www.fao.org/4/x0490e/x0490e08.htm'
  };
  const profileOf = (cropKey, overrides) => {
    const base = PROFILES[cropKey];
    if (!base) return null;
    const own = overrides && overrides[cropKey];
    if (!own) return base;
    return { ...base, ...own, water: { ...base.water, ...(own.water || {}) }, plant: { ...base.plant, ...(own.plant || {}) } };
  };

  /* ---------- Places and crops in time, through the engine ----------
     eng: an engine from LRFEngine.create(plan, library). Who stands in a bed on a date is cropsAt; age counts from the day it
     went into the ground (calc().field, an early tick included); weight is the ground it holds (calc().area, a split bed's
     share); a planting marked failed or cleared is gone from that day. */
  /* The crop key a planting steers as: the crop's kind or name, read for tomato, pepper or cucumber; any other crop is null
     (it stands in the house and is counted for the walk, but no lever steers it). */
  function cropKeyOf(r) {
    const c = (r && r.c) || {};
    const raw = `${c.kind || ''} ${c.name || ''} ${c.id || ''}`.toLowerCase();
    return Object.keys(PROFILES).find(k => raw.includes(k)) || null;
  }
  const BED_MEDIA = ['soil', 'bag', 'container'];
  /* How a bed is grown: the bed's own media ('soil' | 'bag' | 'container') first, else a legacy use note, else its house's
     link, else soil (absent = soil; #450). */
  function methodOf(bed, link) {
    const media = bed && typeof bed.media === 'string' ? bed.media.trim().toLowerCase() : '';
    if (BED_MEDIA.includes(media)) {
      return media;
    }
    const said = String((bed && bed.use) || '');
    if (/bag/i.test(said)) {
      return 'bag';
    }
    if (/soil|ground|loam/i.test(said)) {
      return 'soil';
    }
    const linked = link && typeof link.method === 'string' ? link.method.trim().toLowerCase() : '';
    if (BED_MEDIA.includes(linked)) {
      return linked;
    }
    return 'soil';
  }
  /* Whether a plant climbs a string, and so uses the guide's mid-season figure for one 1.5 to 2 m tall: every crop the guide
     gives one to, in a house or tunnel, unless its planting, or else its bed, is marked not trellised. */
  function trainedUp(eng, bed, plantingId, crop) {
    if (!crop || !finite(KC[crop]?.trellisedMid) || !COVERED.includes(eng.envOf(bed))) {
      return false;
    }
    const marked = x => String(x?.lrfTrellis?.type || '').trim().toLowerCase();
    return (marked(eng.planting(plantingId)) || marked(bed)) !== 'none';
  }
  /* What grows in a set of beds on a date, each with its weight, age and day out. */
  function occupants(eng, bedIds, date, link) {
    const out = [];
    for (const bedId of bedIds) {
      const bed = eng.bedOf(bedId);
      for (const r of eng.cropsAt(bedId, asDate(date))) {
        const p = r.planting;
        const removal = eng.removalOf ? eng.removalOf(p, r) : null;
        const weight = r.area > 0 ? r.area : r.len > 0 ? r.len : 1;
        const crop = cropKeyOf(r);
        out.push({ plantingId: p.id, bedId, cropId: p.cropId, varietyId: p.varietyId || null, crop, trained: trainedUp(eng, bed, p.id, crop), weight,
          ageDays: daysBetween(iso(r.field), date), method: methodOf(bed, link),
          out: removal ? iso(removal.out) : iso(r.last), follows: removal && removal.follows ? removal.follows.id : null });
      }
    }
    return out;
  }
  const gardenBeds = (eng, gardenId) => (eng.plan.beds || []).filter(b => b.gardenId === gardenId && b.active !== false).map(b => b.id);
  /* A garden's beds stand under one roof, so its first bed says which; a house is a garden under cover. */
  const COVERED = ['heated', 'tunnel'];
  const gardenEnv = (eng, gardenId) => gardenBeds(eng, gardenId).slice(0, 1).map(id => eng.envOf(eng.bedOf(id)))[0] || null;
  const houseIds = eng => (eng.plan.gardens || []).map(g => g.id).filter(id => COVERED.includes(gardenEnv(eng, id)));
  const waterFeedOf = eng => (eng.plan.lrfNext && eng.plan.lrfNext.waterFeed) || {};
  /* Main's crop target for each planting standing here (waterfeed.cropTargetFor); a crop's band is its first planting's. */
  const targetsOf = (eng, occ) => Object.fromEntries(occ.map(o => [o.plantingId, W.cropTargetFor(waterFeedOf(eng), eng.planting(o.plantingId), eng.plan)]));
  const bandOf = (occ, targets, kind) => {
    const t = occ.map(o => (targets || {})[o.plantingId]).find(x => x && finite(x[`${kind}Min`]) && finite(x[`${kind}Max`]));
    return t ? [t[`${kind}Min`], t[`${kind}Max`]] : null;
  };

  /* ---------- Units: what acts on which beds ----------
     links: { [gardenId]: { climate: { system, serial, zone }, station, light, method } } (re-assignable).
     Water zones come from lrfNext.waterFeed.zones. With none set for a house, one zone per distinct crop is PROPOSED (the
     grower's rule), never assumed to exist. Feed sources are the Dosatrons its beds are on (js/dosatrons.js); with none, one unknown. */
  function units(eng, gardenId, date, links = {}) {
    const bedIds = gardenBeds(eng, gardenId);
    const link = links[gardenId] || {};
    const here = occupants(eng, bedIds, date, link);
    const wf = waterFeedOf(eng);
    const climate = { kind: 'climate', id: `climate:${gardenId}`, gardenId, bedIds, link: link.climate || null, occupants: here };
    let zones = Object.values(wf.zones || {}).filter(z => z && z.gardenId === gardenId).map(z => {
      const occ = occupants(eng, z.beds || [], date, link);
      const crops = new Set(occ.map(o => o.crop).filter(Boolean));
      return { kind: 'water', id: z.id, name: z.name, gardenId, bedIds: z.beds || [], occupants: occ, proposed: false,
        shared: crops.size > 1, controller: z.controller || null, station: z.station ?? null };
    });
    if (!zones.length) {
      const byCrop = new Map();
      for (const o of here) {
        const k = o.crop || o.cropId;
        if (!byCrop.has(k)) byCrop.set(k, new Set());
        byCrop.get(k).add(o.bedId);
      }
      zones = [...byCrop].map(([k, beds]) => ({ kind: 'water', id: `proposed:${gardenId}:${k}`, name: `${k} (proposed zone)`, gardenId,
        bedIds: [...beds], occupants: here.filter(o => beds.has(o.bedId) && (o.crop || o.cropId) === k), proposed: true, shared: false, controller: null, station: null }));
    }
    const sources = new Map(bedIds.map(id => [id, D.sourceOf(wf, eng.bedOf(id))?.dosatron || null]));
    const fed = [...new Map([...sources.values()].filter(Boolean).map(d => [d.id, d])).values()];
    // no ratio: a Dosatron's pounds are worked out for its scale as set, so a dial turned by itself would part it from its stock
    const feeds = fed.length ? fed.map(d => {
      const occ = here.filter(o => sources.get(o.bedId)?.id === d.id);
      return { kind: 'feed', id: d.id, name: d.name, gardenId, strength: finite(d.ec) ? d.ec : null, ratio: null,
        recipe: null, occupants: occ, shared: new Set(occ.map(o => o.crop).filter(Boolean)).size > 1 };
    }) : [{ kind: 'feed', id: `unknown:${gardenId}`, name: 'feed source not set', gardenId, strength: null, ratio: null, occupants: here,
      shared: new Set(here.map(o => o.crop).filter(Boolean)).size > 1, unknown: true }];
    return { gardenId, climate, zones, feeds };
  }

  /* ---------- A house's end (planned removal, #442/#445) ----------
     When the last crop now in a house comes out, and whether anything goes in after. empties: the first day the house holds no
     crop (the day after the last day out), null when something stands on or a crop follows straight on. */
  function houseEnd(eng, gardenId, date, horizon = 60) {
    const bedIds = gardenBeds(eng, gardenId);
    const here = occupants(eng, bedIds, date);
    if (!here.length) return { empties: null, empty: true, lastOut: null, refills: null, comingOut: [] };
    const outs = here.map(o => o.out).filter(Boolean);
    const lastOut = outs.length === here.length ? outs.sort().pop() : null;
    let empties = null;
    let refills = null;
    if (lastOut && daysBetween(date, lastOut) <= horizon) {
      const after = addDays(lastOut, 1);
      if (!occupants(eng, bedIds, after).length) empties = after;
      const later = (eng.plan.plantings || []).filter(p => bedIds.includes(p.bedId)).map(p => eng.calc(p)).filter(r => r && iso(r.field) > lastOut);
      refills = later.length ? later.map(r => iso(r.field)).sort()[0] : null;
    }
    const comingOut = here.filter(o => o.out && daysBetween(date, o.out) >= 0 && daysBetween(date, o.out) <= 14)
      .map(o => ({ plantingId: o.plantingId, crop: o.crop, cropId: o.cropId, bedId: o.bedId, out: o.out, follows: o.follows }));
    return { empties, empty: false, lastOut, refills, comingOut };
  }

  /* ---------- The weekly farm walk: reading the plants ----------
     checkin: { id, date, gardenId, entries: [{ plantingId, varietyId, headScale, headMm, newClusters, fruitSet }] }
     Head thickness comes two ways: headScale, a slider against pictures, -2 (very thin) to +2 (very thick), 0 = this variety's
     normal, ±1 = just outside it; headMm, the caliper, the backup and the check. Both given: the pair tells how
     far the eye runs from the caliper (eyeBias, from three pairs on). A crop read by the slider on a walk is read by it alone:
     its stems are then the second sign (houseMove), not a second look. A variety's normal is the median of its last readings (two at
     least); until then the crop's band. */
  function readPace(entry, history, p) {
    if (!p || !p.pace || !finite(entry[p.pace])) return { pace: null };
    const own = history.filter(h => h.varietyId === entry.varietyId && finite(h[p.pace])).map(h => h[p.pace]).slice(-4);
    if (own.length < 2) return { pace: null, paceBasis: 'learning the variety' };
    const d = entry[p.pace] - median(own);
    return { pace: d < -p.paceTolerance ? 'slow' : d > p.paceTolerance ? 'fast' : 'on', paceBasis: 'variety normal' };
  }
  const EYE_PAIRS = 3;   // START: one or two checks say nothing about the grower's eye (#1011)
  function eyeBias(history, varietyId, profileOrPlant) {
    const p = profileOrPlant && profileOrPlant.plant ? profileOrPlant.plant : profileOrPlant;
    if (!p || !p.measure) return null;
    const own = history.filter(h => h.varietyId === varietyId && finite(h[p.measure]));
    const normal = own.length >= 2 ? median(own.map(h => h[p.measure]).slice(-4)) : p.band ? (p.band[0] + p.band[1]) / 2 : null;
    if (!finite(normal)) return null;
    const pairs = own.filter(h => finite(h.headScale)).slice(-EYE_PAIRS).map(h => h.headScale - (h[p.measure] - normal) / p.tolerance);
    return pairs.length >= EYE_PAIRS ? { bias: round(median(pairs), 2), pairs: pairs.length } : null;
  }
  function readPlant(entry, history, profile) {
    const p = profile && profile.plant;
    const pace = readPace(entry, history, p);
    if (p && p.measure && !finite(entry[p.measure]) && finite(entry.headScale)) {
      const eye = eyeBias(history, entry.varietyId, p);
      const s = round(entry.headScale - (eye ? eye.bias : 0), 2);
      return { balance: s <= -1 ? 'fruity' : s >= 1 ? 'leafy' : 'balanced', basis: eye ? 'eye, caliper-checked' : 'eye', scale: s, raw: entry.headScale, eyeBias: eye ? eye.bias : null, ...pace };
    }
    if (!p || !p.measure || !finite(entry[p.measure])) return { balance: null, basis: 'not measured', ...pace };
    const own = history.filter(h => h.varietyId === entry.varietyId && finite(h[p.measure])).map(h => h[p.measure]).slice(-4);
    const value = entry[p.measure];
    if (own.length >= 2) {
      const normal = median(own);
      const d = value - normal;
      return { balance: d < -p.tolerance ? 'fruity' : d > p.tolerance ? 'leafy' : 'balanced', basis: 'variety normal', normal, value, ...pace };
    }
    const band = p.band;
    return { balance: value < band[0] ? 'fruity' : value > band[1] ? 'leafy' : 'balanced', basis: 'crop band', normal: (band[0] + band[1]) / 2, value, ...pace };
  }
  /* Whether a walk read the house: a plant of a crop the model steers, standing in it. A squeeze, a job or a plant of another crop alone says nothing to steer by. */
  const plantsRead = (entries, occupantsHere) => entries.some(e => occupantsHere.some(o => o.crop && o.plantingId === e.plantingId));
  /* A house's crops, each weighted by the ground it holds. Score -1 (fruity) to 1 (leafy). */
  function readHouse(checkin, history, occupantsHere, overrides) {
    const byPlanting = new Map(occupantsHere.map(o => [o.plantingId, o]));
    const groups = new Map();
    const paces = new Map();
    const cropIdOf = e => (byPlanting.get(e.plantingId) || {}).cropId;
    const bySlider = new Set((checkin.entries || []).filter(e => finite(e.headScale)).map(cropIdOf));
    const plants = (checkin.entries || []).map(e => {
      const o = byPlanting.get(e.plantingId);
      if (!o) return { ...e, balance: null, basis: 'not in this house' };
      const measure = (profileOf(o.crop, overrides) || { plant: {} }).plant.measure;
      const r = readPlant(bySlider.has(o.cropId) && measure ? { ...e, [measure]: undefined } : e, history, profileOf(o.crop, overrides));
      if (r.balance) {
        const g = groups.get(o.crop) || [];
        g.push({ id: o.plantingId, v: r.balance === 'fruity' ? -1 : r.balance === 'leafy' ? 1 : 0, w: o.weight });
        groups.set(o.crop, g);
      }
      if (r.pace) {
        const g = paces.get(o.crop) || [];
        g.push({ id: o.plantingId, v: r.pace === 'slow' ? -1 : r.pace === 'fast' ? 1 : 0, w: o.weight });
        paces.set(o.crop, g);
      }
      return { ...e, crop: o.crop, ...r };
    });
    const word = (v, lo, mid, hi) => (v === null ? null : v <= -0.34 ? lo : v >= 0.34 ? hi : mid);
    const shared = list => weightedMean(list.map(x => ({ v: x.v, w: x.w / list.filter(y => y.id === x.id).length })));   // two marked plants of one planting share its ground
    const cropNames = [...new Set([...groups.keys(), ...paces.keys()])];
    const crops = cropNames.map(crop => {
      const score = groups.has(crop) ? shared(groups.get(crop)) : null;
      const pace = paces.has(crop) ? shared(paces.get(crop)) : null;
      return { crop, score: score === null ? null : round(score, 2), balance: word(score, 'fruity', 'balanced', 'leafy'),
        paceScore: pace === null ? null : round(pace, 2), pace: word(pace, 'slow', 'on', 'fast'), weight: occupantsHere.filter(o => o.crop === crop).reduce((a, o) => a + o.weight, 0) };
    });
    const scored = crops.filter(c => c.score !== null);
    const all = weightedMean(scored.map(c => ({ v: c.score, w: c.weight })));
    const paced = crops.filter(c => c.paceScore !== null);
    const pace = weightedMean(paced.map(c => ({ v: c.paceScore, w: c.weight })));
    const signs = new Set(scored.filter(c => c.balance !== 'balanced').map(c => c.balance));   // crops agree when none runs to fruit while another runs to leaf
    return { plants, crops, score: all === null ? null : round(all, 2), balance: word(all, 'fruity', 'balanced', 'leafy'),
      paceScore: pace === null ? null : round(pace, 2), pace: word(pace, 'slow', 'on', 'fast'), agree: signs.size <= 1 };
  }

  /* ---------- Modes and missed walks ----------
     state: { mode, until, lastCheckin }. Set by hand holds until its day; an empty house is guard (frost floor and gas only);
     any other house follows age and light, and 'lean' is a week with a move (weekPlan). A move is for its own week: a missed
     walk holds none over. */
  function modeOf(state, date, hasCrop) {
    if (!hasCrop) return { mode: 'guard', note: 'No crop: freeze floor and gas only.' };
    const s = state || {};
    if (s.mode === 'hand' && s.until && day(s.until) >= day(date)) return { mode: 'hand', note: `Set by hand until ${s.until}.` };
    const since = s.lastCheckin ? daysBetween(s.lastCheckin, date) : Infinity;
    if (since > 14) return { mode: 'follow', missed: since === Infinity ? 'never' : 2, note: since === Infinity ? 'No farm walk yet: following age and light.' : 'Two farm walks missed: following age and light.' };
    if (since > 7) return { mode: 'follow', missed: 1, note: 'Farm walk missed: following age and light until the next one.' };
    return { mode: 'follow', note: null };
  }
  /* Crop events the walk records: the first date any plant of a crop in the house is marked fruitSet. */
  function deriveEvents(checkins, occupantsHere) {
    const crop = new Map(occupantsHere.map(o => [o.plantingId, o.crop]));
    const out = {};
    for (const c of [...(checkins || [])].sort((a, b) => day(a.date) - day(b.date))) {
      for (const e of c.entries || []) {
        const k = crop.get(e.plantingId);
        if (k && e.fruitSet && !out[`${k}:firstFruitSet`]) out[`${k}:firstFruitSet`] = c.date;
      }
    }
    return out;
  }

  /* ---------- Lever: climate ----------
     Each crop's targets come from climate.advise; several crops take the weighted mean, never under any crop's night floor
     nor over any crop's lowest day limit. A floor over a ceiling is a clash: no proposal. Every target is a stack:
     stage + light + move + protection = the figure. The move is the week's one move where it is the climate's (input.step), the
     same number of degrees for every crop in the air but one still settling in. */
  /* A crop's age for climate: the age that holds most of its ground (the weighted median), so one young planting set among
     established ones does not hold the whole house at settling temperatures, nor one old one rush a young house. */
  function groundAge(occ) {
    const sorted = [...occ].sort((a, b) => a.ageDays - b.ageDays);
    const half = sorted.reduce((a, o) => a + o.weight, 0) / 2;
    let run = 0;
    for (const o of sorted) {
      run += o.weight;
      if (run >= half) return o.ageDays;
    }
    return sorted[sorted.length - 1].ageDays;
  }
  /* One crop's targets with the week's step. Cooler days alone never go under where a dull day vents (cropguide's leanStep). */
  function stepped(lit, step, recipe) {
    const low = step.day < 0 && !step.night ? Math.min(lit.day, recipe.day[0]) : -Infinity;
    const out = { ...lit, night: lit.night + step.night, day: Math.max(low, lit.day + step.day) };
    if (finite(lit.dayHeat)) out.dayHeat = lit.dayHeat + (step.night ? step.day : 0);
    return out;
  }
  function climateFor(unit, input) {
    const groups = new Map();
    for (const o of unit.occupants) {
      if (o.crop) {
        groups.set(o.crop, (groups.get(o.crop) || []).concat(o));
      }
    }
    if (!groups.size) {
      return { lever: 'climate', unitId: unit.id, status: 'no-crop' };
    }
    const sun = finite(input.sun) ? clamp(input.sun, 0, 1) : 0.5;
    const step = input.step || null;
    const stepBlock = step && C.sendBlocker(step.crop, step.path, G.crops[step.crop].climate[step.path.split('.')[1]]);
    const blockedBy = stepBlock ? [stepBlock] : [];
    const per = [...groups].map(([crop, occ]) => {
      const climateKey = PROFILES[crop].climate;
      const r = C.recipes[climateKey];
      const guideCrop = G.crops[climateKey];
      const ageDays = groundAge(occ);
      const w = occ.reduce((a, o) => a + o.weight, 0);
      const at = s => C.advise({ crop: climateKey, daysIn: ageDays, sun: s });
      const stageAdv = at(0.5);
      const litAdv = at(sun);
      const blockers = [...litAdv.blockedBy];
      const floorEntry = guideCrop.bounds.flowerFloor || guideCrop.bounds.flowerDrop;
      const floorPath = guideCrop.bounds.flowerFloor ? 'bounds.flowerFloor' : 'bounds.flowerDrop';
      const floorBlock = C.sendBlocker(crop, floorPath, floorEntry);
      if (floorBlock) {
        blockers.push(floorBlock);
      }
      const dropBlock = C.sendBlocker(crop, 'bounds.flowerDrop', guideCrop.bounds.flowerDrop);
      if (dropBlock) {
        blockers.push(dropBlock);
      }
      for (const b of blockers) {
        if (!blockedBy.some(x => x.crop === b.crop && x.path === b.path)) {
          blockedBy.push(b);
        }
      }
      return {
        crop, w, floor: r.floor, dayFloor: r.dayFloor, ceiling: Math.min(r.ceiling, r.drop[1]),
        stage: stageAdv.targets, lit: litAdv.targets, moved: step && !litAdv.settling ? stepped(litAdv.targets, step, r) : litAdv.targets, settling: litAdv.settling
      };
    });
    const floor = Math.max(...per.map(p => p.floor));
    const dayFloors = per.map(p => p.dayFloor).filter(finite);
    const dayFloor = dayFloors.length ? Math.max(floor, ...dayFloors) : floor;
    const ceiling = Math.min(...per.map(p => p.ceiling));
    if (floor > ceiling || dayFloor > ceiling) {
      return { lever: 'climate', unitId: unit.id, status: 'clash', floor, ceiling, crops: per.map(p => ({ crop: p.crop, floor: p.floor, ceiling: p.ceiling })) };
    }
    const mix = (key, part) => weightedMean(per.map(p => ({ v: p[part][key], w: p.w })));
    const stack = (key, lo, hi) => {
      const stage = mix(key, 'stage');
      const lit = mix(key, 'lit');
      const moved = mix(key, 'moved');
      const kept = clamp(moved, lo, hi);
      const layers = { stage: round(stage), light: round(lit - stage), move: round(moved - lit), protection: round(kept - moved) };
      return { target: round(kept), layers };
    };
    const night = stack('night', floor, ceiling);
    const dayT = stack('day', dayFloor, ceiling);
    const hasHeat = per.every(p => finite(p.moved.dayHeat));
    const dayHeat = hasHeat ? stack('dayHeat', dayFloor, dayT.target) : null;
    const cost = per.map(p => ({ crop: p.crop, nightOff: round(night.target - p.moved.night), dayOff: round(dayT.target - p.moved.day) }));
    const out = {
      lever: 'climate', unitId: unit.id, status: 'ok', sun, step: step ? { id: step.id, night: step.night, day: step.day } : null,
      night, day: dayT, floor, ceiling, compromise: per.length > 1 ? cost : null,
      settling: per.some(p => p.settling), canSend: blockedBy.length === 0, blockedBy
    };
    if (dayHeat) {
      out.dayHeat = dayHeat;
    }
    if (dayFloors.length) {
      out.dayFloor = dayFloor;
    }
    return out;
  }
  /* The week's range for a house: the air targets (°F) the daily light step may reach, dull day to bright, with the week's step. */
  function climateEnvelope(unit, input) {
    const dull = climateFor(unit, { ...input, sun: 0 });
    const bright = climateFor(unit, { ...input, sun: 1 });
    if (dull.status !== 'ok') {
      return null;
    }
    const span = key => [Math.min(dull[key].target, bright[key].target), Math.max(dull[key].target, bright[key].target)];
    const env = { night: span('night'), day: span('day') };
    if (dull.dayHeat && bright.dayHeat) {
      env.dayHeat = span('dayHeat');
    }
    return env;
  }

  /* ---------- Lever: water ----------
     Under cover the need follows light (#316): bright, mixed and dull days give full, two thirds and one third of a zone's
     bright-day minutes; a young planting gets its share of full size; heat adds 20% at 85°F and 30% at 95°F (trial figure).
     The last run ends lastRunHours before sunset (soil 4, bag 2); where the week's move is this zone's, to fruit an hour earlier, to leaf an hour later, never
     later on a damp night or with edema or a leaf disease seen. A shared zone takes the weighted size and the earliest last
     run. referenceMinutes is the zone's own bright-day full-size run, set by the grower. */
  function waterFor(zone, input) {
    const crops = zone.occupants.filter(o => o.crop);
    if (!crops.length) return { lever: 'water', unitId: zone.id, status: 'no-crop' };
    const sun = finite(input.sun) ? input.sun : 0.5;
    const lean = input.lean || 0;
    const enabled = input.enabled || ['water-timing'];
    const sky = sun >= 2 / 3 ? 1 : sun >= 1 / 3 ? 2 / 3 : 1 / 3;
    const per = crops.map(o => {
      const pr = PROFILES[o.crop].water;
      const size = clamp(o.ageDays / pr.fullSizeDays, 0.1, 1);
      const bump = (pr.heat.filter(([f]) => finite(input.highF) && input.highF >= f).pop() || [0, 0])[1];
      const base = pr.lastRunHours[o.method] ?? pr.lastRunHours.soil;
      const shift = enabled.includes('water') || enabled.includes('water-timing') ? Math.sign(lean) * pr.leanShiftHours : 0;
      const kept = (input.dewRisk || input.noLater) && shift < 0 ? 0 : shift;
      return { w: o.weight, size, bump, lastRun: base + kept, layers: { stage: base, lean: shift, protection: kept - shift } };
    });
    const size = weightedMean(per.map(p => ({ v: p.size, w: p.w })));
    const bump = Math.max(...per.map(p => p.bump));
    const factor = round(sky * (1 - (input.cut || 0)) * size * (1 + bump), 2);
    const last = Math.max(...per.map(p => p.lastRun));
    const minutes = finite(zone.referenceMinutes) ? Math.round(zone.referenceMinutes * factor) : null;
    return { lever: 'water', unitId: zone.id, status: 'ok', proposedZone: zone.proposed, shared: zone.shared, factor,
      minutes, layers: { light: round(sky * (1 - (input.cut || 0)), 2), size: round(size, 2), heat: bump }, lastRunHoursBeforeSunset: last,
      timing: per.reduce((a, p) => (p.lastRun > a.lastRun ? p : a)).layers };
  }

  /* ---------- Lever: feed ----------
     Only where the feed lever is on (bags). The band is the crop's feed EC by stage; a shared source takes the band all its
     crops share, and none shared is a clash. The lean picks where in the band to sit. The change is said as a Dosatron dial
     ratio, at most maxStep (x1.5, START) a week. Recipe changes come from the schedule and the crop's events, never the lean.
     input.targets: { [plantingId]: waterfeed.cropTargetFor(...) }, main's crop targets (feedMin/feedMax, rootMin/rootMax). */
  function feedFor(source, input) {
    const crops = [...new Set(source.occupants.map(o => o.crop).filter(Boolean))];
    if (!crops.length) return { lever: 'feed', unitId: source.id, status: 'no-crop' };
    const enabled = input.enabled || [];
    const lean = input.lean || 0;
    const events = input.events || {};
    const bands = crops.map(crop => ({ crop, band: bandOf(source.occupants.filter(o => o.crop === crop), input.targets, 'feed') }));
    const recipes = crops.map(crop => {
      const now = PROFILES[crop].feed.schedule.filter(s => s.from === 'planting' || events[`${crop}:${s.from}`]).pop();
      return { crop, recipe: now ? now.recipe : null };
    });
    const out = { lever: 'feed', unitId: source.id, status: 'ok', recipes, task: null, ...(finite(input.waterEC) ? { waterEC: input.waterEC } : {}) };
    const due = [...new Set(recipes.map(r => r.recipe).filter(Boolean))];
    if (source.recipe && due.length === 1 && due[0] !== source.recipe) out.recipeTask = { kind: 'recipe', from: source.recipe, to: due[0] };
    if (!enabled.includes('feed')) return { ...out, status: 'off', note: 'Feed follows stage and tests in this house, not the weekly lean.' };
    if (bands.some(b => !b.band)) return { ...out, status: 'no-band' };
    const lo = Math.max(...bands.map(b => b.band[0]));
    const hi = Math.min(...bands.map(b => b.band[1]));
    if (lo > hi) return { ...out, status: 'clash', bands };
    const mid = (lo + hi) / 2;
    const target = round(clamp(mid + (lean / 3) * (hi - lo) / 2, lo, hi), 2);
    out.band = [lo, hi];
    out.targetEC = target;
    out.layers = { stage: round(mid, 2), lean: round(target - mid, 2) };
    const inBand = finite(source.strength) && source.strength >= lo && source.strength <= hi;
    if (!lean && inBand) return out;   // nothing steering and in band: leave the dial, so the plant's answer reads lever by lever
    if (finite(source.strength) && finite(source.ratio) && source.strength > (input.waterEC || 0)) {
      const water = input.waterEC || 0;
      const want = (target - water) / (source.strength - water);
      const maxStep = input.maxStep || 1.5;
      const conc = clamp(want, 1 / maxStep, maxStep);
      const ratio = Math.round(source.ratio / conc);
      if (ratio !== source.ratio) out.task = { kind: 'dial', from: `1:${source.ratio}`, to: `1:${ratio}`, limited: conc !== want, reason: lean ? 'steering' : 'out of band' };
    }
    return out;
  }

  /* ---------- The feed at the dripper, and a new recipe at the fill ----------
     For one Dosatron: every element in ppm against what its crops want at their age, which way the readings say it is heading,
     and, once a tank is due, the recipe suggested for it. A Dosatron is a hand job: nothing here is sent or saved.
     - What a crop wants (js/cropguide.js, feed.aim) are recipes for bags, where the feed is the whole diet. A bed in the ground has
       none: the soil feeds it too. Only a tomato in the ground on the two nitrates has a recipe worked out, from its soil test and water.
     - A reading counts for 35 days, until a fill it helped to change. One not yet seen when that recipe was said yes to still counts:
       a lab takes a week, and a second test that agrees earns the other half of the step.
     - Drain EC tells of all the salts together, so it backs or argues with another reading and never points at an element alone. */
  const FEED_NAMES = { N: 'nitrogen', P: 'phosphorus', K: 'potassium', Ca: 'calcium', Mg: 'magnesium', S: 'sulfur' };
  const FEED_SLOT = { N: 'a', P: 'b', K: 'b', Ca: 'a', Mg: 'b', S: 'b' };
  /* The salt that moves an element, in the order they are worked out: potassium nitrate and calcium nitrate also bring nitrogen, so
     nitrogen is last. No salt here brings phosphorus alone. */
  const FEED_SALTS = [['K', 'potassium-nitrate'], ['Mg', 'epsom-salt'], ['S', 'epsom-salt'], ['Ca', 'calcium-nitrate'], ['N', 'calcium-nitrate']];
  const FEED_RULE = {
    readDays: 35, changed: 0.1,   // how long a reading counts, and how far a test without a range must move to say anything: START
    dueDays: 3, grain: 1 / 16,    // a tank is due, and pounds a gallon are weighed to: the grower's rules
    lbNWeek: 0.25, fromDay: 28, seasonN: 300,   // UVM Extension, tunnel tomatoes: lb N on 1,000 sq ft a week from 4 weeks on; lb N an acre a season
    short: 0.8, over: 1.2,        // of that, where the pounds say falling or rising: START
    mostN: 190,                   // the most nitrogen in ppm any published recipe in the crop guide gives, whatever the water
    soilDays: 365, soilGrain: 0.005
  };
  const SOIL_K = ['low', 'medium', 'optimum', 'over'], SOIL_K_LB = [400, 800, 1200];   // UVM, Modified Morgan potassium, lb an acre
  const listOf = L => (L.length < 2 ? L.join('') : `${L.slice(0, -1).join(', ')} and ${L[L.length - 1]}`);
  const upper = text => text.charAt(0).toUpperCase() + text.slice(1);
  /* Whether these hold more than half the ground of all of them. */
  const mostGround = (all, some) => some.reduce((sum, o) => sum + o.weight, 0) * 2 > all.reduce((sum, o) => sum + o.weight, 0);

  /* What the crops on a Dosatron want of each element now: the lowest to the highest of theirs, null where one of them has no figure. A
     crop with no published recipe holds nothing up while the others hold most of the ground. */
  function feedAim(occ) {
    const wants = o => {
      const feed = o.method !== 'soil' && G.crops[o.crop]?.feed, days = feed?.aimDays?.value || [];
      return days.length ? feed.aim.value[Math.max(0, days.filter(from => o.ageDays >= from).length - 1)] : null;
    };
    const known = occ.map(o => ({ ...o, want: wants(o) })).filter(o => o.want);
    if (!known.length || !mostGround(occ, known)) return {};
    return Object.fromEntries(Object.keys(FEED_NAMES).map(el => {
      const spans = known.map(o => o.want[el]);
      return [el, spans.every(Array.isArray) ? [Math.min(...spans.map(s => s[0])), Math.max(...spans.map(s => s[1]))] : null];
    }));
  }

  const LAB_WORDS = { soil: 'Soil test', 'soil-extract': 'Soil extract', tissue: 'Leaf test', sap: 'Sap test' };
  const dirWord = dir => (dir < 0 ? 'low' : dir > 0 ? 'high' : 'in range');
  const shared = (list, ids) => !list.length || list.some(id => ids.has(id));
  const inWindow = (date, day) => date <= day && date > addDays(day, -FEED_RULE.readDays);
  /* The readings no fill has acted on yet, newest first. In one line of them, one that was acted on takes those before it along. */
  const unspent = (out, spent) => {
    const used = out.filter(spent);
    return out.filter(r => !used.some(u => u === r || (u.el === r.el && u.line === r.line && u.date > r.date))).reverse();
  };
  /* The lab tests of the beds it feeds. A test says low, high or in range by its own range or word; without either, by how far it has
     moved from the last one it can be set beside. In one line of tests the newest decides, and older ones that say the same back it. */
  function labReadings({ book, date, gardens, bedIds, spent }) {
    const LT = node ? require('./labtests.js') : root.LRFLabTests;
    const mine = LT.all(book).filter(t => LAB_WORDS[t.kind] && gardens.has(t.gardenId) && shared(t.bedIds || [], bedIds) && t.date <= date).sort((x, y) => x.date.localeCompare(y.date));
    const place = t => `${t.gardenId}|${[...(t.bedIds || [])].sort().join()}`, before = [], out = [];
    for (const t of mine) {
      const said = {};
      for (const r of Array.isArray(t.readings) ? t.readings : []) {
        const el = LT.elementOf(r.analyte), value = LT.numeric(r.value), word = LT.readingWord(r);
        if (!el || LT.analyteKey(r.analyte) === 'ammonium') continue;
        const row = { ...r, kind: t.kind, place: place(t), date: t.date, value };
        const last = before.filter(x => x.place === row.place && x.value > 0 && value !== null && LT.comparable(x, row)).at(-1);
        before.push(row);
        const moved = last ? value / last.value - 1 : 0;
        const dir = word ? { low: -1, high: 1 }[word] || 0 : last ? (Math.abs(moved) > FEED_RULE.changed ? Math.sign(moved) : 0) : null;
        if (dir === null || !inWindow(t.date, date)) continue;
        const figure = value === null ? '' : `, ${value.toLocaleString('en-US')}${r.unit === '%' ? '' : ' '}${r.unit || ''}`.trimEnd();
        const text = word ? `${LAB_WORDS[t.kind]}: ${FEED_NAMES[el]} ${dirWord(dir)}${figure}` : `${LAB_WORDS[t.kind]}: ${FEED_NAMES[el]} ${dir ? `${dir < 0 ? 'down' : 'up'} ${Math.round(Math.abs(moved) * 100)}%` : 'much the same'}${figure}`;
        (said[el] ||= []).push({ el, dir, kind: t.kind, date: t.date, id: `lab:${t.id}:${el}`, line: `${t.kind}|${row.place}`, text });
      }
      // one test is one reading of an element, however many figures the lab prints for it
      for (const rows of Object.values(said)) for (const dir of rows.some(r => r.dir) ? [-1, 1] : [0]) out.push(...rows.filter(r => r.dir === dir).slice(0, 1));
    }
    const live = unspent(out, spent);
    return live.filter(r => {
      const newest = live.filter(x => x.el === r.el && x.line === r.line);
      return newest.some(x => x.date === newest[0].date && x.dir === r.dir);
    });
  }
  /* What the farm walk found: a plant that looks short of an element, or tops too thick with nitrogen. One look is one reading however
     many walks see it, because an old leaf does not heal; one answered as gone or better says nothing more. */
  function walkReadings({ book, date, gardens, bedIds, spent }) {
    const walks = Object.entries(book.walks || {}).filter(([, w]) => w && gardens.has(w.gardenId) && w.date <= date).sort(([, x], [, y]) => x.date.localeCompare(y.date)), out = [];
    for (const [key, walk] of walks) for (const [find, row] of Object.entries(walk.problems || {})) {
      const guide = G.problems[row?.code], el = row?.code === 'bullish' ? 'N' : guide?.element;
      if (!FEED_NAMES[el] || !inWindow(walk.date, date) || !shared([...(row.beds || []), row.bedId].filter(Boolean), bedIds)) continue;
      const answers = walks.flatMap(([, w]) => Object.values(w.answers || {})).filter(a => a?.walk === key && (a.find === find || (row.id && a.find === row.id)));
      if (['gone', 'better'].includes(answers.at(-1)?.answer)) continue;
      out.push({ el, dir: row.code === 'bullish' ? 1 : -1, kind: 'walk', line: 'walk', date: walk.date, id: `walk:${key}:${find}`, text: `Farm walk: ${guide.label.charAt(0).toLowerCase()}${guide.label.slice(1)}` });
    }
    const live = unspent(out, spent);
    return live.filter((r, i) => live.findIndex(x => x.el === r.el && x.dir === r.dir) === i);
  }
  /* Tomatoes in the ground once they are 28 days in, where they hold most of what a Dosatron feeds: UVM's weekly nitrogen is theirs. */
  const soilTomatoes = occ => mostGround(occ, occ.filter(o => o.crop === 'tomato' && o.method === 'soil' && o.ageDays >= FEED_RULE.fromDay));
  /* The nitrogen that went out with the water in the last 7 days, where every watering of them is known. */
  function poundsReading({ eng, book, d, date, beds, occ, farmDay }) {
    if (!soilTomatoes(occ)) return [];
    const from = addDays(date, -7), changed = D.tanksOf(d).flatMap(t => D.changedFills(book, d, t.slot)).some(f => farmDay(f.at) > from);
    const runs = changed ? [] : W.groups(book, 'run').filter(g => g.chosen.feed && D.feedOf(g.chosen.feed.tankId) === d.id && farmDay(g.chosen.at) > from && farmDay(g.chosen.at) <= date);
    const pounds = runs.map(g => W.feedDelivery(g)).map(x => (!x || x.held ? null : x.plain ? 0 : x.totals ? x.totals.n : null)), ground = groundFed(eng, beds);
    if (!runs.length || pounds.some(lb => !finite(lb)) || !(ground > 0)) return [];
    const share = pounds.reduce((sum, lb) => sum + lb, 0) / ground * 1000 / FEED_RULE.lbNWeek;
    return [{ el: 'N', dir: share < FEED_RULE.short ? -1 : share > FEED_RULE.over ? 1 : 0, kind: 'pounds', date, id: 'pounds', text: `Fed in 7 days: ${Math.round(share * 100)}% of the nitrogen a tomato in the ground needs` }];
  }
  const groundFed = (eng, beds) => {
    const areas = new Map([...new Set(beds.map(b => b.gardenId))].map(id => [id, W.bedBasis(eng, eng.plan.gardens.find(g => g.id === id)).areaOf]));
    return beds.reduce((sum, b) => sum + areas.get(b.gardenId)(b.id), 0);
  };
  /* The newest drain EC of each crop that is judged by it, against what its roots are to stand in. A pour-through or a lab's EC of the same
     bag is another figure and is not read as one. It is known by which side it is on, so another check that says the same is nothing new. */
  function drainReadings({ eng, book, d, date, gardens, bedIds, occ, farmDay }) {
    const targets = targetsOf(eng, occ), out = [];
    const checks = W.fertilityChecks(book).filter(c => c.method === 'drain' && (c.bedId ? bedIds.has(c.bedId) : gardens.has(c.gardenId)))
      .map(c => ({ crop: occ.find(o => o.plantingId === c.plantingId || o.cropId === c.cropId)?.crop, date: c.date, ec: c.ec }));
    for (const w of Object.values(book.walks || {})) {
      if (w && gardens.has(w.gardenId)) checks.push(...Object.entries(w.drain || {}).map(([crop, row]) => ({ crop, date: w.date, ec: row?.ec })));
    }
    const changed = D.tanksOf(d).flatMap(t => D.changedFills(book, d, t.slot)).map(f => farmDay(f.at));
    for (const crop of new Set(occ.map(o => o.crop).filter(Boolean))) {
      const here = occ.filter(o => o.crop === crop && targets[o.plantingId]?.judgedBy === 'drain'), band = bandOf(here, targets, 'root');
      const last = band && checks.filter(c => c.crop === crop && finite(c.ec) && inWindow(c.date, date) && !changed.some(on => on >= c.date)).sort((x, y) => x.date.localeCompare(y.date)).at(-1);
      if (last) {
        const dir = last.ec < band[0] ? -1 : last.ec > band[1] ? 1 : 0;
        out.push({ dir, kind: 'drain', date: last.date, id: `drain:${crop}:${dir}`, text: `Drain EC ${last.ec}, ${dir ? `${dir < 0 ? 'under' : 'over'} the ${band[0]} to ${band[1]} wanted` : 'as wanted'}` });
      }
    }
    return out;
  }
  /* The heading the readings of one element give together. basis: them, the newest first. readings: how many say so. */
  function headingOf(rows, drain) {
    const pointed = rows.some(r => r.dir), all = rows.concat(pointed ? drain : []), up = all.filter(r => r.dir > 0), down = all.filter(r => r.dir < 0);
    const heading = !rows.length ? 'no test' : up.length && down.length ? 'disagree' : up.length ? 'rising' : down.length ? 'falling' : 'steady';
    return { heading, readings: { 'no test': 0, disagree: up.length + down.length, rising: up.length, falling: down.length, steady: rows.length }[heading],
      basis: all.slice().sort((x, y) => y.date.localeCompare(x.date)) };
  }

  const saltName = (book, id) => (book.products?.[id] || D.PRODUCTS[id])?.name || id;
  /**
   * The usual step for each element that is heading somewhere: half the way from its ppm to the middle of what the crop wants, and half
   * of that on one reading, by one salt weighed to 1/16 lb a gallon. fresh(e): whether a reading of it is newer than the last no.
   * open: the tanks that may be asked about now; another waits for its own fill.
   * Gives { rates, steps } and says on an element why it has none.
   */
  function feedStep(book, d, elements, fresh, open) {
    const rates = {}, steps = [], start = D.elements(book, d), by = Object.fromEntries(elements.map(e => [e.el, e]));
    for (const [el, salt] of FEED_SALTS) {
      const e = by[el], way = { falling: 1, rising: -1 }[e?.heading], slot = FEED_SLOT[el];
      if (!way || !e.aim || !finite(start[el]) || !fresh(e) || !open.includes(slot)) continue;
      const gap = (e.aim[0] + e.aim[1]) / 2 - start[el], none = text => e.basis.push({ kind: 'note', date: '', text });
      if (gap * way <= 0) {
        none(`The feed is already ${way > 0 ? 'over' : 'under'} the middle of what the crop wants, so it stays.`);
        continue;
      }
      const now = D.withRecipe(d, rates), rate = D.rateOf(now, slot), was = D.elements(book, now), more = D.elements(book, D.withRecipe(now, { [slot]: { ...rate, [salt]: (rate[salt] || 0) + 1 } }));
      const need = start[el] + gap * (e.readings > 1 ? 0.5 : 0.25) - was[el], scale = d.ratio / D.USUAL_RATIO;
      const lb = Math.round(need / (more[el] - was[el]) * scale / FEED_RULE.grain) * FEED_RULE.grain;
      if (lb * way <= 0) {
        none(steps.length ? 'What is added for another element covers it.' : 'The step comes to less than 1/16 lb a gallon.');
        continue;
      }
      const name = saltName(book, salt), next = Math.max(0, (rate[salt] || 0) + lb / scale), full = next * scale * d.tanks[slot].gallons;
      // by what the salt itself holds: a blend beside it that does not say its sulfur leaves the feed's own total unknown
      const holds = D.elementShares(book, salt), against = elements.find(x => x !== e && holds[x.el] > 0 && x.heading === (way > 0 ? 'rising' : 'falling'));
      const thick = slot === 'b' && D.tooThick(book, D.withRecipe(now, { b: { ...rate, [salt]: next } })), held = way > 0 && book.products?.[salt] ? W.stock(book, salt).balance : null;
      if (way < 0 && !(rate[salt] > 0)) none(`It comes from a blend, which can’t be weighed with less ${FEED_NAMES[el]}.`);
      else if (against) none(`${name} also moves ${FEED_NAMES[against.el]}, which is heading the other way.`);
      else if (thick) none(`No more ${name} will dissolve in this tank.`);
      else if (way > 0 && !book.products?.[salt]) none(`${name} would bring it up. It is not among your fertilizers.`);
      else if (held !== null && held < full) none(`${name} would bring it up. There is not enough on the shelf for a full tank.`);
      else {
        rates[slot] = Object.fromEntries(Object.entries({ ...rate, [salt]: next }).filter(([, x]) => x > 0));
        steps.push(e);
      }
    }
    return { rates, steps };
  }
  /* What a step rests on, and the test that would make it whole or take it back. */
  function stepWords(steps) {
    const say = (list, how) => (list.length ? `${upper(listOf(list.map(e => `${FEED_NAMES[e.el]} is ${e.heading === 'falling' ? 'low' : 'high'}`)))} on ${how}` : '');
    const one = steps.filter(e => e.readings < 2), kind = one[0]?.basis.find(b => b.kind !== 'note')?.kind;
    const test = { sap: 'Another sap test', tissue: 'Another leaf test', soil: 'Another soil test', 'soil-extract': 'Another soil test' }[kind] || 'A leaf test';
    return [say(steps.filter(e => e.readings > 1), 'readings that agree.'), one.length ? `${say(one, 'one reading, so half the usual step.')} ${test} that agrees makes it the full step, and one that does not takes it back.` : ''].filter(Boolean).join(' ');
  }

  /* The water the beds it feeds get, inches a day over their ground: the week's approved minutes, else what ran in the last 7 days. null
     where a valve's flow, its ground or a watering is not known. */
  function waterFed({ eng, book, date, bedIds, farmDay }) {
    const A = node ? require('./advicelog.js') : root.LRFAdviceLog, zones = W.values(book.zones).filter(z => (z.beds || []).some(id => bedIds.has(id)));
    if (!zones.length) return null;
    const kept = A.approvalOf(book, date)?.zones || {}, planned = zones.every(z => kept[z.id]), from = addDays(date, -7);
    let gallons = 0, ground = 0;
    for (const z of zones) {
      const flow = W.zoneRateOn(book, eng, z, asDate(date)), beds = (flow.beds.length ? flow.beds : z.beds).map(id => eng.bedOf(id)).filter(Boolean);
      ground += groundFed(eng, beds);
      if (planned) {
        gallons += flow.gpm > 0 ? kept[z.id].minutesADay * (7 - (kept[z.id].skipDays?.length || 0)) / 7 * flow.gpm : NaN;
        continue;
      }
      const runs = W.groups(book, 'run').filter(g => g.chosen.zoneId === z.id && farmDay(g.chosen.at) > from && farmDay(g.chosen.at) <= date);
      gallons += runs.length ? runs.reduce((sum, g) => sum + (W.water(g).gallons ?? NaN), 0) / 7 : NaN;
    }
    return gallons > 0 && ground > 0 ? W.inchesOver(gallons, ground) : null;
  }
  /* The soil's potassium class and its nitrate, from the newest lab test of the last 12 months. seen: the tests of those two days, by name. Another method than Modified Morgan is read
     by the lab's own word, never by its figure. */
  function soilFor({ book, date, gardens, bedIds }) {
    const LT = node ? require('./labtests.js') : root.LRFLabTests;
    const tests = LT.all(book).filter(t => LT.isSoil(t) && gardens.has(t.gardenId) && shared(t.bedIds || [], bedIds) && t.date <= date && t.date > addDays(date, -FEED_RULE.soilDays)).sort((x, y) => y.date.localeCompare(x.date));
    const classOf = r => {
      const value = LT.numeric(r.value), unit = String(r.unit || '').toLowerCase().replace(/\s/g, ''), acre = /^(lb|lbs|pounds)(\/|per)a(c|cre)?$/.test(unit) ? value : unit === 'ppm' && value !== null ? value * 2 : null;
      if (/morgan/i.test(r.method || '') && acre !== null) return SOIL_K_LB.filter(cut => acre >= cut).length;
      return { low: 0, 'in-range': 2, high: 3 }[LT.readingWord(r)] ?? null;
    };
    const readOn = el => t => (t.readings || []).filter(r => LT.elementOf(r.analyte) === el);
    const givesK = t => readOn('K')(t).some(r => classOf(r) !== null), givesNitrate = t => t.kind === 'soil' && finite(LT.soilFigures(t).nitrate), kTest = tests.find(givesK), nTest = tests.find(givesNitrate);
    const sameDay = (newest, has, what) => (newest ? tests.filter(t => t.date === newest.date && has(t)).map(t => `lab:${t.id}:${what}`) : []);
    // of several beds tested on one day the one in the middle stands, and of two the lower
    const classes = kTest ? tests.filter(t => t.date === kTest.date).flatMap(readOn('K')).map(classOf).filter(c => c !== null).sort((x, y) => x - y) : [];
    return { k: classes.length ? SOIL_K[classes[(classes.length - 1) >> 1]] : null, date: kTest?.date || null, seen: [...(kTest ? sameDay(kTest, givesK, 'K') : ['soil:none']), ...sameDay(nTest, givesNitrate, 'nitrate')], nitrate: nTest ? LT.soilFigures(nTest).nitrate : 0,
      low: new Set(['P', 'Mg', 'S'].filter(el => readOn(el)(tests.find(t => readOn(el)(t).length) || {}).some(r => LT.readingWord(r) === 'low'))) };
  }
  /* The recipe for a tomato in the ground on calcium nitrate and potassium nitrate. The soil's potassium sets how much goes with each
     pound of nitrogen, and the season's nitrogen, less the soil's own nitrate, over the water of the week sets the ppm. */
  function soilRecipe(at, ppmNow) {
    const { d } = at, soil = soilFor(at), inches = waterFed(at), season = Math.max(0, FEED_RULE.seasonN - soil.nitrate * 2) / FEED_RULE.seasonN;
    const wanted = inches ? D.ppmFor({ lbNPer1000SqFtWeek: FEED_RULE.lbNWeek * season, litresPerSqMDay: inches * MM_PER_IN }) : ppmNow.N, ppmN = Math.min(FEED_RULE.mostN, wanted);
    const base = D.baseRecipe({ ppmN, soilK: soil.k, ratio: d.ratio }), scale = d.ratio / D.USUAL_RATIO, rates = {};
    for (const slot of ['a', 'b']) rates[slot] = Object.fromEntries(Object.entries(base[slot]).map(([id, lb]) => [id, Math.round(lb / FEED_RULE.soilGrain) * FEED_RULE.soilGrain / scale]).filter(([, lb]) => lb > 0));
    const words = [soil.k ? `Soil potassium is ${soil.k === 'over' ? 'more than enough' : soil.k} on the test of ${asDate(soil.date).toLocaleDateString('en-US', { month: 'long', day: 'numeric' })}.` : 'No soil test yet, so potassium is taken as medium.',
      inches ? `At ${round(inches, 2)} inches of water a day nitrogen comes to ${Math.round(ppmN)} ppm${wanted > ppmN ? ', the most a recipe gives' : ''}.` : 'The water is not known, so nitrogen stays as it is.'];
    return { rates, soil, words: words.join(' ') };
  }

  /* When its tanks run out: { day, due, open }. day: when the first does, or null while nothing says. due: is one of them to be filled
     within the days a fill is planned ahead? open: the tanks a new recipe can be asked about, which leaves out one that was filled today
     or is known to have days to go: what was weighed into it is in it, and its next fill is asked about when that is due. */
  function fillsAhead(book, d, date, farmDay) {
    const tanks = D.tanksOf(d).map(t => ({ slot: t.slot, ...D.level(book, t) })).map(l => ({ slot: l.slot, today: l.state === 'full' && farmDay(l.at) === date,
      days: l.state === 'empty' ? 0 : l.state === 'full' && l.days !== null ? Math.max(0, daysBetween(date, addDays(farmDay(l.at), l.days))) : null }));
    const known = tanks.map(t => t.days).filter(n => n !== null), soon = t => t.days !== null && t.days <= FEED_RULE.dueDays && !t.today;
    return { day: known.length ? addDays(date, Math.min(...known)) : null, due: tanks.some(soon), open: tanks.filter(t => soon(t) || (t.days === null && !t.today)).map(t => t.slot) };
  }
  /* Recipes of two tanks, as what is weighed at the scale: do they differ by the least that is weighed, in any product? */
  const differs = (d, was, now, least) => Object.keys(now).some(slot => [...new Set([...Object.keys(was[slot] || {}), ...Object.keys(now[slot])])]
    .some(id => Math.abs((now[slot][id] || 0) - (was[slot]?.[id] || 0)) * d.ratio / D.USUAL_RATIO >= least - 1e-9));

  /**
   * One Dosatron's feed on a day. ctx: { engine, book }. Gives
   *   ratio, fillDay (null while no tank's days are known), elements: [{ el, ppm, why, aim, heading, basis: [{ kind, date, text }], readings }]
   *     why: what is missing where ppm is null. basis also holds, with no date, why nothing is suggested for the element
   *   suggestion: null, or { atFill, basis: 'one' | 'agree' | 'soil', answer: 'waiting' | 'accepted', at (when it was said yes to),
   *     recipe: [{ tank, product, lbPerGal, lbFullTank, from, to }] (the change in each product, pounds a gallon of stock, and what it goes from and
   *     to), change: [{ el, ppm }], backsIt, next: { a?, b? } (each changed tank's whole recipe, pounds a gallon at 1:200),
   *     seen (the readings of what it changes, by name) }
   */
  function feedGuide(ctx, dosatronId, day) {
    const eng = ctx.engine, book = ctx.book || waterFeedOf(eng), d = D.one(book, dosatronId), date = iso(day);
    if (!d) return null;
    const Q = node ? require('./equipment.js') : root.LRFEquipment, A = node ? require('./advicelog.js') : root.LRFAdviceLog, tz = Q.farmTimeZone(eng.plan), farmDay = t => Q.farmDayOf(t, tz);
    const beds = D.bedsFed(book, eng.plan, d.id), bedIds = new Set(beds.map(b => b.id)), occ = occupants(eng, [...bedIds], date), pair = D.isPair(d), answers = A.feedAnswers(book, d.id);
    const at = { eng, book, d, date, farmDay, beds, bedIds, gardens: new Set(beds.map(b => b.gardenId)), occ };
    const changes = Object.fromEntries(D.tanksOf(d).map(t => [t.slot, D.changedFills(book, d, t.slot).map(fill => ({ day: farmDay(fill.at),
      yes: fill.mix ? answers.filter(a => a.fate === 'approved' && a.recipe?.[t.slot] && Date.parse(a.at) <= Date.parse(fill.at)).at(-1) : null }))]));
    // a recipe that was said yes to used the readings it was given for, in whichever tank; any other change makes the older ones out of date
    at.spent = r => Object.entries(changes).some(([slot, fills]) => fills.some(c => (c.yes ? (c.yes.seen || []).includes(r.id) : slot === (pair ? FEED_SLOT[r.el] : 'a') && r.date <= c.day)));
    const rows = [...labReadings(at), ...walkReadings(at), ...poundsReading(at)], drain = drainReadings(at);
    const ppm = D.elements(book, d), set = D.tanksOf(d).every(t => D.mixOf(book, d, t.slot)), aim = feedAim(occ);
    const why = el => (!set ? 'strength not set' : `${listOf(ppm.unknown.map(id => saltName(book, id)))} does not say its ${FEED_NAMES[el]}`);
    const elements = Object.keys(FEED_NAMES).map(el => ({ el, ppm: finite(ppm[el]) ? round(ppm[el], 1) : null, why: finite(ppm[el]) ? '' : why(el), aim: aim[el] || null, ...headingOf(rows.filter(r => r.el === el), drain) }))
      .filter(e => e.el !== 'S' || e.ppm !== null || e.readings);
    const ahead = fillsAhead(book, d, date, farmDay), out = { ratio: d.ratio, fillDay: ahead.day, elements, suggestion: null }, last = answers.at(-1);
    const suggest = (rates, more) => {
      const now = D.withRecipe(d, rates), after = D.elements(book, now), scale = d.ratio / D.USUAL_RATIO;
      const recipe = Object.keys(rates).sort().flatMap(slot => [...new Set([...Object.keys(D.rateOf(d, slot)), ...Object.keys(rates[slot])])].map(id => {
        const from = (D.rateOf(d, slot)[id] || 0) * scale, to = (rates[slot][id] || 0) * scale;
        return { tank: slot === 'a' ? 1 : 2, product: saltName(book, id), lbPerGal: round(to - from, 4), lbFullTank: round((to - from) * d.tanks[slot].gallons, 2), from: round(from, 4), to: round(to, 4) };
      })).filter(x => x.lbPerGal);
      const change = elements.filter(e => e.ppm !== null).map(e => ({ el: e.el, ppm: round(after[e.el] - ppm[e.el], 1) })).filter(x => Math.abs(x.ppm) >= 0.5).sort((x, y) => Math.abs(y.ppm) - Math.abs(x.ppm));
      const seen = rows.filter(r => r.kind !== 'pounds' && change.some(x => x.el === r.el)).concat(drain).map(r => r.id);
      return recipe.length ? { atFill: out.fillDay, recipe, change, next: rates, seen, ...more } : null;
    };
    const plain = () => {
      for (const e of elements) e.basis = e.basis.map(({ kind, date: on, text }) => ({ kind, date: on, text }));
      return out;
    };
    if (!pair || !set) return plain();
    const waiting = Object.fromEntries(['a', 'b'].map(slot => [slot, D.saidYes(book, d, slot)]).filter(([, rate]) => rate));
    if (Object.keys(waiting).length) {
      out.suggestion = suggest(waiting, { basis: last.basis, answer: 'accepted', at: last.at, backsIt: '' });
      return plain();
    }
    // a recipe changed on Set-up is not in the tank yet, so no reading tells of it
    if (d.autopilot === false || !ahead.due || ['a', 'b'].some(slot => D.oldMix(book, d, slot))) return plain();
    const no = last?.fate === 'declined' ? last : null, isNew = id => !no || !(no.seen || []).includes(id);
    if (d.formula === 'nitrates') {
      for (const e of elements) if (['P', 'Mg', 'S'].includes(e.el)) e.basis.push({ kind: 'note', date: '', text: 'This mix brings none. It comes from the soil.' });
      if (!soilTomatoes(occ)) return plain();
      const { rates, soil, words } = soilRecipe(at, ppm), now = { a: D.rateOf(d, 'a'), b: D.rateOf(d, 'b') }, short = [...soil.low].map(el => FEED_NAMES[el]);
      elements.find(e => e.el === 'N').basis.push({ kind: 'note', date: '', text: 'What the soil’s organic matter gives is not taken off.' });
      if (D.tooThick(book, D.withRecipe(d, rates))) {
        elements.find(e => e.el === 'K').basis.push({ kind: 'note', date: '', text: 'What the soil test asks for will not dissolve in this tank at this ratio.' });
      } else if (soil.seen.some(isNew) && differs(d, now, Object.fromEntries(ahead.open.map(slot => [slot, rates[slot]])), FEED_RULE.grain)) {
        out.suggestion = suggest(rates, { basis: 'soil', answer: 'waiting', at: null, seen: soil.seen, backsIt: `${words}${short.length ? ` The soil test is low in ${listOf(short)}, which this mix does not bring.` : ''}` });
      }
      return plain();
    }
    const { rates, steps } = feedStep(book, d, elements, e => e.basis.some(r => r.dir && r.kind !== 'pounds' && isNew(r.id)), ahead.open);
    if (steps.length) out.suggestion = suggest(rates, { basis: steps.some(e => e.readings < 2) ? 'one' : 'agree', answer: 'waiting', at: null, backsIt: stepWords(steps) });
    return plain();
  }

  /* ---------- Evidence: three cadences, three levels of trust ----------
     Sensors are the least accurate; the weekly walk is the grower's eye; a lab test (SME of the root zone, tissue), about
     monthly and at once when a problem is documented, is the most. A lab test corrects the probes: calibration { factor, from,
     unstable } is worked out from the lab and probe pairs equipment.pairLabWithProbe makes (main's rule, not copied here). */
  const TRUST = { lab: 'high', checkin: 'medium', 'sensor-calibrated': 'medium', sensor: 'low' };
  /* The root zone's EC as an SME would read it: a lab test of the last 7 days stands; else the probe corrected by the last
     test's factor (35 days at most: START); else the probe as read, low trust. */
  function rootZoneEC({ date, sme, probe, calibration }) {
    const lab = (sme || []).filter(t => finite(t.ec) && daysBetween(t.date, date) >= 0 && daysBetween(t.date, date) <= 7).pop();
    if (lab) return { ec: lab.ec, source: 'lab', trust: TRUST.lab, from: lab.date };
    if (!finite(probe)) return { ec: null, source: null, trust: null };
    if (calibration && !calibration.unstable && daysBetween(calibration.from, date) <= 35) return { ec: round(probe * calibration.factor, 2), source: 'sensor-calibrated', trust: TRUST['sensor-calibrated'], from: calibration.from };
    const note = !calibration ? 'probe never checked against a lab test' : calibration.unstable ? 'probe factor swung by more than half between tests' : 'probe factor is over 35 days old';
    return { ec: probe, source: 'sensor', trust: TRUST.sensor, note };
  }
  /* Tissue results become tasks, never a lean: under range is corrected by injection first, foliar where injection cannot reach
     in time. */
  function tissueTasks(tissue, ranges) {
    const out = [];
    for (const [el, v] of Object.entries((tissue && tissue.values) || {})) {
      const r = ranges && ranges[el];
      if (!r || !finite(v)) continue;
      if (v < r[0]) out.push({ kind: 'nutrient', element: el, value: v, range: r, act: 'inject', text: `${el} low in tissue (${v} against ${r[0]}–${r[1]}). Correct through the injector; foliar only if it cannot wait.` });
      else if (v > r[1]) out.push({ kind: 'nutrient', element: el, value: v, range: r, act: 'reduce', text: `${el} high in tissue (${v} against ${r[0]}–${r[1]}). Ease it in the recipe.` });
    }
    return out;
  }
  /* Values read from a PDF are checked against what is possible before the grower sees them, so a misread decimal stands out. START. */
  const PLAUSIBLE = { ec: [0.1, 10], ph: [3.5, 9.5], N: [0.5, 8], P: [0.05, 2], K: [0.5, 10], Ca: [0.2, 8], Mg: [0.05, 2], 'NO3-N': [0, 600] };
  function checkLabValues(values, ranges = PLAUSIBLE) {
    return Object.entries(values || {}).map(([key, v]) => {
      const r = ranges[key];
      const ok = finite(v) && (!r || (v >= r[0] && v <= r[1]));
      return { key, value: v, ok, note: ok ? null : !finite(v) ? 'not a number' : `outside ${r[0]}–${r[1]}: check the decimal and the unit` };
    });
  }

  /* ================= Root zone, water and feed as one loop =================
     1. Each zone keeps a soil-water account (FAO-56 ch. 8): what the crop drew (ETc) less what was put on.
     2. What the grower feels in the soil and what a probe says overrule the account. A wet or saturated reading alone holds water; a
        dry one adds water only when the account agrees, or it is offered marked as one source.
     3. Feed rides on water. A dull week that needs less water also needs less feed: nothing to make up. Water held back for
        another reason raises the strength to keep the dose, within a salt ceiling and the dial; a week owed at most.
     4. Tanks and their refills are main's (waterfeed.refill, reminder). */
  const WATER_GUIDE_ENTRIES = [
    ...Object.entries(G.crops),
    ...Object.entries(G.kcOnly || {})
  ];
  const DEPLETION_P = Object.fromEntries(
    WATER_GUIDE_ENTRIES
      .filter(([, entry]) => entry.water && entry.water.depletionP)
      .map(([crop, entry]) => [crop, entry.water.depletionP.value.p])
  );
  const ROOT_DEPTH = Object.fromEntries(
    WATER_GUIDE_ENTRIES
      .filter(([, entry]) => entry.water && entry.water.rootDepth)
      .map(([crop, entry]) => [crop, entry.water.rootDepth.value])
  );
  const USABLE_WATER_IN_PER_FT = 1.0;   // START until a soil test sets it: on the low side of FAO-56 Table 19, which gives 0.7 to 1.4 for loamy sand and 1.3 to 1.8 for sandy loam
  const DEFAULT_ET0_IN = 0.15;
  const TUNE_SPREAD = 1.25;
  const SOIL_DEFAULTS = { soil: { tawIn: 1.7 }, bag: { tawIn: 0.4, leach: 0.15 } };   // START: loam ~0.14 in/in over a 12 in drip root zone (FAO-56 Table 19: 0.13-0.18)
  const FEEL = { soggy: 0, wet: 0.15, moist: 0.5, dry: 1.1 };   // where each squeeze answer puts the account, as a share of RAW: START
  function depletionP(crop, etcMm) {
    const entry = G.crops[crop] || (G.kcOnly && G.kcOnly[crop]);
    const rule = entry && entry.water && entry.water.depletionP && entry.water.depletionP.value;
    const p0 = rule ? rule.p : 0.5;
    const ref = rule ? rule.refEtcMm : 5;
    const slope = rule ? rule.slope : 0.04;
    return round(clamp(p0 + slope * (ref - (finite(etcMm) ? etcMm : ref)), 0.1, 0.8), 2);
  }
  /* A probe read against itself: today's dawn reading over the level it settles to a day after a soaking. START cut-offs. */
  function probeFeel(ratio) {
    if (!finite(ratio)) return null;
    if (ratio >= 1.05) return 'soggy';
    if (ratio >= 0.95) return 'wet';
    return ratio >= 0.8 ? 'moist' : 'dry';
  }
  const PROBE_STATES = { none: null, 'no-probe': 'No probe', learning: 'Learning', ready: null };
  const FULL_DAY_HOURS = 24;
  /* Towers and nursery benches carry no soil probes and get no moisture status (#309 carried into #450). */
  function noProbeSpace(bed, opts) {
    const kind = opts && opts.spaceKind;
    if (kind) {
      return kind === 'tower' || kind === 'bench';
    }
    if (opts && opts.eng && bed) {
      return opts.eng.isTower(bed) || opts.eng.isRack(bed);
    }
    if (!bed || bed.type === 'CT') {
      return false;
    }
    const garden = opts && opts.garden;
    const type = String(bed.type || '');
    const tower = /site|tower/i.test(type) || (garden && garden.type === 'towers');
    const bench = (garden && garden.type === 'micro') || /^(rack|bench)$/i.test(type);
    return Boolean(tower || bench);
  }
  function parseCutoffMs(raw) {
    if (raw == null || raw === '') {
      return Infinity;
    }
    if (raw instanceof Date) {
      const ms = raw.getTime();
      return Number.isFinite(ms) ? ms : Infinity;
    }
    if (typeof raw === 'number') {
      return Number.isFinite(raw) ? raw : Infinity;
    }
    const text = String(raw).trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(text)) {
      const ms = Date.parse(`${text}T23:59:59.999Z`);
      return Number.isFinite(ms) ? ms : Infinity;
    }
    const ms = Date.parse(text);
    return Number.isFinite(ms) ? ms : Infinity;
  }
  /* A bed's probe readiness (#309 carried into #450): towers and nursery benches carry no probes ('none', label null);
     a bed with no active probe placement says "No probe" ('no-probe'); a placement with less than a full day (24 h) of
     readings since it started says "Learning" ('learning'); once it has a full day it is 'ready' (ready: true). */
  function probeState(bed, probe, opts = {}) {
    if (noProbeSpace(bed, opts)) {
      return { state: 'none', label: PROBE_STATES.none, method: null, ready: false };
    }
    const method = methodOf(bed, opts && opts.link);
    if (!probe || typeof probe !== 'object' || Array.isArray(probe)) {
      return { state: 'no-probe', label: PROBE_STATES['no-probe'], method, ready: false };
    }
    const placement = probe.placement !== undefined ? probe.placement : (probe.startAt !== undefined || probe.id !== undefined ? probe : null);
    if (!placement || typeof placement !== 'object' || Array.isArray(placement)) {
      return { state: 'no-probe', label: PROBE_STATES['no-probe'], method, ready: false };
    }
    const asOfRaw = opts && opts.asOf !== undefined ? opts.asOf : probe.asOf;
    const isBareAsOf = typeof asOfRaw === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(asOfRaw.trim());
    const asOfMs = parseCutoffMs(asOfRaw);
    const startHasText = placement.startAt != null && placement.startAt !== '';
    const startMs = startHasText ? Date.parse(String(placement.startAt)) : NaN;
    if (startHasText && !Number.isFinite(startMs)) {
      return { state: 'no-probe', label: PROBE_STATES['no-probe'], method, ready: false };
    }
    const endHasText = placement.endAt != null && placement.endAt !== '';
    const endMs = endHasText ? Date.parse(String(placement.endAt)) : Infinity;
    if (Number.isFinite(startMs) && startMs > asOfMs) {
      return { state: 'no-probe', label: PROBE_STATES['no-probe'], method, ready: false };
    }
    if (endHasText && (!Number.isFinite(endMs) || endMs <= asOfMs || (Number.isFinite(startMs) && endMs <= startMs))) {
      return { state: 'no-probe', label: PROBE_STATES['no-probe'], method, ready: false };
    }
    const minHours = finite(opts && opts.fullDayHours) && opts.fullDayHours > 0 ? opts.fullDayHours : FULL_DAY_HOURS;
    const capMs = Math.min(endMs, asOfMs);
    if (Number.isFinite(startMs) && Number.isFinite(capMs) && !isBareAsOf && (capMs - startMs) < minHours * 3600000) {
      return { state: 'learning', label: PROBE_STATES.learning, method, ready: false };
    }
    let hasFullDay = false;
    if (finite(probe.fullDays)) {
      hasFullDay = probe.fullDays >= 1;
    } else if (finite(probe.spanHours)) {
      hasFullDay = probe.spanHours >= minHours;
    } else if (Array.isArray(probe.readings)) {
      let minMs = Infinity;
      let maxMs = -Infinity;
      let count = 0;
      for (const r of probe.readings) {
        let ms = NaN;
        if (r instanceof Date) {
          ms = r.getTime();
        } else if (typeof r === 'object' && r !== null) {
          if (finite(r.ms)) {
            ms = r.ms;
          } else {
            const rawTime = r.observedAt != null && r.observedAt !== '' ? r.observedAt : r.at;
            ms = rawTime != null ? Date.parse(String(rawTime)) : NaN;
          }
        } else if (typeof r === 'number') {
          ms = Number.isFinite(r) ? r : NaN;
        } else if (typeof r === 'string') {
          ms = Date.parse(r);
        }
        if (!Number.isFinite(ms)) {
          continue;
        }
        if (Number.isFinite(startMs) && ms < startMs) {
          continue;
        }
        if (ms > capMs) {
          continue;
        }
        if (ms < minMs) {
          minMs = ms;
        }
        if (ms > maxMs) {
          maxMs = ms;
        }
        count++;
      }
      if (count >= 2) {
        const spanHours = (maxMs - minMs) / 3600000;
        hasFullDay = spanHours >= minHours;
      }
    } else if (Array.isArray(probe.days)) {
      const startText = placement.startAt != null ? String(placement.startAt).trim() : '';
      const startDay = opts && opts.startDay ? String(opts.startDay).slice(0, 10) : (/^\d{4}-\d{2}-\d{2}/.test(startText) ? startText.slice(0, 10) : '');
      const startsAtMidnight = (!opts || !opts.startDay || startText.slice(0, 10) === startDay) && /^\d{4}-\d{2}-\d{2}T00:00:00(?:\.0+)?(?:Z|[+-]\d{2}:?\d{2})?$/i.test(startText);
      const asOfDay = asOfRaw != null && /^\d{4}-\d{2}-\d{2}/.test(String(asOfRaw).trim()) ? String(asOfRaw).trim().slice(0, 10) : '';
      const endText = placement.endAt != null ? String(placement.endAt).trim() : '';
      const endDay = /^\d{4}-\d{2}-\d{2}/.test(endText) ? endText.slice(0, 10) : '';
      hasFullDay = probe.days.some(d => {
        const dayStr = typeof d === 'string' ? d.slice(0, 10) : (d && typeof d.date === 'string' ? d.date.slice(0, 10) : '');
        if (!/^\d{4}-\d{2}-\d{2}$/.test(dayStr)) {
          return false;
        }
        if (asOfDay && dayStr > asOfDay) {
          return false;
        }
        if (endDay && dayStr >= endDay) {
          return false;
        }
        if (!startDay) {
          return true;
        }
        return startsAtMidnight ? dayStr >= startDay : dayStr > startDay;
      });
    }
    if (!hasFullDay) {
      return { state: 'learning', label: PROBE_STATES.learning, method, ready: false };
    }
    const feel = finite(probe.ratio) ? probeFeel(probe.ratio) : (probe.feel || null);
    return { state: 'ready', label: PROBE_STATES.ready, method, ready: true, feel };
  }
  // A confirmed leak belongs to the walk. Keep the interval even after the repair:
  // re-reading last week must never turn lost water back into irrigation.
  function isDayStr(text) {
    if (typeof text !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
    return E.d2s(asDate(text)) === text;
  }
  function endOfFarmDay(dayStr, farmDay) {
    const next = addDays(dayStr, 1);
    let lo = Date.parse(next + 'T00:00:00Z') - 15 * 3600000;
    let hi = Date.parse(next + 'T00:00:00Z') + 15 * 3600000;
    while (lo < hi) {
      const mid = Math.floor((lo + hi) / 2);
      if (farmDay(mid) < next) lo = mid + 1;
      else hi = mid;
    }
    return lo - 1;
  }
  function leakRepairDay(book, walkDay, row, startDay) {
    const tick = row.fixedAt && row.id ? book.tasks?.[row.id]?.tick : null;
    const raw = isDayStr(row.fixedOn) ? row.fixedOn
      : (tick && tick.at === row.fixedAt && isDayStr(tick.on) ? tick.on : null);
    if (!raw) return null;
    const floor = isDayStr(walkDay) ? walkDay : startDay;
    return raw >= floor ? raw : null;
  }
  function resolveLeakEnd(book, walkDay, row, start, farmDay) {
    const rawEnd = Date.parse(row.fixedAt);
    const hasFixedAt = row.fixedAt != null && row.fixedAt !== '';
    const fixedOn = leakRepairDay(book, walkDay, row, farmDay(start));
    if (fixedOn && (!hasFixedAt || rawEnd >= start)) {
      if (finite(rawEnd) && rawEnd >= start && farmDay(rawEnd) === fixedOn) return rawEnd;
      return endOfFarmDay(fixedOn, farmDay);
    }
    return rawEnd >= start ? rawEnd : Infinity;
  }
  function leakIntervals(book, zoneId, farmDay, tz) {
    const Q = node ? require('./equipment.js') : root.LRFEquipment;
    const zone = tz || (typeof farmDay === 'function' ? null : Q.farmTimeZone());
    const dayOf = typeof farmDay === 'function' ? farmDay : (ms => Q.farmDayOf(ms, zone));
    const intervals = [];
    for (const walk of Object.values(book.walks || {})) {
      for (const row of Object.values(walk?.leaks || {})) {
        if (!row || row.zoneId !== zoneId || row.result !== 'found') continue;
        const start = Date.parse(row.foundAt);
        if (!finite(start)) continue;
        const walkDay = typeof walk?.date === 'string' ? walk.date : null;
        const end = resolveLeakEnd(book, walkDay, row, start, dayOf);
        intervals.push({ ...row, walkDay, start, end, tz: zone });
      }
    }
    return intervals.sort((a, b) => a.start - b.start);
  }
  function lostWater(book, zoneId, at, timeZone) {
    const ms = Date.parse(at);
    const Q = node ? require('./equipment.js') : root.LRFEquipment;
    const tz = Q.farmTimeZone(timeZone);
    return leakIntervals(book, zoneId, t => Q.farmDayOf(t, tz), tz).some(i => ms >= i.start && ms < i.end);
  }
  // A day may straddle discovery or repair. Apportion its irrigation by the
  // recorded gallons, leaving rain, crop use and probe readings untouched.
  function countedDays(eng, zoneId, days, intervals) {
    if (!intervals?.length) return days;
    const Q = node ? require('./equipment.js') : root.LRFEquipment;
    const tz = Q.farmTimeZone(eng.plan);
    const farmDay = ms => Q.farmDayOf(ms, tz);
    const book = waterFeedOf(eng);
    const active = intervals.map(i => (i.tz && i.tz !== tz
      ? { ...i, end: resolveLeakEnd(book, i.walkDay, i, i.start, farmDay), tz }
      : i));
    let runs;
    return days.map(day => {
      const x = day.runs ? { ...day, runs: day.runs.filter(r => !lostWater(book, zoneId, r.at, tz)) } : day;
      const overlaps = active.some(i => x.date >= farmDay(i.start) && (!finite(i.end) || x.date <= farmDay(i.end)));
      if (!overlaps || !x.appliedIn) return x;
      if (finite(Date.parse(x.at))) return lostWater(book, zoneId, x.at, tz) ? { ...x, appliedIn: 0 } : x;
      runs ??= W.groups(book, 'run').filter(g => g.chosen.zoneId === zoneId && g.chosen.status !== 'Skipped');
      let total = 0;
      let kept = 0;
      for (const group of runs) {
        const at = group.chosen.at;
        if (!finite(Date.parse(at)) || farmDay(Date.parse(at)) !== x.date) continue;
        const { gallons } = W.water(group);
        if (!finite(gallons)) return { ...x, appliedIn: 0 };
        total += gallons;
        if (!lostWater(book, zoneId, at, tz)) kept += gallons;
      }
      return { ...x, appliedIn: total > 0 ? x.appliedIn * kept / total : 0 };
    });
  }

  function leakState(book, zoneId, date, farmDay) {
    const intervals = leakIntervals(book, zoneId, farmDay).filter(i => farmDay(i.start) <= date);
    const open = intervals.find(i => !finite(i.end) || farmDay(i.end) > date);
    const fixed = Math.max(-Infinity, ...intervals.filter(i => finite(i.end) && farmDay(i.end) <= date).map(i => i.end));
    const day = finite(fixed) ? farmDay(fixed) : null;
    const nextMonday = day && addDays(day, 7 - (asDate(day).getDay() + 6) % 7);
    return { open, fixed, held: !!open || !!day && date < nextMonday, nextMonday, intervals };
  }

  // Each draw is judged against earlier draws only. The median absolute deviation
  // resists an isolated bad fill. A dismissed reading explicitly extends the limit.
  function drawSign(history, measured, floor) {
    const last = history.at(-1);
    if (!last) return null;
    const past = history.slice(0, -1).map(x => x.percent);
    const center = median(past);
    const spread = median(past.map(x => Math.abs(x - center)));
    const learning = !measured && history.length < 6;
    const learned = Math.max(measured ? 110 : 125, center + 3 * spread, floor);
    const upper = learning ? Math.max(150, floor) : learned;
    const lower = learning ? 75 : 200 - learned;
    return { ...last, upper, lower, measured, learning, history, kind: 'draw',
      high: last.percent > upper, low: last.percent < lower, strong: last.percent > 100 + 2 * (upper - 100) };
  }
  const HOUR_MS = 3600000;
  const UNSEEN_MS = 7 * 24 * HOUR_MS;   // START: walks are a week apart, so a leak may have run that long before one found it
  // mended: the zone's leaks since marked fixed, each { start, end }. seatedAt: when the meter was last put back in the soil.
  function meterSigns(points, runs, dry, mended = [], seatedAt = null) {
    let rise = null;
    const ordered = points.slice().sort((a, b) => a.ms - b.ms);
    const fixed = Math.max(-Infinity, ...mended.map(m => m.end));
    const since = ordered.filter(p => p.ms > fixed);   // water that rose before the repair was the old leak's
    for (let i = 1; i < since.length; ++i) {
      const end = since[i];
      for (let j = i - 1; j >= 0; --j) {
        const start = since[j];
        if (end.ms - start.ms > 6 * HOUR_MS || end.scale !== start.scale) break;
        const gain = end.value - start.value;
        if (gain < 8 || start.ms === end.ms) continue;
        if (runs.some(r => r.ms <= end.ms && r.end >= start.ms - 2 * HOUR_MS)) break;
        if (!dry(start.ms, end.ms)) break;
        if (!rise || Date.parse(rise.at) < end.ms || gain > rise.gain) rise = { kind: 'rise', gain, at: end.at, strong: gain > 16, points: since.slice(j, i + 1) };
      }
    }
    // Compare consecutive runs with the same meter's history, normalized to a minute.
    // One isolated poor run must not lower the baseline for the very next run.
    // A repair keeps that history, or a second fault would go unseen while it is learned again. What was read while the drip was
    // broken, or may have been before a walk found it, is left out, and two weak runs count only when both came after the repair.
    let usual = [];
    let scale = null;
    let seated = false;
    let first = null;
    let weak = null;
    for (const [i, r] of runs.entries()) {
      const before = ordered.filter(p => p.ms <= r.ms && p.ms >= r.ms - 2 * HOUR_MS && p.ms >= (runs[i - 1]?.end || 0)).at(-1);
      const after = ordered.filter(p => p.ms >= r.end && p.ms <= r.end + 2 * HOUR_MS && p.ms < (runs[i + 1]?.ms || Infinity));
      if (!before || !after.length || after.at(-1).scale !== before.scale || r.minutes < 10 || r.disputed || !dry(before.ms, after.at(-1).ms)) {
        first = null;
        continue;
      }
      if (mended.some(m => before.ms <= m.end && after.at(-1).ms >= m.start - UNSEEN_MS)) {
        first = null;
        continue;
      }
      if (first && mended.some(m => first.ms < m.start && before.ms > m.end)) first = null;
      // On other marks, or pushed into the soil anew, a meter answers differently.
      const seat = seatedAt !== null && before.ms >= seatedAt;
      if (scale !== before.scale || seat !== seated) {
        usual = [];
        first = null;
        scale = before.scale;
        seated = seat;
      }
      const gain = Math.max(...after.map(p => p.value)) - before.value;
      const expected = median(usual) * r.minutes;
      if (expected > 0 && gain < expected / 3) {
        if (first) weak = { kind: 'weak', at: after.at(-1).at, gain, expected, minutes: r.minutes, points: [first, before, ...after] };
        first = before;
      } else {
        first = null;
        if (gain > 0) usual.push(gain / r.minutes);
      }
    }
    return [rise, weak].filter(Boolean);
  }

  // A raw Ecowitt % is not a point of usable water. Until the scale is marked,
  // accept only explicit usable-water readings, never raw sensor jumps.
  // Not held at 100: a leak may lift a meter past its full mark. scale names the
  // marks and the crop's share a point is read by: across two scales nothing is compared.
  function leakMeters(eng, book, opts, farmDay, date, tz, Q) {
    const series = new Map();
    const placements = Q.activePlacements(book);
    for (const r of [...Object.values(book.soil || {}), ...(opts.readings || [])]) {
      if (!r || book.voids?.[r.id] || r.kind !== 'soilmoisture') continue;
      const at = r.observedAt || r.at;
      const ms = Date.parse(at);
      if (!finite(ms) || farmDay(ms) > date) continue;
      const { placement: p } = Q.resolvePlacement(placements, r, at);
      if (!p || Q.isSteppedOut(p)) continue;
      const zone = Q.zoneOfPlacement(p, book);
      if (!zone) continue;
      let value = r.pctUsable;
      let scale = null;
      if (!finite(value) && finite(r.value) && p.marks) {
        const crop = occupants(eng, [p.bedId], farmDay(ms)).find(o => o.crop)?.crop;
        const share = opts.depletion?.[p.id] ?? depletionP(crop, 0.15 * 25.4);
        const bands = Q.bandsFor(p, farmDay(ms), share, { timeZone: tz });
        value = bands.pct(r.value, false);
        scale = bands.markedOn + '|' + share;
      }
      if (!finite(value)) continue;
      if (!series.has(p.id)) series.set(p.id, { placementId: p.id, zoneId: zone.id, bedId: p.bedId, spot: p.spot, deep: Q.isDeepMeter(p), depletion: opts.depletion?.[p.id], seatedAt: finite(Date.parse(p.steppedOutAt)) ? Date.parse(p.steppedOutAt) : null, points: [] });
      series.get(p.id).points.push({ at, ms, value, scale });
    }
    return [...series.values()];
  }

  function leakRuns(eng, book, date, farmDay) {
    const runs = [];
    for (const group of W.groups(book, 'run')) {
      const r = group.chosen;
      const zone = book.zones?.[r.zoneId];
      const ms = Date.parse(r.at);
      if (!zone || !finite(ms) || farmDay(ms) > date || (!group.workConflict && r.status === 'Skipped')) continue;
      const minutes = group.elapsed ?? r.elapsed;
      const allowed = group.planned ?? minutes;
      const feed = W.feedReports(group.pending)[0]?.feed;
      const rate = r.flow
        ? r.flow.gpm
        : ((W.gardenFlow(book, zone.gardenId) || !finite(r.rate))
          ? W.zoneRateOn(book, eng, zone, asDate(farmDay(ms))).gpm
          : r.rate);
      const water = W.water(group);
      const disputed = group.workConflict || group.unsettled.length > 0 || !(allowed > 0) || !(rate > 0);
      runs.push({ zoneId: zone.id, at: r.at, ms, end: ms + (minutes || 0) * 60000, minutes, disputed,
        expected: allowed * rate, measured: water.basis === 'Metered' ? water.gallons : null, feed });
    }
    return runs.sort((a, b) => a.ms - b.ms);
  }

  function stockDraws(book, d, runs, date, farmDay) {
    const history = [];
    const empty = W.groups(book, 'empty').map(g => g.chosen);
    const fills = W.groups(book, 'refill').filter(g => D.feedOf(g.chosen.tankId) === d.id && finite(Date.parse(g.chosen.at)) && farmDay(Date.parse(g.chosen.at)) <= date);
    for (const tank of D.tanksOf(d)) {
      const series = fills.filter(g => g.chosen.tankId === tank.id);
      for (let i = 1; i < series.length; ++i) {
        const previous = series[i - 1];
        const current = series[i];
        const start = previous.chosen;
        const fill = current.chosen;
        const from = Date.parse(start.at);
        const to = Date.parse(fill.at);
        const ranOut = empty.some(x => x.tankId === tank.id && Date.parse(x.at) > from && Date.parse(x.at) <= to);
        const left = fill.remainder ?? (ranOut ? 0 : null);
        // a part fill put on top of what the days said was left (js/dosatrons.js): what it started from is a guess, and so is what went missing
        const guessed = start.added != null;
        if (previous.unsettled.length || current.unsettled.length || guessed || !finite(left) || !(start.gallons >= left)) continue;
        const inPeriod = runs.filter(r => r.ms >= from && r.ms < to && (!r.feed || D.feedOf(r.feed.tankId) === d.id));
        if (inPeriod.some(r => r.disputed || r.feed?.mode === 'part' && !finite(r.feed.treated))) continue;
        const expected = inPeriod.reduce((sum, r) => sum + (r.feed?.mode === 'part' ? r.feed.treated : r.expected) / (r.feed?.ratio || start.ratio || d.ratio), 0);
        if (!(expected > 0) || !finite(expected)) continue;
        const actual = start.gallons - left;
        history.push({ at: fill.at, from: start.at, actual, expected, percent: round(actual / expected * 100, 6), tank: tank.name });
      }
    }
    // The two tanks of a pair are one fill, never two independent signs.
    history.sort((a, b) => Date.parse(a.at) - Date.parse(b.at) || b.percent - a.percent);
    return history.filter((h, i) => !i || h.at !== history[i - 1].at);
  }

  function leakReport(eng, date, opts = {}) {
    const Q = node ? require('./equipment.js') : root.LRFEquipment;
    const A = node ? require('./advicelog.js') : root.LRFAdviceLog;
    const book = waterFeedOf(eng);
    const zones = Object.values(book.zones || {}).filter(z => z?.id);
    const items = [];
    const tasks = [];
    const states = {};
    if (!zones.length) {
      return { items, tasks, states, meters: [], unmarkedMeters: [] };
    }
    const tz = Q.farmTimeZone(eng.plan);
    const farmDay = ms => Q.farmDayOf(ms, tz);
    const runs = leakRuns(eng, book, date, farmDay);
    const meters = leakMeters(eng, book, opts, farmDay, date, tz, Q);
    const meteredIds = new Set(meters.map(m => m.placementId));
    const unmarkedMeters = [];
    for (const p of Q.unmarked(book, date, { timeZone: tz })) {
      const zone = Q.zoneOfPlacement(p, book);
      if (!zone || Q.isSteppedOut(p) || meteredIds.has(p.id)) {
        continue;
      }
      unmarkedMeters.push({
        placementId: p.id,
        gardenId: p.gardenId,
        zoneId: zone.id,
        bedId: p.bedId,
        spot: p.spot || null
      });
    }
    const dismissed = A.leakAnswers(book).filter(a => farmDay(a.ms) <= date);
    const pending = new Map();
    function consider(zone, draw, signs, source, zoneIds, fedIds = zoneIds) {
      const state = states[zone.id];
      const relevant = dismissed.filter(a => a.source === source || a.source === zone.id);
      const repaired = Math.max(...zoneIds.map(id => states[id].fixed));
      const since = Math.max(repaired, ...relevant.map(a => a.ms));
      const evidence = signs.filter(s => Date.parse(s.at) > Math.max(state.fixed, ...relevant.map(a => a.ms)));
      if (draw && Date.parse(draw.at) > since) {
        // one tank's draw is all its zones' together: it can't say which of them took too little
        if (draw.low && zone.id === zoneIds[0]) {
          const fed = fedIds.map(id => book.zones[id]?.name || id), names = fed.slice(0, -1).join(', ') + ' and ' + fed.at(-1);
          tasks.push({ kind: 'blockage', zoneId: zone.id, zoneIds, gardenId: zone.gardenId, text: fed.length > 1
            ? draw.tank + ' · Less than its minutes allow. It feeds ' + names + '. Check their valves, a blockage and the Dosatron.'
            : zone.name + ' · Less than its minutes allow. Check the valve, blockage and Dosatron.' });
        }
        if (draw.high) evidence.unshift(draw);
      }
      if (!state.open && !evidence.length) return;
      const meter = evidence.find(s => s.bedId);
      const shared = zoneIds.length > 1 && !meter && !state.open;
      const name = shared ? eng.plan.gardens.find(g => g.id === zone.gardenId)?.name || source : zone.name;
      const verdict = state.open ? 'Found' : new Set(evidence.map(s => s.kind)).size >= 2 || evidence.some(s => s.strong) ? 'Likely' : 'Possible';
      const action = state.open ? 'Mark fixed' : 'Check it on the walk';
      const item = { kind: 'leak', zoneId: shared ? null : zone.id, zoneIds: shared ? zoneIds : [zone.id], gardenId: zone.gardenId,
        name, source, verdict, action, draw, signs: evidence, open: state.open, bedId: state.open?.bedId || meter?.bedId,
        spot: state.open?.spot || meter?.spot, text: name + ' · ' + verdict + ' leak · ' + action };
      if (shared) pending.set(source, item);
      else items.push(item);
    }
    // A dismissed draw widens the upper line only through the dismissed fill and one
    // subsequent comparable fill, and never past a later repair on the same source.
    function drawFloor(source, history, repaired) {
      let best = 0;
      for (const a of dismissed) {
        if (a.source !== source || !(a.percent > 0) || (a.kind && a.kind !== 'draw')) {
          continue;
        }
        const dismissedAt = finite(a.observed) ? a.observed : a.ms;
        if (finite(repaired) && repaired >= dismissedAt) {
          continue;
        }
        let after = 0;
        for (const h of history) {
          if (Date.parse(h.at) > dismissedAt) {
            after += 1;
          }
        }
        if (after <= 1 && a.percent > best) {
          best = a.percent;
        }
      }
      return best;
    }
    const injectors = new Map();
    for (const z of zones) {
      states[z.id] = leakState(book, z.id, date, farmDay);
      const mine = runs.filter(r => r.zoneId === z.id);
      const metered = mine.filter(r => !r.disputed && finite(r.measured));
      const hasMeter = metered.length || opts.meteredClocks?.includes(z.controller);
      const history = metered.map(r => ({ at: r.at, actual: r.measured, expected: r.expected, percent: round(100 * r.measured / r.expected, 6) }));
      const dry = (from, to) => {
        if (COVERED.includes(gardenEnv(eng, z.gardenId))) return true;
        if (typeof opts.countedRain === 'function') return opts.countedRain(z, from, to) === 0;
        return opts.rainIn?.[farmDay(from)] === 0 && opts.rainIn?.[farmDay(to)] === 0;
      };
      const mended = states[z.id].intervals.filter(i => finite(i.end) && farmDay(i.end) <= date);
      const signs = meters.filter(m => m.zoneId === z.id).flatMap(m =>
        meterSigns(m.points, mine, dry, mended, m.seatedAt).map(s => ({ ...s, bedId: m.bedId, spot: m.spot })));
      const d = D.sourceOfAll(book, (z.beds || []).map(id => eng.bedOf(id)))?.dosatron;
      if (!d || hasMeter) consider(z, drawSign(history, true, drawFloor(z.id, history, states[z.id].fixed)), signs, z.id, [z.id]);
      else {
        if (!injectors.has(d.id)) injectors.set(d.id, { d, members: [] });
        injectors.get(d.id).members.push({ z, signs });
      }
      if ((opts.alerts || []).some(a => a.zoneId === z.id && /^high[ _-]?current$/i.test(a.kind || a.type || a.name))) {
        tasks.push({ kind: 'zone-off', zoneId: z.id, gardenId: z.gardenId, text: z.name + ' · High current. Check the solenoid and wire.' });
      }
    }
    for (const { d, members } of injectors.values()) {
      const ids = members.map(m => m.z.id);
      const all = zones.filter(z => D.sourceOfAll(book, (z.beds || []).map(id => eng.bedOf(id)))?.dosatron?.id === d.id);
      const history = stockDraws(book, d, runs.filter(r => all.some(z => z.id === r.zoneId)), date, farmDay);
      const repaired = Math.max(...all.map(z => states[z.id].fixed));
      const draw = drawSign(history, false, drawFloor(d.id, history, repaired));
      for (const { z, signs } of members) consider(z, draw, signs, d.id, ids, all.map(x => x.id));
    }
    for (const [source, item] of pending) if (!items.some(x => x.source === source)) items.push(item);
    return { items, tasks, states, meters, unmarkedMeters };
  }

  /**
   * How far under full the hand found the soil, in inches, and what ran after it that day on top: x.runs, each { at, inches }. A squeeze or a
   * run with no time says nothing of which came first, and the squeeze then stands for its whole day.
   */
  function feltDr(o, raw, x) {
    const after = (x?.runs || []).filter(r => Date.parse(r.at) > Date.parse(o.at)).reduce((sum, r) => sum + r.inches, 0);
    return Math.max(0, FEEL[o.feel] * raw - after);
  }
  function soilWater(zone, days, obs = []) {
    const d0 = SOIL_DEFAULTS[zone.method] || SOIL_DEFAULTS.soil;
    const taw = finite(zone.tawIn) ? zone.tawIn : d0.tawIn;
    const etcAvg = days.length ? days.reduce((a, x) => a + (x.etcIn || 0), 0) / days.length : 0.15;
    const p = depletionP(zone.crop, etcAvg * 25.4);
    const raw = taw * p;
    let dr = finite(zone.startDr) ? zone.startDr : raw * 0.5;
    let drained = 0;
    let lastObs = null;
    let source = 'account';
    const validObs = (obs || []).filter(o => o && FEEL[o.feel] !== undefined);
    const byDate = new Map(validObs.map(o => [o.date, o]));
    for (const x of days) {
      const next = dr - (x.appliedIn || 0) + (x.etcIn || 0);
      if (next < 0) {
        drained += -next;
        dr = 0;
      } else dr = Math.min(next, taw);
      const o = byDate.get(x.date);
      if (o) {
        dr = feltDr(o, raw, x);
        lastObs = o;
        source = o.from === 'probe' ? 'probe' : 'feel';
      }
    }
    const lastDay = days.map(x => x && x.date).filter(Boolean).sort().at(-1) || '';
    const laterObs = validObs
      .filter(o => !lastDay || (o.date && o.date > lastDay))
      .sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')));
    for (const o of laterObs) {
      dr = FEEL[o.feel] * raw;
      lastObs = o;
      source = o.from === 'probe' ? 'probe' : 'feel';
    }
    const share = raw ? dr / raw : 0;
    const state = lastObs && lastObs.feel === 'soggy' ? 'saturated' : share < 0.25 ? 'wet' : share <= 1 ? 'ok' : 'dry';
    return { drIn: round(dr, 2), rawIn: round(raw, 2), tawIn: taw, p, share: round(share, 2), state, bands: bandsOf(100 * (1 - p)), drainedIn: round(drained, 2), source, observed: lastObs ? lastObs.date : null };
  }
  // Ideal runs from 8 points above the refill point to 96% of usable water. From there up the ground is as good as full: Too wet,
  // on a chart, on the walk and in the week alike.
  const IDEAL_TOP_PCT = 96;
  const IDEAL_ABOVE_REFILL = 8;
  /* A zone's bands in % of usable water. source 'table' is a soil estimate and is labelled as one; 'meter' is read off marks. */
  function bandsOf(refill, source = 'table', markedOn = null) {
    return { refill: round(refill, 1), ideal: [round(Math.min(refill + IDEAL_ABOVE_REFILL, IDEAL_TOP_PCT), 1), IDEAL_TOP_PCT], source, markedOn };
  }
  function idealTarget(refill) {
    const dry = clamp(finite(refill) ? refill : 50, 0, IDEAL_TOP_PCT - IDEAL_ABOVE_REFILL);
    return Math.round((dry + IDEAL_ABOVE_REFILL + IDEAL_TOP_PCT) / 2);
  }
  function rootZoneState(level, refill) {
    if (!finite(level) || !finite(refill)) {
      return null;
    }
    if (level < refill) {
      return 'Too dry';
    }
    if (level < refill + IDEAL_ABOVE_REFILL) {
      return 'Getting dry';
    }
    if (level >= IDEAL_TOP_PCT) {
      return 'Too wet';
    }
    return 'Ideal';
  }
  /* FAO-56 daily soil-water balance (Ch. 8, eq. 85) read forward through a sequence of days with forecast ETc and rain (#800).
     Houses and bag zones count no rain (covered: true). Optional meters and walk observations anchor past days as in bedSoilWater. */
  function soilWaterForward(zone, days = [], opts = {}) {
    const z = zone || {};
    const method = z.method || (z.kind === 'bags' || z.kind === 'bag' ? 'bag' : 'soil');
    const d0 = SOIL_DEFAULTS[method] || SOIL_DEFAULTS.soil;
    const taw = finite(z.tawIn) && z.tawIn > 0 ? z.tawIn : d0.tawIn;
    const seq = Array.isArray(days) ? days : [];
    const etcAvg = seq.length ? seq.reduce((s, x) => s + (finite(x?.etcIn) ? Math.max(0, x.etcIn) : 0), 0) / seq.length : DEFAULT_ET0_IN;
    let p;
    let refill;
    if (finite(z.refill)) {
      refill = clamp(z.refill, 0, 100);
      p = finite(z.p) && z.p > 0 && z.p <= 1 ? z.p : (100 - refill) / 100;
    } else if (finite(z.p) && z.p > 0 && z.p <= 1) {
      p = z.p;
      refill = round(100 * (1 - p), 1);
    } else {
      p = depletionP(z.crop, etcAvg * MM_PER_IN);
      refill = round(100 * (1 - p), 1);
    }
    const raw = taw * p;
    const ideal = idealTarget(refill);
    const covered = typeof opts.covered === 'boolean'
      ? opts.covered
      : typeof z.covered === 'boolean'
        ? z.covered
        : (z.kind === 'house' || z.kind === 'bags' || z.kind === 'bag' || method === 'bag');
    const rate = finite(opts.inPerHour) && opts.inPerHour > 0
      ? opts.inPerHour
      : (finite(z.inPerHour) && z.inPerHour > 0 ? z.inPerHour : null);
    const startDrOpt = finite(opts.startDr) ? opts.startDr : z.startDr;
    const startLevelOpt = finite(opts.startLevel) ? opts.startLevel : z.startLevel;
    let dr = raw * 0.5;
    if (finite(startDrOpt)) {
      dr = clamp(startDrOpt, 0, taw);
    } else if (finite(startLevelOpt)) {
      dr = taw * (1 - clamp(startLevelOpt, 0, 100) / 100);
    }
    const startLevel = taw > 0 ? clamp(100 * (1 - dr / taw), 0, 100) : 0;
    const metersOn = metersByDay(opts.meters, p, taw, raw).set;
    const obsByDate = new Map();
    for (const o of opts.obs || []) {
      if (!o || !o.date || FEEL[o.feel] === undefined) {
        continue;
      }
      const prev = obsByDate.get(o.date);
      if (!prev || prev.from === 'probe' || o.from !== 'probe') {
        obsByDate.set(o.date, o);
      }
    }
    let totalEtc = 0;
    let totalApplied = 0;
    let totalRain = 0;
    let totalCountedRain = 0;
    let totalDrained = 0;
    const daily = [];
    for (const x of seq) {
      const dateKey = x && x.date ? x.date : null;
      const etc = finite(x?.etcIn) && x.etcIn > 0 ? x.etcIn : 0;
      const baseMin = finite(x?.minutes) && x.minutes > 0 ? x.minutes : 0;
      const extraMin = dateKey && opts.extraMinutes && finite(opts.extraMinutes[dateKey]) ? Math.max(0, opts.extraMinutes[dateKey]) : 0;
      const totalMin = baseMin + extraMin;
      let applied = 0;
      if (finite(x?.appliedIn)) {
        applied = Math.max(0, x.appliedIn) + (extraMin > 0 && rate ? extraMin / 60 * rate : 0);
      } else if (totalMin > 0 && rate) {
        applied = totalMin / 60 * rate;
      }
      const rain = covered ? 0 : (finite(x?.rainIn) && x.rainIn > 0 ? x.rainIn : 0);
      const next = dr - applied - rain + etc;
      let dp = 0;
      if (next < 0) {
        dp = -next;
        dr = 0;
      } else {
        dr = Math.min(next, taw);
      }
      const countedRain = Math.max(0, rain - dp);
      let daySource = 'account';
      const m = dateKey ? metersOn.get(dateKey) : null;
      if (m) {
        dr = clamp(m.dr, 0, taw);
        daySource = 'meter';
      }
      const o = dateKey ? obsByDate.get(dateKey) : null;
      if (o && (o.from !== 'probe' || !m)) {
        dr = clamp(FEEL[o.feel] * raw, 0, taw);
        daySource = o.from === 'probe' ? 'probe' : 'feel';
      }
      const level = taw > 0 ? clamp(100 * (1 - dr / taw), 0, 100) : 0;
      const state = rootZoneState(level, refill);
      totalEtc += etc;
      totalApplied += applied;
      totalRain += rain;
      totalCountedRain += countedRain;
      totalDrained += dp;
      daily.push({
        date: dateKey,
        drIn: round(dr, 3),
        level: round(level, 1),
        levelExact: level,
        state,
        etcIn: round(etc, 3),
        appliedIn: round(applied, 3),
        rainIn: round(rain, 3),
        countedRainIn: round(countedRain, 3),
        drainedIn: round(dp, 3),
        minutes: totalMin,
        source: daySource
      });
    }
    const endLevel = taw > 0 ? clamp(100 * (1 - dr / taw), 0, 100) : 0;
    const minLevel = daily.length ? Math.min(...daily.map(d => d.levelExact)) : endLevel;
    return {
      tawIn: round(taw, 3),
      p,
      rawIn: round(raw, 3),
      refill: round(refill, 1),
      ideal,
      covered,
      startLevel: round(startLevel, 1),
      drIn: round(dr, 3),
      level: round(endLevel, 1),
      levelExact: endLevel,
      state: rootZoneState(endLevel, refill),
      minLevel: round(minLevel, 1),
      minLevelExact: minLevel,
      etcIn: round(totalEtc, 3),
      etcExact: totalEtc,
      appliedIn: round(totalApplied, 3),
      rainIn: round(totalRain, 3),
      countedRainIn: round(totalCountedRain, 3),
      countedRainExact: totalCountedRain,
      drainedIn: round(totalDrained, 3),
      daily
    };
  }
  /* Match a standing occupant to a water crop key in KC (steered crops plus kcOnly crops such as lettuce, pea, bean).
     Skips microgreens and cover crops and matches whole tokens so pea never matches peanut or cover_oats. */
  function waterCropKeyOf(eng, occ) {
    if (!occ) {
      return null;
    }
    if (occ.crop && KC[occ.crop]) {
      return occ.crop;
    }
    const c = (eng && typeof eng.crop === 'function' ? eng.crop(occ.cropId) : null) || {};
    const family = String(c.family || '').toLowerCase();
    const idRaw = String(occ.cropId || c.id || '').toLowerCase();
    if (/microgreen|cover crop/.test(family) || /^mg_/.test(idRaw) || /^cover_/.test(idRaw)) {
      return null;
    }
    const raw = `${c.kind || ''} ${c.name || ''} ${c.id || ''} ${occ.cropId || ''}`.toLowerCase();
    const tokens = raw.split(/[^a-z0-9]+/).filter(Boolean);
    for (const key of Object.keys(KC)) {
      if (tokens.some(t => t === key || t === `${key}s` || t === `${key}es`)) {
        return key;
      }
    }
    return null;
  }
  /* A bed crop's daily FAO-56 stage, Kc (Table 11/12, eq. 66), rooting depth (Table 22: 0.5 ft at planting to full depth
     by end of development), TAW and RAW. A crop grows up in its own days from planting whatever day it comes out: only
     mid-season extends, when planned removal is later than the table sum. trained: an occupant's own (trainedUp). */
  function bedCropStage(crop, ageDays, planted, out, usableWater, trained) {
    const spec = KC[crop];
    if (!spec) {
      return null;
    }
    const [a, b, m, l] = spec.stages;
    const mid = trained && finite(spec.trellisedMid) ? spec.trellisedMid : spec.mid;
    const total = a + b + m + l;
    let mEff = m;
    if (planted && out && out !== Infinity) {
      const length = daysBetween(planted, out);
      if (finite(length) && length > total) {
        mEff = length - a - b - l;
      }
    }
    const t = Math.max(0, finite(ageDays) ? ageDays : 0);
    let kc;
    let stage;
    if (t <= a) {
      kc = spec.ini;
      stage = 'young';
    } else if (t <= a + b) {
      kc = spec.ini + (mid - spec.ini) * (t - a) / b;
      stage = 'growing';
    } else if (t <= a + b + mEff) {
      kc = mid;
      stage = 'full';
    } else {
      kc = mid + (spec.end - mid) * Math.min(1, l > 0 ? (t - a - b - mEff) / l : 1);
      stage = 'late';
    }
    const fullRoot = finite(ROOT_DEPTH[crop]) ? ROOT_DEPTH[crop] : 1.0;
    const startRoot = Math.min(0.5, fullRoot);
    const devSpan = a + b;
    const rootDepthFt = startRoot + (fullRoot - startRoot) * (devSpan > 0 ? Math.min(1, t / devSpan) : 1);
    const awc = finite(usableWater) && usableWater > 0 ? usableWater : USABLE_WATER_IN_PER_FT;
    const tawIn = rootDepthFt * awc;
    const p = finite(DEPLETION_P[crop]) ? DEPLETION_P[crop] : 0.5;
    const rawIn = tawIn * p;
    return {
      crop,
      stage,
      kc,
      p,
      rootDepthFt,
      tawIn,
      rawIn
    };
  }
  /* Turn one soil-meter reading into % of usable water and depletion (in). A marked meter reads on its own scale, by the
     marks of that farm day; an unmarked one falls back to the soil table (feel/ratio). Raw volumetric sensor % alone is never
     read as usable %: of a deep meter it is kept as the sensor's own figure, with no level. */
  function meterLevelOn(reading, p, taw, raw) {
    if (!reading || reading.steppedOut || reading.silent || reading.ready === false) {
      return null;
    }
    const Q = node ? require('./equipment.js') : root.LRFEquipment;
    const rawAt = reading.observedAt || reading.at;
    const ms = finite(reading.ms) ? reading.ms : (rawAt != null && rawAt !== '' ? Date.parse(String(rawAt)) : NaN);
    const date = typeof reading.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(reading.date)
      ? reading.date
      : (finite(ms) ? iso(new Date(ms)) : null);
    if (!date) {
      return null;
    }
    const deep = Q.isDeepMeter(reading);
    const sensor = finite(reading.value) ? reading.value : null;
    const levelAt = (pct, bandSource, markedOn = null, dr = taw * (1 - pct / 100)) => ({
      date, ms, id: String(reading.meterId || reading.placementId || reading.spot || 'meter'), bedId: reading.bedId || null, spot: reading.spot || null,
      deep, depthIn: reading.depthIn ?? null, sensor, pct, dr, bandSource, markedOn
    });
    if (finite(reading.pctUsable) || finite(reading.pctFull)) {
      return levelAt(clamp(finite(reading.pctUsable) ? reading.pctUsable : reading.pctFull, 0, 100), reading.bandSource || 'meter');
    }
    if (sensor !== null && reading.marks) {
      const scale = Q.bandsFor(reading, date, p, { timeZone: reading.timeZone });
      if (scale.source === 'meter') {
        return levelAt(scale.pct(sensor), 'meter', scale.markedOn);
      }
    }
    const feel = typeof reading.feel === 'string' && FEEL[reading.feel] !== undefined
      ? reading.feel
      : (finite(reading.ratio) ? probeFeel(reading.ratio) : null);
    if (feel) {
      const dr = clamp(FEEL[feel] * raw, 0, taw);
      return levelAt(taw > 0 ? clamp(100 * (1 - dr / taw), 0, 100) : 0, 'table', null, dr);
    }
    return deep && sensor !== null ? levelAt(null, 'table', null, null) : null;
  }
  /* The meter a bed takes its level from: of three or more shallow ones the middle reading, because the lowest may only
     sit loose in the ground; of two the drier. A deep meter says whether water passes or stands below the roots, and never sets
     the bed. The driest and the spread stay beside it. Each: { id, spot, pct, ms, deep }. */
  function bedMeter(list) {
    const shallow = list.filter(m => !m.deep && finite(m.pct))
      .sort((a, b) => (a.pct - b.pct) || ((finite(b.ms) ? b.ms : -Infinity) - (finite(a.ms) ? a.ms : -Infinity)) || String(a.id).localeCompare(String(b.id)));
    if (!shallow.length) {
      return null;
    }
    const driest = shallow[0];
    const sets = shallow.length >= 3 ? shallow[Math.floor((shallow.length - 1) / 2)] : driest;
    return {
      ...sets,
      count: shallow.length,
      spread: round(shallow.at(-1).pct - driest.pct, 1),
      driest: { meterId: driest.id, spot: driest.spot || null, level: round(driest.pct, 1), under: round(sets.pct - driest.pct, 1) }
    };
  }
  /* The share of usable water a meter's bed may give up before its crop goes short, as its zone's week has it. A bed in no zone,
     or in one with no flow set, has no week, so its crop's own share stands in. */
  function shareAt(Q, eng, book, placement, date) {
    const zone = Q.zoneOfPlacement(placement, book);
    if (finite(zone?.refill)) {
      return (100 - clamp(zone.refill, 0, 100)) / 100;
    }
    const bed = zone && valveConsensus(eng, book, zone, date).beds.find(b => b.bedId === placement.bedId);
    return bed?.p ?? DEPLETION_P[occupants(eng, [placement.bedId], date).map(o => waterCropKeyOf(eng, o)).find(Boolean)] ?? 0.5;
  }
  /* One meter for its card: { bands, reading, pctOn }. Marked, its sensor's % becomes % of usable water by its own marks of that day,
     and pctOn(day, sensor) does the same for the days before. Unmarked, or a deep one, which never sets a bed: no figure, and the
     bands of the soil table. */
  function meterReading(placement, { eng, book, date, sensor } = {}) {
    if (!placement?.bedId || !eng || !date) {
      return null;
    }
    const Q = node ? require('./equipment.js') : root.LRFEquipment;
    const share = shareAt(Q, eng, book || {}, placement, date);
    const deep = Q.isDeepMeter(placement);
    const scaleOn = day => Q.bandsFor(deep ? null : placement, day, share, { timeZone: Q.farmTimeZone(eng.plan) });
    const scale = scaleOn(date);
    return {
      bands: { ...bandsOf(100 * (1 - share), scale.source, scale.markedOn), fullSensor: scale.full ?? null, refillSensor: scale.refill ?? null },
      reading: { sensor, pctUsable: scale.pct(sensor) },
      pctOn: (day, value) => scaleOn(day).pct(value)
    };
  }
  /* Each day's meters, the latest reading of each: set, by day, is the bed's level, and of several beds' meters the driest bed's,
     which would dry out first; deep is each deep meter's latest reading. */
  function metersByDay(meters, p, taw, raw) {
    const byDate = new Map();
    const deep = new Map();
    const later = (prev, next) => !prev || (finite(next.ms) ? next.ms : Infinity) >= (finite(prev.ms) ? prev.ms : -Infinity);
    for (const reading of meters || []) {
      const m = meterLevelOn(reading, p, taw, raw);
      if (!m) {
        continue;
      }
      if (m.deep) {
        const prev = deep.get(m.id);
        if (!prev || m.date > prev.date || (m.date === prev.date && later(prev, m))) {
          deep.set(m.id, m);
        }
        continue;
      }
      if (!byDate.has(m.date)) {
        byDate.set(m.date, new Map());
      }
      const day = byDate.get(m.date);
      if (later(day.get(m.id), m)) {
        day.set(m.id, m);
      }
    }
    const set = new Map();
    for (const [date, day] of byDate) {
      const all = [...day.values()];
      const beds = [...new Set(all.map(m => m.bedId))].map(id => bedMeter(all.filter(m => m.bedId === id)));
      set.set(date, beds.reduce((low, m) => (m.pct < low.pct ? m : low)));
    }
    return { set, deep: [...deep.values()].map(m => ({ meterId: m.id, spot: m.spot, depthIn: m.depthIn, date: m.date, sensor: m.sensor, level: m.pct === null ? null : round(m.pct, 1) })) };
  }
  /* Per-bed daily soil-water balance beside soilWater. Each bed keeps its own daily level, taking its level from its
     meters when present (bedMeter), with walk hand squeeze taking precedence on the same day. */
  function bedSoilWater(bed, days = [], obs = [], meters = []) {
    const info = bed || {};
    const method = info.method || 'soil';
    const d0 = SOIL_DEFAULTS[method] || SOIL_DEFAULTS.soil;
    const taw = finite(info.tawIn) && info.tawIn > 0
      ? info.tawIn
      : (finite(ROOT_DEPTH[info.crop]) ? ROOT_DEPTH[info.crop] * USABLE_WATER_IN_PER_FT : d0.tawIn);
    const p = finite(info.p) && info.p > 0 && info.p <= 1
      ? info.p
      : (finite(DEPLETION_P[info.crop]) ? DEPLETION_P[info.crop] : 0.5);
    const raw = taw * p;
    const refill = 100 * (1 - p);
    let dr = raw * 0.5;
    if (finite(info.startDr)) {
      dr = clamp(info.startDr, 0, taw);
    } else if (finite(info.startLevel)) {
      dr = taw * (1 - clamp(info.startLevel, 0, 100) / 100);
    }
    const { set: metersOn, deep } = metersByDay(meters, p, taw, raw);
    const obsByDate = new Map();
    for (const o of obs || []) {
      if (!o || !o.date || FEEL[o.feel] === undefined) {
        continue;
      }
      const prev = obsByDate.get(o.date);
      if (!prev || prev.from === 'probe' || o.from !== 'probe') {
        obsByDate.set(o.date, o);
      }
    }
    let sequence = Array.isArray(days) ? days : [];
    if (!sequence.length && (metersOn.size || obsByDate.size)) {
      const allDates = [...new Set([...metersOn.keys(), ...obsByDate.keys()])].sort();
      sequence = allDates.map(date => ({ date, etcIn: 0, appliedIn: 0, rainIn: 0 }));
    }
    let drained = 0;
    let lastObs = null;
    let lastMeter = null;
    let source = 'account';
    let bandSource = 'table';
    let markedOn = null;
    const daily = [];
    for (const x of sequence) {
      const applied = finite(x.appliedIn) ? x.appliedIn : 0;
      const rain = finite(x.rainIn) ? x.rainIn : 0;
      const etc = finite(x.etcIn) ? x.etcIn : 0;
      const next = dr - applied - rain + etc;
      if (next < 0) {
        drained += -next;
        dr = 0;
      } else {
        dr = Math.min(next, taw);
      }
      let daySource = 'account';
      let dayMeter = null;
      let readAt = null;   // when the day's level was read, where that is known
      const m = metersOn.get(x.date);
      if (m) {
        dr = clamp(m.dr, 0, taw);
        daySource = 'meter';
        source = 'meter';
        bandSource = m.bandSource;
        markedOn = m.markedOn;
        lastMeter = {
          date: x.date,
          meterId: m.id,
          spot: m.spot,
          level: round(m.pct, 1),
          sensor: m.sensor,
          count: m.count,
          spread: m.spread,
          driest: m.driest,
          bandSource: m.bandSource
        };
        dayMeter = lastMeter;
        readAt = m.ms;
      }
      const o = obsByDate.get(x.date);
      if (o && (o.from !== 'probe' || !dayMeter)) {
        dr = clamp(FEEL[o.feel] * raw, 0, taw);
        lastObs = o;
        daySource = o.from === 'probe' ? 'probe' : 'feel';
        source = daySource;
        readAt = Date.parse(o.at);
      }
      const level = taw > 0 ? clamp(100 * (1 - dr / taw), 0, 100) : 0;
      const band = rootZoneState(level, refill);
      const row = {
        date: x.date,
        drIn: round(dr, 3),
        level: round(level, 1),
        band,
        source: daySource,
        etcIn: round(etc, 3),
        appliedIn: round(applied, 3),
        rainIn: round(rain, 3)
      };
      if (dayMeter) {
        row.meterId = dayMeter.meterId;
        row.meterCount = dayMeter.count;
        row.meterSpread = dayMeter.spread;
      }
      if (finite(readAt)) {
        row.readAt = readAt;
      }
      daily.push(row);
    }
    const level = taw > 0 ? clamp(100 * (1 - dr / taw), 0, 100) : 0;
    const share = raw > 0 ? dr / raw : 0;
    const state = lastObs && lastObs.feel === 'soggy' && source === 'feel'
      ? 'saturated'
      : share < 0.25 ? 'wet' : share <= 1 ? 'ok' : 'dry';
    return {
      bedId: info.bedId || null,
      drIn: round(dr, 2),
      rawIn: round(raw, 2),
      tawIn: round(taw, 3),
      p,
      refill: round(refill, 1),
      level: round(level, 1),
      band: rootZoneState(level, refill),
      bandSource,
      bands: bandsOf(refill, bandSource, markedOn),
      share: round(share, 2),
      state,
      drainedIn: round(drained, 2),
      source,
      observed: lastObs ? lastObs.date : null,
      meter: lastMeter,
      deep,
      daily
    };
  }
  /* Valve consensus (#799): each bed keeps its own balance, assumed lines fill in unset beds, the bed that would dry out
     first sets the run (never over the zone's hard maximum), runs a day come from the bed with the least RAW on the hottest
     forecast day, and spread / inTune are kept as figures only (no To do raised). */
  function valveConsensus(eng, book, zone, day, opts = {}) {
    const wf = book || waterFeedOf(eng);
    const rawZone = typeof zone === 'string' ? wf.zones?.[zone] : zone;
    const savedZone = rawZone?.id && wf.zones?.[rawZone.id] ? wf.zones[rawZone.id] : null;
    const z = rawZone && savedZone
      ? { ...savedZone, ...rawZone, beds: rawZone.beds || rawZone.bedIds || savedZone.beds }
      : rawZone;
    const date = iso(day);
    const empty = why => ({
      zoneId: z?.id || null,
      date,
      beds: [],
      emptyBeds: [],
      lead: null,
      low: null,
      rawMin: null,
      rawMinutes: null,
      minutes: null,
      runsADay: null,
      spread: null,
      inTune: null,
      capped: false,
      maxMinutes: null,
      hardMax: null,
      et0In: null,
      hotEt0In: null,
      why
    });
    if (!z || !date) {
      return empty('Zone or date missing');
    }
    const bedIds = Array.isArray(z.beds) ? z.beds : Array.isArray(z.bedIds) ? z.bedIds : [];
    const firstBed = bedIds.map(id => eng.bedOf(id)).find(Boolean);
    const gardenId = z.gardenId || firstBed?.gardenId || null;
    const covered = gardenId ? COVERED.includes(gardenEnv(eng, gardenId)) : false;
    const et0InFrom = item => {
      if (!item || typeof item !== 'object') {
        return null;
      }
      if (finite(item.et0In) && item.et0In >= 0) {
        return item.et0In;
      }
      if (finite(item.et0Mm) && item.et0Mm >= 0) {
        return item.et0Mm / MM_PER_IN;
      }
      if (finite(item.tmaxF) && finite(item.tminF)) {
        const lat = finite(item.lat) ? item.lat : 41.6;
        if (!covered) {
          const res = etoOutdoor({ date: item.date || date, lat, ...item });
          if (res.ok && finite(res.etoIn)) {
            return res.etoIn;
          }
        }
        const mm = etoHargreaves({ date: item.date || date, tmaxF: item.tmaxF, tminF: item.tminF, lat, cover: covered ? COVER : null });
        if (finite(mm)) {
          return mm / MM_PER_IN;
        }
      }
      return null;
    };
    const lit = d => (covered ? 1 - gardenCut(eng, gardenId, iso(d)) : 1);
    let et0In = DEFAULT_ET0_IN;
    if (finite(opts.et0In) && opts.et0In >= 0) {
      et0In = opts.et0In;
    } else if (finite(opts.et0Mm) && opts.et0Mm >= 0) {
      et0In = opts.et0Mm / MM_PER_IN;
    } else {
      const fromWeather = et0InFrom(opts.weather);
      if (finite(fromWeather)) {
        et0In = fromWeather;
      }
    }
    // under a cloth marked on, each day has that much less light: the day's own figure before it, for the days of the account
    const skyEt0In = et0In;
    et0In *= lit(date);
    let hotEt0In = et0In;
    if (finite(opts.hotEt0In) && opts.hotEt0In >= 0) {
      hotEt0In = opts.hotEt0In * lit(date);
    } else if (finite(opts.hotEt0Mm) && opts.hotEt0Mm >= 0) {
      hotEt0In = opts.hotEt0Mm / MM_PER_IN * lit(date);
    } else if (Array.isArray(opts.forecastDays) && opts.forecastDays.length) {
      const values = opts.forecastDays.map(d => (et0InFrom(d) ?? NaN) * lit(d.date || date)).filter(finite);
      if (values.length) {
        hotEt0In = Math.max(et0In, ...values);
      }
    }
    const maxPerRun = finite(opts.maxMinutes) && opts.maxMinutes > 0
      ? opts.maxMinutes
      : (finite(z.maxMinutes) && z.maxMinutes > 0 ? z.maxMinutes : null);
    const rates = W.zoneBedRatesOn(wf, eng, z, date);
    if (rates.gpm == null) {
      const fail = empty(rates.why || 'Zone flow not set');
      fail.maxMinutes = maxPerRun;
      fail.et0In = round(et0In, 3);
      fail.hotEt0In = round(hotEt0In, 3);
      fail.emptyBeds = rates.beds.filter(r => !r.planted && r.gpm === 0).map(r => r.bedId);
      return fail;
    }
    const Q = node ? require('./equipment.js') : root.LRFEquipment;
    const tz = Q ? Q.farmTimeZone(eng.plan) : 'America/New_York';
    const farmDay = ms => (Q ? Q.farmDayOf(ms, tz) : iso(new Date(ms)));
    const bookMetersByBed = new Map();
    if (Q) {
      const placements = Q.activePlacements(wf);
      const rawReadings = [...Object.values(wf.soil || {}), ...(opts.readings || [])];
      for (const r of rawReadings) {
        if (!r || wf.voids?.[r.id]) {
          continue;
        }
        const hasMoisture = r.kind === 'soilmoisture' || finite(r.pctUsable) || finite(r.pctFull) || finite(r.ratio) || typeof r.feel === 'string';
        if (!hasMoisture) {
          continue;
        }
        const at = r.observedAt || r.at;
        const ms = Date.parse(String(at || ''));
        if (!finite(ms)) {
          continue;
        }
        const rDay = farmDay(ms);
        if (rDay > date) {
          continue;
        }
        const resolved = Q.resolvePlacement(placements, r, at);
        const placement = resolved && resolved.placement;
        if (!placement || Q.isSteppedOut(placement) || !bedIds.includes(placement.bedId)) {
          continue;
        }
        if (!bookMetersByBed.has(placement.bedId)) {
          bookMetersByBed.set(placement.bedId, []);
        }
        bookMetersByBed.get(placement.bedId).push({
          date: rDay,
          at,
          ms,
          meterId: placement.id,
          placementId: placement.id,
          spot: placement.spot || null,
          pctUsable: r.pctUsable,
          pctFull: r.pctFull,
          ratio: r.ratio,
          feel: r.feel,
          value: r.value,
          depthIn: placement.depthIn ?? null,
          marks: placement.marks || null,
          timeZone: tz
        });
      }
    }
    const intervals = z.id ? leakIntervals(wf, z.id) : [];
    const beds = [];
    const emptyBeds = [];
    const sized = [];
    for (const row of rates.beds) {
      if (!row.planted) {
        emptyBeds.push(row.bedId);
        continue;
      }
      const occs = occupants(eng, [row.bedId], date, opts.link);
      const bedAwc = finite(opts.usableWaterByBed?.[row.bedId]) && opts.usableWaterByBed[row.bedId] > 0
        ? opts.usableWaterByBed[row.bedId]
        : (finite(opts.usableWater) && opts.usableWater > 0 ? opts.usableWater : USABLE_WATER_IN_PER_FT);
      const modeled = [];
      for (const o of occs) {
        const key = waterCropKeyOf(eng, o);
        if (!key) {
          continue;
        }
        const planted = addDays(date, -o.ageDays);
        const st = bedCropStage(key, o.ageDays, planted, o.out, bedAwc, o.trained);
        if (st) {
          modeled.push({ occ: o, planted, st });
        }
      }
      if (!modeled.length) {
        beds.push({
          bedId: row.bedId,
          bed: row.bed?.bed || row.bedId,
          crop: null,
          cropId: occs[0]?.cropId || null,
          stage: null,
          kc: null,
          p: null,
          rootDepthFt: null,
          tawIn: null,
          rawIn: null,
          lines: row.lines,
          assumed: row.assumed,
          linesFrom: row.from,
          inPerHour: finite(row.inPerHour) ? round(row.inPerHour, 4) : null,
          etcIn: null,
          wantMin: null,
          refill: null,
          level: null,
          band: null,
          source: null,
          bandSource: null,
          soil: null
        });
        continue;
      }
      const driving = modeled.reduce((best, cur) => {
        if (cur.st.kc > best.st.kc + 1e-9) {
          return cur;
        }
        if (Math.abs(cur.st.kc - best.st.kc) <= 1e-9 && cur.st.rawIn < best.st.rawIn - 1e-9) {
          return cur;
        }
        if (Math.abs(cur.st.kc - best.st.kc) <= 1e-9 && Math.abs(cur.st.rawIn - best.st.rawIn) <= 1e-9 && cur.occ.weight > best.occ.weight) {
          return cur;
        }
        return best;
      });
      const shallow = modeled.reduce((best, cur) => {
        if (cur.st.rawIn < best.st.rawIn - 1e-9) {
          return cur;
        }
        if (Math.abs(cur.st.rawIn - best.st.rawIn) <= 1e-9 && cur.st.kc > best.st.kc + 1e-9) {
          return cur;
        }
        return best;
      });
      const etcRaw = et0In * driving.st.kc;
      const wantRaw = row.inPerHour > 0 ? etcRaw / row.inPerHour * 60 : null;
      let bedDays = [];
      if (Array.isArray(opts.bedDays?.[row.bedId])) {
        bedDays = opts.bedDays[row.bedId].filter(d => d && d.date <= date);
      } else if (Array.isArray(opts.days)) {
        bedDays = opts.days
          .filter(d => d && d.date <= date)
          .map(d => {
            const ageOn = daysBetween(driving.planted, d.date);
            const stOn = bedCropStage(driving.st.crop, ageOn, driving.planted, driving.occ.out, bedAwc, driving.occ.trained) || driving.st;
            const dEt0 = (et0InFrom(d) ?? skyEt0In) * lit(d.date);
            const dEtc = finite(d.etcIn) ? d.etcIn : dEt0 * stOn.kc;
            const dApplied = finite(d.appliedIn)
              ? d.appliedIn
              : (finite(d.appliedMinutes) && row.inPerHour > 0 ? d.appliedMinutes / 60 * row.inPerHour : 0);
            const dRain = covered ? 0 : (finite(d.rainIn) ? d.rainIn : 0);
            return { ...d, etcIn: dEtc, appliedIn: dApplied, rainIn: dRain };
          });
      }
      if (z.id && intervals.length && bedDays.length) {
        bedDays = countedDays(eng, z.id, bedDays, intervals);
      }
      const bedObs = (opts.obs?.[row.bedId] || [])
        .concat(feltIn(z.id, [row.bedId], opts.checkin))
        .filter(o => o && o.date && o.date <= date);
      const directMeters = (opts.meters?.[row.bedId] || []).filter(m => !m?.date || m.date <= date);
      const bedMeters = (bookMetersByBed.get(row.bedId) || []).concat(directMeters);
      const soil = bedSoilWater({
        bedId: row.bedId,
        crop: driving.st.crop,
        method: driving.occ.method || 'soil',
        tawIn: driving.st.tawIn,
        p: driving.st.p,
        startDr: opts.startDr?.[row.bedId],
        startLevel: opts.startLevel?.[row.bedId]
      }, bedDays, bedObs, bedMeters);
      const entry = {
        bedId: row.bedId,
        bed: row.bed?.bed || row.bedId,
        crop: driving.st.crop,
        cropId: driving.occ.cropId,
        stage: driving.st.stage,
        kc: round(driving.st.kc, 3),
        p: driving.st.p,
        rootDepthFt: round(driving.st.rootDepthFt, 3),
        tawIn: round(driving.st.tawIn, 3),
        rawIn: round(shallow.st.rawIn, 3),
        lines: row.lines,
        assumed: row.assumed,
        linesFrom: row.from,
        inPerHour: round(row.inPerHour, 4),
        etcIn: round(etcRaw, 4),
        wantMin: finite(wantRaw) ? round(wantRaw, 2) : null,
        refill: soil.refill,
        level: soil.level,
        band: soil.band,
        source: soil.source,
        bandSource: soil.bandSource,
        soil
      };
      beds.push(entry);
      if (finite(wantRaw)) {
        sized.push({
          bed: entry,
          wantRaw,
          rawInRaw: shallow.st.rawIn,
          rawKc: shallow.st.kc
        });
      }
    }
    if (!sized.length) {
      const none = empty('No modeled crops standing in this zone');
      none.beds = beds;
      none.emptyBeds = emptyBeds;
      none.maxMinutes = maxPerRun;
      none.et0In = round(et0In, 3);
      none.hotEt0In = round(hotEt0In, 3);
      return none;
    }
    const leadEntry = sized.reduce((best, cur) => {
      if (cur.wantRaw > best.wantRaw + 1e-6) {
        return cur;
      }
      if (Math.abs(cur.wantRaw - best.wantRaw) <= 1e-6 && cur.bed.level < best.bed.level - 1e-6) {
        return cur;
      }
      return best;
    });
    const lowEntry = sized.reduce((best, cur) => (cur.wantRaw < best.wantRaw - 1e-6 ? cur : best));
    const rawMinEntry = sized.reduce((best, cur) => {
      if (cur.rawInRaw < best.rawInRaw - 1e-9) {
        return cur;
      }
      if (Math.abs(cur.rawInRaw - best.rawInRaw) <= 1e-9 && cur.rawKc > best.rawKc + 1e-9) {
        return cur;
      }
      return best;
    });
    const hotEtc = hotEt0In * rawMinEntry.rawKc;
    const runsADay = rawMinEntry.rawInRaw > 0 && hotEtc > 0
      ? Math.max(1, Math.ceil(hotEtc / rawMinEntry.rawInRaw - 1e-9))
      : 1;
    const rawMinutes = Math.round(leadEntry.wantRaw);
    const hardMax = maxPerRun != null ? maxPerRun * runsADay : null;
    const capped = hardMax != null && rawMinutes > hardMax;
    const minutes = capped ? hardMax : rawMinutes;
    const rawSpread = lowEntry.wantRaw > 0 ? leadEntry.wantRaw / lowEntry.wantRaw : (leadEntry.wantRaw === 0 ? 1 : null);
    const spread = rawSpread != null ? round(rawSpread, 2) : null;
    const inTune = rawSpread != null ? rawSpread <= TUNE_SPREAD + 1e-9 : null;
    return {
      zoneId: z.id || null,
      date,
      beds,
      emptyBeds,
      lead: leadEntry.bed,
      low: lowEntry.bed,
      rawMin: rawMinEntry.bed,
      rawMinutes,
      minutes,
      runsADay,
      spread,
      inTune,
      capped,
      maxMinutes: maxPerRun,
      hardMax,
      et0In: round(et0In, 3),
      hotEt0In: round(hotEt0In, 3)
    };
  }
  /* Today's call for a zone. The steer moves how far it dries before a run as well as the last run's time. Refills to full;
     bags add a leaching share. */
  function irrigationCall(zone, soil, input = {}) {
    const lean = input.lean || 0;
    const trigger = clamp(0.5 + 0.2 * Math.sign(lean), 0.3, 0.7);   // START: share of RAW drawn before a run
    const etc = finite(input.etcIn) ? input.etcIn : 0.15;
    const minutesFor = inches => (finite(zone.inPerHour) ? Math.round(inches / zone.inPerHour * 60) : null);
    if (soil.state === 'saturated') return { zoneId: zone.id, run: false, inches: 0, state: soil.state, why: 'too-wet', text: 'Too wet: no water until it dries.', nextRunDays: Math.max(1, Math.ceil((trigger * soil.rawIn) / Math.max(etc, 0.01))) };
    if (soil.share < trigger) return { zoneId: zone.id, run: false, inches: 0, state: soil.state, why: 'not-yet', nextRunDays: Math.max(1, Math.ceil((trigger - soil.share) * soil.rawIn / Math.max(etc, 0.01))) };
    if (soil.state === 'dry' && soil.source === 'account' && !input.confirmDry) return { zoneId: zone.id, run: true, inches: round(soil.drIn, 2), state: soil.state, why: 'dry-estimate', estimate: true, minutes: minutesFor(soil.drIn) };
    const leach = zone.method === 'bag' ? SOIL_DEFAULTS.bag.leach : input.leach ? 0.15 : 0;
    const inches = round(soil.drIn * (1 + leach), 2);
    return { zoneId: zone.id, run: true, inches, state: soil.state, why: 'refill', leach, minutes: minutesFor(inches) };
  }
  /* The feed that rides on the week's water: the strength wanted, the dial ratio that gives it, what is owed after. */
  function feedHold({ ppmAtEtc, etcIn, plannedIn, ppmNow, ratioNow, ppmFloor = 0, ppmCeil = Infinity, dial = [50, 500], owedPpmIn = 0, soilState }) {
    const dose = ppmAtEtc * etcIn + Math.min(owedPpmIn, ppmAtEtc * etcIn);   // ppm-inches; at most a week owed is kept
    if (!plannedIn) return { ppm: null, ratio: ratioNow, owedPpmIn: round(soilState === 'saturated' ? Math.min(dose, ppmAtEtc * etcIn) : dose, 1), note: 'No water this week, so no feed; the dose is owed.' };
    let want = dose / plannedIn;
    const capped = want > ppmCeil ? 'salt ceiling' : want < ppmFloor ? 'floor' : null;
    want = clamp(want, ppmFloor, ppmCeil);
    let ratio = finite(ratioNow) && finite(ppmNow) && ppmNow > 0 ? ratioNow * ppmNow / want : null;
    let dialLimit = null;
    if (ratio !== null) {
      const r = clamp(ratio, dial[0], dial[1]);
      if (r !== ratio) dialLimit = r === dial[0] ? 'strongest setting' : 'weakest setting';
      ratio = Math.round(r);
    }
    const got = ratio !== null ? ppmNow * ratioNow / ratio : want;
    return { ppm: round(got, 0), ratio, owedPpmIn: round(Math.max(0, dose - got * plannedIn), 1), capped: capped || dialLimit };
  }

  /* ================= Plant problems seen on the walk =================
     Each problem and its sources live in js/cropguide.js. Signals never set a figure by themselves: they hold a lever back,
     add a protection, or become a task; a bullish plant also counts as a leafy reading. */
  const PROBLEMS = Object.fromEntries(Object.entries(G.problems).map(([code, entry]) => {
    const row = { kind: entry.problemKind, label: entry.label, picture: entry.picture, signals: entry.signals };
    if (entry.also) {
      row.also = entry.also;
    }
    if (entry.crops) {
      row.crops = entry.crops;
    }
    if (entry.balance) {
      row.balance = entry.balance;
    }
    if (entry.leafDisease) {
      row.leafDisease = true;
    }
    return [code, row];
  }));
  const SEVERITY = { few: 1, patches: 2, widespread: 3 };
  function problemSignals(problems = []) {
    const out = { leafy: new Set(), soilDrier: false, noLater: false, steadier: false, airDrier: false, tasks: [], followUps: [], lab: false, leafDiseases: new Set(), leafDiseaseAny: false };
    for (const p of problems) {
      const k = PROBLEMS[p.code];
      if (!k) continue;
      const s = k.signals || {};
      if (k.balance === 'leafy' && p.crop) out.leafy.add(p.crop);
      if (k.leafDisease) {
        if (p.crop) {
          out.leafDiseases.add(p.crop);
        } else if (!(p.plantingId && p.crop === null)) {
          out.leafDiseaseAny = true;
        }
      }
      if (p.again) continue;   // an open find of an earlier week whose code already counts: only its crop is new
      if (s.soil === 'drier') {
        out.soilDrier = true;
        out.noLater = true;
      }
      if (s.soil === 'no-later') out.noLater = true;
      if (s.soil === 'steadier') out.steadier = true;
      if (s.air === 'drier') out.airDrier = true;
      if (s.lab) out.lab = true;
      if (s.task) out.tasks.push({ kind: k.kind === 'disease' || k.kind === 'pest' ? 'scout' : 'problem', code: p.code, severity: p.severity || 'few', text: s.task, urgent: k.kind === 'disease' && (SEVERITY[p.severity] || 1) >= 2 });
      if (k.kind !== 'disorder') out.followUps.push({ code: p.code, ask: `Is the ${k.also || k.label.toLowerCase()} spreading?` });
    }
    return { ...out, leafy: [...out.leafy], leafDiseases: [...out.leafDiseases] };
  }

  /* ================= Crop work: suggested, answered in one tap =================
     A few jobs with the hands each week (definitions and sources live in js/cropguide.js). The grower answers each: done, some,
     not yet, or something else (a short note). The answer goes to the season record, because hand work changes the plant too;
     a job not done comes back once, then drops. */
  const CROP_WORK = Object.fromEntries(Object.entries(G.work).map(([id, entry]) => {
    const row = { label: entry.label, picture: entry.picture, how: entry.how, why: entry.why, crops: entry.crops };
    if (entry.steer) {
      row.steer = entry.steer;
    }
    if (entry.end) {
      row.end = entry.end;
    }
    return [id, row];
  }));
  const REPLIES = { done: 'Done', some: 'Some of it', not: 'Not yet', other: 'Did something else' };
  /* Which jobs to suggest for a house this week, from its move, the problems seen, the leaf count and each crop's day out.
     A job that steers (thinning clusters) is suggested only where it is the week's move, and says what the move says.
     input.daysToOut: { crop: days to its earliest day out }; input.done: ids answered done earlier this season ('topPlants:tomato'). */
  function cropWork(week, input = {}) {
    const crops = [...new Set(((week.read && week.read.crops) || []).map(c => c.crop).concat(Object.keys(input.daysToOut || {})))].filter(Boolean);
    const has = c => crops.includes(c);
    const out = [];
    const add = (id, crop, because) => {
      if (!out.some(j => j.id === id && j.crop === crop)) out.push({ id, crop, because, ...CROP_WORK[id] });
    };
    const move = week.move || {};
    const toFruit = c => Object.entries(move.looks || {}).some(([k, look]) => look < 0 && profileKeyOfMoveCrop(k) === c);
    const ending = c => {
      const d = (input.daysToOut || {})[c];
      const top = (PROFILES[c] && PROFILES[c].end && PROFILES[c].end.topDays) || null;
      return finite(d) && top && d >= 0 && d <= top;
    };
    for (const c of crops) if (ending(c) && CROP_WORK.topPlants.crops.includes(c) && !(input.done || []).includes(`topPlants:${c}`)) add('topPlants', c, `out in ${input.daysToOut[c]} days`);
    if (move.kind === 'move' && move.first.id === 'fewer') {
      add('thinClusters', 'tomato', 'this week’s move');
      out.at(-1).how = move.first.how;
    }
    const damp = (week.flags || []).some(f => f.code === 'keep-air-drier');
    for (const c of crops) if (damp && CROP_WORK.lowerLeaves.crops.includes(c) && !(c === 'tomato' && toFruit(c))) add('lowerLeaves', c, 'damp air or a leaf problem');
    for (const c of crops) if (CROP_WORK.removeAffected.crops.includes(c) && ((week.problems || {}).leafDiseaseAny || ((week.problems || {}).leafDiseases || []).includes(c))) add('removeAffected', c, 'a leaf disease seen');
    for (const c of crops) {
      const n = (input.leafCount || {})[c];
      const max = (PROFILES[c] || {}).plant && PROFILES[c].plant.matureLeaves;
      if (finite(n) && finite(max) && n > max && !toFruit(c)) add('lowerLeaves', c, `${n} leaves, more than ${max}`);
    }
    if (has('tomato') && !ending('tomato')) add('suckers', 'tomato', 'every week');
    // a job answered "not yet" last week comes back once, marked; a second miss drops it
    for (const prev of input.lastAnswers || []) {
      if (prev.reply !== 'not' || prev.repeated) continue;
      const j = out.find(x => x.id === prev.id && x.crop === prev.crop);
      if (j) j.again = true;
    }
    return out.filter(j => !(input.lastAnswers || []).some(p => p.id === j.id && p.crop === j.crop && p.reply === 'not' && p.repeated));
  }
  /* The one-tap answers, as record lines; and what they mean for judging last week's steer. */
  function answerWork(jobs, replies, date) {
    const lines = jobs.map(j => {
      const r = replies[`${j.id}:${j.crop}`] || null;
      return { id: j.id, crop: j.crop, date, reply: r && r.reply, note: (r && r.note) || null, repeated: !!j.again };
    });
    const steeredByHand = lines.filter(l => (l.reply === 'done' || l.reply === 'some') && CROP_WORK[l.id].steer).map(l => ({ id: l.id, crop: l.crop, steer: CROP_WORK[l.id].steer }));
    return { lines, steeredByHand, unanswered: lines.filter(l => !l.reply).length };
  }

  /* ================= The weekly farm walk =================
     Everything the week rests on is gathered on one walk. The route comes from the plan: every heated house or tunnel with a
     crop in it is a full stop (plants, soil, look, jobs, tasks). Open ground joins only for what the app can act on there,
     water and fertility: a quick stop (soil, feed, tasks) where a water zone or feed source is set. Towers, benches and empty
     gardens are left off. Each stop also lists what comes out within two weeks. The grower's own tasks are kept apart from the app's
     and never move a setting or a steer. */
  const LEAK_KINDS = {
    tape: { label: 'Tape split', task: 'Mend the tape' },
    fitting: { label: 'Fitting', task: 'Mend the fitting' },
    emitter: { label: 'Emitter', task: 'Mend the emitter' },
    header: { label: 'Header', task: 'Mend the header' }
  };
  const TURGOR = ['firm', 'flagged', 'limp'];
  const WATER_BANDS = ['Too dry', 'Getting dry', 'Ideal', 'Too wet'];
  // Use the same placed, usable-water series as the leak report: one bed's meters, read as one level (bedMeter). One day's
  // last evening reading counts once. A gap breaks the run, as does a drier morning.
  function walkMeter(list, date, timeZone, crop) {
    const Q = node ? require('./equipment.js') : root.LRFEquipment;
    const clock = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', hourCycle: 'h23' });
    const from = Date.parse(addDays(date, -4));
    const points = list.map(s => ({ s, points: s.points.filter(p => p.ms >= from).map(p => ({ ...p, day: Q.farmDayOf(p.ms, timeZone) })).sort((a, b) => b.ms - a.ms) }));
    const levelOn = pick => bedMeter(points.map(({ s, points }) => {
      const point = points.find(pick);
      return { id: s.placementId, spot: s.spot, deep: s.deep, depletion: s.depletion, pct: point?.value, ms: point?.ms };
    }));
    const last = levelOn(p => p.day >= addDays(date, -1) && p.day <= date);
    if (!last) return null;
    const refill = 100 * (1 - (last.depletion ?? depletionP(crop, 0.15 * 25.4)));
    const band = rootZoneState(last.pct, refill);
    let wetEvenings = 0;
    if (band === 'Too wet') {
      const evening = day => levelOn(p => p.day === day && Number(clock.format(p.ms)) >= 17);
      let day = evening(date) ? date : addDays(date, -1);
      while (wetEvenings < 3 && evening(day)?.pct >= IDEAL_TOP_PCT) {
        wetEvenings++;
        day = addDays(day, -1);
      }
    }
    return { zoneId: list[0].zoneId, bedId: list[0].bedId, band, wetEvenings };
  }
  /** One question per crop, keeping cherry and full size apart, even on a shared valve.
   * houseAir[gardenId].days takes the dated highs from Houses or climate. Never use an outdoor forecast. */
  function middayQuestions(eng, u, date, opts, report, leaks) {
    const book = waterFeedOf(eng);
    const A = node ? require('./advicelog.js') : root.LRFAdviceLog;
    const Q = node ? require('./equipment.js') : root.LRFEquipment;
    const tz = Q.farmTimeZone(eng.plan);
    const intent = book.weeks?.[A.keyOf(u.gardenId, date)]?.intent;
    // the kept move, in a crop's own ground; a week kept before moves were (#1011) has a lever for the whole house
    const kept = intent && finite(Date.parse(intent.at)) && Q.farmDayOf(Date.parse(intent.at), tz) <= date ? intent : null;
    const drying = crop => !!kept && (kept.move ? kept.move.lever === 'water' && kept.move.dir > 0 && kept.move.crop === crop : kept.lever === 'water' && kept.direction === 'fruit');
    const air = opts.houseAir?.[u.gardenId];
    const highs = Object.values(air?.days || {}).filter(d => d?.date >= addDays(date, -2) && d.date <= date)
      .map(d => ({ kind: 'heat', date: d.date, highF: d.highF ?? d.maxF ?? d.high }))
      .filter(d => finite(d.highF) && d.highF > 85).sort((a, b) => b.highF - a.highF);
    const byCrop = new Map();
    for (const o of u.climate.occupants) {
      const crop = moveCropOf(eng, o) || o.crop || o.cropId;
      if (!crop) continue;
      if (!byCrop.has(crop)) byCrop.set(crop, new Set());
      byCrop.get(crop).add(o.bedId);
    }
    const questions = [];
    for (const [crop, beds] of byCrop) {
      const profile = profileKeyOfMoveCrop(crop) || crop;
      const reasons = highs.slice(0, 1);
      const meters = [];
      for (const z of u.zones) {
        const here = z.bedIds.filter(id => beds.has(id));
        if (!here.length || z.proposed) continue;
        const zoneId = z.id;
        if (drying(crop) || opts.dryBack?.includes(zoneId)) reasons.push({ kind: 'dryBack', zoneId });
        const leak = leaks.find(item => item.zoneIds.includes(zoneId));
        if (leak) reasons.push({ kind: 'leak', zoneId, signs: leak.signs });
        const direct = opts.soilMeter?.[zoneId];
        const band = direct && !direct.steppedOut && !direct.silent && direct.ready !== false &&
          rootZoneState(direct.pctFull, direct.dryLine ?? 100 * (1 - depletionP(profile)));
        if (band && here.includes(direct.bedId)) {
          meters.push({ zoneId, bedId: direct.bedId, band, wetEvenings: Math.min(3, direct.wetEvenings || 0) });
        } else if (!direct) {
          for (const bedId of here) {
            const meter = walkMeter((report.meters || []).filter(s => s.zoneId === zoneId && s.bedId === bedId), date, tz, profile);
            if (meter) meters.push(meter);
          }
        }
        const acct = opts.soil?.[zoneId];
        const past = opts.pastWater?.[zoneId];
        let balance = rootZoneState(past?.pctFull, past?.dryLine ?? 100 * (1 - depletionP(profile)));
        if (!balance && acct?.days?.length) {
          const days = countedDays(eng, zoneId, acct.days.filter(d => d.date <= date), report.states[zoneId]?.intervals);
          if (days.length) {
            const soil = soilWater({ ...acct.zone, crop: profile }, days);
            balance = rootZoneState(100 * (1 - soil.drIn / soil.tawIn), 100 * (1 - soil.p));
          }
        }
        for (const meter of meters) {
          if (balance && meter.zoneId === zoneId && meter.band !== balance) reasons.push({ kind: 'bands', zoneId, meter, balance });
        }
      }
      if (!reasons.length) continue;
      const label = MOVE_CROP_LABELS[crop]?.short || eng.crop(crop)?.name || crop;
      questions.push({ crop, label, reasons, hot: !!highs.length, meters, meter: meters[0] || null });
    }
    return questions;
  }
  // If a crop has several meters, show the strongest warning first. Never show a
  // watering prompt on the walk when wet roots would veto it on that valve.
  function middayPriority(list) {
    return list.find(r => r.action === 'Skip a run') || list.find(r => r.roots) ||
      list.find(r => r.oneOff) || list.find(r => r.agrees) || list[0];
  }
  /** The same reading for the walk preview and the week. Without a meter, no diagnosis. */
  function turgorReading(answer, { crop, hot, meter, meters }) {
    if (meters?.length) return middayPriority(meters.map(m => turgorReading(answer, { crop, hot, meter: m })));
    const row = { answer, crop, meter, reading: null, action: null, agrees: false, roots: false, oneOff: false };
    if (!TURGOR.includes(answer) || answer === 'firm' || !WATER_BANDS.includes(meter?.band)) return row;
    const dry = meter.band === 'Too dry' || meter.band === 'Getting dry';
    if (dry) {
      const oneOff = answer === 'limp';
      return { ...row, reading: 'more', agrees: true, oneOff, action: oneOff ? 'Water today' : 'Water by today' };
    }
    if (answer === 'flagged') return hot ? { ...row, action: 'No change' } : { ...row, reading: 'more' };
    const skip = meter.band === 'Too wet' && meter.wetEvenings >= 3;
    return { ...row, reading: 'less', roots: true, agrees: meter.band === 'Too wet', action: skip ? 'Skip a run' : 'Hold back' };
  }
  // Recheck bed and crop when reading a saved answer. A changed planting or valve
  // cannot inherit another crop's wilt. No reading of its own on an unmetered bed.
  function middayOn(eng, zone, checkin, date) {
    const out = [];
    const monday = addDays(date, -((asDate(date).getDay() + 6) % 7));
    for (const row of checkin?.turgor || []) {
      const on = row?.date || checkin.date;
      if (!(on >= monday && on <= date) || !Array.isArray(row.meters)) continue;
      for (const meter of row.meters) {
        if (meter?.zoneId !== zone.id || !WATER_BANDS.includes(meter.band)) continue;
        if (!zone.occupants.some(o => o.bedId === meter.bedId && (moveCropOf(eng, o) || o.crop || o.cropId) === row.crop)) continue;
        const result = turgorReading(row.answer, { crop: row.crop, hot: row.hot, meter });
        out.push({ ...result, date: on });
      }
    }
    return out;
  }
  // Two agreeing readings take precedence over a calculated balance. Never
  // manufacture minutes from a band, repeat a one-off tomorrow or size a leak.
  function middayCall(row, date) {
    const use = middayPriority(row.turgor.filter(r => r.roots || (r.agrees && r.reading === 'more' && r.date === date)));
    if (!use || row.status === 'as-approved') return;
    row.call = { zoneId: row.unitId, why: 'turgor', run: !use.roots, action: use.action, oneOff: use.oneOff, date: use.date };
    if (use.roots) row.minutes = null;
  }
  function walkRoute(eng, date, opts = {}) {
    const report = opts.leaks || leakReport(eng, date, opts);
    const order = opts.order || (eng.plan.gardens || []).map(g => g.id);
    const named = new Map((eng.plan.gardens || []).map(g => [g.id, g]));
    const stops = [];
    for (const gid of order) {
      const env = gardenEnv(eng, gid);
      const covered = COVERED.includes(env);
      if (!covered && env !== 'field') continue;
      const u = units(eng, gid, date, opts.links || {});
      const leaks = report.items.filter(item => item.zoneIds.some(id => u.zones.some(z => z.id === id)));
      if (!u.climate.occupants.length && !leaks.length) continue;
      const managed = u.zones.some(z => !z.proposed) || u.feeds.some(f => !f.unknown);
      if (!covered && !managed) continue;
      const crops = [...new Set(u.climate.occupants.map(o => o.crop || o.cropId).filter(Boolean))];
      const varieties = [...new Set(u.climate.occupants.filter(o => o.crop && PROFILES[o.crop].plant).map(o => `${o.crop}:${o.varietyId || 'mixed'}`))];
      const plants = covered ? varieties.map(v => {
        const [crop, varietyId] = v.split(':');
        return { crop, varietyId, plantings: u.climate.occupants.filter(o => o.crop === crop && (o.varietyId || 'mixed') === varietyId).map(o => o.plantingId) };
      }) : [];
      const end = houseEnd(eng, gid, date);
      const turgor = covered ? middayQuestions(eng, u, date, opts, report, leaks) : [];
      const steps = covered ? ['plants', 'soil', 'look', 'jobs', 'tasks'] : ['soil', 'feed', 'tasks'];
      const suspected = leaks.filter(item => !item.open);
      if (turgor.length) steps.splice(1, 0, 'turgor');
      if (suspected.length) steps.splice(1, 0, 'leaks');
      stops.push({ gardenId: gid, name: (named.get(gid) || {}).name || gid, kind: covered ? 'house' : 'field', env, crops,
        steps, plants, leaks: suspected, turgor,
        zones: u.zones.filter(z => covered || !z.proposed).map(z => z.id), feeds: u.feeds.filter(f => !f.unknown).map(f => f.id),
        comingOut: end.comingOut, empties: end.empties });
    }
    return { date, stops, houses: stops.filter(s => s.kind === 'house').length, fields: stops.filter(s => s.kind === 'field').length };
  }
  /* The grower's own tasks: written on the walk or any time, never read by the engine. The id comes from the caller's id maker (the
     planner's), so two phones never write the same id. */
  const newId = () => (root.crypto && typeof root.crypto.randomUUID === 'function' ? root.crypto.randomUUID() : `t-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`);
  function farmerTask({ text, gardenId = null, bedId = null, due = null, who = 'me', photo = null, date, id, uid = newId }) {
    if (!text || !String(text).trim()) throw Error('A task needs words.');
    return { id: id || uid(), source: 'farmer', text: String(text).trim(), gardenId, bedId, due, who, photo, created: date, done: null };
  }
  const tickTask = (task, date) => ({ ...task, done: task.done ? null : date });   // a second tap un-ticks
  /* The week's list: the grower's and the app's side by side, never merged, open ones first by due date. */
  function weekTasks({ farmer = [], app = [], from, to }) {
    const inWeek = t => !t.due || (day(t.due) >= day(from) && day(t.due) <= day(to)) || (day(t.due) < day(from) && !t.done);
    const sort = (a, b) => (!!a.done - !!b.done) || ((a.due ? day(a.due) : Infinity) - (b.due ? day(b.due) : Infinity));
    const yours = farmer.filter(inWeek).sort(sort);
    const suggested = app.map(t => ({ ...t, source: 'app' }));
    return { yours, suggested, overdue: yours.filter(t => !t.done && t.due && day(t.due) < day(from)).length, open: yours.filter(t => !t.done).length };
  }
  /* The end of the walk: what was gathered at each stop and what is still missing. */
  function walkSummary(route, walk) {
    const at = gid => (walk.stops || {})[gid] || {};
    const stops = route.stops.map(s => {
      const w = at(s.gardenId);
      const done = s.steps.filter(k => k === 'tasks' || (w[k] !== undefined && w[k] !== null));
      return { gardenId: s.gardenId, name: s.name, kind: s.kind, done: done.length, of: s.steps.length, missing: s.steps.filter(k => !done.includes(k)), problems: (w.look || []).length, tasks: (walk.tasks || []).filter(t => t.gardenId === s.gardenId).length };
    });
    return { stops, complete: stops.every(s => !s.missing.length), tasks: (walk.tasks || []).length, problems: stops.reduce((a, s) => a + s.problems, 0) };
  }

  /* Squeezes oldest first, by day and then by time. One with no time stands before the timed ones of its day. */
  const bySqueeze = (a, b) => day(a.date) - day(b.date) || (Date.parse(a.at) || 0) - (Date.parse(b.at) || 0);
  /* What the grower felt in a zone's soil on the walk, oldest first: each on its own day where it was not the day the plants were read. */
  const feltIn = (zoneId, bedIds, checkin) => ((checkin && checkin.soil) || [])
    .filter(x => x.zoneId === zoneId || (x.bedId && (bedIds || []).includes(x.bedId)))
    .map(x => ({ ...x, date: x.date || checkin.date }))
    .sort(bySqueeze);

  /* ---------- One move a week, with the reason each other way is out (#701) ----------
     Reads the walk's look (-2 lean to +2 bullish), second signs, Vermont stem thresholds (>12 mm leafy, <8 mm lean),
     and every engine input (#702 amendment B). One crop leads (most beds first); one move a house a week; every other
     way stays in order with its ruled-out reason, slow flag, other crops reached, shared valve crops and where it lands.
     No harvest prediction anywhere. */
  const LOOK_SCALE = {
    '-2': 'Lean',
    '-1': 'Slightly lean',
    0: 'Right',
    1: 'Slightly bullish',
    2: 'Bullish'
  };
  /* Second signs asked only for a tomato that is off and was not off the same side last week.
     counts: false for cluster shoots (set about 45 days earlier when buds formed; never count alone). */
  const SECOND_SIGNS = {
    tomato: {
      bullish: [
        { id: 'curl', label: 'Tops curled tight', counts: true },
        { id: 'pale', label: 'Oversized pale flowers', counts: true },
        { id: 'shoot', label: 'Suckers on clusters', counts: false }
      ],
      lean: [
        { id: 'small', label: 'Small weak flowers', counts: true },
        { id: 'pale2', label: 'Pale new leaves', counts: true }
      ]
    }
  };
  const STEM_LEAN_MM = 8;   // Vermont, crop-steering-knowledge.md §6a (leafy bound comes from G.crops.tomato.plant.stem.value[1] = 12 mm)
  const LEACH_SHARE = [10, 20];   // Florida HS1274: 10 to 20% drained for soilless bags
  const ENGINE_INPUTS = [
    'forecast',
    'houseAir',
    'cropStage',
    'dripFlow',
    'pastWater',
    'soilMeter',
    'ec',
    'walkSoilDrain',
    'walkBalance',
    'pastMoves',
    'fruitLoad',
    'tankStrength',
    'soilTest',
    'leafSapTest'
  ];
  const MOVE_CROP_ALIAS = {
    full: 'tomato',
    tomato_cherry: 'cherry',
    cuke: 'cucumber'
  };
  const MOVE_CROP_LABELS = {
    tomato: { short: 'Full size', plural: 'full-size tomatoes' },
    cherry: { short: 'Cherry', plural: 'cherry tomatoes' },
    pepper: { short: 'Peppers', plural: 'peppers' },
    cucumber: { short: 'Cucumbers', plural: 'cucumbers' }
  };
  const DEFAULT_FRUIT_KEEP = 5;

  /* The one place a crop's word becomes the move's own key: the walk says full, cherry and cuke, the move tomato, cherry and cucumber. */
  function normalizeMoveCrop(raw) {
    if (!raw || typeof raw !== 'string') {
      return null;
    }
    const key = raw.trim().toLowerCase();
    const mapped = MOVE_CROP_ALIAS[key] || key;
    return MOVE_CROP_LABELS[mapped] ? mapped : null;
  }

  function dayCeilingOf(crop) {
    const guide = G.crops[profileKeyOfMoveCrop(crop)];
    return guide && guide.bounds && guide.bounds.dayCeiling ? guide.bounds.dayCeiling.value : null;
  }

  function isTomatoCrop(crop) {
    const k = normalizeMoveCrop(crop);
    return k === 'tomato' || k === 'cherry';
  }

  function profileKeyOfMoveCrop(crop) {
    const k = normalizeMoveCrop(crop);
    if (!k) {
      return null;
    }
    return k === 'cherry' ? 'tomato' : k;
  }

  function moveCropOf(eng, occ) {
    if (!occ || !occ.crop) {
      return null;
    }
    if (occ.crop === 'tomato') {
      const c = eng && typeof eng.crop === 'function' ? eng.crop(occ.cropId) : null;
      const raw = `${occ.cropId || ''} ${(c && c.id) || ''} ${(c && c.name) || ''} ${(c && c.kind) || ''}`.toLowerCase();
      return /cherry|grape/.test(raw) ? 'cherry' : 'tomato';   // grape is steered with cherry
    }
    return normalizeMoveCrop(occ.crop);
  }

  /* Small-fruited kinds keep every fruit: thinning their clusters only loses yield (cropguide.js, work.thinClusters). */
  const WHOLE_CLUSTER_KINDS = ['cherry', 'grape', 'plum'];
  function wholeClusterKindsOf(eng, occ) {
    if (!isTomatoCrop(moveCropOf(eng, occ))) {
      return [];
    }
    const crop = (typeof eng.crop === 'function' && eng.crop(occ.cropId)) || {};
    const variety = (occ.varietyId && typeof eng.variety === 'function' && eng.variety(occ.varietyId)) || {};
    const said = [occ.cropId, crop.name, crop.kind, variety.name].filter(Boolean).join(' ').toLowerCase();
    return WHOLE_CLUSTER_KINDS.filter(kind => new RegExp(`(^|[^a-z])${kind}([^a-z]|$)`).test(said));
  }

  function wholeClusterNote(c) {
    return c.whole.length ? ` Leave ${c.whole.join(', ').replace(/, (?=[^,]*$)/, ' and ')} clusters whole.` : '';
  }

  function bedWhere(eng, bedIds) {
    const ids = [...new Set(bedIds || [])];
    if (!ids.length) {
      return 'the house';
    }
    const labels = ids.map(id => {
      const bed = eng && typeof eng.bedOf === 'function' ? eng.bedOf(id) : null;
      if (bed && bed.bed != null && String(bed.bed).trim() !== '') {
        return { raw: String(bed.bed).trim(), numeric: /^\d+$/.test(String(bed.bed).trim()) };
      }
      const fallback = (bed && bed.name) || id;
      return { raw: String(fallback), numeric: false };
    });
    if (labels.every(x => x.numeric)) {
      const nums = labels.map(x => Number(x.raw)).sort((a, b) => a - b);
      if (nums.length === 1) {
        return `bed ${nums[0]}`;
      }
      if (nums.length === 2) {
        return `beds ${nums[0]} and ${nums[1]}`;
      }
      const consecutive = nums.every((n, i) => i === 0 || n === nums[i - 1] + 1);
      if (consecutive) {
        return `beds ${nums[0]} to ${nums[nums.length - 1]}`;
      }
      return `beds ${nums.slice(0, -1).join(', ')} and ${nums[nums.length - 1]}`;
    }
    const names = labels.map(x => x.raw);
    if (names.length === 1) {
      return names[0];
    }
    if (names.length === 2) {
      return `${names[0]} and ${names[1]}`;
    }
    return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
  }

  /* Are second signs worth asking? Only for a tomato that is off and was not off the same side last week. */
  function needsSigns(crop, look, lastWeek) {
    if (!isTomatoCrop(crop)) {
      return false;
    }
    if (!look) {
      return false;
    }
    return Math.sign(lastWeek || 0) !== Math.sign(look);
  }

  /* Does this crop ask for a move? One look is one sign; it takes two signs the same week (or stem gauge),
     or the same side two walks running (crop-steering-knowledge.md 6a, 7e). Peppers and cucumbers never use tomato signs. */
  function asks(crop, look, signs = [], lastWeek = 0, stem = null) {
    const k = normalizeMoveCrop(crop);
    if (!k || !look) {
      return { speaks: false, dir: 0, again: false, now: 0, gauge: false };
    }
    const dir = Math.sign(look);
    const tom = isTomatoCrop(k);
    const list = Array.isArray(signs) ? signs : [];
    const set = tom ? SECOND_SIGNS.tomato[dir > 0 ? 'bullish' : 'lean'] : [];
    const now = set.filter(s => s.counts && list.includes(s.id)).length;
    const again = Math.sign(lastWeek || 0) === dir;
    const leafyMm = G.crops.tomato.plant.stem.value[1];
    const gauge = tom && finite(stem) && stem > 0 ? (dir > 0 ? stem > leafyMm : stem < STEM_LEAN_MM) : false;
    const needed = Math.abs(look) >= 2 ? 1 : 2;
    const second = now >= needed || gauge;
    return {
      speaks: tom ? (again || second) : again,
      dir,
      again,
      now,
      gauge
    };
  }

  /* Leachate EC target band from js/waterfeed.js (single source of truth; no inline crop figure table). */
  function leachBandOf(crop, opts = {}) {
    if (Array.isArray(opts.band) && opts.band.length === 2 && finite(opts.band[0]) && finite(opts.band[1]) && opts.band[0] <= opts.band[1]) {
      return [opts.band[0], opts.band[1]];
    }
    const k = normalizeMoveCrop(crop);
    const targetId = k === 'cucumber' ? 'cucumber_grow_bags' : k === 'pepper' ? 'pepper_grow_bags' : null;
    if (!targetId) {
      return null;
    }
    const map = opts.book && typeof W.cropTargetsMap === 'function' ? W.cropTargetsMap(opts.book) : null;
    const fromBook = map && map[targetId];
    const target = fromBook || (W.DEFAULT_CROP_TARGETS || []).find(t => t.id === targetId) || null;
    if (!target || !finite(target.rootMin) || !finite(target.rootMax)) {
      return null;
    }
    return [target.rootMin, target.rootMax];
  }

  /* The leachate check for one soilless-bag crop. Drain share decides first (10 to 20%, Florida HS1274);
     EC speaks only when the share is right or when a lot drains and it is still salty. A salty bag never gets less water.
     Drained by eye (K.drainOf's band, with no ounces) it is too little, right or too much: no percentage, and nothing on salt. */
  const DRAIN_BY_EYE = {
    little: { at: -1, waterDeltaMin: 1, action: 'more-water', word: 'Too little', say: 'Salt builds up in the bag. Water 1 minute longer.', job: 'water 1 minute longer', seen: 'Under a tenth drained' },
    right: { at: 0, waterDeltaMin: 0, action: 'hold', word: 'Right', say: `${LEACH_SHARE[0]} to ${LEACH_SHARE[1]}% is right.`, job: null },
    much: { at: 1, waterDeltaMin: -1, action: 'less-water', word: 'Too much', say: 'It washes feed out. Water 1 minute less.', job: 'water 1 minute less', seen: 'Over a fifth drained' }
  };
  function leach(crop, drain, opts = {}) {
    if (!drain || typeof drain !== 'object') {
      return null;
    }
    const k = normalizeMoveCrop(crop);
    const band = leachBandOf(k, opts);
    if (!k || !band) {
      return null;
    }
    const inOz = finite(drain.inOz) ? drain.inOz : drain.in;
    const outOz = finite(drain.outOz) ? drain.outOz : drain.out;
    if (!finite(inOz) && !finite(outOz) && !finite(drain.pct) && Object.hasOwn(DRAIN_BY_EYE, drain.band)) {
      const { job, seen, ...eye } = DRAIN_BY_EYE[drain.band];
      return { crop: k, pct: null, salt: 0, ec: null, band, ...eye, job: job && [`${MOVE_CROP_LABELS[k].short}: ${job}`, `${seen}, aim for ${LEACH_SHARE[0]} to ${LEACH_SHARE[1]}%`] };
    }
    if (!finite(inOz) || inOz <= 0 || !finite(outOz) || outOz < 0 || outOz > inOz) {
      return null;
    }
    const pct = Math.round((outOz / inOz) * 100);
    const [lo, hi] = band;
    const ec = finite(drain.ec) ? drain.ec : null;
    const salt = ec === null ? 0 : ec > hi ? 1 : ec < lo ? -1 : 0;
    const name = MOVE_CROP_LABELS[k].short;
    const ecText = ec === null ? '' : `drain EC ${ec.toFixed(1)}, aim for ${lo.toFixed(1)} to ${hi.toFixed(1)}`;
    const feedJob = opts.houseName ? `Check the ${opts.houseName} feed strength` : 'Check the feed strength';
    if (pct < LEACH_SHARE[0]) {
      return {
        crop: k,
        pct,
        at: -1,
        salt,
        ec,
        band,
        waterDeltaMin: 1,
        action: 'more-water',
        word: 'Too little',
        say: 'Salt builds up in the bag. Water 1 minute longer.',
        job: [`${name}: water 1 minute longer`, `${pct}% drained, aim for ${LEACH_SHARE[0]} to ${LEACH_SHARE[1]}%`]
      };
    }
    if (pct > LEACH_SHARE[1] && salt <= 0) {
      return {
        crop: k,
        pct,
        at: 1,
        salt,
        ec,
        band,
        waterDeltaMin: -1,
        action: 'less-water',
        word: 'Too much',
        say: 'It washes feed out. Water 1 minute less.',
        job: [`${name}: water 1 minute less`, `${pct}% drained, aim for ${LEACH_SHARE[0]} to ${LEACH_SHARE[1]}%`]
      };
    }
    if (pct > LEACH_SHARE[1]) {
      return {
        crop: k,
        pct,
        at: 1,
        salt,
        ec,
        band,
        waterDeltaMin: 0,
        action: 'check-feed',
        word: 'Too much, and salty',
        say: 'Plenty drains and it is still salty, so the feed is too strong.',
        job: [feedJob, ecText]
      };
    }
    if (salt > 0) {
      return {
        crop: k,
        pct,
        at: 0,
        salt,
        ec,
        band,
        waterDeltaMin: 0,
        action: 'rinse',
        word: 'Right, but salty',
        say: 'Give one long watering to rinse the bags.',
        job: [`${name}: one long watering to rinse the bags`, ecText]
      };
    }
    if (salt < 0) {
      return {
        crop: k,
        pct,
        at: 0,
        salt,
        ec,
        band,
        waterDeltaMin: 0,
        action: 'check-feed',
        word: 'Right, but weak',
        say: 'The feed may be too weak. Check it.',
        job: [feedJob, ecText]
      };
    }
    return {
      crop: k,
      pct,
      at: 0,
      salt,
      ec,
      band,
      waterDeltaMin: 0,
      action: 'hold',
      word: 'Right',
      say: `${LEACH_SHARE[0]} to ${LEACH_SHARE[1]}% is right.`,
      job: null
    };
  }

  function waterProblemReason(c) {
    return c.hasWaterProblem ? 'Not with blossom-end rot or split fruit.' : '';
  }

  function hotHouseReason(c) {
    if (finite(c.high) && finite(c.ceiling) && c.high >= c.ceiling) {
      return `The house already hits ${c.high}°.`;
    }
    return '';
  }

  /* A house is never cooler by day than the air outside, so on a day forecast to reach the crop's limit it cannot be steered
     by opening the vents later. It holds only the ways that warm the days: sooner vents do no harm in heat. */
  function heatAheadReason(c) {
    if (!c.heat) {
      return '';
    }
    const on = c.heat.today ? 'today' : `on ${asDate(c.heat.date).toLocaleDateString('en-US', { weekday: 'long' })}`;
    return `${Math.round(c.heat.highF)}° is forecast ${on}.`;
  }

  function settlingReason(c) {
    return c.settling ? 'Young plants are still settling in.' : '';
  }

  function dryWaterReason(c) {
    const waterProb = waterProblemReason(c);
    if (waterProb) {
      return waterProb;
    }
    if (c.soilState === 'dry') {
      if (c.soilSource === 'walkSoilDrain') {
        return 'You found dry soil.';
      }
      if (c.soilSource === 'soilMeter') {
        return 'Soil meter already reads dry.';
      }
      return 'Beds are already running dry from past water.';
    }
    if (c.saltyDrain) {
      return 'Drain EC is high: a salty bag never gets less water.';
    }
    if (c.highEC) {
      return 'Root-zone EC is high: never cut water on salty ground.';
    }
    if (c.lowDrainShare) {
      return 'Too little drains (under 10%): do not run the bags drier.';
    }
    return '';
  }

  function wetWaterReason(c) {
    if (c.soilState === 'wet') {
      if (c.soilSource === 'walkSoilDrain') {
        return 'You found wet soil.';
      }
      if (c.soilSource === 'soilMeter') {
        return 'Soil meter already reads wet.';
      }
      return 'Beds are already running wet from past water.';
    }
    if (c.hasEdema) {
      return 'Not with edema or roots on the stems.';
    }
    return waterProblemReason(c);
  }

  /* Degrees as the week's air will really move them, so that the words and the target cannot differ. */
  const degrees = n => `${Math.abs(n)}°`;
  const allRound = way => c => {
    const { night, day: byDay } = c.air(way);
    const word = night + byDay < 0 ? 'lower' : 'warmer';
    if (night === byDay) return `${degrees(night)} ${word} all round.`;
    if (!night || !byDay) return night ? `Nights ${degrees(night)} ${word}. The days are at their limit.` : `Days ${degrees(byDay)} ${word}. The nights are at their limit.`;
    return `Nights ${degrees(night)} and days ${degrees(byDay)} ${word}.`;
  };
  /* Canonical steering ways per crop and direction. Fewer leaves and stronger feed stay last. A climate way's
     size is its crop's figure in js/cropguide.js (air.key), by night and by day as air says. */
  const MOVE_LEVERS = {
    tomFruit: [
      {
        id: 'days',
        lever: 'climate',
        label: 'Warmer days',
        how: c => `Vents open ${degrees(c.air('days').day)} later. Nights the same.`,
        air: { key: 'leanStep', night: 0, day: 1 },
        why: 'A wider gap between day and night pushes a tomato to fruit.',
        slow: false,
        scope: 'air',
        off: c => settlingReason(c) || hotHouseReason(c) || heatAheadReason(c)
      },
      {
        id: 'drier',
        lever: 'water',
        label: 'Drier beds',
        how: c => `Skip water on the next bright day, ${c.where}.`,
        why: 'Letting the bed run down once, and holding it there, pushes to fruit.',
        slow: false,
        scope: 'valve',
        daysKind: 'bright',
        off: dryWaterReason
      },
      {
        id: 'more',
        lever: 'hand',
        label: 'More fruit',
        how: c => `Leave ${c.keep + 1} per new cluster, not ${c.keep}.${wholeClusterNote(c)}`,
        why: 'More fruit pulls sugar away from the leaves.',
        slow: true,
        scope: 'crop',
        off: c => {
          if (c.crop === 'cherry') {
            return 'Cherry clusters are not pruned.';
          }
          if (c.leadWhole) {
            return `${cap(c.leadWhole)} clusters are not pruned.`;
          }
          if (c.hasDrop) {
            return 'Blossoms are dropping. Keep every fruit that sets.';
          }
          if (c.topped) {
            return 'Plants are topped for the end of the crop: no new clusters.';
          }
          return '';
        }
      },
      {
        id: 'leaf',
        lever: 'hand',
        label: 'Fewer leaves',
        how: () => 'Take 2 extra leaves per plant, this week only.',
        why: 'Less leaf for the same fruit leans the plant to fruit. It costs some growth.',
        slow: false,
        scope: 'crop',
        off: () => ''
      },
      {
        id: 'feed',
        lever: 'feed',
        label: 'Stronger feed',
        how: () => 'One step up at the next fill.',
        why: 'Stronger feed makes water harder to take up, which slows leaf.',
        slow: true,
        scope: 'tank',
        off: c => {
          if (c.noFeedInjector) {
            return 'No Dosatron feeds these beds.';
          }
          if (c.highEC) {
            return 'Root-zone EC is already high.';
          }
          if (c.tankAtMax) {
            return 'Feed strength is already at the top of the crop band.';
          }
          if (c.highLeafN) {
            return 'Leaf or sap test shows nitrogen is already high.';
          }
          return '';
        }
      }
    ],
    tomLeaf: [
      {
        id: 'cooler',
        lever: 'climate',
        label: 'Cooler, day and night',
        how: allRound('cooler'),
        air: { key: 'coolStep', night: -1, day: -1 },
        why: 'The week was dull and the house ran warm for it. That makes thin plants.',
        slow: false,
        scope: 'air',
        off: c => {
          const settled = settlingReason(c);
          if (settled) {
            return settled;
          }
          if (c.light !== 'dull') {
            return c.light === 'bright'
              ? 'The week was bright. They are not short of light.'
              : 'The week was not dull. They are not short of light.';
          }
          return '';
        }
      },
      {
        id: 'close',
        lever: 'climate',
        label: 'Cooler days',
        how: c => `Vents open ${degrees(c.air('close').day)} sooner. Nights the same.`,
        air: { key: 'leanStep', night: 0, day: -1 },
        why: 'Day and night closer together puts more into leaf and stem.',
        slow: false,
        scope: 'air',
        off: c => settlingReason(c) || hotHouseReason(c)
      },
      {
        id: 'fewer',
        lever: 'hand',
        label: 'Less fruit',
        how: c => `Leave ${Math.max(1, c.keep - 1)} per new cluster, not ${c.keep}.${wholeClusterNote(c)}`,
        why: 'A lighter load leaves more for the top of the plant.',
        slow: true,
        scope: 'crop',
        off: c => {
          if (c.crop === 'cherry') {
            return 'Cherry clusters are not pruned.';
          }
          if (c.leadWhole) {
            return `${cap(c.leadWhole)} clusters are not pruned.`;
          }
          if (c.topped) {
            return 'Plants are topped for the end of the crop: no new clusters.';
          }
          if (c.keep <= 1) {
            return 'Already down to 1 fruit per cluster.';
          }
          return '';
        }
      },
      {
        id: 'fuller',
        lever: 'water',
        label: 'Fuller beds',
        how: c => `Same minutes in more, shorter runs, ${c.where}.`,
        why: 'Beds that never run down push to leaf.',
        slow: false,
        scope: 'valve',
        daysKind: 'week',
        off: wetWaterReason
      }
    ],
    pepperFruit: [
      {
        id: 'nights',
        lever: 'climate',
        label: 'Warmer nights',
        how: c => `${degrees(c.air('nights').night)} warmer. Days the same.`,
        air: { key: 'nightStep', night: 1, day: 0 },
        why: 'Big flowers on thick stalks mean nights are too cool.',
        slow: false,
        scope: 'air',
        off: settlingReason
      },
      {
        id: 'bagdry',
        lever: 'water',
        label: 'Drier bags',
        how: () => 'Fewer, longer waterings, peppers only.',
        why: 'A drier bag slows leaf.',
        slow: false,
        scope: 'valve',
        daysKind: 'week',
        off: dryWaterReason
      }
    ],
    pepperLeaf: [
      {
        id: 'cool3',
        lever: 'climate',
        label: 'Cooler, day and night',
        how: allRound('cool3'),
        air: { key: 'coolStep', night: -1, day: -1 },
        why: 'Small weak flowers mean the plant is running too fast.',
        slow: false,
        scope: 'air',
        off: settlingReason
      },
      {
        id: 'bagwet',
        lever: 'water',
        label: 'Wetter bags',
        how: () => 'More, shorter waterings, peppers only.',
        why: 'A moist bag pushes to leaf.',
        slow: false,
        scope: 'valve',
        daysKind: 'week',
        off: wetWaterReason
      }
    ],
    cucumberFruit: [
      {
        id: 'nights',
        lever: 'climate',
        label: 'Warmer nights',
        how: c => `${degrees(c.air('nights').night)} warmer. Days the same.`,
        air: { key: 'nightStep', night: 1, day: 0 },
        why: 'A thick, bunched tip comes from cool nights.',
        slow: false,
        scope: 'air',
        off: settlingReason
      },
      {
        id: 'bagdryc',
        lever: 'water',
        label: 'Drier bags',
        how: () => 'Fewer, longer waterings, cucumbers only.',
        why: 'A drier bag slows leaf.',
        slow: false,
        scope: 'valve',
        daysKind: 'week',
        off: dryWaterReason
      }
    ],
    cucumberLeaf: [
      {
        id: 'small',
        lever: 'hand',
        label: 'Pick smaller',
        how: () => 'And take off bent fruit, for a week.',
        why: 'Less fruit hanging lets the tip catch up.',
        slow: false,
        scope: 'crop',
        off: () => ''
      },
      {
        id: 'wide',
        lever: 'climate',
        label: 'Warmer days',
        how: c => `${degrees(c.air('wide').day)} warmer for ${c.air('wide').days} days, then back.`,
        air: { key: 'dayStep', night: 0, day: 1, days: 'dayStepDays' },
        why: 'A thin tip can mean day and night are too close.',
        slow: false,
        scope: 'air',
        off: c => settlingReason(c) || hotHouseReason(c) || heatAheadReason(c)
      }
    ],
    /* The plants' own speed. Never beside a balance move, and only with every crop read Balanced (#1011). */
    slow: [
      {
        id: 'faster',
        lever: 'climate',
        label: 'Warmer, day and night',
        how: allRound('faster'),
        air: { key: 'paceStep', night: 1, day: 1 },
        why: 'New clusters come slower than these plants’ own normal.',
        slow: false,
        scope: 'air',
        off: c => settlingReason(c) || hotHouseReason(c) || heatAheadReason(c)
      }
    ],
    fast: [
      {
        id: 'slower',
        lever: 'climate',
        label: 'Cooler, day and night',
        how: allRound('slower'),
        air: { key: 'paceStep', night: -1, day: -1 },
        why: 'New clusters come faster than these plants’ own normal.',
        slow: false,
        scope: 'air',
        off: settlingReason
      }
    ]
  };
  /* A way by its id. Its words are looked up here; the record keeps the id alone (js/advicelog.js). */
  const WAYS = new Map(Object.values(MOVE_LEVERS).flat().map(way => [way.id, way]));
  const moveWay = id => WAYS.get(id) || null;
  /* Kept in place of a way's id where the grower said "Not this week". */
  const NO_MOVE = 'none';
  const PACE_DIR = { slow: 1, on: 0, fast: -1 };
  const isPaceMove = id => id === 'faster' || id === 'slower';
  /* A climate way's step for a crop, °F by night and by day, and the days it lasts where it is not the week. */
  function airStep(way, profileKey) {
    const guide = G.crops[profileKey].climate;
    const { value } = guide[way.air.key];
    const size = Array.isArray(value) ? (value[0] + value[1]) / 2 : value;
    return { id: way.id, night: way.air.night * size, day: way.air.day * size, days: way.air.days ? guide[way.air.days].value : null, crop: profileKey, path: `climate.${way.air.key}` };
  }
  /* The step the air takes on a day: the week's move where it is the climate's and that day is one of its own. */
  function stepOn(move, date) {
    const first = move && move.kind === 'move' ? move.first : null;
    return first && first.step && (!first.lands.days || first.lands.days.includes(date)) ? first.step : null;
  }

  function leverListFor(crop, dir) {
    const k = normalizeMoveCrop(crop);
    if (!k || !dir) {
      return [];
    }
    const side = dir > 0 ? 'Fruit' : 'Leaf';
    if (isTomatoCrop(k)) {
      return MOVE_LEVERS[`tom${side}`];
    }
    return MOVE_LEVERS[`${k}${side}`] || [];
  }

  function readCropMapValue(map, crop) {
    if (!map || typeof map !== 'object') {
      return undefined;
    }
    if (crop in map) {
      return map[crop];
    }
    if (crop === 'tomato' && 'full' in map) {
      return map.full;
    }
    if (crop === 'cucumber' && 'cuke' in map) {
      return map.cuke;
    }
    return undefined;
  }

  function snapPlantScale(scale) {
    if (!finite(scale) || Math.abs(scale) < 1) {
      return 0;
    }
    return Math.sign(scale) * (Math.abs(scale) >= 1.5 ? 2 : 1);
  }

  function snapCropLook(mean) {
    if (!finite(mean) || Math.abs(mean) < 0.34) {
      return 0;
    }
    return Math.sign(mean) * (Math.abs(mean) >= 1.5 ? 2 : 1);
  }

  function readWalkCropLook(eng, walk, crop, occupantsOfCrop, history, overrides, directLooks) {
    const byPlanting = new Map(occupantsOfCrop.map(o => [o.plantingId, o]));
    const overrideLook = readCropMapValue(directLooks, crop);
    const walkLook = walk && readCropMapValue(walk.looks, crop);
    const signs = new Set();
    const stems = [];
    const said = [];
    const measured = [];
    const eyes = [];
    const profileKey = profileKeyOfMoveCrop(crop);
    const profile = profileOf(profileKey, overrides);
    // a variety's normal stem is learned on walks that did not call the crop off: a crop Lush for weeks would teach that thick is normal
    const varieties = new Set(occupantsOfCrop.map(o => o.varietyId || null));   // a planting with no variety chosen keeps none with its readings
    const offDays = new Set(history.filter(h => varieties.has(h.varietyId || null) && snapPlantScale(h.headScale) !== 0).map(h => h.date));
    const settled = history.filter(h => !offDays.has(h.date));
    for (const e of (walk && walk.entries) || []) {
      const o = byPlanting.get(e.plantingId);
      if (!o) {
        continue;
      }
      if (Array.isArray(e.signs)) {
        for (const s of e.signs) {
          signs.add(s);
        }
      }
      if (finite(e.headMm)) {
        stems.push(e.headMm);
      }
      if (finite(e.headScale)) {
        const eye = profile && profile.plant && profile.plant.measure ? eyeBias(history, e.varietyId, profile.plant) : null;
        const adjusted = round(e.headScale - (eye ? eye.bias : 0), 2);
        if (eye && eye.bias) {
          eyes.push(eye);
        }
        said.push({ id: o.plantingId, v: snapPlantScale(adjusted), w: o.weight });
      }
      if (finite(e.headMm)) {
        const r = readPlant(e, settled, profile);
        if (r.balance) {
          const v = r.balance === 'fruity' ? -1 : r.balance === 'leafy' ? 1 : 0;
          measured.push({ id: o.plantingId, v, w: o.weight });
        }
      }
    }
    const points = said.length ? said : measured;   // stems beside a slider answer are the second sign, never a second look
    const walkSigns = walk && readCropMapValue(walk.signs, crop);
    if (Array.isArray(walkSigns)) {
      for (const s of walkSigns) {
        signs.add(s);
      }
    }
    let look = 0;
    let readAny = false;
    if (finite(overrideLook)) {
      look = clamp(Math.round(overrideLook), -2, 2);
      readAny = true;
    } else if (finite(walkLook)) {
      look = clamp(Math.round(walkLook), -2, 2);
      readAny = true;
    } else if (points.length) {
      const sharedMean = weightedMean(points.map(x => ({
        v: x.v,
        w: x.w / points.filter(y => y.id === x.id).length
      })));
      look = snapCropLook(sharedMean);
      readAny = true;
    }
    // Keep farmcore's problemSignals rule: a bullish problem counts as leafy on tomato if look was not already off.
    if (look === 0 && isTomatoCrop(crop) && walk && Array.isArray(walk.problems)) {
      const hasBullish = walk.problems.some(p => {
        if (!p || p.code !== 'bullish') {
          return false;
        }
        if (p.plantingId) {
          return byPlanting.has(p.plantingId);
        }
        if (p.bedId) {
          return occupantsOfCrop.some(o => o.bedId === p.bedId);
        }
        return true;
      });
      if (hasBullish) {
        look = 1;
        readAny = true;
      }
    }
    return {
      look,
      readAny,
      bySlider: said.length > 0 || finite(overrideLook) || finite(walkLook),
      eye: eyes.length ? { bias: round(median(eyes.map(x => x.bias)), 2), pairs: Math.max(...eyes.map(x => x.pairs)) } : null,
      stem: stems.length ? median(stems) : null,
      measured,
      signs: [...signs]
    };
  }

  function classifyLight(obj) {
    if (!obj || typeof obj !== 'object') {
      return null;
    }
    if (obj.light === 'dull' || obj.light === 'mixed' || obj.light === 'bright') {
      return obj.light;
    }
    if (finite(obj.sun)) {
      return obj.sun < 1 / 3 ? 'dull' : obj.sun >= 2 / 3 ? 'bright' : 'mixed';
    }
    return null;
  }

  function extractProblemCodes(checkin, input) {
    const codes = [];
    for (const p of (checkin && checkin.problems) || []) {
      if (typeof p === 'string') {
        codes.push(p);
      } else if (p && typeof p.code === 'string') {
        codes.push(p.code);
      }
    }
    for (const p of (input && input.found) || []) {
      if (typeof p === 'string') {
        codes.push(p);
      } else if (p && typeof p.code === 'string') {
        codes.push(p.code);
      }
    }
    return codes;
  }

  function readSoilMeter(input, primaryZone, crop, profileKey, waterRow) {
    let meter = null;
    const raw = input && input.soilMeter;
    if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
      const hasDirect = 'pctFull' in raw || 'feel' in raw || 'ratio' in raw || 'ready' in raw || 'steppedOut' in raw || 'silent' in raw;
      if (hasDirect) {
        meter = raw;
      } else {
        meter = (primaryZone && raw[primaryZone.id]) || readCropMapValue(raw, crop) || null;
      }
    }
    if (meter) {
      if (meter.steppedOut || meter.silent || meter.ready === false) {
        return { used: false, feel: null };
      }
      if (typeof meter.feel === 'string' && FEEL[meter.feel] !== undefined) {
        return { used: true, feel: meter.feel };
      }
      if (finite(meter.pctFull)) {
        const dryLine = finite(meter.dryLine) ? meter.dryLine : Math.round((1 - depletionP(profileKey)) * 100);
        const feel = meter.pctFull <= dryLine ? 'dry' : meter.pctFull >= IDEAL_TOP_PCT ? 'wet' : 'moist';
        return { used: true, feel };
      }
      if (finite(meter.ratio)) {
        return { used: true, feel: probeFeel(meter.ratio) };
      }
      return { used: false, feel: null };
    }
    const acct = primaryZone && input && input.soil && input.soil[primaryZone.id];
    const probeObs = ((acct && acct.obs) || []).filter(o => o && o.from === 'probe' && FEEL[o.feel] !== undefined);
    if (probeObs.length) {
      return { used: true, feel: probeObs[probeObs.length - 1].feel };
    }
    if (waterRow && waterRow.soil && waterRow.soil.source === 'probe') {
      const st = waterRow.soil.state;
      return { used: true, feel: st === 'saturated' ? 'soggy' : st === 'ok' ? 'moist' : st };
    }
    return { used: false, feel: null };
  }

  /* What the walk's stems say against the grower's slider answer: each against its variety's own normal, as every reading is (readPlant).
     Null where they agree or no stem was measured. */
  function stemsAgainst(look, measured) {
    if (!measured.length) {
      return null;
    }
    const says = Math.sign(snapCropLook(weightedMean(measured)));
    return says === Math.sign(look) ? null : ['thin', 'normal', 'thick'][says + 1];
  }

  /* How the crop a move was for read on each walk from the move's week on: [{ date, occ, v }], v its look (for a pace move, the
     house's pace), walks that did not read it left out. */
  function moveReader(eng, gardenId, from, walks, { links, overrides } = {}) {
    const sorted = (walks || []).filter(w => w && w.date).sort((a, b) => day(a.date) - day(b.date));
    const history = [];
    const read = [];
    for (const w of sorted) {
      if (w.date >= from) {
        read.push({ date: w.date, walk: w, history: [...history], occ: units(eng, gardenId, w.date, links).climate.occupants, seen: new Map() });
      }
      history.push(...(w.entries || []).map(e => ({ ...e, date: w.date })));
    }
    const valueOn = (r, move) => {
      const key = isPaceMove(move.id) ? 'pace' : move.crop;
      if (!r.seen.has(key)) {
        let value = null;
        if (key === 'pace') {
          const { pace } = readHouse(r.walk, r.history, r.occ, overrides);
          value = pace ? PACE_DIR[pace] : null;
        } else {
          const occ = r.occ.filter(o => moveCropOf(eng, o) === key);
          const got = occ.length ? readWalkCropLook(eng, r.walk, key, occ, r.history, overrides, null) : null;
          value = got && got.readAny ? got.look : null;
        }
        r.seen.set(key, value);
      }
      return r.seen.get(key);
    };
    return move => read.filter(r => r.date >= move.date).map(r => ({ date: r.date, occ: r.occ, v: valueOn(r, move) })).filter(r => r.v !== null);
  }
  /* The two readings a move is asked about on: its crop as it read in the move's own week and as it reads on the last walk since.
     Null without both, or where the crop was not off the way the move was for. */
  function moveReadings(eng, gardenId, move, walks, opts) {
    const values = moveReader(eng, gardenId, move.date, walks, opts)(move);
    const was = values.filter(r => r.date <= addDays(move.date, 6)).at(-1);
    const now = values.filter(r => r.date > addDays(move.date, 6)).at(-1);
    return was && now && Math.sign(was.v) === move.dir ? { was: was.v, now: now.v } : null;
  }

  /* ---------- Did a kept move answer? ----------
     moves: the weeks' kept moves, [{ week, date (the week's Monday), id, crop, dir }]. walks: the house's walks, any order. A move is
     judged by the crop's look on the next walk that read it, a slow one by the second; it answered when the look left that side
     or came nearer Balanced. Where the grower said on a walk whether it worked (picks.worked), the last word is the verdict in place of
     that: said, the grower's answer. answered: true, false, or null (no such walk yet, or more than two weeks went by without one). out:
     it did not answer and the crop has not read Balanced or gone the other way since, so it is not offered again. A pace move is
     judged by the house's pace the same way. */
  function judgeMoves(eng, gardenId, moves, walks, { links, overrides, now } = {}) {
    if (!moves || !moves.length) {
      return [];
    }
    const valuesOf = moveReader(eng, gardenId, moves.map(m => m.date).sort()[0], walks, { links, overrides });
    // a walk handed over without its picks is looked up in the plan, so that Water's season judges as the week does
    const kept = waterFeedOf(eng).walks || {};
    const words = (walks || []).filter(w => w && w.date).sort((a, b) => day(a.date) - day(b.date))
      .map(w => ((w.picks || (kept[`${gardenId}|${w.date}`] || {}).picks || {}).worked)).filter(Boolean);
    const saidOf = move => (words.filter(x => x.week === move.week && x.id === move.id && normalizeMoveCrop(x.crop) === move.crop).at(-1) || {}).answer || null;
    const standing = (occ, crop) => occ.filter(o => moveCropOf(eng, o) === crop).map(o => o.plantingId);
    return moves.map(move => {
      const sunday = addDays(move.date, 6);
      const values = valuesOf(move);
      const own = values.filter(r => r.date <= sunday).at(-1);
      const after = values.filter(r => r.date > sunday);
      const wait = (moveWay(move.id) || {}).slow ? 2 : 1;
      const judge = after[wait - 1];
      const said = saidOf(move);
      let answered = null;
      if (said) {
        answered = said !== 'didnt';
      } else if (own && Math.sign(own.v) === move.dir && judge && daysBetween(own.date, judge.date) <= 14 * wait) {
        answered = Math.sign(judge.v) !== move.dir || Math.abs(judge.v) < Math.abs(own.v);
      }
      const left = after.some(r => Math.sign(r.v) !== move.dir);
      const same = !now || !own || standing(own.occ, move.crop).some(id => standing(now, move.crop).includes(id));   // a new planting starts afresh
      return { ...move, answered, out: answered === false && !left && same, ...(said ? { said } : {}) };
    });
  }

  /* One move a house a week, with the reason each other way is out, where each way lands, shared-valve crops,
     and which of the 14 engine inputs decided it (#701). Pure function; no screen, no saving.
     kind: 'move' acts; 'watch' (a crop is off and waits for a second sign, or the slider and the stems disagree), 'stuck' (every
     way is out) and 'none' change nothing. input.sameWeek: this week's earlier walks. input.pastMoves: the moves kept in earlier weeks (judgeMoves); given: the one kept for this week, if any, on the day it was approved.
     checkin.picks.way: the way chosen on the walk, the week's move while it is open; dropped: that choice where it no longer is, with why.
     Where it is NO_MOVE the house has no move for the rest of the week, whichever crop would have led: kind 'none', and declined is the move
     as it would have been, so that the walk can still offer its ways. */
  function houseMove(input) {
    const nothing = () => ({ kind: 'none', lead: null, first: null, ways: [], off: [], disagree: [], looks: {}, rests: [] });
    const eng = input && input.engine;
    if (!eng || !input.gardenId || !input.date) {
      return nothing();
    }
    const u = input.units || units(eng, input.gardenId, input.date, input.links);
    const modeName = typeof input.mode === 'string' ? input.mode : null;
    if (modeName === 'guard' || modeName === 'hand') {
      return nothing();
    }
    if (input.missed === 'never' || input.missed === 2) {
      return nothing();   // no plant read in two weeks: the summary cannot tell how they are, so nothing may act
    }
    const byCrop = new Map();
    for (const o of u.climate.occupants) {
      const mc = moveCropOf(eng, o);
      if (!mc) {
        continue;
      }
      if (!byCrop.has(mc)) {
        byCrop.set(mc, []);
      }
      byCrop.get(mc).push(o);
    }
    if (!byCrop.size) {
      return nothing();
    }
    const checkin = input.checkin || null;
    const directLooks = input.looks || null;
    if (!checkin && !directLooks) {
      return nothing();
    }
    const picked = checkin && checkin.picks && checkin.picks.way;
    const chosen = picked && moveWay(picked.id) ? { id: picked.id, crop: normalizeMoveCrop(picked.crop) } : null;
    const droppedFor = why => (chosen ? { dropped: { ...chosen, label: moveWay(chosen.id).label, why } } : {});
    const CHANGED = 'The plants read differently since you chose it.';
    const validIsoDay = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
    const past = Array.isArray(input.past)
      ? input.past
      : (input.checkins || []).filter(c => c && (c.gardenId === undefined || c.gardenId === input.gardenId) && (!c.date || c.date < input.date));
    const sortedPast = past.filter(c => c && validIsoDay(c.date)).sort((a, b) => day(a.date) - day(b.date));
    const history = Array.isArray(input.history)
      ? input.history
      : (input.history || []).concat(sortedPast.flatMap(c => (c.entries || []).map(e => ({ ...e, date: c.date }))));
    // Recent prior walks within 14 days (two missed walks reset the house, matching modeOf).
    const recentPast = sortedPast.filter(c => daysBetween(c.date, input.date) > 0 && daysBetween(c.date, input.date) <= 14);
    const prevMeta = recentPast.map(w => ({
      walk: w,
      history: sortedPast.filter(c => c.date < w.date).flatMap(c => (c.entries || []).map(e => ({ ...e, date: c.date }))),
      occ: units(eng, input.gardenId, w.date, input.links).climate.occupants
    }));
    const directLastLooks = input.lastLooks || null;
    const houseBedOrder = new Map(gardenBeds(eng, input.gardenId).map((id, i) => [id, i]));
    const restsSet = new Set();
    let anyBalanceRead = false;
    let anyPastRead = false;
    const evaluated = [];
    for (const [crop, occ] of byCrop.entries()) {
      const bedIds = [...new Set(occ.map(o => o.bedId))].sort((a, b) => (houseBedOrder.get(a) ?? 999) - (houseBedOrder.get(b) ?? 999));
      const weight = occ.reduce((sum, o) => sum + o.weight, 0);
      const profileKey = profileKeyOfMoveCrop(crop);
      const current = readWalkCropLook(eng, checkin, crop, occ, history, input.overrides, directLooks);
      if (current.readAny) {
        anyBalanceRead = true;
      }
      const extraSigns = readCropMapValue(input.signs, crop);
      const signs = [...new Set(current.signs.concat(Array.isArray(extraSigns) ? extraSigns : []))];
      let lastWeek = 0;
      const explicitLast = readCropMapValue(directLastLooks, crop);
      if (finite(explicitLast)) {
        lastWeek = clamp(Math.round(explicitLast), -2, 2);
        anyPastRead = true;
      } else {
        for (let i = prevMeta.length - 1; i >= 0; i--) {
          const pm = prevMeta[i];
          const prevCropOcc = pm.occ.filter(o => moveCropOf(eng, o) === crop);
          if (!prevCropOcc.length) {
            continue;
          }
          const prevRead = readWalkCropLook(eng, pm.walk, crop, prevCropOcc, pm.history, input.overrides, null);
          if (prevRead.readAny) {
            lastWeek = prevRead.look;
            anyPastRead = true;
            break;
          }
        }
      }
      const stem = crop === 'tomato' ? (finite(current.stem) ? current.stem : finite(input.stem) ? input.stem : null) : null;
      const against = crop === 'tomato' && current.bySlider ? stemsAgainst(current.look, current.measured) : null;
      const ask = asks(crop, current.look, signs, lastWeek, stem);
      if (against) {
        ask.speaks = false;   // the grower's answer and the stems disagree: said, and the week waits
      }
      const ageDays = groundAge(occ);
      const settleSpec = G.crops[profileKey] && G.crops[profileKey].stages && G.crops[profileKey].stages.settle && G.crops[profileKey].stages.settle.value;
      const settling = settleSpec ? C.settleTemp(settleSpec, ageDays) !== null : false;
      const topDays = PROFILES[profileKey] && PROFILES[profileKey].end && PROFILES[profileKey].end.topDays;
      const maxDaysToOut = occ.every(o => o.out) ? Math.max(...occ.map(o => daysBetween(input.date, o.out))) : Infinity;
      const ending = Boolean(topDays && maxDaysToOut >= 0 && maxDaysToOut <= topDays);
      evaluated.push({
        crop,
        profileKey,
        occ,
        bedIds,
        bedsCount: bedIds.length,
        weight,
        where: bedWhere(eng, bedIds),
        look: current.look,
        read: current.readAny,
        eye: current.eye,
        against,
        lastWeek,
        signs,
        stem,
        settling,
        ending,
        ...ask
      });
    }
    if (anyBalanceRead) {
      restsSet.add('walkBalance');
    }
    if (anyPastRead || (input.pastMoves && input.pastMoves.length)) {
      restsSet.add('pastMoves');
    }
    const off = evaluated.filter(x => x.look !== 0).map(x => ({
      crop: x.crop,
      look: x.look,
      dir: x.dir,
      needsSigns: needsSigns(x.crop, x.look, x.lastWeek)
    }));
    const up = evaluated
      .filter(x => x.speaks)
      .sort((a, b) => (b.bedsCount - a.bedsCount) || (Math.abs(b.look) - Math.abs(a.look)) || (b.weight - a.weight) || a.crop.localeCompare(b.crop));
    const disagree = evaluated.filter(x => x.against).map(x => ({ crop: x.crop, look: x.look, stems: x.against }));
    const looks = Object.fromEntries(evaluated.filter(x => x.read).map(x => [x.crop, x.look]));
    // the plants' speed may be the week's move only where no crop is off and nothing is waited for
    let pace = null;
    if (!up.length && !off.length && !disagree.length && checkin) {
      const read = input.read || readHouse(checkin, history, u.climate.occupants, input.overrides);
      if (PACE_DIR[read.pace]) {
        const those = new Set(read.plants.filter(x => x.pace === read.pace).map(x => x.plantingId));
        const ground = x => x.occ.filter(o => those.has(o.plantingId)).reduce((sum, o) => sum + o.weight, 0);
        const most = evaluated.filter(x => ground(x) > 0).sort((x, y) => (ground(y) - ground(x)) || x.crop.localeCompare(y.crop))[0];
        pace = most ? { ...most, dir: PACE_DIR[read.pace], pace: read.pace } : null;
      }
    }
    if (!up.length && !pace) {
      return {
        kind: off.length || disagree.length ? 'watch' : 'none',
        lead: null,
        first: null,
        ways: [],
        off,
        disagree,
        looks,
        rests: ENGINE_INPUTS.filter(k => restsSet.has(k)),
        ...droppedFor(CHANGED)
      };
    }

    const a = up[0] || pace;
    restsSet.add('cropStage');
    const others = evaluated.filter(x => x.crop !== a.crop);
    const clashingOf = list => list.filter(mc => others.some(x => x.crop === mc && x.look !== 0 && Math.sign(x.look) === -a.dir));

    // Shared air: every other steered crop in the house.
    const airReaches = others.map(x => x.crop);

    // Shared feed tanks (Dosatrons): other steered crops on any feed unit that feeds the lead crop.
    const leadFeeds = u.feeds.filter(f => f.occupants.some(o => moveCropOf(eng, o) === a.crop));
    const feedReaches = [...new Set(
      leadFeeds.flatMap(f => f.occupants.map(o => moveCropOf(eng, o))).filter(mc => mc && mc !== a.crop)
    )];
    const hasConfiguredFeeds = u.feeds.some(f => !f.unknown);
    const noFeedInjector = hasConfiguredFeeds && !leadFeeds.length && !input.tankStrength;
    const hasRealTank = leadFeeds.some(f => !f.unknown) || noFeedInjector || Boolean(input.tankStrength);

    // Shared water valve: only real configured zones (!z.proposed); proposed zones never imply shared plumbing.
    const realZones = u.zones.filter(z => !z.proposed);
    const leadZones = realZones
      .filter(z => z.occupants.some(o => moveCropOf(eng, o) === a.crop))
      .sort((x, y) => {
        const xBeds = new Set(x.occupants.filter(o => moveCropOf(eng, o) === a.crop).map(o => o.bedId)).size;
        const yBeds = new Set(y.occupants.filter(o => moveCropOf(eng, o) === a.crop).map(o => o.bedId)).size;
        return (yBeds - xBeds) || x.id.localeCompare(y.id);
      });
    const primaryZone = leadZones[0] || null;
    const sameValve = [...new Set(
      leadZones.flatMap(z => z.occupants.map(o => moveCropOf(eng, o))).filter(mc => mc && mc !== a.crop)
    )];
    if (primaryZone || input.dripFlow || (primaryZone && input.soil && input.soil[primaryZone.id] && input.soil[primaryZone.id].zone && finite(input.soil[primaryZone.id].zone.inPerHour))) {
      restsSet.add('dripFlow');
    }

    // House air and weather forecast: only the house's own reading sets inside high; outdoor forecast supplies light, the next bright day and the heat ahead.
    const houseAir = input.houseAir || input.week || null;
    const forecast = input.forecast || null;
    const ceiling = dayCeilingOf(a.crop);
    const weekDays = [];
    for (let i = 0; i < 7; i++) {
      weekDays.push(addDays(input.date, i));
    }
    const forecastDays = Array.isArray(forecast && forecast.days)
      ? [...forecast.days].filter(d => d && typeof d.date === 'string' && d.date >= input.date && d.date <= weekDays[6]).sort((x, y) => x.date.localeCompare(y.date))
      : [];
    // the hottest day from today to the next Monday walk, where it reaches the limit; that walk judges its own days
    const today = input.asOf || input.date;
    const nextWalk = addDays(today, 7 - (asDate(today).getDay() + 6) % 7);
    const heat = ((forecast && (forecast.highs || forecast.days)) || [])
      .filter(d => d && validIsoDay(d.date) && d.date >= today && d.date < nextWalk && finite(d.highF) && finite(ceiling) && d.highF >= ceiling)
      .map(d => ({ date: d.date, highF: d.highF, today: d.date === today }))
      .sort((x, y) => y.highF - x.highF || x.date.localeCompare(y.date))[0] || null;
    const airSilent = Boolean(houseAir && houseAir.silent);
    const rawHigh = houseAir && finite(houseAir.highF)
      ? houseAir.highF
      : (houseAir && finite(houseAir.high) ? houseAir.high : null);
    let high = null;
    let highSource = null;
    if (rawHigh !== null && (!airSilent || (finite(ceiling) && rawHigh >= ceiling))) {
      high = rawHigh;
      highSource = 'houseAir';
    }
    let light = airSilent ? null : classifyLight(houseAir);
    let lightSource = light ? 'houseAir' : null;
    if (!light) {
      light = classifyLight(forecast);
      if (light) {
        lightSource = 'forecast';
      } else if (forecastDays.length) {
        const brightCount = forecastDays.filter(d => d.light === 'bright' || (finite(d.sun) && d.sun >= 2 / 3)).length;
        const dullCount = forecastDays.filter(d => d.light === 'dull' || (finite(d.sun) && d.sun < 1 / 3)).length;
        light = dullCount > forecastDays.length / 2 ? 'dull' : brightCount > forecastDays.length / 2 ? 'bright' : 'mixed';
        lightSource = 'forecast';
      }
    }
    const brightDayFrom = startDay => {
      const hit = (Array.isArray(forecast && forecast.days) ? forecast.days : [])
        .filter(d => d && typeof d.date === 'string' && d.date >= startDay && d.date <= weekDays[6] && (d.light === 'bright' || (finite(d.sun) && d.sun >= 2 / 3)))
        .sort((x, y) => x.date.localeCompare(y.date))[0] || null;
      return hit ? hit.date : null;
    };
    const defaultBrightDay = brightDayFrom(input.date);
    if (highSource === 'houseAir' || lightSource === 'houseAir') {
      restsSet.add('houseAir');
    }
    if (lightSource === 'forecast' || forecastDays.length > 0 || heat) {
      restsSet.add('forecast');
    }

    // Soil state precedence (#702 amendment B): grower's hand beats meter; ready meter beats worked-out account.
    const soilZone = primaryZone || u.zones.find(z => z.occupants.some(o => moveCropOf(eng, o) === a.crop)) || null;
    const handSqueezes = soilZone
      ? feltIn(soilZone.id, a.bedIds, checkin)
      : ((checkin && checkin.soil) || [])
        .filter(s => s && s.bedId && a.bedIds.includes(s.bedId))
        .map(s => ({ ...s, date: s.date || checkin.date }))
        .sort(bySqueeze);
    let handFeel = handSqueezes.length ? handSqueezes[handSqueezes.length - 1].feel : null;
    if (!handFeel && typeof input.soilFeel === 'string' && FEEL[input.soilFeel] !== undefined) {
      handFeel = input.soilFeel;
    }
    const waterRow = input.rows && Array.isArray(input.rows.water)
      ? input.rows.water.find(r => soilZone && r.unitId === soilZone.id) || null
      : null;
    const midday = waterRow?.turgor || (soilZone ? middayOn(eng, soilZone, checkin, input.asOf || input.date) : []);
    if (midday.some(r => r.roots || r.agrees)) {
      restsSet.add('walkSoilDrain');
      restsSet.add('soilMeter');
    }
    const meter = readSoilMeter(input, soilZone, a.crop, a.profileKey, waterRow);
    const zoneAcct = soilZone && input.soil && input.soil[soilZone.id];
    let accountFeel = null;
    if (input.pastWater && typeof input.pastWater === 'object') {
      if (typeof input.pastWater.feel === 'string' && FEEL[input.pastWater.feel] !== undefined) {
        accountFeel = input.pastWater.feel;
      } else if (input.pastWater.state === 'saturated' || input.pastWater.state === 'wet' || input.pastWater.state === 'dry') {
        accountFeel = input.pastWater.state === 'saturated' ? 'soggy' : input.pastWater.state;
      } else if (finite(input.pastWater.pctFull)) {
        const dryLine = finite(input.pastWater.dryLine) ? input.pastWater.dryLine : Math.round((1 - depletionP(a.profileKey)) * 100);
        accountFeel = input.pastWater.pctFull <= dryLine ? 'dry' : input.pastWater.pctFull >= IDEAL_TOP_PCT ? 'wet' : 'moist';
      }
    } else if (waterRow && waterRow.soil && waterRow.soil.source === 'account') {
      const st = waterRow.soil.state;
      accountFeel = st === 'saturated' ? 'soggy' : st === 'ok' ? 'moist' : st;
    } else if (zoneAcct && Array.isArray(zoneAcct.days) && zoneAcct.days.length) {
      const method = (a.occ[0] && a.occ[0].method) || 'soil';
      const sw = soilWater({ ...(zoneAcct.zone || {}), crop: a.profileKey, method }, zoneAcct.days, []);
      accountFeel = sw.state === 'saturated' ? 'soggy' : sw.state === 'ok' ? 'moist' : sw.state;
    }

    let soilState = null;
    let soilSource = null;
    if (handFeel) {
      soilState = handFeel === 'soggy' ? 'wet' : handFeel;
      soilSource = 'walkSoilDrain';
      restsSet.add('walkSoilDrain');
    } else if (meter.used && meter.feel) {
      soilState = meter.feel === 'soggy' ? 'wet' : meter.feel;
      soilSource = 'soilMeter';
      restsSet.add('soilMeter');
    } else if (accountFeel) {
      soilState = accountFeel === 'soggy' ? 'wet' : accountFeel;
      soilSource = 'pastWater';
      restsSet.add('pastWater');
    }

    // Walk leachate drain check, EC, soil SME test, and leaf/sap test.
    const wf = waterFeedOf(eng);
    const drainRaw = readCropMapValue(checkin && checkin.drain, a.crop) || readCropMapValue(input.drain, a.crop) || null;
    const drainResult = drainRaw ? leach(a.crop, drainRaw, { book: wf }) : null;
    if (drainResult) {
      restsSet.add('walkSoilDrain');
    }
    const countsReport = r => r && r.status !== 'read';
    const ev0 = input.evidence || {};
    const confirmedSme = (ev0.sme || []).filter(countsReport);
    const matchesBeds = r => !Array.isArray(r.bedIds) || !r.bedIds.length || r.bedIds.some(id => a.bedIds.includes(id));
    const newestFirst = (x, y) => String((y && y.date) || '').localeCompare(String((x && x.date) || ''));
    const tissuePool = (Array.isArray(ev0.tissues)
      ? ev0.tissues.filter(r => countsReport(r) && r.kind !== 'sap')
      : (countsReport(ev0.tissue) && ev0.tissue.kind !== 'sap' ? [ev0.tissue] : [])
    ).slice().sort(newestFirst);
    const sapPool = (Array.isArray(ev0.saps)
      ? ev0.saps.filter(r => countsReport(r) && r.kind === 'sap')
      : (countsReport(ev0.tissue) && ev0.tissue.kind === 'sap' ? [ev0.tissue] : [])
    ).slice().sort(newestFirst);
    const confirmedTissue = tissuePool.find(matchesBeds) || null;
    const confirmedSap = sapPool.find(matchesBeds) || null;
    const hasSoilTest = confirmedSme.length > 0 || Boolean(input.soilTest && input.soilTest.status !== 'read');
    const targets = input.targets || targetsOf(eng, u.climate.occupants);
    let rootRow = input.rows && input.rows.root ? input.rows.root : null;
    if (!rootRow && (confirmedSme.length || finite(ev0.probe))) {
      rootRow = rootZoneEC({ date: input.date, sme: confirmedSme, probe: ev0.probe, calibration: ev0.calibration || null });
      const rootBand = bandOf(a.occ, targets, 'root');
      if (rootRow.ec !== null && rootBand) {
        rootRow.band = rootBand;
        rootRow.status = rootRow.ec > rootBand[1] ? 'high' : rootRow.ec < rootBand[0] ? 'low' : 'in band';
      }
    }
    const soilTestHigh = Boolean(input.soilTest && input.soilTest.status === 'high');
    const ecInput = input.ec || null;
    const ecInputHigh = Boolean(ecInput && ecInput.status === 'high');
    const saltyDrain = Boolean(drainResult && drainResult.salt > 0);
    const lowDrainShare = Boolean(drainResult && drainResult.at < 0);
    const rootHighTrusted = Boolean(rootRow && rootRow.status === 'high' && rootRow.trust !== TRUST.sensor);
    const highEC = saltyDrain || rootHighTrusted || soilTestHigh || ecInputHigh;

    // Walk problems (reusing problemSignals + prototype short codes ber, split, drop).
    const cropOfPlanting = id => (u.climate.occupants.find(o => o.plantingId === id) || {}).crop;
    const sig = input.problemsSignal || problemSignals(((checkin && checkin.problems) || []).map(p => (typeof p === 'string' ? { code: p } : { ...p, crop: p.crop || cropOfPlanting(p.plantingId) })));
    const rawCodes = extractProblemCodes(checkin, input);
    const hasWaterProblem = Boolean(sig.steadier || rawCodes.some(code => code === 'ber' || code === 'split' || code === 'blossomEndRot' || code === 'cracking'));
    const hasEdema = Boolean(sig.soilDrier || rawCodes.some(code => code === 'edema' || code === 'aerialRoots'));
    const hasDrop = Boolean(
      rawCodes.some(code => code === 'drop' || code === 'blossomDrop')
      || (checkin && (checkin.set || checkin.blossomDrop))
      || (input.fruitLoad && input.fruitLoad.drop)
    );
    if (hasWaterProblem || hasEdema || hasDrop) {
      restsSet.add('walkBalance');
    }

    // Fruit load (clusters kept, blossom drop, first fruit set).
    const keepRaw = input.fruitLoad && finite(input.fruitLoad.keep)
      ? input.fruitLoad.keep
      : input.fruitLoad && finite(input.fruitLoad.perCluster)
        ? input.fruitLoad.perCluster
        : finite(input.keep)
          ? input.keep
          : readCropMapValue(input.keep, a.crop);
    const keep = finite(keepRaw) && keepRaw > 0 ? Math.round(keepRaw) : DEFAULT_FRUIT_KEEP;
    const events = input.events || deriveEvents(sortedPast.concat(checkin ? [checkin] : []), u.climate.occupants);
    const hasFruitLoad = Boolean(
      input.fruitLoad != null
      || input.keep != null
      || hasDrop
      || (isTomatoCrop(a.crop) && events && events[`${a.profileKey}:firstFruitSet`])
    );
    if (hasFruitLoad) {
      restsSet.add('fruitLoad');
    }

    // Feed tank strength and leaf/sap test (leaf/sap only affects the next tank, never this week's water minutes).
    const feedBand = bandOf(a.occ, targets, 'feed');
    const knownFeedStrength = input.tankStrength && finite(input.tankStrength.ec)
      ? input.tankStrength.ec
      : (leadFeeds.find(f => !f.unknown && finite(f.strength)) || {}).strength;
    const feedMax = input.tankStrength && finite(input.tankStrength.maxEc)
      ? input.tankStrength.maxEc
      : (feedBand ? feedBand[1] : null);
    const tankAtMax = Boolean(
      (input.tankStrength && input.tankStrength.atMax)
      || (finite(knownFeedStrength) && finite(feedMax) && knownFeedStrength >= feedMax)
    );
    const hasLeafSap = Boolean(confirmedTissue || confirmedSap || (input.leafSapTest && input.leafSapTest.status !== 'read'));
    const tissueHighN = Boolean(
      confirmedTissue
      && confirmedTissue.values
      && finite(confirmedTissue.values.N)
      && ev0.ranges
      && Array.isArray(ev0.ranges.N)
      && confirmedTissue.values.N > ev0.ranges.N[1]
    );
    const highLeafN = Boolean(tissueHighN || (input.leafSapTest && input.leafSapTest.highN));

    const workDone = Array.isArray(input.workDone) ? input.workDone : [];
    const topped = a.ending || workDone.includes(`topPlants:${a.profileKey}`);

    const ctx = {
      crop: a.crop,
      where: a.where,
      high,
      ceiling,
      heat,
      light,
      soilState,
      soilSource,
      hasWaterProblem,
      hasEdema,
      hasDrop,
      saltyDrain,
      lowDrainShare,
      highEC,
      keep,
      whole: WHOLE_CLUSTER_KINDS.filter(kind => u.climate.occupants.some(o => wholeClusterKindsOf(eng, o).includes(kind))),
      leadWhole: a.occ.every(o => wholeClusterKindsOf(eng, o).length > 0) ? (a.occ.length && wholeClusterKindsOf(eng, a.occ[0])[0]) || null : null,
      settling: a.settling,
      topped,
      noFeedInjector,
      tankAtMax,
      highLeafN
    };

    const leverDefs = a.pace ? MOVE_LEVERS[a.pace] : leverListFor(a.crop, a.dir);
    // what each climate way does to the week's targets, at its light and inside the crops' limits
    const sun = input.forecast && input.forecast.sun;
    const flat = climateFor(u.climate, { sun });
    const airOf = new Map(leverDefs.filter(m => m.air).map(m => {
      const step = airStep(m, a.profileKey);
      const stepAir = climateFor(u.climate, { sun, step });
      const moved = what => (flat.status === 'ok' && stepAir.status === 'ok' ? round(stepAir[what].target - flat[what].target) : 0);
      const real = { night: moved('night'), day: moved('day'), days: step.days };
      return [m.id, { step, real, room: Math.max(Math.abs(real.night), Math.abs(real.day)) >= 1 }];
    }));
    ctx.air = id => (airOf.get(id).room ? airOf.get(id).real : airOf.get(id).step);
    const failed = judgeMoves(eng, input.gardenId, (input.pastMoves || []).filter(m => (a.pace ? isPaceMove(m.id) : m.crop === a.crop && !isPaceMove(m.id)) && m.dir === a.dir),
      sortedPast.concat(checkin ? [{ ...checkin, date: checkin.date || input.date }] : []), { links: input.links, overrides: input.overrides, now: u.climate.occupants }).filter(m => m.out);
    const triedReason = id => {
      const m = failed.filter(x => x.id === id).at(-1);
      return m ? `Tried the week of ${asDate(m.date).toLocaleDateString('en-US', { month: 'long', day: 'numeric' })}: ${m.said ? 'you said it did not work' : 'the plants did not change'}.` : '';
    };
    const checksEC = leverDefs.some(m => m.id === 'drier' || m.id === 'bagdry' || m.id === 'bagdryc' || m.lever === 'feed');
    if (checksEC && hasSoilTest) {
      restsSet.add('soilTest');
    }
    if ((checksEC && ((rootRow && rootRow.ec !== null) || Boolean(ecInput))) || (drainResult && drainResult.ec !== null)) {
      restsSet.add('ec');
    }
    if (leverDefs.some(m => m.lever === 'feed')) {
      if (hasRealTank) {
        restsSet.add('tankStrength');
      }
      if (hasLeafSap) {
        restsSet.add('leafSapTest');
      }
    }

    const ways = leverDefs.map(m => {
      const reaches = m.scope === 'air'
        ? [...airReaches]
        : m.scope === 'tank'
          ? [...feedReaches]
          : m.scope === 'valve'
            ? [...sameValve]
            : [];
      const valvePeers = m.scope === 'valve' ? [...sameValve] : [];
      let ruledOut = triedReason(m.id) || (m.off ? m.off(ctx) : '');
      if (m.lever === 'water' && midday.length) {
        const wetter = m.id === 'fuller' || m.id === 'bagwet';
        if (wetter && midday.some(r => r.roots)) ruledOut = 'Look at the roots before giving more water.';
        if (!wetter && midday.some(r => r.agrees && r.reading === 'more')) ruledOut = 'The plants flagged and the meter is low.';
      }
      if (m.lever === 'water' && waterRow?.status === 'as-approved') ruledOut = 'This zone runs as approved until the Monday after repair.';
      if (!ruledOut && reaches.length) {
        const clashing = clashingOf(reaches);
        if (clashing.length) {
          ruledOut = `It would push the ${MOVE_CROP_LABELS[clashing[0]].plural} further off.`;
        }
      }
      const air = airOf.get(m.id);
      if (!ruledOut && air && !air.room) {
        ruledOut = 'The air is already at the limit for these crops.';
      }
      let lands;
      if (m.lever === 'water') {
        const days = m.daysKind === 'bright' ? (defaultBrightDay ? [defaultBrightDay] : []) : [...weekDays];
        lands = { where: 'water', zoneId: primaryZone ? primaryZone.id : null, days };
      } else if (m.lever === 'climate') {
        lands = air.step.days ? { where: 'climate', days: Array.from({ length: air.step.days }, (_, i) => addDays(input.date, i)) } : { where: 'climate' };
      } else if (m.lever === 'feed') {
        lands = { where: 'tank' };
      } else {
        lands = { where: 'todo' };
      }
      return {
        id: m.id,
        lever: m.lever,
        label: m.label,
        how: m.how(ctx),
        why: m.why,
        ruledOut,
        slow: Boolean(m.slow),
        alsoReaches: reaches,
        sameValve: valvePeers,
        lands,
        ...(air ? { step: air.step } : {})
      };
    });

    const wanted = chosen && chosen.crop === a.crop ? ways.find(w => w.id === chosen.id) : null;
    // the move the house was given this week stands while it is open: heat that has passed since does not bring a second one before the next walk
    const { given } = input;
    const standing = given && given.crop === a.crop && given.dir === a.dir ? ways.find(w => w.id === given.id) : null;
    const first = [wanted, standing, ...ways].find(w => w && !w.ruledOut) || null;
    // the week's move starts on the first walk of the week that offered that same move: a second reading neither starts three days over nor skips a second bright day, and a move cleared mid-week is never given days already past
    const needsBegun = Boolean(first && ((first.lever === 'water' && first.id === 'drier') || (first.lever === 'climate' && first.step && first.step.days)));
    if (needsBegun) {
      let begun = input.date;
      const earlier = (input.sameWeek || []).filter(w => w && validIsoDay(w.date) && w.date < input.date);
      if (earlier.length) {
        const probeDates = [...new Set(earlier.map(w => w.date))].sort();
        for (const probeDate of probeDates) {
          const upTo = earlier.filter(w => w.date <= probeDate).sort((x, y) => x.date.localeCompare(y.date));
          let probeCheckin = upTo[0];
          if (upTo.length > 1) {
            const entryMap = new Map();
            const turgorMap = new Map();
            const problemList = [];
            const soilList = [];
            const drainMap = {};
            const setMap = {};
            const picks = {};
            for (const w of upTo) {
              for (const e of w.entries || []) {
                entryMap.set(`${e.plantingId || ''}|${e.plant || 1}`, e);
              }
              for (const s of w.soil || []) {
                soilList.push({ ...s, date: s.date || w.date });
              }
              if (w.standing) {
                problemList.length = 0;   // that walk's list already holds the finds before it, less the ones gone by then
              }
              for (const p of w.problems || []) {
                problemList.push(p);
              }
              Object.assign(drainMap, w.drain || {});
              Object.assign(setMap, w.fruitSet || (w.blossomDrop ? { house: 'dropping' } : {}));
              for (const [name, pick] of Object.entries(w.picks || {})) {
                if (pick) {
                  picks[name] = pick;
                }
              }
              for (const tr of w.turgor || []) {
                if (tr && tr.crop) {
                  turgorMap.set(tr.crop, { ...tr, date: tr.date || w.date });
                }
              }
            }
            probeCheckin = {
              id: `${input.gardenId}|${probeDate}`,
              date: probeDate,
              gardenId: input.gardenId,
              entries: [...entryMap.values()],
              soil: soilList,
              problems: problemList,
              drain: drainMap,
              turgor: [...turgorMap.values()],
              ...(Object.values(setMap).includes('dropping') ? { blossomDrop: true } : {}),
              picks
            };
          }
          let probeAir = houseAir;
          if (houseAir && Array.isArray(houseAir.days)) {
            const pastBefore = sortedPast.filter(w => w.date < probeDate).at(-1);
            const stateLast = input.state && validIsoDay(input.state.lastCheckin) && input.state.lastCheckin < probeDate ? input.state.lastCheckin : '';
            const lastBeforeProbe = [pastBefore && pastBefore.date, stateLast].filter(Boolean).sort().pop() || '';
            const sevenBack = addDays(probeDate, -6);
            const afterLast = lastBeforeProbe ? addDays(lastBeforeProbe, 1) : '';
            const probeFrom = afterLast && afterLast > sevenBack ? afterLast : sevenBack;
            const priorDays = houseAir.days
              .filter(d => d && typeof d.date === 'string' && d.date >= probeFrom && d.date <= probeDate && finite(d.highF))
              .sort((x, y) => x.date.localeCompare(y.date));
            if (priorDays.length) {
              const maxPrior = Math.max(...priorDays.map(d => d.highF));
              const lastPrior = priorDays.at(-1).date;
              const priorSilent = lastPrior < addDays(probeDate, -1);
              const priorSuns = !priorSilent ? priorDays.map(d => d.sun).filter(finite) : [];
              const priorLights = !priorSilent ? priorDays.map(d => d.light).filter(w => w === 'dull' || w === 'mixed' || w === 'bright') : [];
              const priorLight = priorLights.length
                ? (priorLights.filter(w => w === 'dull').length > priorLights.length / 2
                  ? 'dull'
                  : priorLights.filter(w => w === 'bright').length > priorLights.length / 2 ? 'bright' : 'mixed')
                : null;
              probeAir = {
                highF: maxPrior,
                days: priorDays,
                ...(priorSuns.length ? { sun: round(priorSuns.reduce((s, x) => s + x, 0) / priorSuns.length, 2) } : priorLight ? { light: priorLight } : {}),
                ...(priorSilent ? { silent: true } : {})
              };
            } else {
              probeAir = null;
            }
          }
          let probeSoil = input.soil;
          if (input.soil && typeof input.soil === 'object') {
            probeSoil = {};
            for (const [zid, acct] of Object.entries(input.soil)) {
              if (!acct || typeof acct !== 'object') {
                continue;
              }
              const days = Array.isArray(acct.days) ? acct.days.filter(d => d && d.date <= probeDate) : undefined;
              const obs = Array.isArray(acct.obs) ? acct.obs.filter(o => !o || !o.date || o.date <= probeDate) : undefined;
              probeSoil[zid] = {
                ...acct,
                ...(days !== undefined ? { days } : {}),
                ...(obs !== undefined ? { obs } : {})
              };
            }
          }
          let probeMeter = input.soilMeter;
          if (input.soilMetersByDay && typeof input.soilMetersByDay === 'object' && Object.prototype.hasOwnProperty.call(input.soilMetersByDay, probeDate)) {
            probeMeter = input.soilMetersByDay[probeDate];
          } else if (input.soilMeter && typeof input.soilMeter === 'object' && !Array.isArray(input.soilMeter)) {
            const hasDirect = 'pctFull' in input.soilMeter || 'feel' in input.soilMeter || 'ratio' in input.soilMeter || 'ready' in input.soilMeter || 'steppedOut' in input.soilMeter || 'silent' in input.soilMeter;
            if (hasDirect) {
              probeMeter = input.soilMeter.date && input.soilMeter.date > probeDate ? null : input.soilMeter;
            } else {
              probeMeter = {};
              for (const [k, m] of Object.entries(input.soilMeter)) {
                if (m && (!m.date || m.date <= probeDate)) {
                  probeMeter[k] = m;
                }
              }
            }
          }
          let probeEvidence = input.evidence;
          if (input.evidence && typeof input.evidence === 'object') {
            const smeList = Array.isArray(input.evidence.sme) ? input.evidence.sme.filter(r => !r || !r.date || r.date <= probeDate) : input.evidence.sme;
            const tissueItem = input.evidence.tissue && (!input.evidence.tissue.date || input.evidence.tissue.date <= probeDate) ? input.evidence.tissue : null;
            const tissueList = Array.isArray(input.evidence.tissues) ? input.evidence.tissues.filter(r => !r || !r.date || r.date <= probeDate) : input.evidence.tissues;
            const sapList = Array.isArray(input.evidence.saps) ? input.evidence.saps.filter(r => !r || !r.date || r.date <= probeDate) : input.evidence.saps;
            probeEvidence = {
              ...input.evidence,
              sme: smeList,
              tissue: tissueItem,
              ...(tissueList !== undefined ? { tissues: tissueList } : {}),
              ...(sapList !== undefined ? { saps: sapList } : {})
            };
          }
          let probeRows = null;
          if (first.lever === 'water' && primaryZone) {
            const probeLeaks = leakReport(eng, probeDate);
            if (probeLeaks && probeLeaks.states && probeLeaks.states[primaryZone.id] && probeLeaks.states[primaryZone.id].held) {
              probeRows = { water: [{ unitId: primaryZone.id, status: 'as-approved' }] };
            }
          }
          const prev = houseMove({
            ...input,
            date: probeDate,
            checkin: probeCheckin,
            sameWeek: [],
            read: null,
            units: null,
            problemsSignal: null,
            rows: probeRows,
            events: null,
            houseAir: probeAir,
            soil: probeSoil,
            soilMeter: probeMeter,
            soilMetersByDay: null,
            evidence: probeEvidence,
            given: input.given && input.given.on <= probeDate ? input.given : null,   // a yes given later in the week does not set the start back
            asOf: probeDate
          });
          if (prev.kind === 'move' && prev.first && prev.first.id === first.id && prev.lead && prev.lead.crop === a.crop && prev.lead.dir === a.dir) {
            begun = probeDate;
            break;
          }
        }
      }
      if (first.lever === 'climate' && first.step && first.step.days) {
        first.lands = { where: 'climate', days: Array.from({ length: first.step.days }, (_, i) => addDays(begun, i)) };
      } else if (first.lever === 'water' && first.id === 'drier') {
        const fcDays = Array.isArray(forecast && forecast.days) ? forecast.days : [];
        const capAsOf = validIsoDay(input.asOf) ? (input.asOf > weekDays[6] ? weekDays[6] : input.asOf) : input.date;
        const coverUntil = capAsOf > input.date ? capAsOf : input.date;
        let earlierCovered = true;
        if (begun < coverUntil) {
          const seenLight = new Set(
            fcDays
              .filter(d => d && typeof d.date === 'string' && (d.light === 'bright' || d.light === 'mixed' || d.light === 'dull' || finite(d.sun)))
              .map(d => d.date)
          );
          for (let d = begun; d <= coverUntil; d = addDays(d, 1)) {
            if (!seenLight.has(d)) {
              earlierCovered = false;
              break;
            }
          }
        }
        const brightDayObj = earlierCovered
          ? (fcDays
            .filter(d => d && typeof d.date === 'string' && d.date >= begun && d.date <= weekDays[6] && (d.light === 'bright' || (finite(d.sun) && d.sun >= 2 / 3)))
            .sort((x, y) => x.date.localeCompare(y.date))[0] || null)
          : null;
        // what was forecast earlier in the week is not kept: where only the heat ahead, or a yes, puts this way before an earlier one, a bright
        // day gone by was its day only if the house had been given it by then
        const notInTurn = first !== wanted && ways.slice(0, ways.indexOf(first)).some(w => !w.ruledOut || w.ruledOut === heatAheadReason(ctx));
        const unsureBegun = notInTurn && brightDayObj && brightDayObj.date < coverUntil && !(first === standing && given.on <= brightDayObj.date);
        if (!earlierCovered || unsureBegun) {
          first.how = `${earlierCovered ? 'A bright day has gone by since the walk' : 'Earlier days of the week are not in this forecast'}: check whether a bright day was already skipped before skipping another, ${a.where}.`;
          first.lands = { where: 'water', zoneId: primaryZone ? primaryZone.id : null, days: [], earlierUnknown: true };
        } else {
          first.lands = { where: 'water', zoneId: primaryZone ? primaryZone.id : null, days: brightDayObj ? [brightDayObj.date] : [] };
        }
      }
    }
    const move = {
      kind: first ? 'move' : 'stuck',
      lead: { crop: a.crop, look: a.look, dir: a.dir, ...(a.pace ? { pace: a.pace } : {}), ...(a.eye ? { eye: a.eye } : {}) },
      first,
      ways,
      off,
      disagree,
      looks,
      rests: ENGINE_INPUTS.filter(k => restsSet.has(k)),
      ...(first && first === wanted ? {} : droppedFor(wanted ? wanted.ruledOut : CHANGED))
    };
    const turnedDown = Boolean(first && picked && picked.id === NO_MOVE);
    return turnedDown ? { ...nothing(), off, disagree, looks, rests: move.rests, declined: move } : move;
  }

  /* ---------- The week's plan for one house ----------
     input: engine, gardenId, date (the walk's), links, checkin, checkins, history, state, forecast { sun, highF, dewRisk, days, highs }, events,
     pastMoves (the moves kept in earlier weeks, [{ date, id, crop, dir }]), given (this week's own, with on, the day it was approved), limits ({ night, day } °F), overrides, levers, soil, feedWeek, evidence ({ sme, tissue, probe, calibration, problem,
     ranges }), labOverdue (from main's waterfeed.labReportStatus; false once any test has been taken after `date`), labSince (the day
     of a lab test with a salts figure taken after `date`, where the week is asked for later than its walk: no sample is asked for
     again, and no figure of the week changes), leafCount, lastAnswers, workDone, referenceMinutes, waterEC.
     Returns the week's move (houseMove), the rows for climate, water and feed with that move carried out in the one it is for, the
     range to approve, the house's end, the tasks and the jobs. The move is the only decision: with none, every row is age and light. */
  function weekPlan(input) {
    const eng = input.engine;
    const u = units(eng, input.gardenId, input.date, input.links);
    const hasCrop = u.climate.occupants.some(o => o.crop);
    const end = houseEnd(eng, input.gardenId, input.date);
    const past = (input.checkins || []).filter(c => c.gardenId === undefined || c.gardenId === input.gardenId);
    const history = (input.history || []).concat(past.flatMap(c => (c.entries || []).map(e => ({ ...e, date: c.date }))));
    const read = input.checkin ? readHouse(input.checkin, history, u.climate.occupants, input.overrides) : null;
    const state = { ...(input.state || {}) };
    const cropOfPlanting = id => (u.climate.occupants.find(o => o.plantingId === id) || {}).crop;
    const sig = problemSignals(((input.checkin || {}).problems || []).map(p => ({ ...p, crop: p.crop || cropOfPlanting(p.plantingId) })));
    if (read) {
      for (const crop of sig.leafy) if (!read.crops.some(c => c.crop === crop)) read.crops.push({ crop, score: 1, balance: 'leafy', fromProblem: true, weight: 0 });
      for (const c of read.crops) {
        if (sig.leafy.includes(c.crop) && c.balance === 'balanced') {
          c.balance = 'leafy';
          c.fromProblem = true;
        }
      }
      if (plantsRead(read.plants, u.climate.occupants)) state.lastCheckin = input.checkin.date;
    }
    const mode = modeOf(state, input.date, hasCrop);
    const enabled = input.levers || [...new Set(u.climate.occupants.flatMap(o => (o.crop ? PROFILES[o.crop].levers[o.method] || PROFILES[o.crop].levers.soil : [])))];
    // under the cloth the crop has less light, for the climate's targets and for the water
    const cut = gardenCut(eng, input.gardenId, input.date);
    const f = input.forecast || {};
    const leaks = input.leaks || leakReport(eng, input.asOf || input.date, input);
    const today = input.asOf || input.date;
    const waterRow = (z, lean) => waterFor({ ...z, referenceMinutes: (input.referenceMinutes || {})[z.id] },
      { sun: f.sun, cut, highF: f.highF, dewRisk: f.dewRisk, noLater: sig.noLater, lean, enabled });
    const water = u.zones.map(z => {
      const turgor = middayOn(eng, z, input.checkin, today);
      const row = waterRow(z, 0);
      if (turgor.length) row.turgor = turgor;
      return row;
    });
    // the soil account per zone: the days given plus what the grower felt on the walk (or a probe) on the walk's date
    for (const row of water) {
      const z = u.zones.find(q => q.id === row.unitId) || {};
      const acct = (input.soil || {})[row.unitId] || {};
      const leak = leaks.states[row.unitId];
      if (leak?.held) {
        row.status = 'as-approved';
        row.minutes = null;
        row.inches = leak.open ? 'not counted' : null;
        row.nextMonday = leak.nextMonday;
      }
      const obs = (acct.obs || []).concat(feltIn(row.unitId, z.bedIds, input.checkin));
      if (!(acct.days || []).length && !obs.length) continue;
      const crop = (z.occupants || []).map(o => o.crop).find(Boolean);
      const method = ((z.occupants || [])[0] || {}).method || 'soil';
      const days = (acct.days || []).length ? acct.days : [{ date: obs.at(-1).date, etcIn: 0, appliedIn: 0 }];
      const counted = countedDays(eng, row.unitId, days, leak?.intervals);
      row.soil = soilWater({ ...acct.zone, crop, method }, counted, obs);
    }
    const events = { ...deriveEvents(past.concat(input.checkin ? [input.checkin] : []), u.climate.occupants), ...(input.events || {}) };
    const targets = targetsOf(eng, u.climate.occupants);
    const crops = [...new Set(u.climate.occupants.map(o => o.crop).filter(Boolean))];
    /* A lab report read from an uploaded PDF counts only once the grower has checked the values (status 'confirmed'); typed entries
       carry no status and count as given. */
    const counts = r => r && r.status !== 'read';
    const ev0 = input.evidence || {};
    const ev = { ...ev0, sme: (ev0.sme || []).filter(counts), tissue: counts(ev0.tissue) ? ev0.tissue : null };
    const calibration = ev.calibration || null;
    const rootRow = rootZoneEC({ date: input.date, sme: ev.sme, probe: ev.probe, calibration });
    const rootBands = crops.map(c => bandOf(u.climate.occupants.filter(o => o.crop === c), targets, 'root')).filter(Boolean);
    if (rootRow.ec !== null && rootBands.length) {
      const lo = Math.max(...rootBands.map(b => b[0]));
      const hi = Math.min(...rootBands.map(b => b[1]));
      rootRow.band = [lo, hi];
      rootRow.status = rootRow.ec > hi ? 'high' : rootRow.ec < lo ? 'low' : 'in band';
      if (rootRow.status !== 'in band') rootRow.act = rootRow.trust === TRUST.sensor ? (input.labSince ? `Go by the SME test taken ${input.labSince} before acting.` : 'Confirm with an SME test before acting.') : rootRow.status === 'high' ? 'Lower the feed or water to drain; the move does not change.' : 'Raise the feed a step; the move does not change.';
    }

    // the week's one move, and then only the part it is for carries it out
    const move = houseMove({ ...input, units: u, mode: mode.mode, missed: mode.missed, past, history, read, problemsSignal: sig, rows: { water, root: rootRow }, targets, events });
    const acting = move.kind === 'move' ? move.first : null;
    const steering = lever => !!acting && acting.lever === lever;
    if (acting) mode.mode = 'lean';
    const climate = hasCrop && mode.mode !== 'hand' ? climateFor(u.climate, { sun: C.underCloth(f.sun, cut), step: stepOn(move, input.date) }) : { lever: 'climate', status: mode.mode };
    const spans = climate.status === 'ok' ? [climateEnvelope(u.climate, { step: stepOn(move, input.date) })] : [];
    if (spans.length && steering('climate') && acting.lands.days) spans.push(climateEnvelope(u.climate, {}));   // a move of a few days: the rest of the week is age and light
    const envelope = spans.length ? Object.fromEntries(Object.keys(spans[0]).map(k => [k, [Math.min(...spans.map(e => e[k][0])), Math.max(...spans.map(e => e[k][1]))]])) : null;
    const limited = envelope && input.limits ? Object.fromEntries(Object.entries(envelope).map(([k, [lo, hi]]) => [k, input.limits[k] ? [Math.max(lo, input.limits[k][0]), Math.min(hi, input.limits[k][1])] : [lo, hi]])) : envelope;
    const meterForZone = z => {
      const raw = input && input.soilMeter;
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
        return null;
      }
      const hasDirect = 'pctFull' in raw || 'feel' in raw || 'ratio' in raw || 'ready' in raw || 'steppedOut' in raw || 'silent' in raw;
      const m = hasDirect ? raw : (z && z.id ? raw[z.id] : null);
      if (!m || typeof m !== 'object' || m.steppedOut || m.silent || m.ready === false) {
        return null;
      }
      if (finite(m.pctFull) || (typeof m.feel === 'string' && FEEL[m.feel] !== undefined) || finite(m.ratio)) {
        return m;
      }
      return null;
    };
    const soilFromMeter = (meter, z, acct, accountSoil, etcIn) => {
      const method = ((z.occupants || [])[0] || {}).method || 'soil';
      const d0 = SOIL_DEFAULTS[method] || SOIL_DEFAULTS.soil;
      const crop = (z.occupants || []).map(o => o.crop).find(Boolean);
      const taw = accountSoil && finite(accountSoil.tawIn)
        ? accountSoil.tawIn
        : (acct && acct.zone && finite(acct.zone.tawIn) ? acct.zone.tawIn : d0.tawIn);
      const p = finite(meter.dryLine) && meter.dryLine > 0 && meter.dryLine < 100
        ? clamp(1 - meter.dryLine / 100, 0.1, 0.8)
        : (accountSoil && finite(accountSoil.p) ? accountSoil.p : depletionP(crop, (finite(etcIn) ? etcIn : DEFAULT_ET0_IN) * 25.4));
      const raw = taw * p;
      if (finite(meter.pctFull)) {
        const pct = clamp(meter.pctFull, 0, 100);
        const dryLine = finite(meter.dryLine) ? meter.dryLine : round((1 - p) * 100, 1);
        const dr = taw * (1 - pct / 100);
        const share = raw ? dr / raw : 0;
        const state = pct <= dryLine ? 'dry' : share < 0.25 ? 'wet' : 'ok';
        return { drIn: round(dr, 2), rawIn: round(raw, 2), tawIn: taw, p: round(p, 2), share: round(share, 2), state, drainedIn: 0, source: 'probe', observed: meter.date || null };
      }
      const feel = typeof meter.feel === 'string' && FEEL[meter.feel] !== undefined
        ? meter.feel
        : (finite(meter.ratio) ? probeFeel(meter.ratio) : null);
      if (!feel || FEEL[feel] === undefined) {
        return null;
      }
      const dr = FEEL[feel] * raw;
      const share = raw ? dr / raw : 0;
      const state = feel === 'soggy' ? 'saturated' : share < 0.25 ? 'wet' : share <= 1 ? 'ok' : 'dry';
      return { drIn: round(dr, 2), rawIn: round(raw, 2), tawIn: taw, p: round(p, 2), share: round(share, 2), state, drainedIn: 0, source: 'probe', observed: meter.date || null };
    };
    for (const row of water) {
      const z = u.zones.find(q => q.id === row.unitId);
      const lean = steering('water') && acting.lands.zoneId === z.id ? move.lead.dir : 0;
      if (lean) {
        const { lastRunHoursBeforeSunset, timing } = waterRow(z, lean);
        Object.assign(row, { lastRunHoursBeforeSunset, timing });
      }
      if (row.status === 'as-approved') continue;
      const hasHand = feltIn(z.id, z.bedIds, input.checkin).length > 0 || (row.soil && row.soil.source === 'feel');
      const zoneMeter = !hasHand ? meterForZone(z) : null;
      if (!row.soil && !zoneMeter) continue;
      const acct = (input.soil || {})[z.id] || {};
      const etcIn = (acct.days || []).slice(-1).map(d => d.etcIn)[0];
      const callZone = { id: z.id, method: (z.occupants[0] || {}).method || 'soil', inPerHour: (acct.zone || {}).inPerHour };
      const callOpts = { lean: sig.soilDrier ? Math.max(1, lean) : lean, etcIn };
      if (zoneMeter) {
        const meterSoil = soilFromMeter(zoneMeter, z, acct, row.soil, etcIn);
        if (meterSoil) {
          if (meterSoil.state === 'wet' || meterSoil.state === 'ok') {
            const etc = finite(etcIn) ? etcIn : DEFAULT_ET0_IN;
            row.call = { zoneId: z.id, run: false, inches: 0, state: meterSoil.state, why: 'not-yet', nextRunDays: Math.max(1, Math.ceil(Math.max(0, meterSoil.rawIn - meterSoil.drIn) / Math.max(etc, 0.01))) };
          } else {
            row.call = irrigationCall(callZone, meterSoil, callOpts);
          }
          continue;
        }
      }
      if (!row.soil) continue;
      row.call = irrigationCall(callZone, row.soil, callOpts);
    }
    const fedBy = s => steering('feed') && s.occupants.some(o => moveCropOf(eng, o) === move.lead.crop);
    const feed = u.feeds.map(s => feedFor(s, { lean: fedBy(s) ? move.lead.dir : 0, enabled: fedBy(s) ? [...enabled, 'feed'] : enabled, targets, events, waterEC: input.waterEC }));
    const tasks = [...leaks.items, ...leaks.tasks].filter(t => t.gardenId === input.gardenId);
    for (const row of water) {
      if (!row.turgor) continue;
      if (mode.mode !== 'hand' && mode.mode !== 'guard') middayCall(row, today);
      for (const reading of row.turgor.filter(r => r.roots)) {
        const bedId = reading.meter.bedId;
        if (tasks.some(t => t.kind === 'roots' && t.bedId === bedId)) continue;
        tasks.push({ kind: 'roots', gardenId: input.gardenId, zoneId: row.unitId, crop: reading.crop, bedId,
          text: `Pull one limp plant at the end of ${bedWhere(eng, [bedId])} and look at the roots.` });
      }
    }
    for (const z of water) if (z.proposedZone && z.status === 'ok') tasks.push({ kind: 'zone', text: `Set up a Hydrawise zone for ${z.unitId.split(':').pop()}, or tell the plan which zone it is on.` });
    for (const s of feed) if (s.task) tasks.push({ kind: 'dial', text: `Turn ${s.unitId} from ${s.task.from} to ${s.task.to}.`, ...s.task });
    // a move no controller here can carry out is the grower's to do by hand
    const byHand = acting && { gardenId: input.gardenId, crop: move.lead.crop, text: `${acting.label}: ${acting.how}` };
    if (steering('hand') || (steering('water') && !acting.lands.zoneId)) tasks.push({ kind: 'move', id: acting.id, ...byHand });
    if (steering('feed') && !feed.some(s => s.task && s.task.reason === 'steering')) tasks.push({ kind: 'fill', ...byHand });
    for (const s of feed) if (s.recipeTask) tasks.push({ text: `Mix the ${s.recipeTask.to} recipe for ${s.unitId} (was ${s.recipeTask.from}).`, ...s.recipeTask });
    const problemNoted = !!ev.problem || (rootRow.status && rootRow.status !== 'in band' && rootRow.trust === TRUST.sensor);
    // a lab test when main's rule says one is overdue, or at once for a problem; never in a crop's last two weeks, nor once one with a salts figure has been taken since
    const ending = end.empties && daysBetween(input.date, end.empties) <= 14;
    const labWhy = !hasCrop || ending || input.labSince ? null : problemNoted ? 'a problem has been documented' : input.labOverdue ? 'the last test is overdue' : null;
    if (labWhy) tasks.push({ kind: 'lab', text: `Take an SME and tissue sample (${labWhy}).` });
    tasks.push(...tissueTasks(ev.tissue, ev.ranges));
    tasks.push(...sig.tasks);
    if (sig.lab && !labWhy) tasks.push({ kind: 'lab', text: 'Ask the next leaf test for potassium.' });
    for (const row of water) if (row.call && row.call.why === 'too-wet') tasks.push({ kind: 'water-hold', zone: row.unitId, text: `Hold water in ${row.unitId}: too wet. Next run in about ${row.call.nextRunDays} days.` });
    for (const s of feed) {
      const fw = (input.feedWeek || {})[s.unitId];
      if (fw) s.hold = feedHold(fw);
    }
    for (const s of feed) {
      const fw = (input.feedWeek || {})[s.unitId];
      if (s.hold && s.hold.ratio && s.hold.ratio !== fw.ratioNow) tasks.push({ kind: 'dial', from: `1:${fw.ratioNow}`, to: `1:${s.hold.ratio}`, reason: 'water', text: `Turn ${s.unitId} to 1:${s.hold.ratio} to keep the feed with this week's water.` });
    }
    // the house's end: a decision two days before the last crop leaves, and an offer to turn off each zone whose crop is out
    if (end.empties && daysBetween(input.date, end.empties) <= 9) {
      tasks.push({ kind: 'house-empties', date: end.empties, refills: end.refills, text: end.refills ? `Empty from ${end.empties} until ${end.refills}: frost guard from then?` : `Empty from ${end.empties}: frost guard from then?` });
      for (const z of u.zones) if (!z.proposed) tasks.push({ kind: 'zone-off', zone: z.id, date: end.empties, text: `Turn off ${z.name || z.id}'s watering from ${end.empties}?` });
    }
    const unread = (ev0.sme || []).filter(r => r && r.status === 'read').length + (ev0.tissue && ev0.tissue.status === 'read' ? 1 : 0);
    if (unread) tasks.push({ kind: 'lab-review', count: unread, text: `Check the ${unread === 1 ? 'lab result' : unread + ' lab results'} read from the PDF; until then ${unread === 1 ? 'it changes' : 'they change'} nothing.` });
    const flags = [];
    if (climate.status === 'clash') flags.push({ code: 'climate-clash', ...climate });
    const sides = new Set(move.off.map(x => x.dir));
    if (sides.size > 1) flags.push({ code: 'crops-disagree', crops: move.off.map(x => ({ crop: x.crop, dir: x.dir })), note: 'What the crops share is left where it is: a move for one would push the other further off.' });
    if (calibration && calibration.unstable) flags.push({ code: 'probe-unstable', factor: calibration.factor });
    if (sig.airDrier) flags.push({ code: 'keep-air-drier', note: 'A problem seen points to damp air: heat-and-vent at dusk and dawn.' });
    if (sig.steadier) flags.push({ code: 'water-steadier', note: 'Keep watering even: no long dry-downs this week.' });
    for (const row of water) if (row.soil && row.soil.state === 'saturated') flags.push({ code: 'saturated', unitId: row.unitId });
    for (const s of feed) if (s.status === 'clash') flags.push({ code: 'feed-clash', unitId: s.unitId });
    for (const z of water) if (z.shared) flags.push({ code: 'shared-zone', unitId: z.unitId });
    const daysToOut = {};
    for (const o of u.climate.occupants) {
      if (!o.crop || !o.out) continue;
      const d = daysBetween(input.date, o.out);
      if (!(o.crop in daysToOut) || d < daysToOut[o.crop]) daysToOut[o.crop] = d;
    }
    const jobs = mode.mode === 'guard' ? [] : cropWork({ read, move, flags, problems: sig }, { leafCount: input.leafCount, lastAnswers: input.lastAnswers, daysToOut, done: input.workDone });
    const measured = crops.length ? crops.some(c => PROFILES[c].plant.measure) : null;
    return { jobs, gardenId: input.gardenId, date: input.date, mode: mode.mode, note: mode.note, missed: mode.missed || 0, measured, events, move, read, end,
      rows: { climate, water, feed, root: rootRow }, problems: sig, envelope: limited, tasks, flags, state: { ...state, mode: mode.mode, followUps: sig.followUps } };
  }

  /* ---------- The season record ----------
     One record a house a week, kept by js/advicelog.js: what was read, intended, proposed and answered, and what Houses read
     back. Whether a week's move worked is read from the walks after it (judgeMoves); a week kept before moves were, by answered. */
  /* A crop's day out against the plan's, for learning each place's season length. */
  const removalRecord = (eng, p) => {
    const o = eng.removalOf(p);
    if (!o) return null;
    return { plantingId: p.id, planned: iso(o.planned), actual: iso(o.actual), lateDays: o.actual && o.planned !== Infinity ? daysBetween(iso(o.planned), iso(o.actual)) : null };
  };
  /* Did a week's steer show, for a week kept with a lever and no move? The house score moved in the steered direction by a quarter of the scale or more; for a pace
     step alone, the pace moved the way the step pushed it by as much. */
  function answered(previous, current) {
    if (!previous || !previous.intent || !previous.read || !current) return null;
    const p = previous.intent;
    if (!p.lever && p.paceLever && finite(previous.read.paceScore) && finite(current.paceScore)) return (current.paceScore - previous.read.paceScore) * Math.sign(p.pace) >= 0.25;
    if (!p.lever || !finite(previous.read.score) || !finite(current.score)) return null;
    const want = p.lean > 0 ? -1 : 1;
    return (current.score - previous.read.score) * want >= 0.25;
  }

  /* ---------- The digest: what a screen shows ----------
     A house's week comes down to a status, one sentence, where each crop sits (-1 running to fruit … +1 running to leaf), the
     few things that change (each a picture: thermometer, clock, jug), what needs the grower, the house's end, and whether there is
     anything to approve. The words are the
     week's move and nothing else's. Numbers ride along under `why`. current: the air targets (°F) Houses holds now ({ night, day });
     with none given, only a climate move makes a climate change. */
  const cap = w => w.charAt(0).toUpperCase() + w.slice(1);
  const NEEDS_YOU = ['leak', 'roots', 'blockage', 'lab-review', 'zone', 'lab', 'nutrient', 'scout', 'problem', 'house-empties', 'zone-off'];
  function digest(week, current = {}) {
    const words = { fruity: 'running to fruit', leafy: 'running to leaf', balanced: 'on track' };
    const plant = ((week.read && week.read.crops) || []).filter(c => c.score !== null).map(c => ({ crop: c.crop, position: c.score, word: words[c.balance] }));
    const changes = [];
    const c = week.rows.climate;
    const { move } = week;
    const acting = move.kind === 'move' ? move.first : null;
    const steered = !!acting && acting.lever === 'climate' && !!c && !!c.step;
    if (c && c.status === 'ok') {
      for (const what of ['night', 'day']) {
        const from = finite(current[what]) ? current[what] : null;
        if (from === null ? steered : from !== c[what].target) changes.push({ module: 'climate', what, from, to: c[what].target, picture: 'thermometer' });
      }
      if (c.dayHeat && finite(current.dayHeat) && current.dayHeat !== c.dayHeat.target) {
        changes.push({ module: 'climate', what: 'dayHeat', from: current.dayHeat, to: c.dayHeat.target, picture: 'thermometer' });
      }
    }
    for (const z of week.rows.water) if (z.status === 'ok' && z.timing && z.timing.lean) changes.push({ module: 'water', what: 'last run', unitId: z.unitId, to: z.lastRunHoursBeforeSunset, shift: z.timing.lean, picture: 'clock' });
    for (const t of week.tasks) if (t.kind === 'move' || t.kind === 'fill') changes.push({ module: t.kind === 'fill' ? 'feed' : 'hand', what: t.kind, from: null, to: acting.label, picture: t.kind === 'fill' ? 'jug' : 'hand' });
    for (const t of week.tasks) if (t.kind === 'dial' || t.kind === 'recipe') changes.push({ module: 'feed', what: t.kind, from: t.from, to: t.to, picture: 'jug' });
    for (const z of week.rows.water) if (z.call && z.call.why === 'too-wet') changes.push({ module: 'water', what: 'hold', unitId: z.unitId, days: z.call.nextRunDays, picture: 'drop-off' });
    for (const z of week.rows.water) {
      if (z.call?.why !== 'turgor') continue;
      changes.push({ module: 'water', what: z.call.action, unitId: z.unitId, oneOff: z.call.oneOff, date: z.call.date, picture: z.call.run ? 'drop' : 'drop-off' });
    }
    const needsYou = week.tasks.filter(t => NEEDS_YOU.includes(t.kind)).map(t => t.text);
    const cropsOf = list => list.map(crop => MOVE_CROP_LABELS[crop].plural).join(' and ');
    const LOOKS = { '-1': 'Lean', 0: 'Balanced', 1: 'Lush' };
    const lookWord = look => LOOKS[Math.sign(look)];
    const cantTell = week.missed === 2 || week.missed === 'never' || (week.flags.some(f => f.code === 'probe-unstable') && !plant.length && !acting && !Object.keys(move.looks).length);
    let headline = 'On track: hold steady';
    let say;
    if (week.mode === 'guard') {
      headline = 'Empty house: frost guard only';
      say = { plant: 'Nothing is growing here', action: 'Only frost protection is on' };
    } else if (cantTell) {
      say = { plant: "We can't tell how they're doing", action: week.missed === 'never' ? 'Do a first farm walk to get advice' : 'No farm walk for two weeks. Do one to get advice again' };
    } else if (week.mode === 'hand') {
      headline = 'Set by hand: nothing changes';
      say = { plant: 'You are in charge here', action: 'Nothing changes until your date' };
    } else if (acting || move.declined) {
      const { crop, dir, pace, eye } = (move.declined || move).lead;
      const doing = pace ? (pace === 'slow' ? 'growing slowly' : 'growing fast') : dir > 0 ? 'putting too much into leaves' : 'putting too much into fruit';
      headline = acting ? acting.label : 'No move this week';
      say = { plant: `Your ${cropsOf([crop])} are ${doing}${eye ? `, by your eye as ${eye.pairs} stem checks correct it` : ''}`,
        ...(acting ? { action: `${acting.label}: ${acting.how.replace(/\.$/, '')}`, why: acting.why } : { action: 'Nothing changes: you said not this week' }) };
    } else if (move.kind === 'stuck') {
      headline = 'No move left: wait';
      say = { plant: `Your ${cropsOf([move.lead.crop])} are still ${move.lead.pace ? 'off their pace' : lookWord(move.lead.look)}`, action: 'Nothing changes this week: every way is ruled out', why: move.ways.map(x => `${x.label}: ${x.ruledOut}`).join(' ') };
    } else if (move.disagree.length) {
      const { crop, look, stems } = move.disagree[0];
      headline = 'Wait: your eye and the stems disagree';
      say = { plant: `You said ${lookWord(look)} for the ${cropsOf([crop])}; the stems say ${stems}`, action: 'Nothing changes until the next walk' };
    } else if (move.kind === 'watch') {
      headline = 'Wait: not sure yet';
      say = { plant: move.off.map(x => `Your ${cropsOf([x.crop])} look ${lookWord(x.look)}`).join('. '), action: 'Nothing changes until a second sign or the next walk' };
    } else {
      const read = Object.keys(move.looks);
      say = { plant: read.length ? `Your ${cropsOf(read)} are growing evenly` : week.missed ? 'No farm walk this week' : 'All steady', action: 'Nothing to change this week' };
    }
    const midday = week.rows.water.find(z => z.call?.why === 'turgor');
    if (midday && !acting) {
      headline = midday.call.action;
      say = { plant: midday.call.run ? (midday.call.oneOff ? 'Still limp by evening and the meter is low' : 'The plants flagged and the meter is low') : 'Still limp by evening on damp ground', action: headline };
    }
    const act = (!!acting || changes.length > 0) && !['hand', 'guard'].includes(week.mode) && !cantTell;
    const status = cantTell ? 'cant-tell' : act ? 'act' : needsYou.length ? 'needs-you' : week.mode === 'hand' ? 'held' : 'ok';
    const jobs = (week.jobs || []).map(j => ({ id: j.id, crop: j.crop, label: j.label, how: j.how, why: j.why, picture: j.picture, again: !!j.again, end: !!j.end, replies: Object.keys(REPLIES) }));
    const ending = week.end ? { comingOut: week.end.comingOut, empties: week.end.empties, refills: week.end.refills } : null;
    const byEye = week.measured === false && Object.keys(move.looks).length > 0;
    const basis = { by: byEye ? 'eye' : week.measured === false ? 'age-and-light' : week.measured ? 'heads' : null, adviceOnly: week.measured === false && !byEye };
    return { gardenId: week.gardenId, date: week.date, status, headline, say, plant, changes, needsYou, approve: act, jobs, ending, basis,
      why: { mode: week.mode, note: week.note, move: acting ? { id: acting.id, lever: acting.lever } : null, climate: c && c.status === 'ok' ? { night: c.night.layers, day: c.day.layers, ...(c.dayHeat ? { dayHeat: c.dayHeat.layers } : {}) } : null, envelope: week.envelope, flags: week.flags } };
  }

  /* ================= What the screens show (outputs) =================
     Three functions turn the model into what a screen draws, so every screen reads the same answer:
     - seasonSeries: a house's weeks, ready for a chart (where its crops sat, what was steered, whether it worked);
     - houseCard: the house card's rows, each with a status dot and a word, closed; the chart data rides along for the open row;
     - sectionSignals: for the whole farm on a date, what each part of the planner shows (Map, Timeline, Tasks, Loose ends,
       Forecast, Seeds, crew sheet, Houses). Statuses are the digest's: act, needs-you, ok, held, cant-tell, none. */
  const WEEK_STEER = { climate: 'thermometer', water: 'clock', feed: 'jug', hand: 'hand' };
  /* weeks: [{ week: weekPlan(), digest: digest(week), answers: answerWork().lines }] for one house, oldest first. */
  function seasonSeries(weeks) {
    const rows = [];
    let prev = null;
    for (const w of weeks || []) {
      const wk = w.week;
      const d = w.digest || digest(wk, {});
      const crops = {};
      for (const c of (wk.read && wk.read.crops) || []) if (c.score !== null) crops[c.crop] = { score: c.score, balance: c.balance };
      const now = lead => (lead.pace ? (wk.read && wk.read.pace ? PACE_DIR[wk.read.pace] : undefined) : wk.move.looks[lead.crop]);
      const value = prev ? now(prev.lead) : undefined;
      // as judgeMoves has it, from the weeks given; a slow move is not judged by the next walk
      const worked = value === undefined || prev.slow ? null : Math.sign(value) !== prev.lead.dir || Math.abs(value) < Math.abs(prev.lead.pace ? 1 : prev.lead.look);
      const { kind, lead, first } = wk.move;
      const steer = kind === 'move' ? { id: first.id, label: first.label, lever: first.lever, crop: lead.crop, dir: lead.dir, picture: WEEK_STEER[first.lever] } : null;
      const ans = w.answers || [];
      rows.push({ date: wk.date, status: d.status, score: wk.read ? wk.read.score : null, crops, steer,
        answered: worked, problems: ((wk.problems || {}).tasks || []).length, jobs: { done: ans.filter(a => a.reply === 'done' || a.reply === 'some').length, of: ans.length },
        missed: wk.missed || 0, mode: wk.mode });
      if (steer) prev = { lead, slow: first.slow };
      else if (value !== undefined) prev = null;
    }
    const steered = rows.filter(r => r.steer);
    return { weeks: rows, summary: { walks: rows.filter(r => r.score !== null).length, missed: rows.filter(r => r.missed).length, steers: steered.length,
      worked: rows.filter(r => r.answered === true).length, didNot: rows.filter(r => r.answered === false).length, last: rows.length ? rows[rows.length - 1].status : null } };
  }
  /* The house card, closed: one row per part, each a status and a word; `chart` names the series the open row draws. */
  function houseCard(week, current = {}) {
    const d = digest(week, current);
    const acting = week.move.kind === 'move' ? week.move.first : null;
    const row = (key, status, word, chart = null) => ({ key, status, word, chart });
    const plantWord = d.plant.length ? d.plant.map(p => `${p.crop}: ${p.word}`).join(' · ') : d.status === 'cant-tell' ? "can't tell: no recent walk" : 'not read';
    const clim = week.rows.climate;
    const climChange = d.changes.filter(c => c.module === 'climate');
    const climWord = clim && clim.status === 'ok' ? (climChange.length ? climChange.map(c => `${c.what} ${c.from === null ? '' : c.from + ' → '}${c.to} °F`).join(', ') : `night ${clim.night.target}, day ${clim.day.target} °F`) : week.mode === 'guard' ? 'frost guard' : clim && clim.status === 'clash' ? 'crops clash: no proposal' : 'no crop';
    const held = week.rows.water.find(z => z.call && z.call.why === 'too-wet');
    const proposed = week.rows.water.some(z => z.proposedZone && z.status === 'ok');
    const nextRun = week.rows.water.map(z => z.call && z.call.nextRunDays).filter(finite).sort((a, b) => a - b)[0];
    const midday = week.rows.water.find(z => z.call?.why === 'turgor');
    const waterWord = midday ? midday.call.action : held ? `too wet: held about ${held.call.nextRunDays} days` : proposed ? 'zone not set' : acting && acting.lever === 'water' ? acting.label : finite(nextRun) ? `next run in ${nextRun} days` : 'by light';
    const dial = week.tasks.find(t => t.kind === 'dial');
    const recipe = week.tasks.find(t => t.kind === 'recipe');
    const feedOn = week.rows.feed.some(f => f.status === 'ok');
    const feedWord = acting && acting.lever === 'feed' && !dial ? acting.label : dial ? `dial ${dial.from} → ${dial.to}` : recipe ? `${recipe.to} mix next` : feedOn ? 'in band' : 'follows stage';
    const probs = (week.problems || {}).tasks || [];
    const lab = week.tasks.find(t => t.kind === 'lab' || t.kind === 'lab-review');
    const root = week.rows.root || {};
    const end = week.end || {};
    const out = end.empties ? `empties ${end.empties}` : end.comingOut && end.comingOut.length ? `${end.comingOut.length} coming out by ${end.comingOut.map(c => c.out).sort().pop()}` : end.lastOut ? `out ${end.lastOut}` : 'no day out set';
    return { gardenId: week.gardenId, date: week.date, status: d.status, headline: d.headline, say: d.say, approve: d.approve, basis: d.basis, rows: [
      row('plants', d.status === 'cant-tell' ? 'cant-tell' : d.plant.some(p => p.word !== 'on track') ? 'act' : 'ok', plantWord, 'position'),
      row('climate', climChange.length && d.approve ? 'act' : week.mode === 'guard' ? 'held' : 'ok', climWord, 'climate-band'),
      row('water', held ? 'held' : proposed ? 'needs-you' : 'ok', waterWord, 'soil-account'),
      row('feed', dial || recipe || (acting && acting.lever === 'feed') ? 'needs-you' : 'ok', feedWord, 'root-ec'),
      row('problems', probs.some(t => t.urgent) ? 'act' : probs.length ? 'needs-you' : 'ok', probs.length ? probs.map(t => (PROBLEMS[t.code] || {}).label || t.code).join(', ') : 'nothing seen', 'problem-strip'),
      row('lab', lab ? 'needs-you' : 'ok', lab ? lab.text : root.ec !== null && root.ec !== undefined ? `root zone ${root.ec} mS/cm (${root.source})` : 'no reading', 'root-ec'),
      row('jobs', (week.jobs || []).length ? 'needs-you' : 'none', (week.jobs || []).length ? `${week.jobs.length} this week` : 'none', 'jobs'),
      row('dayOut', end.empties && daysBetween(week.date, end.empties) <= 9 ? 'needs-you' : 'none', out, 'house-days')
    ] };
  }
  /* What each part of the planner shows from the model on a date. eng: the engine; date; weeks: { [gardenId]: weekPlan() } for
     this week (absent houses read as not walked); walks: [{ date, gardenId, problems: [{ code, varietyId }] }] for the season;
     walkDay: 1 (Monday) by default; current: { [gardenId]: { night, day } }, the air targets Houses holds now. Out rows go on
     Tasks for heated houses and tunnels only, for the days from this walk to the next (7). */
  function sectionSignals(eng, date, { weeks = {}, walks = [], walkDay = 1, links = {}, current = {}, stepHistory = [] } = {}) {
    const route = walkRoute(eng, date, { links });
    const houses = route.stops.filter(s => s.kind === 'house');
    const map = houses.map(s => {
      const wk = weeks[s.gardenId];
      const d = wk ? digest(wk, current[s.gardenId]) : null;
      return { gardenId: s.gardenId, status: d ? d.status : 'cant-tell', word: d ? d.headline : 'No walk this week' };
    });
    const dow = asDate(date).getDay();
    const out = [];
    const stillIn = [];
    for (const p of eng.plan.plantings || []) {
      const r = eng.calc(p);
      if (!r) continue;
      const env = eng.envOf(r.b);
      if (env !== 'heated' && env !== 'tunnel') continue;
      const o = eng.removalOf(p, r);
      if (!o || o.kind === 'never-in-ground' || o.kind === 'stand' || !o.planned || o.planned === Infinity) continue;
      const planned = iso(o.planned);
      const gap = daysBetween(date, planned);
      if (!o.actual && gap >= 0 && gap <= 7) out.push({ plantingId: p.id, gardenId: r.b.gardenId, bedId: p.bedId, date: planned, follows: o.follows ? o.follows.id : null, freeUntil: iso(o.freeUntil) });
      if (!o.actual && gap < 0 && gap >= -28) stillIn.push({ plantingId: p.id, gardenId: r.b.gardenId, planned });
    }
    const needs = [];
    for (const [gid, wk] of Object.entries(weeks)) {
      for (const t of wk.tasks) if (['house-empties', 'zone-off', 'lab-review', 'nutrient'].includes(t.kind)) needs.push({ kind: t.kind, gardenId: gid, text: t.text });
    }
    const timeline = { walks: [...new Set(walks.map(w => w.date))].sort(), problems: walks.flatMap(w => (w.problems || []).map(p => ({ date: w.date, gardenId: w.gardenId, code: p.code, plantingId: p.plantingId || null }))),
      dayOut: (eng.plan.plantings || []).map(p => ({ p, o: eng.removalOf(p) })).filter(x => x.o && x.o.out && x.o.out !== Infinity).map(x => ({ plantingId: x.p.id, out: iso(x.o.out), follows: x.o.follows ? x.o.follows.id : null })) };
    const byVariety = {};
    for (const w of walks) {
      for (const pr of w.problems || []) {
        if (!pr.varietyId) continue;
        const k = `${pr.varietyId}:${pr.code}`;
        byVariety[k] = byVariety[k] || { varietyId: pr.varietyId, code: pr.code, label: (PROBLEMS[pr.code] || {}).label || pr.code, walks: 0 };
        byVariety[k].walks++;
      }
    }
    const forecast = houses.map(s => ({ gardenId: s.gardenId, empties: s.empties, lastOut: houseEnd(eng, s.gardenId, date, 400).lastOut }));
    const jobs = Object.entries(weeks).flatMap(([gid, wk]) => (wk.jobs || []).map(j => ({ gardenId: gid, id: j.id, crop: j.crop, label: j.label })));
    const jobsAt = {};
    for (const j of jobs) jobsAt[j.gardenId] = (jobsAt[j.gardenId] || 0) + 1;
    const quiet = [...new Set(walks.map(w => w.gardenId))].filter(g => { const last = walks.filter(w => w.gardenId === g).sort((a, b) => day(b.date) - day(a.date))[0]; return last && !(last.problems || []).length; });
    const budget = walkBudget(route, { history: stepHistory, jobs: jobsAt, quiet });
    return {
      date,
      map,
      tasks: { walk: dow === walkDay ? { stops: route.stops.length, houses: route.houses, fields: route.fields, minutes: budget.minutes, over: budget.over, cut: budget.cut, jobs: jobs.length } : null, out, jobs },
      looseEnds: { needsYou: needs, minute: stillIn.map(s => ({ kind: 'still-in', ...s })) },
      timeline,
      forecast,
      seeds: Object.values(byVariety).sort((a, b) => b.walks - a.walks),
      crewSheet: { jobs, out },
      houses: Object.entries(weeks).map(([gid, wk]) => ({ gardenId: gid, mode: wk.mode, targets: toHouses(wk) }))
    };
  }

  /* ---------- Crop water use per day (FAO-56) ----------
     ETc = Kc × ETo (FAO Irrigation and Drainage Paper 56). Kc by stage from Table 12 (footnote 2 for a plant trained up a
     string, trainedUp), stage lengths in days from Table 11, counted from the day the crop went into the ground. What it stands beyond them
     is mid-season, so the late-season Kc follows the planned day out (removalOf). Outdoors, etoOutdoor chooses the full FAO-56 Penman-Monteith equation (ch. 4, eq. 6) when
     temperature, humidity, wind, wind height, light, latitude, elevation and date are all present, else falls back to Hargreaves
     (eq. 52) and names what was missing. Impossible readings are refused, never clamped in silence, and covered beds (houses and
     tunnels) are refused as "not for a covered bed". etoPenmanMonteith also supports FAO-56 ch. 3 missing-data estimation
     (eqs. 48 & 50, u2 = 2 m/s, Example 20) when estimateMissing is set. */
  const KC = Object.fromEntries([
    ...Object.entries(G.crops),
    ...Object.entries(G.kcOnly || {})
  ].filter(([, entry]) => entry.water && entry.water.kc).map(([crop, entry]) => [crop, entry.water.kc.value]));
  const COVER = { transmission: 0.65 };   // START: share of outside light reaching the crop under the houses' film
  const FT_TO_M = 0.3048;
  const MPH_TO_MS = 0.44704;
  const WM2_TO_MJ = 0.0864;
  const MOL_PER_MJ = 2.06;
  const MM_PER_IN = 25.4;
  const STEFAN_BOLTZMANN = 4.903e-9;
  const TEMP_LIMIT_F = [-130, 140];
  const ELEV_LIMIT_FT = [-1500, 20000];
  const WIND_LIMIT_MPH = [0, 250];
  const WIND_HEIGHT_LIMIT_FT = [1, 330];
  const LAT_LIMIT_DEG = 66;
  const EA_MAX_KPA = 5.89;
  const G_LIMIT_MJ = [-20, 20];
  const COVERED_WORDS = ['heated', 'tunnel', 'greenhouse', 'house'];
  const fToC = f => (f - 32) * 5 / 9;
  const satVapourKpa = tempC => 0.6108 * Math.exp(17.27 * tempC / (tempC + 237.3));
  const slopeVapourKpa = tempC => 4098 * satVapourKpa(tempC) / Math.pow(tempC + 237.3, 2);
  const atmPressureKpa = elevM => 101.3 * Math.pow((293 - 0.0065 * elevM) / 293, 5.26);
  const windAt2m = (uzMs, heightM) => (Math.abs(heightM - 2) < 1e-6 ? uzMs : uzMs * 4.87 / Math.log(67.8 * heightM - 5.42));
  const isValidCalendarDate = raw => typeof raw === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw) && E.validDate(E.s2d(raw));
  const hasValue = v => v !== undefined && v !== null;
  /* The crop coefficient on a day, by the one rule for how grown a crop is (bedCropStage). */
  function kcOn(crop, planted, out, date, trained) {
    if (!KC[crop] || !planted) return null;
    return round(bedCropStage(crop, daysBetween(planted, date), planted, out, null, trained).kc, 3);
  }
  /* Solar geometry for a latitude and calendar date (FAO-56 eqs. 21-25, 34). */
  function solarGeometry(latDeg, date) {
    const d = asDate(date);
    const J = E.dayDiff(d, new Date(d.getFullYear(), 0, 1)) + 1;
    const phi = latDeg * Math.PI / 180;
    const dr = 1 + 0.033 * Math.cos(2 * Math.PI * J / 365);
    const dec = 0.409 * Math.sin(2 * Math.PI * J / 365 - 1.39);
    const ws = Math.acos(clamp(-Math.tan(phi) * Math.tan(dec), -1, 1));
    const ra = 24 * 60 / Math.PI * 0.0820 * dr * (ws * Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.sin(ws));
    const daylightHours = 24 / Math.PI * ws;
    return { J, phi, dr, dec, ws, ra, daylightHours };
  }
  /* Extraterrestrial radiation, MJ m-2 day-1 (FAO-56 eqs. 21-25). */
  function extraterrestrial(latDeg, date) {
    return solarGeometry(latDeg, date).ra;
  }
  /* Whether the target bed or garden sits under a house or tunnel cover. */
  function isCoveredPlace(input, opts) {
    const src = opts && typeof opts === 'object' ? opts : {};
    if ((input && input.covered === true) || src.covered === true) {
      return true;
    }
    if ((input && input.cover) || src.cover) {
      return true;
    }
    const rawEnv = src.env !== undefined ? src.env : (input && input.env);
    if (typeof rawEnv === 'string' && COVERED_WORDS.includes(rawEnv.trim().toLowerCase())) {
      return true;
    }
    const garden = src.garden || (input && input.garden);
    if (garden && typeof garden.type === 'string' && COVERED_WORDS.includes(garden.type.trim().toLowerCase())) {
      return true;
    }
    const directBed = src.bed || (input && input.bed);
    if (directBed && typeof directBed.env === 'string' && COVERED_WORDS.includes(directBed.env.trim().toLowerCase())) {
      return true;
    }
    const eng = src.eng || src.engine || (input && (input.eng || input.engine));
    if (eng) {
      const bed = directBed || (src.bedId ? eng.bedOf(src.bedId) : (input && input.bedId ? eng.bedOf(input.bedId) : null));
      if (bed && COVERED.includes(eng.envOf(bed))) {
        return true;
      }
      const gardenId = src.gardenId || (input && input.gardenId);
      if (gardenId && COVERED.includes(gardenEnv(eng, gardenId))) {
        return true;
      }
    }
    return false;
  }
  /* Validate every provided weather reading in US units (refuse impossible readings, never clamp in silence)
     and list any missing reading needed for FAO-56 Penman-Monteith. */
  function readOutdoorWeather(input) {
    if (!input || typeof input !== 'object' || Array.isArray(input)) {
      return {
        invalid: [{ field: 'input', value: input, reason: 'weather readings must be an object' }],
        missing: []
      };
    }
    const invalid = [];
    const missing = [];
    const addInvalid = (field, value, reason) => {
      invalid.push({ field, value, reason });
    };
    const checkNum = (field, min, max, label, inclusiveMin = true) => {
      if (!hasValue(input[field])) {
        return null;
      }
      const v = input[field];
      if (!finite(v)) {
        addInvalid(field, v, `${label} must be a finite number`);
        return undefined;
      }
      if ((inclusiveMin ? v < min : v <= min) || v > max) {
        addInvalid(field, v, `${label} ${v} is outside ${min} to ${max}`);
        return undefined;
      }
      return v;
    };
    let date = null;
    if (!hasValue(input.date)) {
      missing.push('date');
    } else if (!isValidCalendarDate(input.date)) {
      addInvalid('date', input.date, 'date must be a real YYYY-MM-DD calendar day');
    } else {
      date = input.date;
    }
    const lat = checkNum('lat', -LAT_LIMIT_DEG, LAT_LIMIT_DEG, 'latitude');
    if (lat === null) {
      missing.push('lat');
    }
    const elevationFt = checkNum('elevationFt', ELEV_LIMIT_FT[0], ELEV_LIMIT_FT[1], 'elevation (ft)');
    if (elevationFt === null) {
      missing.push('elevation');
    }
    const tmaxF = checkNum('tmaxF', TEMP_LIMIT_F[0], TEMP_LIMIT_F[1], 'high temperature (°F)');
    if (tmaxF === null) {
      missing.push('tmaxF');
    }
    const tminF = checkNum('tminF', TEMP_LIMIT_F[0], TEMP_LIMIT_F[1], 'low temperature (°F)');
    if (tminF === null) {
      missing.push('tminF');
    }
    const validTempPair = finite(tmaxF) && finite(tminF) && tmaxF >= tminF;
    if (finite(tmaxF) && finite(tminF) && tmaxF < tminF) {
      addInvalid('tmaxF', tmaxF, 'high temperature cannot be below low temperature');
    }
    const prevMonthMeanF = checkNum('prevMonthMeanF', TEMP_LIMIT_F[0], TEMP_LIMIT_F[1], 'previous month mean temperature (°F)');
    const soilHeatFluxMj = checkNum('soilHeatFluxMj', G_LIMIT_MJ[0], G_LIMIT_MJ[1], 'soil heat flux (MJ/m²/day)');
    if (hasValue(input.coastal) && typeof input.coastal !== 'boolean') {
      addInvalid('coastal', input.coastal, 'coastal flag must be true or false');
    }
    const solar = date && finite(lat) ? solarGeometry(lat, date) : null;
    const tmaxC = validTempPair ? fToC(tmaxF) : null;
    const tminC = validTempPair ? fToC(tminF) : null;
    const eTmax = validTempPair ? satVapourKpa(tmaxC) : null;
    const eTmin = validTempPair ? satVapourKpa(tminC) : null;
    const es = validTempPair ? (eTmax + eTmin) / 2 : null;
    const rhMax = checkNum('rhMax', 0, 100, 'maximum relative humidity (%)', false);
    const rhMin = checkNum('rhMin', 0, 100, 'minimum relative humidity (%)', false);
    if (finite(rhMax) && finite(rhMin) && rhMax < rhMin) {
      addInvalid('rhMax', rhMax, 'maximum relative humidity cannot be below minimum relative humidity');
    }
    const dewPointF = checkNum('dewPointF', TEMP_LIMIT_F[0], TEMP_LIMIT_F[1], 'dew point (°F)');
    if (finite(dewPointF)) {
      const eaFromDew = satVapourKpa(fToC(dewPointF));
      if (finite(tmaxF) && dewPointF > tmaxF) {
        addInvalid('dewPointF', dewPointF, 'dew point cannot exceed daily high temperature');
      } else if (finite(es) && eaFromDew > es) {
        addInvalid('dewPointF', dewPointF, 'dew point gives actual vapour pressure above saturation vapour pressure');
      } else if (eaFromDew > EA_MAX_KPA) {
        addInvalid('dewPointF', dewPointF, 'dew point gives actual vapour pressure above physical limit');
      }
    }
    const eaKpa = checkNum('eaKpa', 0, EA_MAX_KPA, 'actual vapour pressure (kPa)', false);
    if (finite(eaKpa) && finite(es) && eaKpa > es) {
      addInvalid('eaKpa', eaKpa, 'actual vapour pressure cannot exceed saturation vapour pressure');
    }
    if (finite(rhMax) && finite(rhMin) && rhMax >= rhMin && validTempPair) {
      const eaFromRh = (eTmin * rhMax / 100 + eTmax * rhMin / 100) / 2;
      if (eaFromRh > EA_MAX_KPA) {
        addInvalid('rhMax', rhMax, 'relative humidity and temperatures give actual vapour pressure above physical limit');
      }
    }
    const hasCompleteHumidity = finite(eaKpa) || finite(dewPointF) || (finite(rhMax) && finite(rhMin));
    const hasHumidityInvalid = eaKpa === undefined || dewPointF === undefined || rhMax === undefined || rhMin === undefined;
    if (!hasCompleteHumidity && !hasHumidityInvalid) {
      if (finite(rhMax) && rhMin === null) {
        missing.push('rhMin');
      } else if (finite(rhMin) && rhMax === null) {
        missing.push('rhMax');
      } else {
        missing.push('humidity');
      }
    }
    const windMph = checkNum('windMph', WIND_LIMIT_MPH[0], WIND_LIMIT_MPH[1], 'wind speed (mph)');
    const windHeightFt = checkNum('windHeightFt', WIND_HEIGHT_LIMIT_FT[0], WIND_HEIGHT_LIMIT_FT[1], 'wind measurement height (ft)');
    if (windMph === null) {
      missing.push('wind');
    } else if (finite(windMph) && windHeightFt === null) {
      missing.push('windHeight');
    }
    const solarWm2 = checkNum('solarWm2', 0, 1500, 'solar irradiance (W/m²)');
    const solarMj = checkNum('solarMj', 0, 60, 'solar radiation (MJ/m²/day)');
    const lightMol = checkNum('lightMol', 0, 125, 'daily light integral (mol/m²/day)');
    const sunHours = checkNum('sunHours', 0, 24, 'sunshine hours');
    if (solar) {
      if (finite(solarWm2) && solarWm2 * WM2_TO_MJ > solar.ra) {
        addInvalid('solarWm2', solarWm2, 'solar radiation exceeds extraterrestrial radiation for this date and latitude');
      }
      if (finite(solarMj) && solarMj > solar.ra) {
        addInvalid('solarMj', solarMj, 'solar radiation exceeds extraterrestrial radiation for this date and latitude');
      }
      if (finite(lightMol) && lightMol / MOL_PER_MJ > solar.ra) {
        addInvalid('lightMol', lightMol, 'daily light integral exceeds extraterrestrial radiation for this date and latitude');
      }
      if (finite(sunHours) && sunHours > solar.daylightHours) {
        addInvalid('sunHours', sunHours, 'sunshine hours exceed daylight hours for this date and latitude');
      }
    }
    const hasCompleteLight = finite(solarWm2) || finite(solarMj) || finite(lightMol) || finite(sunHours);
    const hasLightInvalid = solarWm2 === undefined || solarMj === undefined || lightMol === undefined || sunHours === undefined;
    if (!hasCompleteLight && !hasLightInvalid) {
      missing.push('light');
    }
    return {
      invalid,
      missing,
      date,
      lat,
      elevationFt,
      tmaxF,
      tminF,
      tmaxC,
      tminC,
      eTmax,
      eTmin,
      es,
      rhMax,
      rhMin,
      dewPointF,
      eaKpa,
      windMph,
      windHeightFt,
      solarWm2,
      solarMj,
      lightMol,
      sunHours,
      prevMonthMeanF,
      soilHeatFluxMj,
      coastal: input.coastal === true,
      solar
    };
  }
  /* Daily FAO-56 Penman-Monteith reference evapotranspiration (ch. 4, eq. 6), US units in, SI inside.
     Set opts.estimateMissing = true to apply FAO-56 ch. 3 missing-data estimates (eq. 48, eq. 50, u2 = 2 m/s; Example 20). */
  function etoPenmanMonteith(input, opts = {}) {
    if (isCoveredPlace(input, opts)) {
      return {
        ok: false,
        status: 'covered',
        method: null,
        etoMm: null,
        etoIn: null,
        missing: [],
        reason: 'not for a covered bed'
      };
    }
    const parsed = readOutdoorWeather(input);
    if (parsed.invalid.length) {
      return {
        ok: false,
        status: 'invalid',
        method: null,
        etoMm: null,
        etoIn: null,
        missing: parsed.missing,
        invalid: parsed.invalid,
        reason: parsed.invalid.map(x => x.reason).join('; ')
      };
    }
    const estimate = Boolean(opts && opts.estimateMissing);
    const coreMissing = parsed.missing.filter(k => ['date', 'lat', 'elevation', 'tmaxF', 'tminF'].includes(k));
    if ((!estimate && parsed.missing.length) || coreMissing.length) {
      return {
        ok: false,
        status: 'missing',
        method: null,
        etoMm: null,
        etoIn: null,
        missing: parsed.missing,
        reason: `missing ${parsed.missing.join(', ')}`
      };
    }
    const estimated = [];
    const tmeanC = (parsed.tmaxC + parsed.tminC) / 2;
    const elevM = parsed.elevationFt * FT_TO_M;
    const pKpa = atmPressureKpa(elevM);
    const gamma = 0.665e-3 * pKpa;
    const delta = slopeVapourKpa(tmeanC);
    let ea;
    let humiditySource;
    if (finite(parsed.eaKpa)) {
      ea = parsed.eaKpa;
      humiditySource = 'ea';
    } else if (finite(parsed.dewPointF)) {
      ea = satVapourKpa(fToC(parsed.dewPointF));
      humiditySource = 'dewPoint';
    } else if (finite(parsed.rhMax) && finite(parsed.rhMin)) {
      ea = (parsed.eTmin * parsed.rhMax / 100 + parsed.eTmax * parsed.rhMin / 100) / 2;
      humiditySource = 'rh';
    } else {
      ea = parsed.eTmin;
      humiditySource = 'estimated-tmin';
      estimated.push('humidity');
    }
    if (ea > EA_MAX_KPA) {
      const reason = 'actual vapour pressure exceeds physical limit for FAO-56 longwave radiation';
      return {
        ok: false,
        status: 'invalid',
        method: null,
        etoMm: null,
        etoIn: null,
        missing: parsed.missing,
        invalid: [{ field: 'humidity', value: round(ea, 3), reason }],
        reason
      };
    }
    const vpd = parsed.es - ea;
    let u2;
    let windSource;
    if (finite(parsed.windMph) && finite(parsed.windHeightFt)) {
      u2 = windAt2m(parsed.windMph * MPH_TO_MS, parsed.windHeightFt * FT_TO_M);
      windSource = 'measured';
    } else {
      u2 = 2;
      windSource = 'estimated-2ms';
      estimated.push('wind');
    }
    const { J, ra, daylightHours } = parsed.solar;
    const rso = (0.75 + 2e-5 * elevM) * ra;
    let rs;
    let lightSource;
    if (finite(parsed.solarWm2)) {
      rs = parsed.solarWm2 * WM2_TO_MJ;
      lightSource = 'solarWm2';
    } else if (finite(parsed.solarMj)) {
      rs = parsed.solarMj;
      lightSource = 'solarMj';
    } else if (finite(parsed.lightMol)) {
      rs = parsed.lightMol / MOL_PER_MJ;
      lightSource = 'lightMol';
    } else if (finite(parsed.sunHours)) {
      rs = (0.25 + 0.50 * (parsed.sunHours / daylightHours)) * ra;
      lightSource = 'sunHours';
    } else {
      const kRs = parsed.coastal ? 0.19 : 0.16;
      rs = Math.min(rso, kRs * Math.sqrt(parsed.tmaxC - parsed.tminC) * ra);
      lightSource = 'estimated-temp';
      estimated.push('light');
    }
    const rns = 0.77 * rs;
    const rsRatio = Math.min(1, rs / rso);
    const sigmaTmax4 = STEFAN_BOLTZMANN * Math.pow(parsed.tmaxC + 273.16, 4);
    const sigmaTmin4 = STEFAN_BOLTZMANN * Math.pow(parsed.tminC + 273.16, 4);
    const cloudTerm = Math.max(0, 1.35 * rsRatio - 0.35);
    const rnl = ((sigmaTmax4 + sigmaTmin4) / 2) * (0.34 - 0.14 * Math.sqrt(ea)) * cloudTerm;
    const rn = rns - rnl;
    let g = 0;
    if (finite(parsed.soilHeatFluxMj)) {
      g = parsed.soilHeatFluxMj;
    } else if (finite(parsed.prevMonthMeanF)) {
      g = 0.14 * (tmeanC - fToC(parsed.prevMonthMeanF));
    }
    const windFactor = 1 + 0.34 * u2;
    const denom = delta + gamma * windFactor;
    const radWeight = delta / denom;
    const aeroWeight = gamma / denom;
    const radTerm = 0.408 * (rn - g) * radWeight;
    const aeroTerm = (900 / (tmeanC + 273)) * u2 * vpd * aeroWeight;
    const rawEto = Math.max(0, radTerm + aeroTerm);
    const etoMm = round(rawEto, 2);
    const etoIn = round(rawEto / MM_PER_IN, 3);
    return {
      ok: true,
      status: 'ok',
      method: estimated.length ? 'penman-monteith-estimated' : 'penman-monteith',
      etoMm,
      etoIn,
      missing: parsed.missing,
      estimated,
      sources: { humidity: humiditySource, wind: windSource, light: lightSource },
      steps: {
        J,
        tmaxC: round(parsed.tmaxC, 2),
        tminC: round(parsed.tminC, 2),
        tmeanC: round(tmeanC, 2),
        elevM: round(elevM, 2),
        pKpa: round(pKpa, 2),
        gamma: round(gamma, 4),
        delta: round(delta, 4),
        eTmaxKpa: round(parsed.eTmax, 3),
        eTminKpa: round(parsed.eTmin, 3),
        esKpa: round(parsed.es, 3),
        eaKpa: round(ea, 3),
        vpdKpa: round(vpd, 3),
        u2Ms: round(u2, 3),
        raMj: round(ra, 2),
        daylightHours: round(daylightHours, 2),
        rsMj: round(rs, 2),
        rsoMj: round(rso, 2),
        rsRatio: round(rsRatio, 3),
        rnsMj: round(rns, 2),
        sigmaTmax4: round(sigmaTmax4, 2),
        sigmaTmin4: round(sigmaTmin4, 2),
        rnlMj: round(rnl, 2),
        rnMj: round(rn, 2),
        gMj: round(g, 2),
        radWeight: round(radWeight, 3),
        aeroWeight: round(aeroWeight, 3),
        radTermMm: round(radTerm, 2),
        aeroTermMm: round(aeroTerm, 2)
      }
    };
  }
  /* A day's reference ET, mm, from temperatures in °F. */
  function etoHargreaves({ date, tmaxF, tminF, lat = 41.6, cover = null }) {
    if (!finite(tmaxF) || !finite(tminF) || tmaxF < tminF) return null;
    const tx = fToC(tmaxF);
    const tn = fToC(tminF);
    const ra = 0.408 * extraterrestrial(lat, date) * (cover ? (finite(cover.transmission) ? cover.transmission : COVER.transmission) : 1);
    return round(Math.max(0, 0.0023 * ((tx + tn) / 2 + 17.8) * Math.sqrt(tx - tn) * ra), 2);
  }
  /* One chooser for outdoor reference ET: full FAO-56 Penman-Monteith when all readings are present, else Hargreaves
     saying which way was used and which readings were missing. Refuses covered beds and impossible readings. */
  function etoOutdoor(input, opts = {}) {
    if (isCoveredPlace(input, opts)) {
      return {
        ok: false,
        status: 'covered',
        method: null,
        etoMm: null,
        etoIn: null,
        missing: [],
        reason: 'not for a covered bed'
      };
    }
    const parsed = readOutdoorWeather(input);
    if (parsed.invalid.length) {
      return {
        ok: false,
        status: 'invalid',
        method: null,
        etoMm: null,
        etoIn: null,
        missing: parsed.missing,
        invalid: parsed.invalid,
        reason: parsed.invalid.map(x => x.reason).join('; ')
      };
    }
    if (!parsed.missing.length) {
      return etoPenmanMonteith(input, opts);
    }
    const hargreavesMissing = parsed.missing.filter(k => ['date', 'lat', 'tmaxF', 'tminF'].includes(k));
    if (hargreavesMissing.length) {
      return {
        ok: false,
        status: 'missing',
        method: null,
        etoMm: null,
        etoIn: null,
        missing: parsed.missing,
        reason: `missing ${parsed.missing.join(', ')}`
      };
    }
    const etoMm = etoHargreaves({ date: parsed.date, tmaxF: parsed.tmaxF, tminF: parsed.tminF, lat: parsed.lat });
    const etoIn = round(etoMm / MM_PER_IN, 3);
    const tmeanC = (parsed.tmaxC + parsed.tminC) / 2;
    return {
      ok: true,
      status: 'ok',
      method: 'hargreaves',
      etoMm,
      etoIn,
      missing: parsed.missing,
      steps: {
        J: parsed.solar.J,
        tmaxC: round(parsed.tmaxC, 2),
        tminC: round(parsed.tminC, 2),
        tmeanC: round(tmeanC, 2),
        raMj: round(parsed.solar.ra, 2),
        raMm: round(0.408 * parsed.solar.ra, 2)
      }
    };
  }
  /* One zone's water use for a day, inches, from the crops standing in it (weighted by the ground each holds). */
  function etcDay(eng, zoneBeds, date, weather, { lat = 41.6, covered = true } = {}) {
    const sky = etoHargreaves({ date, ...weather, lat, cover: covered ? COVER : null });
    if (sky === null) return null;
    const eto = covered ? sky * (1 - gardenCut(eng, zoneBeds.map(id => eng.bedOf(id)).find(Boolean)?.gardenId, date)) : sky;
    const pairs = [];
    for (const o of occupants(eng, zoneBeds, date)) {
      const kc = kcOn(o.crop, addDays(date, -o.ageDays), o.out, date, o.trained);
      if (kc !== null) pairs.push({ v: kc, w: o.weight });
    }
    const kc = weightedMean(pairs);
    return kc === null ? null : { date, etoMm: eto, kc: round(kc, 2), etcIn: round(kc * eto / 25.4, 3) };
  }

  /* ---------- Houses (the climate module) ----------
     Houses gets air targets, never set points: it turns them into set points with its own offsets, asks a quick approval and
     makes the change (the contract is #480's). freezeGuard is Houses' own rule as an early check (every heat
     stage in AUTO on at 34 °F or warmer in Houses A and B, 50 °F in the Glass GH, one stage at least in AUTO); Houses' stands. */
  const HOUSES = { heatOnFloor: { a: 34, b: 34, glass: 50 } };
  /* The week's air targets (°F): night and day by the week's light, the light step's range, the week's move where it is the
     climate's (with its days, where it is not the week), the crops' floor and ceiling. Nothing without a climate proposal. */
  function toHouses(week) {
    const c = week && week.rows && week.rows.climate;
    if (!c || c.status !== 'ok') {
      return null;
    }
    const limits = { floor: c.floor, ceiling: c.ceiling };
    if (finite(c.dayFloor)) {
      limits.dayFloor = c.dayFloor;
    }
    const out = {
      gardenId: week.gardenId,
      from: week.date,
      to: addDays(week.date, 6),
      night: c.night.target,
      day: c.day.target,
      range: week.envelope,
      move: c.step ? { ...c.step, days: week.move.first.lands.days || null } : null,
      limits,
      canSend: !!c.canSend,
      blockedBy: c.blockedBy || []
    };
    if (c.dayHeat) {
      out.dayHeat = c.dayHeat.target;
    }
    return out;
  }
  /* The freeze guard on a set of set points (optional current holds the full existing programme for partial edits).
     heat: the house's heat stages as Houses reads them, [{ mode, offset }]. */
  function freezeGuard(houseId, set, heat, current) {
    const floor = HOUSES.heatOnFloor[houseId];
    if (!finite(floor)) {
      return `No freeze floor known for house ${houseId}.`;
    }
    const auto = (Array.isArray(heat) ? heat : []).filter(h => h && h.mode === 'AUTO');
    if (!auto.length) {
      return 'No heat stage in AUTO: Houses refuses that.';
    }
    if (auto.some(h => !finite(h.offset))) {
      return 'Effective heat start is unknown: every AUTO heat stage needs a finite offset.';
    }
    if (!set || typeof set !== 'object') {
      return 'Effective minimum set point is unknown: complete settings are required.';
    }
    const hasCurrent = !!current && typeof current === 'object';
    const readStage = (obj, k) => {
      if (Object.prototype.hasOwnProperty.call(obj, k + 'sp1')) {
        return { present: true, value: obj[k + 'sp1'] };
      }
      if (Object.prototype.hasOwnProperty.call(obj, k + 'sp')) {
        return { present: true, value: obj[k + 'sp'] };
      }
      return { present: false, value: undefined };
    };
    const points = [];
    for (const k of ['dif', 'day', 'nit']) {
      const s = readStage(set, k);
      if (s.present) {
        if (!finite(s.value)) {
          return 'Effective minimum set point is unknown: every set point must be finite.';
        }
        points.push(s.value);
      } else if (hasCurrent) {
        const c = readStage(current, k);
        if (!c.present || !finite(c.value)) {
          return 'Effective minimum set point is unknown: complete effective settings are required.';
        }
        points.push(c.value);
      }
    }
    if (!points.length) {
      return 'Effective minimum set point is unknown: no finite set points supplied.';
    }
    const lowest = Math.min(...points) - Math.max(...auto.map(h => h.offset));
    if (lowest < floor) {
      return `Heat would come on at ${lowest} °F, under the ${floor} °F freeze floor.`;
    }
    return null;
  }

  /* ---------- The walk's time ----------
     A walk over the target (20 min) gets skipped, so the walk is budgeted: each step's minutes come from the grower's own recorded walks
     once there are three of a step, else a starting value. Over the target, the steps that change the fewest decisions are put
     on alternate weeks, in this order: flower clusters on peppers and cucumbers, then the look at a stop where nothing was seen
     last walk. Plants and soil are never cut. */
  const STEP_MIN = { plants: 1.5, soil: 1, look: 1, leaks: 1, turgor: 0.5, jobs: 0.5, tasks: 0, feed: 1, pace: 0.5, walkBetween: 1 };   // START
  function walkBudget(route, { history = [], target = 20, jobs = {}, quiet = [] } = {}) {
    const own = k => {
      const m = median(history.filter(h => h.step === k).map(h => h.seconds / 60));
      return history.filter(h => h.step === k).length >= 3 && m !== null ? m : STEP_MIN[k];
    };
    const stops = route.stops.map(s => {
      const parts = [];
      for (const k of s.steps) {
        if (k === 'plants') for (const pl of s.plants) {
          parts.push({ step: 'plants', crop: pl.crop, min: own('plants') });
          parts.push({ step: 'pace', crop: pl.crop, min: own('pace') });
        } else if (k === 'jobs') parts.push({ step: 'jobs', min: own('jobs') * (jobs[s.gardenId] || 0) });
        else if (k === 'turgor' || k === 'leaks') parts.push({ step: k, min: own(k) * s[k].length });
        else parts.push({ step: k, min: own(k) });
      }
      return { gardenId: s.gardenId, name: s.name, parts };
    });
    const sum = () => stops.reduce((a, s) => a + s.parts.reduce((b, p) => b + (p.cut ? 0 : p.min), 0), 0) + Math.max(0, stops.length - 1) * own('walkBetween');
    const cut = [];
    const tryCut = test => {
      for (const s of stops) for (const p of s.parts) {
        if (sum() <= target) return;
        if (!p.cut && test(s, p)) { p.cut = true; cut.push({ gardenId: s.gardenId, step: p.step, crop: p.crop || null, saves: round(p.min, 1) }); }
      }
    };
    tryCut((s, p) => p.step === 'pace' && (p.crop === 'pepper' || p.crop === 'cucumber'));
    tryCut((s, p) => p.step === 'look' && quiet.includes(s.gardenId));
    const minutes = Math.round(sum());
    return { minutes, target, over: minutes > target, cut, stops: stops.map(s => ({ gardenId: s.gardenId, name: s.name, minutes: Math.round(s.parts.reduce((a, p) => a + (p.cut ? 0 : p.min), 0)) })) };
  }

  // A house's heater gas rate, from js/housesdata.js with what the plan has of the heater over it (saved: plan.lrfNext.houses). Read when
  // needed: farmcore loads before both files in the browser, and tests load farmcore without them. dollarsPerTherm is null where the fuel's price is not known.
  function houseGas(house, saved) {
    const list = Array.isArray(root.LRFHousesData) ? root.LRFHousesData : (node ? require('./housesdata.js') : []);
    const start = list.find(r => r.id === house);
    const g = (start && saved?.[house] ? (root.LRFHouseControls || require('./housecontrols.js')).record(start, saved[house]) : start)?.gas;
    return g && finite(g.thermsPerHour) && g.thermsPerHour > 0 ? g : null;
  }
  const priced = g => (g && finite(g.dollarsPerTherm) && g.dollarsPerTherm > 0 ? g : null);

  /* #1133. The backup heater of a house hangs on a thermostat the controller does not see, so its gas is only ever an estimate.
     The greenhouse service keeps, for each day, every fast climb with no Heat 1 call (backup-day-v1) and what the night's heat
     loss leaves for it; which climbs were the backup, and what may be said, is decided here from the thermostat's setting.
     ratio: climb time to burner time, fitted on Heat 1. over: a firing starts no more than this far above the setting. swing:
     the house averages this far above the setting while the backup holds it (it cycles about 40 to 51 °F). close: the two ways
     of counting agree within 25%. openH: night hours with a vent or louver open. farF: well over outside. askN: night climbs
     before the setting is asked about. lostH: night hours unread that are still only a few lost samples. */
  const BACKUP = { ratio: 0.79, over: 4, swing: 5.5, close: 1.25, openH: 0.5, farF: 15, heatH: 0.25, lostH: 0.2, askN: 10 };
  /* The thermostat's setting in force on a day. gear: the house's saved backup, whose `was` keeps each earlier setting with the
     day it was changed: [{ to: 'YYYY-MM-DD', atF }], in force before that day. Null where no thermostat stands. */
  function backupSetting(gear, date) {
    if (!gear || gear.by !== 'own' || !finite(gear.atF)) return null;
    const before = (Array.isArray(gear.was) ? gear.was : []).filter(w => w && finite(w.atF) && date < w.to).sort((a, b) => (a.to < b.to ? -1 : 1))[0];
    return before ? before.atF : gear.atF;
  }
  /* Burner hours as therms and dollars, by the heater's own size and the price of its fuel; dollars are null where no price is known. */
  function backupRate(gear, gas) {
    const therms = finite(gear?.btu) && gear.btu > 0 ? gear.btu / 100000 : null;
    if (therms === null) return null;
    return { therms, dollars: (!gear.fuel || gear.fuel === 'natural-gas') && priced(gas) ? therms * gas.dollarsPerTherm : null };
  }
  /* One day of one house. rec: the service's record. setting: the thermostat's that day. out: the night's outside mean where the
     record has none. { kind: 'about', hours, lit } | { kind: 'range', low, high, lit } | { kind: 'none' } | { kind: 'cant', unread?, gaps? };
     null when there is nothing to go by. */
  /* The hours of 8 pm to 5 am that a farm day holds: 8 the night the clocks go forward (second Sunday of March), 10 the night
     they go back (first Sunday of November). */
  function nightHoursOf(date) {
    const [y, m, d] = date.split('-').map(Number), first = 1 + (7 - new Date(Date.UTC(y, m - 1, 1)).getUTCDay()) % 7;
    return m === 3 && d === first + 7 ? 8 : m === 11 && d === first ? 10 : 9;
  }
  /* finished: the record's date where that day is over. A record built while its day was under way counts its night only up to
     the last reading; what came after is unread. */
  function backupDay(rec, setting, out = null, finished = null) {
    if (!rec || !finite(setting) || !Array.isArray(rec.fires) || !finite(rec.nightH)) return null;
    const near = f => f[1] <= setting + BACKUP.over, hoursOf = list => list.reduce((a, f) => a + f[2], 0) * BACKUP.ratio / 60;
    const lit = rec.fires.filter(near), ran = hoursOf(lit);
    // climbs the service could not count because Heat 1 was not read: they may have been the backup, or Heat 1 itself
    const unsure = (Array.isArray(rec.unsure) ? rec.unsure : []).filter(near), more = hoursOf(unsure);
    const blind = unsure.length > 0 || (rec.h1UnreadH || 0) >= BACKUP.heatH;
    const nightH = finished ? Math.max(rec.nightH, nightHoursOf(finished)) : rec.nightH, unread = (rec.uncountedH || 0) + (nightH - rec.nightH);
    const outF = finite(rec.outNightF) ? rec.outNightF : out, per = rec.lossPerF, read = Math.max(0, nightH - unread);
    const above = finite(outF) && finite(rec.nightF) ? rec.nightF - outF : null;
    // hours with no readings are filled from the setting and the night outside, into both ways of counting, where the hours that
    // were read show the backup holding the house (a climb that may have been its own, or a low within its reach) or none were
    const holding = !read || lit.length > 0 || unsure.length > 0 || (finite(rec.nightLowF) && rec.nightLowF <= setting + BACKUP.over);
    const known = finite(outF) && finite(per), fill = known && holding ? per * Math.max(0, setting + BACKUP.swing - outF) * unread : 0;
    const loss = known && (above !== null || !read) ? Math.max(0, per * (above || 0) * read - (rec.h1NightH || 0)) + fill : null;
    // nothing lit, and the house never came down to where it would have
    const idle = !lit.length && !fill && finite(rec.nightLowF) && rec.nightLowF > setting + BACKUP.over;
    const far = above !== null && above >= BACKUP.farF;
    // (the firings are of the hours read, so they are held to the loss of those hours alone)
    const steady = far && read > 0 && (rec.h1NightH || 0) < BACKUP.heatH && loss !== null && ran < (loss - fill) / 4;
    const open = rec.openNightH >= BACKUP.openH && !(idle && above !== null && !far);
    if (steady || open) return blind && !open ? { kind: 'cant', unread: true } : { kind: 'cant' };
    const fire = ran + fill;
    /* Hours unread that could hold gas: never "none" and never one figure. Both ends, from what the hours read show to that and
       the whole of the unread ones. The one night they hold none: Heat 1 was carrying a house the backup stayed out of, and the
       hole lies inside the night (it speaks for nothing after the last reading of a day). */
    // (only an outside for the whole night can size them: a mean of the hours that were read says nothing of the others)
    const could = known && finite(rec.outNightF) ? per * Math.max(0, setting + BACKUP.swing - outF) * unread : null;
    const after = nightH - rec.nightH;
    if (unread > BACKUP.lostH && could !== 0 && (holding || (rec.h1NightH || 0) < BACKUP.heatH || after > BACKUP.lostH)) {
      if (could === null) return { kind: 'cant', gaps: true };
      const seen = loss === null ? 0 : loss - fill;
      const low = !holding ? 0 : read ? Math.min(ran, seen) : ran, high = (holding ? Math.max(ran + more, seen) : 0) + could;
      return { kind: 'range', low, high, lit: lit.length };
    }
    if (!lit.length && !unsure.length && !fill && (idle || (loss !== null && loss < BACKUP.heatH) || (loss === null && !blind && read > 0))) return { kind: 'none' };
    // with Heat 1 unread the count is only the least the backup can have run: without a heat loss to set over it, it is not a figure
    if (loss === null) return blind ? { kind: 'cant', unread: true } : lit.length || fill ? { kind: 'about', hours: fire, lit: lit.length, unchecked: true } : null;
    const low = Math.min(fire, loss), high = Math.max(fire + more, loss);
    if (high <= 0) return { kind: 'none' };
    return high <= low * BACKUP.close ? { kind: 'about', hours: fire, lit: lit.length } : { kind: 'range', low, high, lit: lit.length };
  }
  /* Tonight, before it has happened: the heat loss of 9 night hours at the setting against the night forecast. */
  function backupTonight(setting, outF, per) {
    return finite(setting) && finite(outF) && finite(per) ? per * Math.max(0, setting + BACKUP.swing - outF) * 9 : null;
  }
  /* The temperature the backup is lighting near, when most of the nights' climbs start far from the setting; null otherwise.
     days: [{ rec, setting }] of the last week. */
  function backupLighting(days) {
    const starts = [];
    let far = 0;
    for (const { rec, setting } of days) {
      for (const [min, startF] of (finite(setting) && rec?.fires) || []) {
        if (min >= 5 * 60 && min < 20 * 60) continue;
        starts.push(startF);
        if (Math.abs(startF - setting) > BACKUP.over) far++;
      }
    }
    return starts.length >= BACKUP.askN && far > starts.length / 2 ? Math.round(median(starts)) : null;
  }

  // #826. Keep the chart, its scale and the figure together. A missing
  // channel is an unknown. Only the existing weekly walk can choose a move.
  function climateReadings({ house, window, rows, profiles = [], models = {}, tomato = false, basis, asOf, houses }) {
    if (!['a', 'b', 'glass'].includes(house) || !['past', 'now', 'forecast'].includes(window) ||
        !Array.isArray(rows) || !basis?.trim()) throw Error('Give a house, window, days and source.');
    const live = window === 'now', future = window === 'forecast';
    const data = rows.filter(d => d.house === house).sort((a, b) => a.date.localeCompare(b.date));
    if (data.some((d, i) => !/^\d{4}-\d\d-\d\d$/.test(d.date) || !finite(Date.parse(d.date)) ||
        new Date(d.date).toISOString().slice(0, 10) !== d.date || data[i - 1]?.date === d.date)) throw Error('Expected distinct farm days.');
    if (live && (data.length > 1 || !finite(asOf))) throw Error('Give one current farm day and the time of the last check.');
    if (future && (data.length > 7 || (data.length && daysBetween(data[0].date, data.at(-1).date) > 6))) throw Error('Expected a week of weather.');
    const now = data[0];
    const stale = live && (!finite(now?.last) || now.last > asOf || asOf - now.last > 20 * 60000);
    const readings = [];
    const points = fn => data.map(d => ({ date: d.date, value: fn(d) })).filter(p => finite(p.value));
    const total = p => p.length ? round(p.reduce((s, x) => s + x.value, 0), 2) : null;
    const peak = p => p.length ? Math.max(...p.map(x => x.value)) : null;
    const count = (p, yes) => p.length ? p.filter(x => yes(x.value)).length : null;
    function add(id, p, unit, value, figureUnit, lead, action, note = '', skill = 'not forecast', extra = {}) {
      const values = p.map(x => x.value);
      const known = finite(value);
      const why = stale ? 'The last sample is missing or stale.' : '';
      const chart = { unit, points: p, low: Math.min(0, ...values), high: Math.max(1, ...values), ...extra };
      readings.push({ id, house, window, says: why || (known ? lead : 'There is too little evidence for this reading.'),
        figure: { value: known ? round(value, 2) : null, unit: figureUnit }, chart,
        action: known && !stale ? action || null : null,
        decision: stale || !known ? 'Check the evidence' : action || 'No change needed',
        basis: [basis, note, p.length === 1 ? 'Based on one reading' : '', why].filter(Boolean).join('. '), skill });
    }
    const light = points(d => {
      // the light the crop gets: the day's sun, less what the cloth took on a day it was on
      const target = tomato ? C.tomatoMean(finite(d.mj) ? d.mj * (1 - clothCut(house, houses, d.date)) : d.mj) : null;
      if (!finite(target)) return null;
      return future ? target : finite(d.mean) ? round(d.mean - target, 2) : null;
    });
    const over = count(light, x => x > 3);
    const delta = live || future ? light[0]?.value : over;
    add('light', light, '°F', delta, live || future ? '°F' : 'days',
      future ? 'The first available light target is ' + delta + ' °F.' : live ? 'The mean so far differs from the full-day target by ' + delta + ' °F.' :
        over + ' of ' + light.length + ' days ran more than 3 °F above the light target.',
      !future && !live && over > 0 ? 'Review the night band on dull days at the walk.' : null,
      tomato ? 'Tomato starting value at 5 MJ/m². A partial day cannot set tonight’s band' : 'No tomato benchmark selected');

    const logged = live || data.some(d => d.hasDawnLog || finite(d.preheatHours));
    const dawn = future ? points(d => d.sunrise_h) : logged ? points(d => d.preheatHours) :
      C.dawnProfile(data, profiles.filter(m => m.house === house)).map(d => ({ date: d.date, value: d.hours }));
    // Keep an incomplete series on its chart but never quote it as a full total.
    const covered = logged ? dawn.length === data.length : data.every(d => dawn.some(p => p.date.slice(0,7) === d.date.slice(0,7)));
    const hours = covered ? total(dawn) : null;
    const early = points(d => d.earlyHeatHours);
    const beforeLastHour = !future && logged && covered && early.length === data.length ? total(early) : null;
    const rate = priced(houseGas(house, houses));
    const dollars = h => finite(h) && rate ? round(h * rate.thermsPerHour * rate.dollarsPerTherm, 2) : null;
    add('dawn', dawn, future ? 'local hour' : 'h', future ? dawn[0]?.value : hours, future ? 'local hour' : 'h',
      future ? 'The first sunrise gives a starting point for the dawn rise.' :
        (logged ? '' : 'About ') + hours + ' h of Heat 1 calls fell between the morning stage change and sunrise.',
      future || (beforeLastHour ?? hours) > 0 ? 'Compare the dawn start with one hour before sunrise.' : null,
      future ? 'Local sunrise' : logged ? 'Logged calls through sunrise on ' + dawn.length + ' of ' + data.length + ' days. Fuel savings unknown' :
        'Monthly profile estimate. Check the graph clock against local sunrise',
      'not forecast', future ? {} : { estimatedDollars: dollars(hours), beforeLastHour });

    const night = points(d => C.nightEvidence(d).perHour);
    const earlier = models.house === house && models.before <= now?.date;
    const checked = earlier && finite(models.liftPerHour) ? models.liftPerHour : null;
    const weak = finite(checked) && checked > 0 ? count(night, x => x < checked / 2) : null;
    const evidence = live && now?.doorContext?.house === house ? now.doorContext : null;
    const door = evidence ? (evidence.open ? Math.max(1, evidence.marked) : evidence.open === false ? 0 : null) : now?.doors;
    add('delivery', future ? [] : night, '°F/h', future ? null : live ? night[0]?.value : weak, live ? '°F/h' : 'nights',
      live ? 'Tonight’s lift per heat hour depends on the doors and delivered heat.' : weak + ' nights had less than half the house’s usual lift per heat hour.',
      evidence?.action || (weak > 0 ? live && door > 0 ? 'Check the open door first.' : live && door === 0 ? 'Check heat delivery.' : 'Was a door open?' : null),
      'A heat call does not prove delivery. ' + (evidence?.counted ? 'Inferred change, confirm by hand' : live && Number.isInteger(door) ? 'Open doors recorded or scheduled, ' + door : 'Door state unknown'));
    const passive = future ? [] : points(d => C.nightEvidence(d).passive);
    const lift = peak(passive);
    const unusual = earlier && finite(lift) && finite(models.passiveUpper) && lift > models.passiveUpper;
    add('backup', passive, '°F', lift, '°F', 'The largest lift without a controller heat call was ' + lift + ' °F.',
      unusual ? 'Check the independent thermostat.' : null, 'The backup heater is not metered');

    const spread = points(d => finite(d.lowF) && finite(d.dewF) ? d.lowF - d.dewF : null);
    // Leaf mold has one line, counted by the night (js/diseaserisk.js), so only gray mold is read from the day's hours here.
    if (future) {
      add('grey', spread, '°F', spread.length ? Math.min(...spread.map(x => x.value)) : null, '°F',
        'Outside air only, with the smallest gap between low and dew point shown.', null, 'Humidity is not forecast inside');
    } else {
      const p = points(d => d[live ? 'grey' : 'gmwet']), value = live ? p[0]?.value : count(p, x => x >= 8);
      add('grey', p, 'h', value, live ? 'h' : 'days', live ? 'The current grey mould run is ' + round(value || 0, 1) + ' h.' :
        value + ' days reached the grey mould threshold.', (live ? value >= 6 : value > 0) ? 'Check the lower canopy.' : null,
        '95% RH at 55–75 °F, 8 wet hours. Exposure alone cannot diagnose disease');
    }
    const vpd = future ? [] : points(d => finite(d.vpdNight) ? d.vpdNight : C.vpd(d.night, d.rhnight));
    const wet = count(vpd, x => x < 0.3);
    add('night', vpd, 'kPa', live ? vpd[0]?.value : wet, live ? 'kPa' : 'nights',
      live ? 'The night air is at ' + round(vpd[0]?.value || 0, 2) + ' kPa VPD.' : wet + ' nights were below 0.3 kPa.',
      wet > 0 ? 'Review the dusk purge.' : null, future ? 'Humidity is not forecast inside' : 'Night VPD from samples or estimated from night means');
    const dry = future ? [] : points(d => d.dryDay);
    const dryDays = count(dry, x => x > 0);
    add('dry', dry, 'h', live ? dry[0]?.value : dryDays, live ? 'h' : 'days',
      live ? 'Daytime VPD exceeded 1.5 kPa for ' + round(dry[0]?.value || 0, 1) + ' h.' : dryDays + ' days exceeded 1.5 kPa.',
      dryDays > 0 ? 'Check soil moisture before the midday watering decision.' : null,
      future ? 'Humidity is not forecast inside' : 'Daytime measurements only');

    if (future) {
      for (const [id, kind, unit] of [['stress', 'high', '°F'], ['gas', 'heat', 'h']]) {
        const model = models[kind];
        const same = model?.kind === kind && model.house === house;
        // A day hotter outside than any this house was tested on is the one that matters most: never a blank, but a floor said as one.
        const least = d => kind === 'high' && finite(d.omax) && d.omax > model.high ? C.climateEstimate(model, house, { ...d, omax: model.high }) : null;
        const p = same ? points(d => C.climateEstimate(model, house, d) ?? least(d)) : [];
        const beyond = same ? data.filter(d => finite(least(d))).map(d => d.date) : [];
        const scores = same && p.length ? data.map(d => C.climateSkill(model, d)).filter(a => finite(a?.mae)) : [];
        const near = scores[0], far = scores.at(-1);
        const say = a => `${round(a.mae, 1)} ${model.unit} at ${a.days} day${a.days === 1 ? '' : 's'} ahead (${round(a.persistence, 1)} for yesterday alone)`;
        const skill = near ? 'Tested on earlier weeks only. Mean error ' + say(near) + (far !== near ? ', ' + say(far) : '') : 'not forecast';
        const heat = kind === 'heat';
        const called = new Set(p.map(x => x.date)), left = data.filter(d => !called.has(d.date));
        // The house is never cooler than a hot day outside: 85 °F out there is the same line as 85 °F in here.
        const hotLeft = heat ? 0 : left.filter(d => d.omax >= 85).length;
        // A week's heat needs every day. The hottest day called stands even when another day cannot be, so its press is never lost.
        const value = heat ? (p.length === data.length ? total(p) : null) : peak(p);
        const text = !finite(value) ? '' : heat ? 'Estimated Heat 1 demand is ' + value + ' h across ' + p.length + ' days.' :
          (beyond.length ? 'Expect at least ' + round(value, 1) + ' °F inside: ' + beyond.length + ' of ' + data.length + ' days come hotter outside than any day this house was tested on.' :
            (left.length ? 'On the days that can be called, the highest inside is ' : 'The highest estimated inside temperature is ') + round(value, 1) + ' °F.');
        const gaps = left.length + ' of ' + data.length + ' days cannot be called' + (hotLeft ? ', ' + hotLeft + ' of them 85 °F or more outside.' : '.');
        const press = !heat && (value >= 85 || hotLeft) ? 'Check shade and doors by 9 am.' : null;
        add(id, p, unit, value, unit, heat || !left.length ? text : text + ' ' + gaps, press,
          'Tested with observed outside weather. Forecast error is additional. ' + (heat ? 'Uses the planned daily mean set point' :
            'Hot days can be missed. Keep live alarms') + (same && left.length ? '. Days left out would do no better than yesterday, or lie outside what was tested' : ''), skill,
          heat ? { estimatedDollars: dollars(value) } : { hotDays: near?.hot, caught: near?.caught, atLeast: beyond, uncalled: left.map(d => d.date) });
        // A day nobody can call is never an all-clear, and a hot one keeps its press even when no day has a figure.
        const last = readings.at(-1);
        if (!heat && left.length && press) Object.assign(last, { says: finite(value) ? last.says : gaps, action: press, decision: press });
        else if (!heat && left.length) last.decision = 'Check the evidence';
      }
    } else {
      const hot = points(d => d.gt90), severe = points(d => d.gt95), warm = points(d => d.gt85);
      add('stress', hot, 'h', total(hot), 'h', 'The house spent ' + total(hot) + ' h over 90 °F.',
        total(hot) > 0 ? 'Check shade and doors by 9 am.' : null, 'Strictly above each threshold',
        'not forecast', { hoursOver85: total(warm), hoursOver95: total(severe) });
      const gas = points(d => d.h1h);
      const run = total(gas);
      add('gas', gas, 'h', run, 'h', 'Heat 1 called for ' + run + ' h across the readings.', null,
        'Controller calls only. ' + (rate ? `Estimated at ${rate.thermsPerHour} therms/h and $${rate.dollarsPerTherm}/therm` : 'No fuel rate assigned'),
        'not forecast', { estimatedDollars: dollars(run) });
    }
    return readings;
  }

  /* ---------- The shade cloth (#1117) ----------
     Its days are a starting rule on last season's own record: weeks run Monday to Sunday from May 1, and the cloth goes on with the
     first week that had 12 or more hours over 90 °F and comes off the Monday after the last one. April is left out: a hot April week
     is before any crop wants shade. Moving the days by the forecast is not built. The light it takes is a clear July day's, from
     the sun's path over the arch of a Rimol house; it says nothing about the air's warmth. */
  const CLOTH = { hours: 12, from: '05-01', to: '11-12' };
  const HOT_SOURCES = ['tomato-day-v1', 'house-day-v2', 'headgrower-day-v1'];
  /** The marks of the cloth that count, in the order they were made: [{ id, first, end, day, at, was, season }]. log: lrfNext.houses[h].log.
   * A corrected day is a mark of its own that names the first one (`fixes`); of a mark and its corrections the newest stands, in the first
   * one's place in the order. On any day the last made of those with that day or an earlier one says whether the cloth was on. `season` is
   * the year it went on, also for a cloth taken off after New Year. */
  function clothMarks(log) {
    const rows = Object.entries(log && typeof log === 'object' ? log : {}).filter(([, c]) => c && c.kind === 'cloth' && (c.end === 'on' || c.end === 'off') && finite(Date.parse(c.at)) && /^\d{4}-\d\d-\d\d$/.test(c.day));
    const by = (a, b) => Date.parse(a.at) - Date.parse(b.at) || (a.id < b.id ? -1 : 1), stands = new Map();
    for (const c of rows.map(([id, c]) => ({ ...c, id, first: c.fixes || id })).sort(by)) stands.set(c.first, { ...c, made: stands.get(c.first)?.made || { at: c.at, id: c.first } });
    let season = 0;
    return [...stands.values()].sort((a, b) => by(a.made, b.made)).map(({ made, ...c }) => {
      const year = Number(c.day.slice(0, 4));
      season = c.end === 'on' ? year : season || year;
      return { ...c, season };
    });
  }
  /** days: one house's season as the greenhouse service gives it, [{ date, reference }]. Gives { on, off, last, hours, why }: month and
   * day ('06-29'), the last day with any time over 90 °F, the hours of each day read, and why there are no days ('no-hours', 'no-hot-week'). */
  function clothDays(days) {
    const weeks = {}, hours = {};
    for (const d of Array.isArray(days) ? days : []) {
      const h = HOT_SOURCES.map(source => d.reference?.find(r => r.source === source)?.metrics?.gt90).find(finite), md = String(d.date).slice(5);
      if (h === undefined || md < CLOTH.from || md > CLOTH.to) continue;
      hours[md] = h;
      const monday = addDays(d.date, -((asDate(d.date).getDay() + 6) % 7));
      weeks[monday] = (weeks[monday] || 0) + h;
    }
    const last = Object.keys(hours).filter(md => hours[md] > 0).sort().at(-1) || null;
    const hot = Object.keys(weeks).filter(w => round(weeks[w], 1) >= CLOTH.hours).sort();
    if (!hot.length) return { on: null, off: null, last, hours, why: Object.keys(hours).length ? 'no-hot-week' : 'no-hours' };
    return { on: hot[0].slice(5), off: addDays(hot.at(-1), 7).slice(5), last, hours, why: null };
  }
  const roof = (() => {
    const arch = [];
    for (let i = 0; i <= 24; i++) { const t = i / 24; arch.push([2 * (1 - t) * t * 11.6 + t * t * 13, (1 - t) * (1 - t) * 15 + 2 * (1 - t) * t * 12.6 + t * t * 5]); }
    arch.push([13, 0]);
    let s = 0;
    return arch.slice(1).map((b, i) => { const a = arch[i], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz), o = { s, L, n: [-dz / L, dx / L] }; s += L; return o; });
  })();
  /** The width of a cloth over the whole roof, in feet: the ridge down to the top of the side wall, both ways. */
  const roofOver = wide => 2 * Math.round((roof.at(-1).s + roof.at(-1).L - 5) * wide / 26);
  /** A clear July day by the quarter hour: [hour, light with no cloth, light under this one]. cloth: { side, wide, long, op }; house:
   * { wide, long }; ridge: whether there is a roof vent, which the cloth starts below. */
  function clothCourse(cloth, house, ridge) {
    const k = house.wide / 26, whole = cloth.side === 'Whole roof', from = whole || !ridge ? 0 : 1.5, to = from + (whole ? cloth.wide / 2 : cloth.wide);
    const covered = (g, side) => (!whole && cloth.side !== 'Both' && cloth.side !== side ? 0 : Math.max(0, Math.min((g.s + g.L) * k, to) - Math.max(g.s * k, from)) / (g.L * k) * Math.min(1, cloth.long / house.long));
    const R = Math.PI / 180, lat = 41.6 * R, dec = 23.1 * R, out = [];
    for (let h = 4.75; h <= 20.75; h += 0.25) {
      const A = (h - 12.77) * 15 * R, z = Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(A), e = -Math.cos(dec) * Math.sin(A);
      let all = 0, under = 0;
      if (z > 0.02) {
        const I = Math.exp(-0.22 / z);
        for (const sd of [1, -1]) {
          for (const g of roof) {
            const c = covered(g, sd > 0 ? 'East' : 'West') * cloth.op / 100, f = (Math.max(0, sd * g.n[0] * e + g.n[1] * z) * I + 0.14 * I * z ** 0.4 * (1 + g.n[1]) / 2) * g.L;
            all += f;
            under += f * (1 - c);
          }
        }
      }
      out.push([h, all, under]);
    }
    return out;
  }
  /** The share of the day's light the cloth takes, in percent. */
  function clothLight(cloth, house, ridge) {
    const day = clothCourse(cloth, house, ridge), all = day.reduce((n, q) => n + q[1], 0);
    return all ? Math.round(100 * (1 - day.reduce((n, q) => n + q[2], 0) / all)) : 0;
  }

  /* ---------- Next season's climate settings (#1021) ----------
     What last season would have been with a setting moved, from each house's own days. seasonTotals works one season out for a set
     of moves; a move's effect is the difference between two of them, so effects add up to the totals exactly. seasonChanges says
     which moves the record gives reason for. Nothing here sends.
     rows, one a house a day, as the archive's house-day-v2 names them: night and rhnight (mean from 8 pm to 5 am), onight and
     ornight outside, nightOpen (share of the night a vent or the louvers were open), max, omax, omean, ventday, h1h, spd and spn (day
     and night set points), h1d (Heat 1 hours by day) and h1at (those hours while already at 66, 68, 70, 72 and 74 °F), mj.
     Each figure has a low, middle and high case, because two of these are estimates (START). */
  const SEASON = {
    damp: 85, hot: 90,
    clears: { low: 1 / 3, mid: 1 / 2, high: 2 / 3 },    // share of the extra damp one more air change an hour clears (closed house 0.5 to 1.5 an hour, Wisconsin Extension)
    unheated: { low: 3, mid: 5, high: 8 },              // °F a house holds over outside with no heat; A held 5.0 in December 2026
    heatPerF: { a: 0.34, b: 0.27 },                     // Heat 1 hours a day for each °F, fitted Oct to Dec 2026
    nightHours: { a: 10, b: 13 }, strayLift: 6,
    ventTherms: 208 * 1.08 * 10 / 0.82 / 1e5,           // 208 cfm is one air change an hour of 26 × 48 ft; therms per °F a night (air carried out, not burner size)
    warmFrom: '07-20', warmTo: '09-09', dayStops: [66, 68, 70, 72, 74], nightStops: [68, 70, 72, 74]
  };
  const mean = list => list.reduce((n, v) => n + v, 0) / list.length;
  const steam = f => 0.6108 * Math.exp(17.27 * ((f - 32) / 1.8) / ((f - 32) / 1.8 + 237.3));
  // Heat called for hours and the night still ended under its set point: the heat did not arrive, or did not stay.
  const weakNight = d => finite(d.night) && finite(d.spn) && d.h1h >= 8 && d.night <= d.spn - 2;
  // Warm over its set point and well over outside with Heat 1 all but off: something else is heating.
  const strayNight = d => finite(d.night) && finite(d.onight) && finite(d.spn) && finite(d.h1h) && d.h1h < 2.5 &&
    d.night >= d.spn + 2 && d.night - d.onight >= 10;
  const inWarm = d => d.date.slice(5) >= SEASON.warmFrom && d.date.slice(5) <= SEASON.warmTo;
  // moves: { day, dry, warm, tomato, lit, wide, stray }. day and warm move only the houses named in tomato. The last three are faults found and mended; wide is the °F it takes off.
  function seasonTotals(rows, moves = {}, how = 'mid', houses) {
    if (!Array.isArray(rows) || !(how in SEASON.clears)) throw Error('Give the season’s days and low, mid or high.');
    const out = {};
    for (const house of ['a', 'b', 'glass']) {
      const days = rows.filter(d => d.house === house);
      if (!days.length) continue;
      const tomato = !!moves.tomato?.includes(house), perF = SEASON.heatPerF[house], burns = houseGas(house, houses), rate = priced(burns);
      let damp = 0, damps = 0, hot = 0, hots = 0, hours = 0, heats = 0, dollars = 0;
      for (const d of days) {
        const weak = weakNight(d), stray = house === 'b' && strayNight(d);
        if (finite(d.h1h)) { hours += d.h1h; heats++; }
        const nightF = (perF || 0) * (SEASON.nightHours[house] || 0) / 24;
        // By day: heat goes with how far the set point stands over what the house holds unheated, and a lower one never saves more
        // than was burned with the house already there. Heat that never arrived is not counted as saved.
        if (tomato && finite(moves.day) && finite(d.h1d) && finite(d.omean) && finite(d.spd) && !weak && moves.day < d.spd) {
          const free = d.omean + SEASON.unheated[how];
          const share = free >= moves.day ? 1 : (d.spd - moves.day) / (d.spd - free);
          hours -= Math.min(d.h1d * share, d.h1at?.[moves.day] ?? 0);
        }
        if (finite(d.night) && finite(d.rhnight) && finite(d.onight) && finite(d.ornight)) {
          let t = d.night, air = steam(t) * d.rhnight / 100, open = finite(d.nightOpen) ? d.nightOpen : 0;
          const outside = steam(d.onight) * d.ornight / 100;
          if (moves.lit && weak) t = Math.max(t, d.spn);
          // What an unlogged heater burned is in no total: the vents stood open against it, so the air's warmth does not say.
          if (moves.stray && stray) {
            t = Math.max(d.spn, Math.min(t, d.onight + SEASON.strayLift));
            open = 0;
          }
          if (moves.dry && perF) {
            // Only the part of a night the house was shut can gain.
            if (air > outside) air = outside + (air - outside) * (1 - SEASON.clears[how] * (1 - open));
            if (d.onight + 5 < t && rate) dollars += SEASON.ventTherms * rate.dollarsPerTherm * (t - d.onight) * (1 - open);
          }
          if (finite(moves.warm) && tomato && inWarm(d) && moves.warm > t) { hours += nightF * (moves.warm - t); t = moves.warm; }
          damps++; if (100 * air / steam(t) >= SEASON.damp) damp++;
        }
        if (finite(d.max)) {
          // An open vent cannot bring a house under the air outside.
          const top = house === 'b' && finite(moves.wide) && finite(d.omax) && d.max > d.omax ? Math.max(d.omax, d.max - moves.wide) : d.max;
          hots++; if (top > SEASON.hot) hot++;
        }
      }
      const half = n => n >= days.length / 2;   // half the days or more, or there is no figure: a gap is never a zero
      out[house] = { damp: half(damps) ? damp : null, hot: half(hots) ? hot : null, days: days.length,
        gas: perF && rate && half(heats) ? Math.round((hours * rate.thermsPerHour * rate.dollarsPerTherm + dollars) / 10) * 10 : null,
        ...(perF && burns && !rate && { unpriced: true }) };
    }
    return out;
  }
  const commonest = list => { const n = new Map(); for (const v of list) if (finite(v)) n.set(v, (n.get(v) || 0) + 1); return [...n].sort((x, y) => y[1] - x[1])[0]?.[0] ?? null; };
  // tomato: the houses that hold tomatoes. guide: the crop guide's { day: [low, high], night: [low, high] } for them, in °F.
  function seasonChanges(rows, { tomato = [], guide = null } = {}) {
    const now = seasonTotals(rows), of = h => rows.filter(d => d.house === h), settings = [], checks = [];
    for (const h of tomato) {
      const days = of(h), spd = commonest(days.map(d => d.spd)), spn = commonest(days.map(d => d.spn));
      if (guide?.day && spd > guide.day[1] && days.some(d => finite(d.h1d))) {
        settings.push({ id: 'day', houses: [h], home: spd, at: SEASON.dayStops.filter(v => v < spd), suggested: Math.round((guide.day[0] + guide.day[1]) / 2), guide: guide.day, costsCrop: false });
      }
      // What drying leaves in the weeks outside air is as damp. Warmer nights cost the crop, so this starts where it was.
      const left = days.filter(inWarm), damp = left.length ? seasonTotals(left, { dry: true })[h].damp : 0;
      if (guide?.night && damp >= 10) {
        const kept = left.filter(d => finite(d.night));
        settings.push({ id: 'warm', houses: [h], home: spn, at: SEASON.nightStops.filter(v => v > spn), suggested: spn, guide: guide.night, costsCrop: true,
          from: SEASON.warmFrom, to: SEASON.warmTo, averaged: round(mean(kept.map(d => d.night)), 0),
          warmer: Object.fromEntries(SEASON.nightStops.map(v => [v, round(mean(kept.map(d => Math.max(0, v - d.night))), 1)])) });
      }
    }
    const wet = ['a', 'b'].filter(h => now[h]?.damp >= 10);
    if (wet.length) settings.push({ id: 'dry', houses: wet, home: false, at: [true], suggested: true, humidity: SEASON.damp, costsCrop: false });
    for (const h of ['a', 'b']) {
      const weak = of(h).filter(weakNight);
      if (h === 'a' && weak.length >= 5) checks.push({ id: 'lit', house: h, nights: weak.length, from: weak[0].date, to: weak.at(-1).date,
        hours: round(mean(weak.map(d => d.h1h)), 0), night: round(mean(weak.map(d => d.night)), 0), setPoint: commonest(weak.map(d => d.spn)) });
    }
    // Two houses built alike, both told to open wide on the same day: the hotter one's vents are worth a look.
    const a = new Map(of('a').map(d => [d.date, d]));
    const pairs = of('b').map(d => [a.get(d.date), d]).filter(([x, y]) => x?.ventday >= 90 && y.ventday >= 90 && finite(x.max) && finite(y.max));
    const by = pairs.length ? mean(pairs.map(([x, y]) => y.max - x.max)) : 0, hotter = pairs.filter(([x, y]) => y.max > x.max).length;
    if (pairs.length >= 10 && by >= 2 && hotter >= pairs.length * 0.75) checks.push({ id: 'wide', house: 'b', days: pairs.length, hotter, by: round(by, 0) });
    const stray = of('b').filter(strayNight);
    if (stray.length >= 7) checks.push({ id: 'stray', house: 'b', nights: stray.length, from: stray[0].date, to: stray.at(-1).date,
      night: round(mean(stray.map(d => d.night)), 0), setPoint: commonest(stray.map(d => d.spn)) });
    const order = ['day', 'dry', 'warm'];
    return { now, settings: settings.sort((x, y) => order.indexOf(x.id) - order.indexOf(y.id)), checks, canSend: false };
  }

  // Read a single private archive response. Prefer the study metrics to
  // generic day summaries, and never let a partial log replace a whole day.
  function archiveClimate(day, asOf, zone) {
    const { house, date, samples, reference } = day;
    const ref = name => reference?.find(r => r.source === name)?.metrics;
    const profile = ref('month-by-hour-v1');
    const paired = ref('headgrower-hya-daily-v1'), study = ref('tomato-day-v1');
    const raw = C.sampleDay(samples || [], date, asOf, zone, day.sunrise);
    const original = ref('headgrower-day-v1');
    const metrics = { ...(original?.n >= 22 ? original : {}), ...paired, ...study };
    const full = raw.observedHours >= 22;
    const past = { ...(full ? raw : {}), hasDawnLog: !!samples?.length, ...(paired || study || original?.n >= 22 ? metrics : {}), house, date };
    if (full && raw.rhHours < 22) {
      for (const k of ['lmrun', 'gmwet', 'vpdNight', 'dryDay']) past[k] = metrics[k] ?? null;
    }
    if (full && raw.heatHours < 22) past.h1h = metrics.h1h ?? null;
    return { past: full || study || paired || original?.n >= 22 ? past : null, now: { ...raw, house },
      profile: profile ? { ...profile, house, date } : null };
  }

  // Resolve hand reports and the routine at one instant. The caller
  // supplies dated changes, including the routine's open AND close events.
  // The newest change stands, but the routine never shuts a door reported
  // open while wind or a cold night is ahead, or the forecast is not known
  // (`forecast` false): that door is open until a hand report says otherwise.
  // A safety override changes the plan, never a door reported open.
  // How far: 0, 0.5 or 1 as `far` (#824); `open` true or false stands for 1 or 0. `ends`: the doors the house has.
  function doorContext({ house, at, changes = [], swing, score, windWarning, lowF, forecast = true, ends = ['north', 'south'] }) {
    if (!house || !finite(at)) return null;
    const unsafe = windWarning === true || (finite(lowF) && lowF < 40);
    const farOf = c => ([0, 0.5, 1].includes(c.far) ? c.far : typeof c.open === 'boolean' ? Number(c.open) : null);
    const states = ends.map(end => {
      const dated = changes.filter(c => c.house === house && c.end === end && finite(c.at) && c.at <= at &&
        (c.source === 'manual' || c.source === 'schedule') && farOf(c) !== null)
        .sort((a, b) => b.at - a.at || Number(b.source === 'manual') - Number(a.source === 'manual'));
      const report = dated.find(c => c.source === 'manual'), event = (unsafe || !forecast) && report && farOf(report) > 0 ? report : dated[0];
      if (!event || (event.until != null && (!finite(event.until) || event.until <= at))) return { end, open: null };
      const far = farOf(event), override = unsafe && event.source === 'schedule' && far > 0;
      return { end, open: !override && far > 0, far: override ? 0 : far, source: event.source, since: event.at, override, id: event.id };
    });
    const marked = states.filter(s => s.open).length;
    const known = states.every(s => s.open !== null);
    const last = Math.max(...states.map(s => s.since ?? -Infinity));
    const candidate = swing?.house === house && finite(swing.at) && typeof swing.open === 'boolean' &&
      swing.at <= at && swing.at > last && at - swing.at <= 10 * 60000;
    const counted = candidate && score?.house === house && score.qualified === true && score.until <= swing.from;
    // Evidence of a closing cannot establish that BOTH ends are closed.
    const open = marked > 0 || (counted && swing.open) ? true : known && !states.some(s => s.override) ? false : null;
    return { house, states, open, marked, counted: !!counted, canSend: false,
      question: candidate ? (swing.open ? 'Did a door open?' : 'Did a door close?') : null,
      action: unsafe && (open || states.some(s => s.override) || (candidate && swing.open)) ? 'Shut the doors.' : null };
  }

  /* ---------- Open doors and the shade cloth in the figures (#1118) ----------
     Every figure here is an estimate. With no door marked open and no cloth marked on, nothing changes. None of it is a steering
     move: the week's one move is houseMove's alone.
     - Air: wind through two open ends, cfm = 88 × Cv × area × mph. The area is one doorway's open part, the smaller of the two; half
       open is half the width. Cv: the wind square on the doors' line (within 22.5° of north or south), or at an angle. One open door
       has no through-draft, and what it trades at its own end is not worked out.
     - Heat carried out: 1.08 × cfm × (inside − outside), Btu an hour.
     - The shell: what a shut house loses through its own cover, so that an open one can be said against it. */
  const DOORS = {
    cv: { square: [0.5, 0.6], angled: [0.25, 0.35] }, square: 22.5,
    efficiency: 0.82,            // of the gas burned, what reaches the air: START, as SEASON.ventTherms
    shell: 0.6, shellArea: 2.2,  // START: Btu an hour per sq ft per °F for twin-wall polycarbonate, and sq ft of shell per sq ft of floor
    weakUnder: 2, weakOver: 5    // START: the heater is on, yet the house is this far under its set point and within this of outside
  };
  /* doors: [{ end, far, known }] as they stand; wide, high: one doorway fully open, ft. Gives null where nothing is marked; else
     { state: 'both' | 'one' | 'shut' | 'unknown', ends (the open ones), cfm: { lo, mid, hi } or null, why: 'wind' | 'size' | null }. */
  function doorAir({ doors = [], wide, high, windMph, windDir }) {
    if (!doors.some(d => d.known)) return null;
    const open = doors.filter(d => d.far > 0), all = doors.every(d => d.known);
    const out = { state: open.length > 1 ? 'both' : open.length ? 'one' : all ? 'shut' : 'unknown', ends: open.map(d => d.end), cfm: null, why: null };
    if (out.state === 'shut') out.cfm = { lo: 0, mid: 0, hi: 0 };
    if (out.state !== 'both') return out;
    const from = C.bearing(windDir);
    if (!finite(wide) || !finite(high)) return { ...out, why: 'size' };
    if (!finite(windMph) || windMph < 0 || (windMph > 0 && from === null)) return { ...out, why: 'wind' };
    const off = from === null ? 0 : Math.min(from % 180, 180 - from % 180);
    const [lo, hi] = off <= DOORS.square ? DOORS.cv.square : DOORS.cv.angled;
    const per = 88 * Math.min(...open.map(d => d.far)) * wide * high * windMph;
    return { ...out, cfm: { lo: per * lo, mid: per * (lo + hi) / 2, hi: per * hi } };
  }
  const doorLost = (cfm, inF, outF) => (finite(cfm) && finite(inF) && finite(outF) ? 1.08 * cfm * Math.max(0, inF - outF) : null);
  const shellOf = size => (size && finite(size.wide) && finite(size.long) ? DOORS.shell * DOORS.shellArea * size.wide * size.long : null);
  /* The inside of a house with air going through it, from what the shut house would do. unheatedF: what it holds with no heat; heldF:
     what a heater is set to hold, or null; therms: what that heater burns an hour, where known. The sun's and the night's lift over
     outside is thinned by the draft; a heater holds its figure only as far as it can make up what goes out. null where the size is not known. */
  function insideWithDoors({ outF, unheatedF, heldF, cfm, size, therms }) {
    const shell = shellOf(size);
    if (!finite(shell) || !finite(outF) || !finite(unheatedF) || !finite(cfm)) return null;
    const loss = shell + 1.08 * cfm;
    const free = outF + Math.max(0, unheatedF - outF) * shell / loss;
    if (!finite(heldF)) return free;
    const most = finite(therms) && therms > 0 ? outF + therms * 1e5 * DOORS.efficiency / loss : Infinity;
    return Math.max(free, Math.min(heldF, most));
  }
  /* The gas the doors add over hours when heat is called: [{ inF, outF, cfm, called }]. Never more than the heater can burn. null
     where any such hour has a figure missing: a gap is never a zero. */
  function doorTherms(hours, { therms: most } = {}) {
    let sum = 0;
    for (const h of hours.filter(x => x.called)) {
      const lost = doorLost(h.cfm, h.inF, h.outF);
      if (lost === null) return null;
      sum += Math.min(lost / DOORS.efficiency / 1e5, finite(most) && most > 0 ? most : Infinity);
    }
    return sum;
  }
  /* Whether the open doors dry the house or wet it, by the water each air holds. null where either air is not known. */
  function doorDamp({ inF, inRh, outF, outRh, outDewF }) {
    const inside = C.waterHeld(inF, inRh);
    const out = finite(outDewF) ? C.waterHeld(outDewF, 100) : C.waterHeld(outF, outRh);
    return inside === null || out === null ? null : out < inside ? 'dries' : 'wets';
  }
  /* A night when the heater is on and the house stays near the outside air. With a door marked open the heat is going out of it; with
     every door marked shut the heater is what to look at. Nothing is said where a door is not marked or a figure is missing. */
  function heaterCheck({ heatOn, night, inF, setF, outF, doors }) {
    if (!heatOn || !night || !finite(inF) || !finite(setF) || !finite(outF) || !doors || !doors.length) return null;
    if (setF - inF < DOORS.weakUnder || inF - outF > DOORS.weakOver) return null;
    const open = doors.filter(d => d.far > 0);
    const over = Math.round(inF - outF);
    if (open.length) {
      const names = open.length > 1 ? 'both doors' : doors.length === 1 ? 'the door' : `the ${open[0].end} door`;
      return { kind: 'doors', say: `Heat 1 is on and the heat is going out of ${names}.`, action: `Shut ${names} to hold it.` };
    }
    if (!doors.every(d => d.known)) return null;
    return { kind: 'heater', say: `Heat 1 is on but the house is ${over > 0 ? `only about ${over} °F over outside` : 'no warmer than outside'}, so check the heater.`, action: 'Check the heater.' };
  }

  /* The shade cloth, by the marks that stand (clothMarks, the one reader): of those with this day or an earlier one, the last made
     says whether it is on. One never marked off stays on into the next year. */
  const clothOn = (log, date) => clothMarks(log).filter(c => c.day <= date).at(-1)?.end === 'on';
  /* The share of the day's light (0 to 1) the cloth takes from a house on a day: 0 where it was not on, or its size is not said. It
     is the light alone: no cooling of the air is claimed. saved: plan.lrfNext.houses. */
  function clothCut(house, saved, date) {
    if (!saved?.[house]?.log || !clothOn(saved[house].log, date)) return 0;
    const list = Array.isArray(root.LRFHousesData) ? root.LRFHousesData : (node ? require('./housesdata.js') : []);
    const start = list.find(r => r.id === house);
    const g = start && (root.LRFHouseControls || require('./housecontrols.js')).record(start, saved[house]).gear;
    if (!g?.cloth || !g.house || !g.cloth.side || ![g.house.wide, g.house.long, g.cloth.wide, g.cloth.long, g.cloth.op].every(finite)) return 0;
    return clothLight(g.cloth, g.house, !!g.ridge) / 100;
  }
  /* The greenhouse record a garden of the plan is, by its name, as the Climate page matches them; null for any other garden. */
  function houseOfGarden(eng, gardenId) {
    const g = (eng.plan.gardens || []).find(x => x.id === gardenId);
    if (!g) return null;
    const m = /(?:^|[^a-z0-9])house[\s_-]*([ab])(?:$|[^a-z0-9])/i.exec(String(g.name || ''));
    return m ? m[1].toLowerCase() : /\bglass\b/i.test(String(g.name || '')) ? 'glass' : null;
  }
  function gardenCut(eng, gardenId, date) {
    const saved = eng.plan.lrfNext?.houses;
    const house = saved && houseOfGarden(eng, gardenId);
    return house ? clothCut(house, saved, date) : 0;
  }

  const api = { clothMarks, DOORS, doorAir, doorLost, insideWithDoors, doorTherms, doorDamp, heaterCheck, clothOn, clothCut, houseOfGarden, gardenCut, clothDays, clothCourse, clothLight, roofOver, doorContext, climateReadings, seasonTotals, seasonChanges, archiveClimate, leakReport, lostWater, PROFILES, SOURCES, START, BED_MEDIA, groundAge, profileOf, cropKeyOf, methodOf, occupants, houseIds, waterFeedOf, units, houseEnd, eyeBias, readPlant, readHouse, plantsRead, modeOf, deriveEvents,
    climateFor, climateEnvelope, waterFor, feedFor, feedGuide, targetsOf, TRUST, rootZoneEC, tissueTasks, feltIn,
    LOOK_SCALE, SECOND_SIGNS, LEACH_SHARE, ENGINE_INPUTS, MOVE_LEVERS, moveCropOf, needsSigns, asks, leach, houseMove, judgeMoves, moveReadings, moveWay, NO_MOVE, stepOn, normalizeMoveCrop, profileKeyOfMoveCrop, dayCeilingOf,
    weekPlan, removalRecord, answered, digest,
    MOVE_CROP_LABELS, PLAUSIBLE, checkLabValues, DEPLETION_P, ROOT_DEPTH, USABLE_WATER_IN_PER_FT, TUNE_SPREAD, SOIL_DEFAULTS, FEEL, PROBE_STATES, depletionP, probeFeel, probeState, soilWater, IDEAL_TOP_PCT, IDEAL_ABOVE_REFILL, idealTarget, rootZoneState, soilWaterForward, waterCropKeyOf, bedCropStage, bedMeter, meterReading, bedSoilWater, valveConsensus, irrigationCall, feedHold, PROBLEMS, SEVERITY, problemSignals,
    CROP_WORK, REPLIES, cropWork, answerWork, LEAK_KINDS, TURGOR, WATER_BANDS, turgorReading, walkRoute, farmerTask, tickTask, weekTasks, walkSummary, seasonSeries, houseCard, sectionSignals,
    KC, COVER, kcOn, solarGeometry, extraterrestrial, etoPenmanMonteith, etoHargreaves, etoOutdoor, etcDay, STEP_MIN, walkBudget, HOUSES, toHouses, freezeGuard,
    BACKUP, backupSetting, backupRate, backupDay, backupTonight, backupLighting };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.LRFCore = api;
})(typeof window === 'object' ? window : globalThis);
