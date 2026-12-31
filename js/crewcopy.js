/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* The plan as a helper may see it (#482): made on the grower's own device from the plan open there, and all of the plan that a helper's
 * phone is ever sent. No screen attached, and nothing fetched or saved.
 *
 *   LRFCrewCopy.make(plan, kind, picks, asks) -> { v, kind, plan, picks, asks }
 *       kind    'jobs' or 'walk'
 *       picks   how much of each crop goes out on a day, [{ day, crops: [{ key, name, unit, total, need }] }], or null where no restaurant orders
 *       asks    for the farm walk alone, what a day's readings make it ask: { day, stops: { gardenId: { leaks, turgor, soil } } }, or null
 *   LRFCrewCopy.KINDS       what a helper may be let in for: the jobs, or the jobs and the farm walk
 *   LRFCrewCopy.VERSION     one more whenever a copy leaves out something the one before it held, or tells something nobody may miss: the service keeps no older planner's over it
 *
 * What a copy holds is named here place by place, down to each figure, and what is not named is left out. So a field added to the plan
 * later stays on the farm until it is written in here. Never named: a price, a cost, what a crop earns, an order, a customer, a supplier,
 * a note the grower has not shared, a lab result, the seed on hand, and how a house or a clock is set.
 *
 * The copy is worked by the same engine as the plan, so a job, its trays, its bed and its day come out the same on a helper's phone.
 */
(function (root, factory) {
  const node = typeof module === 'object' && module.exports;
  const api = factory(node ? () => require('./walklog.js') : () => root.LRFWalkLog, node ? () => require('./planio.js') : () => root.LRFPlanIO, node ? () => require('./pestlog.js') : () => root.LRFPestLog, node ? () => require('./week.js') : () => root.LRFWeek);
  if (node) module.exports = api;
  else root.LRFCrewCopy = api;
})(typeof self !== 'undefined' ? self : this, function (Walk, IO, Pests, Week) {
  'use strict';
  const VERSION = 2, KINDS = ['jobs', 'walk'];
  const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);

  const TAKEN_OVER = 'peione-parsley-seed-5551';   // as js/engine.js looks for it in varieties[].maturitySource

  // ── what a copy holds ──
  // PLACES has the shape of a plan: true is a figure, a word or a list of them; a list holds records; '*' stands for any key.
  const all = keys => Object.fromEntries(keys.trim().split(/\s+/).map(key => [key, true]));
  const GROWN = all('dtm inRow rows yield');
  /** The crop's own figures a planting was made with. The price among them stays on the farm. */
  const MADE_WITH = 'baseUnit gh hw inRow mk rowsPerBed yBasis';
  const IN_A_PLACE = all('dtm gh hw inRow rowSp rowsPerBed startDays');
  const PLACES = {
    v: true,
    assumptions: {
      v: true,
      crops: { '*': { '*': GROWN } },
      varieties: { '*': { '*': GROWN } },
      starts: { '*': all('from less') },
      sell: { '*': { ...all('days house keep pattern share turnover unit young'), until: { '*': true }, things: { '*': all('before counted days from holds id n name of pattern place share unit weighs yield') } } },
      sellV: { '*': all('unit') }
    },
    beds: [{ ...all('id active bed count ct gardenId l legacy liveTrayPool media medium orient sites topIn trays type use w'), restPeriods: [all('from to')], shelter: all('gardenId'), lrfTrellis: all('type v'), potLayout: all('across aisleFt columns gapFt netIn'), px: all('rot x y') }],
    containers: [all('id diam l name plants shape w')],
    crops: [{ ...all(`id baseUnit blackout color dtm family fieldSeason firstSafeField frostTender germ hardenDays raisedOutside gh startDays harvestMode harvestUntil hw
      inRow material method micro mk name netPer carrierSize perCarrier perennial plantingMaterial potSize potUpWk prop rockwoolDays rowSp rowsPerBed
      seed1000 seedG seedLb seedsFt spare spc station tower towerDays tapeLines tray yBasis yield yieldDays`), liveSow: all('cells how perCell') }],
    cropUnits: { '*': all('base units') },
    gardens: [{ ...all('id active close color curveMode dtmFactor frost frostOffset gapMode liveTrayPool mapScale name open order type use'), bedOrder: all('ids v'),
      ground: all('l outline rot w x y'), growingEnvironment: all('kind minTempF v'), mapLayout: all('appliedAt bedIds columns endGapFt locked pathFt'),
      measuredSize: all('lengthFt v widthFt'), onMap: all('apart long name spare turned x y') }],
    lrfNext: {
      ...all('crates trays trayStart'),
      groups: { '*': true },
      supplies: all('carrierSize legacyCarrierSize pockets reuseTrays'),
      harvestEntries: [{ ...all('id plantingId cropId date name unit thing space use marketable culls left who rec at updatedAt'), part: [all('row from to')] }],
      crew: { owner: true, upTo: true, open: { '*': { ...all('kind what job name who at day why more task'), items: [all('id kind due')] } } }
    },
    map: { ...all('ftPerPx imgH imgW towerGap towerShape'), imageFile: all('mime name sha256') },
    nursery: { ...all('harden packing'), benchAreas: [all('id l name w')], cool: [all('after cropId from to')],
      spaces: [{ ...all('id active from holds kind l name to w'), benchLayout: all('areaId rotated x y') }] },
    plantings: [{
      ...all(`id bedId cropId date dtm established ft gives harvestEnd harvestMode hw inRow out perC plantedIn raisedOutside rowSp rowsPerBed seat sowOn spare standEnd standId
        startFt startedFrom tapeAt tapeLines tapeLinesAt timingMode trays turnover use variety varietyId yield yieldBasis`),
      bedLayout: all('groupId rowCount rowStart startFt v'),
      done: { '*': true },
      failed: all('at on'),
      growingDefaults: { ...all('cropId v'), crop: Object.fromEntries(MADE_WITH.split(' ').map(key => [key, all('present value')])) },
      liveTray: all('ready week'),   // that it is sown to an order, and for when: whose it is stays on the farm
      lrfTrellis: all('type v'),
      net: all('lines mix per turn v'),
      ports: all('at from scheme to v'),
      run: all('gap id n'),
      shelter: all('gardenId'),
      tasks: { delay: { '*': all('from own to') }, skip: { '*': true }, share: { '*': true } },
      towerCycle: all('days nurseryDays replantSameDay v'),
      workflow: { ...all('failureDate outcome'), history: [{ ...all('action at corrected date kind part planned previousActual rec sown who'), follow: all('days from sowOn to'), before: { ...all('date sow sowOn'), jobs: { '*': all('date held late push') } }, traySlot: all('cells cols cropOut from group keep medium more rows shared to') }] }
    }],
    settings: { ...all(`bedTopIn benchTrays buffer farm firstCoolField firstWarmField frostFirst frostLast germ harvestOrder houseKeeps lastOutdoorField microV2
      timeZone timing turnover year`), cropTypeList: all('deleted v'), features: all('climate crates greenhouses map nursery pests restaurants spacing towers varieties water'), lastPicking: all('field heated tower tunnel v'), weeklyOverplanting: all('pct v') },
    varieties: [{ ...all(`id active catalogDtm catalogDtmMax catalogDtmText catalogHarvestStage catalogMaturityBasis catalogSourceChoice cropId deleted depth dtm dtm2 dtmBasis dtmFrom dtmMax dtmMin germ gh harvestMode hw inRow latin maturitySource name rowSp rowsPerBed seedsPerFt seedsPerG seedsPerLb seedsPerOz
      seedsPerPacket short spc stub summerOK timingMode towerSitePreferenceEnabled towerUsedSites _basisFromText _catalogTextBasis _determinate _pageTextBasis`), timingEnvironmentReviewed: { '*': true },
      environmentDefaults: { v: true, field: IN_A_PLACE, greenhouse: IN_A_PLACE } }]
  };
  /** A To do of a house or a field, as Today lists it: its words, its place and its day, and who did it. What was noted under it stays on the farm. */
  const TASK = { ...all('id source created who rec at'), from: all('walk key'), auto: all('text gardenId bedId at'), body: all('text gardenId bedId due at'), tick: all('on at who rec') };

  /** A spray that still holds its beds: where, when, with what, for what, and the figures of its label. Who sprayed, how much, and a note under it stay on the farm. */
  const SPRAY = { ...all('kind day name why start end rei phi at'), places: [all('gardenId bedIds')] };

  /**
   * The farm walk's own readings, which a helper who walks goes on from: what was seen, felt and answered, and by whom. The week's move and its
   * reasons, the samples and what a lab said, and a note under a find stay on the farm.
   */
  const SIGNED = 'at who rec seq';
  const WALKS = {
    '*': {
      ...all('gardenId date'),
      plants: { '*': all(`plantingId varietyId plant headScale headMm newClusters fruitSet signs ${SIGNED}`) },
      soil: { '*': all(`zoneId bedId spot feel meter ${SIGNED}`) },
      problems: { '*': { ...all(`id code plantingId bedId beds spots level varietyId severity photo photos keptUnknown ${SIGNED}`), places: [all('bedId spot from to')] } },
      answers: { '*': all(`walk find answer ${SIGNED}`) },
      turgor: { '*': { ...all(`crop answer hot ${SIGNED}`), meters: [all('zoneId bedId band wetEvenings')] } },
      leaks: { '*': all(`id result zoneId bedId spot kind photo foundAt fixedAt fixedOn ${SIGNED}`) },
      lowered: { '*': all(`bedId row ${SIGNED}`) },
      steps: { '*': all(`n seconds ${SIGNED}`) },
      pages: { '*': all(SIGNED) }
    }
  };
  /** Which beds a valve waters, for where a leak is. How long it runs stays on the farm. */
  const ZONES = { '*': all('id name gardenId beds') };
  const ASKS = { day: true, stops: { '*': {
    leaks: [{ ...all('name zoneIds why'), signs: [all('kind bedId')] }],
    turgor: [{ ...all('crop label hot why'), meters: [all('zoneId bedId band wetEvenings')] }],
    soil: all('bedId spot crop pctFull dryLine others')
  } } };

  /** How much of a crop goes out on a day, whoever it is for. */
  const PICKS = [{ day: true, crops: [all('key name unit total need')] }];

  const isPlain = v => v === null || typeof v !== 'object' || (Array.isArray(v) && v.every(isPlain));
  /** What of a value is named in `places`. A place named as a figure that holds records is left out: they came later, and nobody has said they may go. */
  function only(value, places) {
    if (places === true) return isPlain(value) ? value : undefined;
    if (Array.isArray(places)) return Array.isArray(value) ? value.filter(isObj).map(x => only(x, places[0])) : undefined;
    if (!isObj(value)) return undefined;
    const out = {};
    for (const [key, held] of Object.entries(value)) {
      const under = Object.hasOwn(places, '*') ? places['*'] : Object.hasOwn(places, key) ? places[key] : null;
      const got = under ? only(held, under) : undefined;
      if (got !== undefined) out[key] = got;
    }
    return out;
  }

  /**
   * The To dos Today lists of a walk, a leak, a garden or a bed, and what the crew added. One with no place is the grower's own. The greenhouse
   * season's are not among them: each says what a house is to be set to at its controller.
   */
  function tasksOf(plan) {
    const book = (plan.lrfNext || {}).waterFeed || {};
    const leaks = new Map(Walk().walks(book).flatMap(w => Object.keys(w.leaks || {}).map(id => [id, w.gardenId])));
    const out = {};
    for (const t of Walk().tasks(book)) {
      const kept = book.tasks[t.id];
      if (!kept || !(t.from || t.gardenId || t.bedId || kept.rec || leaks.has(t.id))) continue;
      out[t.id] = only(kept, TASK);
      if (!t.gardenId && leaks.has(t.id)) out[t.id].body = { ...(out[t.id].body || {}), gardenId: leaks.get(t.id) };   // the walk that says where the leak is stays behind
    }
    return out;
  }
  /** A planting with only those of its shared notes that still say what was shared: one written over since is private. */
  function sharing(p) {
    const share = Object.fromEntries(Object.keys((p.tasks || {}).share || {}).filter(k => Week().sharedOf(p, k)).map(k => [k, Week().sharedOf(p, k)]));
    return p.tasks ? { ...p, tasks: { ...p.tasks, share: Object.keys(share).length ? share : undefined } } : p;
  }
  function make(plan, kind, picks, asks) {
    const used = new Set(plan.plantings.map(p => p.varietyId).filter(Boolean));
    // What the engine reads from words that stay behind: how long a tomato is picked goes by a variety's notes, and where its days are counted
    // from by one address, which is a mark that an older planner took that from another crop's page. Of the address only the mark goes.
    const said = v => ({ ...v, ...(v._determinate == null && IO().isDeterminate(v.notes) ? { _determinate: true } : {}), maturitySource: String(v.maturitySource || '').includes(TAKEN_OVER) && !v.catalogId ? TAKEN_OVER : undefined });
    const copy = only({ ...plan, plantings: plan.plantings.map(sharing), varieties: plan.varieties.filter(v => used.has(v.id)).map(said) }, PLACES);
    const open = Object.entries(((copy.lrfNext || {}).crew || {}).open || {}).filter(([, x]) => x.kind === 'cant');   // what could not be recorded is the grower's to see to
    copy.lrfNext = { ...copy.lrfNext, crew: { upTo: 0, ...((copy.lrfNext || {}).crew || {}), open: Object.fromEntries(open) }, waterFeed: { tasks: tasksOf(plan) } };
    if (kind === 'walk') {
      const book = (plan.lrfNext || {}).waterFeed || {};
      Object.assign(copy.lrfNext.waterFeed, { walks: only(book.walks || {}, WALKS), zones: only(book.zones || {}, ZONES) });
    }
    copy.seedInventory = { v: 1, lots: [], adjustments: [] };
    copy.customers = [];
    // nobody is sent into a sprayed bed for want of being told: what still holds goes, and lets go on the phone by its own hours and days.
    // With a day to spare: this device may stand in another time zone, and the last copy sent is the one every phone has
    const holds = Pests().holds((plan.lrfNext || {}).waterFeed, Date.now() - 24 * 3600 * 1000);
    if (holds.length) copy.lrfNext.waterFeed.pests = { log: Object.fromEntries(holds.map(row => [row.id, only(row, SPRAY)])) };
    return { v: VERSION, kind, plan: copy, picks: picks ? only(picks, PICKS) : null, ...(kind === 'walk' ? { asks: asks ? only(asks, ASKS) : null } : {}) };
  }

  return { VERSION, KINDS, PLACES, TASK, PICKS, SPRAY, WALKS, ZONES, ASKS, make };
});
